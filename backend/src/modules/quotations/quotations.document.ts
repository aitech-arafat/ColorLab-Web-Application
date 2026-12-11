import { escapeHtml } from '../../utils/sanitizeText.js';
import type { QuotationDetailView } from './quotations.types.js';

export function buildQuotationDocumentHtml(quote: QuotationDetailView, lang: 'en' | 'bn' = 'en'): string {
  const isBn = lang === 'bn';
  const title = isBn ? 'অফিসিয়াল প্রিন্টিং কোটেশন' : 'OFFICIAL PRINTING QUOTATION';

  const itemsHtml = quote.items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>
          <strong>${escapeHtml(item.itemTitle)}</strong>
          ${item.skuSnapshot ? `<div class="muted">SKU: ${escapeHtml(item.skuSnapshot)}</div>` : ''}
          ${item.notes ? `<div class="muted">${escapeHtml(item.notes)}</div>` : ''}
        </td>
        <td class="num">${escapeHtml(item.quantity)}</td>
        <td class="num">৳${Number(item.unitPrice).toFixed(2)}</td>
        <td class="num">৳${Number(item.discountAmount).toFixed(2)}</td>
        <td class="num"><strong>৳${Number(item.lineTotal).toFixed(2)}</strong></td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(quote.quoteNumber)} (v${quote.activeVersionNumber}) — ColorLab Printers</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #142B4A; margin: 0; padding: 24px; background: #fff; }
    .sheet { max-width: 820px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 10px; padding: 28px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #142B4A; padding-bottom: 16px; margin-bottom: 18px; }
    .brand h1 { margin: 0; font-size: 22px; color: #142B4A; }
    .brand p { margin: 3px 0; font-size: 12px; color: #475569; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 4px; background: #FFF4E8; border: 1px solid #F28C28; color: #9A4A05; font-size: 11px; font-weight: 700; text-transform: uppercase; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; font-size: 12.5px; }
    .box { background: #F7F8FA; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    .box h3 { margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; color: #64748b; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12.5px; }
    th { background: #142B4A; color: #fff; text-align: left; padding: 8px 10px; font-size: 11.5px; }
    td { border-bottom: 1px solid #e2e8f0; padding: 9px 10px; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .muted { color: #64748b; font-size: 11px; margin-top: 2px; }
    .totals { width: 320px; margin-left: auto; margin-top: 16px; font-size: 13px; }
    .totals .row { display: flex; justify-content: space-between; padding: 4px 0; }
    .totals .grand { border-top: 2px solid #142B4A; margin-top: 6px; padding-top: 8px; font-weight: 800; font-size: 15px; }
    .terms { margin-top: 20px; background: #F7F8FA; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; font-size: 12px; }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div class="brand">
        <h1>ColorLab Printers · কালারল্যাব প্রিন্টার্স</h1>
        <p>Laksam Bypass, Cumilla, Bangladesh · Phone: 01575820538</p>
        <p>${escapeHtml(title)} (v${quote.activeVersionNumber})</p>
      </div>
      <div style="text-align:right">
        <span class="badge">${escapeHtml(quote.status)}</span>
        <div style="margin-top:8px;font-weight:800;font-size:15px;">${escapeHtml(quote.quoteNumber)}</div>
        ${quote.validUntil ? `<div class="muted">${isBn ? 'মেয়াদ' : 'Valid Until'}: ${escapeHtml(quote.validUntil)}</div>` : ''}
      </div>
    </div>

    <div class="meta-grid">
      <div class="box">
        <h3>${isBn ? 'গ্রাহক' : 'Prepared For'}</h3>
        <div><strong>${escapeHtml(quote.contactName)}</strong></div>
        ${quote.companyName ? `<div>${escapeHtml(quote.companyName)}</div>` : ''}
        <div>${escapeHtml(quote.contactPhone)}</div>
        ${quote.contactEmail ? `<div>${escapeHtml(quote.contactEmail)}</div>` : ''}
      </div>
      <div class="box">
        <h3>${isBn ? 'পেমেন্ট ও অগ্রিম শর্ত' : 'Payment & Advance Terms'}</h3>
        <div>${isBn ? 'প্রয়োজনীয় অগ্রিম' : 'Required Advance'}: <strong>৳${Number(quote.requiredAdvanceAmount).toFixed(2)}</strong></div>
        ${quote.paymentTerms ? `<div class="muted">${escapeHtml(quote.paymentTerms)}</div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${isBn ? 'আইটেম ও বিবরণ' : 'Quotation Item'}</th>
          <th class="num">${isBn ? 'পরিমাণ' : 'Qty'}</th>
          <th class="num">${isBn ? 'ইউনিট মূল্য' : 'Unit Rate'}</th>
          <th class="num">${isBn ? 'ছাড়' : 'Discount'}</th>
          <th class="num">${isBn ? 'মোট' : 'Line Total'}</th>
        </tr>
      </thead>
      <tbody>${itemsHtml}</tbody>
    </table>

    <div class="totals">
      <div class="row"><span>${isBn ? 'সাবটোটাল' : 'Subtotal'}</span><span>৳${Number(quote.subtotalAmount).toFixed(2)}</span></div>
      <div class="row"><span>${isBn ? 'ছাড়' : 'Discount'}</span><span>-৳${Number(quote.discountAmount).toFixed(2)}</span></div>
      <div class="row"><span>${isBn ? 'ডেলিভারি' : 'Delivery Charge'}</span><span>৳${Number(quote.deliveryCharge).toFixed(2)}</span></div>
      <div class="row"><span>${isBn ? 'ভ্যাট/কর' : 'Tax'}</span><span>৳${Number(quote.taxAmount).toFixed(2)}</span></div>
      <div class="row grand"><span>${isBn ? 'কোটেশন মোট' : 'Quoted Total (BDT)'}</span><span>৳${Number(quote.totalAmount).toFixed(2)}</span></div>
    </div>

    ${
      quote.termsText
        ? `<div class="terms"><strong>${isBn ? 'শর্তাবলী' : 'Terms & Conditions'}:</strong><br/>${escapeHtml(quote.termsText)}</div>`
        : ''
    }
  </div>
</body>
</html>`;
}
