import crypto from 'node:crypto';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a compact, deterministic 21x21 inline SVG QR-style matrix encoding strictly
 * non-sensitive identifiers (Job Card Number & authenticated ERP path) — never PII or secret URLs.
 */
export function buildSafeQrMatrixSvg(payloadToken: string): string {
  const hash = crypto.createHash('sha256').update(payloadToken).digest();
  const size = 21;
  const cells: string[] = [];

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  const drawFinder = (r0: number, c0: number) => {
    cells.push(`<rect x="${c0}" y="${r0}" width="7" height="7" fill="#0f172a"/>`);
    cells.push(`<rect x="${c0 + 1}" y="${r0 + 1}" width="5" height="5" fill="#ffffff"/>`);
    cells.push(`<rect x="${c0 + 2}" y="${r0 + 2}" width="3" height="3" fill="#0f172a"/>`);
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let bitIndex = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (isFinder(r, c)) continue;
      const byteVal = hash[(bitIndex >> 3) % hash.length];
      const bit = (byteVal >> (bitIndex & 7)) & 1;
      bitIndex += 1;
      if (bit === 1) {
        cells.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#0f172a"/>`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="72" height="72" role="img" aria-label="Job Card Reference QR">${cells.join('')}</svg>`;
}

export function renderPrintableJobCardHtml(data: {
  jobNumber: string;
  jobCardNumber: string;
  activeVersionNumber: number;
  orderNumber: string;
  trackingId: string;
  customerDisplayName: string;
  priority: string;
  status: string;
  dueAt: string | null;
  productNameEn: string;
  productNameBn: string;
  skuSnapshot: string | null;
  quantityTarget: number;
  finishedDimensions: string | null;
  paperTypeName: string | null;
  paperGsm: number | null;
  parentSheetDimensions: string | null;
  printingTechnology: string | null;
  printingColors: string | null;
  printingSides: string | null;
  pageCount: number | null;
  bleedMm: number | null;
  plateCountRequired: number | null;
  approvedArtworkVersionNumber: number | null;
  finishingInstructions: string | null;
  packagingInstructions: string | null;
  qcRequirements: string | null;
  specialInstructions: string | null;
  assignedStaffName: string | null;
  assignedManagerName: string | null;
  qrToken: string;
  operations: Array<{
    sequenceOrder: number;
    taskNameEn: string;
    taskNameBn: string | null;
    stageKey: string;
    status: string;
    machineName: string | null;
    staffName: string | null;
  }>;
  materials: Array<{
    materialName: string;
    measurementUnitCode: string;
    netRequiredQuantity: number;
    plannedWastageQuantity: number;
    setupWastageQuantity: number;
    plannedQuantity: number;
  }>;
}): string {
  const safeQrPayload = `CLP-JC:${data.jobCardNumber}|JOB:${data.jobNumber}|ORD:${data.orderNumber}|TOK:${data.qrToken}`;
  const qrSvg = buildSafeQrMatrixSvg(safeQrPayload);
  const printedDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Job Card ${esc(data.jobCardNumber)} — ColorLab Printers</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', 'Noto Sans Bengali', Arial, sans-serif; color: #0f172a; margin: 0; font-size: 12px; line-height: 1.45; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
    .brand h1 { margin: 0; font-size: 18px; letter-spacing: 0.4px; }
    .brand p { margin: 2px 0 0; color: #475569; font-size: 11px; }
    .meta-box { text-align: right; display: flex; gap: 12px; align-items: center; }
    .badge { display: inline-block; padding: 2px 8px; border: 1px solid #0f172a; font-weight: 700; font-size: 11px; text-transform: uppercase; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
    .card { border: 1px solid #cbd5e1; padding: 8px 10px; }
    .card h2 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.4px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; font-size: 11px; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 18px; }
    .sign-box { border-top: 1px solid #475569; padding-top: 4px; font-size: 11px; color: #334155; }
    .footer { margin-top: 10px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <h1>COLORLAB PRINTERS — PRODUCTION JOB CARD / জব কার্ড</h1>
      <p>Laksam Bypass, Cumilla, Bangladesh | Press Desk: 01575820538 | Printed (Dhaka): ${esc(printedDate)}</p>
    </div>
    <div class="meta-box">
      <div>
        <div class="mono" style="font-size:14px;font-weight:700;">${esc(data.jobCardNumber)} (v${data.activeVersionNumber})</div>
        <div class="mono">Job: ${esc(data.jobNumber)} | Order: ${esc(data.orderNumber)}</div>
        <div style="margin-top:4px;"><span class="badge">${esc(data.priority)}</span> <span class="badge">${esc(data.status)}</span></div>
      </div>
      <div title="Safe Job Reference QR">${qrSvg}</div>
    </div>
  </div>

  <div class="grid-2">
    <div class="card">
      <h2>Product & Order / পণ্য ও অর্ডার</h2>
      <div><strong>Product:</strong> ${esc(data.productNameEn)} / ${esc(data.productNameBn)}</div>
      <div><strong>SKU:</strong> <span class="mono">${esc(data.skuSnapshot || 'Custom')}</span> | <strong>Client:</strong> ${esc(data.customerDisplayName)}</div>
      <div><strong>Target Qty / পরিমাণ:</strong> <strong>${data.quantityTarget.toLocaleString('en-US')}</strong> pcs | <strong>Due:</strong> ${esc(data.dueAt ? data.dueAt.slice(0, 10) : 'Standard')}</div>
      <div><strong>Approved Artwork:</strong> ${data.approvedArtworkVersionNumber ? `Version ${data.approvedArtworkVersionNumber} Verified` : 'No customer artwork required'}</div>
      <div><strong>Manager:</strong> ${esc(data.assignedManagerName || 'Unassigned')} | <strong>Operator:</strong> ${esc(data.assignedStaffName || 'Unassigned')}</div>
    </div>
    <div class="card">
      <h2>Print & Paper Specifications / প্রিন্ট ও কাগজের মাপ</h2>
      <div><strong>Finished Size:</strong> ${esc(data.finishedDimensions || 'Custom')} | <strong>Bleed:</strong> ${data.bleedMm ?? 3} mm</div>
      <div><strong>Paper / Stock:</strong> ${esc(data.paperTypeName || 'Standard')} ${data.paperGsm ? `(${data.paperGsm} GSM)` : ''}</div>
      <div><strong>Parent Sheet:</strong> ${esc(data.parentSheetDimensions || 'Configured at press')} | <strong>Plates:</strong> ${data.plateCountRequired ?? 0}</div>
      <div><strong>Technology:</strong> ${esc(data.printingTechnology || 'Commercial')} | <strong>Colors:</strong> ${esc(data.printingColors || 'CMYK')} | <strong>Sides:</strong> ${esc(data.printingSides || 'Standard')}</div>
      <div><strong>Pages:</strong> ${data.pageCount ?? 'N/A'} | <strong>Track Code:</strong> <span class="mono">${esc(data.trackingId)}</span></div>
    </div>
  </div>

  <div class="card" style="margin-bottom:12px;">
    <h2>Production Instructions / উৎপাদন ও ফিনিশিং নির্দেশনা</h2>
    <div><strong>Finishing:</strong> ${esc(data.finishingInstructions || 'As per order specifications')}</div>
    <div><strong>Packaging:</strong> ${esc(data.packagingInstructions || 'Protective carton / bundle packaging')}</div>
    <div><strong>QC Standards:</strong> ${esc(data.qcRequirements || 'Standard commercial inspection checklist')}</div>
    ${data.specialInstructions ? `<div><strong>Special Notes:</strong> ${esc(data.specialInstructions)}</div>` : ''}
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:36px;">#</th>
        <th>Operation / ধাপ</th>
        <th>Stage</th>
        <th>Machine</th>
        <th>Assigned Staff</th>
        <th>Status / Check</th>
      </tr>
    </thead>
    <tbody>
      ${data.operations
        .map(
          (op) => `<tr>
            <td class="mono">${op.sequenceOrder}</td>
            <td><strong>${esc(op.taskNameEn)}</strong>${op.taskNameBn ? `<br/><span style="color:#475569;">${esc(op.taskNameBn)}</span>` : ''}</td>
            <td class="mono">${esc(op.stageKey)}</td>
            <td>${esc(op.machineName || '—')}</td>
            <td>${esc(op.staffName || '—')}</td>
            <td class="mono">${esc(op.status)}</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table>

  <table>
    <thead>
      <tr>
        <th>Material / কাঁচামাল</th>
        <th>Unit</th>
        <th>Net Qty</th>
        <th>Planned Waste</th>
        <th>Setup Waste</th>
        <th>Total Planned</th>
      </tr>
    </thead>
    <tbody>
      ${
        data.materials.length > 0
          ? data.materials
              .map(
                (m) => `<tr>
                  <td>${esc(m.materialName)}</td>
                  <td class="mono">${esc(m.measurementUnitCode)}</td>
                  <td class="mono">${m.netRequiredQuantity}</td>
                  <td class="mono">${m.plannedWastageQuantity}</td>
                  <td class="mono">${m.setupWastageQuantity}</td>
                  <td class="mono"><strong>${m.plannedQuantity}</strong></td>
                </tr>`,
              )
              .join('')
          : '<tr><td colspan="6">Material requirements pending confirmation.</td></tr>'
      }
    </tbody>
  </table>

  <div class="sign-grid">
    <div class="sign-box">Pre-Press / Press Operator Sign & Date</div>
    <div class="sign-box">Quality Control Inspector Sign & Date</div>
    <div class="sign-box">Production Manager Release Sign</div>
  </div>

  <div class="footer">
    <span>ColorLab Printers Internal Manufacturing Document — No Customer Financial/Contact PII Included</span>
    <span class="mono">Verify in ERP: /admin/production?jobCard=${esc(data.jobCardNumber)}</span>
  </div>
</body>
</html>`;
}
