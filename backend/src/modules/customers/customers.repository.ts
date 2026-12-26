import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  executeWithConnection,
  queryRows,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import { redactSensitiveData } from '../../utils/password.js';
import { canActorViewAllCustomers, evaluateCreditControlReadiness } from './customers.pure.js';
import { evaluateAuthoritativeCustomerCredit } from '../accounting/accounting.pure.js';
import type { AuthContextData } from '../auth/auth.types.js';
import type {
  CreditStatus,
  CustomerAddressRecord,
  CustomerClassificationRecord,
  CustomerContactRecord,
  CustomerDetailRecord,
  CustomerListItem,
  CustomerNoteRecord,
  CustomerSource,
  CustomerSpecialPricingRecord,
  CustomerStatus,
  CustomerType,
  PaymentTermType,
  PreferredChannel,
  PreferredLanguage,
  UnifiedTimelineEntry,
} from './customers.types.js';

function parseJson<T>(raw: unknown, fallback: T): T {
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

function isoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const str = String(val).trim();
  if (!str) return null;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? str : d.toISOString();
}

export class CustomersRepository {
  async writeAuditLog(
    conn: PoolConnection | null,
    params: {
      actorUserId: number;
      actionType: string;
      entityType: string;
      entityId: string | number;
      summary: string;
      oldValues?: unknown;
      newValues?: unknown;
      ipAddress: string;
      userAgent: string;
    },
  ): Promise<void> {
    const sql = `INSERT INTO system_audit_logs (
       actor_user_id, module_key, action_type, entity_type, entity_id,
       summary, old_values_json, new_values_json, ip_address, user_agent
     ) VALUES (?, 'customer_management', ?, ?, ?, ?, ?, ?, ?, ?)`;
    const args: SqlParam[] = [
      params.actorUserId,
      params.actionType,
      params.entityType,
      String(params.entityId),
      params.summary,
      params.oldValues ? JSON.stringify(redactSensitiveData(params.oldValues)) : null,
      params.newValues ? JSON.stringify(redactSensitiveData(params.newValues)) : null,
      params.ipAddress,
      params.userAgent.slice(0, 500),
    ];
    if (conn) {
      await executeWithConnection(conn, sql, args).catch(() => undefined);
    } else {
      await executeStatement(sql, args).catch(() => undefined);
    }
  }

  async listClassifications(includeInactive = true): Promise<CustomerClassificationRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_classifications
       ${includeInactive ? '' : 'WHERE is_active = 1'}
       ORDER BY sort_order ASC, id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      classificationKey: String(r.classification_key),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      descriptionEn: r.description_en ? String(r.description_en) : null,
      descriptionBn: r.description_bn ? String(r.description_bn) : null,
      baseType: r.base_type as CustomerType,
      isSystem: Boolean(r.is_system),
      isActive: Boolean(r.is_active),
      sortOrder: Number(r.sort_order ?? 0),
    }));
  }

  async createClassification(input: {
    classificationKey: string;
    nameEn: string;
    nameBn: string;
    descriptionEn?: string | null;
    descriptionBn?: string | null;
    baseType: CustomerType;
    sortOrder: number;
    isActive: boolean;
  }): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO customer_classifications (
         classification_key, name_en, name_bn, description_en, description_bn,
         base_type, is_system, is_active, sort_order
       ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        input.classificationKey,
        input.nameEn,
        input.nameBn,
        input.descriptionEn ?? null,
        input.descriptionBn ?? null,
        input.baseType,
        input.isActive ? 1 : 0,
        input.sortOrder,
      ],
    );
    return res.insertId;
  }

  async updateClassification(
    id: number,
    input: Partial<{
      nameEn: string;
      nameBn: string;
      descriptionEn: string | null;
      descriptionBn: string | null;
      baseType: CustomerType;
      sortOrder: number;
      isActive: boolean;
    }>,
  ): Promise<boolean> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_classifications WHERE id = ? LIMIT 1`,
      [id],
    );
    const existing = rows[0];
    if (!existing) return false;

    await executeStatement(
      `UPDATE customer_classifications
       SET name_en = ?, name_bn = ?, description_en = ?, description_bn = ?,
           base_type = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        input.nameEn ?? existing.name_en,
        input.nameBn ?? existing.name_bn,
        input.descriptionEn !== undefined ? input.descriptionEn : existing.description_en,
        input.descriptionBn !== undefined ? input.descriptionBn : existing.description_bn,
        input.baseType ?? existing.base_type,
        input.sortOrder ?? existing.sort_order,
        input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
        id,
      ],
    );
    return true;
  }

  async listSalesExecutives(): Promise<Array<{ id: number; fullName: string; email: string }>> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT DISTINCT u.id, u.full_name, u.email
       FROM users u
       INNER JOIN role_user ur ON ur.user_id = u.id
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE u.deleted_at IS NULL
         AND u.status = 'active'
         AND r.role_key IN ('super_admin', 'admin', 'manager', 'sales_executive')
       ORDER BY u.full_name ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      fullName: String(r.full_name),
      email: String(r.email),
    }));
  }

  async listCustomers(
    actor: AuthContextData,
    query: {
      q: string;
      customerType: 'all' | 'individual' | 'business';
      classificationId?: number;
      customerGroupId?: number;
      status: 'all' | CustomerStatus;
      assignedSalesExecutiveId?: number;
      regFrom?: string;
      regTo?: string;
      sortBy: 'created_at' | 'display_name' | 'customer_code' | 'orders_count' | 'last_order_at';
      sortDir: 'asc' | 'desc';
      page: number;
      limit: number;
    },
  ): Promise<{ items: CustomerListItem[]; total: number }> {
    const canViewAll = canActorViewAllCustomers(actor);
    const canViewFinancial =
      actor.roles.includes('super_admin') || actor.permissions.includes('customers.view_financial');

    const conditions: string[] = ['c.deleted_at IS NULL'];
    const params: SqlParam[] = [];

    if (!canViewAll) {
      conditions.push('(c.assigned_sales_executive_id = ? OR c.created_by = ?)');
      params.push(actor.user.id, actor.user.id);
    }

    if (query.q.trim()) {
      const like = `%${query.q.trim()}%`;
      conditions.push(
        `(c.customer_code LIKE ? OR c.display_name LIKE ? OR c.company_name LIKE ? OR c.contact_person LIKE ? OR c.phone LIKE ? OR c.whatsapp_number LIKE ? OR c.email LIKE ?)`,
      );
      params.push(like, like, like, like, like, like, like);
    }

    if (query.customerType !== 'all') {
      conditions.push('c.customer_type = ?');
      params.push(query.customerType);
    }
    if (query.classificationId) {
      conditions.push('c.classification_id = ?');
      params.push(query.classificationId);
    }
    if (query.customerGroupId) {
      conditions.push('c.customer_group_id = ?');
      params.push(query.customerGroupId);
    }
    if (query.status !== 'all') {
      conditions.push('c.status = ?');
      params.push(query.status);
    } else {
      conditions.push("c.status != 'archived'");
    }

    if (query.assignedSalesExecutiveId && canViewAll) {
      conditions.push('c.assigned_sales_executive_id = ?');
      params.push(query.assignedSalesExecutiveId);
    }

    if (query.regFrom) {
      conditions.push('DATE(CONVERT_TZ(c.created_at, "+00:00", "+06:00")) >= ?');
      params.push(query.regFrom);
    }
    if (query.regTo) {
      conditions.push('DATE(CONVERT_TZ(c.created_at, "+00:00", "+06:00")) <= ?');
      params.push(query.regTo);
    }

    const whereSql = conditions.join(' AND ');

    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM customers c WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);

    const dir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    let orderCol: string;
    switch (query.sortBy) {
      case 'display_name':
        orderCol = `c.display_name ${dir}, c.id DESC`;
        break;
      case 'customer_code':
        orderCol = `c.customer_code ${dir}, c.id DESC`;
        break;
      case 'orders_count':
        orderCol = `orders_count ${dir}, c.id DESC`;
        break;
      case 'last_order_at':
        orderCol = `last_order_at ${dir}, c.id DESC`;
        break;
      default:
        orderCol = `c.created_at ${dir}, c.id DESC`;
    }

    const offset = (query.page - 1) * query.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         c.id, c.customer_code, c.user_id, c.customer_type, c.classification_id,
         c.customer_group_id, c.display_name, c.company_name, c.contact_person,
         c.phone, c.whatsapp_number, c.email, c.status, c.customer_source,
         c.assigned_sales_executive_id, c.payment_term_type, c.credit_status,
         c.credit_limit, c.created_at,
         u.email AS linked_user_email,
         cc.classification_key, cc.name_en AS class_name_en, cc.name_bn AS class_name_bn,
         cg.name_en AS group_name_en, cg.name_bn AS group_name_bn,
         se.full_name AS sales_exec_name,
         (SELECT ca.district FROM customer_addresses ca WHERE ca.customer_id = c.id AND ca.is_archived = 0 ORDER BY ca.is_default DESC, ca.id ASC LIMIT 1) AS primary_district,
         COALESCE(ord.orders_count, 0) AS orders_count,
         COALESCE(ord.total_order_value, 0) AS total_order_value,
         COALESCE(ord.unpaid_order_amount, 0) AS unpaid_order_amount,
         ord.last_order_at
       FROM customers c
       LEFT JOIN users u ON u.id = c.user_id
       LEFT JOIN customer_classifications cc ON cc.id = c.classification_id
       LEFT JOIN customer_groups cg ON cg.id = c.customer_group_id
       LEFT JOIN users se ON se.id = c.assigned_sales_executive_id
       LEFT JOIN (
         SELECT
           customer_id,
           COUNT(*) AS orders_count,
           SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') THEN total_amount ELSE 0 END) AS total_order_value,
           SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') AND due_amount > 0 THEN due_amount ELSE 0 END) AS unpaid_order_amount,
           MAX(created_at) AS last_order_at
         FROM orders
         GROUP BY customer_id
       ) ord ON ord.customer_id = c.id
       WHERE ${whereSql}
       ORDER BY ${orderCol}
       LIMIT ? OFFSET ?`,
      [...params, query.limit, offset],
    );

    const items: CustomerListItem[] = rows.map((r) => ({
      id: Number(r.id),
      customerCode: String(r.customer_code),
      userId: r.user_id ? Number(r.user_id) : null,
      linkedUserEmail: r.linked_user_email ? String(r.linked_user_email) : null,
      customerType: r.customer_type as CustomerType,
      classificationId: r.classification_id ? Number(r.classification_id) : null,
      classificationKey: r.classification_key ? String(r.classification_key) : null,
      classificationNameEn: r.class_name_en ? String(r.class_name_en) : null,
      classificationNameBn: r.class_name_bn ? String(r.class_name_bn) : null,
      customerGroupId: r.customer_group_id ? Number(r.customer_group_id) : null,
      customerGroupNameEn: r.group_name_en ? String(r.group_name_en) : null,
      customerGroupNameBn: r.group_name_bn ? String(r.group_name_bn) : null,
      displayName: String(r.display_name),
      companyName: r.company_name ? String(r.company_name) : null,
      contactPerson: r.contact_person ? String(r.contact_person) : null,
      phone: String(r.phone),
      whatsappNumber: r.whatsapp_number ? String(r.whatsapp_number) : null,
      email: r.email ? String(r.email) : null,
      status: r.status as CustomerStatus,
      customerSource: (r.customer_source || 'website') as CustomerSource,
      assignedSalesExecutiveId: r.assigned_sales_executive_id
        ? Number(r.assigned_sales_executive_id)
        : null,
      assignedSalesExecutiveName: r.sales_exec_name ? String(r.sales_exec_name) : null,
      paymentTermType: (r.payment_term_type || 'advance_required') as PaymentTermType,
      creditStatus: (r.credit_status || 'not_applicable') as CreditStatus,
      creditLimit: canViewFinancial ? Number(r.credit_limit ?? 0) : 0,
      ordersCount: Number(r.orders_count ?? 0),
      totalOrderValue: canViewFinancial ? Number(r.total_order_value ?? 0) : null,
      unpaidOrderAmount: canViewFinancial ? Number(r.unpaid_order_amount ?? 0) : null,
      lastOrderAt: isoOrNull(r.last_order_at),
      primaryDistrict: r.primary_district ? String(r.primary_district) : null,
      createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
    }));

    return { items, total };
  }

  async findDuplicateCandidatesRaw(excludeCustomerId?: number): Promise<
    Array<{
      id: number;
      customerCode: string;
      displayName: string;
      companyName: string | null;
      phone: string;
      whatsappNumber: string | null;
      email: string | null;
      status: CustomerStatus;
    }>
  > {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, customer_code, display_name, company_name, phone, whatsapp_number, email, status
       FROM customers
       WHERE deleted_at IS NULL ${excludeCustomerId ? 'AND id != ?' : ''}`,
      excludeCustomerId ? [excludeCustomerId] : [],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerCode: String(r.customer_code),
      displayName: String(r.display_name),
      companyName: r.company_name ? String(r.company_name) : null,
      phone: String(r.phone),
      whatsappNumber: r.whatsapp_number ? String(r.whatsapp_number) : null,
      email: r.email ? String(r.email) : null,
      status: r.status as CustomerStatus,
    }));
  }

  async createCustomer(
    actor: AuthContextData,
    input: {
      customerType: CustomerType;
      classificationId?: number | null;
      customerGroupId?: number | null;
      displayName: string;
      companyName?: string | null;
      contactPerson?: string | null;
      department?: string | null;
      designation?: string | null;
      customerSource: CustomerSource;
      assignedSalesExecutiveId?: number | null;
      phone: string;
      alternatePhone?: string | null;
      whatsappNumber?: string | null;
      email?: string | null;
      preferredLanguage: PreferredLanguage;
      preferredChannel: PreferredChannel;
      taxBinTin?: string | null;
      businessRegistrationNo?: string | null;
      requiresPoReference: boolean;
      paymentTermType: PaymentTermType;
      paymentDueDays: number;
      paymentConditions?: string | null;
      printingPreferences?: Record<string, unknown>;
      internalNotesSummary?: string | null;
      address?: {
        addressType: 'billing' | 'shipping' | 'both';
        label: string;
        recipientName: string;
        recipientPhone: string;
        addressLine1: string;
        addressLine2?: string | null;
        division?: string | null;
        areaThana?: string | null;
        district: string;
        postalCode?: string | null;
      } | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<number> {
    return withTransaction(async (conn) => {
      const code = await allocateNextDocumentNumber(conn, 'customer');
      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO customers (
           customer_code, customer_type, classification_id, customer_group_id,
           display_name, company_name, contact_person, department, designation,
           customer_source, assigned_sales_executive_id, phone, alternate_phone,
           whatsapp_number, email, preferred_language, preferred_channel,
           tax_bin_tin, business_registration_no, requires_po_reference,
           payment_term_type, payment_due_days, payment_conditions,
           printing_preferences_json, internal_notes_summary, status, created_by, updated_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [
          code,
          input.customerType,
          input.classificationId ?? null,
          input.customerGroupId ?? null,
          input.displayName,
          input.companyName ?? null,
          input.contactPerson ?? null,
          input.department ?? null,
          input.designation ?? null,
          input.customerSource,
          input.assignedSalesExecutiveId ?? null,
          input.phone,
          input.alternatePhone ?? null,
          input.whatsappNumber ?? null,
          input.email || null,
          input.preferredLanguage,
          input.preferredChannel,
          input.taxBinTin ?? null,
          input.businessRegistrationNo ?? null,
          input.requiresPoReference ? 1 : 0,
          input.paymentTermType,
          input.paymentDueDays,
          input.paymentConditions ?? null,
          input.printingPreferences ? JSON.stringify(input.printingPreferences) : null,
          input.internalNotesSummary ?? null,
          actor.user.id,
          actor.user.id,
        ],
      );

      const customerId = Number(res.insertId);

      if (input.assignedSalesExecutiveId) {
        await conn.execute(
          `INSERT INTO customer_assignment_history (
             customer_id, previous_sales_executive_id, new_sales_executive_id, assigned_by, assignment_reason
           ) VALUES (?, NULL, ?, ?, 'Initial assignment on creation')`,
          [customerId, input.assignedSalesExecutiveId, actor.user.id],
        );
      }

      if (input.address) {
        await conn.execute(
          `INSERT INTO customer_addresses (
             customer_id, address_type, label, recipient_name, recipient_phone,
             address_line_1, address_line_2, division, area_thana, district, postal_code,
             country, is_default, is_default_billing, is_default_delivery
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Bangladesh', 1, ?, ?)`,
          [
            customerId,
            input.address.addressType,
            input.address.label,
            input.address.recipientName,
            input.address.recipientPhone,
            input.address.addressLine1,
            input.address.addressLine2 ?? null,
            input.address.division ?? null,
            input.address.areaThana ?? null,
            input.address.district,
            input.address.postalCode ?? null,
            input.address.addressType !== 'shipping' ? 1 : 0,
            input.address.addressType !== 'billing' ? 1 : 0,
          ],
        );
      }

      await this.writeAuditLog(conn, {
        actorUserId: actor.user.id,
        actionType: 'CUSTOMER_CREATED',
        entityType: 'customers',
        entityId: customerId,
        summary: `Created customer ${code} (${input.displayName})`,
        newValues: { customerCode: code, displayName: input.displayName, customerType: input.customerType },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return customerId;
    });
  }

  async getCustomerCoreRow(customerId: number, conn?: PoolConnection): Promise<RowDataPacket | null> {
    const sql = `SELECT
        c.*,
        u.full_name AS linked_full_name, u.email AS linked_email, u.status AS linked_user_status, u.email_verified_at AS linked_email_verified_at,
        cc.classification_key, cc.name_en AS class_name_en, cc.name_bn AS class_name_bn,
        cg.name_en AS group_name_en, cg.name_bn AS group_name_bn,
        se.full_name AS sales_exec_name
      FROM customers c
      LEFT JOIN users u ON u.id = c.user_id
      LEFT JOIN customer_classifications cc ON cc.id = c.classification_id
      LEFT JOIN customer_groups cg ON cg.id = c.customer_group_id
      LEFT JOIN users se ON se.id = c.assigned_sales_executive_id
      WHERE c.id = ? AND c.deleted_at IS NULL
      LIMIT 1`;
    const rows = conn
      ? (await conn.execute<RowDataPacket[]>(sql, [customerId]))[0]
      : await queryRows<RowDataPacket[]>(sql, [customerId]);
    return rows[0] ?? null;
  }

  async getCustomerDetail(
    actor: AuthContextData,
    customerId: number,
  ): Promise<CustomerDetailRecord | null> {
    const row = await this.getCustomerCoreRow(customerId);
    if (!row) return null;

    const canViewFinancial =
      actor.roles.includes('super_admin') || actor.permissions.includes('customers.view_financial');

    const [ordRows, quoteRows, artRows, issueRows, fuRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS orders_count,
           SUM(CASE WHEN status_key NOT IN ('completed','delivered','cancelled','refunded') THEN 1 ELSE 0 END) AS active_orders_count,
           SUM(CASE WHEN status_key IN ('completed','delivered') THEN 1 ELSE 0 END) AS completed_orders_count,
           SUM(CASE WHEN status_key = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_orders_count,
           COALESCE(SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') THEN total_amount ELSE 0 END), 0) AS total_order_value,
           COALESCE(SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') THEN paid_amount ELSE 0 END), 0) AS verified_paid_amount,
           COALESCE(SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') AND due_amount > 0 THEN due_amount ELSE 0 END), 0) AS unpaid_order_amount,
           MAX(created_at) AS last_order_at
         FROM orders
         WHERE customer_id = ?`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM custom_quotes WHERE customer_id = ?`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM design_requests WHERE customer_id = ?`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM customer_service_issues WHERE customer_id = ? AND status IN ('open','in_progress','awaiting_customer')`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM customer_follow_ups WHERE customer_id = ? AND status = 'pending'`,
        [customerId],
      ),
    ]);

    const ord = ordRows[0] ?? {};
    const unpaidTotal = Number(ord.unpaid_order_amount ?? 0);
    const creditEligible = Boolean(row.credit_eligible);
    const creditStatus = (row.credit_status || 'not_applicable') as CreditStatus;
    const creditLimit = Number(row.credit_limit ?? 0);

    let ledgerCreditEvaluation: CustomerDetailRecord['ledgerCreditEvaluation'] = null;
    if (canViewFinancial) {
      const [[ledgerBalRow], [advRow], [unbilledRow]] = await Promise.all([
        queryRows<RowDataPacket[]>(
          `SELECT COALESCE(SUM(debit_amount - credit_amount), 0) AS bal
           FROM customer_ledgers WHERE customer_id = ?`,
          [customerId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT COALESCE(SUM(unallocated_amount), 0) AS unalloc
           FROM payments WHERE customer_id = ? AND status IN ('verified', 'completed')`,
          [customerId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT COALESCE(SUM(o.total_amount), 0) AS unbilled
           FROM orders o
           LEFT JOIN sales_invoices si ON si.order_id = o.id AND si.invoice_type = 'sales' AND si.status NOT IN ('cancelled','void')
           WHERE o.customer_id = ?
             AND o.order_status NOT IN ('cancelled','refunded','draft','pending_review')
             AND si.id IS NULL`,
          [customerId],
        ),
      ]);
      ledgerCreditEvaluation = evaluateAuthoritativeCustomerCredit({
        creditEligible,
        creditStatus,
        creditLimit,
        ledgerReceivableBalance: Number(ledgerBalRow?.bal ?? 0),
        customerAdvanceCredit: Number(advRow?.unalloc ?? 0),
        unbilledConfirmedOrders: Number(unbilledRow?.unbilled ?? 0),
      });
    }

    return {
      id: Number(row.id),
      customerCode: String(row.customer_code),
      userId: row.user_id ? Number(row.user_id) : null,
      linkedAccount: row.user_id
        ? {
            userId: Number(row.user_id),
            fullName: String(row.linked_full_name ?? ''),
            email: String(row.linked_email ?? ''),
            status: String(row.linked_user_status ?? 'active'),
            emailVerifiedAt: isoOrNull(row.linked_email_verified_at),
          }
        : null,
      customerType: row.customer_type as CustomerType,
      classificationId: row.classification_id ? Number(row.classification_id) : null,
      classificationKey: row.classification_key ? String(row.classification_key) : null,
      classificationNameEn: row.class_name_en ? String(row.class_name_en) : null,
      classificationNameBn: row.class_name_bn ? String(row.class_name_bn) : null,
      customerGroupId: row.customer_group_id ? Number(row.customer_group_id) : null,
      customerGroupNameEn: row.group_name_en ? String(row.group_name_en) : null,
      customerGroupNameBn: row.group_name_bn ? String(row.group_name_bn) : null,
      displayName: String(row.display_name),
      companyName: row.company_name ? String(row.company_name) : null,
      contactPerson: row.contact_person ? String(row.contact_person) : null,
      department: row.department ? String(row.department) : null,
      designation: row.designation ? String(row.designation) : null,
      customerSource: (row.customer_source || 'website') as CustomerSource,
      assignedSalesExecutiveId: row.assigned_sales_executive_id
        ? Number(row.assigned_sales_executive_id)
        : null,
      assignedSalesExecutiveName: row.sales_exec_name ? String(row.sales_exec_name) : null,
      phone: String(row.phone),
      alternatePhone: row.alternate_phone ? String(row.alternate_phone) : null,
      whatsappNumber: row.whatsapp_number ? String(row.whatsapp_number) : null,
      email: row.email ? String(row.email) : null,
      preferredLanguage: (row.preferred_language || 'en') as PreferredLanguage,
      preferredChannel: (row.preferred_channel || 'phone') as PreferredChannel,
      taxBinTin: row.tax_bin_tin ? String(row.tax_bin_tin) : null,
      businessRegistrationNo: row.business_registration_no
        ? String(row.business_registration_no)
        : null,
      requiresPoReference: Boolean(row.requires_po_reference),
      paymentTermType: (row.payment_term_type || 'advance_required') as PaymentTermType,
      paymentDueDays: Number(row.payment_due_days ?? 0),
      paymentConditions: row.payment_conditions ? String(row.payment_conditions) : null,
      creditEligible,
      creditLimit: canViewFinancial ? creditLimit : 0,
      creditStatus,
      creditApprovalReference: row.credit_approval_reference
        ? String(row.credit_approval_reference)
        : null,
      creditApprovedAt: isoOrNull(row.credit_approved_at),
      creditRestrictionReason: row.credit_restriction_reason
        ? String(row.credit_restriction_reason)
        : null,
      printingPreferences: parseJson<Record<string, unknown>>(row.printing_preferences_json, {}),
      internalNotesSummary: row.internal_notes_summary ? String(row.internal_notes_summary) : null,
      status: row.status as CustomerStatus,
      statusReason: row.status_reason ? String(row.status_reason) : null,
      archivedAt: isoOrNull(row.archived_at),
      createdAt: isoOrNull(row.created_at) ?? new Date().toISOString(),
      updatedAt: isoOrNull(row.updated_at) ?? new Date().toISOString(),
      creditAssessment: canViewFinancial
        ? evaluateCreditControlReadiness({
            creditEligible,
            creditStatus,
            creditLimit,
            operationalUnpaidOrdersTotal: unpaidTotal,
          })
        : null,
      ledgerCreditEvaluation,
      summary: {
        ordersCount: Number(ord.orders_count ?? 0),
        activeOrdersCount: Number(ord.active_orders_count ?? 0),
        completedOrdersCount: Number(ord.completed_orders_count ?? 0),
        cancelledOrdersCount: Number(ord.cancelled_orders_count ?? 0),
        quotationsCount: Number(quoteRows[0]?.cnt ?? 0),
        artworkRequestsCount: Number(artRows[0]?.cnt ?? 0),
        openServiceIssuesCount: Number(issueRows[0]?.cnt ?? 0),
        pendingFollowUpsCount: Number(fuRows[0]?.cnt ?? 0),
        totalOrderValue: canViewFinancial ? Number(ord.total_order_value ?? 0) : null,
        verifiedPaidAmount: canViewFinancial ? Number(ord.verified_paid_amount ?? 0) : null,
        unpaidOrderAmount: canViewFinancial ? unpaidTotal : null,
        lastOrderAt: isoOrNull(ord.last_order_at),
      },
    };
  }

  async updateCustomer(
    actor: AuthContextData,
    customerId: number,
    input: Partial<{
      customerType: CustomerType;
      classificationId: number | null;
      customerGroupId: number | null;
      displayName: string;
      companyName: string | null;
      contactPerson: string | null;
      department: string | null;
      designation: string | null;
      customerSource: CustomerSource;
      phone: string;
      alternatePhone: string | null;
      whatsappNumber: string | null;
      email: string | null;
      preferredLanguage: PreferredLanguage;
      preferredChannel: PreferredChannel;
      taxBinTin: string | null;
      businessRegistrationNo: string | null;
      requiresPoReference: boolean;
      printingPreferences: Record<string, unknown>;
      internalNotesSummary: string | null;
      status: 'active' | 'inactive' | 'restricted' | 'blocked';
      statusReason: string | null;
    }>,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      const existing = await this.getCustomerCoreRow(customerId, conn);
      if (!existing) return;

      await conn.execute(
        `UPDATE customers
         SET customer_type = ?, classification_id = ?, customer_group_id = ?,
             display_name = ?, company_name = ?, contact_person = ?, department = ?, designation = ?,
             customer_source = ?, phone = ?, alternate_phone = ?, whatsapp_number = ?, email = ?,
             preferred_language = ?, preferred_channel = ?, tax_bin_tin = ?, business_registration_no = ?,
             requires_po_reference = ?, printing_preferences_json = ?, internal_notes_summary = ?,
             status = ?, status_reason = ?, updated_by = ?
         WHERE id = ?`,
        [
          input.customerType ?? existing.customer_type,
          input.classificationId !== undefined ? input.classificationId : existing.classification_id,
          input.customerGroupId !== undefined ? input.customerGroupId : existing.customer_group_id,
          input.displayName ?? existing.display_name,
          input.companyName !== undefined ? input.companyName : existing.company_name,
          input.contactPerson !== undefined ? input.contactPerson : existing.contact_person,
          input.department !== undefined ? input.department : existing.department,
          input.designation !== undefined ? input.designation : existing.designation,
          input.customerSource ?? existing.customer_source,
          input.phone ?? existing.phone,
          input.alternatePhone !== undefined ? input.alternatePhone : existing.alternate_phone,
          input.whatsappNumber !== undefined ? input.whatsappNumber : existing.whatsapp_number,
          input.email !== undefined ? input.email || null : existing.email,
          input.preferredLanguage ?? existing.preferred_language,
          input.preferredChannel ?? existing.preferred_channel,
          input.taxBinTin !== undefined ? input.taxBinTin : existing.tax_bin_tin,
          input.businessRegistrationNo !== undefined
            ? input.businessRegistrationNo
            : existing.business_registration_no,
          input.requiresPoReference !== undefined
            ? input.requiresPoReference ? 1 : 0
            : existing.requires_po_reference,
          input.printingPreferences !== undefined
            ? JSON.stringify(input.printingPreferences)
            : existing.printing_preferences_json,
          input.internalNotesSummary !== undefined
            ? input.internalNotesSummary
            : existing.internal_notes_summary,
          input.status ?? existing.status,
          input.statusReason !== undefined ? input.statusReason : existing.status_reason,
          actor.user.id,
          customerId,
        ],
      );

      await this.writeAuditLog(conn, {
        actorUserId: actor.user.id,
        actionType: 'CUSTOMER_UPDATED',
        entityType: 'customers',
        entityId: customerId,
        summary: `Updated profile for ${existing.customer_code}`,
        oldValues: { status: existing.status, customerGroupId: existing.customer_group_id },
        newValues: input,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });
  }

  async setCustomerArchiveState(
    actor: AuthContextData,
    customerId: number,
    archive: boolean,
    reason: string | null,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      if (archive) {
        await conn.execute(
          `UPDATE customers
           SET status = 'archived', status_reason = ?, archived_at = NOW(), archived_by = ?, updated_by = ?
           WHERE id = ?`,
          [reason, actor.user.id, actor.user.id, customerId],
        );
      } else {
        await conn.execute(
          `UPDATE customers
           SET status = 'active', status_reason = ?, archived_at = NULL, archived_by = NULL, updated_by = ?
           WHERE id = ?`,
          [reason || 'Restored from archive', actor.user.id, customerId],
        );
      }

      await this.writeAuditLog(conn, {
        actorUserId: actor.user.id,
        actionType: archive ? 'CUSTOMER_ARCHIVED' : 'CUSTOMER_RESTORED',
        entityType: 'customers',
        entityId: customerId,
        summary: `${archive ? 'Archived' : 'Restored'} customer #${customerId}${reason ? `: ${reason}` : ''}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });
  }

  async assignSalesExecutive(
    actor: AuthContextData,
    customerId: number,
    salesExecutiveId: number | null,
    reason: string | null,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      const existing = await this.getCustomerCoreRow(customerId, conn);
      if (!existing) return;
      const previousId = existing.assigned_sales_executive_id
        ? Number(existing.assigned_sales_executive_id)
        : null;

      await conn.execute(
        `UPDATE customers SET assigned_sales_executive_id = ?, updated_by = ? WHERE id = ?`,
        [salesExecutiveId, actor.user.id, customerId],
      );

      await conn.execute(
        `INSERT INTO customer_assignment_history (
           customer_id, previous_sales_executive_id, new_sales_executive_id, assigned_by, assignment_reason
         ) VALUES (?, ?, ?, ?, ?)`,
        [customerId, previousId, salesExecutiveId, actor.user.id, reason],
      );

      if (salesExecutiveId && salesExecutiveId !== previousId) {
        await conn
          .execute(
            `INSERT INTO notifications (
               recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
             ) VALUES (?, 'customer_assigned', ?, ?, ?, ?, 'customer', ?)`,
            [
              salesExecutiveId,
              `Customer Assigned: ${existing.display_name}`,
              `নতুন কাস্টমার বরাদ্দ: ${existing.display_name}`,
              `Customer ${existing.customer_code} (${existing.display_name}) has been assigned to you.`,
              `কাস্টমার ${existing.customer_code} (${existing.display_name}) আপনাকে বরাদ্দ করা হয়েছে।`,
              customerId,
            ],
          )
          .catch(() => undefined);
      }

      await this.writeAuditLog(conn, {
        actorUserId: actor.user.id,
        actionType: 'CUSTOMER_ASSIGNED',
        entityType: 'customers',
        entityId: customerId,
        summary: `Assigned customer ${existing.customer_code} to staff #${salesExecutiveId ?? 'unassigned'}`,
        oldValues: { previousSalesExecutiveId: previousId },
        newValues: { newSalesExecutiveId: salesExecutiveId, reason },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });
  }

  async listContacts(customerId: number): Promise<CustomerContactRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_contacts WHERE customer_id = ? AND is_active = 1 ORDER BY is_primary DESC, id ASC`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerId: Number(r.customer_id),
      contactRole: r.contact_role as CustomerContactRecord['contactRole'],
      fullName: String(r.full_name),
      department: r.department ? String(r.department) : null,
      designation: r.designation ? String(r.designation) : null,
      phone: String(r.phone),
      alternatePhone: r.alternate_phone ? String(r.alternate_phone) : null,
      email: r.email ? String(r.email) : null,
      whatsappNumber: r.whatsapp_number ? String(r.whatsapp_number) : null,
      isPrimary: Boolean(r.is_primary),
      isActive: Boolean(r.is_active),
      notes: r.notes ? String(r.notes) : null,
      createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
    }));
  }

  async upsertContact(
    actorId: number,
    customerId: number,
    contactId: number | null,
    input: {
      contactRole: CustomerContactRecord['contactRole'];
      fullName: string;
      department?: string | null;
      designation?: string | null;
      phone: string;
      alternatePhone?: string | null;
      email?: string | null;
      whatsappNumber?: string | null;
      isPrimary: boolean;
      isActive: boolean;
      notes?: string | null;
    },
  ): Promise<number> {
    return withTransaction(async (conn) => {
      if (input.isPrimary) {
        await conn.execute(
          `UPDATE customer_contacts SET is_primary = 0 WHERE customer_id = ?`,
          [customerId],
        );
      }

      if (contactId) {
        await conn.execute(
          `UPDATE customer_contacts
           SET contact_role = ?, full_name = ?, department = ?, designation = ?,
               phone = ?, alternate_phone = ?, email = ?, whatsapp_number = ?,
               is_primary = ?, is_active = ?, notes = ?
           WHERE id = ? AND customer_id = ?`,
          [
            input.contactRole,
            input.fullName,
            input.department ?? null,
            input.designation ?? null,
            input.phone,
            input.alternatePhone ?? null,
            input.email || null,
            input.whatsappNumber ?? null,
            input.isPrimary ? 1 : 0,
            input.isActive ? 1 : 0,
            input.notes ?? null,
            contactId,
            customerId,
          ],
        );
        return contactId;
      }

      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO customer_contacts (
           customer_id, contact_role, full_name, department, designation,
           phone, alternate_phone, email, whatsapp_number, is_primary, is_active, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          customerId,
          input.contactRole,
          input.fullName,
          input.department ?? null,
          input.designation ?? null,
          input.phone,
          input.alternatePhone ?? null,
          input.email || null,
          input.whatsappNumber ?? null,
          input.isPrimary ? 1 : 0,
          input.isActive ? 1 : 0,
          input.notes ?? null,
          actorId,
        ],
      );
      return Number(res.insertId);
    });
  }

  async archiveContact(customerId: number, contactId: number): Promise<boolean> {
    const res = await executeStatement(
      `UPDATE customer_contacts SET is_active = 0 WHERE id = ? AND customer_id = ?`,
      [contactId, customerId],
    );
    return res.affectedRows > 0;
  }

  async listAddresses(customerId: number): Promise<CustomerAddressRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_addresses WHERE customer_id = ? AND is_archived = 0 ORDER BY is_default DESC, id ASC`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerId: Number(r.customer_id),
      addressType: r.address_type as CustomerAddressRecord['addressType'],
      label: String(r.label),
      recipientName: String(r.recipient_name),
      recipientPhone: String(r.recipient_phone),
      addressLine1: String(r.address_line_1),
      addressLine2: r.address_line_2 ? String(r.address_line_2) : null,
      division: r.division ? String(r.division) : null,
      areaThana: r.area_thana ? String(r.area_thana) : null,
      district: String(r.district),
      postalCode: r.postal_code ? String(r.postal_code) : null,
      country: String(r.country || 'Bangladesh'),
      isDefault: Boolean(r.is_default),
      isDefaultBilling: Boolean(r.is_default_billing),
      isDefaultDelivery: Boolean(r.is_default_delivery),
      isArchived: Boolean(r.is_archived),
      createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
    }));
  }

  async saveAddress(
    customerId: number,
    addressId: number | null,
    input: {
      addressType: 'billing' | 'shipping' | 'both';
      label: string;
      recipientName: string;
      recipientPhone: string;
      addressLine1: string;
      addressLine2?: string | null;
      division?: string | null;
      areaThana?: string | null;
      district: string;
      postalCode?: string | null;
      isDefault: boolean;
      isDefaultBilling: boolean;
      isDefaultDelivery: boolean;
    },
  ): Promise<number> {
    return withTransaction(async (conn) => {
      if (input.isDefault || input.isDefaultDelivery) {
        await conn.execute(
          `UPDATE customer_addresses SET is_default = 0, is_default_delivery = 0 WHERE customer_id = ?`,
          [customerId],
        );
      }
      if (input.isDefaultBilling) {
        await conn.execute(
          `UPDATE customer_addresses SET is_default_billing = 0 WHERE customer_id = ?`,
          [customerId],
        );
      }

      if (addressId) {
        await conn.execute(
          `UPDATE customer_addresses
           SET address_type = ?, label = ?, recipient_name = ?, recipient_phone = ?,
               address_line_1 = ?, address_line_2 = ?, division = ?, area_thana = ?,
               district = ?, postal_code = ?, is_default = ?, is_default_billing = ?, is_default_delivery = ?
           WHERE id = ? AND customer_id = ?`,
          [
            input.addressType,
            input.label,
            input.recipientName,
            input.recipientPhone,
            input.addressLine1,
            input.addressLine2 ?? null,
            input.division ?? null,
            input.areaThana ?? null,
            input.district,
            input.postalCode ?? null,
            input.isDefault ? 1 : 0,
            input.isDefaultBilling ? 1 : 0,
            input.isDefaultDelivery ? 1 : 0,
            addressId,
            customerId,
          ],
        );
        return addressId;
      }

      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO customer_addresses (
           customer_id, address_type, label, recipient_name, recipient_phone,
           address_line_1, address_line_2, division, area_thana, district, postal_code,
           country, is_default, is_default_billing, is_default_delivery
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Bangladesh', ?, ?, ?)`,
        [
          customerId,
          input.addressType,
          input.label,
          input.recipientName,
          input.recipientPhone,
          input.addressLine1,
          input.addressLine2 ?? null,
          input.division ?? null,
          input.areaThana ?? null,
          input.district,
          input.postalCode ?? null,
          input.isDefault ? 1 : 0,
          input.isDefaultBilling ? 1 : 0,
          input.isDefaultDelivery ? 1 : 0,
        ],
      );
      return Number(res.insertId);
    });
  }

  async archiveAddress(customerId: number, addressId: number): Promise<boolean> {
    const res = await executeStatement(
      `UPDATE customer_addresses SET is_archived = 1, is_default = 0 WHERE id = ? AND customer_id = ?`,
      [addressId, customerId],
    );
    return res.affectedRows > 0;
  }

  async listNotes(customerId: number): Promise<CustomerNoteRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT cn.*, u.full_name AS created_by_name
       FROM customer_notes cn
       LEFT JOIN users u ON u.id = cn.created_by
       WHERE cn.customer_id = ? AND cn.is_archived = 0
       ORDER BY cn.created_at DESC, cn.id DESC`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerId: Number(r.customer_id),
      noteCategory: (r.note_category || 'general') as CustomerNoteRecord['noteCategory'],
      noteText: String(r.note_text),
      isInternal: Boolean(r.is_internal),
      isArchived: Boolean(r.is_archived),
      createdBy: r.created_by ? Number(r.created_by) : null,
      createdByName: r.created_by_name ? String(r.created_by_name) : null,
      updatedBy: r.updated_by ? Number(r.updated_by) : null,
      createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
      updatedAt: isoOrNull(r.updated_at) ?? isoOrNull(r.created_at) ?? new Date().toISOString(),
    }));
  }

  async createNote(
    actorId: number,
    customerId: number,
    input: {
      noteCategory: CustomerNoteRecord['noteCategory'];
      noteText: string;
      isInternal: boolean;
    },
  ): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO customer_notes (customer_id, created_by, note_category, note_text, is_internal)
       VALUES (?, ?, ?, ?, ?)`,
      [customerId, actorId, input.noteCategory, input.noteText, input.isInternal ? 1 : 0],
    );
    return res.insertId;
  }

  async updateNote(
    actorId: number,
    customerId: number,
    noteId: number,
    input: { noteCategory?: CustomerNoteRecord['noteCategory']; noteText?: string; isArchived?: boolean },
  ): Promise<boolean> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_notes WHERE id = ? AND customer_id = ? LIMIT 1`,
      [noteId, customerId],
    );
    const existing = rows[0];
    if (!existing) return false;

    await executeStatement(
      `UPDATE customer_notes
       SET note_category = ?, note_text = ?, is_archived = ?, updated_by = ?
       WHERE id = ? AND customer_id = ?`,
      [
        input.noteCategory ?? existing.note_category,
        input.noteText ?? existing.note_text,
        input.isArchived !== undefined ? (input.isArchived ? 1 : 0) : existing.is_archived,
        actorId,
        noteId,
        customerId,
      ],
    );
    return true;
  }

  async listSpecialPricing(customerId: number): Promise<CustomerSpecialPricingRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         sp.*,
         pt.name AS product_name_en,
         ct.name AS category_name_en,
         u.full_name AS approved_by_name
       FROM customer_special_pricing sp
       LEFT JOIN product_translations pt ON pt.product_id = sp.product_id AND pt.language_code = 'en'
       LEFT JOIN category_translations ct ON ct.category_id = sp.category_id AND ct.language_code = 'en'
       LEFT JOIN users u ON u.id = sp.approved_by
       WHERE sp.customer_id = ?
       ORDER BY sp.is_active DESC, sp.created_at DESC`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerId: r.customer_id ? Number(r.customer_id) : null,
      customerGroupId: r.customer_group_id ? Number(r.customer_group_id) : null,
      productId: r.product_id ? Number(r.product_id) : null,
      productNameEn: r.product_name_en ? String(r.product_name_en) : null,
      categoryId: r.category_id ? Number(r.category_id) : null,
      categoryNameEn: r.category_name_en ? String(r.category_name_en) : null,
      arrangementType: r.arrangement_type as CustomerSpecialPricingRecord['arrangementType'],
      title: String(r.title),
      discountPercent: Number(r.discount_percent ?? 0),
      specialTerms: r.special_terms ? String(r.special_terms) : null,
      effectiveFrom: isoOrNull(r.effective_from) ?? new Date().toISOString(),
      effectiveTo: isoOrNull(r.effective_to),
      isActive: Boolean(r.is_active),
      approvedBy: r.approved_by ? Number(r.approved_by) : null,
      approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
      createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
    }));
  }

  async createSpecialPricing(
    actorId: number,
    customerId: number,
    input: {
      productId?: number | null;
      categoryId?: number | null;
      arrangementType: CustomerSpecialPricingRecord['arrangementType'];
      title: string;
      discountPercent: number;
      specialTerms?: string | null;
      effectiveFrom?: string;
      effectiveTo?: string | null;
      isActive: boolean;
    },
  ): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO customer_special_pricing (
         customer_id, product_id, category_id, arrangement_type, title,
         discount_percent, special_terms, effective_from, effective_to, is_active, approved_by, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?, ?)`,
      [
        customerId,
        input.productId ?? null,
        input.categoryId ?? null,
        input.arrangementType,
        input.title,
        input.discountPercent,
        input.specialTerms ?? null,
        input.effectiveFrom ? input.effectiveFrom.slice(0, 19).replace('T', ' ') : null,
        input.effectiveTo ? input.effectiveTo.slice(0, 19).replace('T', ' ') : null,
        input.isActive ? 1 : 0,
        actorId,
        actorId,
      ],
    );
    return res.insertId;
  }

  async updatePaymentTerms(
    actor: AuthContextData,
    customerId: number,
    input: { paymentTermType: PaymentTermType; paymentDueDays: number; paymentConditions?: string | null },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await executeStatement(
      `UPDATE customers
       SET payment_term_type = ?, payment_due_days = ?, payment_conditions = ?, updated_by = ?
       WHERE id = ?`,
      [
        input.paymentTermType,
        input.paymentDueDays,
        input.paymentConditions ?? null,
        actor.user.id,
        customerId,
      ],
    );
    await this.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CUSTOMER_PAYMENT_TERMS_UPDATED',
      entityType: 'customers',
      entityId: customerId,
      summary: `Updated payment terms to ${input.paymentTermType} (${input.paymentDueDays} days)`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async applyCreditDecision(
    actor: AuthContextData,
    customerId: number,
    input: {
      creditEligible: boolean;
      creditStatus: CreditStatus;
      creditLimit: number;
      approvalReference?: string | null;
      restrictionReason?: string | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await executeStatement(
      `UPDATE customers
       SET credit_eligible = ?, credit_status = ?, credit_limit = ?,
           credit_approval_reference = ?, credit_approved_by = ?,
           credit_approved_at = CASE WHEN ? = 'approved' THEN NOW() ELSE credit_approved_at END,
           credit_restriction_reason = ?, updated_by = ?
       WHERE id = ?`,
      [
        input.creditEligible ? 1 : 0,
        input.creditStatus,
        input.creditLimit,
        input.approvalReference ?? null,
        actor.user.id,
        input.creditStatus,
        input.restrictionReason ?? null,
        actor.user.id,
        customerId,
      ],
    );

    await this.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CUSTOMER_CREDIT_DECISION',
      entityType: 'customers',
      entityId: customerId,
      summary: `Credit status set to ${input.creditStatus} (Limit ৳${input.creditLimit.toFixed(2)})`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async getCustomerOrders(customerId: number, canViewFinancial: boolean) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         o.id, o.order_number, o.tracking_id, o.status_key, o.payment_status,
         o.order_source, o.total_amount, o.paid_amount, o.due_amount,
         o.artwork_status_contract, o.production_status_contract, o.delivery_status_contract,
         o.created_at,
         os.name_en AS status_name_en, os.name_bn AS status_name_bn
       FROM orders o
       LEFT JOIN order_statuses os ON os.status_key = o.status_key
       WHERE o.customer_id = ?
       ORDER BY o.created_at DESC
       LIMIT 100`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      orderNumber: String(r.order_number),
      trackingId: String(r.tracking_id),
      statusKey: String(r.status_key),
      statusNameEn: String(r.status_name_en ?? r.status_key),
      statusNameBn: String(r.status_name_bn ?? r.status_key),
      paymentStatus: String(r.payment_status),
      orderSource: String(r.order_source),
      totalAmount: canViewFinancial ? Number(r.total_amount) : null,
      paidAmount: canViewFinancial ? Number(r.paid_amount) : null,
      dueAmount: canViewFinancial ? Number(r.due_amount) : null,
      artworkStatus: String(r.artwork_status_contract ?? 'not_required'),
      productionStatus: String(r.production_status_contract ?? 'not_started'),
      deliveryStatus: String(r.delivery_status_contract ?? 'pending'),
      createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
    }));
  }

  async getCustomerQuotations(customerId: number, canViewFinancial: boolean) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, quote_number, status, active_version_number, total_amount, valid_until, converted_order_id, created_at
       FROM custom_quotes
       WHERE customer_id = ?
       ORDER BY created_at DESC
       LIMIT 100`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      quoteNumber: String(r.quote_number),
      status: String(r.status),
      activeVersionNumber: Number(r.active_version_number ?? 1),
      totalAmount: canViewFinancial ? Number(r.total_amount ?? 0) : null,
      validUntil: r.valid_until ? String(r.valid_until).slice(0, 10) : null,
      convertedOrderId: r.converted_order_id ? Number(r.converted_order_id) : null,
      createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
    }));
  }

  async getCustomerArtworkRequests(customerId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         dr.id, dr.request_number, dr.order_id, dr.workflow_type, dr.current_stage_key,
         dr.is_production_ready, dr.due_at, dr.updated_at,
         o.order_number, u.full_name AS designer_name
       FROM design_requests dr
       LEFT JOIN orders o ON o.id = dr.order_id
       LEFT JOIN users u ON u.id = dr.assigned_designer_id
       WHERE dr.customer_id = ?
       ORDER BY dr.updated_at DESC
       LIMIT 100`,
      [customerId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      requestNumber: String(r.request_number),
      orderId: r.order_id ? Number(r.order_id) : null,
      orderNumber: r.order_number ? String(r.order_number) : null,
      workflowType: String(r.workflow_type),
      currentStageKey: String(r.current_stage_key),
      isProductionReady: Boolean(r.is_production_ready),
      designerName: r.designer_name ? String(r.designer_name) : null,
      dueAt: isoOrNull(r.due_at),
      updatedAt: isoOrNull(r.updated_at) ?? new Date().toISOString(),
    }));
  }

  async getCustomerPaymentsSummary(customerId: number) {
    const [orderSumRows, orderPaymentRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') THEN total_amount ELSE 0 END), 0) AS total_billed_orders,
           COALESCE(SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') THEN paid_amount ELSE 0 END), 0) AS total_paid_orders,
           COALESCE(SUM(CASE WHEN status_key NOT IN ('cancelled','refunded') THEN due_amount ELSE 0 END), 0) AS total_unpaid_orders
         FROM orders
         WHERE customer_id = ?`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, order_number, status_key, payment_status, total_amount, paid_amount, due_amount, required_advance_amount, created_at
         FROM orders
         WHERE customer_id = ? AND status_key NOT IN ('cancelled')
         ORDER BY created_at DESC
         LIMIT 50`,
        [customerId],
      ),
    ]);

    const agg = orderSumRows[0] ?? {};
    return {
      accountingModuleStatus: 'upcoming_phase_12',
      noticeEn:
        'Operational order payment tracking is displayed below. Authoritative double-entry customer ledgers, receipts, and invoice allocations activate in Phase 12.',
      noticeBn:
        'নিচে অর্ডারভিত্তিক পেমেন্টের হিসাব দেখানো হয়েছে। পূর্ণাঙ্গ ডাবল-এন্ট্রি কাস্টমার লেজার ও ইনভয়েস সমন্বয় ফেজ ১২-তে সক্রিয় হবে।',
      totalBilledOrderValue: Number(agg.total_billed_orders ?? 0),
      totalRecordedPaidAmount: Number(agg.total_paid_orders ?? 0),
      totalUnpaidOrderAmount: Number(agg.total_unpaid_orders ?? 0),
      orders: orderPaymentRows.map((r) => ({
        orderId: Number(r.id),
        orderNumber: String(r.order_number),
        statusKey: String(r.status_key),
        paymentStatus: String(r.payment_status),
        totalAmount: Number(r.total_amount),
        paidAmount: Number(r.paid_amount),
        dueAmount: Number(r.due_amount),
        requiredAdvanceAmount: Number(r.required_advance_amount ?? 0),
        createdAt: isoOrNull(r.created_at) ?? new Date().toISOString(),
      })),
    };
  }

  async getUnifiedActivityTimeline(customerId: number): Promise<UnifiedTimelineEntry[]> {
    const [
      customerRows,
      orderRows,
      quoteRows,
      artRows,
      commRows,
      fuRows,
      noteRows,
      assignRows,
      linkRows,
      docRows,
      issueRows,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT c.customer_code, c.display_name, c.created_at, u.full_name AS created_by_name
         FROM customers c LEFT JOIN users u ON u.id = c.created_by WHERE c.id = ? LIMIT 1`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT o.id, o.order_number, o.status_key, o.total_amount, o.created_at, u.full_name AS actor_name
         FROM orders o LEFT JOIN users u ON u.id = o.created_by
         WHERE o.customer_id = ? ORDER BY o.created_at DESC LIMIT 25`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT q.id, q.quote_number, q.status, q.created_at, u.full_name AS actor_name
         FROM custom_quotes q LEFT JOIN users u ON u.id = q.created_by
         WHERE q.customer_id = ? ORDER BY q.created_at DESC LIMIT 25`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT dr.id, dr.request_number, dr.current_stage_key, dr.updated_at, u.full_name AS designer_name
         FROM design_requests dr LEFT JOIN users u ON u.id = dr.assigned_designer_id
         WHERE dr.customer_id = ? ORDER BY dr.updated_at DESC LIMIT 25`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT cc.id, cc.channel, cc.direction, cc.subject, cc.communication_at, u.full_name AS staff_name
         FROM customer_communications cc LEFT JOIN users u ON u.id = cc.staff_user_id
         WHERE cc.customer_id = ? ORDER BY cc.communication_at DESC LIMIT 25`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT cf.id, cf.title, cf.status, cf.due_at, u.full_name AS staff_name
         FROM customer_follow_ups cf LEFT JOIN users u ON u.id = cf.assigned_staff_id
         WHERE cf.customer_id = ? ORDER BY cf.due_at DESC LIMIT 25`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT cn.id, cn.note_category, cn.note_text, cn.created_at, u.full_name AS actor_name
         FROM customer_notes cn LEFT JOIN users u ON u.id = cn.created_by
         WHERE cn.customer_id = ? AND cn.is_archived = 0 ORDER BY cn.created_at DESC LIMIT 20`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT cah.id, cah.assignment_reason, cah.assigned_at, u1.full_name AS by_name, u2.full_name AS new_exec_name
         FROM customer_assignment_history cah
         LEFT JOIN users u1 ON u1.id = cah.assigned_by
         LEFT JOIN users u2 ON u2.id = cah.new_sales_executive_id
         WHERE cah.customer_id = ? ORDER BY cah.assigned_at DESC LIMIT 15`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT cal.id, cal.link_action, cal.verification_method, cal.created_at, u.full_name AS actor_name
         FROM customer_account_link_audit cal LEFT JOIN users u ON u.id = cal.performed_by
         WHERE cal.customer_id = ? ORDER BY cal.created_at DESC LIMIT 15`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT cd.id, cd.document_category, cd.title, cd.created_at, u.full_name AS actor_name
         FROM customer_documents cd LEFT JOIN users u ON u.id = cd.uploaded_by
         WHERE cd.customer_id = ? AND cd.is_archived = 0 ORDER BY cd.created_at DESC LIMIT 15`,
        [customerId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT csi.id, csi.issue_number, csi.subject, csi.status, csi.created_at, u.full_name AS actor_name
         FROM customer_service_issues csi LEFT JOIN users u ON u.id = csi.created_by
         WHERE csi.customer_id = ? ORDER BY csi.created_at DESC LIMIT 20`,
        [customerId],
      ),
    ]);

    const timeline: UnifiedTimelineEntry[] = [];

    if (customerRows[0]) {
      const c = customerRows[0];
      timeline.push({
        id: `cust-${customerId}`,
        eventType: 'customer_created',
        timestamp: isoOrNull(c.created_at) ?? new Date().toISOString(),
        titleEn: `Customer Profile Created (${c.customer_code})`,
        titleBn: `কাস্টমার প্রোফাইল তৈরি (${c.customer_code})`,
        summary: String(c.display_name),
        actorName: c.created_by_name ? String(c.created_by_name) : null,
        referenceId: String(customerId),
        statusBadge: 'created',
      });
    }

    for (const r of orderRows) {
      timeline.push({
        id: `ord-${r.id}`,
        eventType: 'order',
        timestamp: isoOrNull(r.created_at) ?? new Date().toISOString(),
        titleEn: `Order ${r.order_number}`,
        titleBn: `অর্ডার ${r.order_number}`,
        summary: `Status: ${r.status_key}`,
        actorName: r.actor_name ? String(r.actor_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.status_key),
      });
    }
    for (const r of quoteRows) {
      timeline.push({
        id: `quote-${r.id}`,
        eventType: 'quotation',
        timestamp: isoOrNull(r.created_at) ?? new Date().toISOString(),
        titleEn: `Quotation ${r.quote_number}`,
        titleBn: `কোটেশন ${r.quote_number}`,
        summary: `Status: ${r.status}`,
        actorName: r.actor_name ? String(r.actor_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.status),
      });
    }
    for (const r of artRows) {
      timeline.push({
        id: `art-${r.id}`,
        eventType: 'artwork',
        timestamp: isoOrNull(r.updated_at) ?? new Date().toISOString(),
        titleEn: `Artwork ${r.request_number}`,
        titleBn: `আর্টওয়ার্ক ${r.request_number}`,
        summary: `Stage: ${r.current_stage_key}`,
        actorName: r.designer_name ? String(r.designer_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.current_stage_key),
      });
    }
    for (const r of commRows) {
      timeline.push({
        id: `comm-${r.id}`,
        eventType: 'communication',
        timestamp: isoOrNull(r.communication_at) ?? new Date().toISOString(),
        titleEn: `${String(r.channel).replace(/_/g, ' ')}: ${r.subject}`,
        titleBn: `যোগাযোগ: ${r.subject}`,
        summary: `Direction: ${r.direction}`,
        actorName: r.staff_name ? String(r.staff_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.direction),
      });
    }
    for (const r of fuRows) {
      timeline.push({
        id: `fu-${r.id}`,
        eventType: 'follow_up',
        timestamp: isoOrNull(r.due_at) ?? new Date().toISOString(),
        titleEn: `Follow-up: ${r.title}`,
        titleBn: `ফলো-আপ: ${r.title}`,
        summary: `Status: ${r.status}`,
        actorName: r.staff_name ? String(r.staff_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.status),
      });
    }
    for (const r of noteRows) {
      timeline.push({
        id: `note-${r.id}`,
        eventType: 'note',
        timestamp: isoOrNull(r.created_at) ?? new Date().toISOString(),
        titleEn: `Note (${r.note_category})`,
        titleBn: `নোট (${r.note_category})`,
        summary: String(r.note_text).slice(0, 140),
        actorName: r.actor_name ? String(r.actor_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.note_category),
      });
    }
    for (const r of assignRows) {
      timeline.push({
        id: `assign-${r.id}`,
        eventType: 'assignment',
        timestamp: isoOrNull(r.assigned_at) ?? new Date().toISOString(),
        titleEn: `Assigned to ${r.new_exec_name ?? 'Unassigned'}`,
        titleBn: `দায়িত্ব অর্পণ: ${r.new_exec_name ?? 'অনির্ধারিত'}`,
        summary: String(r.assignment_reason ?? 'Sales executive updated'),
        actorName: r.by_name ? String(r.by_name) : null,
        referenceId: String(r.id),
        statusBadge: 'assigned',
      });
    }
    for (const r of linkRows) {
      timeline.push({
        id: `link-${r.id}`,
        eventType: 'account_link',
        timestamp: isoOrNull(r.created_at) ?? new Date().toISOString(),
        titleEn: `Account ${r.link_action}`,
        titleBn: `অ্যাকাউন্ট ${r.link_action}`,
        summary: `Method: ${r.verification_method}`,
        actorName: r.actor_name ? String(r.actor_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.link_action),
      });
    }
    for (const r of docRows) {
      timeline.push({
        id: `doc-${r.id}`,
        eventType: 'document',
        timestamp: isoOrNull(r.created_at) ?? new Date().toISOString(),
        titleEn: `Document: ${r.title}`,
        titleBn: `ডকুমেন্ট: ${r.title}`,
        summary: `Category: ${r.document_category}`,
        actorName: r.actor_name ? String(r.actor_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.document_category),
      });
    }
    for (const r of issueRows) {
      timeline.push({
        id: `issue-${r.id}`,
        eventType: 'service_issue',
        timestamp: isoOrNull(r.created_at) ?? new Date().toISOString(),
        titleEn: `Issue ${r.issue_number}: ${r.subject}`,
        titleBn: `সার্ভিস সমস্যা ${r.issue_number}: ${r.subject}`,
        summary: `Status: ${r.status}`,
        actorName: r.actor_name ? String(r.actor_name) : null,
        referenceId: String(r.id),
        statusBadge: String(r.status),
      });
    }

    timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return timeline.slice(0, 80);
  }
}

export const customersRepository = new CustomersRepository();
