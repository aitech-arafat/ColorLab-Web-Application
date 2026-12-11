import zlib from 'node:zlib';
import { AppError } from '../../errors/AppError.js';
import { isValidBangladeshPhone, normalizeBangladeshPhone } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import type {
  CreditControlAssessment,
  CreditStatus,
  DuplicateCandidateMatch,
} from './customers.types.js';

/**
 * Prevents spreadsheet formula injection (CSV/Excel/Google Sheets) on exported string cells.
 * Any value starting with =, +, -, @, tab, or CR (after optional leading whitespace) is prefixed with '.
 */
export function neutralizeSpreadsheetFormula(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(str) || /^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: unknown): string {
  const safe = neutralizeSpreadsheetFormula(value).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/[",\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateCsvContent(
  columns: { key: string; header: string }[],
  rows: Record<string, unknown>[],
): string {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key] ?? '')).join(','),
  );
  // UTF-8 BOM preserves Bengali Unicode script cleanly when opened in Microsoft Excel
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

/**
 * RFC-4180 compliant CSV parser with UTF-8 BOM stripping and row cap enforcement.
 */
export function parseCsvRows(csvText: string, maxRows = 500): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
      i++;
      if (rows.length > maxRows + 1) {
        throw new AppError(
          `Import file exceeds the maximum limit of ${maxRows} data rows.`,
          422,
          'IMPORT_ROW_LIMIT_EXCEEDED',
        );
      }
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
      if (rows.length > maxRows + 1) {
        throw new AppError(
          `Import file exceeds the maximum limit of ${maxRows} data rows.`,
          422,
          'IMPORT_ROW_LIMIT_EXCEEDED',
        );
      }
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.trim() !== '')) rows.push(row);
  }

  if (rows.length > maxRows + 1) {
    throw new AppError(
      `Import file exceeds the maximum limit of ${maxRows} data rows.`,
      422,
      'IMPORT_ROW_LIMIT_EXCEEDED',
    );
  }

  return rows;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&amp;/g, '&');
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function extractZipEntries(zipBuffer: Buffer): Map<string, Buffer> {
  // Verify PK signature
  if (zipBuffer.length < 22 || zipBuffer.readUInt32LE(0) !== 0x04034b50) {
    throw new AppError('Invalid XLSX/ZIP file signature.', 422, 'INVALID_XLSX_FILE');
  }

  // Locate End of Central Directory (EOCD)
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  for (let pos = zipBuffer.length - 22; pos >= minOffset; pos--) {
    if (zipBuffer.readUInt32LE(pos) === 0x06054b50) {
      eocdOffset = pos;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new AppError('Malformed XLSX archive: missing central directory.', 422, 'INVALID_XLSX_FILE');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const entries = new Map<string, Buffer>();
  let cursor = cdOffset;
  let totalDecompressed = 0;
  const maxDecompressed = 20 * 1024 * 1024; // zip-bomb safety ceiling (20 MB)

  for (let i = 0; i < totalEntries && cursor + 46 <= zipBuffer.length; i++) {
    if (zipBuffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const compression = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
    const nameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);
    const fileName = zipBuffer.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;

    if (uncompressedSize > maxDecompressed || totalDecompressed + uncompressedSize > maxDecompressed) {
      throw new AppError('XLSX decompressed payload exceeds safe limit.', 422, 'XLSX_TOO_LARGE');
    }

    if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue;
    }
    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = zipBuffer.subarray(dataStart, dataStart + compressedSize);

    let outBuf: Buffer;
    if (compression === 0) {
      outBuf = rawSlice;
    } else if (compression === 8) {
      outBuf = zlib.inflateRawSync(rawSlice, { maxOutputLength: maxDecompressed });
    } else {
      continue;
    }
    totalDecompressed += outBuf.length;
    entries.set(fileName, outBuf);
  }

  return entries;
}

/**
 * Pure-Node XLSX sheet parser (zero external ZIP/XML vulnerabilities, zip-bomb bounded).
 */
export function parseXlsxRows(xlsxBuffer: Buffer, maxRows = 500): string[][] {
  const entries = extractZipEntries(xlsxBuffer);
  const sharedStringsBuf = entries.get('xl/sharedStrings.xml');
  const sharedStrings: string[] = [];

  if (sharedStringsBuf) {
    const ssXml = sharedStringsBuf.toString('utf8');
    const siMatches = ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g);
    for (const match of siMatches) {
      const tMatches = [...match[1].matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)];
      sharedStrings.push(tMatches.map((m) => decodeXmlEntities(m[1])).join(''));
    }
  }

  const sheetKey =
    entries.has('xl/worksheets/sheet1.xml')
      ? 'xl/worksheets/sheet1.xml'
      : [...entries.keys()].find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));

  if (!sheetKey) {
    throw new AppError('No worksheet found inside XLSX file.', 422, 'INVALID_XLSX_FILE');
  }

  const sheetXml = entries.get(sheetKey)!.toString('utf8');
  const rows: string[][] = [];
  const rowMatches = sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g);

  for (const rowMatch of rowMatches) {
    const rowValues: string[] = [];
    const cellMatches = rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g);
    for (const cellMatch of cellMatches) {
      const attrs = cellMatch[1];
      const inner = cellMatch[2];
      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const colIdx = refMatch ? columnLettersToIndex(refMatch[1].toUpperCase()) : rowValues.length;
      const cellType = typeMatch ? typeMatch[1] : 'n';

      let val = '';
      if (cellType === 'inlineStr') {
        const tMatches = [...inner.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)];
        val = tMatches.map((m) => decodeXmlEntities(m[1])).join('');
      } else {
        const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const sIdx = Number(rawVal);
          val = Number.isInteger(sIdx) && sIdx >= 0 && sIdx < sharedStrings.length ? sharedStrings[sIdx] : '';
        } else {
          val = rawVal;
        }
      }

      while (rowValues.length < colIdx) rowValues.push('');
      rowValues[colIdx] = val;
    }

    if (rowValues.some((v) => v.trim() !== '')) {
      rows.push(rowValues);
      if (rows.length > maxRows + 1) {
        throw new AppError(
          `Import spreadsheet exceeds the maximum limit of ${maxRows} data rows.`,
          422,
          'IMPORT_ROW_LIMIT_EXCEEDED',
        );
      }
    }
  }

  return rows;
}

export function parseCustomerSpreadsheetUpload(
  buffer: Buffer,
  originalFilename: string,
  maxRows = 500,
): { headers: string[]; rows: Record<string, string>[] } {
  const lower = originalFilename.toLowerCase();
  let matrix: string[][];

  if (lower.endsWith('.xlsx')) {
    matrix = parseXlsxRows(buffer, maxRows);
  } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    matrix = parseCsvRows(buffer.toString('utf8'), maxRows);
  } else {
    throw new AppError(
      'Unsupported import file format. Please upload a .csv or .xlsx file.',
      422,
      'UNSUPPORTED_IMPORT_FORMAT',
    );
  }

  if (matrix.length < 2) {
    throw new AppError(
      'Import file must include a header row and at least one customer data row.',
      422,
      'EMPTY_IMPORT_FILE',
    );
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const dataRows = matrix.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (cols[idx] ?? '').trim();
    });
    return obj;
  });

  return { headers, rows: dataRows };
}

export function normalizeImportPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = normalizeBangladeshPhone(trimmed);
  if (isValidBangladeshPhone(normalized)) return normalized;
  return null;
}

export function scoreDuplicateCustomerMatch(
  candidate: {
    phone?: string | null;
    whatsappNumber?: string | null;
    email?: string | null;
    companyName?: string | null;
    displayName?: string | null;
  },
  existing: {
    id: number;
    customerCode: string;
    displayName: string;
    companyName: string | null;
    phone: string;
    whatsappNumber: string | null;
    email: string | null;
    status: DuplicateCandidateMatch['status'];
  },
): DuplicateCandidateMatch | null {
  const reasons: DuplicateCandidateMatch['matchReasons'] = [];
  let score = 0;

  const candPhone = candidate.phone ? normalizeBangladeshPhone(candidate.phone) : '';
  const candWa = candidate.whatsappNumber ? normalizeBangladeshPhone(candidate.whatsappNumber) : '';
  const candEmail = candidate.email ? candidate.email.trim().toLowerCase() : '';
  const candCompany = candidate.companyName ? candidate.companyName.trim().toLowerCase() : '';
  const candName = candidate.displayName ? candidate.displayName.trim().toLowerCase() : '';

  const exPhone = existing.phone ? normalizeBangladeshPhone(existing.phone) : '';
  const exWa = existing.whatsappNumber ? normalizeBangladeshPhone(existing.whatsappNumber) : '';
  const exEmail = existing.email ? existing.email.trim().toLowerCase() : '';
  const exCompany = existing.companyName ? existing.companyName.trim().toLowerCase() : '';
  const exName = existing.displayName ? existing.displayName.trim().toLowerCase() : '';

  if (candPhone && (candPhone === exPhone || candPhone === exWa)) {
    reasons.push('exact_phone');
    score += 70;
  }
  if (candWa && (candWa === exWa || candWa === exPhone)) {
    reasons.push('exact_whatsapp');
    score += 60;
  }
  if (candEmail && exEmail && candEmail === exEmail) {
    reasons.push('exact_email');
    score += 75;
  }
  if (candCompany && exCompany && candCompany === exCompany) {
    reasons.push('exact_company_name');
    score += 55;
  }
  if (candName && exName && (candName === exName || (candName.length >= 4 && exName.includes(candName)))) {
    reasons.push('similar_name');
    score += 25;
  }

  if (reasons.length === 0) return null;

  return {
    customerId: existing.id,
    customerCode: existing.customerCode,
    displayName: existing.displayName,
    companyName: existing.companyName,
    phone: existing.phone,
    email: existing.email,
    status: existing.status,
    matchReasons: reasons,
    score: Math.min(100, score),
  };
}

/**
 * Phase 09 Section 27 Credit Control Guard:
 * Authoritative credit balances belong to Phase 12 double-entry customer_ledgers.
 * Never falsely report available credit or auto-approve credit from partial/incomplete ledgers.
 */
export function evaluateCreditControlReadiness(input: {
  creditEligible: boolean;
  creditStatus: CreditStatus;
  creditLimit: number;
  operationalUnpaidOrdersTotal: number;
}): CreditControlAssessment {
  return {
    creditEligible: input.creditEligible,
    creditStatus: input.creditStatus,
    creditLimit: input.creditLimit,
    operationalUnpaidOrdersTotal: Number(input.operationalUnpaidOrdersTotal.toFixed(2)),
    authoritativeCreditAvailable: false,
    reasonCode: 'PHASE_12_LEDGER_REQUIRED',
    manualReviewRequired: true,
    messageEn:
      'Authoritative customer credit balance & ledger reconciliation require Phase 12 Accounting & Payments. Operational unpaid order totals are shown for manual credit review only.',
    messageBn:
      'চূড়ান্ত ক্রেডিট ব্যালেন্স ও লেজার সমন্বয়ের জন্য ফেজ ১২ অ্যাকাউন্টিং ও পেমেন্ট মডিউল প্রয়োজন। ম্যানুয়াল রিভিউয়ের জন্য কেবল অর্ডারভিত্তিক বকেয়ার তথ্য দেখানো হচ্ছে।',
  };
}

export function canActorViewAllCustomers(actor: AuthContextData): boolean {
  return (
    actor.roles.includes('super_admin') ||
    actor.roles.includes('admin') ||
    actor.roles.includes('manager') ||
    actor.roles.includes('accountant') ||
    actor.permissions.includes('customers.view_all')
  );
}

export function canActorAccessCustomerRecord(
  actor: AuthContextData,
  record: { assignedSalesExecutiveId: number | null; createdBy: number | null },
): boolean {
  if (canActorViewAllCustomers(actor)) return true;
  return (
    record.assignedSalesExecutiveId === actor.user.id ||
    record.createdBy === actor.user.id
  );
}
