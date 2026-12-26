import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  queryRows,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import type { AuthContextData } from '../auth/auth.types.js';
import {
  buildSingleSheetXlsx,
  buildUtf8BomCsv,
  parseCsvRows,
  parseXlsxRows,
} from '../inventory/inventory.importExport.js';
import { inventoryRepository } from '../inventory/inventory.repository.js';
import type { RequestActorMeta } from '../inventory/inventory.service.js';

export function canActorViewSupplierFinancials(actor: AuthContextData): boolean {
  return (
    actor.roles.includes('super_admin') ||
    actor.permissions.includes('purchases.view_costs') ||
    actor.permissions.includes('inventory.view_costs') ||
    actor.permissions.includes('reports.view_financial')
  );
}

export class SuppliersService {
  async listClassifications() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM supplier_classifications WHERE is_active = 1 ORDER BY name_en ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      description: r.description ? String(r.description) : null,
    }));
  }

  async listSuppliers(
    actor: AuthContextData,
    query: {
      q?: string;
      classificationId?: number;
      status: 'all' | 'active' | 'inactive' | 'blocked';
      includeArchived: boolean;
      page: number;
      limit: number;
    },
  ) {
    const canViewFinancials = canActorViewSupplierFinancials(actor);
    const conds: string[] = ['s.deleted_at IS NULL'];
    const args: SqlParam[] = [];
    if (!query.includeArchived) conds.push('s.archived_at IS NULL');
    if (query.status !== 'all') {
      conds.push('s.status = ?');
      args.push(query.status);
    }
    if (query.classificationId) {
      conds.push('s.classification_id = ?');
      args.push(query.classificationId);
    }
    if (query.q) {
      const like = `%${query.q}%`;
      conds.push(
        '(s.supplier_code LIKE ? OR s.name LIKE ? OR s.company_name LIKE ? OR s.phone LIKE ? OR s.email LIKE ?)',
      );
      args.push(like, like, like, like, like);
    }

    const offset = (query.page - 1) * query.limit;
    const [rows, [cnt], classifications] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT s.*, sc.name_en AS classification_name_en, sc.name_bn AS classification_name_bn,
                (SELECT COUNT(*) FROM supplier_items si WHERE si.supplier_id = s.id AND si.is_active = 1) AS catalog_count,
                (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.id) AS po_count,
                (SELECT COALESCE(SUM(po.total_amount), 0) FROM purchase_orders po WHERE po.supplier_id = s.id AND po.status <> 'cancelled') AS total_spend
         FROM suppliers s
         LEFT JOIN supplier_classifications sc ON sc.id = s.classification_id
         WHERE ${conds.join(' AND ')}
         ORDER BY s.updated_at DESC, s.id DESC
         LIMIT ? OFFSET ?`,
        [...args, query.limit, offset],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM suppliers s WHERE ${conds.join(' AND ')}`,
        args,
      ),
      this.listClassifications(),
    ]);

    return {
      canViewFinancials,
      classifications,
      items: rows.map((r) => ({
        id: Number(r.id),
        supplierCode: String(r.supplier_code),
        name: String(r.name),
        companyName: r.company_name ? String(r.company_name) : null,
        classificationId: r.classification_id ? Number(r.classification_id) : null,
        classificationNameEn: r.classification_name_en ? String(r.classification_name_en) : null,
        classificationNameBn: r.classification_name_bn ? String(r.classification_name_bn) : null,
        contactPerson: r.contact_person ? String(r.contact_person) : null,
        phone: String(r.phone),
        email: r.email ? String(r.email) : null,
        paymentTerms: r.payment_terms ? String(r.payment_terms) : null,
        leadTimeDays: r.lead_time_days !== null ? Number(r.lead_time_days) : null,
        creditLimit:
          canViewFinancials && r.credit_limit !== null ? Number(r.credit_limit) : null,
        currentBalance: canViewFinancials ? Number(r.current_balance ?? 0) : null,
        totalSpend: canViewFinancials ? Number(r.total_spend ?? 0) : null,
        catalogCount: Number(r.catalog_count ?? 0),
        poCount: Number(r.po_count ?? 0),
        status: String(r.status),
        archivedAt: r.archived_at ? new Date(r.archived_at).toISOString() : null,
      })),
      total: Number(cnt?.total ?? 0),
      page: query.page,
      limit: query.limit,
    };
  }

  async getSupplierDetail(actor: AuthContextData, supplierId: number) {
    const canViewFinancials = canActorViewSupplierFinancials(actor);

    const [
      suppRows,
      contacts,
      addresses,
      notes,
      items,
      priceHistory,
      pos,
      grns,
      invoices,
      returns,
      docs,
      perfRows,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT s.*, sc.name_en AS classification_name_en, sc.name_bn AS classification_name_bn
         FROM suppliers s
         LEFT JOIN supplier_classifications sc ON sc.id = s.classification_id
         WHERE s.id = ? AND s.deleted_at IS NULL`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM supplier_contacts WHERE supplier_id = ? ORDER BY is_primary DESC, id ASC`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM supplier_addresses WHERE supplier_id = ? ORDER BY is_primary DESC, id ASC`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT sn.*, u.full_name AS author_name
         FROM supplier_notes sn
         LEFT JOIN users u ON u.id = sn.created_by
         WHERE sn.supplier_id = ? ORDER BY sn.created_at DESC`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT si.*, ii.sku, ii.item_code, ii.name_en, ii.name_bn, mu.unit_code AS purchase_unit_code
         FROM supplier_items si
         JOIN inventory_items ii ON ii.id = si.inventory_item_id
         LEFT JOIN measurement_units mu ON mu.id = si.purchase_unit_id
         WHERE si.supplier_id = ? ORDER BY si.is_preferred DESC, ii.name_en ASC`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT sph.*, ii.sku, ii.name_en
         FROM supplier_price_history sph
         JOIN inventory_items ii ON ii.id = sph.inventory_item_id
         WHERE sph.supplier_id = ?
         ORDER BY sph.recorded_at DESC LIMIT 40`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT po.*, w.code AS warehouse_code
         FROM purchase_orders po
         JOIN warehouses w ON w.id = po.warehouse_id
         WHERE po.supplier_id = ? ORDER BY po.created_at DESC LIMIT 30`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT gr.*, po.po_number, w.code AS warehouse_code
         FROM goods_receipts gr
         JOIN purchase_orders po ON po.id = gr.purchase_order_id
         JOIN warehouses w ON w.id = gr.warehouse_id
         WHERE po.supplier_id = ? ORDER BY gr.received_at DESC LIMIT 30`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM supplier_invoices WHERE supplier_id = ? ORDER BY created_at DESC LIMIT 30`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM purchase_returns WHERE supplier_id = ? ORDER BY created_at DESC LIMIT 30`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, document_uuid, document_type, original_filename, mime_type, file_size_bytes, created_at
         FROM inventory_documents
         WHERE entity_type = 'supplier' AND entity_id = ? AND is_archived = 0
         ORDER BY created_at DESC`,
        [supplierId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(DISTINCT po.id) AS total_pos,
           SUM(CASE WHEN gr.id IS NOT NULL AND po.expected_date IS NOT NULL AND DATE(gr.received_at) <= po.expected_date THEN 1 ELSE 0 END) AS on_time_deliveries,
           COUNT(DISTINCT gr.id) AS total_grns,
           COALESCE(SUM(gri.accepted_qty), 0) AS accepted_qty,
           COALESCE(SUM(gri.quantity_received), 0) AS received_qty
         FROM purchase_orders po
         LEFT JOIN goods_receipts gr ON gr.purchase_order_id = po.id
         LEFT JOIN goods_receipt_items gri ON gri.goods_receipt_id = gr.id
         WHERE po.supplier_id = ? AND po.status <> 'cancelled'`,
        [supplierId],
      ),
    ]);

    const s = suppRows[0];
    if (!s) throw new AppError('Supplier not found.', 404, 'SUPPLIER_NOT_FOUND');

    const p = perfRows[0];
    const totalGrns = Number(p?.total_grns ?? 0);
    const totalRecv = Number(p?.received_qty ?? 0);
    const onTimeRate =
      totalGrns > 0
        ? Number(((Number(p?.on_time_deliveries ?? 0) / totalGrns) * 100).toFixed(1))
        : null;
    const qcAcceptanceRate =
      totalRecv > 0
        ? Number(((Number(p?.accepted_qty ?? 0) / totalRecv) * 100).toFixed(1))
        : null;

    return {
      canViewFinancials,
      supplier: {
        id: Number(s.id),
        supplierCode: String(s.supplier_code),
        name: String(s.name),
        companyName: s.company_name ? String(s.company_name) : null,
        classificationId: s.classification_id ? Number(s.classification_id) : null,
        classificationNameEn: s.classification_name_en ? String(s.classification_name_en) : null,
        classificationNameBn: s.classification_name_bn ? String(s.classification_name_bn) : null,
        contactPerson: s.contact_person ? String(s.contact_person) : null,
        phone: String(s.phone),
        altPhone: s.alt_phone ? String(s.alt_phone) : null,
        email: s.email ? String(s.email) : null,
        website: s.website ? String(s.website) : null,
        taxRegNo: s.tax_reg_no ? String(s.tax_reg_no) : null,
        bizRegNo: s.biz_reg_no ? String(s.biz_reg_no) : null,
        paymentTerms: s.payment_terms ? String(s.payment_terms) : null,
        creditLimit: canViewFinancials && s.credit_limit !== null ? Number(s.credit_limit) : null,
        leadTimeDays: s.lead_time_days !== null ? Number(s.lead_time_days) : null,
        preferredCurrency: String(s.preferred_currency || 'BDT'),
        openingBalance: canViewFinancials ? Number(s.opening_balance ?? 0) : null,
        currentBalance: canViewFinancials ? Number(s.current_balance ?? 0) : null,
        status: String(s.status),
        notes: s.notes ? String(s.notes) : null,
        archivedAt: s.archived_at ? new Date(s.archived_at).toISOString() : null,
        createdAt: new Date(s.created_at).toISOString(),
      },
      performance: {
        totalPurchaseOrders: Number(p?.total_pos ?? 0),
        totalGoodsReceipts: totalGrns,
        onTimeDeliveryPercent: onTimeRate,
        qcAcceptancePercent: qcAcceptanceRate,
      },
      contacts: contacts.map((c) => ({
        id: Number(c.id),
        contactName: String(c.contact_name),
        designation: c.designation ? String(c.designation) : null,
        phone: String(c.phone),
        email: c.email ? String(c.email) : null,
        whatsapp: c.whatsapp ? String(c.whatsapp) : null,
        isPrimary: Boolean(c.is_primary),
      })),
      addresses: addresses.map((a) => ({
        id: Number(a.id),
        addressLine1: String(a.address_line_1),
        addressLine2: a.address_line_2 ? String(a.address_line_2) : null,
        cityDistrict: String(a.city_district),
        postalCode: a.postal_code ? String(a.postal_code) : null,
        country: String(a.country),
        isPrimary: Boolean(a.is_primary),
      })),
      notes: notes.map((n) => ({
        id: Number(n.id),
        noteText: String(n.note_text),
        authorName: n.author_name ? String(n.author_name) : null,
        createdAt: new Date(n.created_at).toISOString(),
      })),
      suppliedItems: items.map((i) => ({
        id: Number(i.id),
        inventoryItemId: Number(i.inventory_item_id),
        itemCode: i.item_code ? String(i.item_code) : null,
        sku: String(i.sku),
        itemNameEn: String(i.name_en),
        supplierSku: i.supplier_sku ? String(i.supplier_sku) : null,
        purchaseUnitCode: i.purchase_unit_code ? String(i.purchase_unit_code) : null,
        lastUnitPrice:
          canViewFinancials && i.last_unit_price !== null ? Number(i.last_unit_price) : null,
        minOrderQty: i.min_order_qty !== null ? Number(i.min_order_qty) : null,
        leadTimeDays: i.lead_time_days !== null ? Number(i.lead_time_days) : null,
        isPreferred: Boolean(i.is_preferred),
      })),
      priceHistory: canViewFinancials
        ? priceHistory.map((h) => ({
            id: Number(h.id),
            sku: String(h.sku),
            itemNameEn: String(h.name_en),
            sourceType: String(h.source_type),
            unitPrice: Number(h.unit_price),
            currencyCode: String(h.currency_code),
            recordedAt: new Date(h.recorded_at).toISOString(),
          }))
        : [],
      purchaseOrders: pos.map((po) => ({
        id: Number(po.id),
        poNumber: String(po.po_number),
        warehouseCode: String(po.warehouse_code),
        orderDate: String(po.order_date).slice(0, 10),
        status: String(po.status),
        receivingStatus: String(po.receiving_status),
        totalAmount: canViewFinancials ? Number(po.total_amount ?? 0) : null,
      })),
      goodsReceipts: grns.map((g) => ({
        id: Number(g.id),
        receiptNumber: String(g.receipt_number),
        poNumber: String(g.po_number),
        warehouseCode: String(g.warehouse_code),
        status: String(g.status),
        receivedAt: new Date(g.received_at).toISOString(),
      })),
      invoices: invoices.map((inv) => ({
        id: Number(inv.id),
        invoiceNumber: String(inv.invoice_number),
        invoiceDate: String(inv.invoice_date).slice(0, 10),
        matchingStatus: String(inv.matching_status),
        approvalStatus: String(inv.approval_status),
        totalAmount: canViewFinancials ? Number(inv.total_amount ?? 0) : null,
      })),
      returns: returns.map((ret) => ({
        id: Number(ret.id),
        returnNumber: String(ret.return_number),
        status: String(ret.status),
        reason: String(ret.reason),
        totalReturnAmount: canViewFinancials ? Number(ret.total_return_amount ?? 0) : null,
      })),
      documents: docs.map((d) => ({
        id: Number(d.id),
        documentUuid: String(d.document_uuid),
        documentType: String(d.document_type),
        originalFilename: String(d.original_filename),
        fileSizeBytes: Number(d.file_size_bytes),
        createdAt: new Date(d.created_at).toISOString(),
      })),
    };
  }

  async createSupplier(meta: RequestActorMeta, input: Record<string, unknown>) {
    const supplierId = await withTransaction(async (conn) => {
      const code = await allocateNextDocumentNumber(conn, 'supplier');
      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO suppliers (
           supplier_code, name, company_name, classification_id, contact_person, phone, alt_phone,
           email, website, tax_reg_no, biz_reg_no, payment_terms, credit_limit, lead_time_days,
           preferred_currency, supplied_categories_json, opening_balance, current_balance, status,
           notes, created_by, updated_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          String(input.name).trim(),
          input.companyName ? String(input.companyName).trim() : null,
          input.classificationId ? Number(input.classificationId) : null,
          input.contactPerson ? String(input.contactPerson).trim() : null,
          String(input.phone).trim(),
          input.altPhone ? String(input.altPhone).trim() : null,
          input.email ? String(input.email).trim() : null,
          input.website ? String(input.website).trim() : null,
          input.taxRegNo ? String(input.taxRegNo).trim() : null,
          input.bizRegNo ? String(input.bizRegNo).trim() : null,
          input.paymentTerms ? String(input.paymentTerms).trim() : null,
          input.creditLimit !== undefined && input.creditLimit !== null ? Number(input.creditLimit) : null,
          input.leadTimeDays !== undefined && input.leadTimeDays !== null ? Number(input.leadTimeDays) : null,
          String(input.preferredCurrency ?? 'BDT'),
          input.suppliedCategories ? JSON.stringify(input.suppliedCategories) : null,
          Number(input.openingBalance ?? 0),
          Number(input.openingBalance ?? 0),
          String(input.status ?? 'active'),
          input.notes ? String(input.notes) : null,
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );
      const id = Number(res.insertId);
      if (input.primaryAddress && typeof input.primaryAddress === 'object') {
        const addr = input.primaryAddress as Record<string, unknown>;
        await conn.execute(
          `INSERT INTO supplier_addresses (supplier_id, address_line_1, address_line_2, city_district, postal_code, country, is_primary)
           VALUES (?, ?, ?, ?, ?, ?, 1)`,
          [
            id,
            String(addr.addressLine1),
            addr.addressLine2 ? String(addr.addressLine2) : null,
            String(addr.cityDistrict),
            addr.postalCode ? String(addr.postalCode) : null,
            String(addr.country ?? 'Bangladesh'),
          ],
        );
      }

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        moduleKey: 'supplier_management',
        actionType: 'supplier_created',
        entityType: 'suppliers',
        entityId: id,
        summary: `Created supplier ${code} (${String(input.name)})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return id;
    });
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async updateSupplier(meta: RequestActorMeta, supplierId: number, input: Record<string, unknown>) {
    const colMap: Array<[string, string, 'str' | 'num']> = [
      ['name', 'name', 'str'],
      ['companyName', 'company_name', 'str'],
      ['classificationId', 'classification_id', 'num'],
      ['contactPerson', 'contact_person', 'str'],
      ['phone', 'phone', 'str'],
      ['altPhone', 'alt_phone', 'str'],
      ['email', 'email', 'str'],
      ['website', 'website', 'str'],
      ['taxRegNo', 'tax_reg_no', 'str'],
      ['bizRegNo', 'biz_reg_no', 'str'],
      ['paymentTerms', 'payment_terms', 'str'],
      ['creditLimit', 'credit_limit', 'num'],
      ['leadTimeDays', 'lead_time_days', 'num'],
      ['preferredCurrency', 'preferred_currency', 'str'],
      ['status', 'status', 'str'],
      ['notes', 'notes', 'str'],
    ];

    const sets: string[] = ['updated_by = ?'];
    const args: SqlParam[] = [meta.actor.user.id];
    for (const [k, c, t] of colMap) {
      if (!(k in input)) continue;
      sets.push(`${c} = ?`);
      const v = input[k];
      if (v === null || v === undefined) args.push(null);
      else if (t === 'num') args.push(Number(v));
      else args.push(String(v));
    }

    await executeStatement(`UPDATE suppliers SET ${sets.join(', ')} WHERE id = ? AND deleted_at IS NULL`, [
      ...args,
      supplierId,
    ]);
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async archiveSupplier(meta: RequestActorMeta, supplierId: number) {
    const [openPos] = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM purchase_orders
       WHERE supplier_id = ? AND status IN ('draft', 'ordered', 'partially_received')`,
      [supplierId],
    );
    if (Number(openPos?.cnt ?? 0) > 0) {
      throw new AppError(
        'Cannot archive a supplier with open or active purchase orders.',
        409,
        'SUPPLIER_HAS_OPEN_POS',
      );
    }
    await executeStatement(
      `UPDATE suppliers SET archived_at = NOW(), status = 'inactive', updated_by = ? WHERE id = ?`,
      [meta.actor.user.id, supplierId],
    );
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async restoreSupplier(meta: RequestActorMeta, supplierId: number) {
    await executeStatement(
      `UPDATE suppliers SET archived_at = NULL, status = 'active', updated_by = ? WHERE id = ?`,
      [meta.actor.user.id, supplierId],
    );
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async addContact(meta: RequestActorMeta, supplierId: number, input: Record<string, unknown>) {
    await withTransaction(async (conn) => {
      if (input.isPrimary) {
        await conn.execute(`UPDATE supplier_contacts SET is_primary = 0 WHERE supplier_id = ?`, [supplierId]);
      }
      await conn.execute(
        `INSERT INTO supplier_contacts (supplier_id, contact_name, designation, phone, email, whatsapp, is_primary, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          supplierId,
          String(input.contactName),
          input.designation ? String(input.designation) : null,
          String(input.phone),
          input.email ? String(input.email) : null,
          input.whatsapp ? String(input.whatsapp) : null,
          input.isPrimary ? 1 : 0,
          input.notes ? String(input.notes) : null,
        ],
      );
    });
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async addAddress(meta: RequestActorMeta, supplierId: number, input: Record<string, unknown>) {
    await withTransaction(async (conn) => {
      if (input.isPrimary) {
        await conn.execute(`UPDATE supplier_addresses SET is_primary = 0 WHERE supplier_id = ?`, [supplierId]);
      }
      await conn.execute(
        `INSERT INTO supplier_addresses (supplier_id, address_line_1, address_line_2, city_district, postal_code, country, is_primary)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          supplierId,
          String(input.addressLine1),
          input.addressLine2 ? String(input.addressLine2) : null,
          String(input.cityDistrict),
          input.postalCode ? String(input.postalCode) : null,
          String(input.country ?? 'Bangladesh'),
          input.isPrimary ? 1 : 0,
        ],
      );
    });
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async addNote(meta: RequestActorMeta, supplierId: number, noteText: string) {
    await executeStatement(
      `INSERT INTO supplier_notes (supplier_id, created_by, note_text) VALUES (?, ?, ?)`,
      [supplierId, meta.actor.user.id, noteText.trim()],
    );
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async upsertSupplierItem(meta: RequestActorMeta, supplierId: number, input: Record<string, unknown>) {
    await withTransaction(async (conn) => {
      const invId = Number(input.inventoryItemId);
      if (input.isPreferred) {
        await conn.execute(`UPDATE supplier_items SET is_preferred = 0 WHERE inventory_item_id = ?`, [invId]);
        await conn.execute(`UPDATE inventory_items SET preferred_supplier_id = ? WHERE id = ?`, [supplierId, invId]);
      }
      await conn.execute(
        `INSERT INTO supplier_items (
           supplier_id, inventory_item_id, supplier_sku, supplier_item_name, purchase_unit_id,
           last_unit_price, min_order_qty, lead_time_days, is_preferred, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           supplier_sku = VALUES(supplier_sku),
           supplier_item_name = VALUES(supplier_item_name),
           purchase_unit_id = VALUES(purchase_unit_id),
           last_unit_price = VALUES(last_unit_price),
           min_order_qty = VALUES(min_order_qty),
           lead_time_days = VALUES(lead_time_days),
           is_preferred = VALUES(is_preferred),
           notes = VALUES(notes)`,
        [
          supplierId,
          invId,
          input.supplierSku ? String(input.supplierSku) : null,
          input.supplierItemName ? String(input.supplierItemName) : null,
          input.purchaseUnitId ? Number(input.purchaseUnitId) : null,
          input.lastUnitPrice !== undefined && input.lastUnitPrice !== null ? Number(input.lastUnitPrice) : null,
          input.minOrderQty !== undefined && input.minOrderQty !== null ? Number(input.minOrderQty) : null,
          input.leadTimeDays !== undefined && input.leadTimeDays !== null ? Number(input.leadTimeDays) : null,
          input.isPreferred ? 1 : 0,
          input.notes ? String(input.notes) : null,
        ],
      );
      if (input.lastUnitPrice !== undefined && input.lastUnitPrice !== null) {
        await conn.execute(
          `INSERT INTO supplier_price_history (supplier_id, inventory_item_id, source_type, unit_price, recorded_by)
           VALUES (?, ?, 'manual', ?, ?)`,
          [supplierId, invId, Number(input.lastUnitPrice), meta.actor.user.id],
        );
      }
    });
    return this.getSupplierDetail(meta.actor, supplierId);
  }

  async exportSuppliers(actor: AuthContextData, format: 'csv' | 'xlsx') {
    const canFin = canActorViewSupplierFinancials(actor);
    const data = await this.listSuppliers(actor, {
      status: 'all',
      includeArchived: false,
      page: 1,
      limit: 100,
    });
    const headers = [
      'supplier_code',
      'name',
      'company_name',
      'contact_person',
      'phone',
      'email',
      'payment_terms',
      'lead_time_days',
      'status',
      ...(canFin ? ['credit_limit', 'current_balance', 'total_spend'] : []),
    ];
    const rows = data.items.map((s) => [
      s.supplierCode,
      s.name,
      s.companyName ?? '',
      s.contactPerson ?? '',
      s.phone,
      s.email ?? '',
      s.paymentTerms ?? '',
      s.leadTimeDays ?? '',
      s.status,
      ...(canFin ? [s.creditLimit ?? '', s.currentBalance ?? 0, s.totalSpend ?? 0] : []),
    ]);

    if (format === 'xlsx') {
      return {
        buffer: buildSingleSheetXlsx({ sheetName: 'Suppliers', headers, rows }),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'colorlab-suppliers.xlsx',
      };
    }
    return {
      buffer: buildUtf8BomCsv(headers, rows),
      mimeType: 'text/csv; charset=utf-8',
      filename: 'colorlab-suppliers.csv',
    };
  }

  async importSuppliers(meta: RequestActorMeta, file: Express.Multer.File) {
    const ext = file.originalname.toLowerCase();
    const parsed = ext.endsWith('.xlsx')
      ? parseXlsxRows(file.buffer, env.INVENTORY_IMPORT_MAX_ROWS)
      : parseCsvRows(file.buffer, env.INVENTORY_IMPORT_MAX_ROWS);

    const errors: Array<{ row: number; error: string }> = [];
    let createdCount = 0;
    for (let i = 0; i < parsed.rows.length; i++) {
      const r = parsed.rows[i];
      if (!r.name || !r.phone) {
        errors.push({ row: i + 2, error: 'Missing required name or phone.' });
        continue;
      }
      try {
        await this.createSupplier(meta, {
          name: r.name,
          companyName: r.company_name || null,
          contactPerson: r.contact_person || null,
          phone: r.phone,
          email: r.email || null,
          paymentTerms: r.payment_terms || null,
          leadTimeDays: r.lead_time_days ? Number(r.lead_time_days) : null,
        });
        createdCount++;
      } catch (err) {
        errors.push({ row: i + 2, error: err instanceof Error ? err.message : 'Failed to create supplier.' });
      }
    }
    return { totalRows: parsed.rows.length, createdCount, failedCount: errors.length, errors };
  }
}

export const suppliersService = new SuppliersService();
