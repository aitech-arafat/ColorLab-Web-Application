import { escapeHtml } from '../../utils/sanitizeText.js';

function fmtBdt(value: number): string {
  return `৳${Number(value || 0).toLocaleString('en-BD', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const PRINT_STYLES = `
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', 'Noto Sans Bengali', Arial, sans-serif; color: #142B4A; margin: 0; padding: 24px; background: #fff; font-size: 12.5px; line-height: 1.5; }
    .sheet { max-width: 820px; margin: 0 auto; border: 1px solid #DCE3EC; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #142B4A; padding-bottom: 16px; margin-bottom: 20px; }
    .brand h1 { margin: 0; font-size: 22px; color: #142B4A; letter-spacing: 0.4px; }
    .brand p { margin: 3px 0 0; color: #4A5D75; font-size: 12px; }
    .doc-meta { text-align: right; }
    .doc-badge { display: inline-block; background: #F28C28; color: #fff; font-weight: 700; padding: 4px 10px; font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; }
    .doc-meta h2 { margin: 6px 0 4px; font-size: 17px; color: #142B4A; }
    .doc-meta p { margin: 2px 0; font-size: 12px; color: #4A5D75; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
    .box { background: #F7F8FA; border: 1px solid #E5EAF0; padding: 12px 14px; }
    .box h3 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748B; }
    .box p { margin: 2px 0; font-size: 12.5px; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0 18px; }
    th { background: #142B4A; color: #fff; text-align: left; padding: 8px 10px; font-size: 11.5px; font-weight: 600; }
    td { border-bottom: 1px solid #E5EAF0; padding: 8px 10px; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .totals { width: 300px; margin-left: auto; border-top: 2px solid #142B4A; }
    .totals tr td { padding: 6px 10px; border-bottom: 1px solid #EEF2F6; }
    .totals .grand td { font-weight: 700; font-size: 14px; background: #F7F8FA; color: #142B4A; border-top: 1px solid #142B4A; }
    .footer { margin-top: 30px; display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px dashed #CBD5E1; padding-top: 16px; font-size: 11.5px; color: #64748B; }
    .sig { text-align: center; width: 180px; }
    .sig-line { border-top: 1px solid #142B4A; margin-top: 34px; padding-top: 4px; color: #142B4A; font-weight: 600; }
    @media print { body { padding: 0; } .sheet { border: none; padding: 0; } .no-print { display: none; } }
  </style>
`;

export function renderPrintableSalesInvoiceHtml(data: {
  invoiceNumber: string;
  invoiceType: 'proforma' | 'commercial';
  invoiceStatus: string;
  issueDate: string;
  dueDate: string | null;
  orderNumber: string;
  customerName: string;
  customerCompany: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  vatBinNumber: string | null;
  tinNumber: string | null;
  items: Array<{
    descriptionEn: string;
    descriptionBn?: string | null;
    quantity: number;
    unitPrice: number;
    discountAmount: number;
    taxAmount: number;
    lineTotal: number;
  }>;
  subtotalAmount: number;
  discountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  creditNoteAmount: number;
  dueAmount: number;
  notes: string | null;
}): string {
  const titleEn = data.invoiceType === 'proforma' ? 'PROFORMA INVOICE' : 'TAX / COMMERCIAL INVOICE';
  const titleBn = data.invoiceType === 'proforma' ? 'প্রোফরমা ইনভয়েস' : 'বাণিজ্যিক ইনভয়েস';

  const rowsHtml = data.items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>
          <strong>${escapeHtml(item.descriptionEn)}</strong>
          ${item.descriptionBn ? `<div style="color:#64748B;font-size:11.5px">${escapeHtml(item.descriptionBn)}</div>` : ''}
        </td>
        <td class="num">${Number(item.quantity).toFixed(2)}</td>
        <td class="num">${fmtBdt(item.unitPrice)}</td>
        <td class="num">${fmtBdt(item.discountAmount)}</td>
        <td class="num">${fmtBdt(item.taxAmount)}</td>
        <td class="num"><strong>${fmtBdt(item.lineTotal)}</strong></td>
      </tr>
    `,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.invoiceNumber)} — ColorLab Printers</title>
  ${PRINT_STYLES}
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <h1>COLORLAB PRINTERS | কালারল্যাব প্রিন্টার্স</h1>
        <p>Laksam Bypass, Cumilla, Bangladesh • Phone: 01575820538</p>
        ${data.vatBinNumber ? `<p>VAT BIN: ${escapeHtml(data.vatBinNumber)}</p>` : ''}
        ${data.tinNumber ? `<p>TIN: ${escapeHtml(data.tinNumber)}</p>` : ''}
      </div>
      <div class="doc-meta">
        <span class="doc-badge">${titleEn} • ${titleBn}</span>
        <h2>${escapeHtml(data.invoiceNumber)}</h2>
        <p>Order Ref: <strong>${escapeHtml(data.orderNumber)}</strong></p>
        <p>Issue Date: ${escapeHtml(data.issueDate)} ${data.dueDate ? `| Due: ${escapeHtml(data.dueDate)}` : ''}</p>
        <p>Status: <strong>${escapeHtml(data.invoiceStatus.toUpperCase())}</strong></p>
      </div>
    </div>

    <div class="grid-2">
      <div class="box">
        <h3>Bill To / বিল প্রাপক</h3>
        <p><strong>${escapeHtml(data.customerName)}</strong></p>
        ${data.customerCompany ? `<p>${escapeHtml(data.customerCompany)}</p>` : ''}
        ${data.customerPhone ? `<p>Phone: ${escapeHtml(data.customerPhone)}</p>` : ''}
        ${data.customerAddress ? `<p>${escapeHtml(data.customerAddress)}</p>` : ''}
      </div>
      <div class="box">
        <h3>Settlement Summary / হিসাব সংক্ষিপ্তসার</h3>
        <p>Currency: <strong>BDT (৳)</strong></p>
        <p>Paid Amount: <strong>${fmtBdt(data.paidAmount)}</strong></p>
        ${data.creditNoteAmount > 0 ? `<p>Credit Note Applied: <strong>${fmtBdt(data.creditNoteAmount)}</strong></p>` : ''}
        <p>Balance Due: <strong style="color:${data.dueAmount > 0 ? '#B91C1C' : '#047857'}">${fmtBdt(data.dueAmount)}</strong></p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:36px">#</th>
          <th>Printing Item & Description / বিবরণ</th>
          <th class="num">Qty</th>
          <th class="num">Unit Price</th>
          <th class="num">Discount</th>
          <th class="num">Tax</th>
          <th class="num">Line Total</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <table class="totals">
      <tr><td>Subtotal</td><td class="num">${fmtBdt(data.subtotalAmount)}</td></tr>
      <tr><td>Discount</td><td class="num">-${fmtBdt(data.discountAmount)}</td></tr>
      <tr><td>Delivery Charge</td><td class="num">${fmtBdt(data.deliveryCharge)}</td></tr>
      <tr><td>VAT / Tax</td><td class="num">${fmtBdt(data.taxAmount)}</td></tr>
      <tr class="grand"><td>Total Payable</td><td class="num">${fmtBdt(data.totalAmount)}</td></tr>
      <tr><td>Verified Paid</td><td class="num">${fmtBdt(data.paidAmount)}</td></tr>
      <tr><td>Balance Due</td><td class="num"><strong>${fmtBdt(data.dueAmount)}</strong></td></tr>
    </table>

    ${data.notes ? `<div class="box" style="margin-top:16px"><h3>Notes / মন্তব্য</h3><p>${escapeHtml(data.notes)}</p></div>` : ''}

    <div class="footer">
      <div>
        <p>Generated by ColorLab Printers Accounting ERP (Asia/Dhaka).</p>
        <p>Thank you for printing with ColorLab Printers.</p>
      </div>
      <div class="sig">
        <div class="sig-line">Authorized Finance Signature</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function renderPrintableReceiptHtml(data: {
  receiptNumber: string;
  paymentNumber: string;
  receiptType: string;
  issuedAt: string;
  customerName: string;
  customerPhone: string | null;
  orderNumber: string | null;
  invoiceNumber: string | null;
  methodName: string;
  accountName: string | null;
  externalReference: string | null;
  amount: number;
  notes: string | null;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.receiptNumber)} — ColorLab Printers Receipt</title>
  ${PRINT_STYLES}
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <h1>COLORLAB PRINTERS | কালারল্যাব প্রিন্টার্স</h1>
        <p>Laksam Bypass, Cumilla, Bangladesh • Phone: 01575820538</p>
      </div>
      <div class="doc-meta">
        <span class="doc-badge">PAYMENT RECEIPT • পেমেন্ট রসিদ</span>
        <h2>${escapeHtml(data.receiptNumber)}</h2>
        <p>Payment Ref: ${escapeHtml(data.paymentNumber)}</p>
        <p>Issued: ${escapeHtml(data.issuedAt)}</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="box">
        <h3>Received From / প্রাপক তথ্য</h3>
        <p><strong>${escapeHtml(data.customerName)}</strong></p>
        ${data.customerPhone ? `<p>Phone: ${escapeHtml(data.customerPhone)}</p>` : ''}
      </div>
      <div class="box">
        <h3>Payment Channel / পেমেন্ট মাধ্যম</h3>
        <p>Method: <strong>${escapeHtml(data.methodName)}</strong></p>
        ${data.accountName ? `<p>Account: ${escapeHtml(data.accountName)}</p>` : ''}
        ${data.externalReference ? `<p>Trx / Reference: ${escapeHtml(data.externalReference)}</p>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Receipt Type</th>
          <th>Order / Invoice Reference</th>
          <th>Notes</th>
          <th class="num">Amount Received (BDT)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHtml(data.receiptType.replace(/_/g, ' ').toUpperCase())}</td>
          <td>${escapeHtml(data.orderNumber || 'Customer Advance')} ${data.invoiceNumber ? ` / ${escapeHtml(data.invoiceNumber)}` : ''}</td>
          <td>${escapeHtml(data.notes || 'Verified payment received')}</td>
          <td class="num"><strong>${fmtBdt(data.amount)}</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="footer">
      <div>Computer-verified payment receipt issued by ColorLab Printers Accounts Department.</div>
      <div class="sig">
        <div class="sig-line">Cashier / Accountant</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function renderPrintableVoucherHtml(data: {
  entryNumber: string;
  voucherType: string;
  entryDate: string;
  status: string;
  referenceNumber: string | null;
  description: string;
  totalDebit: number;
  totalCredit: number;
  lines: Array<{
    accountCode: string;
    accountNameEn: string;
    memo: string | null;
    debitAmount: number;
    creditAmount: number;
  }>;
}): string {
  const rowsHtml = data.lines
    .map(
      (l, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(l.accountCode)}</strong> — ${escapeHtml(l.accountNameEn)}</td>
        <td>${escapeHtml(l.memo || '')}</td>
        <td class="num">${l.debitAmount > 0 ? fmtBdt(l.debitAmount) : '—'}</td>
        <td class="num">${l.creditAmount > 0 ? fmtBdt(l.creditAmount) : '—'}</td>
      </tr>
    `,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.entryNumber)} — ColorLab Accounting Voucher</title>
  ${PRINT_STYLES}
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <h1>COLORLAB PRINTERS | কালারল্যাব প্রিন্টার্স</h1>
        <p>Double-Entry Accounting Voucher • Laksam Bypass, Cumilla</p>
      </div>
      <div class="doc-meta">
        <span class="doc-badge">${escapeHtml(data.voucherType.toUpperCase())} VOUCHER</span>
        <h2>${escapeHtml(data.entryNumber)}</h2>
        <p>Date: ${escapeHtml(data.entryDate)} | Status: <strong>${escapeHtml(data.status.toUpperCase())}</strong></p>
        ${data.referenceNumber ? `<p>Ref: ${escapeHtml(data.referenceNumber)}</p>` : ''}
      </div>
    </div>

    <div class="box" style="margin-bottom:14px">
      <h3>Narration / বিবরণ</h3>
      <p>${escapeHtml(data.description)}</p>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:36px">#</th>
          <th>GL Account</th>
          <th>Line Memo</th>
          <th class="num">Debit (BDT)</th>
          <th class="num">Credit (BDT)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr style="background:#F7F8FA;font-weight:700">
          <td colspan="3" style="text-align:right">TOTAL</td>
          <td class="num">${fmtBdt(data.totalDebit)}</td>
          <td class="num">${fmtBdt(data.totalCredit)}</td>
        </tr>
      </tbody>
    </table>

    <div class="footer">
      <div class="sig"><div class="sig-line">Prepared By</div></div>
      <div class="sig"><div class="sig-line">Approved By</div></div>
      <div class="sig"><div class="sig-line">Posted / Audited</div></div>
    </div>
  </div>
</body>
</html>`;
}
