import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { queryRows, type SqlParam } from '../../config/database.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import type {
  ArtworkApprovalView,
  ArtworkFeedbackView,
  ArtworkFileView,
  ArtworkHistoryView,
  ArtworkPriority,
  ArtworkRequirementsSnapshot,
  ArtworkRevisionRequestView,
  ArtworkStageKey,
  ArtworkVersionStatus,
  ArtworkVersionType,
  ArtworkVersionView,
  ArtworkWorkflowType,
  DesignBriefPayload,
  PrepressReviewView,
} from './artwork.types.js';
import { ARTWORK_STAGE_DEFINITIONS } from './artwork.workflow.js';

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

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

export class ArtworkRepository {
  async lockDesignRequestById(conn: PoolConnection, id: number): Promise<RowDataPacket | null> {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT dr.*,
              o.order_number, o.customer_id AS order_customer_id, o.status_key AS order_status_key,
              o.customer_name_snapshot, o.customer_phone_snapshot, o.customer_email_snapshot,
              o.production_status_contract,
              c.user_id AS customer_user_id,
              oi.product_id AS item_product_id, oi.product_name_en_snapshot, oi.product_name_bn_snapshot,
              oi.quantity AS item_quantity, oi.width_inch, oi.height_inch, oi.pricing_method,
              oi.spec_snapshot_json, oi.artwork_requirements_json
       FROM design_requests dr
       JOIN orders o ON o.id = dr.order_id
       JOIN order_items oi ON oi.id = dr.order_item_id
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE dr.id = ?
       FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  }

  async ensureDesignRequestForOrderItemTx(
    conn: PoolConnection,
    params: {
      orderId: number;
      orderItemId: number;
      customerId: number | null;
      productId: number | null;
      workflowType: ArtworkWorkflowType;
      initialStageKey: ArtworkStageKey;
      title: string;
      instructions?: string | null;
      designBrief?: DesignBriefPayload | null;
      requirementsSnapshot: ArtworkRequirementsSnapshot;
      includedRevisionLimit?: number;
      actorUserId?: number | null;
    },
  ): Promise<{ designRequestId: number; requestNumber: string; created: boolean }> {
    const [existing] = await conn.execute<RowDataPacket[]>(
      `SELECT id, request_number FROM design_requests WHERE order_id = ? AND order_item_id = ? LIMIT 1`,
      [params.orderId, params.orderItemId],
    );
    if (existing[0]) {
      return {
        designRequestId: Number(existing[0].id),
        requestNumber: String(existing[0].request_number || ''),
        created: false,
      };
    }

    const requestNumber = await allocateNextDocumentNumber(conn, 'artwork');
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO design_requests (
        request_number, order_id, order_item_id, customer_id, product_id,
        workflow_type, current_stage_key, priority, title,
        design_category, instructions, design_brief_json, artwork_requirements_snapshot_json,
        included_revision_limit
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'normal', ?, ?, ?, ?, ?, ?)`,
      [
        requestNumber,
        params.orderId,
        params.orderItemId,
        params.customerId,
        params.productId,
        params.workflowType,
        params.initialStageKey,
        params.title.slice(0, 180),
        params.designBrief?.designCategory ?? null,
        params.instructions ?? null,
        params.designBrief ? JSON.stringify(params.designBrief) : null,
        JSON.stringify(params.requirementsSnapshot),
        params.includedRevisionLimit ?? 2,
      ],
    );

    const designRequestId = Number(res.insertId);
    await conn.execute(
      `INSERT INTO artwork_status_history (
        design_request_id, order_item_id, from_stage_key, to_stage_key,
        changed_by, notes, is_customer_visible
      ) VALUES (?, ?, NULL, ?, ?, ?, 1)`,
      [
        designRequestId,
        params.orderItemId,
        params.initialStageKey,
        params.actorUserId ?? null,
        `Artwork workflow initialized (${params.workflowType}).`,
      ],
    );

    return { designRequestId, requestNumber, created: true };
  }

  async createArtworkVersionTx(
    conn: PoolConnection,
    params: {
      designRequestId: number;
      orderId: number;
      orderItemId: number;
      versionType: ArtworkVersionType;
      status: ArtworkVersionStatus;
      authorUserId: number | null;
      comments?: string | null;
      approvalInstructions?: string | null;
      isCustomerVisible: boolean;
      supersedePreviousOpenVersions?: boolean;
    },
  ): Promise<{ versionId: number; versionNumber: number }> {
    const [maxRows] = await conn.execute<RowDataPacket[]>(
      `SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM artwork_versions WHERE design_request_id = ? FOR UPDATE`,
      [params.designRequestId],
    );
    const nextVersionNumber = Number(maxRows[0]?.max_ver ?? 0) + 1;

    if (params.supersedePreviousOpenVersions) {
      await conn.execute(
        `UPDATE artwork_versions
         SET is_superseded = 1,
             status = CASE WHEN status IN ('submitted', 'under_review', 'awaiting_customer_approval', 'revision_requested') THEN 'superseded' ELSE status END
         WHERE design_request_id = ? AND is_withdrawn = 0`,
        [params.designRequestId],
      );
    }

    const [insRes] = await conn.execute<ResultSetHeader>(
      `INSERT INTO artwork_versions (
        design_request_id, order_id, order_item_id, version_number,
        version_type, status, is_immutable, author_user_id,
        comments, approval_instructions, is_customer_visible
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        params.designRequestId,
        params.orderId,
        params.orderItemId,
        nextVersionNumber,
        params.versionType,
        params.status,
        params.authorUserId,
        params.comments ?? null,
        params.approvalInstructions ?? null,
        params.isCustomerVisible ? 1 : 0,
      ],
    );

    const versionId = Number(insRes.insertId);
    await conn.execute(
      `UPDATE design_requests SET current_version_number = ? WHERE id = ?`,
      [nextVersionNumber, params.designRequestId],
    );

    return { versionId, versionNumber: nextVersionNumber };
  }

  async listEligibleDesigners(): Promise<
    {
      id: number;
      fullName: string;
      email: string;
      roles: string[];
      activeWorkloadCount: number;
    }[]
  > {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT u.id, u.full_name, u.email,
              GROUP_CONCAT(DISTINCT r.role_key) AS role_keys,
              (SELECT COUNT(*)
               FROM design_requests dr
               WHERE dr.assigned_designer_id = u.id
                 AND dr.current_stage_key <> 'production_approval') AS active_count
       FROM users u
       JOIN role_user ru ON ru.user_id = u.id
       JOIN roles r ON r.id = ru.role_id
       WHERE u.status = 'active'
         AND r.role_key IN ('designer', 'admin', 'super_admin')
       GROUP BY u.id, u.full_name, u.email
       ORDER BY FIELD(MIN(r.role_key), 'designer', 'admin', 'super_admin'), u.full_name ASC`,
    );

    return rows.map((r) => ({
      id: Number(r.id),
      fullName: String(r.full_name),
      email: String(r.email),
      roles: String(r.role_keys || '')
        .split(',')
        .filter(Boolean),
      activeWorkloadCount: Number(r.active_count ?? 0),
    }));
  }

  async getAdminSummary(scopedDesignerId?: number | null) {
    const whereClause = scopedDesignerId ? `WHERE dr.assigned_designer_id = ?` : '';
    const params: SqlParam[] = scopedDesignerId ? [scopedDesignerId] : [];

    const stageRows = await queryRows<RowDataPacket[]>(
      `SELECT dr.current_stage_key, COUNT(*) AS cnt
       FROM design_requests dr
       ${whereClause}
       GROUP BY dr.current_stage_key`,
      params,
    );

    const extraRows = await queryRows<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total_requests,
         SUM(CASE WHEN dr.workflow_type = 'design_service' THEN 1 ELSE 0 END) AS design_services_total,
         SUM(CASE WHEN dr.workflow_type = 'design_service' AND dr.assigned_designer_id IS NULL THEN 1 ELSE 0 END) AS unassigned_design_requests,
         SUM(CASE WHEN dr.assigned_designer_id IS NOT NULL AND dr.current_stage_key <> 'production_approval' THEN 1 ELSE 0 END) AS assigned_active,
         SUM(CASE WHEN dr.is_production_ready = 1 THEN 1 ELSE 0 END) AS production_ready_count,
         SUM(CASE WHEN dr.is_on_hold = 1 OR dr.prepress_status IN ('failed', 'correction_required') OR (dr.due_at IS NOT NULL AND dr.due_at < NOW() AND dr.current_stage_key <> 'production_approval') THEN 1 ELSE 0 END) AS attention_required_count
       FROM design_requests dr
       ${whereClause}`,
      params,
    );

    const stageCounts: Record<string, number> = {};
    for (const r of stageRows) {
      stageCounts[String(r.current_stage_key)] = Number(r.cnt ?? 0);
    }

    const stats = extraRows[0] ?? {};
    return {
      totalRequests: Number(stats.total_requests ?? 0),
      stageCounts,
      designServicesTotal: Number(stats.design_services_total ?? 0),
      unassignedDesignRequests: Number(stats.unassigned_design_requests ?? 0),
      assignedActive: Number(stats.assigned_active ?? 0),
      productionReadyCount: Number(stats.production_ready_count ?? 0),
      attentionRequiredCount: Number(stats.attention_required_count ?? 0),
    };
  }

  async listArtworkRequests(params: {
    customerId?: number;
    scopedDesignerId?: number;
    stage?: string;
    workflowType?: string;
    priority?: string;
    designerId?: string;
    unassignedOnly?: boolean;
    attentionOnly?: boolean;
    orderId?: number;
    q?: string;
    dateFrom?: string;
    dateTo?: string;
    sortBy?: 'updated_at' | 'due_at' | 'priority' | 'created_at';
    sortDir?: 'asc' | 'desc';
    page: number;
    limit: number;
  }) {
    const conditions: string[] = [];
    const values: SqlParam[] = [];

    if (params.customerId !== undefined) {
      conditions.push(`o.customer_id = ?`);
      values.push(params.customerId);
    }
    if (params.scopedDesignerId !== undefined) {
      conditions.push(`dr.assigned_designer_id = ?`);
      values.push(params.scopedDesignerId);
    }
    if (params.stage && params.stage !== 'all') {
      conditions.push(`dr.current_stage_key = ?`);
      values.push(params.stage);
    }
    if (params.workflowType && params.workflowType !== 'all') {
      conditions.push(`dr.workflow_type = ?`);
      values.push(params.workflowType);
    }
    if (params.priority && params.priority !== 'all') {
      conditions.push(`dr.priority = ?`);
      values.push(params.priority);
    }
    if (params.designerId && params.designerId !== 'all') {
      if (params.designerId === 'unassigned') {
        conditions.push(`dr.assigned_designer_id IS NULL`);
      } else {
        conditions.push(`dr.assigned_designer_id = ?`);
        values.push(Number(params.designerId));
      }
    }
    if (params.unassignedOnly) {
      conditions.push(`dr.assigned_designer_id IS NULL`);
    }
    if (params.attentionOnly) {
      conditions.push(
        `(dr.is_on_hold = 1 OR dr.prepress_status IN ('failed', 'correction_required') OR (dr.due_at IS NOT NULL AND dr.due_at < NOW() AND dr.current_stage_key <> 'production_approval') OR EXISTS (SELECT 1 FROM artwork_revision_requests arr WHERE arr.design_request_id = dr.id AND arr.status IN ('open', 'in_review', 'accepted', 'in_progress')))`,
      );
    }
    if (params.orderId) {
      conditions.push(`dr.order_id = ?`);
      values.push(params.orderId);
    }
    if (params.q) {
      const like = `%${params.q}%`;
      conditions.push(
        `(dr.request_number LIKE ? OR dr.title LIKE ? OR o.order_number LIKE ? OR o.customer_name_snapshot LIKE ? OR oi.product_name_en_snapshot LIKE ?)`,
      );
      values.push(like, like, like, like, like);
    }
    if (params.dateFrom) {
      conditions.push(`DATE(dr.created_at) >= ?`);
      values.push(params.dateFrom);
    }
    if (params.dateTo) {
      conditions.push(`DATE(dr.created_at) <= ?`);
      values.push(params.dateTo);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (params.page - 1) * params.limit;

    const sortColumnMap = {
      updated_at: 'dr.updated_at',
      due_at: 'dr.due_at',
      priority: `FIELD(dr.priority, 'urgent', 'high', 'normal', 'low')`,
      created_at: 'dr.created_at',
    };
    const orderCol = sortColumnMap[params.sortBy ?? 'updated_at'];
    const dir = params.sortDir === 'asc' ? 'ASC' : 'DESC';

    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total
       FROM design_requests dr
       JOIN orders o ON o.id = dr.order_id
       JOIN order_items oi ON oi.id = dr.order_item_id
       ${where}`,
      values,
    );
    const total = Number(countRows[0]?.total ?? 0);

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT dr.*,
              o.order_number, o.status_key AS order_status_key,
              o.customer_name_snapshot, o.customer_phone_snapshot,
              oi.product_name_en_snapshot, oi.product_name_bn_snapshot, oi.quantity AS item_quantity,
              u.full_name AS assigned_designer_name,
              (SELECT COUNT(*) FROM artwork_revision_requests arr WHERE arr.design_request_id = dr.id AND arr.status IN ('open', 'in_review', 'accepted', 'in_progress')) AS open_revision_count
       FROM design_requests dr
       JOIN orders o ON o.id = dr.order_id
       JOIN order_items oi ON oi.id = dr.order_item_id
       LEFT JOIN users u ON u.id = dr.assigned_designer_id
       ${where}
       ORDER BY ${orderCol} ${dir}, dr.id DESC
       LIMIT ? OFFSET ?`,
      [...values, params.limit, offset],
    );

    const items = rows.map((r) => {
      const stageKey = String(r.current_stage_key) as ArtworkStageKey;
      const stageDef = ARTWORK_STAGE_DEFINITIONS[stageKey];
      const dueAt = r.due_at ? new Date(r.due_at) : null;
      const isOverdue =
        Boolean(dueAt && dueAt.getTime() < Date.now()) && stageKey !== 'production_approval';

      return {
        id: Number(r.id),
        requestNumber: r.request_number ? String(r.request_number) : `ART-${r.id}`,
        orderId: Number(r.order_id),
        orderNumber: String(r.order_number),
        orderStatusKey: String(r.order_status_key),
        orderItemId: Number(r.order_item_id),
        customerId: r.customer_id ? Number(r.customer_id) : null,
        customerName: String(r.customer_name_snapshot),
        customerPhone: String(r.customer_phone_snapshot),
        productId: r.product_id ? Number(r.product_id) : null,
        productNameEn: String(r.product_name_en_snapshot),
        productNameBn: String(r.product_name_bn_snapshot),
        quantity: Number(r.item_quantity),
        title: r.title ? String(r.title) : String(r.product_name_en_snapshot),
        workflowType: String(r.workflow_type) as ArtworkWorkflowType,
        currentStageKey: stageKey,
        stageNameEn: stageDef?.nameEn ?? stageKey,
        stageNameBn: stageDef?.nameBn ?? stageKey,
        customerStageLabelEn: stageDef?.customerLabelEn ?? stageKey,
        customerStageLabelBn: stageDef?.customerLabelBn ?? stageKey,
        priority: String(r.priority) as ArtworkPriority,
        assignedDesignerId: r.assigned_designer_id ? Number(r.assigned_designer_id) : null,
        assignedDesignerName: r.assigned_designer_name ? String(r.assigned_designer_name) : null,
        currentVersionNumber: Number(r.current_version_number ?? 0),
        revisionCount: Number(r.revision_count ?? 0),
        openRevisionCount: Number(r.open_revision_count ?? 0),
        prepressStatus: String(r.prepress_status),
        isProductionReady: Boolean(r.is_production_ready),
        isOnHold: Boolean(r.is_on_hold),
        isOverdue,
        dueAt: r.due_at ? toIsoString(r.due_at) : null,
        createdAt: toIsoString(r.created_at),
        updatedAt: toIsoString(r.updated_at),
      };
    });

    return { items, total };
  }

  async getArtworkDetail(params: {
    idOrNumber: string | number;
    customerId?: number;
    scopedDesignerId?: number;
    includeInternalData: boolean;
  }) {
    const isNumeric = /^\d+$/.test(String(params.idOrNumber));
    const whereParts: string[] = [isNumeric ? `dr.id = ?` : `dr.request_number = ?`];
    const queryVals: SqlParam[] = [isNumeric ? Number(params.idOrNumber) : String(params.idOrNumber)];

    if (params.customerId !== undefined) {
      whereParts.push(`o.customer_id = ?`);
      queryVals.push(params.customerId);
    }
    if (params.scopedDesignerId !== undefined) {
      whereParts.push(`dr.assigned_designer_id = ?`);
      queryVals.push(params.scopedDesignerId);
    }

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT dr.*,
              o.order_number, o.status_key AS order_status_key, o.total_amount,
              o.customer_name_snapshot, o.customer_phone_snapshot, o.customer_email_snapshot,
              oi.product_name_en_snapshot, oi.product_name_bn_snapshot, oi.quantity AS item_quantity,
              oi.width_inch, oi.height_inch, oi.pricing_method, oi.spec_snapshot_json, oi.artwork_requirements_json,
              du.full_name AS assigned_designer_name, du.email AS assigned_designer_email
       FROM design_requests dr
       JOIN orders o ON o.id = dr.order_id
       JOIN order_items oi ON oi.id = dr.order_item_id
       LEFT JOIN users du ON du.id = dr.assigned_designer_id
       WHERE ${whereParts.join(' AND ')}
       LIMIT 1`,
      queryVals,
    );
    const req = rows[0];
    if (!req) return null;

    const reqId = Number(req.id);
    const versionFilter = params.includeInternalData ? '' : 'AND av.is_customer_visible = 1';
    const fileFilter = params.includeInternalData ? '' : `AND ofi.is_customer_visible = 1 AND ofi.security_status <> 'quarantined' AND ofi.file_category <> 'production_file'`;
    const feedbackFilter = params.includeInternalData ? '' : 'AND af.is_internal = 0';
    const histFilter = params.includeInternalData ? '' : 'AND ash.is_customer_visible = 1';

    const [
      versionRows,
      fileRows,
      prepressRows,
      feedbackRows,
      revisionRows,
      approvalRows,
      historyRows,
      assignmentRows,
      prodPackageRows,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT av.*, u.full_name AS author_name
         FROM artwork_versions av
         LEFT JOIN users u ON u.id = av.author_user_id
         WHERE av.design_request_id = ? ${versionFilter}
         ORDER BY av.version_number DESC`,
        [reqId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT ofi.*, u.full_name AS uploaded_by_name
         FROM order_files ofi
         LEFT JOIN users u ON u.id = ofi.uploaded_by
         WHERE ofi.design_request_id = ? ${fileFilter}
         ORDER BY ofi.version_number DESC, ofi.id DESC`,
        [reqId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT apr.*, u.full_name AS reviewer_name
         FROM artwork_prepress_reviews apr
         LEFT JOIN users u ON u.id = apr.reviewer_user_id
         WHERE apr.design_request_id = ?
         ORDER BY apr.reviewed_at DESC, apr.id DESC`,
        [reqId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT af.*, u.full_name AS author_name
         FROM artwork_feedback af
         LEFT JOIN users u ON u.id = af.author_user_id
         WHERE af.design_request_id = ? ${feedbackFilter}
         ORDER BY af.created_at DESC, af.id DESC`,
        [reqId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT arr.*, ru.full_name AS requested_by_name, du.full_name AS assigned_designer_name
         FROM artwork_revision_requests arr
         LEFT JOIN users ru ON ru.id = arr.requested_by
         LEFT JOIN users du ON du.id = arr.assigned_designer_id
         WHERE arr.design_request_id = ?
         ORDER BY arr.created_at DESC, arr.id DESC`,
        [reqId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT aa.*, du.full_name AS decided_by_name, su.full_name AS recorded_by_staff_name
         FROM artwork_approvals aa
         LEFT JOIN users du ON du.id = aa.decided_by
         LEFT JOIN users su ON su.id = aa.recorded_by_staff_id
         WHERE aa.design_request_id = ?
         ORDER BY aa.decided_at DESC, aa.id DESC`,
        [reqId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT ash.*, st.name_en AS to_stage_name_en, st.name_bn AS to_stage_name_bn, u.full_name AS changed_by_name
         FROM artwork_status_history ash
         JOIN artwork_stages st ON st.stage_key = ash.to_stage_key
         LEFT JOIN users u ON u.id = ash.changed_by
         WHERE ash.design_request_id = ? ${histFilter}
         ORDER BY ash.created_at DESC, ash.id DESC`,
        [reqId],
      ),
      params.includeInternalData
        ? queryRows<RowDataPacket[]>(
            `SELECT ada.*, du.full_name AS designer_name, abu.full_name AS assigned_by_name
             FROM artwork_designer_assignments ada
             LEFT JOIN users du ON du.id = ada.designer_user_id
             LEFT JOIN users abu ON abu.id = ada.assigned_by_user_id
             WHERE ada.design_request_id = ?
             ORDER BY ada.created_at DESC, ada.id DESC`,
            [reqId],
          )
        : Promise.resolve([] as RowDataPacket[]),
      queryRows<RowDataPacket[]>(
        `SELECT app.*, u.full_name AS prepared_by_name, ru.full_name AS released_by_name
         FROM artwork_production_packages app
         LEFT JOIN users u ON u.id = app.prepared_by
         LEFT JOIN users ru ON ru.id = app.released_by
         WHERE app.design_request_id = ?
         ORDER BY app.id DESC LIMIT 1`,
        [reqId],
      ),
    ]);

    const files: ArtworkFileView[] = fileRows.map((f) => {
      const meta = parseJsonSafe<Record<string, unknown>>(f.metadata_json, {});
      const ext = String(f.file_extension || '').toLowerCase();
      const canPreview =
        Boolean(meta.canPreviewInBrowser) &&
        (ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp' || ext === '.pdf');
      const previewMode =
        ext === '.pdf'
          ? 'pdf_object'
          : ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp'
            ? 'raster_image'
            : 'download_only';
      return {
        id: Number(f.id),
        fileUuid: String(f.file_uuid || `file-${f.id}`),
        orderId: Number(f.order_id),
        orderItemId: f.order_item_id ? Number(f.order_item_id) : null,
        designRequestId: f.design_request_id ? Number(f.design_request_id) : null,
        artworkVersionId: f.artwork_version_id ? Number(f.artwork_version_id) : null,
        versionNumber: Number(f.version_number ?? 1),
        fileRole: f.file_role,
        fileCategory: f.file_category,
        artworkComponent: f.artwork_component,
        originalFilename: String(f.original_filename),
        fileExtension: ext,
        mimeType: String(f.mime_type),
        fileSizeBytes: Number(f.file_size_bytes),
        sha256Hash: String(f.sha256_hash),
        description: f.description ? String(f.description) : null,
        validationStatus: String(f.validation_status),
        securityStatus: f.security_status,
        malwareScanStatus: f.malware_scan_status,
        lifecycleStatus: f.lifecycle_status,
        isCustomerVisible: Boolean(f.is_customer_visible),
        canPreviewInBrowser: canPreview,
        previewMode,
        metadata: meta,
        quarantinedReason: f.quarantined_reason ? String(f.quarantined_reason) : null,
        uploadedBy: f.uploaded_by ? Number(f.uploaded_by) : null,
        uploadedByName: f.uploaded_by_name ? String(f.uploaded_by_name) : null,
        createdAt: toIsoString(f.created_at),
      };
    });

    const versions: ArtworkVersionView[] = versionRows.map((v) => ({
      id: Number(v.id),
      designRequestId: Number(v.design_request_id),
      versionNumber: Number(v.version_number),
      versionLabel: `Version ${v.version_number}`,
      versionType: v.version_type,
      status: v.status,
      isImmutable: Boolean(v.is_immutable),
      isSuperseded: Boolean(v.is_superseded),
      isWithdrawn: Boolean(v.is_withdrawn),
      withdrawnReason: v.withdrawn_reason ? String(v.withdrawn_reason) : null,
      authorUserId: v.author_user_id ? Number(v.author_user_id) : null,
      authorName: v.author_name ? String(v.author_name) : null,
      comments: v.comments ? String(v.comments) : null,
      approvalInstructions: v.approval_instructions ? String(v.approval_instructions) : null,
      isCustomerVisible: Boolean(v.is_customer_visible),
      primaryFileId: v.primary_file_id ? Number(v.primary_file_id) : null,
      primaryFileChecksum: v.primary_file_checksum ? String(v.primary_file_checksum) : null,
      files: files.filter((f) => f.artworkVersionId === Number(v.id)),
      createdAt: toIsoString(v.created_at),
    }));

    const prepressReviews: PrepressReviewView[] = prepressRows.map((p) => ({
      id: Number(p.id),
      designRequestId: Number(p.design_request_id),
      artworkVersionId: Number(p.artwork_version_id),
      reviewerUserId: p.reviewer_user_id ? Number(p.reviewer_user_id) : null,
      reviewerName: p.reviewer_name ? String(p.reviewer_name) : null,
      reviewDecision: p.review_decision,
      measuredWidth: p.measured_width ? String(p.measured_width) : null,
      measuredHeight: p.measured_height ? String(p.measured_height) : null,
      verifiedResolutionDpi: p.verified_resolution_dpi ? Number(p.verified_resolution_dpi) : null,
      verifiedColorMode: p.verified_color_mode ? String(p.verified_color_mode) : null,
      verifiedPageCount: p.verified_page_count ? Number(p.verified_page_count) : null,
      bleedVerified: p.bleed_verified,
      safeAreaVerified: p.safe_area_verified,
      fontsVerified: p.fonts_verified,
      checklistItems: parseJsonSafe(p.checklist_items_json, []),
      rejectionReasons: p.rejection_reasons ? String(p.rejection_reasons) : null,
      warningsSummary: p.warnings_summary ? String(p.warnings_summary) : null,
      notes: p.notes ? String(p.notes) : null,
      reviewedAt: toIsoString(p.reviewed_at),
    }));

    const feedback: ArtworkFeedbackView[] = feedbackRows.map((fb) => ({
      id: Number(fb.id),
      designRequestId: Number(fb.design_request_id),
      artworkVersionId: Number(fb.artwork_version_id),
      authorUserId: fb.author_user_id ? Number(fb.author_user_id) : null,
      authorName: fb.author_name ? String(fb.author_name) : null,
      authorRole: fb.author_role,
      feedbackCategory: fb.feedback_category,
      artworkComponent: fb.artwork_component ? String(fb.artwork_component) : null,
      pageNumber: fb.page_number ? Number(fb.page_number) : null,
      annotationXPct: fb.annotation_x_pct !== null ? Number(fb.annotation_x_pct) : null,
      annotationYPct: fb.annotation_y_pct !== null ? Number(fb.annotation_y_pct) : null,
      commentText: String(fb.comment_text),
      isInternal: Boolean(fb.is_internal),
      createdAt: toIsoString(fb.created_at),
    }));

    const revisions: ArtworkRevisionRequestView[] = revisionRows.map((rv) => ({
      id: Number(rv.id),
      designRequestId: Number(rv.design_request_id),
      artworkVersionId: rv.artwork_version_id ? Number(rv.artwork_version_id) : null,
      orderFileId: rv.order_file_id ? Number(rv.order_file_id) : null,
      revisionCategory: rv.revision_category ? String(rv.revision_category) : null,
      requestedBy: rv.requested_by ? Number(rv.requested_by) : null,
      requestedByName: rv.requested_by_name ? String(rv.requested_by_name) : null,
      assignedDesignerId: rv.assigned_designer_id ? Number(rv.assigned_designer_id) : null,
      assignedDesignerName: rv.assigned_designer_name ? String(rv.assigned_designer_name) : null,
      feedbackText: String(rv.feedback_text),
      status: String(rv.status),
      acceptedAt: rv.accepted_at ? toIsoString(rv.accepted_at) : null,
      resolvedAt: rv.resolved_at ? toIsoString(rv.resolved_at) : null,
      resolutionNotes: rv.resolution_notes ? String(rv.resolution_notes) : null,
      resolvedVersionId: rv.resolved_version_id ? Number(rv.resolved_version_id) : null,
      isChargeable: Boolean(rv.is_chargeable),
      additionalChargeAmount: Number(rv.additional_charge_amount ?? 0),
      createdAt: toIsoString(rv.created_at),
    }));

    const approvals: ArtworkApprovalView[] = approvalRows.map((ap) => ({
      id: Number(ap.id),
      designRequestId: Number(ap.design_request_id),
      artworkVersionId: ap.artwork_version_id ? Number(ap.artwork_version_id) : null,
      orderFileId: Number(ap.order_file_id),
      approvedFileChecksum: ap.approved_file_checksum ? String(ap.approved_file_checksum) : null,
      approvalScope: ap.approval_scope,
      approvalChannel: ap.approval_channel,
      decision: ap.decision,
      approvalStatementVersion: String(ap.approval_statement_version || 'v1.0'),
      approvalStatementText: ap.approval_statement_text ? String(ap.approval_statement_text) : null,
      evidenceReference: ap.evidence_reference ? String(ap.evidence_reference) : null,
      decidedBy: ap.decided_by ? Number(ap.decided_by) : null,
      decidedByName: ap.decided_by_name ? String(ap.decided_by_name) : null,
      recordedByStaffId: ap.recorded_by_staff_id ? Number(ap.recorded_by_staff_id) : null,
      recordedByStaffName: ap.recorded_by_staff_name ? String(ap.recorded_by_staff_name) : null,
      comments: ap.comments ? String(ap.comments) : null,
      isValid: Boolean(ap.is_valid),
      invalidatedAt: ap.invalidated_at ? toIsoString(ap.invalidated_at) : null,
      invalidatedReason: ap.invalidated_reason ? String(ap.invalidated_reason) : null,
      decidedAt: toIsoString(ap.decided_at),
    }));

    const history: ArtworkHistoryView[] = historyRows.map((h) => ({
      id: Number(h.id),
      designRequestId: Number(h.design_request_id),
      fromStageKey: h.from_stage_key ? (String(h.from_stage_key) as ArtworkStageKey) : null,
      toStageKey: String(h.to_stage_key) as ArtworkStageKey,
      toStageNameEn: String(h.to_stage_name_en),
      toStageNameBn: String(h.to_stage_name_bn),
      artworkVersionId: h.artwork_version_id ? Number(h.artwork_version_id) : null,
      changedBy: h.changed_by ? Number(h.changed_by) : null,
      changedByName: h.changed_by_name ? String(h.changed_by_name) : null,
      notes: h.notes ? String(h.notes) : null,
      isCustomerVisible: Boolean(h.is_customer_visible),
      createdAt: toIsoString(h.created_at),
    }));

    const stageKey = String(req.current_stage_key) as ArtworkStageKey;
    const stageDef = ARTWORK_STAGE_DEFINITIONS[stageKey];
    const prodPkg = prodPackageRows[0] ?? null;

    return {
      id: reqId,
      requestNumber: req.request_number ? String(req.request_number) : `ART-${reqId}`,
      orderId: Number(req.order_id),
      orderNumber: String(req.order_number),
      orderStatusKey: String(req.order_status_key),
      orderItemId: Number(req.order_item_id),
      customerId: req.customer_id ? Number(req.customer_id) : null,
      customerName: String(req.customer_name_snapshot),
      customerPhone: String(req.customer_phone_snapshot),
      customerEmail: req.customer_email_snapshot ? String(req.customer_email_snapshot) : null,
      productId: req.product_id ? Number(req.product_id) : null,
      productNameEn: String(req.product_name_en_snapshot),
      productNameBn: String(req.product_name_bn_snapshot),
      quantity: Number(req.item_quantity),
      widthInch: req.width_inch !== null ? Number(req.width_inch) : null,
      heightInch: req.height_inch !== null ? Number(req.height_inch) : null,
      pricingMethod: String(req.pricing_method),
      itemSpecSnapshot: parseJsonSafe(req.spec_snapshot_json, {}),
      artworkRequirements: parseJsonSafe(
        req.artwork_requirements_snapshot_json ?? req.artwork_requirements_json,
        {},
      ),
      workflowType: String(req.workflow_type) as ArtworkWorkflowType,
      currentStageKey: stageKey,
      stageNameEn: stageDef?.nameEn ?? stageKey,
      stageNameBn: stageDef?.nameBn ?? stageKey,
      customerStageLabelEn: stageDef?.customerLabelEn ?? stageKey,
      customerStageLabelBn: stageDef?.customerLabelBn ?? stageKey,
      priority: String(req.priority) as ArtworkPriority,
      title: req.title ? String(req.title) : String(req.product_name_en_snapshot),
      designCategory: req.design_category ? String(req.design_category) : null,
      instructions: req.instructions ? String(req.instructions) : null,
      designBrief: parseJsonSafe<DesignBriefPayload | null>(req.design_brief_json, null),
      assignedDesignerId: req.assigned_designer_id ? Number(req.assigned_designer_id) : null,
      assignedDesignerName: req.assigned_designer_name ? String(req.assigned_designer_name) : null,
      assignedAt: req.assigned_at ? toIsoString(req.assigned_at) : null,
      designerAcceptedAt: req.designer_accepted_at ? toIsoString(req.designer_accepted_at) : null,
      dueAt: req.due_at ? toIsoString(req.due_at) : null,
      requestedCompletionDate: req.requested_completion_date
        ? String(req.requested_completion_date)
        : null,
      revisionDueAt: req.revision_due_at ? toIsoString(req.revision_due_at) : null,
      actualCompletedAt: req.actual_completed_at ? toIsoString(req.actual_completed_at) : null,
      currentVersionNumber: Number(req.current_version_number ?? 0),
      activeProofVersionId: req.active_proof_version_id ? Number(req.active_proof_version_id) : null,
      approvedVersionId: req.approved_version_id ? Number(req.approved_version_id) : null,
      productionFileVersionId: req.production_file_version_id
        ? Number(req.production_file_version_id)
        : null,
      prepressStatus: String(req.prepress_status),
      isProductionReady: Boolean(req.is_production_ready),
      productionReleasedAt: req.production_released_at
        ? toIsoString(req.production_released_at)
        : null,
      revisionCount: Number(req.revision_count ?? 0),
      includedRevisionLimit: Number(req.included_revision_limit ?? 2),
      isOnHold: Boolean(req.is_on_hold),
      holdReason: req.hold_reason ? String(req.hold_reason) : null,
      internalNotes: params.includeInternalData && req.internal_notes ? String(req.internal_notes) : null,
      versions,
      files,
      prepressReviews,
      feedback,
      revisions,
      approvals,
      history,
      assignments: assignmentRows.map((a) => ({
        id: Number(a.id),
        designerUserId: a.designer_user_id ? Number(a.designer_user_id) : null,
        designerName: a.designer_name ? String(a.designer_name) : null,
        assignedByName: a.assigned_by_name ? String(a.assigned_by_name) : null,
        actionType: String(a.action_type),
        priority: String(a.priority),
        dueAt: a.due_at ? toIsoString(a.due_at) : null,
        notes: a.notes ? String(a.notes) : null,
        createdAt: toIsoString(a.created_at),
      })),
      productionPackage: prodPkg
        ? {
            id: Number(prodPkg.id),
            approvedArtworkVersionId: Number(prodPkg.approved_artwork_version_id),
            approvalId: Number(prodPkg.approval_id),
            prepressReviewId: Number(prodPkg.prepress_review_id),
            productionVersionId: prodPkg.production_version_id
              ? Number(prodPkg.production_version_id)
              : null,
            packageStatus: String(prodPkg.package_status),
            primaryProductionFileId: Number(prodPkg.primary_production_file_id),
            productionFileChecksum: String(prodPkg.production_file_checksum),
            fileIds: parseJsonSafe<number[]>(prodPkg.file_ids_json, []),
            prepressNotes: prodPkg.prepress_notes ? String(prodPkg.prepress_notes) : null,
            materialSpecSummary: prodPkg.material_spec_summary
              ? String(prodPkg.material_spec_summary)
              : null,
            finishingSummary: prodPkg.finishing_summary ? String(prodPkg.finishing_summary) : null,
            preparedByName: prodPkg.prepared_by_name ? String(prodPkg.prepared_by_name) : null,
            preparedAt: toIsoString(prodPkg.prepared_at),
            releasedByName: prodPkg.released_by_name ? String(prodPkg.released_by_name) : null,
            releasedAt: prodPkg.released_at ? toIsoString(prodPkg.released_at) : null,
          }
        : null,
      createdAt: toIsoString(req.created_at),
      updatedAt: toIsoString(req.updated_at),
    };
  }
}

export const artworkRepository = new ArtworkRepository();
