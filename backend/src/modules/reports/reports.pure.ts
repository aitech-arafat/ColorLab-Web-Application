import zlib from 'node:zlib';

export type ReportCategory =
  | 'executive'
  | 'sales'
  | 'customers'
  | 'catalog'
  | 'artwork'
  | 'production'
  | 'inventory'
  | 'purchases'
  | 'payments'
  | 'accounting'
  | 'delivery';

export type ReportExportFormat = 'csv' | 'xlsx' | 'print';

export interface ReportDefinition {
  key: string;
  category: ReportCategory;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  requiredPermissions: string[];
  supportsDateRange: boolean;
  supportsExport: boolean;
}

export const REPORT_REGISTRY: ReportDefinition[] = [
  {
    key: 'executive_overview',
    category: 'executive',
    titleEn: 'Executive Business Overview',
    titleBn: 'এক্সিকিউটিভ বিজনেস ওভারভিউ',
    descriptionEn: 'Cross-module summary of orders, customers, production, inventory, payments, and shipments.',
    descriptionBn: 'অর্ডার, কাস্টমার, প্রোডাকশন, ইনভেন্টরি, পেমেন্ট ও ডেলিভারির সমন্বিত সারসংক্ষেপ।',
    requiredPermissions: ['reports.view_executive', 'reports.view_operational', 'reports.view_financial'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'sales_orders',
    category: 'sales',
    titleEn: 'Orders & Sales Summary',
    titleBn: 'অর্ডার ও বিক্রয় সারসংক্ষেপ',
    descriptionEn: 'Order volume, statuses, and values grouped by Asia/Dhaka date range.',
    descriptionBn: 'তারিখ ও অবস্থা অনুযায়ী অর্ডারের সংখ্যা ও মূল্য বিবরণী।',
    requiredPermissions: ['reports.view_sales', 'reports.view_operational', 'orders.view_all'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'sales_quotations',
    category: 'sales',
    titleEn: 'Custom Quotations Pipeline',
    titleBn: 'কাস্টম কোটেশন পাইপলাইন',
    descriptionEn: 'Quotation statuses, conversion counts, and pending follow-ups.',
    descriptionBn: 'কোটেশনের অবস্থা, রূপান্তর হার ও অপেক্ষমাণ অনুরোধ।',
    requiredPermissions: ['reports.view_sales', 'reports.view_operational', 'quotations.view_all'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'customers_overview',
    category: 'customers',
    titleEn: 'Customers & CRM Activity',
    titleBn: 'কাস্টমার ও সিআরএম কার্যক্রম',
    descriptionEn: 'Customer counts by group, inquiries, overdue follow-ups, and service issues.',
    descriptionBn: 'গ্রুপ অনুযায়ী কাস্টমার, অনুসন্ধান, ফলো-আপ ও সার্ভিস সমস্যা।',
    requiredPermissions: ['reports.view_customers', 'reports.view_operational', 'customers.view_all'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'catalog_products',
    category: 'catalog',
    titleEn: 'Product & Category Performance',
    titleBn: 'পণ্য ও ক্যাটাগরি পারফরম্যান্স',
    descriptionEn: 'Units ordered and order count per printing product and category.',
    descriptionBn: 'পণ্য ও ক্যাটাগরি অনুযায়ী অর্ডার সংখ্যা ও মোট পরিমাণ।',
    requiredPermissions: ['reports.view_sales', 'reports.view_operational', 'products.view'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'artwork_queue',
    category: 'artwork',
    titleEn: 'Artwork & Prepress Workload',
    titleBn: 'আর্টওয়ার্ক ও প্রি-প্রেস ওয়ার্কলোড',
    descriptionEn: 'Design requests by approval stage and designer workload distribution.',
    descriptionBn: 'অনুমোদনের ধাপ ও ডিজাইনার অনুযায়ী কাজের বণ্টন।',
    requiredPermissions: ['reports.view_operational', 'artwork.view_all'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'production_jobs',
    category: 'production',
    titleEn: 'Production Jobs & QC Summary',
    titleBn: 'প্রোডাকশন জব ও কিউসি সারসংক্ষেপ',
    descriptionEn: 'Job cards across 10 production stages, QC pass/fail counts, and rework volume.',
    descriptionBn: '১০টি ধাপ অনুযায়ী জব কার্ড, কিউসি ফলাফল ও রিওয়ার্ক।',
    requiredPermissions: ['reports.view_production', 'production.view_reports', 'production.view_all'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'inventory_stock',
    category: 'inventory',
    titleEn: 'Inventory Stock & Low-Stock Alerts',
    titleBn: 'ইনভেন্টরি স্টক ও কম স্টক তালিকা',
    descriptionEn: 'Current stock balances across warehouses and items below reorder threshold.',
    descriptionBn: 'ওয়্যারহাউস অনুযায়ী বর্তমান মজুত ও রি-অর্ডার সতর্কতা।',
    requiredPermissions: ['reports.view_inventory', 'inventory.view'],
    supportsDateRange: false,
    supportsExport: true,
  },
  {
    key: 'purchases_orders',
    category: 'purchases',
    titleEn: 'Supplier & Purchase Orders',
    titleBn: 'সাপ্লায়ার ও ক্রয়াদেশ রিপোর্ট',
    descriptionEn: 'Purchase order statuses, GRN receipts, and supplier order volume.',
    descriptionBn: 'ক্রয়াদেশের অবস্থা, জিআরএন গ্রহণ ও সাপ্লায়ার লেনদেন।',
    requiredPermissions: ['reports.view_inventory', 'purchases.view'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'payments_collections',
    category: 'payments',
    titleEn: 'Payments & Verification Summary',
    titleBn: 'পেমেন্ট ও যাচাই সারসংক্ষেপ',
    descriptionEn: 'Recorded and verified payments grouped by payment method and status.',
    descriptionBn: 'পদ্ধতি ও অবস্থা অনুযায়ী প্রাপ্ত ও যাচাইকৃত পেমেন্ট।',
    requiredPermissions: ['reports.view_financial', 'payments.view_all'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'accounting_ledger_summary',
    category: 'accounting',
    titleEn: 'Accounting Journal & Trial Summary',
    titleBn: 'হিসাব জার্নাল ও ট্রায়াল সারসংক্ষেপ',
    descriptionEn: 'Posted double-entry journal counts and debits/credits totals from live accounts.',
    descriptionBn: 'পোস্ট করা জার্নাল এন্ট্রি ও ডেবিট/ক্রেডিট যোগফল।',
    requiredPermissions: ['reports.view_financial', 'accounting.view'],
    supportsDateRange: true,
    supportsExport: true,
  },
  {
    key: 'delivery_shipments',
    category: 'delivery',
    titleEn: 'Delivery, Couriers & COD Settlement',
    titleBn: 'ডেলিভারি, কুরিয়ার ও সিওডি সেটেলমেন্ট',
    descriptionEn: 'Shipments by status, courier distribution, failed attempts, and COD collection status.',
    descriptionBn: 'অবস্থা ও কুরিয়ার অনুযায়ী শিপমেন্ট ও সিওডি হিসাব।',
    requiredPermissions: ['reports.view_delivery', 'delivery.view_reports', 'delivery.view_all'],
    supportsDateRange: true,
    supportsExport: true,
  },
];

export function getReportDefinition(reportKey: string): ReportDefinition | null {
  return REPORT_REGISTRY.find((r) => r.key === reportKey) ?? null;
}

export function canAccessReport(report: ReportDefinition, userPermissions: readonly string[]): boolean {
  const permSet = new Set(userPermissions);
  return report.requiredPermissions.some((req) => permSet.has(req));
}

/**
 * Neutralizes spreadsheet formula injection (CSV/XLSX) for untrusted text cells.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  if (/^[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

export function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function buildCsvDocument(columns: string[], rows: Array<Record<string, unknown>>): string {
  const header = columns.map(escapeCsvCell).join(',');
  const body = rows.map((row) => columns.map((col) => escapeCsvCell(row[col])).join(','));
  // Prepend UTF-8 BOM for clean Bengali rendering in Excel
  return `\uFEFF${[header, ...body].join('\r\n')}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function columnIndexToExcelRef(index: number): string {
  let n = index + 1;
  let ref = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    ref = String.fromCharCode(65 + rem) + ref;
    n = Math.floor((n - 1) / 26);
  }
  return ref;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed);
    const checksum = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

/**
 * Generates a genuine OOXML (.xlsx) workbook with zero external dependencies
 * and full formula-injection neutralization.
 */
export function buildXlsxBuffer(params: {
  sheetName: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
}): Buffer {
  const safeSheetName = params.sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Report';

  const xmlRows: string[] = [];
  // Header row (style index 1 = bold navy)
  const headerCells = params.columns
    .map((col, idx) => {
      const ref = `${columnIndexToExcelRef(idx)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t>${escapeXml(sanitizeSpreadsheetCell(col))}</t></is></c>`;
    })
    .join('');
  xmlRows.push(`<row r="1">${headerCells}</row>`);

  params.rows.forEach((row, rIdx) => {
    const excelRow = rIdx + 2;
    const cells = params.columns
      .map((col, cIdx) => {
        const ref = `${columnIndexToExcelRef(cIdx)}${excelRow}`;
        const val = row[col];
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(sanitizeSpreadsheetCell(val))}</t></is></c>`;
      })
      .join('');
    xmlRows.push(`<row r="${excelRow}">${cells}</row>`);
  });

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${xmlRows.join('')}</sheetData>
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF142B4A"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  return buildZipArchive([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypesXml, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rootRelsXml, 'utf8') },
    { name: 'xl/workbook.xml', data: Buffer.from(workbookXml, 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(workbookRelsXml, 'utf8') },
    { name: 'xl/styles.xml', data: Buffer.from(stylesXml, 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sheetXml, 'utf8') },
  ]);
}

function escapeHtmlBasic(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildPrintableReportHtml(params: {
  title: string;
  subtitle: string;
  businessName?: string;
  businessAddress?: string;
  businessPhone?: string;
  generatedAtDhaka: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  language?: 'en' | 'bn';
}): string {
  const isBn = params.language === 'bn';
  const bName = escapeHtmlBasic(params.businessName || 'ColorLab Printers');
  const bAddr = escapeHtmlBasic(params.businessAddress || 'Laksam Bypass, Cumilla, Bangladesh');
  const bPhone = escapeHtmlBasic(params.businessPhone || '01575820538');
  const thead = params.columns
    .map(
      (c) =>
        `<th style="text-align:left;padding:8px 10px;background:#142B4A;color:#fff;font-size:11px;border:1px solid #142B4A;">${escapeHtmlBasic(c)}</th>`,
    )
    .join('');
  const tbody =
    params.rows.length === 0
      ? `<tr><td colspan="${Math.max(1, params.columns.length)}" style="padding:18px;text-align:center;color:#64748b;font-size:12px;">${isBn ? 'নির্বাচিত সময়সীমায় কোনো রেকর্ড পাওয়া যায়নি।' : 'No records found for the selected filters.'}</td></tr>`
      : params.rows
          .map(
            (r, i) =>
              `<tr style="background:${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">${params.columns
                .map(
                  (c) =>
                    `<td style="padding:7px 10px;border:1px solid #e2e8f0;font-size:11px;color:#1e293b;">${escapeHtmlBasic(r[c])}</td>`,
                )
                .join('')}</tr>`,
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtmlBasic(params.title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: 'Plus Jakarta Sans', 'Hind Siliguri', Arial, sans-serif; color: #142B4A; margin: 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 14px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #F28C28;padding-bottom:10px;margin-bottom:14px;">
    <div>
      <div style="font-size:20px;font-weight:800;color:#142B4A;">${bName}</div>
      <div style="font-size:11px;color:#475569;">${bAddr} · ${bPhone}</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#475569;">
      <div style="font-weight:700;color:#142B4A;">${escapeHtmlBasic(params.title)}</div>
      <div>${escapeHtmlBasic(params.subtitle)}</div>
      <div>${isBn ? 'তৈরির সময়' : 'Generated'}: ${escapeHtmlBasic(params.generatedAtDhaka)} (Asia/Dhaka)</div>
    </div>
  </div>
  <table>
    <thead><tr>${thead}</tr></thead>
    <tbody>${tbody}</tbody>
  </table>
  <div style="margin-top:14px;font-size:10px;color:#64748b;display:flex;justify-content:space-between;">
    <span>${isBn ? 'মোট সারি' : 'Total rows'}: ${params.rows.length}</span>
    <span>${bName} — ${isBn ? 'লাইভ MySQL রিপোর্ট' : 'Live Database Report'}</span>
  </div>
</body>
</html>`;
}
