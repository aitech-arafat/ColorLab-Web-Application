import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  queryRows,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { canActorViewAllCustomers } from '../customers/customers.pure.js';
import { customersRepository } from '../customers/customers.repository.js';
import type {
  CommunicationChannel,
  CommunicationDirection,
  CustomerCommunicationRecord,
  CustomerDocumentCategory,
  CustomerDocumentRecord,
  CustomerFollowUpRecord,
  CustomerInquiryRecord,
  CustomerServiceIssueRecord,
  FollowUpPriority,
  FollowUpStatus,
  InquirySource,
  InquiryStatus,
  ServiceIssueCategory,
  ServiceIssueStatus,
} from './crm.types.js';

function iso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  const d = new Date(String(val ?? ''));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function isoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

export class CrmRepository {
  async getSalesWorkspaceSummary(actor: AuthContextData) {
    const canViewAll = canActorViewAllCustomers(actor);
    const scopeFilterCust = canViewAll ? 'c.deleted_at IS NULL AND c.status != \'archived\'' : `c.deleted_at IS NULL AND c.status != 'archived' AND c.assigned_sales_executive_id = ?`;
    const scopeArgsCust: SqlParam[] = canViewAll ? [] : [actor.user.id];

    const scopeFilterFu = canViewAll ? '1=1' : 'cf.assigned_staff_id = ?';
    const scopeArgsFu: SqlParam[] = canViewAll ? [] : [actor.user.id];

    const scopeFilterInq = canViewAll ? '1=1' : 'ci.assigned_sales_executive_id = ?';
    const scopeArgsInq: SqlParam[] = canViewAll ? [] : [actor.user.id];

    const [custRows, fuRows, inqRows, issueRows, recentCommRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM customers c WHERE ${scopeFilterCust}`,
        scopeArgsCust,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS pending_cnt,
           SUM(CASE WHEN cf.due_at < UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS overdue_cnt
         FROM customer_follow_ups cf
         WHERE cf.status = 'pending' AND ${scopeFilterFu}`,
        scopeArgsFu,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS active_cnt,
           SUM(CASE WHEN ci.status = 'new' THEN 1 ELSE 0 END) AS new_cnt
         FROM customer_inquiries ci
         WHERE ci.status IN ('new','contacted','qualified') AND ${scopeFilterInq}`,
        scopeArgsInq,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS open_cnt
         FROM customer_service_issues csi
         WHERE csi.status IN ('open','in_progress','awaiting_customer')
           ${canViewAll ? '' : 'AND (csi.assigned_staff_id = ? OR EXISTS (SELECT 1 FROM customers c WHERE c.id = csi.customer_id AND c.assigned_sales_executive_id = ?))'}`,
        canViewAll ? [] : [actor.user.id, actor.user.id],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT cc.*, c.customer_code, c.display_name AS customer_name, u.full_name AS staff_name
         FROM customer_communications cc
         INNER JOIN customers c ON c.id = cc.customer_id
         LEFT JOIN users u ON u.id = cc.staff_user_id
         WHERE ${canViewAll ? '1=1' : '(cc.staff_user_id = ? OR c.assigned_sales_executive_id = ?)'}
         ORDER BY cc.communication_at DESC
         LIMIT 8`,
        canViewAll ? [] : [actor.user.id, actor.user.id],
      ),
    ]);

    return {
      scope: canViewAll ? 'organization' : 'assigned',
      assignedCustomersCount: Number(custRows[0]?.cnt ?? 0),
      pendingFollowUpsCount: Number(fuRows[0]?.pending_cnt ?? 0),
      overdueFollowUpsCount: Number(fuRows[0]?.overdue_cnt ?? 0),
      activeInquiriesCount: Number(inqRows[0]?.active_cnt ?? 0),
      newInquiriesCount: Number(inqRows[0]?.new_cnt ?? 0),
      openServiceIssuesCount: Number(issueRows[0]?.open_cnt ?? 0),
      recentCommunications: recentCommRows.map((r) => ({
        id: Number(r.id),
        customerId: Number(r.customer_id),
        customerCode: String(r.customer_code),
        customerName: String(r.customer_name),
        channel: String(r.channel),
        direction: String(r.direction),
        subject: String(r.subject),
        summary: String(r.summary),
        communicationAt: iso(r.communication_at),
        staffName: r.staff_name ? String(r.staff_name) : null,
      })),
    };
  }

  async listInquiries(
    actor: AuthContextData,
    query: {
      status: 'all' | InquiryStatus;
      assignedSalesExecutiveId?: number;
      q: string;
      page: number;
      limit: number;
    },
  ): Promise<{ items: CustomerInquiryRecord[]; total: number }> {
    const canViewAll = canActorViewAllCustomers(actor);
    const conditions: string[] = ['1=1'];
    const params: SqlParam[] = [];

    if (!canViewAll) {
      conditions.push('(ci.assigned_sales_executive_id = ? OR ci.created_by = ?)');
      params.push(actor.user.id, actor.user.id);
    } else if (query.assignedSalesExecutiveId) {
      conditions.push('ci.assigned_sales_executive_id = ?');
      params.push(query.assignedSalesExecutiveId);
    }

    if (query.status !== 'all') {
      conditions.push('ci.status = ?');
      params.push(query.status);
    }
    if (query.q.trim()) {
      const like = `%${query.q.trim()}%`;
      conditions.push(
        '(ci.inquiry_number LIKE ? OR ci.prospect_name LIKE ? OR ci.prospect_phone LIKE ? OR ci.company_name LIKE ? OR ci.subject LIKE ?)',
      );
      params.push(like, like, like, like, like);
    }

    const whereSql = conditions.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM customer_inquiries ci WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const offset = (query.page - 1) * query.limit;

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         ci.*,
         c.customer_code, c.display_name AS customer_display_name,
         ct.name AS category_name_en,
         u.full_name AS assigned_exec_name,
         q.quote_number AS converted_quote_number
       FROM customer_inquiries ci
       LEFT JOIN customers c ON c.id = ci.customer_id
       LEFT JOIN category_translations ct ON ct.category_id = ci.category_id AND ct.language_code = 'en'
       LEFT JOIN users u ON u.id = ci.assigned_sales_executive_id
       LEFT JOIN custom_quotes q ON q.id = ci.converted_quote_id
       WHERE ${whereSql}
       ORDER BY ci.created_at DESC, ci.id DESC
       LIMIT ? OFFSET ?`,
      [...params, query.limit, offset],
    );

    return {
      total,
      items: rows.map((r) => ({
        id: Number(r.id),
        inquiryNumber: String(r.inquiry_number),
        customerId: r.customer_id ? Number(r.customer_id) : null,
        customerCode: r.customer_code ? String(r.customer_code) : null,
        customerDisplayName: r.customer_display_name ? String(r.customer_display_name) : null,
        prospectName: String(r.prospect_name),
        prospectPhone: String(r.prospect_phone),
        prospectEmail: r.prospect_email ? String(r.prospect_email) : null,
        companyName: r.company_name ? String(r.company_name) : null,
        inquirySource: r.inquiry_source as InquirySource,
        subject: String(r.subject),
        printingRequirements: String(r.printing_requirements),
        categoryId: r.category_id ? Number(r.category_id) : null,
        categoryNameEn: r.category_name_en ? String(r.category_name_en) : null,
        estimatedQuantity: r.estimated_quantity ? Number(r.estimated_quantity) : null,
        expectedCompletionDate: r.expected_completion_date
          ? String(r.expected_completion_date).slice(0, 10)
          : null,
        assignedSalesExecutiveId: r.assigned_sales_executive_id
          ? Number(r.assigned_sales_executive_id)
          : null,
        assignedSalesExecutiveName: r.assigned_exec_name ? String(r.assigned_exec_name) : null,
        status: r.status as InquiryStatus,
        followUpDate: r.follow_up_date ? String(r.follow_up_date).slice(0, 10) : null,
        convertedQuoteId: r.converted_quote_id ? Number(r.converted_quote_id) : null,
        convertedQuoteNumber: r.converted_quote_number ? String(r.converted_quote_number) : null,
        createdAt: iso(r.created_at),
        updatedAt: iso(r.updated_at),
      })),
    };
  }

  async getInquiryById(id: number): Promise<CustomerInquiryRecord | null> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         ci.*,
         c.customer_code, c.display_name AS customer_display_name,
         ct.name AS category_name_en,
         u.full_name AS assigned_exec_name,
         q.quote_number AS converted_quote_number
       FROM customer_inquiries ci
       LEFT JOIN customers c ON c.id = ci.customer_id
       LEFT JOIN category_translations ct ON ct.category_id = ci.category_id AND ct.language_code = 'en'
       LEFT JOIN users u ON u.id = ci.assigned_sales_executive_id
       LEFT JOIN custom_quotes q ON q.id = ci.converted_quote_id
       WHERE ci.id = ?
       LIMIT 1`,
      [id],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: Number(r.id),
      inquiryNumber: String(r.inquiry_number),
      customerId: r.customer_id ? Number(r.customer_id) : null,
      customerCode: r.customer_code ? String(r.customer_code) : null,
      customerDisplayName: r.customer_display_name ? String(r.customer_display_name) : null,
      prospectName: String(r.prospect_name),
      prospectPhone: String(r.prospect_phone),
      prospectEmail: r.prospect_email ? String(r.prospect_email) : null,
      companyName: r.company_name ? String(r.company_name) : null,
      inquirySource: r.inquiry_source as InquirySource,
      subject: String(r.subject),
      printingRequirements: String(r.printing_requirements),
      categoryId: r.category_id ? Number(r.category_id) : null,
      categoryNameEn: r.category_name_en ? String(r.category_name_en) : null,
      estimatedQuantity: r.estimated_quantity ? Number(r.estimated_quantity) : null,
      expectedCompletionDate: r.expected_completion_date
        ? String(r.expected_completion_date).slice(0, 10)
        : null,
      assignedSalesExecutiveId: r.assigned_sales_executive_id
        ? Number(r.assigned_sales_executive_id)
        : null,
      assignedSalesExecutiveName: r.assigned_exec_name ? String(r.assigned_exec_name) : null,
      status: r.status as InquiryStatus,
      followUpDate: r.follow_up_date ? String(r.follow_up_date).slice(0, 10) : null,
      convertedQuoteId: r.converted_quote_id ? Number(r.converted_quote_id) : null,
      convertedQuoteNumber: r.converted_quote_number ? String(r.converted_quote_number) : null,
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
    };
  }

  async createInquiry(
    actorId: number,
    input: {
      customerId?: number | null;
      prospectName: string;
      prospectPhone: string;
      prospectEmail?: string | null;
      companyName?: string | null;
      inquirySource: InquirySource;
      subject: string;
      printingRequirements: string;
      categoryId?: number | null;
      estimatedQuantity?: number | null;
      expectedCompletionDate?: string | null;
      assignedSalesExecutiveId?: number | null;
      followUpDate?: string | null;
    },
  ): Promise<number> {
    return withTransaction(async (conn) => {
      const inquiryNumber = await allocateNextDocumentNumber(conn, 'inquiry');
      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO customer_inquiries (
           inquiry_number, customer_id, prospect_name, prospect_phone, prospect_email,
           company_name, inquiry_source, subject, printing_requirements, category_id,
           estimated_quantity, expected_completion_date, assigned_sales_executive_id,
           status, follow_up_date, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
        [
          inquiryNumber,
          input.customerId ?? null,
          input.prospectName,
          input.prospectPhone,
          input.prospectEmail || null,
          input.companyName ?? null,
          input.inquirySource,
          input.subject,
          input.printingRequirements,
          input.categoryId ?? null,
          input.estimatedQuantity ?? null,
          input.expectedCompletionDate ?? null,
          input.assignedSalesExecutiveId ?? null,
          input.followUpDate ?? null,
          actorId,
        ],
      );
      return Number(res.insertId);
    });
  }

  async updateInquiry(
    id: number,
    input: {
      customerId?: number | null;
      status?: InquiryStatus;
      assignedSalesExecutiveId?: number | null;
      followUpDate?: string | null;
      subject?: string;
      printingRequirements?: string;
      convertedQuoteId?: number | null;
    },
  ): Promise<void> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_inquiries WHERE id = ? LIMIT 1`,
      [id],
    );
    const existing = rows[0];
    if (!existing) return;

    await executeStatement(
      `UPDATE customer_inquiries
       SET customer_id = ?, status = ?, assigned_sales_executive_id = ?,
           follow_up_date = ?, subject = ?, printing_requirements = ?, converted_quote_id = ?
       WHERE id = ?`,
      [
        input.customerId !== undefined ? input.customerId : existing.customer_id,
        input.status ?? existing.status,
        input.assignedSalesExecutiveId !== undefined
          ? input.assignedSalesExecutiveId
          : existing.assigned_sales_executive_id,
        input.followUpDate !== undefined ? input.followUpDate : existing.follow_up_date,
        input.subject ?? existing.subject,
        input.printingRequirements ?? existing.printing_requirements,
        input.convertedQuoteId !== undefined
          ? input.convertedQuoteId
          : existing.converted_quote_id,
        id,
      ],
    );
  }

  async listCustomerCommunications(customerId: number): Promise<CustomerCommunicationRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT cc.*, c.customer_code, c.display_name AS customer_name, u.full_name AS staff_name
       FROM customer_communications cc
       INNER JOIN customers c ON c.id = cc.customer_id
       LEFT JOIN users u ON u.id = cc.staff_user_id
       WHERE cc.customer_id = ?
       ORDER BY cc.communication_at DESC, cc.id DESC
       LIMIT 100`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerId: Number(r.customer_id),
      customerCode: r.customer_code ? String(r.customer_code) : null,
      customerName: r.customer_name ? String(r.customer_name) : null,
      inquiryId: r.inquiry_id ? Number(r.inquiry_id) : null,
      quoteId: r.quote_id ? Number(r.quote_id) : null,
      orderId: r.order_id ? Number(r.order_id) : null,
      channel: r.channel as CommunicationChannel,
      direction: r.direction as CommunicationDirection,
      subject: String(r.subject),
      summary: String(r.summary),
      communicationAt: iso(r.communication_at),
      followUpRequired: Boolean(r.follow_up_required),
      nextFollowUpAt: isoOrNull(r.next_follow_up_at),
      staffUserId: r.staff_user_id ? Number(r.staff_user_id) : null,
      staffName: r.staff_name ? String(r.staff_name) : null,
      createdAt: iso(r.created_at),
    }));
  }

  async createCommunication(
    actorId: number,
    customerId: number,
    input: {
      inquiryId?: number | null;
      quoteId?: number | null;
      orderId?: number | null;
      channel: CommunicationChannel;
      direction: CommunicationDirection;
      subject: string;
      summary: string;
      communicationAtSql?: string | null;
      followUpRequired: boolean;
      nextFollowUpAtSql?: string | null;
    },
  ): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO customer_communications (
         customer_id, inquiry_id, quote_id, order_id, channel, direction,
         subject, summary, communication_at, follow_up_required, next_follow_up_at, staff_user_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?)`,
      [
        customerId,
        input.inquiryId ?? null,
        input.quoteId ?? null,
        input.orderId ?? null,
        input.channel,
        input.direction,
        input.subject,
        input.summary,
        input.communicationAtSql ?? null,
        input.followUpRequired ? 1 : 0,
        input.nextFollowUpAtSql ?? null,
        actorId,
      ],
    );
    return res.insertId;
  }

  async listFollowUps(
    actor: AuthContextData,
    query: {
      status: 'all' | FollowUpStatus;
      overdueOnly: boolean;
      assignedStaffId?: number;
      customerId?: number;
      page: number;
      limit: number;
    },
  ): Promise<{ items: CustomerFollowUpRecord[]; total: number }> {
    const canViewAll = canActorViewAllCustomers(actor);
    const conditions: string[] = ['1=1'];
    const params: SqlParam[] = [];

    if (!canViewAll) {
      conditions.push('(cf.assigned_staff_id = ? OR cf.created_by = ?)');
      params.push(actor.user.id, actor.user.id);
    } else if (query.assignedStaffId) {
      conditions.push('cf.assigned_staff_id = ?');
      params.push(query.assignedStaffId);
    }

    if (query.customerId) {
      conditions.push('cf.customer_id = ?');
      params.push(query.customerId);
    }
    if (query.status !== 'all') {
      conditions.push('cf.status = ?');
      params.push(query.status);
    }
    if (query.overdueOnly) {
      conditions.push("cf.status = 'pending' AND cf.due_at < UTC_TIMESTAMP()");
    }

    const whereSql = conditions.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM customer_follow_ups cf WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const offset = (query.page - 1) * query.limit;

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         cf.*,
         c.customer_code, c.display_name AS customer_name,
         u.full_name AS assigned_staff_name,
         (cf.status = 'pending' AND cf.due_at < UTC_TIMESTAMP()) AS is_overdue
       FROM customer_follow_ups cf
       INNER JOIN customers c ON c.id = cf.customer_id
       LEFT JOIN users u ON u.id = cf.assigned_staff_id
       WHERE ${whereSql}
       ORDER BY
         CASE WHEN cf.status = 'pending' THEN 0 ELSE 1 END ASC,
         cf.due_at ASC
       LIMIT ? OFFSET ?`,
      [...params, query.limit, offset],
    );

    return {
      total,
      items: rows.map((r) => ({
        id: Number(r.id),
        customerId: Number(r.customer_id),
        customerCode: r.customer_code ? String(r.customer_code) : null,
        customerName: r.customer_name ? String(r.customer_name) : null,
        inquiryId: r.inquiry_id ? Number(r.inquiry_id) : null,
        quoteId: r.quote_id ? Number(r.quote_id) : null,
        orderId: r.order_id ? Number(r.order_id) : null,
        assignedStaffId: Number(r.assigned_staff_id),
        assignedStaffName: r.assigned_staff_name ? String(r.assigned_staff_name) : null,
        title: String(r.title),
        followUpDate: String(r.follow_up_date).slice(0, 10),
        followUpTime: r.follow_up_time ? String(r.follow_up_time) : null,
        dueAt: iso(r.due_at),
        isOverdue: Boolean(r.is_overdue),
        priority: r.priority as FollowUpPriority,
        instructions: r.instructions ? String(r.instructions) : null,
        status: r.status as FollowUpStatus,
        completionNotes: r.completion_notes ? String(r.completion_notes) : null,
        completedAt: isoOrNull(r.completed_at),
        createdAt: iso(r.created_at),
      })),
    };
  }

  async createFollowUp(
    actorId: number,
    input: {
      customerId: number;
      inquiryId?: number | null;
      quoteId?: number | null;
      orderId?: number | null;
      assignedStaffId: number;
      title: string;
      followUpDate: string;
      followUpTime?: string | null;
      dueAtUtcSql: string;
      priority: FollowUpPriority;
      instructions?: string | null;
    },
  ): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO customer_follow_ups (
         customer_id, inquiry_id, quote_id, order_id, assigned_staff_id,
         title, follow_up_date, follow_up_time, due_at, priority, instructions, status, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        input.customerId,
        input.inquiryId ?? null,
        input.quoteId ?? null,
        input.orderId ?? null,
        input.assignedStaffId,
        input.title,
        input.followUpDate,
        input.followUpTime ?? null,
        input.dueAtUtcSql,
        input.priority,
        input.instructions ?? null,
        actorId,
      ],
    );
    return res.insertId;
  }

  async getFollowUpRow(id: number): Promise<RowDataPacket | null> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_follow_ups WHERE id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async completeOrCancelFollowUp(
    actorId: number,
    id: number,
    status: 'completed' | 'cancelled',
    notes: string | null,
  ): Promise<void> {
    await executeStatement(
      `UPDATE customer_follow_ups
       SET status = ?, completion_notes = ?, completed_by = ?, completed_at = NOW()
       WHERE id = ?`,
      [status, notes, actorId, id],
    );
  }

  async listCustomerDocuments(customerId: number): Promise<CustomerDocumentRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         cd.id, cd.document_uuid, cd.customer_id, cd.document_category, cd.title,
         cd.original_filename, cd.mime_type, cd.file_size_bytes, cd.sha256_hash,
         cd.notes, cd.is_archived, cd.uploaded_by, cd.created_at,
         u.full_name AS uploaded_by_name
       FROM customer_documents cd
       LEFT JOIN users u ON u.id = cd.uploaded_by
       WHERE cd.customer_id = ? AND cd.is_archived = 0
       ORDER BY cd.created_at DESC`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      documentUuid: String(r.document_uuid),
      customerId: Number(r.customer_id),
      documentCategory: r.document_category as CustomerDocumentCategory,
      title: String(r.title),
      originalFilename: String(r.original_filename),
      mimeType: String(r.mime_type),
      fileSizeBytes: Number(r.file_size_bytes),
      sha256Hash: String(r.sha256_hash),
      notes: r.notes ? String(r.notes) : null,
      isArchived: Boolean(r.is_archived),
      uploadedBy: r.uploaded_by ? Number(r.uploaded_by) : null,
      uploadedByName: r.uploaded_by_name ? String(r.uploaded_by_name) : null,
      createdAt: iso(r.created_at),
    }));
  }

  async createCustomerDocument(params: {
    documentUuid: string;
    customerId: number;
    documentCategory: CustomerDocumentCategory;
    title: string;
    originalFilename: string;
    storedFilename: string;
    relativePath: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256Hash: string;
    notes: string | null;
    uploadedBy: number;
  }): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO customer_documents (
         document_uuid, customer_id, document_category, title, original_filename,
         stored_filename, relative_path, mime_type, file_size_bytes, sha256_hash,
         notes, is_archived, uploaded_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        params.documentUuid,
        params.customerId,
        params.documentCategory,
        params.title,
        params.originalFilename,
        params.storedFilename,
        params.relativePath,
        params.mimeType,
        params.fileSizeBytes,
        params.sha256Hash,
        params.notes,
        params.uploadedBy,
      ],
    );
    return res.insertId;
  }

  async findCustomerDocumentById(customerId: number, docId: number): Promise<RowDataPacket | null> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_documents WHERE id = ? AND customer_id = ? LIMIT 1`,
      [docId, customerId],
    );
    return rows[0] ?? null;
  }

  async archiveCustomerDocument(actorId: number, customerId: number, docId: number): Promise<boolean> {
    const res = await executeStatement(
      `UPDATE customer_documents SET is_archived = 1, archived_by = ?, archived_at = NOW() WHERE id = ? AND customer_id = ?`,
      [actorId, docId, customerId],
    );
    return res.affectedRows > 0;
  }

  async listServiceIssues(
    actor: AuthContextData,
    query: {
      status: 'all' | ServiceIssueStatus;
      priority: 'all' | FollowUpPriority;
      customerId?: number;
      q: string;
      page: number;
      limit: number;
    },
  ): Promise<{ items: CustomerServiceIssueRecord[]; total: number }> {
    const canViewAll = canActorViewAllCustomers(actor);
    const conditions: string[] = ['1=1'];
    const params: SqlParam[] = [];

    if (!canViewAll) {
      conditions.push(
        '(csi.assigned_staff_id = ? OR csi.created_by = ? OR c.assigned_sales_executive_id = ?)',
      );
      params.push(actor.user.id, actor.user.id, actor.user.id);
    }

    if (query.status !== 'all') {
      conditions.push('csi.status = ?');
      params.push(query.status);
    }
    if (query.priority !== 'all') {
      conditions.push('csi.priority = ?');
      params.push(query.priority);
    }
    if (query.customerId) {
      conditions.push('csi.customer_id = ?');
      params.push(query.customerId);
    }
    if (query.q.trim()) {
      const like = `%${query.q.trim()}%`;
      conditions.push('(csi.issue_number LIKE ? OR csi.subject LIKE ? OR c.display_name LIKE ?)');
      params.push(like, like, like);
    }

    const whereSql = conditions.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total
       FROM customer_service_issues csi
       INNER JOIN customers c ON c.id = csi.customer_id
       WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const offset = (query.page - 1) * query.limit;

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         csi.*,
         c.customer_code, c.display_name AS customer_name,
         o.order_number,
         u1.full_name AS assigned_staff_name,
         u2.full_name AS resolved_by_name
       FROM customer_service_issues csi
       INNER JOIN customers c ON c.id = csi.customer_id
       LEFT JOIN orders o ON o.id = csi.order_id
       LEFT JOIN users u1 ON u1.id = csi.assigned_staff_id
       LEFT JOIN users u2 ON u2.id = csi.resolved_by
       WHERE ${whereSql}
       ORDER BY
         CASE WHEN csi.status IN ('open','in_progress','awaiting_customer') THEN 0 ELSE 1 END ASC,
         FIELD(csi.priority, 'urgent', 'high', 'normal', 'low') ASC,
         csi.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, query.limit, offset],
    );

    return {
      total,
      items: rows.map((r) => ({
        id: Number(r.id),
        issueNumber: String(r.issue_number),
        customerId: Number(r.customer_id),
        customerCode: r.customer_code ? String(r.customer_code) : null,
        customerName: r.customer_name ? String(r.customer_name) : null,
        orderId: r.order_id ? Number(r.order_id) : null,
        orderNumber: r.order_number ? String(r.order_number) : null,
        category: r.category as ServiceIssueCategory,
        subject: String(r.subject),
        description: String(r.description),
        priority: r.priority as FollowUpPriority,
        assignedStaffId: r.assigned_staff_id ? Number(r.assigned_staff_id) : null,
        assignedStaffName: r.assigned_staff_name ? String(r.assigned_staff_name) : null,
        status: r.status as ServiceIssueStatus,
        resolutionNotes: r.resolution_notes ? String(r.resolution_notes) : null,
        resolvedByName: r.resolved_by_name ? String(r.resolved_by_name) : null,
        resolvedAt: isoOrNull(r.resolved_at),
        createdAt: iso(r.created_at),
        updatedAt: iso(r.updated_at),
      })),
    };
  }

  async createServiceIssue(
    actorId: number,
    input: {
      customerId: number;
      orderId?: number | null;
      category: ServiceIssueCategory;
      subject: string;
      description: string;
      priority: FollowUpPriority;
      assignedStaffId?: number | null;
    },
  ): Promise<{ id: number; issueNumber: string }> {
    return withTransaction(async (conn) => {
      const issueNumber = await allocateNextDocumentNumber(conn, 'service_issue');
      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO customer_service_issues (
           issue_number, customer_id, order_id, category, subject, description,
           priority, assigned_staff_id, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
        [
          issueNumber,
          input.customerId,
          input.orderId ?? null,
          input.category,
          input.subject,
          input.description,
          input.priority,
          input.assignedStaffId ?? null,
          actorId,
        ],
      );
      return { id: Number(res.insertId), issueNumber };
    });
  }

  async updateServiceIssue(
    actorId: number,
    id: number,
    input: {
      status?: ServiceIssueStatus;
      priority?: FollowUpPriority;
      assignedStaffId?: number | null;
      resolutionNotes?: string | null;
    },
  ): Promise<boolean> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_service_issues WHERE id = ? LIMIT 1`,
      [id],
    );
    const existing = rows[0];
    if (!existing) return false;

    const nextStatus = input.status ?? existing.status;
    const isResolving = nextStatus === 'resolved' || nextStatus === 'closed';

    await executeStatement(
      `UPDATE customer_service_issues
       SET status = ?, priority = ?, assigned_staff_id = ?, resolution_notes = ?,
           resolved_by = CASE WHEN ? = 1 AND resolved_by IS NULL THEN ? ELSE resolved_by END,
           resolved_at = CASE WHEN ? = 1 AND resolved_at IS NULL THEN NOW() ELSE resolved_at END
       WHERE id = ?`,
      [
        nextStatus,
        input.priority ?? existing.priority,
        input.assignedStaffId !== undefined ? input.assignedStaffId : existing.assigned_staff_id,
        input.resolutionNotes !== undefined ? input.resolutionNotes : existing.resolution_notes,
        isResolving ? 1 : 0,
        actorId,
        isResolving ? 1 : 0,
        id,
      ],
    );
    return true;
  }

  async getCustomerPortalOverviewAndProfile(userId: number) {
    const custRows = await queryRows<RowDataPacket[]>(
      `SELECT
         c.id, c.customer_code, c.customer_type, c.display_name, c.company_name,
         c.contact_person, c.phone, c.alternate_phone, c.whatsapp_number, c.email,
         c.preferred_language, c.preferred_channel, c.tax_bin_tin, c.created_at,
         cc.name_en AS class_name_en, cc.name_bn AS class_name_bn
       FROM customers c
       LEFT JOIN customer_classifications cc ON cc.id = c.classification_id
       WHERE c.user_id = ? AND c.deleted_at IS NULL
       LIMIT 1`,
      [userId],
    );
    const cust = custRows[0] ?? null;
    if (!cust) return null;

    const customerId = Number(cust.id);
    const [ordStats, quoteStats, artStats, notifRows, recentOrders] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS total_orders,
           SUM(CASE WHEN status_key NOT IN ('completed','delivered','cancelled','refunded') THEN 1 ELSE 0 END) AS active_orders
         FROM orders WHERE customer_id = ?`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS total_quotes,
           SUM(CASE WHEN status = 'quoted' THEN 1 ELSE 0 END) AS pending_decision_quotes
         FROM custom_quotes WHERE customer_id = ?`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS total_artwork,
           SUM(CASE WHEN current_stage_key = 'proof_submitted' THEN 1 ELSE 0 END) AS awaiting_approval_artwork
         FROM design_requests WHERE customer_id = ?`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS unread_cnt FROM notifications WHERE recipient_user_id = ? AND is_read = 0`,
        [userId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT o.id, o.order_number, o.tracking_id, o.status_key, o.total_amount, o.created_at, os.name_en, os.name_bn
         FROM orders o LEFT JOIN order_statuses os ON os.status_key = o.status_key
         WHERE o.customer_id = ? ORDER BY o.created_at DESC LIMIT 5`,
        [customerId],
      ),
    ]);

    return {
      profile: {
        customerId,
        customerCode: String(cust.customer_code),
        customerType: String(cust.customer_type),
        classificationNameEn: cust.class_name_en ? String(cust.class_name_en) : null,
        classificationNameBn: cust.class_name_bn ? String(cust.class_name_bn) : null,
        displayName: String(cust.display_name),
        companyName: cust.company_name ? String(cust.company_name) : null,
        contactPerson: cust.contact_person ? String(cust.contact_person) : null,
        phone: String(cust.phone),
        alternatePhone: cust.alternate_phone ? String(cust.alternate_phone) : null,
        whatsappNumber: cust.whatsapp_number ? String(cust.whatsapp_number) : null,
        email: cust.email ? String(cust.email) : null,
        preferredLanguage: String(cust.preferred_language || 'en'),
        preferredChannel: String(cust.preferred_channel || 'phone'),
        taxBinTin: cust.tax_bin_tin ? String(cust.tax_bin_tin) : null,
        memberSince: iso(cust.created_at),
      },
      summary: {
        totalOrders: Number(ordStats[0]?.total_orders ?? 0),
        activeOrders: Number(ordStats[0]?.active_orders ?? 0),
        totalQuotes: Number(quoteStats[0]?.total_quotes ?? 0),
        pendingDecisionQuotes: Number(quoteStats[0]?.pending_decision_quotes ?? 0),
        totalArtwork: Number(artStats[0]?.total_artwork ?? 0),
        awaitingApprovalArtwork: Number(artStats[0]?.awaiting_approval_artwork ?? 0),
        unreadNotifications: Number(notifRows[0]?.unread_cnt ?? 0),
      },
      recentOrders: recentOrders.map((r) => ({
        id: Number(r.id),
        orderNumber: String(r.order_number),
        trackingId: String(r.tracking_id),
        statusKey: String(r.status_key),
        statusNameEn: String(r.name_en ?? r.status_key),
        statusNameBn: String(r.name_bn ?? r.status_key),
        totalAmount: Number(r.total_amount),
        createdAt: iso(r.created_at),
      })),
    };
  }

  async updateOwnPortalProfile(
    userId: number,
    input: {
      displayName?: string;
      companyName?: string | null;
      contactPerson?: string | null;
      phone?: string;
      alternatePhone?: string | null;
      whatsappNumber?: string | null;
      preferredLanguage?: 'en' | 'bn';
      preferredChannel?: 'phone' | 'whatsapp' | 'email' | 'in_person' | 'portal';
      taxBinTin?: string | null;
    },
  ): Promise<boolean> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customers WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
      [userId],
    );
    const existing = rows[0];
    if (!existing) return false;

    await executeStatement(
      `UPDATE customers
       SET display_name = ?, company_name = ?, contact_person = ?, phone = ?,
           alternate_phone = ?, whatsapp_number = ?, preferred_language = ?,
           preferred_channel = ?, tax_bin_tin = ?, updated_by = ?
       WHERE id = ?`,
      [
        input.displayName ?? existing.display_name,
        input.companyName !== undefined ? input.companyName : existing.company_name,
        input.contactPerson !== undefined ? input.contactPerson : existing.contact_person,
        input.phone ?? existing.phone,
        input.alternatePhone !== undefined ? input.alternatePhone : existing.alternate_phone,
        input.whatsappNumber !== undefined ? input.whatsappNumber : existing.whatsapp_number,
        input.preferredLanguage ?? existing.preferred_language,
        input.preferredChannel ?? existing.preferred_channel,
        input.taxBinTin !== undefined ? input.taxBinTin : existing.tax_bin_tin,
        userId,
        Number(existing.id),
      ],
    );

    if (input.displayName || input.phone || input.preferredLanguage) {
      await executeStatement(
        `UPDATE users
         SET full_name = COALESCE(?, full_name),
             phone = COALESCE(?, phone),
             preferred_language = COALESCE(?, preferred_language)
         WHERE id = ?`,
        [
          input.displayName ?? null,
          input.phone ?? null,
          input.preferredLanguage ?? null,
          userId,
        ],
      );
    }

    await customersRepository.writeAuditLog(null, {
      actorUserId: userId,
      actionType: 'CUSTOMER_SELF_PROFILE_UPDATED',
      entityType: 'customers',
      entityId: Number(existing.id),
      summary: `Customer updated portal contact/language preferences`,
      newValues: input,
      ipAddress: 'portal',
      userAgent: 'customer-portal',
    });

    return true;
  }
}

export const crmRepository = new CrmRepository();
