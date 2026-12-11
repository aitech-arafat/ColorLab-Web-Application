import { escapeHtml } from '../../utils/sanitizeText.js';
import type { OrderDetailView } from './orders.types.js';

export function buildOrderConfirmationHtml(order: OrderDetailView, lang: 'en' | 'bn' = 'en'): string {
  const isBn = lang === 'bn';
  const docTitle = isBn
    ? 'অর্ডার কনফার্মেশন ও প্রোফর্মা সারসংক্ষেপ'
    : 'ORDER CONFIRMATION & PROFORMA SUMMARY';
  const disclaimer = isBn
    ? 'এটি একটি অর্ডার কনফার্মেশন ডকুমেন্ট — পরিশোধিত ট্যাক্স ইনভয়েস বা পেমেন্ট রসিদ নয়।'
    : 'Order Confirmation Summary — Not a verified Tax Invoice or Paid Payment Receipt.';

  const rowsHtml = order.items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>
          <strong>${escapeHtml(isBn ? item.productNameBn : item.productNameEn)}</strong>
          ${item.skuSnapshot ? `<div class="muted">SKU: ${escapeHtml(item.skuSnapshot)}</div>` : ''}
          ${
            item.options.length > 0
              ? `<div class="muted">${item.options
                  .map(
                    (o) =>
                      `${escapeHtml(isBn ? o.optionNameBn : o.optionNameEn)}: ${escapeHtml(
                        isBn ? o.valueLabelBn : o.valueLabelEn,
                      )}`,
                  )
                  .join(' · ')}</div>`
              : ''
          }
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
  <title>${escapeHtml(order.orderNumber)} — ColorLab Printers</title>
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
    .footer-note { margin-top: 22px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 11.5px; color: #475569; }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div class="brand">
        <h1>ColorLab Printers · কালারল্যাব প্রিন্টার্স</h1>
        <p>Laksam Bypass, Cumilla, Bangladesh · Phone: 01575820538</p>
        <p>${escapeHtml(docTitle)}</p>
      </div>
      <div style="text-align:right">
        <span class="badge">${escapeHtml(order.statusKey.replace(/_/g, ' '))} · ${escapeHtml(order.paymentStatus)}</span>
        <div style="margin-top:8px;font-weight:800;font-size:15px;">${escapeHtml(order.orderNumber)}</div>
        <div class="muted">${isBn ? 'ট্র্যাকিং' : 'Tracking'}: ${escapeHtml(order.trackingId)}</div>
        <div class="muted">${new Date(order.createdAt).toLocaleString()}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div class="box">
        <h3>${isBn ? 'গ্রাহকের তথ্য' : 'Customer Details'}</h3>
        <div><strong>${escapeHtml(order.customerNameSnapshot)}</strong></div>
        <div>${escapeHtml(order.customerPhoneSnapshot)}</div>
        ${order.customerEmailSnapshot ? `<div>${escapeHtml(order.customerEmailSnapshot)}</div>` : ''}
      </div>
      <div class="box">
        <h3>${isBn ? 'ডেলিভারি ও পেমেন্ট' : 'Delivery & Payment Terms'}</h3>
        <div>${escapeHtml(order.shippingAddressSnapshot?.addressLine1 || '')}</div>
        <div>${escapeHtml(
          [order.shippingAddressSnapshot?.upazilaThana || order.shippingAddressSnapshot?.areaThana, order.shippingAddressSnapshot?.district, order.shippingAddressSnapshot?.division]
            .filter(Boolean)
            .join(', '),
        )}</div>
        <div class="muted">${isBn ? 'প্রয়োজনীয় অগ্রিম' : 'Required Advance'}: ৳${Number(order.requiredAdvanceAmount).toFixed(2)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${isBn ? 'পণ্য ও বিবরণ' : 'Item & Specifications'}</th>
          <th class="num">${isBn ? 'পরিমাণ' : 'Qty'}</th>
          <th class="num">${isBn ? 'ইউনিট মূল্য' : 'Unit Rate'}</th>
          <th class="num">${isBn ? 'ছাড়' : 'Discount'}</th>
          <th class="num">${isBn ? 'মোট' : 'Line Total'}</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="row"><span>${isBn ? 'সাবটোটাল' : 'Subtotal'}</span><span>৳${Number(order.subtotalAmount).toFixed(2)}</span></div>
      <div class="row"><span>${isBn ? 'মোট ছাড়' : 'Discount'}</span><span>-৳${Number(order.discountAmount).toFixed(2)}</span></div>
      <div class="row"><span>${isBn ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span><span>৳${Number(order.deliveryCharge).toFixed(2)}</span></div>
      <div class="row"><span>${isBn ? 'ভ্যাট/কর' : 'Tax / VAT'}</span><span>৳${Number(order.taxAmount).toFixed(2)}</span></div>
      ${Number(order.adjustmentAmount) !== 0 ? `<div class="row"><span>${isBn ? 'সমন্বয়' : 'Adjustment'}</span><span>৳${Number(order.adjustmentAmount).toFixed(2)}</span></div>` : ''}
      <div class="row grand"><span>${isBn ? 'সর্বমোট' : 'Grand Total (BDT)'}</span><span>৳${Number(order.totalAmount).toFixed(2)}</span></div>
      <div class="row"><span>${isBn ? 'পরিশোধিত' : 'Paid'}</span><span>৳${Number(order.paidAmount).toFixed(2)}</span></div>
      <div class="row"><span><strong>${isBn ? 'বাকি' : 'Balance Due'}</strong></span><span><strong>৳${Number(order.dueAmount).toFixed(2)}</strong></span></div>
    </div>

    <div class="footer-note">
      <div><strong>${escapeHtml(disclaimer)}</strong></div>
      ${order.customerNotes ? `<div style="margin-top:6px;">${isBn ? 'নোট' : 'Customer Notes'}: ${escapeHtml(order.customerNotes)}</div>` : ''}
    </div>
  </div>
</body>
</html>`;
}
