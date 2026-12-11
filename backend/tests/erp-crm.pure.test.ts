import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeComparisonPercent,
  getDhakaCalendarParts,
  resolveDhakaDateRange,
} from '../src/modules/dashboard/dashboard.dateRange.js';
import {
  canActorAccessCustomerRecord,
  evaluateCreditControlReadiness,
  generateCsvContent,
  neutralizeSpreadsheetFormula,
  normalizeImportPhone,
  parseCsvRows,
  parseCustomerSpreadsheetUpload,
  parseXlsxRows,
  scoreDuplicateCustomerMatch,
} from '../src/modules/customers/customers.pure.js';
import {
  resolveSafeCustomerDocumentPath,
  sniffCustomerDocumentMime,
} from '../src/modules/crm/crm.storage.js';
import type { AuthContextData } from '../src/modules/auth/auth.types.js';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildMinimalZip(entries: { name: string; content: string }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // STORE
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function makeActor(overrides: Partial<AuthContextData> = {}): AuthContextData {
  return {
    sessionId: 'test-session',
    user: {
      id: 10,
      uuid: 'u-10',
      fullName: 'Sales Exec',
      email: 'sales@colorlab.local',
      phone: '01700000000',
      status: 'active',
      preferredLanguage: 'en',
      avatarPath: null,
      emailVerified: true,
      lastLoginAt: null,
    },
    roles: ['sales_executive'],
    permissions: ['customers.view', 'customers.create'],
    lastReauthAt: null,
    ...overrides,
  };
}

test('Phase 09 pure logic: resolves Asia/Dhaka date presets accurately across UTC midnight boundaries', () => {
  // 2026-06-15 20:30:00 UTC is 2026-06-16 02:30:00 Asia/Dhaka (UTC+6)
  const utcNow = new Date('2026-06-15T20:30:00Z');
  const dhakaParts = getDhakaCalendarParts(utcNow);
  assert.equal(dhakaParts.year, 2026);
  assert.equal(dhakaParts.month, 6);
  assert.equal(dhakaParts.day, 16);

  const todayRange = resolveDhakaDateRange({ preset: 'today', now: utcNow });
  assert.equal(todayRange.startDateDhaka, '2026-06-16');
  assert.equal(todayRange.endDateDhaka, '2026-06-16');
  assert.equal(todayRange.startUtcSql, '2026-06-15 18:00:00');
  assert.equal(todayRange.endUtcSql, '2026-06-16 17:59:59');
  assert.equal(todayRange.daySpan, 1);

  const monthRange = resolveDhakaDateRange({ preset: 'previous_month', now: utcNow });
  assert.equal(monthRange.startDateDhaka, '2026-05-01');
  assert.equal(monthRange.endDateDhaka, '2026-05-31');
  assert.equal(monthRange.daySpan, 31);

  assert.throws(
    () => resolveDhakaDateRange({ preset: 'custom', from: '2026-06-20', to: '2026-06-10' }),
    /Start date cannot be after end date/i,
  );
  assert.throws(
    () => resolveDhakaDateRange({ preset: 'custom', from: '2025-01-01', to: '2026-06-01' }),
    /cannot exceed 366 days/i,
  );

  assert.equal(computeComparisonPercent(150, 100), 50);
  assert.equal(computeComparisonPercent(75, 100), -25);
  assert.equal(computeComparisonPercent(10, 0), null);
});

test('Phase 09 pure logic: neutralizes CSV/Excel formula injection and round-trips UTF-8 Bengali CSV', () => {
  assert.equal(neutralizeSpreadsheetFormula('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(neutralizeSpreadsheetFormula('+cmd|calc'), "'+cmd|calc");
  assert.equal(neutralizeSpreadsheetFormula('  -1+1'), "'  -1+1");
  assert.equal(neutralizeSpreadsheetFormula('@HYPERLINK'), "'@HYPERLINK");
  assert.equal(neutralizeSpreadsheetFormula('Cumilla Press'), 'Cumilla Press');

  const csv = generateCsvContent(
    [
      { key: 'name', header: 'Name' },
      { key: 'note', header: 'Note' },
    ],
    [
      { name: 'মদিনা প্রিন্টিং', note: '=cmd|payload' },
      { name: 'Padma "Digital", Ltd.', note: 'Normal' },
    ],
  );
  assert.ok(csv.startsWith('\uFEFF'));

  const parsed = parseCsvRows(csv);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1][0], 'মদিনা প্রিন্টিং');
  assert.equal(parsed[1][1], "'=cmd|payload");
  assert.equal(parsed[2][0], 'Padma "Digital", Ltd.');
});

test('Phase 09 pure logic: parses valid XLSX worksheets safely and rejects invalid signatures', () => {
  const xlsxBuf = buildMinimalZip([
    {
      name: 'xl/sharedStrings.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?><sst><si><t>display_name</t></si><si><t>phone</t></si><si><t>Cumilla Traders</t></si></sst>',
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?><worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="inlineStr"><is><t>01575820538</t></is></c></row></sheetData></worksheet>',
    },
  ]);

  const matrix = parseXlsxRows(xlsxBuf);
  assert.deepEqual(matrix, [
    ['display_name', 'phone'],
    ['Cumilla Traders', '01575820538'],
  ]);

  const parsed = parseCustomerSpreadsheetUpload(xlsxBuf, 'customers.xlsx');
  assert.deepEqual(parsed.headers, ['display_name', 'phone']);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].display_name, 'Cumilla Traders');
  assert.equal(parsed.rows[0].phone, '01575820538');

  assert.throws(
    () => parseXlsxRows(Buffer.from('not-a-zip')),
    /Invalid XLSX\/ZIP file signature/i,
  );
});

test('Phase 09 pure logic: normalizes BD phones, detects duplicate customers, and enforces Phase 12 credit guard & RBAC visibility', () => {
  assert.equal(normalizeImportPhone('+8801575820538'), '01575820538');
  assert.equal(normalizeImportPhone('01712345678'), '01712345678');
  assert.equal(normalizeImportPhone('invalid-phone'), null);

  const dup = scoreDuplicateCustomerMatch(
    { phone: '+8801575820538', email: 'ORDERS@EXAMPLE.COM' },
    {
      id: 42,
      customerCode: 'CLP-CUS-2026-000042',
      displayName: 'Example Press',
      companyName: 'Example Press Ltd',
      phone: '01575820538',
      whatsappNumber: null,
      email: 'orders@example.com',
      status: 'active',
    },
  );
  assert.ok(dup);
  assert.ok(dup.matchReasons.includes('exact_phone'));
  assert.ok(dup.matchReasons.includes('exact_email'));
  assert.equal(dup.score, 100);

  const credit = evaluateCreditControlReadiness({
    creditEligible: true,
    creditStatus: 'approved',
    creditLimit: 50000,
    operationalUnpaidOrdersTotal: 12345.678,
  });
  assert.equal(credit.authoritativeCreditAvailable, false);
  assert.equal(credit.reasonCode, 'PHASE_12_LEDGER_REQUIRED');
  assert.equal(credit.manualReviewRequired, true);
  assert.equal(credit.operationalUnpaidOrdersTotal, 12345.68);

  const salesExec = makeActor({ user: { ...makeActor().user, id: 10 } });
  assert.equal(
    canActorAccessCustomerRecord(salesExec, { assignedSalesExecutiveId: 10, createdBy: 1 }),
    true,
  );
  assert.equal(
    canActorAccessCustomerRecord(salesExec, { assignedSalesExecutiveId: 99, createdBy: 99 }),
    false,
  );

  const manager = makeActor({
    roles: ['manager'],
    permissions: ['customers.view_all'],
  });
  assert.equal(
    canActorAccessCustomerRecord(manager, { assignedSalesExecutiveId: 99, createdBy: 99 }),
    true,
  );
});

test('Phase 09 pure logic: blocks document path traversal and validates file magic bytes', () => {
  assert.throws(
    () => resolveSafeCustomerDocumentPath('../etc/passwd'),
    /Invalid customer document path detected/i,
  );
  assert.throws(
    () => sniffCustomerDocumentMime(Buffer.from('MZfake-exe'), 'po.pdf'),
    /PDF signature mismatch/i,
  );
  assert.equal(
    sniffCustomerDocumentMime(Buffer.from('%PDF-1.7\n'), 'po.pdf'),
    'application/pdf',
  );
});
