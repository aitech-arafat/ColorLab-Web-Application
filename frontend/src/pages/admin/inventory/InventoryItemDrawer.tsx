import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Download,
  Edit3,
  Printer,
  QrCode,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import { ErpEmptyState, ErpStatusBadge, formatBdt } from '../../../components/admin/ErpPrimitives';
import { PrintableDocumentModal } from '../../../components/commerce/PrintableDocumentModal';
import { inventoryPurchaseApi } from '../../../services/inventoryPurchaseApi';
import type { InventoryItemDetailPayload } from '../../../types/erp';

type ItemDrawerTab =
  | 'overview'
  | 'warehouses'
  | 'locations'
  | 'batches'
  | 'reservations'
  | 'movements'
  | 'suppliers'
  | 'production'
  | 'barcodes'
  | 'conversions'
  | 'documents'
  | 'reorder'
  | 'valuation'
  | 'audit';

interface InventoryItemDrawerProps {
  detail: InventoryItemDetailPayload;
  canUpdate: boolean;
  canDelete: boolean;
  canViewCosts: boolean;
  onBack: () => void;
  onEdit: () => void;
  onRefresh: () => Promise<void>;
}

export function InventoryItemDrawer({
  detail,
  canUpdate,
  canDelete,
  canViewCosts,
  onBack,
  onEdit,
  onRefresh,
}: InventoryItemDrawerProps) {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { item } = detail;

  const [subTab, setSubTab] = useState<ItemDrawerTab>('overview');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [barcodes, setBarcodes] = useState<{
    barcodeValue: string;
    qrPayload: string;
    code128Svg: string;
    qrSvg: string;
    printableLabelSvg: string;
  } | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  const [docFile, setDocFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('spec_sheet');
  const [docNotes, setDocNotes] = useState('');

  useEffect(() => {
    if (subTab === 'barcodes' && !barcodes) {
      inventoryPurchaseApi
        .getItemBarcodeAssets(item.id)
        .then(setBarcodes)
        .catch(() => undefined);
    }
  }, [subTab, item.id, barcodes]);

  const handleArchiveToggle = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (item.archivedAt) {
        await inventoryPurchaseApi.restoreItem(item.id);
        setMessage(isBn ? 'আইটেম পুনরুদ্ধার করা হয়েছে।' : 'Inventory item restored.');
      } else {
        await inventoryPurchaseApi.archiveItem(item.id);
        setMessage(isBn ? 'আইটেম আর্কাইভ করা হয়েছে।' : 'Inventory item archived.');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await inventoryPurchaseApi.uploadDocument(docFile, {
        entityType: 'inventory_item',
        entityId: item.id,
        documentType: docType,
        notes: docNotes.trim() || undefined,
      });
      setDocFile(null);
      setDocNotes('');
      setMessage(isBn ? 'ডকুমেন্ট সংযুক্ত হয়েছে।' : 'Document uploaded securely.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ key: ItemDrawerTab; en: string; bn: string }> = [
    { key: 'overview', en: 'Overview', bn: 'ওভারভিউ' },
    { key: 'warehouses', en: `Warehouses (${detail.warehouseBalances.length})`, bn: `ওয়্যারহাউস (${detail.warehouseBalances.length})` },
    { key: 'locations', en: `Bins (${detail.locationBalances.length})`, bn: `বিন ও র‍্যাক (${detail.locationBalances.length})` },
    { key: 'batches', en: `Batches (${detail.batches.length})`, bn: `ব্যাচ (${detail.batches.length})` },
    { key: 'reservations', en: `Reservations (${detail.reservations.length})`, bn: `রিজার্ভেশন (${detail.reservations.length})` },
    { key: 'movements', en: `Movements (${detail.movements.length})`, bn: `মুভমেন্ট (${detail.movements.length})` },
    { key: 'suppliers', en: `Suppliers (${detail.suppliers.length})`, bn: `সাপ্লায়ার (${detail.suppliers.length})` },
    { key: 'production', en: `Production (${detail.productionUsage.length})`, bn: `প্রোডাকশন (${detail.productionUsage.length})` },
    { key: 'barcodes', en: 'Barcode & QR', bn: 'বারকোড ও কিউআর' },
    { key: 'conversions', en: `Conversions (${detail.conversions.length})`, bn: `রূপান্তর (${detail.conversions.length})` },
    { key: 'documents', en: `Docs (${detail.documents.length})`, bn: `ডকুমেন্ট (${detail.documents.length})` },
    { key: 'reorder', en: 'Reorder Rules', bn: 'রিঅর্ডার' },
    { key: 'valuation', en: 'Valuation & Cost', bn: 'মূল্যায়ন ও খরচ' },
    { key: 'audit', en: `Audit (${detail.auditLogs.length})`, bn: `অডিট (${detail.auditLogs.length})` },
  ];

  const printableLabelHtml = barcodes
    ? `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Label ${barcodes.barcodeValue}</title><style>body{font-family:Arial,sans-serif;padding:24px;display:flex;justify-content:center} @media print{body{padding:0}}</style></head><body><img src="data:image/svg+xml;utf8,${encodeURIComponent(
        barcodes.printableLabelSvg,
      )}" alt="Barcode Label" /></body></html>`
    : null;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#142B4A] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isBn ? 'আইটেম তালিকায় ফিরুন' : 'Back to Inventory Items'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[#142B4A]">
                {isBn ? item.nameBn : item.nameEn}
              </h2>
              <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-semibold text-[#142B4A]">
                {item.sku}
              </span>
              {item.itemCode && (
                <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs text-slate-600">
                  {item.itemCode}
                </span>
              )}
              <ErpStatusBadge
                status={item.archivedAt ? 'archived' : item.isActive ? 'active' : 'inactive'}
              />
            </div>

            <div className="text-xs text-slate-600">
              {isBn ? item.categoryNameBn : item.categoryNameEn} · Base Unit:{' '}
              <strong>{item.unitCode}</strong> · Classification:{' '}
              <span className="capitalize">{String(item.itemClassification).replace(/_/g, ' ')}</span>
              {item.gsm ? ` · ${item.gsm} GSM` : ''}
              {item.dimensionsText ? ` · ${item.dimensionsText}` : ''}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canUpdate && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#F28C28] text-xs font-semibold text-[#142B4A] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>{isBn ? 'সম্পাদনা' : 'Edit Item'}</span>
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleArchiveToggle()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {item.archivedAt ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isBn ? 'পুনরুদ্ধার' : 'Restore'}</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5" />
                    <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {message && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            {message}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
            {error}
          </div>
        )}
      </div>

      {/* 14-Tab Sub-Navigation */}
      <div className="flex flex-wrap gap-1.5 bg-white rounded-xl border border-slate-200 p-2 text-xs">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
              subTab === t.key
                ? 'bg-[#142B4A] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {isBn ? t.bn : t.en}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {subTab === 'overview' && (
        <div className="grid md:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'কারিগরি স্পেসিফিকেশন' : 'Printing & Material Specifications'}
            </h3>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-slate-500">Item Name (EN)</dt>
                <dd className="font-semibold text-[#142B4A]">{item.nameEn}</dd>
              </div>
              <div>
                <dt className="text-slate-500">নাম (বাংলা)</dt>
                <dd className="font-semibold text-[#142B4A]">{item.nameBn}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Paper / Finish / Color</dt>
                <dd className="font-medium text-slate-800">
                  {[item.paperTypeName, item.finishType, item.paperColor].filter(Boolean).join(' · ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Sheet / Roll / Grain</dt>
                <dd className="font-medium text-slate-800">
                  {item.sheetSizeLabel || item.dimensionsText || '—'} · {item.grainDirection}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Sheets / Ream · Pack</dt>
                <dd className="font-medium text-slate-800">
                  {item.sheetsPerReam || '—'} / ream · {item.sheetsPerPack || '—'} / pack
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Machine / Tech</dt>
                <dd className="font-medium text-slate-800">
                  {item.compatibleTechnology || '—'} {item.compatibleMachineName ? `(${item.compatibleMachineName})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Purchase Unit · Issue Unit</dt>
                <dd className="font-medium text-slate-800">
                  {item.purchaseUnitCode || item.unitCode} → {item.issueUnitCode || item.unitCode}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Tracking Controls</dt>
                <dd className="font-medium text-slate-800">
                  Batches: {item.trackBatches ? 'Yes' : 'No'} · Expiry: {item.trackExpiry ? 'Yes' : 'No'} · QC: {item.requiresQc ? 'Yes' : 'No'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'সামগ্রিক স্টক সারসংক্ষেপ' : 'Aggregate Warehouse Stock'}
            </h3>
            <div className="grid grid-cols-3 gap-3 tabular-nums">
              {[
                {
                  label: 'On Hand',
                  val: detail.warehouseBalances.reduce((s, w) => s + Number(w.onHand || 0), 0),
                },
                {
                  label: 'Reserved',
                  val: detail.warehouseBalances.reduce((s, w) => s + Number(w.reserved || 0), 0),
                },
                {
                  label: 'Usable Available',
                  val: detail.warehouseBalances.reduce((s, w) => s + Number(w.available || 0), 0),
                },
                {
                  label: 'Quarantined',
                  val: detail.warehouseBalances.reduce((s, w) => s + Number(w.quarantined || 0), 0),
                },
                {
                  label: 'Damaged',
                  val: detail.warehouseBalances.reduce((s, w) => s + Number(w.damaged || 0), 0),
                },
                {
                  label: 'In Transit',
                  val: detail.warehouseBalances.reduce((s, w) => s + Number(w.inTransit || 0), 0),
                },
              ].map((stat) => (
                <div key={stat.label} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{stat.label}</div>
                  <div className="text-lg font-bold text-[#142B4A]">
                    {stat.val} <span className="text-[11px] font-normal">{item.unitCode}</span>
                  </div>
                </div>
              ))}
            </div>
            {item.internalNotes && (
              <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-amber-900">
                <strong>Internal Notes:</strong> {item.internalNotes}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'warehouses' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.warehouseBalances.length === 0 ? (
            <ErpEmptyState
              title="No Stock Balances Recorded"
              description="Stock appears here once an approved Opening Stock, GRN, or Transfer is posted."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Warehouse</th>
                    <th className="p-2.5">On Hand</th>
                    <th className="p-2.5">Reserved</th>
                    <th className="p-2.5">Available</th>
                    <th className="p-2.5">Quarantined</th>
                    <th className="p-2.5">Damaged</th>
                    <th className="p-2.5">In Transit</th>
                    {canViewCosts && <th className="p-2.5">Valuation</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {detail.warehouseBalances.map((w) => (
                    <tr key={w.warehouseId}>
                      <td className="p-2.5 font-semibold text-[#142B4A]">
                        {w.warehouseCode} · {w.warehouseName}
                      </td>
                      <td className="p-2.5">{w.onHand}</td>
                      <td className="p-2.5">{w.reserved}</td>
                      <td className="p-2.5 font-bold text-emerald-700">{w.available}</td>
                      <td className="p-2.5">{w.quarantined}</td>
                      <td className="p-2.5">{w.damaged}</td>
                      <td className="p-2.5">{w.inTransit}</td>
                      {canViewCosts && <td className="p-2.5">{formatBdt(w.valuationAmount)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'locations' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.locationBalances.length === 0 ? (
            <ErpEmptyState
              title="No Bin-Level Balances"
              description="Assign rack/bin locations during GRN putaway or Opening Stock entry."
            />
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">Warehouse</th>
                  <th className="p-2.5">Location Code</th>
                  <th className="p-2.5">Zone / Rack / Bin</th>
                  <th className="p-2.5">On Hand</th>
                  <th className="p-2.5">Reserved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {detail.locationBalances.map((l) => (
                  <tr key={l.locationId}>
                    <td className="p-2.5 font-semibold">{l.warehouseCode}</td>
                    <td className="p-2.5 font-mono">{l.locationCode}</td>
                    <td className="p-2.5">{[l.zoneName, l.rackCode, l.binCode].filter(Boolean).join(' / ') || '—'}</td>
                    <td className="p-2.5">{l.onHand}</td>
                    <td className="p-2.5">{l.reserved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'batches' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.batches.length === 0 ? (
            <ErpEmptyState
              title="No Batches Recorded"
              description="Batches or lots are registered automatically when receiving GRNs or Opening Stocks."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Batch #</th>
                    <th className="p-2.5">Warehouse</th>
                    <th className="p-2.5">Supplier</th>
                    <th className="p-2.5">Expiry Date</th>
                    <th className="p-2.5">Received</th>
                    <th className="p-2.5">Remaining</th>
                    <th className="p-2.5">QC Status</th>
                    {canViewCosts && <th className="p-2.5">Unit Cost</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {detail.batches.map((b) => (
                    <tr key={b.id}>
                      <td className="p-2.5 font-mono font-semibold text-[#142B4A]">{b.batchNumber}</td>
                      <td className="p-2.5">{b.warehouseCode}</td>
                      <td className="p-2.5">{b.supplierName || '—'}</td>
                      <td className="p-2.5">{b.expiryDate || 'No Expiry'}</td>
                      <td className="p-2.5">{b.receivedQty}</td>
                      <td className="p-2.5 font-bold">{b.remainingQty}</td>
                      <td className="p-2.5">
                        <ErpStatusBadge status={b.qualityStatus} />
                      </td>
                      {canViewCosts && <td className="p-2.5">{formatBdt(b.unitCost)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'reservations' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.reservations.length === 0 ? (
            <ErpEmptyState
              title="No Active Reservations"
              description="Stock reserved for specific Production Job Cards appears here until issued or released."
            />
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">Warehouse</th>
                  <th className="p-2.5">Job Card / Job #</th>
                  <th className="p-2.5">Reserved Qty</th>
                  <th className="p-2.5">Consumed</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {detail.reservations.map((r) => (
                  <tr key={r.id}>
                    <td className="p-2.5">{r.warehouseCode}</td>
                    <td className="p-2.5 font-mono">{r.jobCardNumber || r.jobNumber || '—'}</td>
                    <td className="p-2.5 font-bold">{r.quantityReserved}</td>
                    <td className="p-2.5">{r.consumedQty}</td>
                    <td className="p-2.5"><ErpStatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'movements' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.movements.length === 0 ? (
            <ErpEmptyState
              title="No Stock Movements Yet"
              description="All stock increases and deductions are recorded as immutable Stock Ledger transactions."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Movement #</th>
                    <th className="p-2.5">Type / Reason</th>
                    <th className="p-2.5">Warehouse</th>
                    <th className="p-2.5">Delta</th>
                    <th className="p-2.5">Balance After</th>
                    {canViewCosts && <th className="p-2.5">Total Cost</th>}
                    <th className="p-2.5">Actor / Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {detail.movements.map((m) => (
                    <tr key={m.id}>
                      <td className="p-2.5 font-mono text-[#142B4A]">{m.movementNumber}</td>
                      <td className="p-2.5">
                        <div className="font-semibold">{m.movementTypeKey}</div>
                        <div className="text-[11px] text-slate-500">{m.transactionReason}</div>
                      </td>
                      <td className="p-2.5">{m.warehouseCode}</td>
                      <td className={`p-2.5 font-bold ${m.direction === 'in' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {m.direction === 'in' ? '+' : '-'}{m.quantityDelta}
                      </td>
                      <td className="p-2.5">{m.balanceAfter}</td>
                      {canViewCosts && <td className="p-2.5">{formatBdt(m.totalCost)}</td>}
                      <td className="p-2.5 text-slate-500">
                        {m.createdByName || 'System'} · {String(m.createdAt).slice(0, 16).replace('T', ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'suppliers' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.suppliers.length === 0 ? (
            <ErpEmptyState
              title="No Linked Suppliers"
              description="Link suppliers to this SKU in Supplier Management to track last prices and lead times."
            />
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">Supplier</th>
                  <th className="p-2.5">Supplier SKU</th>
                  <th className="p-2.5">Unit</th>
                  {canViewCosts && <th className="p-2.5">Last Unit Price</th>}
                  <th className="p-2.5">Min Qty</th>
                  <th className="p-2.5">Lead Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {detail.suppliers.map((s) => (
                  <tr key={s.supplierId}>
                    <td className="p-2.5 font-semibold text-[#142B4A]">
                      {s.supplierName} {s.isPreferred ? '★' : ''}
                    </td>
                    <td className="p-2.5 font-mono">{s.supplierSku || '—'}</td>
                    <td className="p-2.5">{s.purchaseUnitCode || '—'}</td>
                    {canViewCosts && <td className="p-2.5">{formatBdt(s.lastUnitPrice)}</td>}
                    <td className="p-2.5">{s.minOrderQty ?? '—'}</td>
                    <td className="p-2.5">{s.leadTimeDays !== null ? `${s.leadTimeDays}d` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'production' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.productionUsage.length === 0 ? (
            <ErpEmptyState
              title="No Production Issue History"
              description="Material issues posted against Phase 10 Job Cards appear here."
            />
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">Issue #</th>
                  <th className="p-2.5">Job Card / Job</th>
                  <th className="p-2.5">Warehouse</th>
                  <th className="p-2.5">Issued Qty</th>
                  {canViewCosts && <th className="p-2.5">Cost Snapshot</th>}
                  <th className="p-2.5">Issued At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {detail.productionUsage.map((p, idx) => (
                  <tr key={idx}>
                    <td className="p-2.5 font-mono font-semibold text-[#142B4A]">{p.issueNumber}</td>
                    <td className="p-2.5 font-mono">{p.jobCardNumber} ({p.jobNumber})</td>
                    <td className="p-2.5">{p.warehouseCode}</td>
                    <td className="p-2.5 font-bold">{p.issuedQty} {item.unitCode}</td>
                    {canViewCosts && <td className="p-2.5">{formatBdt(p.totalCost)}</td>}
                    <td className="p-2.5 text-slate-500">{String(p.issuedAt).slice(0, 16).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'barcodes' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#F28C28]" />
              <span>{isBn ? 'বারকোড ও কিউআর কোড লেবেল' : 'Real Code-128B Barcode & QR Label'}</span>
            </h3>
            {barcodes && (
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isBn ? 'লেবেল প্রিন্ট করুন' : 'Print Label'}</span>
              </button>
            )}
          </div>

          {!barcodes ? (
            <p className="text-slate-500">Generating barcode and QR SVG vectors...</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="font-semibold text-[#142B4A]">Code-128B Barcode ({barcodes.barcodeValue})</div>
                <img
                  src={`data:image/svg+xml;utf8,${encodeURIComponent(barcodes.code128Svg)}`}
                  alt={`Code128 ${barcodes.barcodeValue}`}
                  className="max-w-full bg-white p-2 border border-slate-100 rounded"
                />
              </div>
              <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="font-semibold text-[#142B4A]">QR Payload ({barcodes.qrPayload})</div>
                <img
                  src={`data:image/svg+xml;utf8,${encodeURIComponent(barcodes.qrSvg)}`}
                  alt={`QR ${barcodes.qrPayload}`}
                  className="w-36 h-36 bg-white p-2 border border-slate-100 rounded"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'conversions' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.conversions.length === 0 ? (
            <ErpEmptyState
              title="No Custom Unit Conversions"
              description="Item-specific and global unit conversion factors (e.g. ream -> sheet) appear here."
            />
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">Scope</th>
                  <th className="p-2.5">From Unit</th>
                  <th className="p-2.5">To Unit</th>
                  <th className="p-2.5">Factor</th>
                  <th className="p-2.5">Bidirectional</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.conversions.map((c) => (
                  <tr key={c.id}>
                    <td className="p-2.5">{c.itemSpecific ? 'Item-Specific' : 'Global Default'}</td>
                    <td className="p-2.5 font-mono">{c.fromUnitCode}</td>
                    <td className="p-2.5 font-mono">{c.toUnitCode}</td>
                    <td className="p-2.5 font-bold tabular-nums">{c.conversionFactor}</td>
                    <td className="p-2.5">{c.isBidirectional ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'documents' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
          <form onSubmit={(e) => void handleUploadDoc(e)} className="flex flex-wrap items-end gap-2.5 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Doc Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="spec_sheet">Material Spec Sheet</option>
                <option value="msds">MSDS / Safety Data</option>
                <option value="qc_cert">QC Certificate</option>
                <option value="photo">Sample Photo</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">File</label>
              <input
                type="file"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="text-xs"
              />
            </div>
            <div className="flex-1 min-w-[160px]">
              <label className="block font-semibold text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                placeholder="Optional note"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !docFile}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          </form>

          {detail.documents.length === 0 ? (
            <ErpEmptyState
              title="No Documents Uploaded"
              description="Upload private datasheets, MSDS, or inspection certificates linked to this SKU."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {detail.documents.map((d) => (
                <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#142B4A]">{d.originalFilename}</div>
                    <div className="text-[11px] text-slate-500">
                      {d.documentType} · {(d.fileSizeBytes / 1024).toFixed(1)} KB
                    </div>
                  </div>
                  <a
                    href={inventoryPurchaseApi.getDocumentDownloadUrl(d.documentUuid)}
                    className="inline-flex items-center gap-1 text-[#F28C28] font-semibold hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'reorder' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          <dl className="grid sm:grid-cols-3 gap-4">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <dt className="text-slate-500">Reorder Point</dt>
              <dd className="text-lg font-bold text-[#142B4A] tabular-nums">{item.reorderLevel} {item.unitCode}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <dt className="text-slate-500">Minimum Stock Level</dt>
              <dd className="text-lg font-bold text-[#142B4A] tabular-nums">{item.minStockLevel} {item.unitCode}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <dt className="text-slate-500">Safety Stock</dt>
              <dd className="text-lg font-bold text-[#142B4A] tabular-nums">{item.safetyStock} {item.unitCode}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <dt className="text-slate-500">Suggested Reorder Qty</dt>
              <dd className="text-lg font-bold text-[#142B4A] tabular-nums">{item.reorderQuantity} {item.unitCode}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <dt className="text-slate-500">Max Stock Level</dt>
              <dd className="text-lg font-bold text-[#142B4A] tabular-nums">{item.maxStockLevel ?? '—'}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <dt className="text-slate-500">Lead Time</dt>
              <dd className="text-lg font-bold text-[#142B4A] tabular-nums">{item.leadTimeDays !== null ? `${item.leadTimeDays} days` : '—'}</dd>
            </div>
          </dl>
        </div>
      )}

      {subTab === 'valuation' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {!canViewCosts ? (
            <ErpEmptyState
              title="Cost & Valuation Restricted"
              description="Your active RBAC role does not include inventory.view_costs or reports.view_financial."
            />
          ) : (
            <dl className="grid sm:grid-cols-3 gap-4 tabular-nums">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <dt className="text-slate-500">Item Valuation Override</dt>
                <dd className="text-base font-bold text-[#142B4A]">{item.valuationMethod}</dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <dt className="text-slate-500">Weighted Average Cost / {item.unitCode}</dt>
                <dd className="text-lg font-bold text-[#142B4A]">{formatBdt(item.averageUnitCost)}</dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <dt className="text-slate-500">Last Purchase Unit Cost</dt>
                <dd className="text-lg font-bold text-[#142B4A]">{formatBdt(item.lastPurchaseCost)}</dd>
              </div>
            </dl>
          )}
        </div>
      )}

      {subTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs">
          {detail.auditLogs.length === 0 ? (
            <ErpEmptyState
              title="No Item Audit Events"
              description="Changes to this item and its policy controls are captured chronologically here."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {detail.auditLogs.map((a) => (
                <div key={a.id} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                  <div>
                    <span className="font-mono text-[#D97714] mr-2">{a.actionType}</span>
                    <span className="text-[#142B4A] font-medium">{a.summary}</span>
                  </div>
                  <span className="text-slate-500">
                    {a.actorName || 'System'} · {String(a.createdAt).slice(0, 19).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <PrintableDocumentModal
        open={printOpen}
        title={`Barcode Label — ${item.sku}`}
        htmlContent={printableLabelHtml}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
