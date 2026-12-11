import type { RowDataPacket } from 'mysql2/promise';
import { executeStatement, queryRows } from '../../config/database.js';
import type { PaymentTermType } from '../customers/customers.types.js';
import type { CustomerGroupMemberItem, CustomerGroupRecord } from './customer-groups.types.js';

function iso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  const d = new Date(String(val ?? ''));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export class CustomerGroupsRepository {
  async listGroups(includeArchived = true): Promise<CustomerGroupRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         cg.*,
         (SELECT COUNT(*) FROM customers c WHERE c.customer_group_id = cg.id AND c.deleted_at IS NULL AND c.status != 'archived') AS member_count
       FROM customer_groups cg
       ${includeArchived ? '' : 'WHERE cg.is_archived = 0'}
       ORDER BY cg.is_archived ASC, cg.name_en ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      groupCode: String(r.group_code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      description: r.description ? String(r.description) : null,
      defaultDiscountPercent: Number(r.default_discount_percent ?? 0),
      pricingEligibility: Boolean(r.pricing_eligibility ?? 1),
      discountEligibility: Boolean(r.discount_eligibility ?? 1),
      paymentTermType: (r.payment_term_type || 'advance_required') as PaymentTermType,
      paymentDueDays: Number(r.payment_due_days ?? 0),
      notes: r.notes ? String(r.notes) : null,
      isActive: Boolean(r.is_active),
      isArchived: Boolean(r.is_archived),
      memberCount: Number(r.member_count ?? 0),
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
    }));
  }

  async getById(id: number): Promise<CustomerGroupRecord | null> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         cg.*,
         (SELECT COUNT(*) FROM customers c WHERE c.customer_group_id = cg.id AND c.deleted_at IS NULL AND c.status != 'archived') AS member_count
       FROM customer_groups cg
       WHERE cg.id = ?
       LIMIT 1`,
      [id],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: Number(r.id),
      groupCode: String(r.group_code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      description: r.description ? String(r.description) : null,
      defaultDiscountPercent: Number(r.default_discount_percent ?? 0),
      pricingEligibility: Boolean(r.pricing_eligibility ?? 1),
      discountEligibility: Boolean(r.discount_eligibility ?? 1),
      paymentTermType: (r.payment_term_type || 'advance_required') as PaymentTermType,
      paymentDueDays: Number(r.payment_due_days ?? 0),
      notes: r.notes ? String(r.notes) : null,
      isActive: Boolean(r.is_active),
      isArchived: Boolean(r.is_archived),
      memberCount: Number(r.member_count ?? 0),
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
    };
  }

  async createGroup(
    actorId: number,
    input: {
      groupCode: string;
      nameEn: string;
      nameBn: string;
      description?: string | null;
      defaultDiscountPercent: number;
      pricingEligibility: boolean;
      discountEligibility: boolean;
      paymentTermType: PaymentTermType;
      paymentDueDays: number;
      notes?: string | null;
      isActive: boolean;
    },
  ): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO customer_groups (
         group_code, name_en, name_bn, description, default_discount_percent,
         pricing_eligibility, discount_eligibility, payment_term_type, payment_due_days,
         notes, is_active, is_archived, created_by, updated_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        input.groupCode.toUpperCase(),
        input.nameEn,
        input.nameBn,
        input.description ?? null,
        input.defaultDiscountPercent,
        input.pricingEligibility ? 1 : 0,
        input.discountEligibility ? 1 : 0,
        input.paymentTermType,
        input.paymentDueDays,
        input.notes ?? null,
        input.isActive ? 1 : 0,
        actorId,
        actorId,
      ],
    );
    return res.insertId;
  }

  async updateGroup(
    actorId: number,
    id: number,
    input: Partial<{
      groupCode: string;
      nameEn: string;
      nameBn: string;
      description: string | null;
      defaultDiscountPercent: number;
      pricingEligibility: boolean;
      discountEligibility: boolean;
      paymentTermType: PaymentTermType;
      paymentDueDays: number;
      notes: string | null;
      isActive: boolean;
    }>,
  ): Promise<boolean> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_groups WHERE id = ? LIMIT 1`,
      [id],
    );
    const existing = rows[0];
    if (!existing) return false;

    await executeStatement(
      `UPDATE customer_groups
       SET group_code = ?, name_en = ?, name_bn = ?, description = ?,
           default_discount_percent = ?, pricing_eligibility = ?, discount_eligibility = ?,
           payment_term_type = ?, payment_due_days = ?, notes = ?, is_active = ?, updated_by = ?
       WHERE id = ?`,
      [
        input.groupCode ? input.groupCode.toUpperCase() : existing.group_code,
        input.nameEn ?? existing.name_en,
        input.nameBn ?? existing.name_bn,
        input.description !== undefined ? input.description : existing.description,
        input.defaultDiscountPercent ?? existing.default_discount_percent,
        input.pricingEligibility !== undefined
          ? input.pricingEligibility ? 1 : 0
          : existing.pricing_eligibility,
        input.discountEligibility !== undefined
          ? input.discountEligibility ? 1 : 0
          : existing.discount_eligibility,
        input.paymentTermType ?? existing.payment_term_type,
        input.paymentDueDays ?? existing.payment_due_days,
        input.notes !== undefined ? input.notes : existing.notes,
        input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
        actorId,
        id,
      ],
    );
    return true;
  }

  async setArchived(actorId: number, id: number, archived: boolean): Promise<boolean> {
    const res = await executeStatement(
      `UPDATE customer_groups SET is_archived = ?, is_active = ?, updated_by = ? WHERE id = ?`,
      [archived ? 1 : 0, archived ? 0 : 1, actorId, id],
    );
    return res.affectedRows > 0;
  }

  async listMembers(groupId: number): Promise<CustomerGroupMemberItem[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT c.id, c.customer_code, c.display_name, c.company_name, c.phone, c.status, u.full_name AS sales_exec_name
       FROM customers c
       LEFT JOIN users u ON u.id = c.assigned_sales_executive_id
       WHERE c.customer_group_id = ? AND c.deleted_at IS NULL AND c.status != 'archived'
       ORDER BY c.display_name ASC
       LIMIT 100`,
      [groupId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerCode: String(r.customer_code),
      displayName: String(r.display_name),
      companyName: r.company_name ? String(r.company_name) : null,
      phone: String(r.phone),
      status: String(r.status),
      assignedSalesExecutiveName: r.sales_exec_name ? String(r.sales_exec_name) : null,
    }));
  }

  async listGroupSpecialPricing(groupId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT sp.*, pt.name AS product_name_en, ct.name AS category_name_en, u.full_name AS approved_by_name
       FROM customer_special_pricing sp
       LEFT JOIN product_translations pt ON pt.product_id = sp.product_id AND pt.language_code = 'en'
       LEFT JOIN category_translations ct ON ct.category_id = sp.category_id AND ct.language_code = 'en'
       LEFT JOIN users u ON u.id = sp.approved_by
       WHERE sp.customer_group_id = ?
       ORDER BY sp.is_active DESC, sp.created_at DESC`,
      [groupId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      customerGroupId: Number(r.customer_group_id),
      productId: r.product_id ? Number(r.product_id) : null,
      productNameEn: r.product_name_en ? String(r.product_name_en) : null,
      categoryId: r.category_id ? Number(r.category_id) : null,
      categoryNameEn: r.category_name_en ? String(r.category_name_en) : null,
      arrangementType: String(r.arrangement_type),
      title: String(r.title),
      discountPercent: Number(r.discount_percent ?? 0),
      specialTerms: r.special_terms ? String(r.special_terms) : null,
      effectiveFrom: iso(r.effective_from),
      effectiveTo: r.effective_to ? iso(r.effective_to) : null,
      isActive: Boolean(r.is_active),
      approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
    }));
  }

  async createGroupSpecialPricing(
    actorId: number,
    groupId: number,
    input: {
      productId?: number | null;
      categoryId?: number | null;
      arrangementType: string;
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
         customer_group_id, product_id, category_id, arrangement_type, title,
         discount_percent, special_terms, effective_from, effective_to, is_active, approved_by, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?, ?)`,
      [
        groupId,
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
}

export const customerGroupsRepository = new CustomerGroupsRepository();
