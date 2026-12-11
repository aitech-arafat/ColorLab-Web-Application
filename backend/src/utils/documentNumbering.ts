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
  | 'production_package';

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
