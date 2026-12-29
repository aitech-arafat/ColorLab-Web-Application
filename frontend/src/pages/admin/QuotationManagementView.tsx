import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calculator,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { adminCatalogApi } from '../../services/adminCatalogApi';
import { commerceApi } from '../../services/commerceApi';
import { calculateInternalPrice } from '../../services/pricingApi';
import type { AdminProductSummary } from '../../types/adminCatalog';
import type {
  CheckoutOptionsView,
  QuotationDetailView,
  QuotationStatus,
  QuotationSummaryView,
} from '../../types/commerce';
import { formatBdt, formatDisplayDate } from '../../utils/formatters';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

interface QuoteItemDraft {
  productId: number | null;
  itemTitle: string;
  quantity: number;
  widthInch: string;
  heightInch: string;
  dimensionUnit: 'mm' | 'cm' | 'in' | 'ft' | 'm';
  sideMode: 'single_side' | 'double_side';
  colorMode: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
  useDynamicPricing: boolean;
  unitPrice: string;
  discountAmount: string;
  taxAmount: string;
  notes: string;
}

const DEFAULT_QUOTE_ITEM: QuoteItemDraft = {
  productId: null,
  itemTitle: '',
  quantity: 500,
  widthInch: '',
  heightInch: '',
  dimensionUnit: 'in',
  sideMode: 'double_side',
  colorMode: 'full_color_cmyk',
  useDynamicPricing: false,
  unitPrice: '0',
  discountAmount: '0',
  taxAmount: '0',
  notes: '',
};

export function QuotationManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasPermission, hasAnyPermission } = useAuth();

  const canCreate = hasPermission('quotations.create');
  const canEdit = hasAnyPermission('quotations.edit', 'quotations.publish');
  const canPublish = hasPermission('quotations.publish');
  const canConvert = hasPermission('quotations.convert');

  const [quotes, setQuotes] = useState<QuotationSummaryView[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') ?? '');

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);

  const [selectedQuote, setSelectedQuote] = useState<QuotationDetailView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Builder State
  const [products, setProducts] = useState<AdminProductSummary[]>([]);
  const [checkoutOpts, setCheckoutOpts] = useState<CheckoutOptionsView | null>(null);
  const [qStatus, setQStatus] = useState<QuotationStatus>('in_review');
  const [qValidUntil, setQValidUntil] = useState('');
  const [qDeliveryMethodId, setQDeliveryMethodId] = useState<string>('');
  const [qDeliveryCharge, setQDeliveryCharge] = useState('0');
  const [qDiscountAmount, setQDiscountAmount] = useState('0');
  const [qRequiredAdvance, setQRequiredAdvance] = useState('0');
  const [qPaymentTerms, setQPaymentTerms] = useState('50% advance before printing');
  const [qTermsText, setQTermsText] = useState('');
  const [qRevisionNotes, setQRevisionNotes] = useState('');
  const [qChangeSummary, setQChangeSummary] = useState('');
  const [qItems, setQItems] = useState<QuoteItemDraft[]>([{ ...DEFAULT_QUOTE_ITEM }]);
  const [savingQuote, setSavingQuote] = useState(false);

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cCompany, setCCompany] = useState('');
  const [cTitle, setCTitle] = useState('');
  const [cQuantity, setCQuantity] = useState(500);
  const [cNotes, setCNotes] = useState('');

  // Print Modal
  const [printOpen, setPrintOpen] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await commerceApi.listAdminQuotations({
        status: statusFilter,
        q: searchQuery.trim(),
        limit: 50,
      });
      setQuotes(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load quotations.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    void loadQuotations();
  }, [loadQuotations]);

  useEffect(() => {
    adminCatalogApi
      .listProducts({ limit: 100 })
      .then((res) => setProducts(res.items))
      .catch(() => undefined);
    commerceApi
      .getCheckoutOptions()
      .then((opts) => setCheckoutOpts(opts))
      .catch(() => undefined);
  }, []);

  const populateBuilder = (q: QuotationDetailView) => {
    setQStatus(q.status);
    setQValidUntil(q.validUntil ? q.validUntil.slice(0, 10) : '');
    setQDeliveryMethodId(q.deliveryMethodId ? String(q.deliveryMethodId) : '');
    setQDeliveryCharge(String(q.deliveryCharge ?? 0));
    setQDiscountAmount(String(q.discountAmount ?? 0));
    setQRequiredAdvance(String(q.requiredAdvanceAmount ?? 0));
    setQPaymentTerms(q.paymentTerms || '50% advance before production');
    setQTermsText(q.termsText || '');
    setQRevisionNotes(q.revisionNotes || '');
    setQChangeSummary('');
    setQItems(
      q.items.length > 0
        ? q.items.map((it) => ({
            productId: it.productId,
            itemTitle: it.itemTitle,
            quantity: it.quantity,
            widthInch: it.widthInch ? String(it.widthInch) : '',
            heightInch: it.heightInch ? String(it.heightInch) : '',
            dimensionUnit: 'in',
            sideMode: 'double_side',
            colorMode: 'full_color_cmyk',
            useDynamicPricing: false,
            unitPrice: String(it.unitPrice),
            discountAmount: String(it.discountAmount),
            taxAmount: String(it.taxAmount),
            notes: it.notes || '',
          }))
        : [{ ...DEFAULT_QUOTE_ITEM }],
    );
  };

  const selectQuote = async (id: number) => {
    setDetailLoading(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.getAdminQuotation(id);
      setSelectedQuote(res.quotation);
      populateBuilder(res.quotation);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load quotation.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCalculateItemViaEngine = async (idx: number) => {
    const item = qItems[idx];
    if (!item.productId) {
      setActionError('Select a catalog product first to calculate using the pricing engine.');
      return;
    }
    setActionError(null);
    try {
      const res = await calculateInternalPrice({
        productId: item.productId,
        quantity: item.quantity,
        width: item.widthInch ? Number(item.widthInch) : null,
        height: item.heightInch ? Number(item.heightInch) : null,
        dimensionUnit: item.dimensionUnit,
        sideMode: item.sideMode,
        colorMode: item.colorMode,
      });
      const copy = [...qItems];
      copy[idx] = {
        ...item,
        useDynamicPricing: true,
        unitPrice: String(res.unitPrice),
        taxAmount: String(res.taxAmount),
      };
      setQItems(copy);
      setActionNotice(
        `Calculated unit rate: ${formatBdt(res.unitPrice)} (Total: ${formatBdt(
          res.estimatedTotal,
        )})`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Pricing calculation failed.');
    }
  };

  const handleSaveQuote = async (publishVersion: boolean) => {
    if (!selectedQuote) return;
    setSavingQuote(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.updateAdminQuotation(selectedQuote.id, {
        status: publishVersion ? 'quoted' : qStatus,
        validUntil: qValidUntil || null,
        deliveryMethodId: qDeliveryMethodId ? Number(qDeliveryMethodId) : null,
        deliveryCharge: Number(qDeliveryCharge) || 0,
        discountAmount: Number(qDiscountAmount) || 0,
        requiredAdvanceAmount: Number(qRequiredAdvance) || 0,
        paymentTerms: qPaymentTerms.trim() || null,
        termsText: qTermsText.trim() || null,
        revisionNotes: qRevisionNotes.trim() || null,
        changeSummary:
          qChangeSummary.trim() ||
          (publishVersion
            ? `Published quotation v${selectedQuote.activeVersionNumber + 1}`
            : 'Updated quotation draft'),
        publishVersion,
        items: qItems.map((it) => ({
          productId: it.productId,
          itemTitle: it.itemTitle.trim(),
          quantity: Number(it.quantity) || 1,
          widthInch: it.widthInch ? Number(it.widthInch) : null,
          heightInch: it.heightInch ? Number(it.heightInch) : null,
          dimensionUnit: it.dimensionUnit,
          sideMode: it.sideMode,
          colorMode: it.colorMode,
          useDynamicPricing: it.useDynamicPricing,
          unitPrice: Number(it.unitPrice) || 0,
          discountAmount: Number(it.discountAmount) || 0,
          taxAmount: Number(it.taxAmount) || 0,
          notes: it.notes.trim() || null,
        })),
      });
      setSelectedQuote(res.quotation);
      populateBuilder(res.quotation);
      setActionNotice(
        publishVersion
          ? `Quotation ${res.quotation.quoteNumber} published (v${res.quotation.activeVersionNumber}).`
          : 'Quotation changes saved.',
      );
      await loadQuotations();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save quotation.');
    } finally {
      setSavingQuote(false);
    }
  };

  const handleConvertToOrder = async () => {
    if (!selectedQuote) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.convertAdminQuotation(selectedQuote.id, {
        deliveryMethodId: qDeliveryMethodId ? Number(qDeliveryMethodId) : undefined,
      });
      setActionNotice(`Converted to live Order ${res.orderNumber} (${res.trackingId}).`);
      await selectQuote(selectedQuote.id);
      await loadQuotations();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Conversion failed.');
    }
  };

  const handleCreateNewQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      const res = await commerceApi.createAdminQuotation({
        contactName: cName.trim(),
        contactPhone: cPhone.trim(),
        contactEmail: cEmail.trim() || null,
        companyName: cCompany.trim() || null,
        notes: cNotes.trim() || null,
        items: [
          {
            itemTitle: cTitle.trim(),
            quantity: Number(cQuantity) || 1,
            unitPrice: 0,
          },
        ],
      });
      setCreateOpen(false);
      setCName('');
      setCPhone('');
      setCEmail('');
      setCCompany('');
      setCTitle('');
      setCNotes('');
      setSelectedQuote(res.quotation);
      populateBuilder(res.quotation);
      setActionNotice(`Created quotation ${res.quotation.quoteNumber}.`);
      await loadQuotations();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create quotation.');
    }
  };

  const handlePrint = async (q: QuotationDetailView) => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    try {
      const html = await commerceApi.fetchQuotationDocumentHtml('admin', q.id, language);
      setPrintHtml(html);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load quotation PDF view.');
      setPrintOpen(false);
    } finally {
      setPrintLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'কাস্টম কোটেশন ব্যবস্থাপনা' : 'Custom Quotations & Estimator'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBn
              ? `মোট ${total}টি কোটেশন — প্রাইসিং, ভার্সনিং ও অর্ডার রূপান্তর`
              : `Review ${total} custom print inquiries, calculate prices via pricing rules, publish versions, and convert approved quotes.`}
          </p>
        </div>

        <div className="flex gap-2">
          {canCreate && (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              New Staff Quotation
            </Button>
          )}
          <button
            type="button"
            onClick={() => void loadQuotations()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Quote #, contact name, phone, company..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="requested">Requested</option>
          <option value="in_review">In Review</option>
          <option value="quoted">Quoted</option>
          <option value="accepted">Accepted</option>
          <option value="converted">Converted</option>
          <option value="rejected">Rejected</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {error && <StateNotice tone="error" title={error} />}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-600">Loading quotations...</div>
          ) : quotes.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-sm text-slate-600">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <div>No quotations matched.</div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[75vh] overflow-y-auto">
              {quotes.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => void selectQuote(q.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                    selectedQuote?.id === q.id
                      ? 'bg-[#FFFDF9] border-l-4 border-[#F28C28]'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#142B4A] font-mono">
                      {q.quoteNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] text-[11px] font-semibold uppercase">
                      {q.status.replace('_', ' ')} · v{q.activeVersionNumber}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-800">
                    {q.contactName} ({q.contactPhone})
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>{formatDisplayDate(q.createdAt)}</span>
                    <span className="font-bold text-xs text-[#142B4A] tabular-nums">
                      {formatBdt(q.totalAmount)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {detailLoading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
              Loading quotation builder...
            </div>
          ) : !selectedQuote ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Select a quotation to estimate prices, publish a formal version, or convert accepted quotes to orders.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5 text-xs">
              {actionError && <StateNotice tone="error" title={actionError} />}
              {actionNotice && <StateNotice tone="success" title={actionNotice} />}

              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-[#142B4A] font-mono">
                      {selectedQuote.quoteNumber}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded bg-[#142B4A] text-white font-semibold uppercase">
                      {selectedQuote.status} (v{selectedQuote.activeVersionNumber})
                    </span>
                  </div>
                  <p className="text-slate-600 mt-1">
                    {selectedQuote.customerId ? (
                      <Link
                        to={resolveAdminUrl(`/customers/${selectedQuote.customerId}`)}
                        className="font-semibold text-[#142B4A] hover:text-[#F28C28] underline decoration-dotted"
                      >
                        {selectedQuote.contactName}
                      </Link>
                    ) : (
                      selectedQuote.contactName
                    )}{' '}
                    · {selectedQuote.contactPhone}{' '}
                    {selectedQuote.companyName ? `· ${selectedQuote.companyName}` : ''}
                  </p>
                  {selectedQuote.notes && (
                    <p className="text-slate-700 mt-1 bg-slate-50 p-2 rounded border border-slate-200">
                      Customer Inquiry Notes: {selectedQuote.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePrint(selectedQuote)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-[#142B4A] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Quote</span>
                  </button>
                  {selectedQuote.status === 'accepted' &&
                    !selectedQuote.convertedOrderId &&
                    canConvert && (
                      <Button variant="primary" onClick={() => void handleConvertToOrder()}>
                        <ShoppingBag className="w-4 h-4 mr-1.5" />
                        Convert to Order
                      </Button>
                    )}
                </div>
              </div>

              {/* Metadata Controls */}
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={qStatus}
                    disabled={!canEdit}
                    onChange={(e) => setQStatus(e.target.value as QuotationStatus)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="requested">Requested</option>
                    <option value="in_review">In Review</option>
                    <option value="quoted">Quoted</option>
                    <option value="accepted">Accepted</option>
                    <option value="rejected">Rejected</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Valid Until</label>
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={qValidUntil}
                    onChange={(e) => setQValidUntil(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Delivery Method</label>
                  <select
                    value={qDeliveryMethodId}
                    disabled={!canEdit}
                    onChange={(e) => setQDeliveryMethodId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">None / Custom</option>
                    {checkoutOpts?.deliveryMethods.map((dm) => (
                      <option key={dm.id} value={dm.id}>
                        {dm.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Delivery Fee (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={qDeliveryCharge}
                    onChange={(e) => setQDeliveryCharge(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quote Discount (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={qDiscountAmount}
                    onChange={(e) => setQDiscountAmount(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Required Advance (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={qRequiredAdvance}
                    onChange={(e) => setQRequiredAdvance(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {/* Line Items Builder */}
              <div className="space-y-3 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#142B4A]">Quotation Line Items</span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setQItems([...qItems, { ...DEFAULT_QUOTE_ITEM }])}
                      className="text-xs font-semibold text-[#F28C28] cursor-pointer"
                    >
                      + Add Line Item
                    </button>
                  )}
                </div>

                {qItems.map((it, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                  >
                    <div className="grid sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Product Link
                        </label>
                        <select
                          disabled={!canEdit}
                          value={it.productId ?? ''}
                          onChange={(e) => {
                            const pid = e.target.value ? Number(e.target.value) : null;
                            const prod = products.find((p) => p.id === pid);
                            const copy = [...qItems];
                            copy[idx] = {
                              ...it,
                              productId: pid,
                              itemTitle: prod && !it.itemTitle ? prod.nameEn : it.itemTitle,
                            };
                            setQItems(copy);
                          }}
                          className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                        >
                          <option value="">Custom Item</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nameEn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Item Title *
                        </label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={it.itemTitle}
                          onChange={(e) => {
                            const copy = [...qItems];
                            copy[idx] = { ...it, itemTitle: e.target.value };
                            setQItems(copy);
                          }}
                          className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-5 gap-2 items-end">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Qty
                        </label>
                        <input
                          type="number"
                          min={1}
                          disabled={!canEdit}
                          value={it.quantity}
                          onChange={(e) => {
                            const copy = [...qItems];
                            copy[idx] = { ...it, quantity: Number(e.target.value) || 1 };
                            setQItems(copy);
                          }}
                          className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Unit Price (BDT)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          disabled={!canEdit}
                          value={it.unitPrice}
                          onChange={(e) => {
                            const copy = [...qItems];
                            copy[idx] = { ...it, unitPrice: e.target.value };
                            setQItems(copy);
                          }}
                          className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Item Discount
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          disabled={!canEdit}
                          value={it.discountAmount}
                          onChange={(e) => {
                            const copy = [...qItems];
                            copy[idx] = { ...it, discountAmount: e.target.value };
                            setQItems(copy);
                          }}
                          className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Tax
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          disabled={!canEdit}
                          value={it.taxAmount}
                          onChange={(e) => {
                            const copy = [...qItems];
                            copy[idx] = { ...it, taxAmount: e.target.value };
                            setQItems(copy);
                          }}
                          className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        {it.productId && canEdit && (
                          <button
                            type="button"
                            onClick={() => void handleCalculateItemViaEngine(idx)}
                            className="h-8 px-2.5 rounded bg-[#142B4A] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Calculate via Pricing Engine"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                            <span>Calc</span>
                          </button>
                        )}
                        {qItems.length > 1 && canEdit && (
                          <button
                            type="button"
                            onClick={() => setQItems(qItems.filter((_, i) => i !== idx))}
                            className="h-8 px-2 rounded border border-red-300 text-red-700 font-semibold cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Terms</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={qPaymentTerms}
                    onChange={(e) => setQPaymentTerms(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Version Change Summary
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={qChangeSummary}
                    onChange={(e) => setQChangeSummary(e.target.value)}
                    placeholder="e.g. Updated 300 GSM Art Card lamination pricing"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {canEdit && (
                <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingQuote}
                    onClick={() => void handleSaveQuote(false)}
                  >
                    Save Draft / Updates
                  </Button>
                  {canPublish && (
                    <Button
                      type="button"
                      variant="primary"
                      disabled={savingQuote}
                      onClick={() => void handleSaveQuote(true)}
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Publish Version v{selectedQuote.activeVersionNumber + 1} (Send to Customer)
                    </Button>
                  )}
                </div>
              )}

              {/* Version History */}
              {selectedQuote.versions.length > 0 && (
                <div className="border-t border-slate-200 pt-3 space-y-1.5">
                  <div className="font-bold text-[#142B4A]">Published Version History</div>
                  {selectedQuote.versions.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between p-2 rounded bg-slate-50 border border-slate-200"
                    >
                      <span>
                        <strong>v{v.versionNumber}</strong> ({v.statusAtVersion}) —{' '}
                        {v.changeSummary || 'Published'} · {v.createdByName || 'Staff'}
                      </span>
                      <span className="font-bold tabular-nums">{formatBdt(v.totalAmount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Staff Quotation Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="New Staff Quotation"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F7F8FA]">
              <h3 className="font-bold text-base text-[#142B4A]">Create New Custom Quotation</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateNewQuotation(e)} className="p-5 space-y-3 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Name *</label>
                  <input
                    type="text"
                    required
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone (BD) *</label>
                  <input
                    type="tel"
                    required
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company</label>
                  <input
                    type="text"
                    value={cCompany}
                    onChange={(e) => setCCompany(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Initial Job / Item Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                    placeholder="e.g. 5000 Custom Box Cartons"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={cQuantity}
                    onChange={(e) => setCQuantity(Number(e.target.value) || 1)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={cNotes}
                  onChange={(e) => setCNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Create Quotation
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PrintableDocumentModal
        open={printOpen}
        title={selectedQuote ? `${selectedQuote.quoteNumber} — Commercial Quote` : 'Quotation'}
        htmlContent={printHtml}
        loading={printLoading}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
