import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { queryRows, withTransaction } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { ordersRepository } from '../orders/orders.repository.js';
import {
  APPROVAL_STATEMENT_VERSION,
  CUSTOMER_APPROVAL_TERMS,
  validateArtworkApprovalAttempt,
} from './artwork.approval.js';
import {
  dispatchQueuedArtworkEmailBestEffort,
  recordArtworkNotificationTx,
} from './artwork.notifications.js';
import { evaluateArtworkReadiness, evaluateOrderProductionGate } from './artwork.readiness.js';
import { artworkRepository } from './artwork.repository.js';
import {
  cleanupStagedFiles,
  copyArtworkFileToOrderScope,
  resolveSafeArtworkFilePath,
  safeDeleteUnlinkedFile,
  validateAndPromoteStagedArtworkFile,
} from './artwork.storage.js';
import type {
  ApprovalChannel,
  ArtworkComponent,
  ArtworkFileCategory,
  ArtworkReadinessResult,
  ArtworkRequirementsSnapshot,
  ArtworkStageKey,
  ArtworkWorkflowType,
  FeedbackCategory,
  PrepressDecision,
  ProductionArtworkContract,
} from './artwork.types.js';
import { ALL_18_PREPRESS_CHECK_CATALOG } from './artwork.validation.js';
import {
  deriveOrderArtworkContractFromRequests,
  determineInitialArtworkStage,
  validateArtworkStageTransition,
} from './artwork.workflow.js';

export interface StagedMulterFile {
  originalname: string;
  path: string;
  size: number;
  mimetype: string;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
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

export class ArtworkService {
  private hasAllArtworkAccess(auth: AuthContextData): boolean {
    return (
      auth.roles.includes('super_admin') ||
      auth.roles.includes('admin') ||
      auth.permissions.includes('artwork.view_all')
    );
  }

  private getScopedDesignerFilter(auth: AuthContextData): number | undefined {
    return this.hasAllArtworkAccess(auth) ? undefined : auth.user.id;
  }

  private async resolveCustomerIdForAuth(auth: AuthContextData): Promise<number> {
    const existing = await ordersRepository.findCustomerByUserId(auth.user.id);
    if (existing) return Number(existing.id);

    return withTransaction(async (conn) =>
      ordersRepository.ensureCustomerRecord(
        {
          userId: auth.user.id,
          displayName: auth.user.fullName,
          phone: auth.user.phone || '01000000000',
          email: auth.user.email,
        },
        conn,
      ),
    );
  }

  /**
   * Synchronizes orders.artwork_status_contract and optionally updates orders.status_key when
   * all artwork items enter review, approval, or production readiness.
   */
  async syncOrderArtworkContractTx(conn: PoolConnection, orderId: number): Promise<string> {
    const [reqRows] = await conn.execute<RowDataPacket[]>(
      `SELECT current_stage_key, is_production_ready FROM design_requests WHERE order_id = ?`,
      [orderId],
    );

    const stages = reqRows.map((r) => ({
      stageKey: String(r.current_stage_key) as ArtworkStageKey,
      isProductionReady: Boolean(r.is_production_ready),
    }));

    const contract = deriveOrderArtworkContractFromRequests(stages);
    await conn.execute(`UPDATE orders SET artwork_status_contract = ? WHERE id = ?`, [
      contract,
      orderId,
    ]);

    const [orderRows] = await conn.execute<RowDataPacket[]>(
      `SELECT status_key FROM orders WHERE id = ? LIMIT 1`,
      [orderId],
    );
    const currentOrderStatus = orderRows[0]?.status_key ? String(orderRows[0].status_key) : '';

    if (
      (contract === 'approved' || contract === 'production_ready') &&
      ['pending', 'confirmed', 'awaiting_artwork', 'artwork_review'].includes(currentOrderStatus)
    ) {
      await conn.execute(
        `UPDATE orders SET status_key = 'artwork_approved' WHERE id = ?`,
        [orderId],
      );
      await conn.execute(
        `INSERT INTO order_status_history (
          order_id, from_status_key, to_status_key, changed_by, notes, is_customer_visible
        ) VALUES (?, ?, 'artwork_approved', NULL, 'All artwork items approved.', 1)`,
        [orderId, currentOrderStatus],
      );
    } else if (
      contract === 'in_review' &&
      ['pending', 'confirmed', 'awaiting_artwork'].includes(currentOrderStatus)
    ) {
      await conn.execute(
        `UPDATE orders SET status_key = 'artwork_review' WHERE id = ?`,
        [orderId],
      );
    }

    return contract;
  }

  /**
   * Idempotently initializes design_requests rows for all artwork-dependent items of an order.
   * Safe across checkout retries, quotation conversions, and manual order intake.
   */
  async initializeArtworkForOrderTx(
    conn: PoolConnection,
    params: {
      orderId: number;
      customerId: number | null;
      actorUserId?: number | null;
      sourceQuoteId?: number | null;
    },
  ): Promise<number[]> {
    const [itemRows] = await conn.execute<RowDataPacket[]>(
      `SELECT oi.*, p.requires_artwork, p.artwork_spec_notes
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?`,
      [params.orderId],
    );

    const createdRequestIds: number[] = [];

    for (const item of itemRows) {
      const reqJson = parseJsonSafe<Partial<ArtworkRequirementsSnapshot>>(
        item.artwork_requirements_json,
        {},
      );
      const specJson = parseJsonSafe<Record<string, unknown>>(item.spec_snapshot_json, {});
      const requiresArtwork =
        reqJson.requiresArtwork !== undefined
          ? Boolean(reqJson.requiresArtwork)
          : Boolean(item.requires_artwork);

      if (!requiresArtwork) continue;

      const workflowChoiceRaw =
        String(reqJson.workflowChoice || specJson.artworkChoice || '') ||
        (specJson.includeDesignService ? 'design_service' : 'customer_upload');

      const workflowType: ArtworkWorkflowType =
        workflowChoiceRaw === 'design_service'
          ? 'design_service'
          : workflowChoiceRaw === 'artwork_reuse'
            ? 'artwork_reuse'
            : workflowChoiceRaw === 'artwork_modification'
              ? 'artwork_modification'
              : 'customer_upload';

      const reqSnapshot: ArtworkRequirementsSnapshot = {
        requiresArtwork: true,
        workflowChoice: workflowType,
        finishedWidthInch:
          reqJson.finishedWidthInch ??
          (item.width_inch !== null ? Number(item.width_inch) : null),
        finishedHeightInch:
          reqJson.finishedHeightInch ??
          (item.height_inch !== null ? Number(item.height_inch) : null),
        dimensionUnit: String(reqJson.dimensionUnit || specJson.dimensionUnit || 'in'),
        bleedRequirementMm: reqJson.bleedRequirementMm ?? 3,
        safeAreaMm: reqJson.safeAreaMm ?? 3,
        requiredResolutionDpi: reqJson.requiredResolutionDpi ?? 300,
        colorModeRequirement: String(
          reqJson.colorModeRequirement || specJson.colorMode || 'full_color_cmyk',
        ),
        sideMode:
          (reqJson.sideMode || specJson.sideMode) === 'single_side'
            ? 'single_side'
            : 'double_side',
        pageCount:
          reqJson.pageCount ?? (specJson.pageCount ? Number(specJson.pageCount) : null),
        requiredFileFormats: reqJson.requiredFileFormats ?? ['PDF', 'AI', 'PSD', 'PNG', 'JPG'],
        fontRequirements:
          reqJson.fontRequirements ?? 'Convert all fonts to outlines/curves or embed in PDF.',
        finishingRequirements: Array.isArray(reqJson.finishingRequirements)
          ? reqJson.finishingRequirements
          : Array.isArray(specJson.finishingOptionCodes)
            ? (specJson.finishingOptionCodes as string[])
            : [],
        designServiceIncluded: Boolean(
          reqJson.designServiceIncluded || specJson.includeDesignService,
        ),
        artworkSpecNotes:
          reqJson.artworkSpecNotes ??
          (item.artwork_spec_notes ? String(item.artwork_spec_notes) : null),
      };

      const initRes = await artworkRepository.ensureDesignRequestForOrderItemTx(conn, {
        orderId: params.orderId,
        orderItemId: Number(item.id),
        customerId: params.customerId,
        productId: item.product_id ? Number(item.product_id) : null,
        workflowType,
        initialStageKey: determineInitialArtworkStage(workflowType),
        title: String(item.product_name_en_snapshot),
        instructions: specJson.designBriefNotes ? String(specJson.designBriefNotes) : null,
        requirementsSnapshot: reqSnapshot,
        actorUserId: params.actorUserId ?? null,
      });

      createdRequestIds.push(initRes.designRequestId);

      // Finalize any pre-checkout temporary artwork uploads attached to cartItemId / tempUploadUuids
      const tempUploadUuids = Array.isArray(specJson.tempUploadUuids)
        ? (specJson.tempUploadUuids as string[])
        : [];
      if (tempUploadUuids.length > 0 && initRes.created) {
        const placeholders = tempUploadUuids.map(() => '?').join(',');
        const [tempRows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM artwork_temp_uploads
           WHERE upload_uuid IN (${placeholders}) AND finalized_order_file_id IS NULL`,
          tempUploadUuids,
        );
        if (tempRows.length > 0) {
          const { versionId, versionNumber } = await artworkRepository.createArtworkVersionTx(
            conn,
            {
              designRequestId: initRes.designRequestId,
              orderId: params.orderId,
              orderItemId: Number(item.id),
              versionType: 'customer_upload',
              status: 'submitted',
              authorUserId: params.actorUserId ?? null,
              comments: 'Uploaded during checkout.',
              isCustomerVisible: true,
            },
          );

          let firstFileId: number | null = null;
          let firstChecksum: string | null = null;

          for (const tmp of tempRows) {
            const copied = await copyArtworkFileToOrderScope({
              sourceRelativePath: String(tmp.storage_relative_path),
              targetOrderId: params.orderId,
              extension: String(tmp.file_extension),
            });
            const [fRes] = await conn.execute<ResultSetHeader>(
              `INSERT INTO order_files (
                file_uuid, order_id, order_item_id, design_request_id, artwork_version_id,
                uploaded_by, file_role, file_category, artwork_component,
                original_filename, stored_filename, file_extension,
                storage_disk, storage_relative_path, mime_type, file_size_bytes, sha256_hash,
                validation_status, security_status, malware_scan_status, metadata_json,
                version_number, is_customer_visible, is_active, lifecycle_status
              ) VALUES (?, ?, ?, ?, ?, ?, 'customer_original', 'print_ready', ?, ?, ?, ?, 'private_artwork', ?, ?, ?, ?, 'valid_signature', 'verified_safe', 'not_scanned', ?, ?, 1, 1, 'active')`,
              [
                copied.fileUuid,
                params.orderId,
                Number(item.id),
                initRes.designRequestId,
                versionId,
                params.actorUserId ?? null,
                String(tmp.artwork_component || 'print_ready_file'),
                String(tmp.original_filename),
                copied.storedFilename,
                String(tmp.file_extension),
                copied.relativePath,
                String(tmp.mime_type),
                Number(tmp.file_size_bytes),
                String(tmp.sha256_hash),
                tmp.metadata_json ? JSON.stringify(parseJsonSafe(tmp.metadata_json, {})) : null,
                versionNumber,
              ],
            );
            const fileId = Number(fRes.insertId);
            if (!firstFileId) {
              firstFileId = fileId;
              firstChecksum = String(tmp.sha256_hash);
            }
            await conn.execute(
              `UPDATE artwork_temp_uploads SET finalized_order_file_id = ? WHERE id = ?`,
              [fileId, tmp.id],
            );
          }

          if (firstFileId) {
            await conn.execute(
              `UPDATE artwork_versions SET primary_file_id = ?, primary_file_checksum = ? WHERE id = ?`,
              [firstFileId, firstChecksum, versionId],
            );
          }

          await conn.execute(
            `UPDATE design_requests SET current_stage_key = 'designer_review' WHERE id = ?`,
            [initRes.designRequestId],
          );
          await conn.execute(
            `INSERT INTO artwork_status_history (
              design_request_id, order_item_id, from_stage_key, to_stage_key,
              artwork_version_id, changed_by, notes, is_customer_visible
            ) VALUES (?, ?, 'customer_upload', 'designer_review', ?, ?, 'Checkout artwork finalized for prepress review.', 1)`,
            [initRes.designRequestId, Number(item.id), versionId, params.actorUserId ?? null],
          );
        }
      }

      // If customer picked a specific reusable approved file pre-checkout, copy & register it cleanly
      const reusedSourceFileId = specJson.reusedSourceFileId
        ? Number(specJson.reusedSourceFileId)
        : null;
      if (reusedSourceFileId && Number.isInteger(reusedSourceFileId) && reusedSourceFileId > 0 && initRes.created && params.customerId) {
        const [srcRows] = await conn.execute<RowDataPacket[]>(
          `SELECT ofi.*, o.customer_id AS src_customer_id
           FROM order_files ofi
           JOIN orders o ON o.id = ofi.order_id
           WHERE ofi.id = ? AND ofi.security_status = 'verified_safe' AND ofi.lifecycle_status = 'active'
           LIMIT 1`,
          [reusedSourceFileId],
        );
        const srcFile = srcRows[0];
        if (srcFile && Number(srcFile.src_customer_id) === params.customerId) {
          try {
            const copied = await copyArtworkFileToOrderScope({
              sourceRelativePath: String(srcFile.storage_relative_path),
              targetOrderId: params.orderId,
              extension: String(srcFile.file_extension || path.extname(String(srcFile.original_filename))),
            });
            const { versionId, versionNumber } = await artworkRepository.createArtworkVersionTx(conn, {
              designRequestId: initRes.designRequestId,
              orderId: params.orderId,
              orderItemId: Number(item.id),
              versionType: 'customer_upload',
              status: 'submitted',
              authorUserId: params.actorUserId ?? null,
              comments: `Pre-selected reusable artwork "${srcFile.original_filename}" at checkout.`,
              isCustomerVisible: true,
            });
            const [fIns] = await conn.execute<ResultSetHeader>(
              `INSERT INTO order_files (
                file_uuid, order_id, order_item_id, design_request_id, artwork_version_id,
                uploaded_by, file_role, file_category, artwork_component,
                original_filename, stored_filename, file_extension,
                storage_disk, storage_relative_path, mime_type, file_size_bytes, sha256_hash,
                description, validation_status, security_status, malware_scan_status, metadata_json,
                version_number, is_customer_visible, is_active, lifecycle_status
              ) VALUES (?, ?, ?, ?, ?, ?, 'customer_original', 'print_ready', ?, ?, ?, ?, 'private_artwork', ?, ?, ?, ?, ?, 'valid_signature', 'verified_safe', 'not_scanned', ?, ?, 1, 1, 'active')`,
              [
                copied.fileUuid,
                params.orderId,
                Number(item.id),
                initRes.designRequestId,
                versionId,
                params.actorUserId ?? null,
                String(srcFile.artwork_component || 'print_ready_file'),
                String(srcFile.original_filename),
                copied.storedFilename,
                String(srcFile.file_extension || ''),
                copied.relativePath,
                String(srcFile.mime_type),
                Number(srcFile.file_size_bytes),
                String(srcFile.sha256_hash),
                `Reused from file #${srcFile.id}`,
                srcFile.metadata_json ? JSON.stringify(parseJsonSafe(srcFile.metadata_json, {})) : null,
                versionNumber,
              ],
            );
            await conn.execute(
              `UPDATE artwork_versions SET primary_file_id = ?, primary_file_checksum = ? WHERE id = ?`,
              [Number(fIns.insertId), String(srcFile.sha256_hash), versionId],
            );
            await conn.execute(
              `UPDATE design_requests SET workflow_type = 'artwork_reuse', reused_from_order_file_id = ?, current_stage_key = 'designer_review' WHERE id = ?`,
              [reusedSourceFileId, initRes.designRequestId],
            );
          } catch {
            // Keep initialized artwork request open for portal selection if source file binary is missing
          }
        }
      }

      // If order came from converted quotation with attachments, register them safely as reference_image / supporting_doc
      if (params.sourceQuoteId && initRes.created) {
        const [qFiles] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM custom_quote_attachments WHERE quote_id = ?`,
          [params.sourceQuoteId],
        );
        if (qFiles.length > 0) {
          const { versionId, versionNumber } = await artworkRepository.createArtworkVersionTx(
            conn,
            {
              designRequestId: initRes.designRequestId,
              orderId: params.orderId,
              orderItemId: Number(item.id),
              versionType: 'customer_upload',
              status: 'submitted',
              authorUserId: params.actorUserId ?? null,
              comments: 'Reference files linked from approved custom quotation (requires prepress & customer approval before production).',
              isCustomerVisible: true,
            },
          );
          for (const qf of qFiles) {
            const srcAbs = path.resolve(
              process.cwd(),
              env.PRIVATE_UPLOAD_DIR,
              'quotations',
              String(qf.relative_path),
            );
            const ext = path.extname(String(qf.original_filename)).toLowerCase() || '.bin';
            const fileUuid = crypto.randomUUID();
            const storedFilename = `${fileUuid}${ext}`;
            const relPath = path.posix.join('orders', String(params.orderId), storedFilename);
            const dstAbs = resolveSafeArtworkFilePath(relPath);
            try {
              await fs.mkdir(path.dirname(dstAbs), { recursive: true });
              await fs.copyFile(srcAbs, dstAbs);
              await conn.execute(
                `INSERT INTO order_files (
                  file_uuid, order_id, order_item_id, design_request_id, artwork_version_id,
                  uploaded_by, file_role, file_category, artwork_component,
                  original_filename, stored_filename, file_extension,
                  storage_disk, storage_relative_path, mime_type, file_size_bytes, sha256_hash,
                  description, validation_status, security_status, malware_scan_status,
                  version_number, is_customer_visible, is_active, lifecycle_status
                ) VALUES (?, ?, ?, ?, ?, ?, 'customer_original', 'supporting_doc', 'reference_image', ?, ?, ?, 'private_artwork', ?, ?, ?, ?, 'Transferred from approved quotation attachment', 'valid_signature', 'verified_safe', 'not_scanned', ?, 1, 1, 'active')`,
                [
                  fileUuid,
                  params.orderId,
                  Number(item.id),
                  initRes.designRequestId,
                  versionId,
                  params.actorUserId ?? null,
                  String(qf.original_filename),
                  storedFilename,
                  ext,
                  relPath,
                  String(qf.mime_type),
                  Number(qf.file_size_bytes),
                  String(qf.sha256_hash),
                  versionNumber,
                ],
              );
            } catch {
              // Skip if attachment missing on filesystem without aborting order conversion
            }
          }
        }
      }
    }

    await this.syncOrderArtworkContractTx(conn, params.orderId);
    return createdRequestIds;
  }

  async uploadPreCheckoutTempFile(params: {
    auth?: AuthContextData;
    guestCartToken?: string | null;
    file: StagedMulterFile;
    artworkComponent: ArtworkComponent;
    description?: string | null;
  }) {
    const promoted = await validateAndPromoteStagedArtworkFile({
      stagedFilePath: params.file.path,
      originalName: params.file.originalname,
      fileSizeBytes: params.file.size,
      targetBucket: 'temp',
      scopeFolder: params.auth ? `user-${params.auth.user.id}` : 'guest',
    });

    const uploadUuid = promoted.fileUuid;
    const customerId = params.auth ? await this.resolveCustomerIdForAuth(params.auth) : null;

    try {
      await withTransaction(async (conn) => {
        await conn.execute(
          `INSERT INTO artwork_temp_uploads (
            upload_uuid, customer_id, user_id, guest_cart_token,
            original_filename, stored_filename, storage_relative_path,
            file_extension, mime_type, file_size_bytes, sha256_hash,
            artwork_component, description, metadata_json, expires_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))`,
          [
            uploadUuid,
            customerId,
            params.auth?.user.id ?? null,
            params.guestCartToken ?? null,
            promoted.safeOriginalName,
            promoted.storedFilename,
            promoted.relativePath,
            promoted.inspection.extension,
            promoted.inspection.detectedMimeType,
            params.file.size,
            promoted.sha256Hash,
            params.artworkComponent,
            sanitizePlainText(params.description, 500),
            JSON.stringify({
              canPreviewInBrowser: promoted.inspection.canPreviewInBrowser,
              previewMode: promoted.inspection.previewMode,
              widthPx: promoted.inspection.widthPx,
              heightPx: promoted.inspection.heightPx,
              dpiX: promoted.inspection.dpiX,
              warnings: promoted.inspection.warnings,
            }),
            env.ARTWORK_TEMP_TTL_HOURS,
          ],
        );
      });
    } catch (err) {
      await safeDeleteUnlinkedFile(promoted.absolutePath);
      throw err;
    }

    return {
      uploadUuid,
      originalFilename: promoted.safeOriginalName,
      fileExtension: promoted.inspection.extension,
      mimeType: promoted.inspection.detectedMimeType,
      fileSizeBytes: params.file.size,
      sha256Hash: promoted.sha256Hash,
      warnings: promoted.inspection.warnings,
    };
  }

  async listCustomerArtwork(
    auth: AuthContextData,
    query: { stage?: string; workflowType?: string; q?: string; page: number; limit: number },
  ) {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    return artworkRepository.listArtworkRequests({
      customerId,
      stage: query.stage,
      workflowType: query.workflowType,
      q: query.q,
      page: query.page,
      limit: query.limit,
    });
  }

  async getCustomerArtwork(auth: AuthContextData, idOrNumber: string | number) {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    const detail = await artworkRepository.getArtworkDetail({
      idOrNumber,
      customerId,
      includeInternalData: false,
    });
    if (!detail) {
      throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
    }
    return {
      ...detail,
      approvalTerms: CUSTOMER_APPROVAL_TERMS,
    };
  }

  async listCustomerReusableFiles(auth: AuthContextData) {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT ofi.id, ofi.file_uuid, ofi.original_filename, ofi.file_extension, ofi.mime_type,
              ofi.file_size_bytes, ofi.artwork_component, ofi.version_number, ofi.created_at,
              o.order_number, oi.product_name_en_snapshot, oi.product_name_bn_snapshot
       FROM order_files ofi
       JOIN orders o ON o.id = ofi.order_id
       LEFT JOIN order_items oi ON oi.id = ofi.order_item_id
       JOIN design_requests dr ON dr.id = ofi.design_request_id
       WHERE o.customer_id = ?
         AND ofi.security_status = 'verified_safe'
         AND ofi.lifecycle_status = 'active'
         AND ofi.is_customer_visible = 1
         AND ofi.file_category IN ('print_ready', 'proof_file')
         AND dr.approved_version_id IS NOT NULL
       ORDER BY ofi.created_at DESC
       LIMIT 30`,
      [customerId],
    );
    return rows.map((r) => ({
      fileId: Number(r.id),
      fileUuid: String(r.file_uuid),
      originalFilename: String(r.original_filename),
      fileExtension: String(r.file_extension),
      fileSizeBytes: Number(r.file_size_bytes),
      artworkComponent: String(r.artwork_component),
      orderNumber: String(r.order_number),
      productNameEn: String(r.product_name_en_snapshot || ''),
      productNameBn: String(r.product_name_bn_snapshot || ''),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  async uploadCustomerArtworkFiles(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    files: StagedMulterFile[];
    artworkComponent: ArtworkComponent;
    fileCategory: ArtworkFileCategory;
    description?: string | null;
    comments?: string | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    if (!params.files || params.files.length === 0) {
      throw new AppError('At least one artwork file is required.', 422, 'FILES_REQUIRED');
    }
    if (params.files.length > env.ARTWORK_MAX_FILES_PER_UPLOAD) {
      await cleanupStagedFiles(params.files);
      throw new AppError(
        `Maximum ${env.ARTWORK_MAX_FILES_PER_UPLOAD} files per upload batch permitted.`,
        422,
        'TOO_MANY_FILES_IN_BATCH',
      );
    }

    const customerId = await this.resolveCustomerIdForAuth(params.auth);
    const existing = await this.getCustomerArtwork(params.auth, params.idOrNumber);

    if (['cancelled', 'rejected', 'refunded', 'completed'].includes(existing.orderStatusKey)) {
      await cleanupStagedFiles(params.files);
      throw new AppError(
        'Artwork cannot be uploaded for cancelled or completed orders.',
        422,
        'ORDER_CLOSED_FOR_ARTWORK',
      );
    }

    // Check per-request file count & per-order byte quota
    const quotaRows = await queryRows<RowDataPacket[]>(
      `SELECT
         (SELECT COUNT(*) FROM order_files WHERE design_request_id = ? AND lifecycle_status IN ('active', 'historical')) AS req_file_count,
         (SELECT COALESCE(SUM(file_size_bytes), 0) FROM order_files WHERE order_id = ? AND lifecycle_status IN ('active', 'historical')) AS order_bytes`,
      [existing.id, existing.orderId],
    );
    const reqFileCount = Number(quotaRows[0]?.req_file_count ?? 0);
    const currentOrderBytes = Number(quotaRows[0]?.order_bytes ?? 0);
    const batchBytes = params.files.reduce((acc, f) => acc + Number(f.size || 0), 0);

    if (reqFileCount + params.files.length > env.ARTWORK_MAX_FILES_PER_REQUEST) {
      await cleanupStagedFiles(params.files);
      throw new AppError(
        `Request file quota exceeded (${env.ARTWORK_MAX_FILES_PER_REQUEST} files max per artwork request).`,
        422,
        'REQUEST_FILE_QUOTA_EXCEEDED',
      );
    }
    if (currentOrderBytes + batchBytes > env.ARTWORK_MAX_STORAGE_PER_ORDER_BYTES) {
      await cleanupStagedFiles(params.files);
      throw new AppError(
        `Order storage quota exceeded (${Math.round(env.ARTWORK_MAX_STORAGE_PER_ORDER_BYTES / (1024 * 1024))} MB max per order).`,
        413,
        'ORDER_STORAGE_QUOTA_EXCEEDED',
      );
    }

    const promotedFiles: Awaited<ReturnType<typeof validateAndPromoteStagedArtworkFile>>[] = [];
    try {
      for (const f of params.files) {
        const promoted = await validateAndPromoteStagedArtworkFile({
          stagedFilePath: f.path,
          originalName: f.originalname,
          fileSizeBytes: f.size,
          targetBucket: 'orders',
          scopeFolder: String(existing.orderId),
          requirements: existing.artworkRequirements as ArtworkRequirementsSnapshot,
        });
        promotedFiles.push(promoted);
      }
    } catch (err) {
      await cleanupStagedFiles(params.files);
      await Promise.all(promotedFiles.map((p) => safeDeleteUnlinkedFile(p.absolutePath)));
      throw err;
    }

    let queuedNotification: { queueId: number | null; subject: string; bodyText: string; to: string | null } = {
      queueId: null,
      subject: '',
      bodyText: '',
      to: null,
    };

    try {
      await withTransaction(async (conn) => {
        const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
        if (!locked || Number(locked.order_customer_id) !== customerId) {
          throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
        }

        // If previously approved or in production_approval, new customer upload invalidates previous approval on new version
        const hadValidApproval = Boolean(locked.approved_version_id);
        if (hadValidApproval) {
          await conn.execute(
            `UPDATE artwork_approvals
             SET is_valid = 0, invalidated_at = NOW(), invalidated_by = ?,
                 invalidated_reason = 'Superseded by new customer artwork upload'
             WHERE design_request_id = ? AND is_valid = 1`,
            [params.auth.user.id, existing.id],
          );
          await conn.execute(
            `UPDATE artwork_production_packages SET package_status = 'superseded' WHERE design_request_id = ? AND package_status = 'ready'`,
            [existing.id],
          );
          await conn.execute(
            `UPDATE design_requests SET approved_version_id = NULL, production_file_version_id = NULL, is_production_ready = 0, prepress_status = 'pending' WHERE id = ?`,
            [existing.id],
          );
        }

        const { versionId, versionNumber } = await artworkRepository.createArtworkVersionTx(conn, {
          designRequestId: existing.id,
          orderId: existing.orderId,
          orderItemId: existing.orderItemId,
          versionType: 'customer_upload',
          status: 'submitted',
          authorUserId: params.auth.user.id,
          comments: sanitizePlainText(params.comments, 1500),
          isCustomerVisible: true,
          supersedePreviousOpenVersions: true,
        });

        let firstFileId: number | null = null;
        let firstChecksum: string | null = null;

        for (const pf of promotedFiles) {
          const [ins] = await conn.execute<ResultSetHeader>(
            `INSERT INTO order_files (
              file_uuid, order_id, order_item_id, design_request_id, artwork_version_id,
              uploaded_by, file_role, file_category, artwork_component,
              original_filename, stored_filename, file_extension,
              storage_disk, storage_relative_path, mime_type, file_size_bytes, sha256_hash,
              description, validation_status, security_status, malware_scan_status, metadata_json,
              version_number, is_customer_visible, is_active, lifecycle_status
            ) VALUES (?, ?, ?, ?, ?, ?, 'customer_original', ?, ?, ?, ?, ?, 'private_artwork', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 'active')`,
            [
              pf.fileUuid,
              existing.orderId,
              existing.orderItemId,
              existing.id,
              versionId,
              params.auth.user.id,
              params.fileCategory,
              params.artworkComponent,
              pf.safeOriginalName,
              pf.storedFilename,
              pf.inspection.extension,
              pf.relativePath,
              pf.inspection.detectedMimeType,
              params.files[promotedFiles.indexOf(pf)]?.size ?? 0,
              pf.sha256Hash,
              sanitizePlainText(params.description, 500),
              pf.inspection.validationStatus,
              pf.inspection.securityStatus,
              pf.inspection.malwareScanStatus,
              JSON.stringify({
                canPreviewInBrowser: pf.inspection.canPreviewInBrowser,
                previewMode: pf.inspection.previewMode,
                widthPx: pf.inspection.widthPx,
                heightPx: pf.inspection.heightPx,
                dpiX: pf.inspection.dpiX,
                dpiY: pf.inspection.dpiY,
                pdfVersion: pf.inspection.pdfVersion,
                estimatedPdfPages: pf.inspection.estimatedPdfPages,
                warnings: pf.inspection.warnings,
                automatedChecks: pf.inspection.automatedChecks,
              }),
              versionNumber,
            ],
          );
          if (!firstFileId) {
            firstFileId = Number(ins.insertId);
            firstChecksum = pf.sha256Hash;
          }
        }

        if (firstFileId) {
          await conn.execute(
            `UPDATE artwork_versions SET primary_file_id = ?, primary_file_checksum = ? WHERE id = ?`,
            [firstFileId, firstChecksum, versionId],
          );
        }

        const fromStage = String(locked.current_stage_key) as ArtworkStageKey;
        const nextStage: ArtworkStageKey = 'designer_review';
        if (fromStage !== nextStage) {
          await conn.execute(
            `UPDATE design_requests SET current_stage_key = ?, prepress_status = 'pending' WHERE id = ?`,
            [nextStage, existing.id],
          );
          await conn.execute(
            `INSERT INTO artwork_status_history (
              design_request_id, order_item_id, from_stage_key, to_stage_key,
              artwork_version_id, changed_by, notes, is_customer_visible
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              existing.id,
              existing.orderItemId,
              fromStage,
              nextStage,
              versionId,
              params.auth.user.id,
              `Customer uploaded ${promotedFiles.length} file(s) as Version ${versionNumber}${hadValidApproval ? ' (previous approval invalidated)' : ''}.`,
            ],
          );
        }

        await this.syncOrderArtworkContractTx(conn, existing.orderId);

        const notif = await recordArtworkNotificationTx(conn, {
          recipientUserId: locked.assigned_designer_id ? Number(locked.assigned_designer_id) : params.auth.user.id,
          recipientEmail: params.auth.user.email,
          eventKey: hadValidApproval ? 'artwork_approval_invalidated' : 'artwork_uploaded',
          titleEn: `Artwork Version ${versionNumber} Uploaded (${existing.orderNumber})`,
          titleBn: `আর্টওয়ার্ক সংস্করণ ${versionNumber} আপলোড হয়েছে (${existing.orderNumber})`,
          bodyEn: `${promotedFiles.length} artwork file(s) uploaded for ${existing.productNameEn} (Request ${existing.requestNumber}).`,
          bodyBn: `${existing.productNameBn}-এর জন্য ${promotedFiles.length}টি আর্টওয়ার্ক ফাইল আপলোড হয়েছে।`,
          referenceId: existing.id,
          sendEmailWhenConfigured: true,
        });
        queuedNotification = {
          queueId: notif.queuedEmailId,
          subject: `ColorLab Printers — Artwork Version ${versionNumber} Uploaded (${existing.orderNumber})`,
          bodyText: `We received ${promotedFiles.length} artwork file(s) for order ${existing.orderNumber} (${existing.requestNumber}). Our prepress team will review it shortly.`,
          to: params.auth.user.email,
        };

        await conn
          .execute(
            `INSERT INTO system_audit_logs (
              actor_user_id, module_key, action_type, entity_type, entity_id,
              summary, new_values_json, ip_address, user_agent
            ) VALUES (?, 'artwork_management', 'ARTWORK_FILES_UPLOADED', 'design_requests', ?, ?, ?, ?, ?)`,
            [
              params.auth.user.id,
              String(existing.id),
              `Customer uploaded Version ${versionNumber} (${promotedFiles.length} files) for ${existing.requestNumber}`,
              JSON.stringify({ versionNumber, files: promotedFiles.map((f) => f.safeOriginalName) }),
              params.meta.ipAddress,
              params.meta.userAgent.slice(0, 500),
            ],
          )
          .catch(() => undefined);
      });
    } catch (err) {
      await Promise.all(promotedFiles.map((p) => safeDeleteUnlinkedFile(p.absolutePath)));
      throw err;
    }

    await dispatchQueuedArtworkEmailBestEffort(queuedNotification);
    return this.getCustomerArtwork(params.auth, existing.id);
  }

  async reuseCustomerArtwork(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    sourceOrderFileId: number;
    notes?: string | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    const customerId = await this.resolveCustomerIdForAuth(params.auth);
    const existing = await this.getCustomerArtwork(params.auth, params.idOrNumber);

    const srcRows = await queryRows<RowDataPacket[]>(
      `SELECT ofi.*, o.customer_id AS src_customer_id
       FROM order_files ofi
       JOIN orders o ON o.id = ofi.order_id
       WHERE ofi.id = ? AND ofi.security_status = 'verified_safe' AND ofi.lifecycle_status = 'active'
       LIMIT 1`,
      [params.sourceOrderFileId],
    );
    const srcFile = srcRows[0];
    if (!srcFile || Number(srcFile.src_customer_id) !== customerId) {
      throw new AppError(
        'Selected source artwork does not exist or does not belong to your account.',
        403,
        'FORBIDDEN_ARTWORK_REUSE',
      );
    }

    const copied = await copyArtworkFileToOrderScope({
      sourceRelativePath: String(srcFile.storage_relative_path),
      targetOrderId: existing.orderId,
      extension: String(srcFile.file_extension || path.extname(String(srcFile.original_filename))),
    });

    try {
      await withTransaction(async (conn) => {
        const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
        if (!locked || Number(locked.order_customer_id) !== customerId) {
          throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
        }

        const { versionId, versionNumber } = await artworkRepository.createArtworkVersionTx(conn, {
          designRequestId: existing.id,
          orderId: existing.orderId,
          orderItemId: existing.orderItemId,
          versionType: 'customer_upload',
          status: 'submitted',
          authorUserId: params.auth.user.id,
          comments: `Reused previous artwork "${srcFile.original_filename}". ${sanitizePlainText(params.notes, 500) ?? ''}`.trim(),
          isCustomerVisible: true,
          supersedePreviousOpenVersions: true,
        });

        const [fileIns] = await conn.execute<ResultSetHeader>(
          `INSERT INTO order_files (
            file_uuid, order_id, order_item_id, design_request_id, artwork_version_id,
            uploaded_by, file_role, file_category, artwork_component,
            original_filename, stored_filename, file_extension,
            storage_disk, storage_relative_path, mime_type, file_size_bytes, sha256_hash,
            description, validation_status, security_status, malware_scan_status, metadata_json,
            version_number, is_customer_visible, is_active, lifecycle_status
          ) VALUES (?, ?, ?, ?, ?, ?, 'customer_original', 'print_ready', ?, ?, ?, ?, 'private_artwork', ?, ?, ?, ?, ?, 'valid_signature', 'verified_safe', 'not_scanned', ?, ?, 1, 1, 'active')`,
          [
            copied.fileUuid,
            existing.orderId,
            existing.orderItemId,
            existing.id,
            versionId,
            params.auth.user.id,
            String(srcFile.artwork_component || 'print_ready_file'),
            String(srcFile.original_filename),
            copied.storedFilename,
            String(srcFile.file_extension || ''),
            copied.relativePath,
            String(srcFile.mime_type),
            Number(srcFile.file_size_bytes),
            String(srcFile.sha256_hash),
            `Reused from file #${srcFile.id}`,
            srcFile.metadata_json ? JSON.stringify(parseJsonSafe(srcFile.metadata_json, {})) : null,
            versionNumber,
          ],
        );

        await conn.execute(
          `UPDATE artwork_versions SET primary_file_id = ?, primary_file_checksum = ? WHERE id = ?`,
          [Number(fileIns.insertId), String(srcFile.sha256_hash), versionId],
        );

        const fromStage = String(locked.current_stage_key) as ArtworkStageKey;
        await conn.execute(
          `UPDATE design_requests
           SET workflow_type = 'artwork_reuse', reused_from_order_file_id = ?,
               current_stage_key = 'designer_review', prepress_status = 'pending',
               approved_version_id = NULL, is_production_ready = 0
           WHERE id = ?`,
          [params.sourceOrderFileId, existing.id],
        );

        await conn.execute(
          `INSERT INTO artwork_status_history (
            design_request_id, order_item_id, from_stage_key, to_stage_key,
            artwork_version_id, changed_by, notes, is_customer_visible
          ) VALUES (?, ?, ?, 'designer_review', ?, ?, 'Customer selected previous artwork for spec verification & new approval.', 1)`,
          [existing.id, existing.orderItemId, fromStage, versionId, params.auth.user.id],
        );

        await this.syncOrderArtworkContractTx(conn, existing.orderId);

        await conn
          .execute(
            `INSERT INTO system_audit_logs (
              actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
            ) VALUES (?, 'artwork_management', 'ARTWORK_REUSED', 'design_requests', ?, ?, ?, ?)`,
            [
              params.auth.user.id,
              String(existing.id),
              `Reused file #${params.sourceOrderFileId} as Version ${versionNumber}`,
              params.meta.ipAddress,
              params.meta.userAgent.slice(0, 500),
            ],
          )
          .catch(() => undefined);
      });
    } catch (err) {
      await safeDeleteUnlinkedFile(copied.absolutePath);
      throw err;
    }

    return this.getCustomerArtwork(params.auth, existing.id);
  }

  async submitCustomerDesignRequest(params: {
    auth: AuthContextData;
    input: {
      orderId: number;
      orderItemId: number;
      designTitle: string;
      designCategory?: string | null;
      designDescription: string;
      requiredText?: string | null;
      companyName?: string | null;
      brandInformation?: string | null;
      preferredColors?: string | null;
      preferredStyle?: string | null;
      requiredDimensions?: string | null;
      printingSpecifications?: string | null;
      preferredCompletionDate?: string | null;
      additionalInstructions?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const customerId = await this.resolveCustomerIdForAuth(params.auth);

    const reqRows = await queryRows<RowDataPacket[]>(
      `SELECT oi.id AS order_item_id, oi.product_id, oi.product_name_en_snapshot,
              oi.width_inch, oi.height_inch, oi.spec_snapshot_json, oi.artwork_requirements_json,
              o.id AS order_id, o.order_number, o.customer_id
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE oi.id = ? AND o.id = ? AND o.customer_id = ?
       LIMIT 1`,
      [params.input.orderItemId, params.input.orderId, customerId],
    );
    const item = reqRows[0];
    if (!item) {
      throw new AppError(
        'Order item not found or does not belong to your account.',
        404,
        'ORDER_ITEM_NOT_FOUND',
      );
    }

    const designBrief = {
      designTitle: sanitizePlainText(params.input.designTitle, 180) || params.input.designTitle,
      designCategory: sanitizePlainText(params.input.designCategory, 120),
      designDescription:
        sanitizePlainText(params.input.designDescription, 4000) || params.input.designDescription,
      requiredText: sanitizePlainText(params.input.requiredText, 3000),
      companyName: sanitizePlainText(params.input.companyName, 180),
      brandInformation: sanitizePlainText(params.input.brandInformation, 2000),
      preferredColors: sanitizePlainText(params.input.preferredColors, 500),
      preferredStyle: sanitizePlainText(params.input.preferredStyle, 500),
      requiredDimensions: sanitizePlainText(params.input.requiredDimensions, 255),
      printingSpecifications: sanitizePlainText(params.input.printingSpecifications, 1500),
      preferredCompletionDate: params.input.preferredCompletionDate ?? null,
      additionalInstructions: sanitizePlainText(params.input.additionalInstructions, 2000),
    };

    const requestId = await withTransaction(async (conn) => {
      const existingReq = await artworkRepository.ensureDesignRequestForOrderItemTx(conn, {
        orderId: Number(item.order_id),
        orderItemId: Number(item.order_item_id),
        customerId,
        productId: item.product_id ? Number(item.product_id) : null,
        workflowType: 'design_service',
        initialStageKey: 'customer_upload',
        title: designBrief.designTitle,
        instructions: designBrief.designDescription,
        designBrief,
        requirementsSnapshot: parseJsonSafe<ArtworkRequirementsSnapshot>(
          item.artwork_requirements_json,
          {
            requiresArtwork: true,
            workflowChoice: 'design_service',
            finishedWidthInch: item.width_inch !== null ? Number(item.width_inch) : null,
            finishedHeightInch: item.height_inch !== null ? Number(item.height_inch) : null,
            dimensionUnit: 'in',
            bleedRequirementMm: 3,
            safeAreaMm: 3,
            requiredResolutionDpi: 300,
            colorModeRequirement: 'full_color_cmyk',
            sideMode: 'double_side',
            pageCount: null,
            requiredFileFormats: ['PDF', 'AI'],
            fontRequirements: 'Outlined fonts',
            finishingRequirements: [],
            designServiceIncluded: true,
            artworkSpecNotes: null,
          },
        ),
        actorUserId: params.auth.user.id,
      });

      await conn.execute(
        `UPDATE design_requests
         SET workflow_type = 'design_service',
             title = ?,
             design_category = ?,
             instructions = ?,
             design_brief_json = ?,
             requested_completion_date = ?
         WHERE id = ?`,
        [
          designBrief.designTitle,
          designBrief.designCategory,
          designBrief.designDescription,
          JSON.stringify(designBrief),
          params.input.preferredCompletionDate || null,
          existingReq.designRequestId,
        ],
      );

      await recordArtworkNotificationTx(conn, {
        recipientUserId: params.auth.user.id,
        recipientEmail: params.auth.user.email,
        eventKey: 'design_request_submitted',
        titleEn: `Design Brief Submitted (${item.order_number})`,
        titleBn: `ডিজাইন ব্রিফ জমা হয়েছে (${item.order_number})`,
        bodyEn: `Your professional design request "${designBrief.designTitle}" has been queued for designer assignment.`,
        bodyBn: `আপনার ডিজাইন অনুরোধ "${designBrief.designTitle}" ডিজাইনার বরাদ্দের জন্য জমা হয়েছে।`,
        referenceId: existingReq.designRequestId,
      });

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
          ) VALUES (?, 'artwork_management', 'DESIGN_REQUEST_SUBMITTED', 'design_requests', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            String(existingReq.designRequestId),
            `Customer submitted design brief "${designBrief.designTitle}" for order ${item.order_number}`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);

      return existingReq.designRequestId;
    });

    return this.getCustomerArtwork(params.auth, requestId);
  }

  async addFeedback(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    isCustomerActor: boolean;
    input: {
      artworkVersionId: number;
      feedbackCategory: FeedbackCategory;
      artworkComponent?: string | null;
      pageNumber?: number | null;
      annotationXPct?: number | null;
      annotationYPct?: number | null;
      commentText: string;
      isInternal: boolean;
    };
  }) {
    const detail = params.isCustomerActor
      ? await this.getCustomerArtwork(params.auth, params.idOrNumber)
      : await this.getAdminArtwork(params.auth, params.idOrNumber);

    const targetVer = detail.versions.find((v) => v.id === params.input.artworkVersionId);
    if (!targetVer) {
      throw new AppError('Target artwork version not found.', 404, 'ARTWORK_VERSION_NOT_FOUND');
    }

    const authorRole: 'customer' | 'designer' | 'staff' = params.isCustomerActor
      ? 'customer'
      : params.auth.roles.includes('designer')
        ? 'designer'
        : 'staff';

    const cleanComment = sanitizePlainText(params.input.commentText, 2000);
    if (!cleanComment) {
      throw new AppError('Feedback text cannot be empty.', 422, 'FEEDBACK_EMPTY');
    }

    await withTransaction(async (conn) => {
      await conn.execute(
        `INSERT INTO artwork_feedback (
          design_request_id, artwork_version_id, author_user_id, author_role,
          feedback_category, artwork_component, page_number,
          annotation_x_pct, annotation_y_pct, comment_text, is_internal
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          detail.id,
          params.input.artworkVersionId,
          params.auth.user.id,
          authorRole,
          params.input.feedbackCategory,
          params.input.artworkComponent ?? null,
          params.input.pageNumber ?? null,
          params.input.annotationXPct ?? null,
          params.input.annotationYPct ?? null,
          cleanComment,
          params.isCustomerActor ? 0 : params.input.isInternal ? 1 : 0,
        ],
      );
    });

    return params.isCustomerActor
      ? this.getCustomerArtwork(params.auth, detail.id)
      : this.getAdminArtwork(params.auth, detail.id);
  }

  async requestCustomerRevision(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    input: {
      artworkVersionId: number;
      orderFileId?: number | null;
      revisionCategory: FeedbackCategory;
      feedbackText: string;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const customerId = await this.resolveCustomerIdForAuth(params.auth);
    const existing = await this.getCustomerArtwork(params.auth, params.idOrNumber);

    await withTransaction(async (conn) => {
      const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
      if (!locked || Number(locked.order_customer_id) !== customerId) {
        throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
      }

      const [verRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM artwork_versions WHERE id = ? AND design_request_id = ? FOR UPDATE`,
        [params.input.artworkVersionId, existing.id],
      );
      const ver = verRows[0];
      if (!ver || Boolean(ver.is_superseded) || Boolean(ver.is_withdrawn) || !ver.is_customer_visible) {
        throw new AppError(
          'Revisions can only be requested against the active visible artwork version.',
          422,
          'INVALID_REVISION_TARGET_VERSION',
        );
      }

      const cleanFeedback = sanitizePlainText(params.input.feedbackText, 3000) || params.input.feedbackText.trim();
      const currentRevisions = Number(locked.revision_count ?? 0);
      const includedLimit = Number(locked.included_revision_limit ?? 2);
      const isChargeable = currentRevisions >= includedLimit ? 1 : 0;

      await conn.execute(
        `INSERT INTO artwork_revision_requests (
          design_request_id, artwork_version_id, order_file_id, revision_category,
          requested_by, assigned_designer_id, feedback_text, status, is_chargeable
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
        [
          existing.id,
          params.input.artworkVersionId,
          params.input.orderFileId ?? ver.primary_file_id ?? null,
          params.input.revisionCategory,
          params.auth.user.id,
          locked.assigned_designer_id ?? null,
          cleanFeedback,
          isChargeable,
        ],
      );

      await conn.execute(
        `INSERT INTO artwork_feedback (
          design_request_id, artwork_version_id, author_user_id, author_role,
          feedback_category, comment_text, is_internal
        ) VALUES (?, ?, ?, 'customer', ?, ?, 0)`,
        [existing.id, params.input.artworkVersionId, params.auth.user.id, params.input.revisionCategory, cleanFeedback],
      );

      const fromStage = String(locked.current_stage_key) as ArtworkStageKey;
      await conn.execute(
        `UPDATE artwork_versions SET status = 'revision_requested' WHERE id = ?`,
        [params.input.artworkVersionId],
      );
      await conn.execute(
        `UPDATE design_requests
         SET current_stage_key = 'design_revision',
             revision_count = revision_count + 1,
             approved_version_id = NULL,
             is_production_ready = 0
         WHERE id = ?`,
        [existing.id],
      );

      await conn.execute(
        `INSERT INTO artwork_status_history (
          design_request_id, order_item_id, from_stage_key, to_stage_key,
          artwork_version_id, changed_by, notes, is_customer_visible
        ) VALUES (?, ?, ?, 'design_revision', ?, ?, ?, 1)`,
        [
          existing.id,
          existing.orderItemId,
          fromStage,
          params.input.artworkVersionId,
          params.auth.user.id,
          `Customer requested revision (${params.input.revisionCategory}).`,
        ],
      );

      await this.syncOrderArtworkContractTx(conn, existing.orderId);

      await recordArtworkNotificationTx(conn, {
        recipientUserId: locked.assigned_designer_id ? Number(locked.assigned_designer_id) : null,
        eventKey: 'artwork_revision_requested',
        titleEn: `Revision Requested (${existing.orderNumber})`,
        titleBn: `রিভিশন অনুরোধ পাওয়া গেছে (${existing.orderNumber})`,
        bodyEn: `Customer requested changes on Version ${ver.version_number} (${existing.requestNumber}).`,
        bodyBn: `কাস্টমার সংস্করণ ${ver.version_number}-এর ওপর পরিবর্তনের অনুরোধ করেছেন।`,
        referenceId: existing.id,
      });

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
          ) VALUES (?, 'artwork_management', 'ARTWORK_REVISION_REQUESTED', 'design_requests', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            String(existing.id),
            `Revision requested on ${existing.requestNumber} v${ver.version_number}`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);
    });

    return this.getCustomerArtwork(params.auth, existing.id);
  }

  async approveArtwork(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    isStaffAssisted: boolean;
    artworkVersionId: number;
    approvalChannel: ApprovalChannel;
    confirmedTerms: boolean;
    evidenceReference?: string | null;
    comments?: string | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    const customerId = params.isStaffAssisted
      ? undefined
      : await this.resolveCustomerIdForAuth(params.auth);

    const hasStaffApprovalPerm =
      params.auth.roles.includes('super_admin') ||
      params.auth.roles.includes('admin') ||
      params.auth.permissions.includes('artwork.record_customer_approval');

    let queuedNotification: { queueId: number | null; subject: string; bodyText: string; to: string | null } = {
      queueId: null,
      subject: '',
      bodyText: '',
      to: null,
    };

    const requestId = await withTransaction(async (conn) => {
      const preFetch = await artworkRepository.getArtworkDetail({
        idOrNumber: params.idOrNumber,
        customerId,
        includeInternalData: params.isStaffAssisted,
      });
      if (!preFetch) {
        throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
      }

      const locked = await artworkRepository.lockDesignRequestById(conn, preFetch.id);
      if (!locked) {
        throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
      }

      const [verRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM artwork_versions WHERE id = ? AND design_request_id = ? FOR UPDATE`,
        [params.artworkVersionId, preFetch.id],
      );
      const ver = verRows[0];

      const [fileRows] = ver
        ? await conn.execute<RowDataPacket[]>(
            `SELECT id, sha256_hash FROM order_files
             WHERE artwork_version_id = ? AND lifecycle_status = 'active' AND security_status = 'verified_safe'
             ORDER BY id ASC`,
            [params.artworkVersionId],
          )
        : [[] as RowDataPacket[]];

      const [existingApprovals] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM artwork_approvals
         WHERE design_request_id = ? AND artwork_version_id = ? AND is_valid = 1 AND decision = 'approved'
         FOR UPDATE`,
        [preFetch.id, params.artworkVersionId],
      );

      const isOwner =
        !params.isStaffAssisted &&
        customerId !== undefined &&
        Number(locked.order_customer_id) === customerId;

      const verdict = validateArtworkApprovalAttempt({
        isOwnerCustomer: isOwner,
        isStaffAssisted: params.isStaffAssisted,
        hasStaffApprovalPermission: hasStaffApprovalPerm,
        approvalChannel: params.approvalChannel,
        evidenceReference: params.evidenceReference,
        versionExists: Boolean(ver),
        versionIsWithdrawn: Boolean(ver?.is_withdrawn),
        versionIsSuperseded: Boolean(ver?.is_superseded),
        versionStatus: (ver?.status ?? 'submitted') as never,
        hasProofFiles: fileRows.length > 0,
        alreadyApprovedForVersion: existingApprovals.length > 0,
        confirmedTerms: params.confirmedTerms,
      });

      if (!verdict.allowed) {
        throw new AppError(verdict.messageEn, 422, verdict.code);
      }

      const primaryFile = fileRows[0];
      const statementText = `${CUSTOMER_APPROVAL_TERMS.statementEn} | ${CUSTOMER_APPROVAL_TERMS.statementBn}`;

      await conn.execute(
        `INSERT INTO artwork_approvals (
          design_request_id, artwork_version_id, order_file_id, approved_file_checksum,
          approval_scope, approval_channel, decision,
          approval_statement_version, approval_statement_text,
          decided_by, recorded_by_staff_id, comments, evidence_reference, is_valid
        ) VALUES (?, ?, ?, ?, 'customer_approval', ?, 'approved', ?, ?, ?, ?, ?, ?, 1)`,
        [
          preFetch.id,
          params.artworkVersionId,
          Number(primaryFile.id),
          String(primaryFile.sha256_hash),
          params.approvalChannel,
          APPROVAL_STATEMENT_VERSION,
          statementText,
          params.isStaffAssisted ? (locked.customer_user_id ?? null) : params.auth.user.id,
          params.isStaffAssisted ? params.auth.user.id : null,
          sanitizePlainText(params.comments, 500),
          sanitizePlainText(params.evidenceReference, 500),
        ],
      );

      // Mark open revisions resolved once customer approves newer version
      await conn.execute(
        `UPDATE artwork_revision_requests
         SET status = 'closed', resolved_at = COALESCE(resolved_at, NOW()),
             resolved_version_id = COALESCE(resolved_version_id, ?)
         WHERE design_request_id = ? AND status IN ('open', 'in_review', 'accepted', 'in_progress', 'proof_submitted', 'addressed')`,
        [params.artworkVersionId, preFetch.id],
      );

      await conn.execute(
        `UPDATE artwork_versions SET status = 'approved' WHERE id = ?`,
        [params.artworkVersionId],
      );

      const fromStage = String(locked.current_stage_key) as ArtworkStageKey;
      await conn.execute(
        `UPDATE design_requests
         SET current_stage_key = 'customer_approval',
             approved_version_id = ?,
             active_proof_version_id = ?
         WHERE id = ?`,
        [params.artworkVersionId, params.artworkVersionId, preFetch.id],
      );

      await conn.execute(
        `INSERT INTO artwork_status_history (
          design_request_id, order_item_id, from_stage_key, to_stage_key,
          artwork_version_id, changed_by, notes, is_customer_visible
        ) VALUES (?, ?, ?, 'customer_approval', ?, ?, ?, 1)`,
        [
          preFetch.id,
          preFetch.orderItemId,
          fromStage,
          params.artworkVersionId,
          params.auth.user.id,
          params.isStaffAssisted
            ? `Staff recorded customer approval via ${params.approvalChannel} (Ref: ${params.evidenceReference}).`
            : `Customer explicitly approved Artwork Version ${ver!.version_number}.`,
        ],
      );

      await this.syncOrderArtworkContractTx(conn, preFetch.orderId);

      const customerEmail = locked.customer_email_snapshot
        ? String(locked.customer_email_snapshot)
        : null;
      const notif = await recordArtworkNotificationTx(conn, {
        recipientUserId: locked.customer_user_id ? Number(locked.customer_user_id) : null,
        recipientEmail: customerEmail,
        eventKey: 'artwork_approved',
        titleEn: `Artwork Approved (${preFetch.orderNumber})`,
        titleBn: `আর্টওয়ার্ক অনুমোদিত হয়েছে (${preFetch.orderNumber})`,
        bodyEn: `Version ${ver!.version_number} of ${preFetch.productNameEn} (${preFetch.requestNumber}) is approved and queued for final print preparation.`,
        bodyBn: `${preFetch.productNameBn}-এর সংস্করণ ${ver!.version_number} চূড়ান্ত প্রিন্ট প্রস্তুতির জন্য অনুমোদিত হয়েছে।`,
        referenceId: preFetch.id,
        sendEmailWhenConfigured: true,
      });

      queuedNotification = {
        queueId: notif.queuedEmailId,
        subject: `ColorLab Printers — Artwork Approved (${preFetch.orderNumber})`,
        bodyText: `Artwork Version ${ver!.version_number} for order ${preFetch.orderNumber} (${preFetch.requestNumber}) has been officially approved.`,
        to: customerEmail,
      };

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
          ) VALUES (?, 'artwork_management', ?, 'design_requests', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            params.isStaffAssisted ? 'ARTWORK_STAFF_ASSISTED_APPROVAL' : 'ARTWORK_CUSTOMER_APPROVED',
            String(preFetch.id),
            `Approved ${preFetch.requestNumber} v${ver!.version_number} via ${params.approvalChannel}`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);

      return preFetch.id;
    });

    await dispatchQueuedArtworkEmailBestEffort(queuedNotification);

    return params.isStaffAssisted
      ? this.getAdminArtwork(params.auth, requestId)
      : this.getCustomerArtwork(params.auth, requestId);
  }

  // ==================== ADMIN & DESIGNER WORKSPACE ====================

  async getAdminSummary(auth: AuthContextData) {
    return artworkRepository.getAdminSummary(this.getScopedDesignerFilter(auth));
  }

  async listAdminArtwork(
    auth: AuthContextData,
    query: {
      stage?: string;
      workflowType?: string;
      priority?: string;
      designerId?: string;
      unassignedOnly?: boolean;
      attentionOnly?: boolean;
      orderId?: number;
      customerId?: number;
      q?: string;
      dateFrom?: string;
      dateTo?: string;
      sortBy?: 'updated_at' | 'due_at' | 'priority' | 'created_at';
      sortDir?: 'asc' | 'desc';
      page: number;
      limit: number;
    },
  ) {
    return artworkRepository.listArtworkRequests({
      ...query,
      scopedDesignerId: this.getScopedDesignerFilter(auth),
    });
  }

  async getAdminArtwork(auth: AuthContextData, idOrNumber: string | number) {
    const detail = await artworkRepository.getArtworkDetail({
      idOrNumber,
      scopedDesignerId: this.getScopedDesignerFilter(auth),
      includeInternalData: true,
    });
    if (!detail) {
      throw new AppError(
        'Artwork request not found or outside your assignment scope.',
        404,
        'ARTWORK_NOT_FOUND',
      );
    }
    const readiness = await this.evaluateRequestReadiness(detail.id);
    return {
      ...detail,
      readiness,
      prepressCatalog: ALL_18_PREPRESS_CHECK_CATALOG,
      approvalTerms: CUSTOMER_APPROVAL_TERMS,
    };
  }

  async listEligibleDesigners() {
    return artworkRepository.listEligibleDesigners();
  }

  async assignDesigner(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    designerUserId: number;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    dueAt?: string | null;
    notes?: string | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);
    const designers = await artworkRepository.listEligibleDesigners();
    const targetDesigner = designers.find((d) => d.id === params.designerUserId);
    if (!targetDesigner) {
      throw new AppError(
        'Target user is not an active staff account with designer or admin role.',
        422,
        'INVALID_DESIGNER_ACCOUNT',
      );
    }

    await withTransaction(async (conn) => {
      const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
      if (!locked) {
        throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
      }

      const isReassign = Boolean(locked.assigned_designer_id);
      await conn.execute(
        `UPDATE design_requests
         SET assigned_designer_id = ?, assigned_by = ?, assigned_at = NOW(),
             priority = ?, due_at = ?
         WHERE id = ?`,
        [
          params.designerUserId,
          params.auth.user.id,
          params.priority,
          params.dueAt ? new Date(params.dueAt) : locked.due_at ?? null,
          existing.id,
        ],
      );

      await conn.execute(
        `INSERT INTO artwork_designer_assignments (
          design_request_id, designer_user_id, assigned_by_user_id,
          action_type, priority, due_at, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          existing.id,
          params.designerUserId,
          params.auth.user.id,
          isReassign ? 'reassigned' : 'assigned',
          params.priority,
          params.dueAt ? new Date(params.dueAt) : locked.due_at ?? null,
          sanitizePlainText(params.notes, 500),
        ],
      );

      if (locked.current_stage_key === 'customer_upload' && locked.workflow_type === 'design_service') {
        await conn.execute(
          `UPDATE design_requests SET current_stage_key = 'designer_review' WHERE id = ?`,
          [existing.id],
        );
        await conn.execute(
          `INSERT INTO artwork_status_history (
            design_request_id, order_item_id, from_stage_key, to_stage_key,
            changed_by, notes, is_customer_visible
          ) VALUES (?, ?, 'customer_upload', 'designer_review', ?, ?, 1)`,
          [
            existing.id,
            existing.orderItemId,
            params.auth.user.id,
            `Assigned to designer ${targetDesigner.fullName}.`,
          ],
        );
      }

      await recordArtworkNotificationTx(conn, {
        recipientUserId: targetDesigner.id,
        recipientEmail: targetDesigner.email,
        eventKey: 'designer_assigned',
        titleEn: `Artwork Assigned: ${existing.requestNumber}`,
        titleBn: `নতুন আর্টওয়ার্ক কাজ বরাদ্দ হয়েছে: ${existing.requestNumber}`,
        bodyEn: `You have been assigned ${existing.productNameEn} (${existing.orderNumber}) — priority ${params.priority}.`,
        bodyBn: `${existing.productNameBn} (${existing.orderNumber}) আপনার নামে বরাদ্দ করা হয়েছে।`,
        referenceId: existing.id,
      });

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
          ) VALUES (?, 'artwork_management', ?, 'design_requests', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            isReassign ? 'DESIGNER_REASSIGNED' : 'DESIGNER_ASSIGNED',
            String(existing.id),
            `${isReassign ? 'Reassigned' : 'Assigned'} ${existing.requestNumber} to ${targetDesigner.fullName}`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);
    });

    return this.getAdminArtwork(params.auth, existing.id);
  }

  async acceptDesignerAssignment(auth: AuthContextData, idOrNumber: string | number) {
    const existing = await this.getAdminArtwork(auth, idOrNumber);
    if (existing.assignedDesignerId !== auth.user.id && !this.hasAllArtworkAccess(auth)) {
      throw new AppError('Only the assigned designer can accept this assignment.', 403, 'FORBIDDEN_ASSIGNMENT');
    }
    await withTransaction(async (conn) => {
      await conn.execute(`UPDATE design_requests SET designer_accepted_at = NOW() WHERE id = ?`, [existing.id]);
      await conn.execute(
        `INSERT INTO artwork_designer_assignments (
          design_request_id, designer_user_id, assigned_by_user_id, action_type, priority, notes
        ) VALUES (?, ?, ?, 'accepted', ?, 'Designer accepted assignment and started preparation.')`,
        [existing.id, auth.user.id, auth.user.id, existing.priority],
      );
    });
    return this.getAdminArtwork(auth, existing.id);
  }

  async updateScheduleAndHold(
    auth: AuthContextData,
    idOrNumber: string | number,
    input: {
      priority?: 'low' | 'normal' | 'high' | 'urgent';
      dueAt?: string | null;
      revisionDueAt?: string | null;
      includedRevisionLimit?: number;
      isOnHold?: boolean;
      holdReason?: string | null;
      internalNotes?: string | null;
    },
  ) {
    const existing = await this.getAdminArtwork(auth, idOrNumber);
    await withTransaction(async (conn) => {
      const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
      if (!locked) throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');

      await conn.execute(
        `UPDATE design_requests
         SET priority = ?, due_at = ?, revision_due_at = ?,
             included_revision_limit = ?, is_on_hold = ?, hold_reason = ?, internal_notes = ?
         WHERE id = ?`,
        [
          input.priority ?? locked.priority,
          input.dueAt !== undefined ? (input.dueAt ? new Date(input.dueAt) : null) : locked.due_at,
          input.revisionDueAt !== undefined
            ? input.revisionDueAt
              ? new Date(input.revisionDueAt)
              : null
            : locked.revision_due_at,
          input.includedRevisionLimit ?? locked.included_revision_limit,
          input.isOnHold !== undefined ? (input.isOnHold ? 1 : 0) : locked.is_on_hold,
          input.holdReason !== undefined
            ? sanitizePlainText(input.holdReason, 500)
            : locked.hold_reason,
          input.internalNotes !== undefined
            ? sanitizePlainText(input.internalNotes, 3000)
            : locked.internal_notes,
          existing.id,
        ],
      );
    });
    return this.getAdminArtwork(auth, existing.id);
  }

  async recordPrepressReview(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    input: {
      artworkVersionId: number;
      reviewDecision: PrepressDecision;
      measuredWidth?: string | null;
      measuredHeight?: string | null;
      verifiedResolutionDpi?: number | null;
      verifiedColorMode?: string | null;
      verifiedPageCount?: number | null;
      bleedVerified: 'passed' | 'failed' | 'warning' | 'not_applicable' | 'unverified';
      safeAreaVerified: 'passed' | 'failed' | 'warning' | 'not_applicable' | 'unverified';
      fontsVerified: 'passed' | 'failed' | 'warning' | 'not_applicable' | 'unverified';
      checklistItems: {
        checkKey: string;
        outcome: 'passed' | 'failed' | 'warning' | 'not_applicable' | 'unverified';
        measuredValue?: string | null;
        notes?: string | null;
      }[];
      rejectionReasons?: string | null;
      warningsSummary?: string | null;
      notes?: string | null;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);
    const targetVer = existing.versions.find((v) => v.id === params.input.artworkVersionId);
    if (!targetVer) {
      throw new AppError('Selected artwork version not found.', 404, 'ARTWORK_VERSION_NOT_FOUND');
    }

    // Prevent silently passing prepress when mandatory checks remain unverified or failed
    const catalogMap = new Map(ALL_18_PREPRESS_CHECK_CATALOG.map((c) => [c.key, c]));
    const submittedMap = new Map(params.input.checklistItems.map((i) => [i.checkKey, i]));

    if (
      params.input.reviewDecision === 'passed' ||
      params.input.reviewDecision === 'passed_with_warnings'
    ) {
      for (const reqItem of ALL_18_PREPRESS_CHECK_CATALOG.filter((c) => c.mandatory)) {
        const sub = submittedMap.get(reqItem.key);
        if (!sub || sub.outcome === 'unverified' || sub.outcome === 'failed') {
          throw new AppError(
            `Mandatory prepress item "${reqItem.labelEn}" cannot remain unverified or failed when passing prepress review.`,
            422,
            'MANDATORY_PREPRESS_CHECK_INCOMPLETE',
          );
        }
      }
      if (
        params.input.bleedVerified === 'unverified' ||
        params.input.bleedVerified === 'failed' ||
        params.input.safeAreaVerified === 'unverified' ||
        params.input.safeAreaVerified === 'failed' ||
        params.input.fontsVerified === 'unverified' ||
        params.input.fontsVerified === 'failed'
      ) {
        throw new AppError(
          'Bleed, safe area, and fonts checks must be verified or explicitly marked Not Applicable before passing prepress.',
          422,
          'MANDATORY_PREPRESS_FIELD_UNVERIFIED',
        );
      }
    }

    if (
      (params.input.reviewDecision === 'correction_required' ||
        params.input.reviewDecision === 'failed') &&
      (!params.input.rejectionReasons || params.input.rejectionReasons.trim().length < 5)
    ) {
      throw new AppError(
        'Rejection or correction reasons (min 5 characters) must be recorded when prepress fails.',
        422,
        'PREPRESS_REJECTION_REASON_REQUIRED',
      );
    }

    const hydratedChecklist = ALL_18_PREPRESS_CHECK_CATALOG.map((cat) => {
      const sub = submittedMap.get(cat.key);
      return {
        checkKey: cat.key,
        labelEn: cat.labelEn,
        labelBn: cat.labelBn,
        verificationMode: 'manual' as const,
        mandatory: cat.mandatory,
        outcome: sub?.outcome ?? 'unverified',
        measuredValue: sanitizePlainText(sub?.measuredValue, 120),
        notes: sanitizePlainText(sub?.notes, 500),
      };
    });

    for (const [key, item] of submittedMap.entries()) {
      if (!catalogMap.has(key)) {
        hydratedChecklist.push({
          checkKey: key,
          labelEn: key,
          labelBn: key,
          verificationMode: 'manual' as const,
          mandatory: false,
          outcome: item.outcome,
          measuredValue: sanitizePlainText(item.measuredValue, 120),
          notes: sanitizePlainText(item.notes, 500),
        });
      }
    }

    await withTransaction(async (conn) => {
      const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
      if (!locked) throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');

      const [ins] = await conn.execute<ResultSetHeader>(
        `INSERT INTO artwork_prepress_reviews (
          design_request_id, artwork_version_id, reviewer_user_id, review_decision,
          measured_width, measured_height, verified_resolution_dpi, verified_color_mode, verified_page_count,
          bleed_verified, safe_area_verified, fonts_verified, checklist_items_json,
          rejection_reasons, warnings_summary, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          existing.id,
          params.input.artworkVersionId,
          params.auth.user.id,
          params.input.reviewDecision,
          sanitizePlainText(params.input.measuredWidth, 64),
          sanitizePlainText(params.input.measuredHeight, 64),
          params.input.verifiedResolutionDpi ?? null,
          sanitizePlainText(params.input.verifiedColorMode, 64),
          params.input.verifiedPageCount ?? null,
          params.input.bleedVerified,
          params.input.safeAreaVerified,
          params.input.fontsVerified,
          JSON.stringify(hydratedChecklist),
          sanitizePlainText(params.input.rejectionReasons, 2000),
          sanitizePlainText(params.input.warningsSummary, 2000),
          sanitizePlainText(params.input.notes, 2000),
        ],
      );

      await conn.execute(
        `UPDATE artwork_versions SET prepress_review_id = ?, status = ? WHERE id = ? AND status IN ('submitted', 'under_review')`,
        [
          Number(ins.insertId),
          params.input.reviewDecision === 'passed' || params.input.reviewDecision === 'passed_with_warnings'
            ? 'under_review'
            : 'revision_requested',
          params.input.artworkVersionId,
        ],
      );

      await conn.execute(`UPDATE design_requests SET prepress_status = ? WHERE id = ?`, [
        params.input.reviewDecision,
        existing.id,
      ]);

      if (
        (params.input.reviewDecision === 'correction_required' ||
          params.input.reviewDecision === 'failed') &&
        locked.current_stage_key !== 'design_revision'
      ) {
        await conn.execute(
          `UPDATE design_requests SET current_stage_key = 'design_revision', is_production_ready = 0 WHERE id = ?`,
          [existing.id],
        );
        await conn.execute(
          `INSERT INTO artwork_status_history (
            design_request_id, order_item_id, from_stage_key, to_stage_key,
            artwork_version_id, changed_by, notes, is_customer_visible
          ) VALUES (?, ?, ?, 'design_revision', ?, ?, ?, 1)`,
          [
            existing.id,
            existing.orderItemId,
            String(locked.current_stage_key),
            params.input.artworkVersionId,
            params.auth.user.id,
            `Prepress correction required: ${sanitizePlainText(params.input.rejectionReasons, 300)}`,
          ],
        );

        await recordArtworkNotificationTx(conn, {
          recipientUserId: locked.customer_user_id ? Number(locked.customer_user_id) : null,
          recipientEmail: locked.customer_email_snapshot ? String(locked.customer_email_snapshot) : null,
          eventKey: 'artwork_correction_required',
          titleEn: `Artwork Correction Needed (${existing.orderNumber})`,
          titleBn: `আর্টওয়ার্ক সংশোধন প্রয়োজন (${existing.orderNumber})`,
          bodyEn: `Prepress review found issues on Version ${targetVer.versionNumber}: ${params.input.rejectionReasons}`,
          bodyBn: `প্রি-প্রেস পরীক্ষায় সংস্করণ ${targetVer.versionNumber}-এ সংশোধন প্রয়োজন পাওয়া গেছে।`,
          referenceId: existing.id,
        });
      }

      await this.syncOrderArtworkContractTx(conn, existing.orderId);

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
          ) VALUES (?, 'artwork_management', 'PREPRESS_REVIEW_RECORDED', 'design_requests', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            String(existing.id),
            `Prepress ${params.input.reviewDecision} for ${existing.requestNumber} v${targetVer.versionNumber}`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);
    });

    return this.getAdminArtwork(params.auth, existing.id);
  }

  async submitProof(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    files: StagedMulterFile[];
    comments?: string | null;
    approvalInstructions?: string | null;
    artworkComponent: ArtworkComponent;
    isCustomerVisible: boolean;
    resolvesRevisionId?: number | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    if (!params.files || params.files.length === 0) {
      throw new AppError('At least one proof file is required.', 422, 'PROOF_FILE_REQUIRED');
    }

    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);
    const promotedFiles: Awaited<ReturnType<typeof validateAndPromoteStagedArtworkFile>>[] = [];

    try {
      for (const f of params.files) {
        const promoted = await validateAndPromoteStagedArtworkFile({
          stagedFilePath: f.path,
          originalName: f.originalname,
          fileSizeBytes: f.size,
          targetBucket: 'orders',
          scopeFolder: String(existing.orderId),
          requirements: existing.artworkRequirements as ArtworkRequirementsSnapshot,
        });
        promotedFiles.push(promoted);
      }
    } catch (err) {
      await cleanupStagedFiles(params.files);
      await Promise.all(promotedFiles.map((p) => safeDeleteUnlinkedFile(p.absolutePath)));
      throw err;
    }

    let queuedNotification: { queueId: number | null; subject: string; bodyText: string; to: string | null } = {
      queueId: null,
      subject: '',
      bodyText: '',
      to: null,
    };

    try {
      await withTransaction(async (conn) => {
        const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
        if (!locked) throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');

        // Any previously approved version is invalidated when a new proof is submitted
        if (locked.approved_version_id) {
          await conn.execute(
            `UPDATE artwork_approvals
             SET is_valid = 0, invalidated_at = NOW(), invalidated_by = ?,
                 invalidated_reason = 'New proof version submitted'
             WHERE design_request_id = ? AND is_valid = 1`,
            [params.auth.user.id, existing.id],
          );
          await conn.execute(
            `UPDATE design_requests SET approved_version_id = NULL, is_production_ready = 0 WHERE id = ?`,
            [existing.id],
          );
          const { productionService } = await import('../production/production.service.js');
          await productionService.handleArtworkInvalidatedForOrderTx(
            conn,
            existing.orderId,
            params.auth.user.id,
            'New artwork proof version submitted; previous approval invalidated.',
          );
        }

        const isRevised = Number(locked.revision_count ?? 0) > 0 || Number(locked.current_version_number ?? 0) > 0;
        const { versionId, versionNumber } = await artworkRepository.createArtworkVersionTx(conn, {
          designRequestId: existing.id,
          orderId: existing.orderId,
          orderItemId: existing.orderItemId,
          versionType: isRevised ? 'revised_proof' : 'proof_submission',
          status: params.isCustomerVisible ? 'awaiting_customer_approval' : 'submitted',
          authorUserId: params.auth.user.id,
          comments: sanitizePlainText(params.comments, 2000),
          approvalInstructions: sanitizePlainText(params.approvalInstructions, 1000),
          isCustomerVisible: params.isCustomerVisible,
          supersedePreviousOpenVersions: true,
        });

        let firstFileId: number | null = null;
        let firstChecksum: string | null = null;

        for (const pf of promotedFiles) {
          const [ins] = await conn.execute<ResultSetHeader>(
            `INSERT INTO order_files (
              file_uuid, order_id, order_item_id, design_request_id, artwork_version_id,
              uploaded_by, file_role, file_category, artwork_component,
              original_filename, stored_filename, file_extension,
              storage_disk, storage_relative_path, mime_type, file_size_bytes, sha256_hash,
              description, validation_status, security_status, malware_scan_status, metadata_json,
              version_number, is_customer_visible, is_active, lifecycle_status
            ) VALUES (?, ?, ?, ?, ?, ?, 'proof_preview', 'proof_file', ?, ?, ?, ?, 'private_artwork', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active')`,
            [
              pf.fileUuid,
              existing.orderId,
              existing.orderItemId,
              existing.id,
              versionId,
              params.auth.user.id,
              params.artworkComponent,
              pf.safeOriginalName,
              pf.storedFilename,
              pf.inspection.extension,
              pf.relativePath,
              pf.inspection.detectedMimeType,
              params.files[promotedFiles.indexOf(pf)]?.size ?? 0,
              pf.sha256Hash,
              sanitizePlainText(params.comments, 500),
              pf.inspection.validationStatus,
              pf.inspection.securityStatus,
              pf.inspection.malwareScanStatus,
              JSON.stringify({
                canPreviewInBrowser: pf.inspection.canPreviewInBrowser,
                previewMode: pf.inspection.previewMode,
                widthPx: pf.inspection.widthPx,
                heightPx: pf.inspection.heightPx,
                dpiX: pf.inspection.dpiX,
                warnings: pf.inspection.warnings,
              }),
              versionNumber,
              params.isCustomerVisible ? 1 : 0,
            ],
          );
          if (!firstFileId) {
            firstFileId = Number(ins.insertId);
            firstChecksum = pf.sha256Hash;
          }
        }

        if (firstFileId) {
          await conn.execute(
            `UPDATE artwork_versions SET primary_file_id = ?, primary_file_checksum = ? WHERE id = ?`,
            [firstFileId, firstChecksum, versionId],
          );
        }

        if (params.resolvesRevisionId) {
          await conn.execute(
            `UPDATE artwork_revision_requests
             SET status = 'proof_submitted', resolved_version_id = ?
             WHERE id = ? AND design_request_id = ?`,
            [versionId, params.resolvesRevisionId, existing.id],
          );
        }

        const fromStage = String(locked.current_stage_key) as ArtworkStageKey;
        const nextStage: ArtworkStageKey = params.isCustomerVisible
          ? 'customer_preview'
          : 'designer_review';

        await conn.execute(
          `UPDATE design_requests
           SET active_proof_version_id = ?,
               current_stage_key = ?
           WHERE id = ?`,
          [versionId, nextStage, existing.id],
        );

        await conn.execute(
          `INSERT INTO artwork_status_history (
            design_request_id, order_item_id, from_stage_key, to_stage_key,
            artwork_version_id, changed_by, notes, is_customer_visible
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            existing.id,
            existing.orderItemId,
            fromStage,
            nextStage,
            versionId,
            params.auth.user.id,
            `Submitted ${isRevised ? 'revised ' : ''}proof Version ${versionNumber} for ${params.isCustomerVisible ? 'customer approval' : 'internal review'}.`,
            params.isCustomerVisible ? 1 : 0,
          ],
        );

        await this.syncOrderArtworkContractTx(conn, existing.orderId);

        if (params.isCustomerVisible) {
          const customerEmail = locked.customer_email_snapshot
            ? String(locked.customer_email_snapshot)
            : null;
          const notif = await recordArtworkNotificationTx(conn, {
            recipientUserId: locked.customer_user_id ? Number(locked.customer_user_id) : null,
            recipientEmail: customerEmail,
            eventKey: isRevised ? 'artwork_revised_proof_submitted' : 'artwork_proof_submitted',
            titleEn: `Proof Ready for Review (${existing.orderNumber})`,
            titleBn: `আর্টওয়ার্ক প্রুফ অনুমোদনের জন্য প্রস্তুত (${existing.orderNumber})`,
            bodyEn: `Proof Version ${versionNumber} for ${existing.productNameEn} (${existing.requestNumber}) is ready in your Customer Portal.`,
            bodyBn: `${existing.productNameBn}-এর প্রুফ সংস্করণ ${versionNumber} আপনার কাস্টমার পোর্টালে পর্যালোচনার জন্য প্রস্তুত।`,
            referenceId: existing.id,
            sendEmailWhenConfigured: true,
          });
          queuedNotification = {
            queueId: notif.queuedEmailId,
            subject: `ColorLab Printers — Artwork Proof Ready (${existing.orderNumber})`,
            bodyText: `Your artwork proof (Version ${versionNumber}) for order ${existing.orderNumber} is ready for review and approval in your ColorLab Printers customer portal.`,
            to: customerEmail,
          };
        }

        await conn
          .execute(
            `INSERT INTO system_audit_logs (
              actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
            ) VALUES (?, 'artwork_management', 'ARTWORK_PROOF_SUBMITTED', 'design_requests', ?, ?, ?, ?)`,
            [
              params.auth.user.id,
              String(existing.id),
              `Submitted proof v${versionNumber} for ${existing.requestNumber}`,
              params.meta.ipAddress,
              params.meta.userAgent.slice(0, 500),
            ],
          )
          .catch(() => undefined);
      });
    } catch (err) {
      await Promise.all(promotedFiles.map((p) => safeDeleteUnlinkedFile(p.absolutePath)));
      throw err;
    }

    await dispatchQueuedArtworkEmailBestEffort(queuedNotification);
    return this.getAdminArtwork(params.auth, existing.id);
  }

  async withdrawProof(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    versionId: number;
    reason: string;
    meta: { ipAddress: string; userAgent: string };
  }) {
    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);
    await withTransaction(async (conn) => {
      const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
      if (!locked) throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');

      const [vRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM artwork_versions WHERE id = ? AND design_request_id = ? FOR UPDATE`,
        [params.versionId, existing.id],
      );
      const ver = vRows[0];
      if (!ver) throw new AppError('Proof version not found.', 404, 'ARTWORK_VERSION_NOT_FOUND');
      if (ver.status === 'approved' || Number(locked.approved_version_id) === params.versionId) {
        throw new AppError(
          'Already approved proofs cannot be silently withdrawn; issue a new revision version instead.',
          422,
          'APPROVED_PROOF_CANNOT_WITHDRAW',
        );
      }

      await conn.execute(
        `UPDATE artwork_versions
         SET is_withdrawn = 1, status = 'withdrawn', withdrawn_reason = ?, withdrawn_by = ?, withdrawn_at = NOW()
         WHERE id = ?`,
        [sanitizePlainText(params.reason, 500), params.auth.user.id, params.versionId],
      );

      if (Number(locked.active_proof_version_id) === params.versionId) {
        await conn.execute(
          `UPDATE design_requests SET active_proof_version_id = NULL, current_stage_key = 'designer_review' WHERE id = ?`,
          [existing.id],
        );
        await conn.execute(
          `INSERT INTO artwork_status_history (
            design_request_id, order_item_id, from_stage_key, to_stage_key,
            artwork_version_id, changed_by, notes, is_customer_visible
          ) VALUES (?, ?, ?, 'designer_review', ?, ?, ?, 1)`,
          [
            existing.id,
            existing.orderItemId,
            String(locked.current_stage_key),
            params.versionId,
            params.auth.user.id,
            `Proof Version ${ver.version_number} withdrawn: ${sanitizePlainText(params.reason, 300)}`,
          ],
        );
      }
      await this.syncOrderArtworkContractTx(conn, existing.orderId);
    });

    return this.getAdminArtwork(params.auth, existing.id);
  }

  async uploadDesignerSourceOrProductionFiles(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    files: StagedMulterFile[];
    mode: 'editable_source' | 'production_master';
    artworkComponent: ArtworkComponent;
    comments?: string | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    if (!params.files || params.files.length === 0) {
      throw new AppError('At least one file is required.', 422, 'FILES_REQUIRED');
    }

    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);

    if (params.mode === 'production_master') {
      // Production masters MUST link to an active approved artwork version and passed prepress review
      const validApproval = existing.approvals.find(
        (a) => a.isValid && a.decision === 'approved' && a.artworkVersionId === existing.approvedVersionId,
      );
      const passedPrepress = existing.prepressReviews.find(
        (p) => p.reviewDecision === 'passed' || p.reviewDecision === 'passed_with_warnings',
      );
      if (!existing.approvedVersionId || !validApproval) {
        await cleanupStagedFiles(params.files);
        throw new AppError(
          'Final production files require a valid customer-approved artwork version first.',
          422,
          'APPROVED_VERSION_REQUIRED_FOR_PRODUCTION_FILES',
        );
      }
      if (!passedPrepress) {
        await cleanupStagedFiles(params.files);
        throw new AppError(
          'Prepress verification checklist must pass before preparing final production files.',
          422,
          'PREPRESS_PASS_REQUIRED_FOR_PRODUCTION_FILES',
        );
      }
    }

    const promotedFiles: Awaited<ReturnType<typeof validateAndPromoteStagedArtworkFile>>[] = [];
    try {
      for (const f of params.files) {
        const promoted = await validateAndPromoteStagedArtworkFile({
          stagedFilePath: f.path,
          originalName: f.originalname,
          fileSizeBytes: f.size,
          targetBucket: 'orders',
          scopeFolder: String(existing.orderId),
          requirements: existing.artworkRequirements as ArtworkRequirementsSnapshot,
        });
        promotedFiles.push(promoted);
      }
    } catch (err) {
      await cleanupStagedFiles(params.files);
      await Promise.all(promotedFiles.map((p) => safeDeleteUnlinkedFile(p.absolutePath)));
      throw err;
    }

    try {
      await withTransaction(async (conn) => {
        const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
        if (!locked) throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');

        const { versionId, versionNumber } = await artworkRepository.createArtworkVersionTx(conn, {
          designRequestId: existing.id,
          orderId: existing.orderId,
          orderItemId: existing.orderItemId,
          versionType: params.mode === 'production_master' ? 'production_master' : 'designer_source',
          status: params.mode === 'production_master' ? 'production_ready' : 'under_review',
          authorUserId: params.auth.user.id,
          comments: sanitizePlainText(params.comments, 2000),
          isCustomerVisible: false, // Production masters & editable designer sources are internal by default
        });

        const fileIds: number[] = [];
        let firstChecksum = '';

        for (const pf of promotedFiles) {
          const [ins] = await conn.execute<ResultSetHeader>(
            `INSERT INTO order_files (
              file_uuid, order_id, order_item_id, design_request_id, artwork_version_id,
              uploaded_by, file_role, file_category, artwork_component,
              original_filename, stored_filename, file_extension,
              storage_disk, storage_relative_path, mime_type, file_size_bytes, sha256_hash,
              description, validation_status, security_status, malware_scan_status, metadata_json,
              version_number, is_customer_visible, is_active, lifecycle_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'private_artwork', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 'active')`,
            [
              pf.fileUuid,
              existing.orderId,
              existing.orderItemId,
              existing.id,
              versionId,
              params.auth.user.id,
              params.mode === 'production_master' ? 'print_ready_master' : 'designer_revision',
              params.mode === 'production_master' ? 'production_file' : 'editable_source',
              params.artworkComponent,
              pf.safeOriginalName,
              pf.storedFilename,
              pf.inspection.extension,
              pf.relativePath,
              pf.inspection.detectedMimeType,
              params.files[promotedFiles.indexOf(pf)]?.size ?? 0,
              pf.sha256Hash,
              sanitizePlainText(params.comments, 500),
              pf.inspection.validationStatus,
              pf.inspection.securityStatus,
              pf.inspection.malwareScanStatus,
              JSON.stringify({
                canPreviewInBrowser: pf.inspection.canPreviewInBrowser,
                previewMode: pf.inspection.previewMode,
                widthPx: pf.inspection.widthPx,
                heightPx: pf.inspection.heightPx,
              }),
              versionNumber,
            ],
          );
          fileIds.push(Number(ins.insertId));
          if (!firstChecksum) firstChecksum = pf.sha256Hash;
        }

        if (fileIds[0]) {
          await conn.execute(
            `UPDATE artwork_versions SET primary_file_id = ?, primary_file_checksum = ? WHERE id = ?`,
            [fileIds[0], firstChecksum, versionId],
          );
        }

        if (params.mode === 'production_master') {
          const validApproval = existing.approvals.find(
            (a) =>
              a.isValid && a.decision === 'approved' && a.artworkVersionId === existing.approvedVersionId,
          )!;
          const passedPrepress = existing.prepressReviews.find(
            (p) => p.reviewDecision === 'passed' || p.reviewDecision === 'passed_with_warnings',
          )!;

          await conn.execute(
            `UPDATE artwork_production_packages SET package_status = 'superseded' WHERE design_request_id = ? AND package_status = 'ready'`,
            [existing.id],
          );

          await conn.execute(
            `INSERT INTO artwork_production_packages (
              design_request_id, order_id, order_item_id,
              approved_artwork_version_id, approval_id, prepress_review_id, production_version_id,
              package_status, primary_production_file_id, production_file_checksum,
              file_ids_json, prepress_notes, material_spec_summary, finishing_summary, prepared_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, ?, ?, ?, ?)`,
            [
              existing.id,
              existing.orderId,
              existing.orderItemId,
              existing.approvedVersionId,
              validApproval.id,
              passedPrepress.id,
              versionId,
              fileIds[0],
              firstChecksum,
              JSON.stringify(fileIds),
              sanitizePlainText(params.comments, 1500),
              JSON.stringify(existing.itemSpecSnapshot),
              JSON.stringify((existing.artworkRequirements as ArtworkRequirementsSnapshot)?.finishingRequirements ?? []),
              params.auth.user.id,
            ],
          );

          await conn.execute(
            `UPDATE design_requests SET production_file_version_id = ? WHERE id = ?`,
            [versionId, existing.id],
          );
        }

        await conn
          .execute(
            `INSERT INTO system_audit_logs (
              actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
            ) VALUES (?, 'artwork_management', ?, 'design_requests', ?, ?, ?, ?)`,
            [
              params.auth.user.id,
              params.mode === 'production_master' ? 'PRODUCTION_FILES_PREPARED' : 'DESIGNER_SOURCE_UPLOADED',
              String(existing.id),
              `Uploaded ${fileIds.length} ${params.mode} file(s) v${versionNumber} for ${existing.requestNumber}`,
              params.meta.ipAddress,
              params.meta.userAgent.slice(0, 500),
            ],
          )
          .catch(() => undefined);
      });
    } catch (err) {
      await Promise.all(promotedFiles.map((p) => safeDeleteUnlinkedFile(p.absolutePath)));
      throw err;
    }

    return this.getAdminArtwork(params.auth, existing.id);
  }

  async updateRevisionStatus(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    revisionId: number;
    input: {
      status: 'in_review' | 'accepted' | 'in_progress' | 'addressed' | 'closed';
      resolutionNotes?: string | null;
      resolvedVersionId?: number | null;
      applyRevisionCharge: boolean;
      additionalChargeAmount: number;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);

    await withTransaction(async (conn) => {
      const [revRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM artwork_revision_requests WHERE id = ? AND design_request_id = ? FOR UPDATE`,
        [params.revisionId, existing.id],
      );
      const rev = revRows[0];
      if (!rev) {
        throw new AppError('Revision request not found.', 404, 'REVISION_NOT_FOUND');
      }

      let orderAdjustmentId: number | null = rev.order_adjustment_id
        ? Number(rev.order_adjustment_id)
        : null;

      if (params.input.applyRevisionCharge && params.input.additionalChargeAmount > 0) {
        const canAdjust =
          params.auth.roles.includes('super_admin') ||
          params.auth.roles.includes('admin') ||
          params.auth.permissions.includes('orders.adjust');
        if (!canAdjust) {
          throw new AppError(
            'Permission orders.adjust is required to apply a chargeable revision adjustment.',
            403,
            'FORBIDDEN_REVISION_CHARGE',
          );
        }
        const [adjIns] = await conn.execute<ResultSetHeader>(
          `INSERT INTO order_adjustments (
            order_id, adjustment_type, amount, reason, created_by
          ) VALUES (?, 'surcharge', ?, ?, ?)`,
          [
            existing.orderId,
            params.input.additionalChargeAmount,
            `Additional artwork revision fee (Request ${existing.requestNumber})`,
            params.auth.user.id,
          ],
        );
        orderAdjustmentId = Number(adjIns.insertId);
        await conn.execute(
          `UPDATE orders
           SET adjustment_amount = adjustment_amount + ?,
               total_amount = total_amount + ?,
               due_amount = GREATEST(0, due_amount + ?)
           WHERE id = ?`,
          [
            params.input.additionalChargeAmount,
            params.input.additionalChargeAmount,
            params.input.additionalChargeAmount,
            existing.orderId,
          ],
        );
      }

      const isResolved = params.input.status === 'addressed' || params.input.status === 'closed';
      await conn.execute(
        `UPDATE artwork_revision_requests
         SET status = ?,
             accepted_at = CASE WHEN ? = 'accepted' AND accepted_at IS NULL THEN NOW() ELSE accepted_at END,
             resolved_at = CASE WHEN ? = 1 AND resolved_at IS NULL THEN NOW() ELSE resolved_at END,
             resolution_notes = ?,
             resolved_version_id = COALESCE(?, resolved_version_id),
             is_chargeable = CASE WHEN ? > 0 THEN 1 ELSE is_chargeable END,
             additional_charge_amount = CASE WHEN ? > 0 THEN ? ELSE additional_charge_amount END,
             order_adjustment_id = COALESCE(?, order_adjustment_id)
         WHERE id = ?`,
        [
          params.input.status,
          params.input.status,
          isResolved ? 1 : 0,
          sanitizePlainText(params.input.resolutionNotes, 2000),
          params.input.resolvedVersionId ?? null,
          params.input.additionalChargeAmount,
          params.input.additionalChargeAmount,
          params.input.additionalChargeAmount,
          orderAdjustmentId,
          params.revisionId,
        ],
      );
    });

    return this.getAdminArtwork(params.auth, existing.id);
  }

  async evaluateRequestReadiness(designRequestId: number): Promise<ArtworkReadinessResult> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT dr.*,
              (SELECT COUNT(*) FROM order_files ofi WHERE ofi.design_request_id = dr.id AND ofi.lifecycle_status = 'active') AS active_files_count,
              (SELECT COUNT(*) FROM order_files ofi WHERE ofi.design_request_id = dr.id AND ofi.lifecycle_status IN ('active', 'quarantined') AND ofi.security_status IN ('quarantined', 'rejected', 'pending_review')) AS unsafe_files_count,
              (SELECT COUNT(*) FROM artwork_revision_requests arr WHERE arr.design_request_id = dr.id AND arr.status IN ('open', 'in_review', 'accepted', 'in_progress')) AS open_rev_count,
              (SELECT COUNT(*) FROM artwork_approvals aa WHERE aa.design_request_id = dr.id AND aa.artwork_version_id = dr.approved_version_id AND aa.is_valid = 1 AND aa.decision = 'approved') AS valid_approval_count,
              (SELECT id FROM artwork_versions av WHERE av.design_request_id = dr.id AND av.is_withdrawn = 0 AND av.is_superseded = 0 AND av.version_type IN ('customer_upload', 'proof_submission', 'revised_proof') ORDER BY av.version_number DESC LIMIT 1) AS latest_customer_ver_id,
              (SELECT apr.review_decision FROM artwork_prepress_reviews apr WHERE apr.design_request_id = dr.id ORDER BY apr.reviewed_at DESC, apr.id DESC LIMIT 1) AS latest_prepress_decision,
              (SELECT apr.artwork_version_id FROM artwork_prepress_reviews apr WHERE apr.design_request_id = dr.id ORDER BY apr.reviewed_at DESC, apr.id DESC LIMIT 1) AS latest_prepress_ver_id,
              (SELECT COUNT(*) FROM artwork_production_packages app WHERE app.design_request_id = dr.id AND app.package_status = 'ready' AND app.approved_artwork_version_id = dr.approved_version_id) AS matching_prod_pkg_count
       FROM design_requests dr
       WHERE dr.id = ?
       LIMIT 1`,
      [designRequestId],
    );
    const r = rows[0];
    if (!r) {
      throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');
    }

    return evaluateArtworkReadiness({
      designRequestId: Number(r.id),
      orderItemId: Number(r.order_item_id),
      requiresArtwork: true,
      currentStageKey: String(r.current_stage_key) as ArtworkStageKey,
      isOnHold: Boolean(r.is_on_hold),
      holdReason: r.hold_reason ? String(r.hold_reason) : null,
      activeFilesCount: Number(r.active_files_count ?? 0),
      quarantinedOrRejectedFilesCount: Number(r.unsafe_files_count ?? 0),
      prepressDecision: r.latest_prepress_decision
        ? (String(r.latest_prepress_decision) as PrepressDecision)
        : null,
      prepressVersionId: r.latest_prepress_ver_id ? Number(r.latest_prepress_ver_id) : null,
      currentVersionId: r.latest_customer_ver_id ? Number(r.latest_customer_ver_id) : null,
      approvedVersionId: r.approved_version_id ? Number(r.approved_version_id) : null,
      hasValidCustomerApproval: Number(r.valid_approval_count ?? 0) > 0,
      openBlockingRevisionCount: Number(r.open_rev_count ?? 0),
      hasProductionPackage: Number(r.matching_prod_pkg_count ?? 0) > 0,
      productionPackageMatchesApprovedVersion: Number(r.matching_prod_pkg_count ?? 0) > 0,
    });
  }

  async evaluateOrderReadinessGate(orderId: number) {
    const reqRows = await queryRows<RowDataPacket[]>(
      `SELECT id FROM design_requests WHERE order_id = ?`,
      [orderId],
    );
    const results: ArtworkReadinessResult[] = [];
    for (const r of reqRows) {
      results.push(await this.evaluateRequestReadiness(Number(r.id)));
    }
    return evaluateOrderProductionGate(results);
  }

  async releaseForProduction(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    meta: { ipAddress: string; userAgent: string };
  }) {
    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);
    const readiness = await this.evaluateRequestReadiness(existing.id);

    if (!readiness.ready) {
      throw new AppError(
        `Artwork is not ready for production release: ${readiness.blockers.map((b) => b.messageEn).join(' ')}`,
        422,
        'ARTWORK_PRODUCTION_GATE_BLOCKED',
      );
    }

    await withTransaction(async (conn) => {
      const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
      if (!locked) throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');

      const fromStage = String(locked.current_stage_key) as ArtworkStageKey;
      const verdict = validateArtworkStageTransition({
        fromStage,
        toStage: 'production_approval',
        hasActiveFiles: readiness.summary.hasFiles,
        hasPrepressPass: readiness.summary.prepressPassed,
        hasActiveProof: Boolean(locked.active_proof_version_id),
        hasValidCustomerApproval: readiness.summary.hasValidCustomerApproval,
        hasProductionPackage: readiness.summary.hasProductionPackage,
        hasOpenRevisions: !readiness.summary.noOpenBlockingRevisions,
        isOnHold: !readiness.summary.notOnHold,
      });
      if (!verdict.allowed) {
        throw new AppError(verdict.messageEn, 422, verdict.code);
      }

      await conn.execute(
        `UPDATE design_requests
         SET current_stage_key = 'production_approval',
             is_production_ready = 1,
             production_released_at = NOW(),
             production_released_by = ?,
             actual_completed_at = COALESCE(actual_completed_at, NOW())
         WHERE id = ?`,
        [params.auth.user.id, existing.id],
      );

      await conn.execute(
        `UPDATE artwork_production_packages
         SET released_by = ?, released_at = NOW()
         WHERE design_request_id = ? AND package_status = 'ready'`,
        [params.auth.user.id, existing.id],
      );

      await conn.execute(
        `INSERT INTO artwork_status_history (
          design_request_id, order_item_id, from_stage_key, to_stage_key,
          artwork_version_id, changed_by, notes, is_customer_visible
        ) VALUES (?, ?, ?, 'production_approval', ?, ?, 'Artwork cleared all prepress, approval, and production package checks for production.', 1)`,
        [existing.id, existing.orderItemId, fromStage, existing.approvedVersionId, params.auth.user.id],
      );

      await this.syncOrderArtworkContractTx(conn, existing.orderId);

      await recordArtworkNotificationTx(conn, {
        recipientUserId: locked.customer_user_id ? Number(locked.customer_user_id) : null,
        eventKey: 'artwork_production_ready',
        titleEn: `Artwork Ready for Print Production (${existing.orderNumber})`,
        titleBn: `আর্টওয়ার্ক প্রিন্ট প্রোডাকশনের জন্য প্রস্তুত (${existing.orderNumber})`,
        bodyEn: `${existing.productNameEn} (${existing.requestNumber}) passed final prepress and production file preparation.`,
        bodyBn: `${existing.productNameBn} চূড়ান্ত প্রি-প্রেস ও প্রোডাকশন প্রস্তুতি সম্পন্ন করেছে।`,
        referenceId: existing.id,
      });

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
          ) VALUES (?, 'artwork_management', 'ARTWORK_RELEASED_TO_PRODUCTION', 'design_requests', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            String(existing.id),
            `Released ${existing.requestNumber} for production`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);
    });

    return this.getAdminArtwork(params.auth, existing.id);
  }

  async transitionStage(params: {
    auth: AuthContextData;
    idOrNumber: string | number;
    toStageKey: ArtworkStageKey;
    reason?: string | null;
    isCustomerVisible: boolean;
    meta: { ipAddress: string; userAgent: string };
  }) {
    if (params.toStageKey === 'production_approval') {
      return this.releaseForProduction({
        auth: params.auth,
        idOrNumber: params.idOrNumber,
        meta: params.meta,
      });
    }

    const existing = await this.getAdminArtwork(params.auth, params.idOrNumber);
    const readiness = await this.evaluateRequestReadiness(existing.id);

    await withTransaction(async (conn) => {
      const locked = await artworkRepository.lockDesignRequestById(conn, existing.id);
      if (!locked) throw new AppError('Artwork request not found.', 404, 'ARTWORK_NOT_FOUND');

      const fromStage = String(locked.current_stage_key) as ArtworkStageKey;
      const verdict = validateArtworkStageTransition({
        fromStage,
        toStage: params.toStageKey,
        hasActiveFiles: readiness.summary.hasFiles,
        hasPrepressPass: readiness.summary.prepressPassed,
        hasActiveProof: Boolean(locked.active_proof_version_id),
        hasValidCustomerApproval: readiness.summary.hasValidCustomerApproval,
        hasProductionPackage: readiness.summary.hasProductionPackage,
        hasOpenRevisions: !readiness.summary.noOpenBlockingRevisions,
        isOnHold: Boolean(locked.is_on_hold),
        reason: params.reason,
      });

      if (!verdict.allowed) {
        throw new AppError(verdict.messageEn, 422, verdict.code);
      }

      // Moving out of production_approval or customer_approval back to revision invalidates readiness
      const invalidateProd =
        params.toStageKey === 'design_revision' || params.toStageKey === 'designer_review';
      await conn.execute(
        `UPDATE design_requests
         SET current_stage_key = ?,
             is_production_ready = CASE WHEN ? = 1 THEN 0 ELSE is_production_ready END
         WHERE id = ?`,
        [params.toStageKey, invalidateProd ? 1 : 0, existing.id],
      );

      await conn.execute(
        `INSERT INTO artwork_status_history (
          design_request_id, order_item_id, from_stage_key, to_stage_key,
          changed_by, notes, is_customer_visible
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          existing.id,
          existing.orderItemId,
          fromStage,
          params.toStageKey,
          params.auth.user.id,
          sanitizePlainText(params.reason, 500) || `Moved stage ${fromStage} -> ${params.toStageKey}`,
          params.isCustomerVisible ? 1 : 0,
        ],
      );

      await this.syncOrderArtworkContractTx(conn, existing.orderId);

      if (invalidateProd && (Boolean(locked.is_production_ready) || fromStage === 'production_approval')) {
        const { productionService } = await import('../production/production.service.js');
        await productionService.handleArtworkInvalidatedForOrderTx(
          conn,
          existing.orderId,
          params.auth.user.id,
          sanitizePlainText(params.reason, 300) || `Artwork returned from ${fromStage} to ${params.toStageKey}`,
        );
      }
    });

    return this.getAdminArtwork(params.auth, existing.id);
  }

  /**
   * Phase 10 Production Management Contract (authenticated staff/production only).
   */
  async getOrderProductionContract(orderId: number): Promise<ProductionArtworkContract> {
    const orderRows = await queryRows<RowDataPacket[]>(
      `SELECT id, order_number FROM orders WHERE id = ? LIMIT 1`,
      [orderId],
    );
    const order = orderRows[0];
    if (!order) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }

    const reqRows = await queryRows<RowDataPacket[]>(
      `SELECT dr.id, dr.request_number, dr.order_item_id, dr.approved_version_id,
              oi.product_name_en_snapshot, oi.product_name_bn_snapshot, oi.quantity,
              oi.width_inch, oi.height_inch, oi.pricing_method, oi.spec_snapshot_json, oi.artwork_requirements_json
       FROM design_requests dr
       JOIN order_items oi ON oi.id = dr.order_item_id
       WHERE dr.order_id = ?
       ORDER BY oi.id ASC`,
      [orderId],
    );

    const items: ProductionArtworkContract['items'] = [];
    for (const r of reqRows) {
      const drId = Number(r.id);
      const readiness = await this.evaluateRequestReadiness(drId);
      const pkgRows = await queryRows<RowDataPacket[]>(
        `SELECT * FROM artwork_production_packages WHERE design_request_id = ? AND package_status = 'ready' ORDER BY id DESC LIMIT 1`,
        [drId],
      );
      const pkg = pkgRows[0];
      const fileIds = pkg ? parseJsonSafe<number[]>(pkg.file_ids_json, []) : [];
      let prodFiles: ProductionArtworkContract['items'][number]['productionFiles'] = [];
      if (fileIds.length > 0) {
        const placeholders = fileIds.map(() => '?').join(',');
        const fRows = await queryRows<RowDataPacket[]>(
          `SELECT id, file_uuid, original_filename, sha256_hash, artwork_component, file_size_bytes
           FROM order_files
           WHERE id IN (${placeholders}) AND security_status = 'verified_safe'`,
          fileIds,
        );
        prodFiles = fRows.map((f) => ({
          fileId: Number(f.id),
          fileUuid: String(f.file_uuid),
          originalFilename: String(f.original_filename),
          sha256Hash: String(f.sha256_hash),
          artworkComponent: f.artwork_component,
          fileSizeBytes: Number(f.file_size_bytes),
        }));
      }

      const verNumRows = r.approved_version_id
        ? await queryRows<RowDataPacket[]>(
            `SELECT version_number FROM artwork_versions WHERE id = ? LIMIT 1`,
            [r.approved_version_id],
          )
        : [];
      const prepRows = pkg
        ? await queryRows<RowDataPacket[]>(
            `SELECT review_decision FROM artwork_prepress_reviews WHERE id = ? LIMIT 1`,
            [pkg.prepress_review_id],
          )
        : [];

      const reqSnap = parseJsonSafe<Partial<ArtworkRequirementsSnapshot>>(
        r.artwork_requirements_json,
        {},
      );
      items.push({
        orderItemId: Number(r.order_item_id),
        designRequestId: drId,
        requestNumber: r.request_number ? String(r.request_number) : null,
        productNameEn: String(r.product_name_en_snapshot),
        productNameBn: String(r.product_name_bn_snapshot),
        quantity: Number(r.quantity),
        finishedDimensions:
          r.width_inch && r.height_inch ? `${r.width_inch}x${r.height_inch} in` : null,
        printingMethod: String(r.pricing_method),
        specSummary: parseJsonSafe(r.spec_snapshot_json, {}),
        finishingRequirements: reqSnap.finishingRequirements ?? [],
        approvedArtworkVersionId: r.approved_version_id ? Number(r.approved_version_id) : null,
        approvedVersionNumber: verNumRows[0]?.version_number
          ? Number(verNumRows[0].version_number)
          : null,
        approvalId: pkg ? Number(pkg.approval_id) : null,
        prepressReviewId: pkg ? Number(pkg.prepress_review_id) : null,
        prepressDecision: prepRows[0]?.review_decision ? String(prepRows[0].review_decision) : null,
        productionReady: readiness.ready,
        readinessBlockers: readiness.blockers,
        productionFiles: prodFiles,
      });
    }

    return {
      orderId,
      orderNumber: String(order.order_number),
      allArtworkItemsReady: items.length === 0 || items.every((i) => i.productionReady),
      items,
    };
  }

  /**
   * Authorized private streaming file access (download or safe inline raster/PDF preview).
   */
  async authorizeAndLocatePrivateFile(params: {
    auth: AuthContextData;
    fileIdOrUuid: string;
    mode: 'download' | 'preview';
    meta: { ipAddress: string; userAgent: string };
  }) {
    const isUuid = params.fileIdOrUuid.includes('-');
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT ofi.*, o.customer_id, c.user_id AS customer_user_id, dr.assigned_designer_id
       FROM order_files ofi
       JOIN orders o ON o.id = ofi.order_id
       LEFT JOIN customers c ON c.id = o.customer_id
       LEFT JOIN design_requests dr ON dr.id = ofi.design_request_id
       WHERE ${isUuid ? 'ofi.file_uuid = ?' : 'ofi.id = ?'}
       LIMIT 1`,
      [isUuid ? params.fileIdOrUuid : Number(params.fileIdOrUuid)],
    );
    const file = rows[0];
    if (!file) {
      throw new AppError('Private artwork file not found.', 404, 'ARTWORK_FILE_NOT_FOUND');
    }

    const isAllStaff = this.hasAllArtworkAccess(params.auth);
    const isAssignedDesigner =
      params.auth.permissions.includes('artwork.view_assigned') &&
      Number(file.assigned_designer_id) === params.auth.user.id;
    const isCustomerOwner = Number(file.customer_user_id) === params.auth.user.id;

    if (!isAllStaff && !isAssignedDesigner && !isCustomerOwner) {
      throw new AppError(
        'You do not have permission to access this private artwork file.',
        403,
        'FORBIDDEN_PRIVATE_FILE_ACCESS',
      );
    }

    if (!isAllStaff && !isAssignedDesigner && isCustomerOwner) {
      if (
        !file.is_customer_visible ||
        file.security_status === 'quarantined' ||
        file.file_category === 'production_file'
      ) {
        throw new AppError(
          'This file is restricted to internal prepress or quarantined.',
          403,
          'FORBIDDEN_CONFIDENTIAL_FILE',
        );
      }
    }

    if (file.security_status === 'quarantined' && !params.auth.permissions.includes('artwork.manage_storage')) {
      throw new AppError(
        'This file has been quarantined pending security review.',
        403,
        'FILE_QUARANTINED',
      );
    }

    const absPath = resolveSafeArtworkFilePath(String(file.storage_relative_path));
    await fs.access(absPath).catch(() => {
      throw new AppError('Stored artwork binary could not be located on disk.', 404, 'FILE_MISSING_ON_DISK');
    });

    const ext = String(file.file_extension || '').toLowerCase();
    const safeInlineAllowed =
      params.mode === 'preview' &&
      (ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp' || ext === '.pdf');

    // Audit sensitive private file access best-effort
    await queryRows(
      `INSERT INTO system_audit_logs (
        actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
      ) VALUES (?, 'artwork_management', 'PRIVATE_FILE_ACCESSED', 'order_files', ?, ?, ?, ?)`,
      [
        params.auth.user.id,
        String(file.id),
        `Accessed (${params.mode}) private file ${file.original_filename}`,
        params.meta.ipAddress,
        params.meta.userAgent.slice(0, 500),
      ],
    ).catch(() => undefined);

    return {
      absPath,
      originalFilename: String(file.original_filename),
      mimeType: String(file.mime_type),
      fileSizeBytes: Number(file.file_size_bytes),
      disposition: safeInlineAllowed ? ('inline' as const) : ('attachment' as const),
    };
  }

  async manageFileLifecycle(params: {
    auth: AuthContextData;
    fileId: number;
    action: 'quarantine' | 'verify_safe' | 'archive';
    reason?: string | null;
    meta: { ipAddress: string; userAgent: string };
  }) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT ofi.*, o.status_key AS order_status_key,
              (SELECT COUNT(*) FROM artwork_approvals aa WHERE aa.order_file_id = ofi.id AND aa.is_valid = 1) AS approval_ref_cnt,
              (SELECT COUNT(*) FROM artwork_production_packages app WHERE app.primary_production_file_id = ofi.id AND app.package_status = 'ready') AS prod_ref_cnt
       FROM order_files ofi
       JOIN orders o ON o.id = ofi.order_id
       WHERE ofi.id = ? LIMIT 1`,
      [params.fileId],
    );
    const file = rows[0];
    if (!file) throw new AppError('File not found.', 404, 'ARTWORK_FILE_NOT_FOUND');

    if (params.action === 'archive') {
      const isProtected =
        Number(file.approval_ref_cnt ?? 0) > 0 ||
        Number(file.prod_ref_cnt ?? 0) > 0 ||
        !['completed', 'cancelled', 'rejected', 'refunded'].includes(String(file.order_status_key));
      if (isProtected) {
        throw new AppError(
          'Cannot archive/remove files referenced by active orders, valid approvals, or production packages.',
          422,
          'PROTECTED_FILE_RETENTION',
        );
      }
    }

    await withTransaction(async (conn) => {
      if (params.action === 'quarantine') {
        await conn.execute(
          `UPDATE order_files SET security_status = 'quarantined', malware_scan_status = 'quarantined', lifecycle_status = 'quarantined', quarantined_reason = ? WHERE id = ?`,
          [sanitizePlainText(params.reason, 500) || 'Quarantined by administrator', params.fileId],
        );
      } else if (params.action === 'verify_safe') {
        await conn.execute(
          `UPDATE order_files SET security_status = 'verified_safe', lifecycle_status = 'active', quarantined_reason = NULL WHERE id = ?`,
          [params.fileId],
        );
      } else {
        await conn.execute(
          `UPDATE order_files SET lifecycle_status = 'archived', is_active = 0, archived_at = NOW() WHERE id = ?`,
          [params.fileId],
        );
      }

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
          ) VALUES (?, 'artwork_management', 'FILE_LIFECYCLE_UPDATED', 'order_files', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            String(params.fileId),
            `File #${params.fileId} lifecycle action: ${params.action}`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);
    });

    return { fileId: params.fileId, action: params.action };
  }

  async cleanupExpiredTempUploads(auth: AuthContextData, meta: { ipAddress: string; userAgent: string }) {
    const expiredRows = await queryRows<RowDataPacket[]>(
      `SELECT id, storage_relative_path FROM artwork_temp_uploads
       WHERE finalized_order_file_id IS NULL AND expires_at < NOW()
       LIMIT 200`,
    );

    let removedCount = 0;
    for (const row of expiredRows) {
      try {
        const abs = resolveSafeArtworkFilePath(String(row.storage_relative_path));
        await safeDeleteUnlinkedFile(abs);
      } catch {
        // ignore missing path
      }
      await withTransaction(async (conn) => {
        await conn.execute(`DELETE FROM artwork_temp_uploads WHERE id = ?`, [row.id]);
      });
      removedCount += 1;
    }

    await queryRows(
      `INSERT INTO system_audit_logs (
        actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
      ) VALUES (?, 'artwork_management', 'TEMP_ARTWORK_CLEANUP', 'artwork_temp_uploads', 'batch', ?, ?, ?)`,
      [
        auth.user.id,
        `Cleaned ${removedCount} expired temporary checkout artwork upload(s).`,
        meta.ipAddress,
        meta.userAgent.slice(0, 500),
      ],
    ).catch(() => undefined);

    return { cleanedExpiredTempUploads: removedCount };
  }
}

export const artworkService = new ArtworkService();
