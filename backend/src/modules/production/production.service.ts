import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import { queryRows, withTransaction } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import { artworkService } from '../artwork/artwork.service.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { evaluateQualityAndCompletionGate, STANDARD_QC_CHECKLIST_CATALOG } from './production.completion.js';
import { renderPrintableJobCardHtml } from './production.document.js';
import { evaluateProductionEligibility } from './production.eligibility.js';
import { calculateJobMaterialRequirements, PHASE_11_MOVEMENT_TYPE_MAP } from './production.materials.js';
import { reconcileProductionQuantities } from './production.quantities.js';
import { parseJsonSafe, productionRepository, toSqlDatetime } from './production.repository.js';
import { buildProductionRoutingOperations, inferRoutingProfileKey, validateTaskAction } from './production.routing.js';
import {
  detectScheduleConflicts,
  estimateProductionDurationMinutes,
} from './production.scheduling.js';
import { resolveSafeQcEvidencePath, safeDeleteQcFile, validateAndPromoteQcEvidenceFile } from './production.storage.js';
import type {
  CostCategory,
  CostStage,
  CustomerOrderProductionTracking,
  HoldReasonCode,
  ProductionJobStatus,
  ProductionJobType,
  ProductionPriority,
  ProductionStageKey,
  ProductionTaskStatus,
  QcInspectionType,
  QcResult,
  WastageType,
} from './production.types.js';
import {
  computeOverallProductionProgressPercent,
  mapProductionStageToOrderStatus,
  STAGE_INDEX,
  STAGE_LABELS,
  validateProductionStageTransition,
} from './production.workflow.js';

export interface StagedEvidenceFile {
  originalname: string;
  path: string;
  size: number;
  mimetype: string;
}

export class ProductionService {
  hasViewAllAccess(auth: AuthContextData): boolean {
    return (
      auth.roles.includes('super_admin') ||
      auth.roles.includes('admin') ||
      auth.permissions.includes('production.view_all')
    );
  }

  canViewCosts(auth: AuthContextData): boolean {
    return (
      auth.roles.includes('super_admin') ||
      auth.permissions.includes('production.view_costs')
    );
  }

  private assertJobAccess(
    auth: AuthContextData,
    jobDetail: NonNullable<Awaited<ReturnType<typeof productionRepository.getJobFullDetail>>>,
  ) {
    if (this.hasViewAllAccess(auth)) return;
    const uid = auth.user.id;
    const isManager = Number(jobDetail.job.assigned_manager_id) === uid;
    const isCardAssigned = jobDetail.jobCards.some(
      (jc) =>
        Number(jc.assigned_to) === uid ||
        Number(jc.assigned_qc_staff_id) === uid ||
        Number(jc.assigned_packaging_staff_id) === uid,
    );
    const isTaskAssigned = jobDetail.tasks.some((t) => Number(t.assigned_staff_id) === uid);

    if (!isManager && !isCardAssigned && !isTaskAssigned) {
      throw new AppError(
        'You are not assigned to inspect or operate this production job.',
        403,
        'FORBIDDEN_PRODUCTION_JOB_SCOPE',
      );
    }
  }

  async syncOrderProductionContractTx(
    conn: PoolConnection,
    orderId: number,
    actorUserId: number | null,
  ) {
    const [jobRows] = await conn.execute<RowDataPacket[]>(
      `SELECT pj.status, pj.handover_ready, jc.current_stage_key, jc.is_on_hold
       FROM production_jobs pj
       LEFT JOIN job_cards jc ON jc.production_job_id = pj.id
       WHERE pj.order_id = ? AND pj.status <> 'cancelled'`,
      [orderId],
    );

    if (jobRows.length === 0) {
      await conn.execute(
        `UPDATE orders SET production_status_contract = 'not_started' WHERE id = ?`,
        [orderId],
      );
      return 'not_started';
    }

    const allCompleted = jobRows.every((r) => r.status === 'completed' && Boolean(r.handover_ready));
    const anyOnHold = jobRows.some((r) => r.status === 'on_hold' || Boolean(r.is_on_hold));
    const anyInProgress = jobRows.some((r) => ['released', 'in_progress', 'awaiting_qc', 'rework_required'].includes(String(r.status)));
    const contract = allCompleted ? 'completed' : anyOnHold ? 'on_hold' : anyInProgress ? 'in_progress' : 'queued';

    await conn.execute(
      `UPDATE orders SET production_status_contract = ? WHERE id = ?`,
      [contract, orderId],
    );

    const [orderRows] = await conn.execute<RowDataPacket[]>(
      `SELECT status_key FROM orders WHERE id = ? FOR UPDATE`,
      [orderId],
    );
    const currentOrderStatus = orderRows[0]?.status_key ? String(orderRows[0].status_key) : '';
    if (['cancelled', 'rejected', 'refunded', 'dispatched', 'delivered', 'completed'].includes(currentOrderStatus)) {
      return contract;
    }

    let highestStage: ProductionStageKey = 'pre_press';
    for (const r of jobRows) {
      if (r.current_stage_key) {
        const s = String(r.current_stage_key) as ProductionStageKey;
        if ((STAGE_INDEX[s] ?? 0) >= (STAGE_INDEX[highestStage] ?? 0)) {
          highestStage = s;
        }
      }
    }

    const nextOrderStatus = mapProductionStageToOrderStatus(highestStage, anyOnHold, allCompleted);
    if (nextOrderStatus && nextOrderStatus !== currentOrderStatus) {
      await conn.execute(`UPDATE orders SET status_key = ? WHERE id = ?`, [nextOrderStatus, orderId]);
      await conn.execute(
        `INSERT INTO order_status_history (
           order_id, from_status_key, to_status_key, changed_by, notes, is_customer_visible
         ) VALUES (?, ?, ?, ?, ?, 1)`,
        [
          orderId,
          currentOrderStatus,
          nextOrderStatus,
          actorUserId,
          `Production status synchronized (${contract}, stage ${highestStage}).`,
        ],
      );
    }
    return contract;
  }

  /**
   * Called by Phase 08 artwork workflow if an approved artwork version is invalidated after production setup.
   */
  async handleArtworkInvalidatedForOrderTx(
    conn: PoolConnection,
    orderId: number,
    actorUserId: number | null,
    reason: string,
  ) {
    const [activeJobs] = await conn.execute<RowDataPacket[]>(
      `SELECT pj.id, pj.status, jc.id AS card_id, jc.current_stage_key
       FROM production_jobs pj
       LEFT JOIN job_cards jc ON jc.production_job_id = pj.id
       WHERE pj.order_id = ? AND pj.status IN ('draft_plan', 'queued', 'released', 'in_progress', 'awaiting_qc')
       FOR UPDATE`,
      [orderId],
    );

    for (const j of activeJobs) {
      await conn.execute(
        `UPDATE production_jobs
         SET status = 'on_hold', production_release_eligible = 0,
             hold_reason_code = 'artwork_correction',
             hold_reason = ?, blocking_reason = ?, held_by = ?, held_at = NOW()
         WHERE id = ?`,
        [reason, reason, actorUserId, j.id],
      );
      if (j.card_id) {
        await conn.execute(
          `UPDATE job_cards SET is_on_hold = 1, hold_reason_code = 'artwork_correction', hold_reason = ? WHERE id = ?`,
          [reason, j.card_id],
        );
        await conn.execute(
          `UPDATE production_tasks SET status = 'blocked', exception_reason = ? WHERE job_card_id = ? AND status IN ('pending', 'ready', 'in_progress', 'paused')`,
          [reason, j.card_id],
        );
        await conn.execute(
          `INSERT INTO production_status_history (
             job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
           ) VALUES (?, ?, ?, ?, 'artwork_correction', ?, 1)`,
          [j.card_id, j.current_stage_key, j.current_stage_key, actorUserId, `Artwork invalidated: ${reason}`],
        );
      }
    }

    if (activeJobs.length > 0) {
      await this.syncOrderProductionContractTx(conn, orderId, actorUserId);
    }
  }

  /**
   * Called by Phase 07 order workflow when an order is placed on_hold or cancelled/rejected.
   */
  async handleOrderStatusSynchronizationTx(
    conn: PoolConnection,
    params: {
      orderId: number;
      toStatus: string;
      actorUserId: number | null;
      reason: string;
      forceOverride?: boolean;
    },
  ) {
    const [jobs] = await conn.execute<RowDataPacket[]>(
      `SELECT pj.id, pj.job_number, pj.status, jc.id AS card_id, jc.current_stage_key
       FROM production_jobs pj
       LEFT JOIN job_cards jc ON jc.production_job_id = pj.id
       WHERE pj.order_id = ? AND pj.status <> 'cancelled'
       FOR UPDATE`,
      [params.orderId],
    );
    if (jobs.length === 0) return;

    if (params.toStatus === 'on_hold') {
      for (const j of jobs) {
        if (j.status === 'completed' || j.status === 'on_hold') continue;
        await conn.execute(
          `UPDATE production_jobs
           SET status = 'on_hold', hold_reason_code = 'customer_request',
               hold_reason = ?, held_by = ?, held_at = NOW()
           WHERE id = ?`,
          [params.reason || 'Order placed on hold', params.actorUserId, j.id],
        );
        if (j.card_id) {
          await conn.execute(
            `UPDATE job_cards SET is_on_hold = 1, hold_reason_code = 'customer_request', hold_reason = ? WHERE id = ?`,
            [params.reason || 'Order placed on hold', j.card_id],
          );
          await conn.execute(
            `INSERT INTO production_status_history (
               job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
             ) VALUES (?, ?, ?, ?, 'order_on_hold', ?, 1)`,
            [j.card_id, j.current_stage_key, j.current_stage_key, params.actorUserId, `Order placed on hold: ${params.reason}`],
          );
        }
      }
      await conn.execute(`UPDATE orders SET production_status_contract = 'on_hold' WHERE id = ?`, [params.orderId]);
      return;
    }

    if (['cancelled', 'rejected', 'refunded'].includes(params.toStatus)) {
      const executing = jobs.filter((j) =>
        ['released', 'in_progress', 'awaiting_qc', 'rework_required', 'completed'].includes(String(j.status)),
      );
      if (executing.length > 0 && !params.forceOverride) {
        throw new AppError(
          `Cannot cancel order while production job(s) ${executing.map((e) => e.job_number).join(', ')} are actively in execution.`,
          422,
          'ORDER_PRODUCTION_IN_PROGRESS',
        );
      }

      for (const j of jobs) {
        await conn.execute(
          `UPDATE production_jobs
           SET status = 'cancelled', blocking_reason = ?, updated_at = NOW()
           WHERE id = ?`,
          [`Order ${params.toStatus}: ${params.reason}`, j.id],
        );
        if (j.card_id) {
          await conn.execute(
            `UPDATE production_tasks SET status = 'cancelled' WHERE job_card_id = ? AND status NOT IN ('completed', 'cancelled')`,
            [j.card_id],
          );
          await conn.execute(
            `UPDATE production_schedules SET schedule_status = 'cancelled', notes = CONCAT(COALESCE(notes, ''), ' [Order cancelled]')
             WHERE job_card_id = ? AND schedule_status IN ('scheduled', 'in_progress')`,
            [j.card_id],
          );
          await conn.execute(
            `INSERT INTO production_status_history (
               job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
             ) VALUES (?, ?, ?, ?, 'order_cancelled', ?, 1)`,
            [j.card_id, j.current_stage_key, j.current_stage_key, params.actorUserId, `Order ${params.toStatus}: ${params.reason}`],
          );
        }
      }
      await conn.execute(`UPDATE orders SET production_status_contract = 'cancelled' WHERE id = ?`, [params.orderId]);
    }
  }

  async evaluateOrderEligibility(orderId: number, allowCreditOverride = false) {
    const orderRows = await queryRows<RowDataPacket[]>(
      `SELECT o.*,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id AND oi.quantity > 0) AS valid_items_cnt
       FROM orders o WHERE o.id = ? LIMIT 1`,
      [orderId],
    );
    const order = orderRows[0];
    if (!order) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }

    const requiresArtwork = Boolean(order.requires_artwork);
    const artworkGate = requiresArtwork
      ? await artworkService.evaluateOrderReadinessGate(orderId)
      : {
          canReleaseOrderToProduction: true,
          readyCount: 0,
          totalArtworkItems: 0,
          blockers: [] as Array<{ code: string; messageEn: string; messageBn: string }>,
        };

    return evaluateProductionEligibility({
      orderId,
      orderNumber: String(order.order_number),
      orderStatusKey: String(order.status_key),
      requiresArtwork,
      artworkStatusContract: String(order.artwork_status_contract ?? 'not_required'),
      artworkGateReady: artworkGate.canReleaseOrderToProduction,
      artworkGateBlockers: artworkGate.blockers.map((b) => ({
        code: b.code,
        messageEn: b.messageEn,
        messageBn: b.messageBn,
      })),
      requiredAdvanceAmount: Number(order.required_advance_amount ?? 0),
      paidAmount: Number(order.paid_amount ?? 0),
      allowCreditOverride,
      hasItemsWithValidQuantity: Number(order.valid_items_cnt ?? 0) > 0,
    });
  }

  async listOrdersAwaitingProduction() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT o.id, o.order_number, o.tracking_id, o.status_key, o.payment_status,
              o.customer_name_snapshot, o.requires_artwork, o.artwork_status_contract,
              o.total_amount, o.paid_amount, o.required_advance_amount,
              o.expected_delivery_date, o.created_at,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
              (SELECT COUNT(*) FROM production_jobs pj WHERE pj.order_id = o.id AND pj.status <> 'cancelled') AS existing_job_count
       FROM orders o
       WHERE o.status_key NOT IN ('pending', 'cancelled', 'rejected', 'refunded', 'dispatched', 'delivered', 'completed')
       ORDER BY FIELD(o.status_key, 'paid_verified', 'artwork_approved', 'confirmed', 'production_queued'), o.created_at DESC
       LIMIT 100`,
    );

    const results = [];
    for (const r of rows) {
      const eligibility = await this.evaluateOrderEligibility(Number(r.id));
      results.push({
        orderId: Number(r.id),
        orderNumber: String(r.order_number),
        trackingId: String(r.tracking_id),
        statusKey: String(r.status_key),
        paymentStatus: String(r.payment_status),
        customerName: String(r.customer_name_snapshot),
        requiresArtwork: Boolean(r.requires_artwork),
        artworkStatusContract: String(r.artwork_status_contract),
        expectedDeliveryDate: r.expected_delivery_date ? String(r.expected_delivery_date).slice(0, 10) : null,
        itemCount: Number(r.item_count ?? 0),
        existingJobCount: Number(r.existing_job_count ?? 0),
        eligibility,
      });
    }
    return results;
  }

  async createProductionJob(params: {
    auth: AuthContextData;
    input: {
      orderId: number;
      orderItemId?: number | null;
      jobType: ProductionJobType;
      batchLabel?: string | null;
      plannedQuantity?: number;
      priority: ProductionPriority;
      priorityReason?: string | null;
      assignedManagerId?: number | null;
      dueAt?: string | null;
      planOnly: boolean;
      allowCreditRelease: boolean;
      creditOverrideReason?: string | null;
      routingTemplateId?: number | null;
      specialInstructions?: string | null;
      idempotencyKey?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const canOverridePayment = params.auth.permissions.includes('production.approve_corrections');
    const allowCredit = params.input.allowCreditRelease && canOverridePayment;

    if (params.input.allowCreditRelease && !canOverridePayment) {
      throw new AppError(
        'Credit release override requires production.approve_corrections permission.',
        403,
        'CREDIT_OVERRIDE_FORBIDDEN',
      );
    }

    const eligibility = await this.evaluateOrderEligibility(params.input.orderId, allowCredit);
    if (!eligibility.canPlanDraft) {
      throw new AppError(
        eligibility.blockers.map((b) => b.messageEn).join(' '),
        422,
        eligibility.blockers[0]?.code || 'ORDER_NOT_ELIGIBLE_FOR_PRODUCTION',
      );
    }

    const artworkContract = await artworkService.getOrderProductionContract(params.input.orderId);

    const createdJobId = await withTransaction(async (conn) => {
      if (params.input.idempotencyKey) {
        const [dupRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id FROM production_jobs WHERE order_id = ? AND idempotency_key = ? LIMIT 1 FOR UPDATE`,
          [params.input.orderId, params.input.idempotencyKey],
        );
        if (dupRows[0]?.id) {
          return Number(dupRows[0].id);
        }
      }

      const [orderRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM orders WHERE id = ? FOR UPDATE`,
        [params.input.orderId],
      );
      const order = orderRows[0];
      if (!order) throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');

      const [itemRows] = await conn.execute<RowDataPacket[]>(
        `SELECT oi.*, p.category_id, c.slug AS category_slug,
                (SELECT GROUP_CONCAT(oio.option_code) FROM order_item_options oio WHERE oio.order_item_id = oi.id) AS option_codes
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE oi.order_id = ? ${params.input.orderItemId ? 'AND oi.id = ?' : ''}
         ORDER BY oi.id ASC`,
        params.input.orderItemId ? [params.input.orderId, params.input.orderItemId] : [params.input.orderId],
      );
      const item = itemRows[0];
      if (!item) {
        throw new AppError('No printable order item found for this job.', 422, 'ORDER_ITEM_NOT_FOUND');
      }

      const itemQty = Number(item.quantity);
      const [allocRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(planned_quantity), 0) AS total_planned
         FROM production_jobs
         WHERE order_id = ? AND order_item_id = ? AND status <> 'cancelled' AND job_type IN ('standard', 'partial_batch')
         FOR UPDATE`,
        [params.input.orderId, item.id],
      );
      const alreadyPlanned = Number(allocRows[0]?.total_planned ?? 0);
      const targetQty = params.input.plannedQuantity ?? Math.max(1, itemQty - alreadyPlanned);

      if (
        (params.input.jobType === 'standard' || params.input.jobType === 'partial_batch') &&
        alreadyPlanned + targetQty > itemQty
      ) {
        throw new AppError(
          `Duplicate or over-allocated job prevented: ${alreadyPlanned} of ${itemQty} units already allocated to active production jobs.`,
          409,
          'DUPLICATE_OR_OVERALLOCATED_PRODUCTION_JOB',
        );
      }

      const wantsExecutionRelease = !params.input.planOnly;
      if (wantsExecutionRelease && !eligibility.canReleaseExecution) {
        throw new AppError(
          `Cannot release job to active production: ${eligibility.blockers.map((b) => b.messageEn).join(' ')}`,
          422,
          eligibility.blockers[0]?.code || 'PRODUCTION_RELEASE_BLOCKED',
        );
      }

      const initialStatus: ProductionJobStatus = wantsExecutionRelease
        ? 'released'
        : eligibility.canReleaseExecution
          ? 'queued'
          : 'draft_plan';

      const jobNumber = await allocateNextDocumentNumber(conn, 'production_job');
      const cardNumber = await allocateNextDocumentNumber(conn, 'job_card');
      const specSnapshot = parseJsonSafe<Record<string, unknown>>(item.spec_snapshot_json, {});
      const optionCodes = item.option_codes
        ? String(item.option_codes).split(',').filter(Boolean)
        : [];
      const finishingFromSpec = Array.isArray(specSnapshot.finishingOptionCodes)
        ? (specSnapshot.finishingOptionCodes as string[])
        : [];
      const allFinishing = Array.from(new Set([...optionCodes, ...finishingFromSpec]));

      const dueAtSql = params.input.dueAt
        ? toSqlDatetime(params.input.dueAt)
        : order.expected_delivery_date
          ? `${String(order.expected_delivery_date).slice(0, 10)} 18:00:00`
          : null;

      const [jobRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO production_jobs (
           job_number, idempotency_key, order_id, order_item_id, customer_id, product_id,
           job_type, batch_label, required_quantity, planned_quantity, printing_method,
           assigned_manager_id, priority, priority_reason, status, production_release_eligible,
           eligibility_snapshot_json, blocking_reason, due_at, released_by, released_at, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          jobNumber,
          params.input.idempotencyKey ?? null,
          params.input.orderId,
          Number(item.id),
          order.customer_id ? Number(order.customer_id) : null,
          item.product_id ? Number(item.product_id) : null,
          params.input.jobType,
          params.input.batchLabel ?? null,
          itemQty,
          targetQty,
          String(item.pricing_method || 'hybrid'),
          params.input.assignedManagerId ?? params.auth.user.id,
          params.input.priority,
          sanitizePlainText(params.input.priorityReason, 500) || null,
          initialStatus,
          eligibility.canReleaseExecution ? 1 : 0,
          JSON.stringify(eligibility),
          eligibility.blockers.length > 0 ? eligibility.blockers.map((b) => b.messageEn).join(' | ') : null,
          dueAtSql,
          wantsExecutionRelease ? params.auth.user.id : null,
          wantsExecutionRelease ? new Date() : null,
          params.auth.user.id,
        ],
      );
      const productionJobId = Number(jobRes.insertId);

      // Material Planning & Imposition
      const matCalc = calculateJobMaterialRequirements({
        quantity: targetQty,
        productNameEn: String(item.product_name_en_snapshot),
        printingMethod: String(item.pricing_method || 'hybrid'),
        specSnapshot,
        widthInch: item.width_inch !== null ? Number(item.width_inch) : null,
        heightInch: item.height_inch !== null ? Number(item.height_inch) : null,
        finishingOptionCodes: allFinishing,
      });

      const artItem = artworkContract.items.find((a) => a.orderItemId === Number(item.id));
      const prodFileIds = artItem ? artItem.productionFiles.map((f) => f.fileId) : [];
      const qrToken = crypto.randomBytes(8).toString('hex');
      const initialStageKey: ProductionStageKey = 'pre_press';

      const [cardRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO job_cards (
           production_job_id, order_item_id, customer_id, product_id,
           sku_snapshot, product_name_en_snapshot, product_name_bn_snapshot,
           finished_dimensions, job_card_number, active_version_number,
           paper_spec_summary, paper_type_name, paper_gsm, parent_sheet_dimensions,
           printing_spec_summary, printing_technology, printing_colors, printing_sides,
           page_count, bleed_mm, imposition_summary_json, plate_count_required,
           finishing_instructions, packaging_instructions, qc_requirements, special_instructions,
           artwork_reference, approved_artwork_version_id, production_file_ids_json,
           current_stage_key, priority, quantity_target, qr_token, spec_snapshot_json,
           updated_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          productionJobId,
          Number(item.id),
          order.customer_id ? Number(order.customer_id) : null,
          item.product_id ? Number(item.product_id) : null,
          item.sku_snapshot ? String(item.sku_snapshot) : null,
          String(item.product_name_en_snapshot),
          String(item.product_name_bn_snapshot),
          item.width_inch && item.height_inch ? `${item.width_inch}x${item.height_inch} in` : null,
          cardNumber,
          String(specSnapshot.paperTypeName || specSnapshot.paperCode || 'Standard Commercial Stock'),
          specSnapshot.paperTypeName ? String(specSnapshot.paperTypeName) : null,
          specSnapshot.gsm ? Number(specSnapshot.gsm) : null,
          specSnapshot.sheetWidthInch && specSnapshot.sheetHeightInch
            ? `${specSnapshot.sheetWidthInch}x${specSnapshot.sheetHeightInch} in`
            : '23x36 in',
          `${item.pricing_method || 'Commercial'} / ${specSnapshot.colorMode || 'CMYK'}`,
          String(item.pricing_method || 'offset'),
          String(specSnapshot.colorMode || 'CMYK'),
          String(specSnapshot.sideMode || 'double_side'),
          specSnapshot.pageCount ? Number(specSnapshot.pageCount) : null,
          3.0,
          matCalc.impositionSummary ? JSON.stringify(matCalc.impositionSummary) : null,
          matCalc.plateCountRequired,
          allFinishing.length > 0 ? allFinishing.join(', ') : 'Standard trim and finishing',
          'Protect corners & carton pack with order/job card label',
          'Verify trim size, color consistency, finishing, and final count',
          sanitizePlainText(params.input.specialInstructions, 2000) || null,
          artItem?.requestNumber ?? null,
          artItem?.approvedArtworkVersionId ?? null,
          JSON.stringify(prodFileIds),
          initialStageKey,
          params.input.priority,
          targetQty,
          qrToken,
          JSON.stringify(specSnapshot),
          params.auth.user.id,
        ],
      );
      const jobCardId = Number(cardRes.insertId);

      // Save initial immutable Job Card Version 1
      await conn.execute(
        `INSERT INTO job_card_versions (
           job_card_id, version_number, change_type, change_reason, snapshot_json, changed_by
         ) VALUES (?, 1, 'initial', 'Initial job card generation', ?, ?)`,
        [
          jobCardId,
          JSON.stringify({
            jobNumber,
            jobCardNumber: cardNumber,
            quantityTarget: targetQty,
            finishing: allFinishing,
            impositionSummary: matCalc.impositionSummary,
          }),
          params.auth.user.id,
        ],
      );

      // Load matching DB routing template
      let dbTplOps: Parameters<typeof buildProductionRoutingOperations>[0]['dbTemplateOperations'] = null;
      if (params.input.routingTemplateId) {
        const [tplRows] = await conn.execute<RowDataPacket[]>(
          `SELECT operations_json FROM production_routing_templates WHERE id = ? AND is_active = 1 LIMIT 1`,
          [params.input.routingTemplateId],
        );
        if (tplRows[0]) {
          dbTplOps = parseJsonSafe(tplRows[0].operations_json, null);
        }
      } else {
        const inferredCode = inferRoutingProfileKey({
          printingTechnology: String(item.pricing_method || ''),
          categorySlug: item.category_slug ? String(item.category_slug) : null,
          productNameEn: String(item.product_name_en_snapshot),
        });
        const [tplRows] = await conn.execute<RowDataPacket[]>(
          `SELECT operations_json FROM production_routing_templates WHERE template_code = ? AND is_active = 1 LIMIT 1`,
          [inferredCode],
        );
        if (tplRows[0]) {
          dbTplOps = parseJsonSafe(tplRows[0].operations_json, null);
        }
      }

      const ops = buildProductionRoutingOperations({
        printingTechnology: String(item.pricing_method || ''),
        categorySlug: item.category_slug ? String(item.category_slug) : null,
        productNameEn: String(item.product_name_en_snapshot),
        finishingOptionCodes: allFinishing,
        requiresArtwork: Boolean(order.requires_artwork),
        isOutsourced: params.input.jobType === 'outsourced',
        dbTemplateOperations: dbTplOps,
      });

      let prevTaskId: number | null = null;
      for (const op of ops) {
        const dependsOnTaskId: number | null = op.dependsOnPrevious ? prevTaskId : null;
        const [tRes] = (await conn.execute<ResultSetHeader>(
          `INSERT INTO production_tasks (
             job_card_id, stage_key, operation_type, task_name_en, task_name_bn,
             sequence_order, depends_on_task_id, is_parallel_allowed, is_mandatory,
             status, planned_quantity, completion_requirements, is_outsourced
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            jobCardId,
            op.stageKey,
            op.operationType,
            op.nameEn,
            op.nameBn,
            op.sequenceOrder,
            dependsOnTaskId,
            op.isParallelAllowed ? 1 : 0,
            op.isMandatory ? 1 : 0,
            prevTaskId === null && wantsExecutionRelease ? 'ready' : 'pending',
            targetQty,
            op.completionRequirements,
            params.input.jobType === 'outsourced' && op.stageKey === 'printing' ? 1 : 0,
          ],
        )) as [ResultSetHeader, unknown];
        prevTaskId = Number(tRes.insertId);
      }

      // Persist material requirement lines
      for (const line of matCalc.lines) {
        await conn.execute(
          `INSERT INTO production_material_requirements (
             job_card_id, material_code, material_name, material_category,
             measurement_unit_code, net_required_quantity, planned_wastage_quantity,
             setup_wastage_quantity, planned_quantity, availability_status, source_calculation_ref
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unverified', ?)`,
          [
            jobCardId,
            line.materialCode,
            line.materialName,
            line.materialCategory,
            line.measurementUnitCode,
            line.netRequiredQuantity,
            line.plannedWastageQuantity,
            line.setupWastageQuantity,
            line.plannedQuantity,
            line.sourceCalculationRef,
          ],
        );
      }

      // Seed quoted/estimated cost reference from internal cost snapshot if captured at order time
      const internalCostSnap = parseJsonSafe<Record<string, unknown>>(item.internal_cost_snapshot_json, {});
      if (internalCostSnap && typeof internalCostSnap.totalInternalCost === 'number' && internalCostSnap.totalInternalCost > 0) {
        const ratio = itemQty > 0 ? new Decimal(targetQty).div(itemQty) : new Decimal(1);
        const scaledEst = new Decimal(internalCostSnap.totalInternalCost).mul(ratio).toDecimalPlaces(2);
        await conn.execute(
          `INSERT INTO production_cost_records (
             job_card_id, cost_stage, cost_category, description, amount, valuation_status, source_ref, recorded_by
           ) VALUES (?, 'quoted_estimated', 'printing', 'Order pricing baseline internal cost estimate', ?, 'calculated', ?, ?)`,
          [jobCardId, Number(scaledEst.toFixed(2)), `order_item:${item.id}`, params.auth.user.id],
        );
      }

      await conn.execute(
        `INSERT INTO production_status_history (
           job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
         ) VALUES (?, NULL, ?, ?, ?, ?, 1)`,
        [
          jobCardId,
          initialStageKey,
          params.auth.user.id,
          wantsExecutionRelease ? 'job_released' : 'job_planned',
          wantsExecutionRelease
            ? `Production Job ${jobNumber} (${cardNumber}) released into production.`
            : `Production Job ${jobNumber} (${cardNumber}) created in ${initialStatus} mode.`,
        ],
      );

      await this.syncOrderProductionContractTx(conn, params.input.orderId, params.auth.user.id);

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_JOB_CREATED',
        entityType: 'production_jobs',
        entityId: productionJobId,
        summary: `Created ${jobNumber} / ${cardNumber} (${initialStatus}) for Order ${order.order_number}`,
        newValues: { jobNumber, cardNumber, targetQty, initialStatus, allowCredit },
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return productionJobId;
    });

    return this.getJobDetail(params.auth, createdJobId);
  }

  async getJobDetail(auth: AuthContextData, idOrNumber: string | number) {
    const jobId = await productionRepository.resolveJobId(idOrNumber);
    if (!jobId) {
      throw new AppError('Production job not found.', 404, 'PRODUCTION_JOB_NOT_FOUND');
    }
    const detail = await productionRepository.getJobFullDetail({
      jobId,
      canViewCosts: this.canViewCosts(auth),
    });
    if (!detail) {
      throw new AppError('Production job not found.', 404, 'PRODUCTION_JOB_NOT_FOUND');
    }
    this.assertJobAccess(auth, detail);

    const [artworkContract, eligibility] = await Promise.all([
      artworkService.getOrderProductionContract(Number(detail.job.order_id)),
      this.evaluateOrderEligibility(Number(detail.job.order_id)),
    ]);

    const card = detail.jobCards[0];
    const qualityGate = card
      ? evaluateQualityAndCompletionGate({
          finalizedQcRecords: detail.qcInspections
            .filter((q) => q.status === 'finalized')
            .map((q) => ({
              result: q.result as QcResult,
              inspectionType: String(q.inspection_type),
              acceptedQuantity: Number(q.accepted_quantity ?? 0),
            })),
          openCriticalDefectsCount: detail.defects.filter(
            (d) => d.severity === 'critical' && d.status === 'open',
          ).length,
          openReworkCount: detail.reworks.filter(
            (rw) => rw.status === 'pending' || rw.status === 'in_progress',
          ).length,
          isOnHold: Boolean(card.is_on_hold),
          requiresArtwork: Boolean(detail.job.requires_artwork),
          artworkReady: artworkContract.allArtworkItemsReady,
          quantityTarget: Number(card.quantity_target ?? 0),
          quantityCompleted: Number(card.quantity_completed ?? 0),
          quantityPackaged: Number(card.quantity_packaged ?? 0),
        })
      : null;

    return {
      ...detail,
      artworkContract,
      eligibility,
      qualityGate,
      qcChecklistCatalog: STANDARD_QC_CHECKLIST_CATALOG,
    };
  }

  async getPrintableJobCardHtml(auth: AuthContextData, jobIdOrNumber: string | number): Promise<string> {
    const detail = await this.getJobDetail(auth, jobIdOrNumber);
    const card = detail.jobCards[0];
    if (!card) {
      throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');
    }

    return renderPrintableJobCardHtml({
      jobNumber: String(detail.job.job_number),
      jobCardNumber: String(card.job_card_number),
      activeVersionNumber: Number(card.active_version_number ?? 1),
      orderNumber: String(detail.job.order_number),
      trackingId: String(detail.job.tracking_id),
      customerDisplayName: String(detail.job.customer_name_snapshot || 'Customer'),
      priority: String(detail.job.priority),
      status: String(detail.job.status),
      dueAt: detail.job.due_at ? new Date(detail.job.due_at).toISOString() : null,
      productNameEn: String(card.product_name_en_snapshot || detail.job.product_name_en_snapshot),
      productNameBn: String(card.product_name_bn_snapshot || detail.job.product_name_bn_snapshot),
      skuSnapshot: card.sku_snapshot ? String(card.sku_snapshot) : null,
      quantityTarget: Number(card.quantity_target ?? 0),
      finishedDimensions: card.finished_dimensions ? String(card.finished_dimensions) : null,
      paperTypeName: card.paper_type_name ? String(card.paper_type_name) : null,
      paperGsm: card.paper_gsm ? Number(card.paper_gsm) : null,
      parentSheetDimensions: card.parent_sheet_dimensions ? String(card.parent_sheet_dimensions) : null,
      printingTechnology: card.printing_technology ? String(card.printing_technology) : null,
      printingColors: card.printing_colors ? String(card.printing_colors) : null,
      printingSides: card.printing_sides ? String(card.printing_sides) : null,
      pageCount: card.page_count ? Number(card.page_count) : null,
      bleedMm: card.bleed_mm ? Number(card.bleed_mm) : null,
      plateCountRequired: card.plate_count_required ? Number(card.plate_count_required) : null,
      approvedArtworkVersionNumber: card.approved_artwork_version_number
        ? Number(card.approved_artwork_version_number)
        : null,
      finishingInstructions: card.finishing_instructions ? String(card.finishing_instructions) : null,
      packagingInstructions: card.packaging_instructions ? String(card.packaging_instructions) : null,
      qcRequirements: card.qc_requirements ? String(card.qc_requirements) : null,
      specialInstructions: card.special_instructions ? String(card.special_instructions) : null,
      assignedStaffName: card.assigned_staff_name ? String(card.assigned_staff_name) : null,
      assignedManagerName: detail.job.assigned_manager_name ? String(detail.job.assigned_manager_name) : null,
      qrToken: String(card.qr_token || card.job_card_number),
      operations: detail.tasks.map((t) => ({
        sequenceOrder: Number(t.sequence_order),
        taskNameEn: String(t.task_name_en || t.operation_type),
        taskNameBn: t.task_name_bn ? String(t.task_name_bn) : null,
        stageKey: String(t.stage_key),
        status: String(t.status),
        machineName: t.machine_name ? String(t.machine_name) : null,
        staffName: t.assigned_staff_name ? String(t.assigned_staff_name) : null,
      })),
      materials: detail.materials.map((m) => ({
        materialName: String(m.material_name || 'Material'),
        measurementUnitCode: String(m.measurement_unit_code || 'sheet'),
        netRequiredQuantity: Number(m.net_required_quantity ?? 0),
        plannedWastageQuantity: Number(m.planned_wastage_quantity ?? 0),
        setupWastageQuantity: Number(m.setup_wastage_quantity ?? 0),
        plannedQuantity: Number(m.planned_quantity ?? 0),
      })),
    });
  }

  async updateJobCard(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      finishingInstructions?: string | null;
      packagingInstructions?: string | null;
      qcRequirements?: string | null;
      specialInstructions?: string | null;
      internalNotes?: string | null;
      priority?: ProductionPriority;
      assignedTo?: number | null;
      assignedQcStaffId?: number | null;
      assignedPackagingStaffId?: number | null;
      changeType: 'instruction_update' | 'material_override' | 'change_control' | 'rework_update';
      changeReason: string;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id, pj.priority AS pj_priority
         FROM job_cards jc
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const nextVersion = Number(card.active_version_number ?? 1) + 1;
      const nextFinishing =
        params.input.finishingInstructions !== undefined
          ? sanitizePlainText(params.input.finishingInstructions, 2000) || null
          : card.finishing_instructions;
      const nextPackaging =
        params.input.packagingInstructions !== undefined
          ? sanitizePlainText(params.input.packagingInstructions, 2000) || null
          : card.packaging_instructions;
      const nextQc =
        params.input.qcRequirements !== undefined
          ? sanitizePlainText(params.input.qcRequirements, 2000) || null
          : card.qc_requirements;
      const nextSpecial =
        params.input.specialInstructions !== undefined
          ? sanitizePlainText(params.input.specialInstructions, 2000) || null
          : card.special_instructions;
      const nextInternal =
        params.input.internalNotes !== undefined
          ? sanitizePlainText(params.input.internalNotes, 2000) || null
          : card.internal_notes;

      const nextAssignedTo = params.input.assignedTo !== undefined ? params.input.assignedTo : card.assigned_to;
      const nextAssignedQc =
        params.input.assignedQcStaffId !== undefined ? params.input.assignedQcStaffId : card.assigned_qc_staff_id;
      const nextAssignedPkg =
        params.input.assignedPackagingStaffId !== undefined
          ? params.input.assignedPackagingStaffId
          : card.assigned_packaging_staff_id;
      const nextPriority = params.input.priority ?? card.priority;

      await conn.execute(
        `UPDATE job_cards
         SET active_version_number = ?,
             finishing_instructions = ?,
             packaging_instructions = ?,
             qc_requirements = ?,
             special_instructions = ?,
             internal_notes = ?,
             priority = ?,
             assigned_to = ?,
             assigned_qc_staff_id = ?,
             assigned_packaging_staff_id = ?,
             updated_by = ?
         WHERE id = ?`,
        [
          nextVersion,
          nextFinishing,
          nextPackaging,
          nextQc,
          nextSpecial,
          nextInternal,
          nextPriority,
          nextAssignedTo ?? null,
          nextAssignedQc ?? null,
          nextAssignedPkg ?? null,
          params.auth.user.id,
          params.jobCardId,
        ],
      );

      if (params.input.priority) {
        await conn.execute(`UPDATE production_jobs SET priority = ? WHERE id = ?`, [
          params.input.priority,
          card.pj_id,
        ]);
      }

      if (params.input.assignedTo !== undefined && params.input.assignedTo !== card.assigned_to) {
        await conn.execute(
          `INSERT INTO production_staff_assignments (
             job_card_id, assignment_role, previous_staff_id, assigned_staff_id, assigned_by, notes
           ) VALUES (?, 'printing_staff', ?, ?, ?, ?)`,
          [
            params.jobCardId,
            card.assigned_to ?? null,
            params.input.assignedTo ?? null,
            params.auth.user.id,
            params.input.changeReason,
          ],
        );
        if (params.input.assignedTo) {
          await productionRepository.recordNotificationTx(conn, {
            recipientUserId: params.input.assignedTo,
            eventKey: 'production_task_assigned',
            titleEn: `Job Card Assigned (${card.job_card_number})`,
            titleBn: `জব কার্ড নির্ধারিত হয়েছে (${card.job_card_number})`,
            bodyEn: `You have been assigned to Job Card ${card.job_card_number}: ${params.input.changeReason}`,
            bodyBn: `আপনাকে জব কার্ড ${card.job_card_number}-এ নিযুক্ত করা হয়েছে।`,
            referenceType: 'production_job',
            referenceId: Number(card.pj_id),
          });
        }
      }

      await conn.execute(
        `INSERT INTO job_card_versions (
           job_card_id, version_number, change_type, change_reason, snapshot_json, changed_by
         ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          params.jobCardId,
          nextVersion,
          params.input.changeType,
          sanitizePlainText(params.input.changeReason, 500),
          JSON.stringify({
            finishingInstructions: nextFinishing,
            packagingInstructions: nextPackaging,
            qcRequirements: nextQc,
            specialInstructions: nextSpecial,
            priority: nextPriority,
            assignedTo: nextAssignedTo,
          }),
          params.auth.user.id,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'JOB_CARD_UPDATED',
        entityType: 'job_cards',
        entityId: params.jobCardId,
        summary: `Updated ${card.job_card_number} to v${nextVersion}: ${params.input.changeReason}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async transitionJobStage(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      toStageKey: ProductionStageKey;
      reason?: string | null;
      notes?: string | null;
      isCustomerVisible: boolean;
      forceOverride?: boolean;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    if (params.input.forceOverride && !params.auth.permissions.includes('production.approve_corrections')) {
      throw new AppError('Stage override requires production.approve_corrections.', 403, 'OVERRIDE_FORBIDDEN');
    }

    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id, pj.status AS pj_status, o.requires_artwork
         FROM job_cards jc
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         JOIN orders o ON o.id = pj.order_id
         WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const fromStage = String(card.current_stage_key) as ProductionStageKey;
      const artworkContract = Boolean(card.requires_artwork)
        ? await artworkService.evaluateOrderReadinessGate(Number(card.order_id))
        : {
            canReleaseOrderToProduction: true,
            readyCount: 0,
            totalArtworkItems: 0,
            blockers: [],
          };

      const [pendingTaskRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM production_tasks
         WHERE job_card_id = ? AND stage_key = ? AND is_mandatory = 1 AND status NOT IN ('completed', 'cancelled')`,
        [params.jobCardId, fromStage],
      );
      const [qcRows] = await conn.execute<RowDataPacket[]>(
        `SELECT result, inspection_type FROM quality_control_records
         WHERE job_card_id = ? AND status = 'finalized'`,
        [params.jobCardId],
      );
      const [critRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM quality_defects WHERE job_card_id = ? AND severity = 'critical' AND status = 'open'`,
        [params.jobCardId],
      );
      const [rwkRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM rework_records WHERE job_card_id = ? AND status IN ('pending', 'in_progress')`,
        [params.jobCardId],
      );

      const hasPassedFinalQc = qcRows.some(
        (q) =>
          (q.result === 'passed' || q.result === 'conditional_pass') &&
          ['final_quality', 'rework', 'batch'].includes(String(q.inspection_type)),
      );

      const verdict = validateProductionStageTransition({
        fromStage,
        toStage: params.input.toStageKey,
        isOnHold: Boolean(card.is_on_hold) || card.pj_status === 'on_hold',
        requiresArtwork: Boolean(card.requires_artwork),
        artworkReady: artworkContract.canReleaseOrderToProduction,
        hasPassedFinalQc,
        hasOpenCriticalDefects: Number(critRows[0]?.cnt ?? 0) > 0,
        hasOpenMandatoryRework: Number(rwkRows[0]?.cnt ?? 0) > 0,
        pendingMandatoryTasksInStage: Number(pendingTaskRows[0]?.cnt ?? 0),
        forceOverride: params.input.forceOverride,
        reason: params.input.reason ?? params.input.notes,
      });

      if (!verdict.allowed) {
        throw new AppError(verdict.messageEn, 422, verdict.code);
      }

      const nextJobStatus: ProductionJobStatus = verdict.isReworkRegression
        ? 'rework_required'
        : params.input.toStageKey === 'quality_check'
          ? 'awaiting_qc'
          : 'in_progress';

      await conn.execute(`UPDATE job_cards SET current_stage_key = ?, updated_by = ? WHERE id = ?`, [
        params.input.toStageKey,
        params.auth.user.id,
        params.jobCardId,
      ]);
      await conn.execute(`UPDATE production_jobs SET status = ? WHERE id = ?`, [
        nextJobStatus,
        card.pj_id,
      ]);

      await conn.execute(
        `UPDATE production_tasks SET status = 'ready' WHERE job_card_id = ? AND stage_key = ? AND status = 'pending'`,
        [params.jobCardId, params.input.toStageKey],
      );

      await conn.execute(
        `INSERT INTO production_status_history (
           job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          params.jobCardId,
          fromStage,
          params.input.toStageKey,
          params.auth.user.id,
          sanitizePlainText(params.input.reason, 500) || null,
          sanitizePlainText(params.input.notes, 1000) || `Moved stage ${fromStage} -> ${params.input.toStageKey}`,
          params.input.isCustomerVisible ? 1 : 0,
        ],
      );

      await this.syncOrderProductionContractTx(conn, Number(card.order_id), params.auth.user.id);

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_STAGE_TRANSITIONED',
        entityType: 'job_cards',
        entityId: params.jobCardId,
        summary: `Job Card ${card.job_card_number} moved ${fromStage} -> ${params.input.toStageKey}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async holdJob(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: { reasonCode: HoldReasonCode; reason: string };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      await conn.execute(
        `UPDATE production_jobs SET status = 'on_hold', hold_reason_code = ?, hold_reason = ?, held_by = ?, held_at = NOW() WHERE id = ?`,
        [params.input.reasonCode, sanitizePlainText(params.input.reason, 500), params.auth.user.id, card.pj_id],
      );
      await conn.execute(
        `UPDATE job_cards SET is_on_hold = 1, hold_reason_code = ?, hold_reason = ?, updated_by = ? WHERE id = ?`,
        [params.input.reasonCode, sanitizePlainText(params.input.reason, 500), params.auth.user.id, params.jobCardId],
      );
      await conn.execute(
        `UPDATE production_tasks SET status = 'on_hold' WHERE job_card_id = ? AND status IN ('ready', 'in_progress', 'paused')`,
        [params.jobCardId],
      );
      await conn.execute(
        `INSERT INTO production_status_history (
           job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
         ) VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [
          params.jobCardId,
          card.current_stage_key,
          card.current_stage_key,
          params.auth.user.id,
          params.input.reasonCode,
          `Production placed on hold: ${sanitizePlainText(params.input.reason, 500)}`,
        ],
      );
      await this.syncOrderProductionContractTx(conn, Number(card.order_id), params.auth.user.id);
      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_JOB_HELD',
        entityType: 'production_jobs',
        entityId: Number(card.pj_id),
        summary: `Placed ${card.job_card_number} on hold (${params.input.reasonCode})`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });
      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async resumeJob(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: { resolutionNotes: string; targetStageKey?: ProductionStageKey };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const preRows = await queryRows<RowDataPacket[]>(
      `SELECT pj.order_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? LIMIT 1`,
      [params.jobCardId],
    );
    if (!preRows[0]) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

    const eligibility = await this.evaluateOrderEligibility(Number(preRows[0].order_id));
    if (!eligibility.canReleaseExecution) {
      throw new AppError(
        `Cannot resume production while order/artwork blockers remain: ${eligibility.blockers.map((b) => b.messageEn).join(' ')}`,
        422,
        eligibility.blockers[0]?.code || 'RESUME_BLOCKED',
      );
    }

    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const nextStage = params.input.targetStageKey ?? (String(card.current_stage_key) as ProductionStageKey);

      await conn.execute(
        `UPDATE production_jobs
         SET status = 'in_progress', production_release_eligible = 1, blocking_reason = NULL,
             hold_reason_code = NULL, hold_reason = NULL, resumed_by = ?, resumed_at = NOW()
         WHERE id = ?`,
        [params.auth.user.id, card.pj_id],
      );
      await conn.execute(
        `UPDATE job_cards
         SET is_on_hold = 0, hold_reason_code = NULL, hold_reason = NULL,
             current_stage_key = ?, updated_by = ?
         WHERE id = ?`,
        [nextStage, params.auth.user.id, params.jobCardId],
      );
      await conn.execute(
        `UPDATE production_tasks SET status = 'ready' WHERE job_card_id = ? AND status IN ('on_hold', 'blocked')`,
        [params.jobCardId],
      );
      await conn.execute(
        `INSERT INTO production_status_history (
           job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
         ) VALUES (?, ?, ?, ?, 'hold_resumed', ?, 1)`,
        [
          params.jobCardId,
          card.current_stage_key,
          nextStage,
          params.auth.user.id,
          `Production hold resolved: ${sanitizePlainText(params.input.resolutionNotes, 500)}`,
        ],
      );

      await this.syncOrderProductionContractTx(conn, Number(card.order_id), params.auth.user.id);
      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_JOB_RESUMED',
        entityType: 'production_jobs',
        entityId: Number(card.pj_id),
        summary: `Resumed ${card.job_card_number}: ${params.input.resolutionNotes}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });
      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async addTask(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      stageKey: ProductionStageKey;
      operationType: string;
      taskNameEn: string;
      taskNameBn?: string | null;
      sequenceOrder: number;
      dependsOnTaskId?: number | null;
      isParallelAllowed: boolean;
      isMandatory: boolean;
      assignedStaffId?: number | null;
      machineId?: number | null;
      plannedQuantity: number;
      completionRequirements?: string | null;
      isOutsourced: boolean;
      outsourcedSupplierName?: string | null;
      outsourcedExpectedReturn?: string | null;
      outsourcedCostEstimate?: number | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.production_job_id, jc.quantity_target, jc.job_card_number
         FROM job_cards jc WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO production_tasks (
           job_card_id, stage_key, operation_type, task_name_en, task_name_bn,
           sequence_order, depends_on_task_id, is_parallel_allowed, is_mandatory,
           assigned_staff_id, machine_id, status, planned_quantity, completion_requirements,
           is_outsourced, outsourced_supplier_name, outsourced_expected_return, outsourced_cost_estimate
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
        [
          params.jobCardId,
          params.input.stageKey,
          params.input.operationType,
          sanitizePlainText(params.input.taskNameEn, 180),
          params.input.taskNameBn ? sanitizePlainText(params.input.taskNameBn, 180) : null,
          params.input.sequenceOrder,
          params.input.dependsOnTaskId ?? null,
          params.input.isParallelAllowed ? 1 : 0,
          params.input.isMandatory ? 1 : 0,
          params.input.assignedStaffId ?? null,
          params.input.machineId ?? null,
          params.input.plannedQuantity || Number(card.quantity_target ?? 0),
          params.input.completionRequirements ?? null,
          params.input.isOutsourced ? 1 : 0,
          params.input.outsourcedSupplierName ?? null,
          params.input.outsourcedExpectedReturn ?? null,
          params.input.outsourcedCostEstimate ?? null,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_TASK_ADDED',
        entityType: 'job_cards',
        entityId: params.jobCardId,
        summary: `Added task #${res.insertId} (${params.input.taskNameEn}) to ${card.job_card_number}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.production_job_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async performTaskAction(params: {
    auth: AuthContextData;
    taskId: number;
    input: {
      action: 'start' | 'pause' | 'resume' | 'log_progress' | 'complete' | 'flag_exception' | 'cancel';
      processedQuantity?: number;
      acceptedQuantity?: number;
      rejectedQuantity?: number;
      wastedQuantity?: number;
      wastageType?: WastageType;
      wastageUnit?: string;
      durationSeconds?: number;
      notes?: string | null;
      operationDetails?: Record<string, unknown>;
      exceptionReason?: string | null;
      outsourcedReceivedQty?: number;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [taskRows] = await conn.execute<RowDataPacket[]>(
        `SELECT pt.*, jc.production_job_id, jc.order_id, jc.is_on_hold, jc.quantity_target,
                jc.quantity_processed, jc.quantity_accepted, jc.quantity_rejected,
                jc.quantity_wasted, jc.quantity_completed, jc.quantity_packaged,
                jc.assigned_to AS card_assigned_to, jc.job_card_number,
                pj.status AS pj_status, pj.production_release_eligible,
                dep.status AS dependency_status
         FROM production_tasks pt
         JOIN job_cards jc ON jc.id = pt.job_card_id
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         LEFT JOIN production_tasks dep ON dep.id = pt.depends_on_task_id
         WHERE pt.id = ? FOR UPDATE`,
        [params.taskId],
      );
      const task = taskRows[0];
      if (!task) throw new AppError('Production task not found.', 404, 'PRODUCTION_TASK_NOT_FOUND');

      const hasFullManage =
        this.hasViewAllAccess(params.auth) ||
        params.auth.permissions.includes('production.manage_job_cards');
      const isTaskOperator =
        Number(task.assigned_staff_id) === params.auth.user.id ||
        Number(task.card_assigned_to) === params.auth.user.id;
      if (!hasFullManage && !isTaskOperator) {
        throw new AppError(
          'You can only execute production tasks assigned to you.',
          403,
          'FORBIDDEN_TASK_EXECUTION',
        );
      }

      if (
        (params.input.action === 'start' || params.input.action === 'complete') &&
        !task.production_release_eligible
      ) {
        throw new AppError(
          'This job is in draft planning mode until order artwork and advance prerequisites pass.',
          422,
          'JOB_NOT_RELEASE_ELIGIBLE',
        );
      }

      const check = validateTaskAction({
        currentStatus: String(task.status) as ProductionTaskStatus,
        action: params.input.action,
        jobIsOnHold: Boolean(task.is_on_hold) || task.pj_status === 'on_hold',
        dependencyStatus: task.dependency_status ? (String(task.dependency_status) as ProductionTaskStatus) : null,
        isParallelAllowed: Boolean(task.is_parallel_allowed),
      });
      if (!check.allowed) {
        throw new AppError(check.messageEn, 422, check.code);
      }

      const dProc = params.input.processedQuantity ?? 0;
      const dAcc = params.input.acceptedQuantity ?? 0;
      const dRej = params.input.rejectedQuantity ?? 0;
      const dWaste = params.input.wastedQuantity ?? 0;

      const isFinalCountingOp =
        ['offset_printing', 'digital_printing', 'large_format_printing', 'packaging', 'quality_inspection'].includes(
          String(task.operation_type),
        ) && task.stage_key === 'packaging';

      const recon = reconcileProductionQuantities({
        targetQuantity: Number(task.quantity_target ?? 0),
        currentProcessed: Number(task.quantity_processed ?? 0),
        currentAccepted: Number(task.quantity_accepted ?? 0),
        currentRejected: Number(task.quantity_rejected ?? 0),
        currentWasted: Number(task.quantity_wasted ?? 0),
        currentCompleted: Number(task.quantity_completed ?? 0),
        currentPackaged: Number(task.quantity_packaged ?? 0),
        deltaProcessed: dProc,
        deltaAccepted: dAcc,
        deltaRejected: dRej,
        deltaWasted: Math.floor(dWaste),
        isFinalOutputStage: isFinalCountingOp,
      });

      if (!recon.allowed) {
        throw new AppError(recon.messageEn, 422, recon.code);
      }

      const nextTaskStatus = check.targetStatus;
      const mergedOpDetails = {
        ...parseJsonSafe<Record<string, unknown>>(task.operation_details_json, {}),
        ...(params.input.operationDetails ?? {}),
      };

      const startSet = params.input.action === 'start' ? ', started_at = COALESCE(started_at, NOW())' : '';
      const pauseSet = params.input.action === 'pause' ? ', paused_at = NOW()' : '';
      const compSet = params.input.action === 'complete' ? ', completed_at = NOW()' : '';

      await conn.execute(
        `UPDATE production_tasks
         SET status = ?,
             processed_quantity = processed_quantity + ?,
             accepted_quantity = accepted_quantity + ?,
             rejected_quantity = rejected_quantity + ?,
             actual_duration_seconds = actual_duration_seconds + ?,
             operation_details_json = ?,
             exception_reason = COALESCE(?, exception_reason),
             outsourced_received_qty = COALESCE(?, outsourced_received_qty),
             notes = COALESCE(?, notes)
             ${startSet} ${pauseSet} ${compSet}
         WHERE id = ?`,
        [
          nextTaskStatus,
          dProc,
          dAcc,
          dRej,
          params.input.durationSeconds ?? 0,
          JSON.stringify(mergedOpDetails),
          params.input.exceptionReason ?? null,
          params.input.outsourcedReceivedQty ?? null,
          params.input.notes ?? null,
          params.taskId,
        ],
      );

      await conn.execute(
        `UPDATE job_cards
         SET quantity_processed = ?,
             quantity_accepted = ?,
             quantity_rejected = ?,
             quantity_wasted = ?,
             quantity_completed = ?,
             updated_by = ?
         WHERE id = ?`,
        [
          recon.nextProcessed,
          recon.nextAccepted,
          recon.nextRejected,
          recon.nextWasted,
          recon.nextCompleted,
          params.auth.user.id,
          task.job_card_id,
        ],
      );

      if (params.input.action === 'start' && ['queued', 'released'].includes(String(task.pj_status))) {
        await conn.execute(`UPDATE production_jobs SET status = 'in_progress' WHERE id = ?`, [
          task.production_job_id,
        ]);
      }

      if (params.input.action === 'complete') {
        await conn.execute(
          `UPDATE production_tasks SET status = 'ready' WHERE depends_on_task_id = ? AND status = 'pending'`,
          [params.taskId],
        );
      }

      if (dWaste > 0) {
        await conn.execute(
          `INSERT INTO wastage_records (
             job_card_id, production_task_id, wastage_type, is_planned,
             wastage_quantity, measurement_unit_code, reason, reported_by
           ) VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
          [
            task.job_card_id,
            params.taskId,
            params.input.wastageType ?? 'printing',
            dWaste,
            params.input.wastageUnit || 'sheet',
            sanitizePlainText(params.input.notes, 500) || `Logged during ${task.task_name_en}`,
            params.auth.user.id,
          ],
        );
      }

      await conn.execute(
        `INSERT INTO production_logs (
           job_card_id, production_task_id, actor_user_id, stage_key, machine_id,
           action_type, message, processed_quantity, accepted_quantity, rejected_quantity,
           duration_seconds, metadata_json
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          task.job_card_id,
          params.taskId,
          params.auth.user.id,
          task.stage_key,
          task.machine_id ?? null,
          params.input.action,
          sanitizePlainText(params.input.notes, 1000) || `Task ${task.task_name_en}: ${params.input.action}`,
          dProc || null,
          dAcc || null,
          dRej || null,
          params.input.durationSeconds ?? null,
          params.input.operationDetails ? JSON.stringify(params.input.operationDetails) : null,
        ],
      );

      await this.syncOrderProductionContractTx(conn, Number(task.order_id), params.auth.user.id);

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_TASK_ACTION',
        entityType: 'production_tasks',
        entityId: params.taskId,
        summary: `Task #${params.taskId} (${task.job_card_number}) action=${params.input.action}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(task.production_job_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async createSchedule(params: {
    auth: AuthContextData;
    input: {
      jobCardId: number;
      productionTaskId?: number | null;
      machineId?: number | null;
      assignedStaffId?: number | null;
      scheduledStart: string;
      scheduledEnd: string;
      priority: ProductionPriority;
      notes?: string | null;
      allowSoftConflictOverride: boolean;
      overrideReason?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const canOverride = params.auth.permissions.includes('production.approve_corrections');
    const result = await withTransaction(async (conn) => {
      const [jcRows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.production_release_eligible, pj.job_number
         FROM job_cards jc
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         WHERE jc.id = ? FOR UPDATE`,
        [params.input.jobCardId],
      );
      const card = jcRows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      let operationType = 'general';
      let dependencyIncomplete = false;
      if (params.input.productionTaskId) {
        const [tRows] = await conn.execute<RowDataPacket[]>(
          `SELECT pt.operation_type, dep.status AS dep_status
           FROM production_tasks pt
           LEFT JOIN production_tasks dep ON dep.id = pt.depends_on_task_id
           WHERE pt.id = ? AND pt.job_card_id = ? LIMIT 1`,
          [params.input.productionTaskId, params.input.jobCardId],
        );
        if (tRows[0]) {
          operationType = String(tRows[0].operation_type);
          dependencyIncomplete = Boolean(
            tRows[0].dep_status && !['completed', 'cancelled'].includes(String(tRows[0].dep_status)),
          );
        }
      }

      const ctx = await productionRepository.loadScheduleConflictContextTx(
        conn,
        params.input.machineId ?? null,
        params.input.assignedStaffId ?? null,
      );

      const start = new Date(params.input.scheduledStart);
      const end = new Date(params.input.scheduledEnd);

      const validation = detectScheduleConflicts({
        proposedStart: start,
        proposedEnd: end,
        jobCardId: params.input.jobCardId,
        jobCardIsOnHold: Boolean(card.is_on_hold),
        jobReleaseEligible: Boolean(card.production_release_eligible),
        dependencyIncomplete,
        machine: ctx.machine,
        assignedStaffId: params.input.assignedStaffId ?? null,
        operationType,
        existingSchedules: ctx.existingSchedules,
        machineWindows: ctx.machineWindows,
        defaultShopStartHour: ctx.shopStartHour,
        defaultShopEndHour: ctx.shopEndHour,
      });

      if (!validation.canProceedWithSoftOverride) {
        throw new AppError(
          validation.conflicts.map((c) => c.messageEn).join(' '),
          409,
          validation.conflicts[0]?.code || 'SCHEDULE_HARD_CONFLICT',
        );
      }

      if (validation.conflicts.length > 0) {
        if (!params.input.allowSoftConflictOverride || !canOverride) {
          throw new AppError(
            `Schedule conflict warning: ${validation.conflicts.map((c) => c.messageEn).join(' ')}`,
            409,
            'SCHEDULE_SOFT_CONFLICT',
          );
        }
        if (!params.input.overrideReason || params.input.overrideReason.trim().length < 3) {
          throw new AppError(
            'Override reason is required to confirm a schedule with soft conflicts.',
            422,
            'OVERRIDE_REASON_REQUIRED',
          );
        }
      }

      const estDuration = ctx.machine
        ? estimateProductionDurationMinutes({
            workloadUnits: Number(card.quantity_target ?? 100),
            capacityPerHour: ctx.machine.capacityPerHour,
            setupDurationMinutes: ctx.machine.setupDurationMinutes,
          })
        : null;
      const slotMinutes = Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000));

      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO production_schedules (
           job_card_id, production_task_id, machine_id, assigned_staff_id,
           scheduled_start, scheduled_end, estimated_duration_minutes, priority,
           schedule_status, conflict_override_reason, conflict_override_by, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)`,
        [
          params.input.jobCardId,
          params.input.productionTaskId ?? null,
          params.input.machineId ?? null,
          params.input.assignedStaffId ?? null,
          toSqlDatetime(start),
          toSqlDatetime(end),
          estDuration?.estimatedMinutes ?? slotMinutes,
          params.input.priority,
          validation.conflicts.length > 0 ? sanitizePlainText(params.input.overrideReason, 500) : null,
          validation.conflicts.length > 0 ? params.auth.user.id : null,
          params.input.notes ? sanitizePlainText(params.input.notes, 500) : null,
          params.auth.user.id,
        ],
      );

      if (params.input.productionTaskId) {
        await conn.execute(
          `UPDATE production_tasks
           SET planned_start = ?, planned_end = ?,
               machine_id = COALESCE(?, machine_id),
               assigned_staff_id = COALESCE(?, assigned_staff_id)
           WHERE id = ?`,
          [
            toSqlDatetime(start),
            toSqlDatetime(end),
            params.input.machineId ?? null,
            params.input.assignedStaffId ?? null,
            params.input.productionTaskId,
          ],
        );
      }

      if (params.input.assignedStaffId) {
        await productionRepository.recordNotificationTx(conn, {
          recipientUserId: params.input.assignedStaffId,
          eventKey: 'production_scheduled',
          titleEn: `Production Shift Scheduled (${card.job_card_number})`,
          titleBn: `প্রোডাকশন সময়সূচি নির্ধারিত (${card.job_card_number})`,
          bodyEn: `Scheduled slot created for ${card.job_card_number} starting ${toSqlDatetime(start)}.`,
          bodyBn: `${card.job_card_number} জবের জন্য সময়সূচি নির্ধারণ করা হয়েছে।`,
          referenceType: 'production_job',
          referenceId: Number(card.pj_id),
        });
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_SCHEDULE_CREATED',
        entityType: 'production_schedules',
        entityId: res.insertId,
        summary: `Scheduled ${card.job_card_number} (${toSqlDatetime(start)} -> ${toSqlDatetime(end)})`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return { scheduleId: Number(res.insertId), durationEstimate: estDuration, conflicts: validation.conflicts };
    });

    return result;
  }

  async updateSchedule(params: {
    auth: AuthContextData;
    scheduleId: number;
    input: {
      machineId?: number | null;
      assignedStaffId?: number | null;
      scheduledStart?: string;
      scheduledEnd?: string;
      priority?: ProductionPriority;
      scheduleStatus?: 'scheduled' | 'in_progress' | 'completed' | 'rescheduled' | 'cancelled';
      notes?: string | null;
      allowSoftConflictOverride: boolean;
      overrideReason?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const canOverride = params.auth.permissions.includes('production.approve_corrections');
    return withTransaction(async (conn) => {
      const [sRows] = await conn.execute<RowDataPacket[]>(
        `SELECT ps.*, jc.is_on_hold, jc.job_card_number, pj.production_release_eligible
         FROM production_schedules ps
         JOIN job_cards jc ON jc.id = ps.job_card_id
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         WHERE ps.id = ? FOR UPDATE`,
        [params.scheduleId],
      );
      const existing = sRows[0];
      if (!existing) throw new AppError('Schedule slot not found.', 404, 'SCHEDULE_NOT_FOUND');

      const nextMachineId = params.input.machineId !== undefined ? params.input.machineId : existing.machine_id;
      const nextStaffId = params.input.assignedStaffId !== undefined ? params.input.assignedStaffId : existing.assigned_staff_id;
      const nextStart = params.input.scheduledStart ? new Date(params.input.scheduledStart) : new Date(existing.scheduled_start);
      const nextEnd = params.input.scheduledEnd ? new Date(params.input.scheduledEnd) : new Date(existing.scheduled_end);
      const nextStatus = params.input.scheduleStatus ?? existing.schedule_status;

      if (!['cancelled', 'completed'].includes(String(nextStatus))) {
        const ctx = await productionRepository.loadScheduleConflictContextTx(
          conn,
          nextMachineId ? Number(nextMachineId) : null,
          nextStaffId ? Number(nextStaffId) : null,
        );
        const validation = detectScheduleConflicts({
          proposedStart: nextStart,
          proposedEnd: nextEnd,
          scheduleIdToIgnore: params.scheduleId,
          jobCardId: Number(existing.job_card_id),
          jobCardIsOnHold: Boolean(existing.is_on_hold),
          jobReleaseEligible: Boolean(existing.production_release_eligible),
          dependencyIncomplete: false,
          machine: ctx.machine,
          assignedStaffId: nextStaffId ? Number(nextStaffId) : null,
          existingSchedules: ctx.existingSchedules,
          machineWindows: ctx.machineWindows,
          defaultShopStartHour: ctx.shopStartHour,
          defaultShopEndHour: ctx.shopEndHour,
        });

        if (!validation.canProceedWithSoftOverride) {
          throw new AppError(
            validation.conflicts.map((c) => c.messageEn).join(' '),
            409,
            validation.conflicts[0]?.code || 'SCHEDULE_HARD_CONFLICT',
          );
        }
        if (validation.conflicts.length > 0 && (!params.input.allowSoftConflictOverride || !canOverride)) {
          throw new AppError(
            validation.conflicts.map((c) => c.messageEn).join(' '),
            409,
            'SCHEDULE_SOFT_CONFLICT',
          );
        }
      }

      await conn.execute(
        `UPDATE production_schedules
         SET machine_id = ?, assigned_staff_id = ?, scheduled_start = ?, scheduled_end = ?,
             priority = ?, schedule_status = ?, notes = COALESCE(?, notes),
             conflict_override_reason = COALESCE(?, conflict_override_reason)
         WHERE id = ?`,
        [
          nextMachineId ?? null,
          nextStaffId ?? null,
          toSqlDatetime(nextStart),
          toSqlDatetime(nextEnd),
          params.input.priority ?? existing.priority,
          nextStatus,
          params.input.notes ?? null,
          params.input.overrideReason ?? null,
          params.scheduleId,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_SCHEDULE_UPDATED',
        entityType: 'production_schedules',
        entityId: params.scheduleId,
        summary: `Updated schedule #${params.scheduleId} (${existing.job_card_number})`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return { scheduleId: params.scheduleId, status: nextStatus };
    });
  }

  async updateMachineConfig(params: {
    auth: AuthContextData;
    machineId: number;
    input: {
      machineCategory?: string;
      operatingStatus?: string;
      capacityPerHour?: number | null;
      capacityUnit?: string;
      setupDurationMinutes?: number;
      operatingHours?: Record<string, unknown> | null;
      operatingInstructions?: string | null;
      maintenanceNotes?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM printing_machines WHERE id = ? FOR UPDATE`,
        [params.machineId],
      );
      const m = rows[0];
      if (!m) throw new AppError('Printing/production machine not found.', 404, 'MACHINE_NOT_FOUND');

      await conn.execute(
        `UPDATE printing_machines
         SET machine_category = COALESCE(?, machine_category),
             operating_status = COALESCE(?, operating_status),
             capacity_per_hour = ?,
             capacity_unit = COALESCE(?, capacity_unit),
             setup_duration_minutes = COALESCE(?, setup_duration_minutes),
             operating_hours_json = COALESCE(?, operating_hours_json),
             operating_instructions = COALESCE(?, operating_instructions),
             maintenance_notes = COALESCE(?, maintenance_notes),
             updated_by = ?
         WHERE id = ?`,
        [
          params.input.machineCategory ?? null,
          params.input.operatingStatus ?? null,
          params.input.capacityPerHour !== undefined ? params.input.capacityPerHour : m.capacity_per_hour,
          params.input.capacityUnit ?? null,
          params.input.setupDurationMinutes ?? null,
          params.input.operatingHours !== undefined ? JSON.stringify(params.input.operatingHours) : null,
          params.input.operatingInstructions ?? null,
          params.input.maintenanceNotes ?? null,
          params.auth.user.id,
          params.machineId,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'MACHINE_CONFIG_UPDATED',
        entityType: 'printing_machines',
        entityId: params.machineId,
        summary: `Updated machine ${m.name} (${m.machine_code}) status/capacity`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });
    });

    return productionRepository.listMachinesAndWindows();
  }

  async createMachineWindow(params: {
    auth: AuthContextData;
    machineId: number;
    input: {
      windowType: 'maintenance' | 'downtime' | 'unavailable' | 'available_override';
      reasonCode: string;
      jobCardId?: number | null;
      startsAt: string;
      endsAt?: string | null;
      notes: string;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    await withTransaction(async (conn) => {
      const [mRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id, name FROM printing_machines WHERE id = ? FOR UPDATE`,
        [params.machineId],
      );
      if (!mRows[0]) throw new AppError('Machine not found.', 404, 'MACHINE_NOT_FOUND');

      const start = new Date(params.input.startsAt);
      const end = params.input.endsAt ? new Date(params.input.endsAt) : null;
      const durationMins = end ? Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000)) : null;

      await conn.execute(
        `INSERT INTO machine_availability_windows (
           machine_id, window_type, reason_code, job_card_id, starts_at, ends_at,
           duration_minutes, notes, status, reported_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
        [
          params.machineId,
          params.input.windowType,
          params.input.reasonCode,
          params.input.jobCardId ?? null,
          toSqlDatetime(start),
          end ? toSqlDatetime(end) : null,
          durationMins,
          sanitizePlainText(params.input.notes, 500),
          params.auth.user.id,
        ],
      );

      if (params.input.windowType === 'maintenance') {
        await conn.execute(`UPDATE printing_machines SET operating_status = 'under_maintenance' WHERE id = ?`, [
          params.machineId,
        ]);
      } else if (params.input.windowType === 'downtime' || params.input.windowType === 'unavailable') {
        await conn.execute(
          `UPDATE printing_machines SET operating_status = 'temporarily_unavailable' WHERE id = ?`,
          [params.machineId],
        );
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'MACHINE_DOWNTIME_RECORDED',
        entityType: 'printing_machines',
        entityId: params.machineId,
        summary: `Recorded ${params.input.windowType} window for ${mRows[0].name}: ${params.input.notes}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });
    });

    return productionRepository.listMachinesAndWindows();
  }

  async resolveMachineWindow(params: {
    auth: AuthContextData;
    windowId: number;
    input: { status: 'resolved' | 'cancelled'; resolutionNotes: string };
    meta: { ipAddress: string; userAgent: string };
  }) {
    await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM machine_availability_windows WHERE id = ? FOR UPDATE`,
        [params.windowId],
      );
      const win = rows[0];
      if (!win) throw new AppError('Availability window not found.', 404, 'WINDOW_NOT_FOUND');

      await conn.execute(
        `UPDATE machine_availability_windows
         SET status = ?, resolution_notes = ?, resolved_by = ?, resolved_at = NOW(), ends_at = COALESCE(ends_at, NOW())
         WHERE id = ?`,
        [params.input.status, sanitizePlainText(params.input.resolutionNotes, 500), params.auth.user.id, params.windowId],
      );

      const [otherActive] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM machine_availability_windows WHERE machine_id = ? AND status = 'active'`,
        [win.machine_id],
      );
      if (Number(otherActive[0]?.cnt ?? 0) === 0) {
        await conn.execute(`UPDATE printing_machines SET operating_status = 'available' WHERE id = ?`, [
          win.machine_id,
        ]);
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'MACHINE_DOWNTIME_RESOLVED',
        entityType: 'machine_availability_windows',
        entityId: params.windowId,
        summary: `Resolved machine window #${params.windowId}: ${params.input.resolutionNotes}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });
    });

    return productionRepository.listMachinesAndWindows();
  }

  async updateMaterialRequirement(params: {
    auth: AuthContextData;
    materialRequirementId: number;
    input: {
      materialName?: string;
      materialCategory?: string;
      measurementUnitCode?: string;
      netRequiredQuantity: number;
      plannedWastageQuantity: number;
      setupWastageQuantity: number;
      overrideReason: string;
      impositionOverride?: Record<string, unknown> | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT pmr.*, jc.production_job_id, jc.active_version_number
         FROM production_material_requirements pmr
         JOIN job_cards jc ON jc.id = pmr.job_card_id
         WHERE pmr.id = ? FOR UPDATE`,
        [params.materialRequirementId],
      );
      const reqRow = rows[0];
      if (!reqRow) throw new AppError('Material requirement not found.', 404, 'MATERIAL_REQ_NOT_FOUND');

      const totalPlanned = new Decimal(params.input.netRequiredQuantity)
        .plus(params.input.plannedWastageQuantity)
        .plus(params.input.setupWastageQuantity)
        .toDecimalPlaces(4);

      await conn.execute(
        `UPDATE production_material_requirements
         SET material_name = COALESCE(?, material_name),
             material_category = COALESCE(?, material_category),
             measurement_unit_code = COALESCE(?, measurement_unit_code),
             net_required_quantity = ?,
             planned_wastage_quantity = ?,
             setup_wastage_quantity = ?,
             planned_quantity = ?,
             imposition_override_json = COALESCE(?, imposition_override_json),
             override_reason = ?,
             overridden_by = ?
         WHERE id = ?`,
        [
          params.input.materialName ?? null,
          params.input.materialCategory ?? null,
          params.input.measurementUnitCode ?? null,
          params.input.netRequiredQuantity,
          params.input.plannedWastageQuantity,
          params.input.setupWastageQuantity,
          Number(totalPlanned.toFixed(4)),
          params.input.impositionOverride ? JSON.stringify(params.input.impositionOverride) : null,
          sanitizePlainText(params.input.overrideReason, 500),
          params.auth.user.id,
          params.materialRequirementId,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'MATERIAL_REQUIREMENT_OVERRIDDEN',
        entityType: 'production_material_requirements',
        entityId: params.materialRequirementId,
        summary: `Updated material qty to ${totalPlanned.toFixed(2)}: ${params.input.overrideReason}`,
        oldValues: { plannedQuantity: reqRow.planned_quantity },
        newValues: { plannedQuantity: Number(totalPlanned.toFixed(4)) },
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(reqRow.production_job_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async createMaterialRequest(params: {
    auth: AuthContextData;
    materialRequirementId: number;
    input: {
      requestType:
        | 'reserve'
        | 'release_reservation'
        | 'issue'
        | 'additional_issue'
        | 'return'
        | 'consumption_confirm'
        | 'wastage';
      requestedQuantity: number;
      measurementUnitCode: string;
      notes?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT pmr.job_card_id, jc.production_job_id
         FROM production_material_requirements pmr
         JOIN job_cards jc ON jc.id = pmr.job_card_id
         WHERE pmr.id = ? FOR UPDATE`,
        [params.materialRequirementId],
      );
      const row = rows[0];
      if (!row) throw new AppError('Material requirement not found.', 404, 'MATERIAL_REQ_NOT_FOUND');

      const movementTypeKey = PHASE_11_MOVEMENT_TYPE_MAP[params.input.requestType];

      await conn.execute(
        `INSERT INTO production_material_requests (
           job_card_id, material_requirement_id, request_type, stock_movement_type_key,
           requested_quantity, measurement_unit_code, status, notes, requested_by
         ) VALUES (?, ?, ?, ?, ?, ?, 'pending_phase_11_inventory', ?, ?)`,
        [
          row.job_card_id,
          params.materialRequirementId,
          params.input.requestType,
          movementTypeKey,
          params.input.requestedQuantity,
          params.input.measurementUnitCode,
          params.input.notes ? sanitizePlainText(params.input.notes, 500) : null,
          params.auth.user.id,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'MATERIAL_REQUEST_LOGGED',
        entityType: 'production_material_requirements',
        entityId: params.materialRequirementId,
        summary: `Logged Phase 11 material ${params.input.requestType} request (${params.input.requestedQuantity} ${params.input.measurementUnitCode})`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(row.production_job_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async createQcInspection(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      productionTaskId?: number | null;
      batchLabel?: string | null;
      inspectionType: QcInspectionType;
      result: QcResult;
      inspectedQuantity: number;
      acceptedQuantity: number;
      rejectedQuantity: number;
      checklistResults: Array<{
        itemKey: string;
        labelEn: string;
        labelBn?: string;
        passed: boolean | null;
        notes?: string | null;
      }>;
      defectNotes?: string | null;
      correctiveAction?: string | null;
      finalizeNow: boolean;
      defects?: Array<{
        defectCategory: string;
        severity: 'minor' | 'major' | 'critical';
        affectedQuantity: number;
        description: string;
        recommendedAction?: string | null;
      }>;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    if (params.input.finalizeNow && !params.auth.permissions.includes('production.approve_qc')) {
      throw new AppError(
        'Finalizing QC inspections requires production.approve_qc permission.',
        403,
        'QC_APPROVAL_FORBIDDEN',
      );
    }

    if (params.input.acceptedQuantity + params.input.rejectedQuantity > params.input.inspectedQuantity) {
      throw new AppError(
        'Accepted plus rejected quantity cannot exceed inspected quantity.',
        422,
        'QC_QUANTITY_MISMATCH',
      );
    }

    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const inspectionNumber = await allocateNextDocumentNumber(conn, 'qc_inspection');
      const status = params.input.finalizeNow ? 'finalized' : 'draft';

      const [qcRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO quality_control_records (
           inspection_number, job_card_id, production_task_id, batch_label,
           inspector_id, approved_artwork_version_id, inspection_type, result,
           inspected_quantity, accepted_quantity, rejected_quantity,
           defect_notes, checklist_results_json, corrective_action, status,
           finalized_by, finalized_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          inspectionNumber,
          params.jobCardId,
          params.input.productionTaskId ?? null,
          params.input.batchLabel ?? null,
          params.auth.user.id,
          card.approved_artwork_version_id ?? null,
          params.input.inspectionType,
          params.input.result,
          params.input.inspectedQuantity,
          params.input.acceptedQuantity,
          params.input.rejectedQuantity,
          params.input.defectNotes ? sanitizePlainText(params.input.defectNotes, 2000) : null,
          JSON.stringify(params.input.checklistResults),
          params.input.correctiveAction ? sanitizePlainText(params.input.correctiveAction, 2000) : null,
          status,
          params.input.finalizeNow ? params.auth.user.id : null,
          params.input.finalizeNow ? new Date() : null,
        ],
      );
      const qcRecordId = Number(qcRes.insertId);

      for (const d of params.input.defects ?? []) {
        await conn.execute(
          `INSERT INTO quality_defects (
             qc_record_id, job_card_id, production_task_id, defect_category,
             severity, affected_quantity, description, recommended_action, status, reviewed_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
          [
            qcRecordId,
            params.jobCardId,
            params.input.productionTaskId ?? null,
            sanitizePlainText(d.defectCategory, 80),
            d.severity,
            d.affectedQuantity,
            sanitizePlainText(d.description, 1000),
            d.recommendedAction ? sanitizePlainText(d.recommendedAction, 500) : null,
            params.auth.user.id,
          ],
        );
      }

      if (params.input.finalizeNow) {
        if (params.input.result === 'rework_required' || params.input.result === 'rejected') {
          await conn.execute(`UPDATE production_jobs SET status = 'rework_required' WHERE id = ?`, [card.pj_id]);
          await conn.execute(
            `UPDATE job_cards SET quantity_rejected = quantity_rejected + ?, updated_by = ? WHERE id = ?`,
            [params.input.rejectedQuantity, params.auth.user.id, params.jobCardId],
          );
        } else {
          await conn.execute(
            `UPDATE job_cards
             SET quantity_accepted = GREATEST(quantity_accepted, ?),
                 quantity_completed = GREATEST(quantity_completed, ?),
                 updated_by = ?
             WHERE id = ?`,
            [
              params.input.acceptedQuantity,
              params.input.acceptedQuantity,
              params.auth.user.id,
              params.jobCardId,
            ],
          );
        }
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'QC_INSPECTION_RECORDED',
        entityType: 'quality_control_records',
        entityId: qcRecordId,
        summary: `QC ${inspectionNumber} (${params.input.result}, ${status}) on ${card.job_card_number}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async uploadQcEvidence(params: {
    auth: AuthContextData;
    qcRecordId: number;
    files: StagedEvidenceFile[];
    evidenceType: 'inspection_photo' | 'defect_photo' | 'measurement_record' | 'sample_ref' | 'supporting_doc';
    defectId?: number | null;
    notes?: string | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    if (!params.files || params.files.length === 0) {
      throw new AppError('At least one QC evidence file is required.', 422, 'QC_EVIDENCE_REQUIRED');
    }

    const qcRows = await queryRows<RowDataPacket[]>(
      `SELECT qc.job_card_id, jc.production_job_id FROM quality_control_records qc JOIN job_cards jc ON jc.id = qc.job_card_id WHERE qc.id = ? LIMIT 1`,
      [params.qcRecordId],
    );
    const qcRow = qcRows[0];
    if (!qcRow) {
      await Promise.all(params.files.map((f) => safeDeleteQcFile(f.path)));
      throw new AppError('QC inspection record not found.', 404, 'QC_RECORD_NOT_FOUND');
    }

    const promoted: Array<
      Awaited<ReturnType<typeof validateAndPromoteQcEvidenceFile>> & { size: number }
    > = [];
    try {
      for (const f of params.files) {
        const res = await validateAndPromoteQcEvidenceFile({
          stagedPath: f.path,
          originalName: f.originalname,
          fileSizeBytes: f.size,
          jobCardId: Number(qcRow.job_card_id),
        });
        promoted.push({ ...res, size: f.size });
      }
    } catch (err) {
      await Promise.all(params.files.map((f) => safeDeleteQcFile(f.path)));
      await Promise.all(promoted.map((p) => safeDeleteQcFile(p.absolutePath)));
      throw err;
    }

    await withTransaction(async (conn) => {
      for (const p of promoted) {
        await conn.execute(
          `INSERT INTO quality_inspection_evidence (
             evidence_uuid, qc_record_id, job_card_id, defect_id, evidence_type,
             original_filename, stored_filename, relative_path, mime_type,
             file_size_bytes, sha256_hash, notes, uploaded_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            p.evidenceUuid,
            params.qcRecordId,
            Number(qcRow.job_card_id),
            params.defectId ?? null,
            params.evidenceType,
            p.safeOriginalName,
            p.storedFilename,
            p.relativePath,
            p.mimeType,
            p.size,
            p.sha256Hash,
            params.notes ? sanitizePlainText(params.notes, 500) : null,
            params.auth.user.id,
          ],
        );
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'QC_EVIDENCE_UPLOADED',
        entityType: 'quality_control_records',
        entityId: params.qcRecordId,
        summary: `Uploaded ${promoted.length} private QC evidence file(s) for QC #${params.qcRecordId}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });
    });

    return this.getJobDetail(params.auth, Number(qcRow.production_job_id));
  }

  async authorizeAndLocateQcEvidence(params: {
    auth: AuthContextData;
    evidenceUuid: string;
  }) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT qie.*, jc.production_job_id
       FROM quality_inspection_evidence qie
       JOIN job_cards jc ON jc.id = qie.job_card_id
       WHERE qie.evidence_uuid = ? AND qie.is_archived = 0 LIMIT 1`,
      [params.evidenceUuid],
    );
    const evid = rows[0];
    if (!evid) throw new AppError('QC evidence file not found.', 404, 'QC_EVIDENCE_NOT_FOUND');

    const detail = await productionRepository.getJobFullDetail({
      jobId: Number(evid.production_job_id),
      canViewCosts: false,
    });
    if (!detail) throw new AppError('Production job not found.', 404, 'PRODUCTION_JOB_NOT_FOUND');
    this.assertJobAccess(params.auth, detail);

    const absPath = resolveSafeQcEvidencePath(String(evid.relative_path));
    await fs.access(absPath).catch(() => {
      throw new AppError('Stored QC evidence file missing on disk.', 404, 'FILE_MISSING_ON_DISK');
    });

    return {
      absPath,
      originalFilename: String(evid.original_filename),
      mimeType: String(evid.mime_type),
      fileSizeBytes: Number(evid.file_size_bytes),
    };
  }

  async createRework(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      qcRecordId?: number | null;
      defectId?: number | null;
      reason: string;
      affectedQuantity: number;
      assignedStaffId?: number | null;
      scheduledStart?: string | null;
      scheduledEnd?: string | null;
      requiresArtworkReapproval: boolean;
      reworkCostEstimate?: number | null;
      correctiveOperations?: Array<{
        stageKey: ProductionStageKey;
        operationType: string;
        taskNameEn: string;
        taskNameBn?: string | null;
      }>;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const reworkNumber = await allocateNextDocumentNumber(conn, 'rework');
      const [rwkRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO rework_records (
           rework_number, job_card_id, qc_record_id, defect_id, reason,
           affected_quantity, corrective_operations_json, status,
           assigned_staff_id, scheduled_start, scheduled_end,
           requires_artwork_reapproval, rework_cost_estimate, requested_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
        [
          reworkNumber,
          params.jobCardId,
          params.input.qcRecordId ?? null,
          params.input.defectId ?? null,
          sanitizePlainText(params.input.reason, 1000),
          params.input.affectedQuantity,
          params.input.correctiveOperations ? JSON.stringify(params.input.correctiveOperations) : null,
          params.input.assignedStaffId ?? null,
          params.input.scheduledStart ? toSqlDatetime(params.input.scheduledStart) : null,
          params.input.scheduledEnd ? toSqlDatetime(params.input.scheduledEnd) : null,
          params.input.requiresArtworkReapproval ? 1 : 0,
          params.input.reworkCostEstimate ?? null,
          params.auth.user.id,
        ],
      );

      await conn.execute(
        `UPDATE job_cards SET quantity_rework = quantity_rework + ?, updated_by = ? WHERE id = ?`,
        [params.input.affectedQuantity, params.auth.user.id, params.jobCardId],
      );
      await conn.execute(`UPDATE production_jobs SET status = 'rework_required' WHERE id = ?`, [
        card.pj_id,
      ]);

      if (params.input.defectId) {
        await conn.execute(`UPDATE quality_defects SET status = 'in_rework' WHERE id = ?`, [
          params.input.defectId,
        ]);
      }

      for (const [idx, op] of (params.input.correctiveOperations ?? []).entries()) {
        await conn.execute(
          `INSERT INTO production_tasks (
             job_card_id, stage_key, operation_type, task_name_en, task_name_bn,
             sequence_order, is_parallel_allowed, is_mandatory, assigned_staff_id,
             status, planned_quantity, notes
           ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, 'ready', ?, ?)`,
          [
            params.jobCardId,
            op.stageKey,
            op.operationType,
            `[Rework ${reworkNumber}] ${op.taskNameEn}`,
            op.taskNameBn ?? null,
            90 + idx,
            params.input.assignedStaffId ?? null,
            params.input.affectedQuantity,
            params.input.reason,
          ],
        );
      }

      if (params.input.reworkCostEstimate && params.input.reworkCostEstimate > 0) {
        await conn.execute(
          `INSERT INTO production_cost_records (
             job_card_id, cost_stage, cost_category, description, amount, valuation_status, source_ref, recorded_by
           ) VALUES (?, 'recorded_operational', 'rework', ?, ?, 'manual_estimate', ?, ?)`,
          [
            params.jobCardId,
            `Rework ${reworkNumber} estimated corrective cost`,
            params.input.reworkCostEstimate,
            `rework:${rwkRes.insertId}`,
            params.auth.user.id,
          ],
        );
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_REWORK_CREATED',
        entityType: 'rework_records',
        entityId: rwkRes.insertId,
        summary: `Created Rework ${reworkNumber} (${params.input.affectedQuantity} units) on ${card.job_card_number}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async resolveRework(params: {
    auth: AuthContextData;
    reworkId: number;
    input: { status: 'in_progress' | 'completed' | 'cancelled'; resolutionNotes: string; reworkQcRecordId?: number | null };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT rr.*, jc.production_job_id
         FROM rework_records rr
         JOIN job_cards jc ON jc.id = rr.job_card_id
         WHERE rr.id = ? FOR UPDATE`,
        [params.reworkId],
      );
      const rwk = rows[0];
      if (!rwk) throw new AppError('Rework record not found.', 404, 'REWORK_NOT_FOUND');

      await conn.execute(
        `UPDATE rework_records
         SET status = ?, resolution_notes = ?, rework_qc_record_id = COALESCE(?, rework_qc_record_id),
             resolved_by = CASE WHEN ? IN ('completed', 'cancelled') THEN ? ELSE resolved_by END,
             resolved_at = CASE WHEN ? IN ('completed', 'cancelled') THEN NOW() ELSE resolved_at END
         WHERE id = ?`,
        [
          params.input.status,
          sanitizePlainText(params.input.resolutionNotes, 1000),
          params.input.reworkQcRecordId ?? null,
          params.input.status,
          params.auth.user.id,
          params.input.status,
          params.reworkId,
        ],
      );

      if (rwk.defect_id && params.input.status === 'completed') {
        await conn.execute(`UPDATE quality_defects SET status = 'resolved', resolved_at = NOW() WHERE id = ?`, [
          rwk.defect_id,
        ]);
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_REWORK_UPDATED',
        entityType: 'rework_records',
        entityId: params.reworkId,
        summary: `Rework #${params.reworkId} -> ${params.input.status}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(rwk.production_job_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async createReprintRequest(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      reprintCategory: 'internal_correction' | 'quality_reprint' | 'customer_additional' | 'customer_spec_change';
      reason: string;
      reprintQuantity: number;
      customerChargeable: boolean;
      estimatedCost?: number | null;
      autoCreateJob: boolean;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id
         FROM job_cards jc
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const reprintNumber = await allocateNextDocumentNumber(conn, 'reprint');
      let orderAdjustmentId: number | null = null;
      if (params.input.customerChargeable && params.input.estimatedCost && params.input.estimatedCost > 0) {
        const [adjRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO order_adjustments (order_id, adjustment_type, amount, reason, created_by)
           VALUES (?, 'surcharge', ?, ?, ?)`,
          [
            card.order_id,
            params.input.estimatedCost,
            `Customer-requested reprint (${reprintNumber}): ${sanitizePlainText(params.input.reason, 300)}`,
            params.auth.user.id,
          ],
        );
        orderAdjustmentId = Number(adjRes.insertId);
      }

      const canApprove = this.hasViewAllAccess(params.auth) || params.auth.permissions.includes('production.manage_rework');
      const status = params.input.autoCreateJob && canApprove ? 'approved' : 'requested';

      const [rRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO reprint_requests (
           reprint_number, order_id, production_job_id, job_card_id,
           reprint_category, reason, reprint_quantity, approved_artwork_version_id,
           estimated_cost, customer_chargeable, order_adjustment_id, status,
           requested_by, approved_by, approved_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          reprintNumber,
          card.order_id,
          card.pj_id,
          params.jobCardId,
          params.input.reprintCategory,
          sanitizePlainText(params.input.reason, 500),
          params.input.reprintQuantity,
          card.approved_artwork_version_id ?? null,
          params.input.estimatedCost ?? null,
          params.input.customerChargeable ? 1 : 0,
          orderAdjustmentId,
          status,
          params.auth.user.id,
          status === 'approved' ? params.auth.user.id : null,
          status === 'approved' ? new Date() : null,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'REPRINT_REQUEST_CREATED',
        entityType: 'reprint_requests',
        entityId: rRes.insertId,
        summary: `Reprint request ${reprintNumber} (${params.input.reprintQuantity} pcs) on ${card.job_card_number}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    if (params.input.autoCreateJob) {
      const parentDetail = await this.getJobDetail(params.auth, jobId);
      const created = await this.createProductionJob({
        auth: params.auth,
        input: {
          orderId: Number(parentDetail.job.order_id),
          orderItemId: parentDetail.job.order_item_id ? Number(parentDetail.job.order_item_id) : null,
          jobType: 'reprint',
          batchLabel: `Reprint Batch`,
          plannedQuantity: params.input.reprintQuantity,
          priority: 'high',
          priorityReason: params.input.reason,
          planOnly: false,
          allowCreditRelease: false,
          specialInstructions: `Reprint authorized: ${params.input.reason}`,
        },
        meta: params.meta,
      });
      await withTransaction(async (conn) => {
        await conn.execute(
          `UPDATE reprint_requests SET status = 'job_created', created_job_id = ? WHERE job_card_id = ? AND created_job_id IS NULL ORDER BY id DESC LIMIT 1`,
          [created.job.id, params.jobCardId],
        );
      });
      return created;
    }

    return this.getJobDetail(params.auth, jobId);
  }

  async recordWastage(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      productionTaskId?: number | null;
      materialRequirementId?: number | null;
      wastageType: WastageType;
      isPlanned: boolean;
      wastageQuantity: number;
      measurementUnitCode: string;
      reason: string;
      supportingNotes?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      await conn.execute(
        `INSERT INTO wastage_records (
           job_card_id, production_task_id, material_requirement_id, wastage_type,
           is_planned, wastage_quantity, measurement_unit_code, reason, supporting_notes, reported_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          params.jobCardId,
          params.input.productionTaskId ?? null,
          params.input.materialRequirementId ?? null,
          params.input.wastageType,
          params.input.isPlanned ? 1 : 0,
          params.input.wastageQuantity,
          params.input.measurementUnitCode,
          sanitizePlainText(params.input.reason, 500),
          params.input.supportingNotes ? sanitizePlainText(params.input.supportingNotes, 1000) : null,
          params.auth.user.id,
        ],
      );

      if (params.input.materialRequirementId) {
        await conn.execute(
          `UPDATE production_material_requirements SET wasted_quantity = wasted_quantity + ? WHERE id = ?`,
          [params.input.wastageQuantity, params.input.materialRequirementId],
        );
      }

      if (!params.input.isPlanned) {
        await conn.execute(
          `UPDATE job_cards SET quantity_wasted = quantity_wasted + ?, updated_by = ? WHERE id = ?`,
          [Math.round(params.input.wastageQuantity), params.auth.user.id, params.jobCardId],
        );
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_WASTAGE_RECORDED',
        entityType: 'job_cards',
        entityId: params.jobCardId,
        summary: `Logged ${params.input.wastageQuantity} ${params.input.measurementUnitCode} wastage (${params.input.wastageType})`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async recordCost(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      costStage: CostStage;
      costCategory: CostCategory;
      description: string;
      amount: number | null;
      valuationStatus: 'calculated' | 'manual_estimate' | 'unavailable_pending_phase11' | 'verified';
      sourceRef?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.production_job_id FROM job_cards jc WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      if (!rows[0]) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      await conn.execute(
        `INSERT INTO production_cost_records (
           job_card_id, cost_stage, cost_category, description, amount,
           valuation_status, source_ref, recorded_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          params.jobCardId,
          params.input.costStage,
          params.input.costCategory,
          sanitizePlainText(params.input.description, 255),
          params.input.amount,
          params.input.valuationStatus,
          params.input.sourceRef ?? null,
          params.auth.user.id,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_COST_RECORDED',
        entityType: 'job_cards',
        entityId: params.jobCardId,
        summary: `Recorded ${params.input.costStage} ${params.input.costCategory} cost entry`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(rows[0].production_job_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async createChangeRequest(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      changeType:
        | 'machine_reassignment'
        | 'staff_reassignment'
        | 'schedule_change'
        | 'material_substitution'
        | 'quantity_adjustment'
        | 'finishing_adjustment'
        | 'file_replacement';
      reason: string;
      requiresCustomerReapproval: boolean;
      requestedValue: Record<string, unknown>;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO production_change_requests (
           job_card_id, change_type, previous_value_json, requested_value_json,
           reason, requires_customer_reapproval, status, requested_by, approved_by, approved_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          params.jobCardId,
          params.input.changeType,
          JSON.stringify({ version: card.active_version_number, stage: card.current_stage_key }),
          JSON.stringify(params.input.requestedValue),
          sanitizePlainText(params.input.reason, 500),
          params.input.requiresCustomerReapproval ? 1 : 0,
          params.input.requiresCustomerReapproval ? 'pending_approval' : 'applied',
          params.auth.user.id,
          params.input.requiresCustomerReapproval ? null : params.auth.user.id,
          params.input.requiresCustomerReapproval ? null : new Date(),
        ],
      );

      if (params.input.requiresCustomerReapproval) {
        await conn.execute(
          `UPDATE production_jobs SET status = 'on_hold', hold_reason_code = 'customer_request', hold_reason = ? WHERE id = ?`,
          [`Change requires customer re-approval: ${params.input.reason}`, card.pj_id],
        );
        await conn.execute(
          `UPDATE job_cards SET is_on_hold = 1, hold_reason_code = 'customer_request', hold_reason = ? WHERE id = ?`,
          [params.input.reason, params.jobCardId],
        );
        await this.syncOrderProductionContractTx(conn, Number(card.order_id), params.auth.user.id);
      }

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_CHANGE_LOGGED',
        entityType: 'production_change_requests',
        entityId: res.insertId,
        summary: `Change request (${params.input.changeType}) on ${card.job_card_number}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async createPackage(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      packagingType: string;
      packagingInstructions?: string | null;
      unitsPerPackage: number;
      packageCount: number;
      totalPackagedQuantity: number;
      lengthCm?: number | null;
      widthCm?: number | null;
      heightCm?: number | null;
      weightKg?: number | null;
      packagingMaterialNotes?: string | null;
      markHandoverReady: boolean;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id FROM job_cards jc JOIN production_jobs pj ON pj.id = jc.production_job_id WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const packageCode = await allocateNextDocumentNumber(conn, 'production_package');
      const status = params.input.markHandoverReady ? 'handover_ready' : 'packaged';

      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO production_packages (
           job_card_id, package_code, packaging_type, packaging_instructions,
           units_per_package, package_count, total_packaged_quantity,
           length_cm, width_cm, height_cm, weight_kg, packaging_material_notes,
           status, packaged_by, packaged_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          params.jobCardId,
          packageCode,
          sanitizePlainText(params.input.packagingType, 80),
          params.input.packagingInstructions ?? null,
          params.input.unitsPerPackage,
          params.input.packageCount,
          params.input.totalPackagedQuantity,
          params.input.lengthCm ?? null,
          params.input.widthCm ?? null,
          params.input.heightCm ?? null,
          params.input.weightKg ?? null,
          params.input.packagingMaterialNotes ?? null,
          status,
          params.auth.user.id,
        ],
      );

      await conn.execute(
        `UPDATE job_cards
         SET quantity_packaged = quantity_packaged + ?,
             quantity_delivery_ready = quantity_delivery_ready + ?,
             updated_by = ?
         WHERE id = ?`,
        [
          params.input.totalPackagedQuantity,
          params.input.markHandoverReady ? params.input.totalPackagedQuantity : 0,
          params.auth.user.id,
          params.jobCardId,
        ],
      );

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_PACKAGE_CREATED',
        entityType: 'production_packages',
        entityId: res.insertId,
        summary: `Created package ${packageCode} (${params.input.totalPackagedQuantity} units) for ${card.job_card_number}`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async completeProduction(params: {
    auth: AuthContextData;
    jobCardId: number;
    input: {
      completionNotes?: string | null;
      confirmDeliveryHandover: boolean;
      handoverNotes?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const jobId = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT jc.*, pj.id AS pj_id, pj.order_id, o.requires_artwork, o.order_number, c.user_id AS customer_user_id
         FROM job_cards jc
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         JOIN orders o ON o.id = pj.order_id
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE jc.id = ? FOR UPDATE`,
        [params.jobCardId],
      );
      const card = rows[0];
      if (!card) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

      const [qcRows] = await conn.execute<RowDataPacket[]>(
        `SELECT result, inspection_type, accepted_quantity FROM quality_control_records WHERE job_card_id = ? AND status = 'finalized'`,
        [params.jobCardId],
      );
      const [critRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM quality_defects WHERE job_card_id = ? AND severity = 'critical' AND status = 'open'`,
        [params.jobCardId],
      );
      const [rwkRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM rework_records WHERE job_card_id = ? AND status IN ('pending', 'in_progress')`,
        [params.jobCardId],
      );

      const artworkGate = Boolean(card.requires_artwork)
        ? await artworkService.evaluateOrderReadinessGate(Number(card.order_id))
        : {
            canReleaseOrderToProduction: true,
            readyCount: 0,
            totalArtworkItems: 0,
            blockers: [],
          };

      const gate = evaluateQualityAndCompletionGate({
        finalizedQcRecords: qcRows.map((q) => ({
          result: q.result as QcResult,
          inspectionType: String(q.inspection_type),
          acceptedQuantity: Number(q.accepted_quantity ?? 0),
        })),
        openCriticalDefectsCount: Number(critRows[0]?.cnt ?? 0),
        openReworkCount: Number(rwkRows[0]?.cnt ?? 0),
        isOnHold: Boolean(card.is_on_hold),
        requiresArtwork: Boolean(card.requires_artwork),
        artworkReady: artworkGate.canReleaseOrderToProduction,
        quantityTarget: Number(card.quantity_target ?? 0),
        quantityCompleted: Number(card.quantity_completed ?? 0),
        quantityPackaged: Number(card.quantity_packaged ?? 0),
      });

      if (!gate.completionGateCleared) {
        throw new AppError(
          `Production completion blocked: ${gate.blockers.map((b) => b.messageEn).join(' ')}`,
          422,
          gate.blockers[0]?.code || 'PRODUCTION_COMPLETION_GATE_BLOCKED',
        );
      }

      const fromStage = String(card.current_stage_key);
      await conn.execute(
        `UPDATE job_cards
         SET current_stage_key = 'ready_for_dispatch',
             quantity_delivery_ready = GREATEST(quantity_delivery_ready, quantity_packaged),
             updated_by = ?
         WHERE id = ?`,
        [params.auth.user.id, params.jobCardId],
      );

      await conn.execute(
        `UPDATE production_jobs
         SET status = 'completed',
             completed_by = ?,
             completed_at = NOW(),
             handover_ready = ?,
             handover_confirmed_at = CASE WHEN ? = 1 THEN NOW() ELSE NULL END,
             handover_confirmed_by = CASE WHEN ? = 1 THEN ? ELSE NULL END,
             handover_notes = ?
         WHERE id = ?`,
        [
          params.auth.user.id,
          params.input.confirmDeliveryHandover ? 1 : 0,
          params.input.confirmDeliveryHandover ? 1 : 0,
          params.input.confirmDeliveryHandover ? 1 : 0,
          params.auth.user.id,
          params.input.handoverNotes ? sanitizePlainText(params.input.handoverNotes, 500) : null,
          card.pj_id,
        ],
      );

      await conn.execute(
        `UPDATE production_tasks SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
         WHERE job_card_id = ? AND status IN ('pending', 'ready', 'in_progress', 'paused')`,
        [params.jobCardId],
      );

      await conn.execute(
        `UPDATE production_schedules SET schedule_status = 'completed'
         WHERE job_card_id = ? AND schedule_status IN ('scheduled', 'in_progress')`,
        [params.jobCardId],
      );

      await conn.execute(
        `INSERT INTO production_status_history (
           job_card_id, from_stage_key, to_stage_key, changed_by, transition_reason, notes, is_customer_visible
         ) VALUES (?, ?, 'ready_for_dispatch', ?, 'production_completed', ?, 1)`,
        [
          params.jobCardId,
          fromStage,
          params.auth.user.id,
          sanitizePlainText(params.input.completionNotes, 1000) ||
            'Production, QC, and packaging completed; ready for dispatch handover.',
        ],
      );

      await this.syncOrderProductionContractTx(conn, Number(card.order_id), params.auth.user.id);

      await productionRepository.recordNotificationTx(conn, {
        recipientUserId: card.customer_user_id ? Number(card.customer_user_id) : null,
        eventKey: 'production_ready_for_delivery',
        titleEn: `Order Ready for Dispatch (${card.order_number})`,
        titleBn: `অর্ডার ডেলিভারির জন্য প্রস্তুত (${card.order_number})`,
        bodyEn: `Printing, finishing, quality control, and packaging for Order ${card.order_number} are complete.`,
        bodyBn: `আপনার অর্ডার ${card.order_number}-এর প্রিন্টিং, মান যাচাই ও প্যাকেজিং সম্পন্ন হয়েছে।`,
        referenceType: 'order',
        referenceId: Number(card.order_id),
      });

      await productionRepository.writeAuditLogTx(conn, {
        actorUserId: params.auth.user.id,
        actionType: 'PRODUCTION_JOB_COMPLETED',
        entityType: 'production_jobs',
        entityId: Number(card.pj_id),
        summary: `Completed ${card.job_card_number} and marked ready_for_dispatch`,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });

      return Number(card.pj_id);
    });

    return this.getJobDetail(params.auth, jobId);
  }

  async getCustomerOrderProductionTracking(params: {
    auth: AuthContextData;
    orderIdOrNumber: string | number;
  }): Promise<CustomerOrderProductionTracking> {
    const raw = String(params.orderIdOrNumber).trim();
    const isNum = /^\d+$/.test(raw);
    const oRows = await queryRows<RowDataPacket[]>(
      `SELECT o.id, o.order_number, o.production_status_contract, o.expected_delivery_date, c.user_id AS customer_user_id
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE ${isNum ? 'o.id = ?' : 'o.order_number = ?'} LIMIT 1`,
      [isNum ? Number(raw) : raw],
    );
    const order = oRows[0];
    if (!order) throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');

    const isStaff =
      params.auth.roles.includes('super_admin') ||
      params.auth.roles.includes('admin') ||
      params.auth.permissions.includes('orders.view_all') ||
      params.auth.permissions.includes('production.view_all');
    if (!isStaff && Number(order.customer_user_id) !== params.auth.user.id) {
      throw new AppError('You do not have permission to view this order production tracking.', 403, 'FORBIDDEN_ORDER_ACCESS');
    }

    const jobRows = await queryRows<RowDataPacket[]>(
      `SELECT pj.job_number, pj.status, pj.handover_ready,
              jc.id AS card_id, jc.job_card_number, jc.current_stage_key, jc.quantity_target,
              jc.quantity_completed, jc.is_on_hold, jc.product_name_en_snapshot, jc.product_name_bn_snapshot,
              pj.batch_label,
              (SELECT MIN(ps.scheduled_start) FROM production_schedules ps WHERE ps.job_card_id = jc.id AND ps.schedule_status IN ('scheduled', 'in_progress')) AS sched_start,
              (SELECT MAX(ps.scheduled_end) FROM production_schedules ps WHERE ps.job_card_id = jc.id AND ps.schedule_status IN ('scheduled', 'in_progress')) AS sched_end
       FROM production_jobs pj
       JOIN job_cards jc ON jc.production_job_id = pj.id
       WHERE pj.order_id = ? AND pj.status <> 'cancelled'
       ORDER BY pj.id ASC`,
      [order.id],
    );

    const cardIds = jobRows.map((j) => Number(j.card_id));
    const histRows =
      cardIds.length > 0
        ? await queryRows<RowDataPacket[]>(
            `SELECT psh.job_card_id, psh.to_stage_key, psh.notes, psh.created_at
             FROM production_status_history psh
             WHERE psh.job_card_id IN (${cardIds.map(() => '?').join(',')}) AND psh.is_customer_visible = 1
             ORDER BY psh.created_at DESC`,
            cardIds,
          )
        : [];

    const maxIdx = jobRows.reduce(
      (acc, r) => Math.max(acc, STAGE_INDEX[String(r.current_stage_key) as ProductionStageKey] ?? 0),
      0,
    );
    const anyHold = jobRows.some((r) => Boolean(r.is_on_hold) || r.status === 'on_hold');
    const allHandover = jobRows.length > 0 && jobRows.every((r) => r.status === 'completed' && Boolean(r.handover_ready));
    const highestStage: ProductionStageKey =
      jobRows.length === 0
        ? 'pre_press'
        : (Object.entries(STAGE_INDEX).find(([, idx]) => idx === maxIdx)?.[0] as ProductionStageKey) || 'pre_press';

    const label = STAGE_LABELS[highestStage];
    const progress =
      jobRows.length === 0
        ? 0
        : Math.round(
            jobRows.reduce(
              (sum, j) =>
                sum +
                computeOverallProductionProgressPercent(
                  String(j.current_stage_key) as ProductionStageKey,
                  String(j.status),
                ),
              0,
            ) / jobRows.length,
          );

    const milestones = [
      { key: 'pre_press', labelEn: 'Pre-Press & Setup', labelBn: 'প্রি-প্রেস ও সেটআপ', minIdx: 0 },
      { key: 'printing', labelEn: 'Printing', labelBn: 'প্রিন্টিং', minIdx: 3 },
      { key: 'finishing', labelEn: 'Cutting & Finishing', labelBn: 'কাটিং ও ফিনিশিং', minIdx: 4 },
      { key: 'quality_check', labelEn: 'Quality Check', labelBn: 'মান যাচাই (QC)', minIdx: 7 },
      { key: 'packaging', labelEn: 'Packaging & Handover', labelBn: 'প্যাকেজিং ও হ্যান্ডওভার', minIdx: 8 },
    ].map((m, i, arr) => {
      const nextMin = arr[i + 1]?.minIdx ?? 99;
      const completed = jobRows.length > 0 && (allHandover || maxIdx >= nextMin);
      const active = jobRows.length > 0 && !completed && maxIdx >= m.minIdx;
      return {
        key: m.key,
        labelEn: m.labelEn,
        labelBn: m.labelBn,
        completed,
        active,
      };
    });

    return {
      orderId: Number(order.id),
      orderNumber: String(order.order_number),
      productionStatusContract: String(order.production_status_contract || 'not_started'),
      overallProgressPercent: progress,
      currentCustomerStageKey: jobRows.length === 0 ? 'not_started' : highestStage,
      currentCustomerStageEn: jobRows.length === 0 ? 'Not Started in Press' : label.customerEn,
      currentCustomerStageBn: jobRows.length === 0 ? 'এখনো প্রেসে শুরু হয়নি' : label.customerBn,
      expectedDeliveryDate: order.expected_delivery_date
        ? String(order.expected_delivery_date).slice(0, 10)
        : null,
      isOnHold: anyHold,
      qualityChecked: maxIdx >= STAGE_INDEX.packaging || allHandover,
      readyForDelivery: allHandover,
      jobs: jobRows.map((j) => {
        const sKey = String(j.current_stage_key) as ProductionStageKey;
        const sLbl = STAGE_LABELS[sKey];
        const cardIdx = STAGE_INDEX[sKey] ?? 0;
        const completedStages = (Object.keys(STAGE_INDEX) as ProductionStageKey[]).filter(
          (k) => STAGE_INDEX[k] < cardIdx || (j.status === 'completed' && STAGE_INDEX[k] <= cardIdx),
        );
        return {
          jobNumber: String(j.job_number),
          jobCardNumber: String(j.job_card_number),
          productNameEn: String(j.product_name_en_snapshot || 'Print Product'),
          productNameBn: String(j.product_name_bn_snapshot || 'প্রিন্ট পণ্য'),
          batchLabel: j.batch_label ? String(j.batch_label) : null,
          quantityTarget: Number(j.quantity_target ?? 0),
          quantityCompleted: Number(j.quantity_completed ?? 0),
          currentStageKey: sKey,
          currentStageLabelEn: sLbl.customerEn,
          currentStageLabelBn: sLbl.customerBn,
          status: String(j.status) as ProductionJobStatus,
          isOnHold: Boolean(j.is_on_hold),
          scheduledWindow:
            j.sched_start && j.sched_end
              ? { start: new Date(j.sched_start).toISOString(), end: new Date(j.sched_end).toISOString() }
              : null,
          stagesCompleted: completedStages,
        };
      }),
      milestones,
      timeline: histRows.map((h) => {
        const sk = String(h.to_stage_key) as ProductionStageKey;
        return {
          stageKey: sk,
          labelEn: STAGE_LABELS[sk]?.customerEn ?? sk,
          labelBn: STAGE_LABELS[sk]?.customerBn ?? sk,
          notes: h.notes ? String(h.notes) : null,
          changedAt: new Date(h.created_at).toISOString(),
        };
      }),
    };
  }
}

export const productionService = new ProductionService();
