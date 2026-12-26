import crypto from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { executeWithConnection, queryWithConnection } from '../config/database.js';
import { env } from '../config/env.js';

interface SequenceRow extends RowDataPacket {
  id: string | number;
  prefix: string;
  last_number: string | number;
  padding_length: number;
}

interface SettingRow extends RowDataPacket {
  setting_value: string | null;
}

export function getDhakaYear(date = new Date()): number {
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
  }).format(date);
  const year = Number(formatted);
  return Number.isFinite(year) && year >= 2020 ? year : date.getUTCFullYear();
}

export function formatDocumentNumber(
  prefix: string,
  year: number,
  sequenceNumber: number,
  paddingLength = 6,
): string {
  const cleanPrefix = prefix.trim().endsWith('-') ? prefix.trim() : `${prefix.trim()}-`;
  const padded = String(sequenceNumber).padStart(Math.max(4, paddingLength), '0');
  return `${cleanPrefix}${year}-${padded}`;
}

export function generateTrackingCode(prefix = 'CLP-TRK'): string {
  const year = getDhakaYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

export type DocumentSequenceKey =
  | 'order'
  | 'quote'
  | 'artwork'
  | 'customer'
  | 'inquiry'
  | 'service_issue'
  | 'production_job'
  | 'job_card'
  | 'qc_inspection'
  | 'rework'
  | 'reprint'
  | 'production_package'
  | 'inventory_item'
  | 'supplier'
  | 'purchase_requisition'
  | 'supplier_quotation'
  | 'purchase_order'
  | 'goods_receipt'
  | 'stock_movement'
  | 'stock_count'
  | 'stock_transfer'
  | 'stock_adjustment'
  | 'material_issue'
  | 'material_return'
  | 'purchase_return'
  | 'opening_stock'
  | 'finished_goods_receipt'
  | 'quarantine'
  | 'invoice'
  | 'proforma_invoice'
  | 'payment_receipt'
  | 'payment'
  | 'journal_entry'
  | 'receipt_voucher'
  | 'payment_voucher'
  | 'contra_voucher'
  | 'credit_note'
  | 'debit_note'
  | 'expense'
  | 'income'
  | 'payment_refund'
  | 'purchase_payment'
  | 'opening_balance'
  | 'cash_register'
  | 'bank_reconciliation'
  | 'shipment'
  | 'dispatch'
  | 'delivery_challan'
  | 'delivery_manifest'
  | 'proof_of_delivery'
  | 'cod_collection'
  | 'cod_handover'
  | 'cod_settlement'
  | 'delivery_return'
  | 'delivery_incident';

export async function allocateNextDocumentNumber(
  conn: PoolConnection,
  sequenceKey: DocumentSequenceKey,
  now = new Date(),
): Promise<string> {
  const year = getDhakaYear(now);
  const prefixMap: Record<DocumentSequenceKey, string> = {
    order: env.ORDER_NUMBER_PREFIX,
    quote: env.QUOTE_NUMBER_PREFIX,
    artwork: env.ARTWORK_NUMBER_PREFIX,
    customer: env.CUSTOMER_CODE_PREFIX,
    inquiry: env.INQUIRY_NUMBER_PREFIX,
    service_issue: env.SERVICE_ISSUE_PREFIX,
    production_job: env.PRODUCTION_JOB_PREFIX,
    job_card: env.JOB_CARD_PREFIX,
    qc_inspection: env.QC_INSPECTION_PREFIX,
    rework: env.REWORK_NUMBER_PREFIX,
    reprint: env.REPRINT_NUMBER_PREFIX,
    production_package: env.PRODUCTION_PACKAGE_PREFIX,
    inventory_item: env.INVENTORY_ITEM_CODE_PREFIX,
    supplier: env.SUPPLIER_CODE_PREFIX,
    purchase_requisition: env.PURCHASE_REQ_PREFIX,
    supplier_quotation: env.SUPPLIER_QUOTATION_PREFIX,
    purchase_order: env.PO_NUMBER_PREFIX,
    goods_receipt: env.GRN_NUMBER_PREFIX,
    stock_movement: env.INV_MOVEMENT_PREFIX,
    stock_count: env.STOCK_COUNT_PREFIX,
    stock_transfer: env.TRANSFER_NUMBER_PREFIX,
    stock_adjustment: env.STOCK_ADJUSTMENT_PREFIX,
    material_issue: env.MATERIAL_ISSUE_PREFIX,
    material_return: env.MATERIAL_RETURN_PREFIX,
    purchase_return: env.SUPPLIER_RETURN_PREFIX,
    opening_stock: env.OPENING_STOCK_PREFIX,
    finished_goods_receipt: env.FINISHED_GOODS_RECEIPT_PREFIX,
    quarantine: env.QUARANTINE_NUMBER_PREFIX,
    invoice: env.INVOICE_NUMBER_PREFIX,
    proforma_invoice: env.PROFORMA_INVOICE_PREFIX,
    payment_receipt: env.RECEIPT_NUMBER_PREFIX,
    payment: env.PAYMENT_NUMBER_PREFIX,
    journal_entry: env.JOURNAL_ENTRY_PREFIX,
    receipt_voucher: env.RECEIPT_VOUCHER_PREFIX,
    payment_voucher: env.PAYMENT_VOUCHER_PREFIX,
    contra_voucher: env.CONTRA_VOUCHER_PREFIX,
    credit_note: env.CREDIT_NOTE_PREFIX,
    debit_note: env.DEBIT_NOTE_PREFIX,
    expense: env.EXPENSE_NUMBER_PREFIX,
    income: env.INCOME_NUMBER_PREFIX,
    payment_refund: env.REFUND_NUMBER_PREFIX,
    purchase_payment: env.PURCHASE_PAYMENT_PREFIX,
    opening_balance: env.OPENING_BALANCE_PREFIX,
    cash_register: env.CASH_REGISTER_PREFIX,
    bank_reconciliation: env.BANK_RECON_PREFIX,
    shipment: env.SHIPMENT_NUMBER_PREFIX,
    dispatch: env.DISPATCH_NUMBER_PREFIX,
    delivery_challan: env.CHALLAN_NUMBER_PREFIX,
    delivery_manifest: env.MANIFEST_NUMBER_PREFIX,
    proof_of_delivery: env.POD_NUMBER_PREFIX,
    cod_collection: env.COD_COLLECTION_PREFIX,
    cod_handover: env.COD_HANDOVER_PREFIX,
    cod_settlement: env.COD_SETTLEMENT_PREFIX,
    delivery_return: env.DELIVERY_RETURN_PREFIX,
    delivery_incident: env.DELIVERY_INCIDENT_PREFIX,
  };
  const settingMap: Record<DocumentSequenceKey, string> = {
    order: 'order_number_prefix',
    quote: 'quote_number_prefix',
    artwork: 'artwork_number_prefix',
    customer: 'customer_code_prefix',
    inquiry: 'inquiry_number_prefix',
    service_issue: 'service_issue_prefix',
    production_job: 'production_job_prefix',
    job_card: 'job_card_prefix',
    qc_inspection: 'qc_inspection_prefix',
    rework: 'rework_number_prefix',
    reprint: 'reprint_number_prefix',
    production_package: 'production_package_prefix',
    inventory_item: 'inventory_item_code_prefix',
    supplier: 'supplier_code_prefix',
    purchase_requisition: 'purchase_req_prefix',
    supplier_quotation: 'supplier_quotation_prefix',
    purchase_order: 'po_number_prefix',
    goods_receipt: 'grn_number_prefix',
    stock_movement: 'inv_movement_prefix',
    stock_count: 'stock_count_prefix',
    stock_transfer: 'transfer_number_prefix',
    stock_adjustment: 'stock_adjustment_prefix',
    material_issue: 'material_issue_prefix',
    material_return: 'material_return_prefix',
    purchase_return: 'supplier_return_prefix',
    opening_stock: 'opening_stock_prefix',
    finished_goods_receipt: 'finished_goods_receipt_prefix',
    quarantine: 'quarantine_number_prefix',
    invoice: 'invoice_number_prefix',
    proforma_invoice: 'proforma_invoice_prefix',
    payment_receipt: 'receipt_number_prefix',
    payment: 'payment_number_prefix',
    journal_entry: 'journal_entry_prefix',
    receipt_voucher: 'receipt_voucher_prefix',
    payment_voucher: 'payment_voucher_prefix',
    contra_voucher: 'contra_voucher_prefix',
    credit_note: 'credit_note_prefix',
    debit_note: 'debit_note_prefix',
    expense: 'expense_number_prefix',
    income: 'income_number_prefix',
    payment_refund: 'refund_number_prefix',
    purchase_payment: 'purchase_payment_prefix',
    opening_balance: 'opening_balance_prefix',
    cash_register: 'cash_register_prefix',
    bank_reconciliation: 'bank_reconciliation_prefix',
    shipment: 'shipment_number_prefix',
    dispatch: 'dispatch_number_prefix',
    delivery_challan: 'challan_number_prefix',
    delivery_manifest: 'manifest_number_prefix',
    proof_of_delivery: 'pod_number_prefix',
    cod_collection: 'cod_collection_prefix',
    cod_handover: 'cod_handover_prefix',
    cod_settlement: 'cod_settlement_prefix',
    delivery_return: 'delivery_return_prefix',
    delivery_incident: 'delivery_incident_prefix',
  };
  const defaultPrefix = prefixMap[sequenceKey];
  const settingKey = settingMap[sequenceKey];
  const settingRows = await queryWithConnection<SettingRow[]>(
    conn,
    `SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1`,
    [settingKey],
  );
  const configuredPrefix = settingRows[0]?.setting_value?.trim() || defaultPrefix;

  const lockedRows = await queryWithConnection<SequenceRow[]>(
    conn,
    `SELECT id, prefix, last_number, padding_length
     FROM document_sequences
     WHERE sequence_key = ? AND current_year = ?
     FOR UPDATE`,
    [sequenceKey, year],
  );

  let nextNumber = 1;
  let effectivePrefix = configuredPrefix;
  let paddingLength = 6;

  if (lockedRows.length === 0) {
    await executeWithConnection(
      conn,
      `INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length)
       VALUES (?, ?, ?, 1, 6)
       ON DUPLICATE KEY UPDATE last_number = last_number`,
      [sequenceKey, configuredPrefix, year],
    );

    const retryRows = await queryWithConnection<SequenceRow[]>(
      conn,
      `SELECT id, prefix, last_number, padding_length
       FROM document_sequences
       WHERE sequence_key = ? AND current_year = ?
       FOR UPDATE`,
      [sequenceKey, year],
    );
    const row = retryRows[0];
    if (row) {
      const currentLast = Number(row.last_number);
      nextNumber = currentLast === 1 ? 1 : currentLast + 1;
      if (currentLast !== 1) {
        await executeWithConnection(
          conn,
          `UPDATE document_sequences SET last_number = ? WHERE id = ?`,
          [nextNumber, Number(row.id)],
        );
      }
      effectivePrefix = row.prefix || configuredPrefix;
      paddingLength = Number(row.padding_length ?? 6);
    }
  } else {
    const row = lockedRows[0];
    nextNumber = Number(row.last_number) + 1;
    effectivePrefix = configuredPrefix || row.prefix;
    paddingLength = Number(row.padding_length ?? 6);
    await executeWithConnection(
      conn,
      `UPDATE document_sequences
       SET last_number = ?, prefix = ?
       WHERE id = ?`,
      [nextNumber, effectivePrefix, Number(row.id)],
    );
  }

  return formatDocumentNumber(effectivePrefix, year, nextNumber, paddingLength);
}
