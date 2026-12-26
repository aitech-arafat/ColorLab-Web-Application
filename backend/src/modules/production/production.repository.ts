import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { queryRows, type SqlParam } from '../../config/database.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { buildProductionCostSummary } from './production.costing.js';
import type {
  ExistingScheduleSlot,
  MachineScheduleSnapshot,
  MachineWindowSlot,
} from './production.scheduling.js';
import type {
  MachineCategory,
  MachineOperatingStatus,
  ProductionJobListItem,
  ProductionJobStatus,
  ProductionJobType,
  ProductionPriority,
  ProductionStageDefinition,
  ProductionStageKey,
} from './production.types.js';

export function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

export function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const parsed = new Date(String(val));
  return Number.isNaN(parsed.getTime()) ? String(val) : parsed.toISOString();
}

export function toSqlDatetime(val: Date | string): string {
  const d = val instanceof Date ? val : new Date(val);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

export class ProductionRepository {
  async writeAuditLogTx(
    conn: PoolConnection,
    params: {
      actorUserId: number;
      actionType: string;
      entityType: string;
      entityId: number | string;
      summary: string;
      oldValues?: unknown;
      newValues?: unknown;
      ipAddress: string;
      userAgent: string;
    },
  ): Promise<void> {
    await conn
      .execute(
        `INSERT INTO system_audit_logs (
           actor_user_id, module_key, action_type, entity_type, entity_id,
           summary, old_values_json, new_values_json, ip_address, user_agent
         ) VALUES (?, 'production_management', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          params.actorUserId,
          params.actionType,
          params.entityType,
          String(params.entityId),
          params.summary,
          params.oldValues ? JSON.stringify(redactSensitiveData(params.oldValues)) : null,
          params.newValues ? JSON.stringify(redactSensitiveData(params.newValues)) : null,
          params.ipAddress,
          params.userAgent.slice(0, 500),
        ],
      )
      .catch(() => undefined);
  }

  async recordNotificationTx(
    conn: PoolConnection,
    params: {
      recipientUserId: number | null;
      eventKey: string;
      titleEn: string;
      titleBn: string;
      bodyEn: string;
      bodyBn: string;
      referenceType: 'production_job' | 'order';
      referenceId: number;
    },
  ): Promise<void> {
    if (!params.recipientUserId) return;
    await conn
      .execute(
        `INSERT INTO notifications (
           recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          params.recipientUserId,
          params.eventKey,
          params.titleEn,
          params.titleBn,
          params.bodyEn,
          params.bodyBn,
          params.referenceType,
          params.referenceId,
        ],
      )
      .catch(() => undefined);
  }

  async listStages(): Promise<ProductionStageDefinition[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, stage_key, name_en, name_bn, sequence_order, is_active
       FROM production_stages
       WHERE is_active = 1
       ORDER BY sequence_order ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      stageKey: String(r.stage_key) as ProductionStageKey,
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      sequenceOrder: Number(r.sequence_order),
      isActive: Boolean(r.is_active),
    }));
  }

  async listRoutingTemplates() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT rt.*, c.name_en AS category_name_en, p.name_en AS product_name_en
       FROM production_routing_templates rt
       LEFT JOIN categories c ON c.id = rt.category_id
       LEFT JOIN products p ON p.id = rt.product_id
       WHERE rt.is_active = 1
       ORDER BY rt.id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      templateCode: String(r.template_code),
      categoryId: r.category_id ? Number(r.category_id) : null,
      categoryNameEn: r.category_name_en ? String(r.category_name_en) : null,
      productId: r.product_id ? Number(r.product_id) : null,
      productNameEn: r.product_name_en ? String(r.product_name_en) : null,
      printingTechnology: r.printing_technology ? String(r.printing_technology) : null,
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      operations: parseJsonSafe<unknown[]>(r.operations_json, []),
      qcChecklist: parseJsonSafe<string[]>(r.qc_checklist_json, []),
    }));
  }

  async getDashboardSummary(actor: AuthContextData, hasViewAll: boolean) {
    const scopeJoin = hasViewAll
      ? ''
      : 'LEFT JOIN job_cards jc_s ON jc_s.production_job_id = pj.id';
    const scopeWhere = hasViewAll
      ? '1=1'
      : `(pj.assigned_manager_id = ? OR jc_s.assigned_to = ? OR jc_s.assigned_qc_staff_id = ? OR jc_s.assigned_packaging_staff_id = ? OR EXISTS (SELECT 1 FROM production_tasks pt_s WHERE pt_s.job_card_id = jc_s.id AND pt_s.assigned_staff_id = ?))`;
    const scopeParams: SqlParam[] = hasViewAll
      ? []
      : [actor.user.id, actor.user.id, actor.user.id, actor.user.id, actor.user.id];

    const [jobCountsRows, stageCountsRows, machineRows, orderEligibleRows, wastageRows] =
      await Promise.all([
        queryRows<RowDataPacket[]>(
          `SELECT
             COUNT(DISTINCT pj.id) AS total_jobs,
             COUNT(DISTINCT CASE WHEN pj.status = 'draft_plan' THEN pj.id END) AS draft_plan_jobs,
             COUNT(DISTINCT CASE WHEN pj.status IN ('queued', 'released') THEN pj.id END) AS queued_jobs,
             COUNT(DISTINCT CASE WHEN pj.status = 'in_progress' THEN pj.id END) AS in_progress_jobs,
             COUNT(DISTINCT CASE WHEN pj.status = 'on_hold' THEN pj.id END) AS on_hold_jobs,
             COUNT(DISTINCT CASE WHEN pj.status = 'awaiting_qc' THEN pj.id END) AS awaiting_qc_jobs,
             COUNT(DISTINCT CASE WHEN pj.status = 'rework_required' THEN pj.id END) AS rework_jobs,
             COUNT(DISTINCT CASE WHEN pj.status = 'completed' THEN pj.id END) AS completed_jobs,
             COUNT(DISTINCT CASE WHEN pj.due_at IS NOT NULL AND pj.due_at < NOW() AND pj.status NOT IN ('completed', 'cancelled') THEN pj.id END) AS overdue_jobs,
             COUNT(DISTINCT CASE WHEN pj.priority = 'urgent' AND pj.status NOT IN ('completed', 'cancelled') THEN pj.id END) AS urgent_jobs,
             COUNT(DISTINCT CASE WHEN pj.handover_ready = 1 THEN pj.id END) AS handover_ready_jobs
           FROM production_jobs pj
           ${scopeJoin}
           WHERE ${scopeWhere}`,
          scopeParams,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT jc.current_stage_key, COUNT(DISTINCT jc.id) AS cnt
           FROM job_cards jc
           JOIN production_jobs pj ON pj.id = jc.production_job_id
           WHERE pj.status <> 'cancelled'
           GROUP BY jc.current_stage_key`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT
             COUNT(*) AS total_machines,
             SUM(CASE WHEN is_active = 1 AND operating_status IN ('available', 'scheduled', 'in_operation') THEN 1 ELSE 0 END) AS operational_machines,
             SUM(CASE WHEN operating_status IN ('under_maintenance', 'out_of_service', 'temporarily_unavailable') THEN 1 ELSE 0 END) AS unavailable_machines
           FROM printing_machines`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT COUNT(*) AS cnt
           FROM orders o
           WHERE o.status_key IN ('confirmed', 'artwork_approved', 'paid_verified', 'production_queued')
             AND NOT EXISTS (SELECT 1 FROM production_jobs pj WHERE pj.order_id = o.id AND pj.status <> 'cancelled')`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT COALESCE(SUM(wr.wastage_quantity), 0) AS total_wasted_units, COUNT(*) AS wastage_entries
           FROM wastage_records wr`,
        ),
      ]);

    const jc = jobCountsRows[0] ?? {};
    const m = machineRows[0] ?? {};
    const stageCounts: Record<string, number> = {};
    for (const r of stageCountsRows) {
      stageCounts[String(r.current_stage_key)] = Number(r.cnt ?? 0);
    }

    return {
      scope: hasViewAll ? 'all' : 'assigned_only',
      totalJobs: Number(jc.total_jobs ?? 0),
      draftPlanJobs: Number(jc.draft_plan_jobs ?? 0),
      queuedJobs: Number(jc.queued_jobs ?? 0),
      inProgressJobs: Number(jc.in_progress_jobs ?? 0),
      onHoldJobs: Number(jc.on_hold_jobs ?? 0),
      awaitingQcJobs: Number(jc.awaiting_qc_jobs ?? 0),
      reworkJobs: Number(jc.rework_jobs ?? 0),
      completedJobs: Number(jc.completed_jobs ?? 0),
      overdueJobs: Number(jc.overdue_jobs ?? 0),
      urgentJobs: Number(jc.urgent_jobs ?? 0),
      handoverReadyJobs: Number(jc.handover_ready_jobs ?? 0),
      ordersAwaitingJobCreation: Number(orderEligibleRows[0]?.cnt ?? 0),
      machinesTotal: Number(m.total_machines ?? 0),
      machinesOperational: Number(m.operational_machines ?? 0),
      machinesUnavailable: Number(m.unavailable_machines ?? 0),
      totalWastedUnits: Number(wastageRows[0]?.total_wasted_units ?? 0),
      wastageEntries: Number(wastageRows[0]?.wastage_entries ?? 0),
      stageCounts,
    };
  }

  async listJobs(params: {
    actor: AuthContextData;
    hasViewAll: boolean;
    status?: string;
    stageKey?: string;
    priority?: string;
    search?: string;
    assignedOnly?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ items: ProductionJobListItem[]; total: number }> {
    const conditions: string[] = ['1=1'];
    const sqlParams: SqlParam[] = [];

    if (!params.hasViewAll || params.assignedOnly) {
      conditions.push(
        `(pj.assigned_manager_id = ? OR jc.assigned_to = ? OR jc.assigned_qc_staff_id = ? OR jc.assigned_packaging_staff_id = ? OR EXISTS (SELECT 1 FROM production_tasks pt WHERE pt.job_card_id = jc.id AND pt.assigned_staff_id = ?))`,
      );
      sqlParams.push(
        params.actor.user.id,
        params.actor.user.id,
        params.actor.user.id,
        params.actor.user.id,
        params.actor.user.id,
      );
    }

    if (params.status) {
      conditions.push('pj.status = ?');
      sqlParams.push(params.status);
    }
    if (params.stageKey) {
      conditions.push('jc.current_stage_key = ?');
      sqlParams.push(params.stageKey);
    }
    if (params.priority) {
      conditions.push('pj.priority = ?');
      sqlParams.push(params.priority);
    }
    if (params.search && params.search.trim()) {
      const like = `%${params.search.trim()}%`;
      conditions.push(
        '(pj.job_number LIKE ? OR jc.job_card_number LIKE ? OR o.order_number LIKE ? OR o.customer_name_snapshot LIKE ? OR p.name_en LIKE ?)',
      );
      sqlParams.push(like, like, like, like, like);
    }

    const whereClause = conditions.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(DISTINCT pj.id) AS total
       FROM production_jobs pj
       JOIN orders o ON o.id = pj.order_id
       LEFT JOIN products p ON p.id = pj.product_id
       LEFT JOIN job_cards jc ON jc.production_job_id = pj.id
       WHERE ${whereClause}`,
      sqlParams,
    );
    const total = Number(countRows[0]?.total ?? 0);

    const limit = Math.min(100, Math.max(1, params.limit ?? 30));
    const offset = Math.max(0, params.offset ?? 0);

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT DISTINCT pj.*,
              o.order_number, o.tracking_id, o.customer_name_snapshot,
              COALESCE(oi.product_name_en_snapshot, p.name_en, 'Commercial Print Job') AS product_name_en,
              COALESCE(oi.product_name_bn_snapshot, p.name_bn, 'কমার্শিয়াল প্রিন্ট জব') AS product_name_bn,
              mgr.full_name AS assigned_manager_name,
              jc.id AS jc_id, jc.job_card_number, jc.active_version_number,
              jc.current_stage_key, ps.name_en AS stage_name_en, ps.name_bn AS stage_name_bn,
              jc.quantity_target, jc.quantity_completed, jc.quantity_packaged,
              jc.quantity_delivery_ready, jc.quantity_wasted, jc.is_on_hold AS jc_on_hold,
              jc.assigned_to AS jc_assigned_to, op_u.full_name AS jc_assigned_staff_name,
              (SELECT MIN(sched.scheduled_start) FROM production_schedules sched WHERE sched.job_card_id = jc.id AND sched.schedule_status IN ('scheduled', 'in_progress')) AS next_scheduled_start,
              (SELECT MAX(sched.scheduled_end) FROM production_schedules sched WHERE sched.job_card_id = jc.id AND sched.schedule_status IN ('scheduled', 'in_progress')) AS next_scheduled_end
       FROM production_jobs pj
       JOIN orders o ON o.id = pj.order_id
       LEFT JOIN order_items oi ON oi.id = pj.order_item_id
       LEFT JOIN products p ON p.id = pj.product_id
       LEFT JOIN users mgr ON mgr.id = pj.assigned_manager_id
       LEFT JOIN job_cards jc ON jc.id = (
         SELECT jc2.id FROM job_cards jc2 WHERE jc2.production_job_id = pj.id ORDER BY jc2.id ASC LIMIT 1
       )
       LEFT JOIN production_stages ps ON ps.stage_key = jc.current_stage_key
       LEFT JOIN users op_u ON op_u.id = jc.assigned_to
       WHERE ${whereClause}
       ORDER BY FIELD(pj.priority, 'urgent', 'high', 'scheduled', 'normal', 'on_hold'), pj.created_at DESC
       LIMIT ? OFFSET ?`,
      [...sqlParams, limit, offset],
    );

    const items: ProductionJobListItem[] = rows.map((r) => ({
      id: Number(r.id),
      jobNumber: String(r.job_number || `JOB-${r.id}`),
      orderId: Number(r.order_id),
      orderNumber: String(r.order_number),
      trackingId: String(r.tracking_id),
      orderItemId: r.order_item_id ? Number(r.order_item_id) : null,
      customerId: r.customer_id ? Number(r.customer_id) : null,
      customerName: String(r.customer_name_snapshot || 'Customer'),
      productId: r.product_id ? Number(r.product_id) : null,
      productNameEn: String(r.product_name_en),
      productNameBn: String(r.product_name_bn),
      jobType: String(r.job_type || 'standard') as ProductionJobType,
      batchLabel: r.batch_label ? String(r.batch_label) : null,
      requiredQuantity: Number(r.required_quantity ?? 0),
      plannedQuantity: Number(r.planned_quantity ?? 0),
      printingMethod: r.printing_method ? String(r.printing_method) : null,
      priority: String(r.priority || 'normal') as ProductionPriority,
      status: String(r.status || 'queued') as ProductionJobStatus,
      productionReleaseEligible: Boolean(r.production_release_eligible),
      blockingReason: r.blocking_reason ? String(r.blocking_reason) : null,
      holdReasonCode: r.hold_reason_code ? String(r.hold_reason_code) : null,
      holdReason: r.hold_reason ? String(r.hold_reason) : null,
      assignedManagerId: r.assigned_manager_id ? Number(r.assigned_manager_id) : null,
      assignedManagerName: r.assigned_manager_name ? String(r.assigned_manager_name) : null,
      dueAt: toIsoOrNull(r.due_at),
      handoverReady: Boolean(r.handover_ready),
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
      primaryJobCard: r.jc_id
        ? {
            id: Number(r.jc_id),
            jobCardNumber: String(r.job_card_number),
            activeVersionNumber: Number(r.active_version_number ?? 1),
            currentStageKey: String(r.current_stage_key) as ProductionStageKey,
            currentStageNameEn: String(r.stage_name_en || r.current_stage_key),
            currentStageNameBn: String(r.stage_name_bn || r.current_stage_key),
            quantityTarget: Number(r.quantity_target ?? 0),
            quantityCompleted: Number(r.quantity_completed ?? 0),
            quantityPackaged: Number(r.quantity_packaged ?? 0),
            quantityDeliveryReady: Number(r.quantity_delivery_ready ?? 0),
            quantityWasted: Number(r.quantity_wasted ?? 0),
            isOnHold: Boolean(r.jc_on_hold),
            assignedStaffId: r.jc_assigned_to ? Number(r.jc_assigned_to) : null,
            assignedStaffName: r.jc_assigned_staff_name ? String(r.jc_assigned_staff_name) : null,
            scheduledStart: toIsoOrNull(r.next_scheduled_start),
            scheduledEnd: toIsoOrNull(r.next_scheduled_end),
          }
        : null,
    }));

    return { items, total };
  }

  async resolveJobId(idOrNumber: string | number): Promise<number | null> {
    const raw = String(idOrNumber).trim();
    const isNumeric = /^\d+$/.test(raw);
    const rows = await queryRows<RowDataPacket[]>(
      isNumeric
        ? `SELECT id FROM production_jobs WHERE id = ? LIMIT 1`
        : `SELECT id FROM production_jobs WHERE job_number = ? LIMIT 1`,
      [isNumeric ? Number(raw) : raw],
    );
    return rows[0]?.id ? Number(rows[0].id) : null;
  }

  async getJobFullDetail(params: {
    jobId: number;
    canViewCosts: boolean;
  }) {
    const jobRows = await queryRows<RowDataPacket[]>(
      `SELECT pj.*,
              o.order_number, o.tracking_id, o.status_key AS order_status_key,
              o.payment_status, o.total_amount, o.paid_amount, o.required_advance_amount,
              o.requires_artwork, o.artwork_status_contract, o.expected_delivery_date,
              o.customer_name_snapshot, o.customer_phone_snapshot, o.customer_email_snapshot,
              o.shipping_address_snapshot_json, o.customer_notes,
              mgr.full_name AS assigned_manager_name,
              oi.product_name_en_snapshot, oi.product_name_bn_snapshot, oi.sku_snapshot,
              oi.width_inch, oi.height_inch, oi.spec_snapshot_json
       FROM production_jobs pj
       JOIN orders o ON o.id = pj.order_id
       LEFT JOIN users mgr ON mgr.id = pj.assigned_manager_id
       LEFT JOIN order_items oi ON oi.id = pj.order_item_id
       WHERE pj.id = ?
       LIMIT 1`,
      [params.jobId],
    );
    const job = jobRows[0];
    if (!job) return null;

    const cardRows = await queryRows<RowDataPacket[]>(
      `SELECT jc.*,
              ps.name_en AS stage_name_en, ps.name_bn AS stage_name_bn,
              u_op.full_name AS assigned_staff_name,
              u_qc.full_name AS assigned_qc_staff_name,
              u_pkg.full_name AS assigned_packaging_staff_name,
              av.version_number AS approved_artwork_version_number
       FROM job_cards jc
       LEFT JOIN production_stages ps ON ps.stage_key = jc.current_stage_key
       LEFT JOIN users u_op ON u_op.id = jc.assigned_to
       LEFT JOIN users u_qc ON u_qc.id = jc.assigned_qc_staff_id
       LEFT JOIN users u_pkg ON u_pkg.id = jc.assigned_packaging_staff_id
       LEFT JOIN artwork_versions av ON av.id = jc.approved_artwork_version_id
       WHERE jc.production_job_id = ?
       ORDER BY jc.id ASC`,
      [params.jobId],
    );

    const cardIds = cardRows.map((c) => Number(c.id));
    const primaryCardId = cardIds[0] ?? 0;

    if (cardIds.length === 0) {
      return {
        job,
        jobCards: [],
        tasks: [],
        schedules: [],
        materials: [],
        materialRequests: [],
        logs: [],
        qcInspections: [],
        defects: [],
        qcEvidence: [],
        reworks: [],
        reprints: [],
        wastages: [],
        packages: [],
        changeRequests: [],
        staffAssignments: [],
        versions: [],
        statusHistory: [],
        auditLogs: [],
        costSummary: buildProductionCostSummary({ canViewCosts: params.canViewCosts, records: [] }),
      };
    }

    const placeholders = cardIds.map(() => '?').join(',');

    const [
      taskRows,
      schedRows,
      matRows,
      matReqRows,
      logRows,
      qcRows,
      defectRows,
      evidRows,
      reworkRows,
      reprintRows,
      wastageRows,
      pkgRows,
      chgRows,
      assignRows,
      verRows,
      histRows,
      costRows,
      auditRows,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT pt.*, pm.name AS machine_name, pm.machine_code, u.full_name AS assigned_staff_name,
                ps.name_en AS stage_name_en, ps.name_bn AS stage_name_bn
         FROM production_tasks pt
         LEFT JOIN printing_machines pm ON pm.id = pt.machine_id
         LEFT JOIN users u ON u.id = pt.assigned_staff_id
         LEFT JOIN production_stages ps ON ps.stage_key = pt.stage_key
         WHERE pt.job_card_id IN (${placeholders})
         ORDER BY pt.sequence_order ASC, pt.id ASC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT ps.*, pm.name AS machine_name, pm.machine_code, u.full_name AS assigned_staff_name,
                pt.task_name_en
         FROM production_schedules ps
         LEFT JOIN printing_machines pm ON pm.id = ps.machine_id
         LEFT JOIN users u ON u.id = ps.assigned_staff_id
         LEFT JOIN production_tasks pt ON pt.id = ps.production_task_id
         WHERE ps.job_card_id IN (${placeholders})
         ORDER BY ps.scheduled_start ASC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pmr.*,
                ii.sku AS inventory_sku,
                ii.name_en AS inventory_item_name_en,
                ii.name_bn AS inventory_item_name_bn,
                (SELECT COALESCE(SUM(GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged)), 0)
                 FROM stock_balances sb
                 WHERE sb.inventory_item_id = pmr.inventory_item_id) AS usable_available,
                (SELECT COUNT(*) FROM material_issue_items mii WHERE mii.material_requirement_id = pmr.id) AS material_issue_count
         FROM production_material_requirements pmr
         LEFT JOIN inventory_items ii ON ii.id = pmr.inventory_item_id
         WHERE pmr.job_card_id IN (${placeholders})
         ORDER BY pmr.id ASC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pmreq.*, pmr.material_name, u.full_name AS requested_by_name
         FROM production_material_requests pmreq
         JOIN production_material_requirements pmr ON pmr.id = pmreq.material_requirement_id
         LEFT JOIN users u ON u.id = pmreq.requested_by
         WHERE pmreq.job_card_id IN (${placeholders})
         ORDER BY pmreq.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pl.*, u.full_name AS actor_name, pm.name AS machine_name
         FROM production_logs pl
         LEFT JOIN users u ON u.id = pl.actor_user_id
         LEFT JOIN printing_machines pm ON pm.id = pl.machine_id
         WHERE pl.job_card_id IN (${placeholders})
         ORDER BY pl.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT qc.*, u.full_name AS inspector_name, fin.full_name AS finalized_by_name
         FROM quality_control_records qc
         LEFT JOIN users u ON u.id = qc.inspector_id
         LEFT JOIN users fin ON fin.id = qc.finalized_by
         WHERE qc.job_card_id IN (${placeholders})
         ORDER BY qc.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT qd.*, u.full_name AS reviewed_by_name
         FROM quality_defects qd
         LEFT JOIN users u ON u.id = qd.reviewed_by
         WHERE qd.job_card_id IN (${placeholders})
         ORDER BY qd.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT qie.*, u.full_name AS uploaded_by_name
         FROM quality_inspection_evidence qie
         LEFT JOIN users u ON u.id = qie.uploaded_by
         WHERE qie.job_card_id IN (${placeholders}) AND qie.is_archived = 0
         ORDER BY qie.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT rr.*, st.full_name AS assigned_staff_name, req.full_name AS requested_by_name
         FROM rework_records rr
         LEFT JOIN users st ON st.id = rr.assigned_staff_id
         LEFT JOIN users req ON req.id = rr.requested_by
         WHERE rr.job_card_id IN (${placeholders})
         ORDER BY rr.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT rpr.*, req.full_name AS requested_by_name, app.full_name AS approved_by_name
         FROM reprint_requests rpr
         LEFT JOIN users req ON req.id = rpr.requested_by
         LEFT JOIN users app ON app.id = rpr.approved_by
         WHERE rpr.production_job_id = ?
         ORDER BY rpr.created_at DESC`,
        [params.jobId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT wr.*, rep.full_name AS reported_by_name, pmr.material_name
         FROM wastage_records wr
         LEFT JOIN users rep ON rep.id = wr.reported_by
         LEFT JOIN production_material_requirements pmr ON pmr.id = wr.material_requirement_id
         WHERE wr.job_card_id IN (${placeholders})
         ORDER BY wr.reported_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pp.*, u.full_name AS packaged_by_name
         FROM production_packages pp
         LEFT JOIN users u ON u.id = pp.packaged_by
         WHERE pp.job_card_id IN (${placeholders})
         ORDER BY pp.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pcr.*, req.full_name AS requested_by_name, app.full_name AS approved_by_name
         FROM production_change_requests pcr
         LEFT JOIN users req ON req.id = pcr.requested_by
         LEFT JOIN users app ON app.id = pcr.approved_by
         WHERE pcr.job_card_id IN (${placeholders})
         ORDER BY pcr.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT psa.*, prev_u.full_name AS previous_staff_name, new_u.full_name AS assigned_staff_name,
                by_u.full_name AS assigned_by_name
         FROM production_staff_assignments psa
         LEFT JOIN users prev_u ON prev_u.id = psa.previous_staff_id
         LEFT JOIN users new_u ON new_u.id = psa.assigned_staff_id
         LEFT JOIN users by_u ON by_u.id = psa.assigned_by
         WHERE psa.job_card_id IN (${placeholders})
         ORDER BY psa.created_at DESC`,
        cardIds,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT jcv.*, u.full_name AS changed_by_name
         FROM job_card_versions jcv
         LEFT JOIN users u ON u.id = jcv.changed_by
         WHERE jcv.job_card_id = ?
         ORDER BY jcv.version_number DESC`,
        [primaryCardId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT psh.*, u.full_name AS changed_by_name
         FROM production_status_history psh
         LEFT JOIN users u ON u.id = psh.changed_by
         WHERE psh.job_card_id IN (${placeholders})
         ORDER BY psh.created_at DESC`,
        cardIds,
      ),
      params.canViewCosts
        ? queryRows<RowDataPacket[]>(
            `SELECT pcr.*, u.full_name AS recorded_by_name
             FROM production_cost_records pcr
             LEFT JOIN users u ON u.id = pcr.recorded_by
             WHERE pcr.job_card_id IN (${placeholders})
             ORDER BY pcr.created_at DESC`,
            cardIds,
          )
        : Promise.resolve([]),
      queryRows<RowDataPacket[]>(
        `SELECT sal.id, sal.action_type, sal.entity_type, sal.entity_id, sal.summary, sal.created_at,
                u.full_name AS actor_name
         FROM system_audit_logs sal
         LEFT JOIN users u ON u.id = sal.actor_user_id
         WHERE sal.module_key = 'production_management'
           AND ((sal.entity_type = 'production_jobs' AND sal.entity_id = ?) OR (sal.entity_type = 'job_cards' AND sal.entity_id IN (${cardIds.map(() => '?').join(',')})))
         ORDER BY sal.created_at DESC
         LIMIT 50`,
        [String(params.jobId), ...cardIds.map(String)],
      ),
    ]);

    const costSummary = buildProductionCostSummary({
      canViewCosts: params.canViewCosts,
      records: costRows.map((c) => ({
        id: Number(c.id),
        costStage: c.cost_stage,
        costCategory: c.cost_category,
        description: String(c.description),
        amount: c.amount !== null && c.amount !== undefined ? Number(c.amount) : null,
        valuationStatus: String(c.valuation_status),
        sourceRef: c.source_ref ? String(c.source_ref) : null,
        recordedByName: c.recorded_by_name ? String(c.recorded_by_name) : null,
        createdAt: new Date(c.created_at).toISOString(),
      })),
    });

    return {
      job,
      jobCards: cardRows,
      tasks: taskRows,
      schedules: schedRows,
      materials: matRows,
      materialRequests: matReqRows,
      logs: logRows,
      qcInspections: qcRows.map(
        (q): RowDataPacket & { checklistResults: unknown[] } => ({
          ...(q as RowDataPacket),
          checklistResults: parseJsonSafe<unknown[]>(q.checklist_results_json, []),
        }),
      ),
      defects: defectRows,
      qcEvidence: evidRows,
      reworks: reworkRows,
      reprints: reprintRows,
      wastages: wastageRows,
      packages: pkgRows,
      changeRequests: chgRows,
      staffAssignments: assignRows,
      versions: verRows,
      statusHistory: histRows,
      auditLogs: auditRows,
      costSummary,
    };
  }

  async loadScheduleConflictContextTx(
    conn: PoolConnection,
    machineId: number | null,
    staffId: number | null,
  ): Promise<{
    machine: MachineScheduleSnapshot | null;
    existingSchedules: ExistingScheduleSlot[];
    machineWindows: MachineWindowSlot[];
    shopStartHour: string;
    shopEndHour: string;
  }> {
    let machine: MachineScheduleSnapshot | null = null;
    if (machineId) {
      const [mRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM printing_machines WHERE id = ? FOR UPDATE`,
        [machineId],
      );
      const m = mRows[0];
      if (m) {
        machine = {
          id: Number(m.id),
          machineCode: String(m.machine_code),
          name: String(m.name),
          machineType: String(m.machine_type),
          machineCategory: String(m.machine_category || 'other') as MachineCategory,
          printingTechnology: String(m.printing_technology || m.machine_type),
          isActive: Boolean(m.is_active),
          operatingStatus: String(m.operating_status || 'available') as MachineOperatingStatus,
          capacityPerHour:
            m.capacity_per_hour !== null && m.capacity_per_hour !== undefined
              ? Number(m.capacity_per_hour)
              : null,
          capacityUnit: String(m.capacity_unit || 'impressions_per_hour'),
          setupDurationMinutes: Number(m.setup_duration_minutes ?? 15),
          maxWidthInch:
            m.max_width_inch !== null && m.max_width_inch !== undefined
              ? Number(m.max_width_inch)
              : null,
          maxHeightInch:
            m.max_height_inch !== null && m.max_height_inch !== undefined
              ? Number(m.max_height_inch)
              : null,
          operatingHours: parseJsonSafe(m.operating_hours_json, null),
        };
      }
    }

    const clauses: string[] = [];
    const args: SqlParam[] = [];
    if (machineId) {
      clauses.push('ps.machine_id = ?');
      args.push(machineId);
    }
    if (staffId) {
      clauses.push('ps.assigned_staff_id = ?');
      args.push(staffId);
    }

    const existingSchedules: ExistingScheduleSlot[] =
      clauses.length > 0
        ? (
            await conn.execute<RowDataPacket[]>(
              `SELECT ps.id, ps.job_card_id, jc.job_card_number, ps.machine_id,
                      ps.assigned_staff_id, ps.scheduled_start, ps.scheduled_end, ps.schedule_status
               FROM production_schedules ps
               JOIN job_cards jc ON jc.id = ps.job_card_id
               WHERE ps.schedule_status IN ('scheduled', 'in_progress')
                 AND (${clauses.join(' OR ')})
               FOR UPDATE`,
              args,
            )
          )[0].map((r) => ({
            id: Number(r.id),
            jobCardId: Number(r.job_card_id),
            jobCardNumber: String(r.job_card_number),
            machineId: r.machine_id ? Number(r.machine_id) : null,
            assignedStaffId: r.assigned_staff_id ? Number(r.assigned_staff_id) : null,
            scheduledStart: new Date(r.scheduled_start),
            scheduledEnd: new Date(r.scheduled_end),
            scheduleStatus: String(r.schedule_status),
          }))
        : [];

    const machineWindows: MachineWindowSlot[] = machineId
      ? (
          await conn.execute<RowDataPacket[]>(
            `SELECT * FROM machine_availability_windows
             WHERE machine_id = ? AND status IN ('scheduled', 'active')
             FOR UPDATE`,
            [machineId],
          )
        )[0].map((w) => ({
          id: Number(w.id),
          machineId: Number(w.machine_id),
          windowType: w.window_type,
          startsAt: new Date(w.starts_at),
          endsAt: w.ends_at ? new Date(w.ends_at) : null,
          status: String(w.status),
          notes: String(w.notes),
        }))
      : [];

    const [settingRows] = await conn.execute<RowDataPacket[]>(
      `SELECT setting_key, setting_value FROM settings WHERE setting_group = 'production' AND setting_key IN ('shop_operating_start_hour', 'shop_operating_end_hour')`,
    );
    const settingsMap = new Map(settingRows.map((s) => [String(s.setting_key), String(s.setting_value)]));

    return {
      machine,
      existingSchedules,
      machineWindows,
      shopStartHour: settingsMap.get('shop_operating_start_hour') || '09:00',
      shopEndHour: settingsMap.get('shop_operating_end_hour') || '21:00',
    };
  }

  async listCalendarSchedules(params: {
    startDate?: string;
    endDate?: string;
    machineId?: number;
    staffId?: number;
  }) {
    const conds: string[] = ["ps.schedule_status <> 'cancelled'"];
    const args: SqlParam[] = [];
    if (params.startDate) {
      conds.push('ps.scheduled_end >= ?');
      args.push(`${params.startDate.slice(0, 10)} 00:00:00`);
    }
    if (params.endDate) {
      conds.push('ps.scheduled_start <= ?');
      args.push(`${params.endDate.slice(0, 10)} 23:59:59`);
    }
    if (params.machineId) {
      conds.push('ps.machine_id = ?');
      args.push(params.machineId);
    }
    if (params.staffId) {
      conds.push('ps.assigned_staff_id = ?');
      args.push(params.staffId);
    }

    const [schedules, unscheduledJobs] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT ps.*, jc.job_card_number, jc.current_stage_key, jc.is_on_hold,
                pj.id AS production_job_id, pj.job_number, pj.status AS job_status,
                pj.due_at, o.order_number,
                COALESCE(jc.product_name_en_snapshot, 'Print Job') AS product_name_en,
                pm.name AS machine_name, pm.machine_code, pm.machine_category,
                u.full_name AS assigned_staff_name,
                pt.task_name_en, pt.operation_type
         FROM production_schedules ps
         JOIN job_cards jc ON jc.id = ps.job_card_id
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         JOIN orders o ON o.id = pj.order_id
         LEFT JOIN printing_machines pm ON pm.id = ps.machine_id
         LEFT JOIN users u ON u.id = ps.assigned_staff_id
         LEFT JOIN production_tasks pt ON pt.id = ps.production_task_id
         WHERE ${conds.join(' AND ')}
         ORDER BY ps.scheduled_start ASC`,
        args,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pj.id AS production_job_id, pj.job_number, pj.priority, pj.status, pj.due_at,
                jc.id AS job_card_id, jc.job_card_number, jc.current_stage_key, jc.quantity_target,
                o.order_number, jc.product_name_en_snapshot AS product_name_en
         FROM production_jobs pj
         JOIN job_cards jc ON jc.production_job_id = pj.id
         JOIN orders o ON o.id = pj.order_id
         WHERE pj.status IN ('draft_plan', 'queued', 'released', 'in_progress')
           AND NOT EXISTS (
             SELECT 1 FROM production_schedules ps2
             WHERE ps2.job_card_id = jc.id AND ps2.schedule_status IN ('scheduled', 'in_progress')
           )
         ORDER BY FIELD(pj.priority, 'urgent', 'high', 'scheduled', 'normal', 'on_hold'), pj.created_at ASC
         LIMIT 50`,
      ),
    ]);

    return {
      schedules: schedules.map((s) => ({
        id: Number(s.id),
        jobCardId: Number(s.job_card_id),
        jobCardNumber: String(s.job_card_number),
        productionJobId: Number(s.production_job_id),
        jobNumber: String(s.job_number),
        orderNumber: String(s.order_number),
        productNameEn: String(s.product_name_en),
        productionTaskId: s.production_task_id ? Number(s.production_task_id) : null,
        taskNameEn: s.task_name_en ? String(s.task_name_en) : null,
        machineId: s.machine_id ? Number(s.machine_id) : null,
        machineName: s.machine_name ? String(s.machine_name) : null,
        machineCode: s.machine_code ? String(s.machine_code) : null,
        assignedStaffId: s.assigned_staff_id ? Number(s.assigned_staff_id) : null,
        assignedStaffName: s.assigned_staff_name ? String(s.assigned_staff_name) : null,
        scheduledStart: new Date(s.scheduled_start).toISOString(),
        scheduledEnd: new Date(s.scheduled_end).toISOString(),
        estimatedDurationMinutes: s.estimated_duration_minutes
          ? Number(s.estimated_duration_minutes)
          : null,
        priority: String(s.priority || 'normal') as ProductionPriority,
        scheduleStatus: String(s.schedule_status || 'scheduled'),
        currentStageKey: String(s.current_stage_key) as ProductionStageKey,
        jobStatus: String(s.job_status) as ProductionJobStatus,
        dueAt: toIsoOrNull(s.due_at),
        notes: s.notes ? String(s.notes) : null,
        conflictOverrideReason: s.conflict_override_reason
          ? String(s.conflict_override_reason)
          : null,
      })),
      unscheduledQueue: unscheduledJobs.map((u) => ({
        productionJobId: Number(u.production_job_id),
        jobNumber: String(u.job_number),
        jobCardId: Number(u.job_card_id),
        jobCardNumber: String(u.job_card_number),
        orderNumber: String(u.order_number),
        productNameEn: String(u.product_name_en || 'Print Job'),
        priority: String(u.priority) as ProductionPriority,
        status: String(u.status) as ProductionJobStatus,
        currentStageKey: String(u.current_stage_key) as ProductionStageKey,
        quantityTarget: Number(u.quantity_target ?? 0),
        dueAt: toIsoOrNull(u.due_at),
      })),
    };
  }

  async listMachinesAndWindows() {
    const [machines, windows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT pm.*,
                (SELECT COUNT(*) FROM production_schedules ps WHERE ps.machine_id = pm.id AND ps.schedule_status IN ('scheduled', 'in_progress')) AS active_schedule_count
         FROM printing_machines pm
         ORDER BY pm.id ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT maw.*, pm.name AS machine_name, pm.machine_code,
                rep.full_name AS reported_by_name, res.full_name AS resolved_by_name
         FROM machine_availability_windows maw
         JOIN printing_machines pm ON pm.id = maw.machine_id
         LEFT JOIN users rep ON rep.id = maw.reported_by
         LEFT JOIN users res ON res.id = maw.resolved_by
         ORDER BY FIELD(maw.status, 'active', 'scheduled', 'resolved', 'cancelled'), maw.starts_at DESC
         LIMIT 100`,
      ),
    ]);

    return {
      machines: machines.map((m) => ({
        id: Number(m.id),
        machineCode: String(m.machine_code),
        name: String(m.name),
        machineType: String(m.machine_type),
        machineCategory: String(m.machine_category || 'other') as MachineCategory,
        printingTechnology: String(m.printing_technology || m.machine_type),
        isActive: Boolean(m.is_active),
        operatingStatus: String(m.operating_status || 'available') as MachineOperatingStatus,
        capacityPerHour:
          m.capacity_per_hour !== null && m.capacity_per_hour !== undefined
            ? Number(m.capacity_per_hour)
            : null,
        capacityUnit: String(m.capacity_unit || 'impressions_per_hour'),
        setupDurationMinutes: Number(m.setup_duration_minutes ?? 15),
        maxWidthInch: m.max_width_inch !== null ? Number(m.max_width_inch) : null,
        maxHeightInch: m.max_height_inch !== null ? Number(m.max_height_inch) : null,
        operatingHours: parseJsonSafe(m.operating_hours_json, null),
        operatingInstructions: m.operating_instructions ? String(m.operating_instructions) : null,
        maintenanceNotes: m.maintenance_notes ? String(m.maintenance_notes) : null,
        activeScheduleCount: Number(m.active_schedule_count ?? 0),
      })),
      windows: windows.map((w) => ({
        id: Number(w.id),
        machineId: Number(w.machine_id),
        machineName: String(w.machine_name),
        machineCode: String(w.machine_code),
        windowType: String(w.window_type),
        reasonCode: String(w.reason_code),
        jobCardId: w.job_card_id ? Number(w.job_card_id) : null,
        startsAt: new Date(w.starts_at).toISOString(),
        endsAt: toIsoOrNull(w.ends_at),
        durationMinutes: w.duration_minutes ? Number(w.duration_minutes) : null,
        notes: String(w.notes),
        resolutionNotes: w.resolution_notes ? String(w.resolution_notes) : null,
        status: String(w.status),
        reportedByName: w.reported_by_name ? String(w.reported_by_name) : null,
        resolvedByName: w.resolved_by_name ? String(w.resolved_by_name) : null,
      })),
    };
  }

  async getOperationalReports() {
    const [
      statusSummary,
      stageDistribution,
      machineWorkload,
      wastageSummary,
      defectSummary,
      reworkSummary,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT status, COUNT(*) AS cnt,
                SUM(CASE WHEN due_at IS NOT NULL AND completed_at IS NOT NULL AND completed_at <= due_at THEN 1 ELSE 0 END) AS completed_on_time,
                SUM(CASE WHEN due_at IS NOT NULL AND completed_at IS NOT NULL AND completed_at > due_at THEN 1 ELSE 0 END) AS completed_late
         FROM production_jobs
         GROUP BY status`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT ps.stage_key, ps.name_en, ps.name_bn, COUNT(jc.id) AS active_cards
         FROM production_stages ps
         LEFT JOIN job_cards jc ON jc.current_stage_key = ps.stage_key
         GROUP BY ps.stage_key, ps.name_en, ps.name_bn, ps.sequence_order
         ORDER BY ps.sequence_order ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pm.id, pm.machine_code, pm.name, pm.machine_category, pm.operating_status,
                COUNT(sched.id) AS scheduled_slots,
                COALESCE(SUM(sched.estimated_duration_minutes), 0) AS scheduled_minutes
         FROM printing_machines pm
         LEFT JOIN production_schedules sched ON sched.machine_id = pm.id AND sched.schedule_status IN ('scheduled', 'in_progress', 'completed')
         GROUP BY pm.id, pm.machine_code, pm.name, pm.machine_category, pm.operating_status`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT wastage_type, is_planned, COUNT(*) AS entry_count,
                COALESCE(SUM(wastage_quantity), 0) AS total_qty
         FROM wastage_records
         GROUP BY wastage_type, is_planned`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT defect_category, severity, status, COUNT(*) AS defect_count,
                COALESCE(SUM(affected_quantity), 0) AS affected_qty
         FROM quality_defects
         GROUP BY defect_category, severity, status`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT status, COUNT(*) AS cnt, COALESCE(SUM(affected_quantity), 0) AS total_qty
         FROM rework_records
         GROUP BY status`,
      ),
    ]);

    return {
      statusSummary,
      stageDistribution,
      machineWorkload,
      wastageSummary,
      defectSummary,
      reworkSummary,
    };
  }
}

export const productionRepository = new ProductionRepository();
