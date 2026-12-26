import { generateCode39BarcodeSvg } from './delivery.pure.js';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function money(amount: number): string {
  return `৳${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function renderShippingLabelHtml(params: {
  lang: 'en' | 'bn';
  format: 'a4' | 'thermal_100x150' | 'compact';
  shipmentNumber: string;
  orderNumber: string;
  recipientName: string;
  recipientPhone: string;
  addressText: string;
  courierName: string | null;
  trackingReference: string | null;
  packageCount: number;
  weightKg: number | null;
  codAmount: number;
  specialInstructions: string | null;
}): string {
  const isBn = params.lang === 'bn';
  const barcode = generateCode39BarcodeSvg(params.trackingReference || params.shipmentNumber, params.format === 'compact' ? 32 : 46);
  const pageCss =
    params.format === 'thermal_100x150'
      ? '@page { size: 100mm 150mm; margin: 4mm; } body { max-width: 92mm; }'
      : params.format === 'compact'
        ? '@page { size: 100mm 70mm; margin: 3mm; } body { max-width: 94mm; }'
        : '@page { size: A4; margin: 12mm; } body { max-width: 148mm; }';

  return `<!DOCTYPE html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${esc(params.shipmentNumber)} — Shipping Label</title>
<style>
  ${pageCss}
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #142B4A; margin: 0 auto; padding: 8px; }
  .label { border: 2px solid #142B4A; border-radius: 6px; padding: 12px; }
  .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #F28C28; padding-bottom: 8px; margin-bottom: 10px; }
  .brand { font-size: 16px; font-weight: 800; color: #142B4A; }
  .sub { font-size: 10px; color: #475569; }
  .cod { background: #142B4A; color: #FFFFFF; padding: 6px 10px; border-radius: 4px; text-align: right; font-weight: 700; font-size: 13px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; font-size: 11px; margin-bottom: 10px; }
  .box { background: #F7F8FA; border: 1px solid #CBD5E1; border-radius: 4px; padding: 8px; margin-bottom: 8px; font-size: 12px; }
  .barcode { text-align: center; padding: 8px 0; border-top: 1px dashed #94A3B8; }
</style>
</head>
<body>
  <div class="label">
    <div class="hdr">
      <div>
        <div class="brand">${isBn ? 'কালারল্যাব প্রিন্টার্স' : 'ColorLab Printers'}</div>
        <div class="sub">${isBn ? 'লাকসাম বাইপাস, কুমিল্লা · 01575820538' : 'Laksam Bypass, Cumilla · 01575820538'}</div>
      </div>
      <div class="cod">${params.codAmount > 0 ? `COD: ${money(params.codAmount)}` : isBn ? 'প্রিপেইড' : 'PREPAID'}</div>
    </div>
    <div class="grid">
      <div><strong>${isBn ? 'শিপমেন্ট:' : 'Shipment:'}</strong> ${esc(params.shipmentNumber)}</div>
      <div><strong>${isBn ? 'অর্ডার:' : 'Order:'}</strong> ${esc(params.orderNumber)}</div>
      <div><strong>${isBn ? 'কুরিয়ার:' : 'Courier:'}</strong> ${esc(params.courierName || (isBn ? 'নিজস্ব / পিকআপ' : 'In-House / Pickup'))}</div>
      <div><strong>${isBn ? 'প্যাকেজ:' : 'Packages:'}</strong> ${params.packageCount}${params.weightKg ? ` · ${params.weightKg} kg` : ''}</div>
    </div>
    <div class="box">
      <div style="font-size:10px;color:#64748B;text-transform:uppercase;margin-bottom:2px;">${isBn ? 'প্রাপক / ডেলিভারি ঠিকানা' : 'Deliver To'}</div>
      <div style="font-size:14px;font-weight:700;">${esc(params.recipientName)}</div>
      <div style="font-weight:600;margin:2px 0;">${esc(params.recipientPhone)}</div>
      <div>${esc(params.addressText)}</div>
    </div>
    ${params.specialInstructions ? `<div style="font-size:11px;margin-bottom:6px;"><strong>${isBn ? 'নির্দেশনা:' : 'Handling:'}</strong> ${esc(params.specialInstructions)}</div>` : ''}
    <div class="barcode">${barcode}</div>
  </div>
</body>
</html>`;
}

export function renderDeliveryChallanHtml(params: {
  lang: 'en' | 'bn';
  documentKind: 'challan' | 'packing_slip' | 'pickup_receipt';
  documentNumber: string;
  shipmentNumber: string;
  orderNumber: string;
  dateText: string;
  recipientName: string;
  recipientPhone: string;
  addressText: string;
  deliveryMethodName: string;
  courierName: string | null;
  trackingReference: string | null;
  packageCount: number;
  items: Array<{ title: string; quantityShipped: number; packagingType: string | null }>;
  notes: string | null;
}): string {
  const isBn = params.lang === 'bn';
  const title =
    params.documentKind === 'packing_slip'
      ? isBn ? 'প্যাকিং স্লিপ' : 'Packing Slip'
      : params.documentKind === 'pickup_receipt'
        ? isBn ? 'কাস্টমার পিকআপ রসিদ' : 'Customer Pickup Receipt'
        : isBn ? 'ডেলিভারি চালান' : 'Delivery Challan';

  const rowsHtml = params.items
    .map(
      (it, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${esc(it.title)}</td>
        <td>${esc(it.packagingType || '—')}</td>
        <td style="text-align:right;font-weight:600;">${it.quantityShipped}</td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${esc(params.documentNumber)} — ${esc(title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #142B4A; margin: 0; font-size: 12px; }
  .hdr { display: flex; justify-content: space-between; border-bottom: 3px solid #F28C28; padding-bottom: 10px; margin-bottom: 16px; }
  h1 { font-size: 20px; margin: 0; }
  .badge { font-size: 11px; background: #F7F8FA; border: 1px solid #CBD5E1; padding: 4px 10px; border-radius: 4px; font-weight: 700; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
  .card { border: 1px solid #CBD5E1; border-radius: 6px; padding: 10px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #CBD5E1; padding: 7px 10px; text-align: left; }
  th { background: #142B4A; color: #FFFFFF; font-size: 11px; }
  .note { margin-top: 12px; font-size: 11px; color: #475569; }
  .sig { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; margin-top: 48px; text-align: center; font-size: 11px; }
  .sig div { border-top: 1px solid #142B4A; padding-top: 6px; }
</style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${isBn ? 'কালারল্যাব প্রিন্টার্স' : 'ColorLab Printers'}</h1>
      <div>${isBn ? 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ · ফোন: 01575820538' : 'Laksam Bypass, Cumilla, Bangladesh · Phone: 01575820538'}</div>
    </div>
    <div style="text-align:right;">
      <div class="badge">${esc(title)}</div>
      <div style="margin-top:6px;font-weight:700;">${esc(params.documentNumber)}</div>
      <div style="font-size:11px;color:#64748B;">${esc(params.dateText)}</div>
    </div>
  </div>
  <div class="meta">
    <div class="card">
      <div style="font-weight:700;margin-bottom:4px;">${isBn ? 'প্রাপকের তথ্য' : 'Recipient'}</div>
      <div><strong>${esc(params.recipientName)}</strong></div>
      <div>${esc(params.recipientPhone)}</div>
      <div>${esc(params.addressText)}</div>
    </div>
    <div class="card">
      <div style="font-weight:700;margin-bottom:4px;">${isBn ? 'শিপমেন্ট তথ্য' : 'Shipment Details'}</div>
      <div>${isBn ? 'অর্ডার নম্বর:' : 'Order:'} <strong>${esc(params.orderNumber)}</strong></div>
      <div>${isBn ? 'শিপমেন্ট নম্বর:' : 'Shipment:'} <strong>${esc(params.shipmentNumber)}</strong></div>
      <div>${isBn ? 'পদ্ধতি:' : 'Method:'} ${esc(params.deliveryMethodName)}</div>
      ${params.courierName ? `<div>${isBn ? 'কুরিয়ার:' : 'Courier:'} ${esc(params.courierName)} (${esc(params.trackingReference || '—')})</div>` : ''}
      <div>${isBn ? 'প্যাকেজ সংখ্যা:' : 'Packages:'} ${params.packageCount}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:40px;">#</th>
        <th>${isBn ? 'পণ্যের বিবরণ' : 'Item Description'}</th>
        <th style="width:140px;">${isBn ? 'প্যাকেজিং' : 'Packaging'}</th>
        <th style="width:100px;text-align:right;">${isBn ? 'পরিমাণ' : 'Qty Shipped'}</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${params.notes ? `<div class="note"><strong>${isBn ? 'নোট:' : 'Notes:'}</strong> ${esc(params.notes)}</div>` : ''}
  <div class="note" style="font-style:italic;">
    ${isBn
      ? 'দ্রষ্টব্য: এই ডেলিভারি চালান কোনো সেলস ইনভয়েস বা পেমেন্ট রসিদ নয়।'
      : 'Notice: This delivery challan is a fulfillment document only, not a sales invoice or payment receipt.'}
  </div>
  <div class="sig">
    <div>${isBn ? 'প্রস্তুতকারীর স্বাক্ষর' : 'Prepared By'}</div>
    <div>${isBn ? 'কুরিয়ার / রাইডার স্বাক্ষর' : 'Courier / Rider Signature'}</div>
    <div>${isBn ? 'প্রাপকের স্বাক্ষর ও তারিখ' : 'Recipient Signature & Date'}</div>
  </div>
</body>
</html>`;
}

export function renderDeliveryManifestHtml(params: {
  lang: 'en' | 'bn';
  manifestNumber: string;
  dispatchDate: string;
  groupLabel: string;
  totalShipments: number;
  totalPackages: number;
  totalCodAmount: number;
  items: Array<{
    shipmentNumber: string;
    orderNumber: string;
    recipientName: string;
    area: string;
    trackingReference: string | null;
    packageCount: number;
    codAmount: number;
  }>;
}): string {
  const isBn = params.lang === 'bn';
  const rowsHtml = params.items
    .map(
      (it, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(it.shipmentNumber)}</strong><br/><span style="color:#64748B;font-size:10px;">${esc(it.orderNumber)}</span></td>
        <td>${esc(it.recipientName)}<br/><span style="color:#64748B;font-size:10px;">${esc(it.area)}</span></td>
        <td>${esc(it.trackingReference || '—')}</td>
        <td style="text-align:center;">${it.packageCount}</td>
        <td style="text-align:right;">${money(it.codAmount)}</td>
        <td></td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${esc(params.manifestNumber)} — Delivery Manifest</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #142B4A; font-size: 11px; margin: 0; }
  .hdr { display: flex; justify-content: space-between; border-bottom: 3px solid #F28C28; padding-bottom: 8px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; }
  th { background: #142B4A; color: #FFFFFF; }
  .sig { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #142B4A; padding-top: 6px; }
</style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1 style="margin:0;font-size:18px;">${isBn ? 'কালারল্যাব প্রিন্টার্স — ডেলিভারি ম্যানিফেস্ট' : 'ColorLab Printers — Delivery Manifest'}</h1>
      <div>${esc(params.groupLabel)} · ${esc(params.dispatchDate)}</div>
    </div>
    <div style="text-align:right;">
      <strong>${esc(params.manifestNumber)}</strong><br/>
      ${isBn ? 'শিপমেন্ট:' : 'Shipments:'} ${params.totalShipments} · ${isBn ? 'প্যাকেজ:' : 'Packages:'} ${params.totalPackages}<br/>
      ${isBn ? 'মোট সিওডি:' : 'Total COD:'} <strong>${money(params.totalCodAmount)}</strong>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;">#</th>
        <th>${isBn ? 'শিপমেন্ট / অর্ডার' : 'Shipment / Order'}</th>
        <th>${isBn ? 'প্রাপক / এলাকা' : 'Recipient / Area'}</th>
        <th>${isBn ? 'ট্র্যাকিং' : 'Tracking Ref'}</th>
        <th style="width:60px;text-align:center;">${isBn ? 'প্যাকেজ' : 'Pkgs'}</th>
        <th style="width:95px;text-align:right;">${isBn ? 'সিওডি' : 'COD (BDT)'}</th>
        <th style="width:90px;">${isBn ? 'স্বাক্ষর' : 'Check'}</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div>${isBn ? 'ডিসপ্যাচ কর্মকর্তার স্বাক্ষর' : 'Handed Over By (Dispatch Officer)'}</div>
    <div>${isBn ? 'কুরিয়ার / ডেলিভারি কর্মীর স্বাক্ষর' : 'Received By (Courier / Delivery Staff)'}</div>
  </div>
</body>
</html>`;
}
