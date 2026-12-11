import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MessageSquare,
  Printer,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { commerceApi } from '../../services/commerceApi';
import type {
  CheckoutOptionsView,
  QuotationDetailView,
  QuotationSummaryView,
} from '../../types/commerce';
import { formatBdt, formatDisplayDate } from '../../utils/formatters';

function getQuoteStatusBadge(status: string, isExpired: boolean): string {
  if (isExpired && status !== 'converted') {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  switch (status) {
    case 'accepted':
    case 'converted':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'rejected':
    case 'expired':
      return 'bg-red-50 text-red-800 border-red-200';
    case 'quoted':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    default:
      return 'bg-sky-50 text-[#142B4A] border-sky-200';
  }
}

export function CustomerQuotationsView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();

  const [quotes, setQuotes] = useState<QuotationSummaryView[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedQuote, setSelectedQuote] = useState<QuotationDetailView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Convert accepted quote to order controls
  const [showConvertPanel, setShowConvertPanel] = useState(false);
  const [checkoutOpts, setCheckoutOpts] = useState<CheckoutOptionsView | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<number | 'new'>('new');
  const [deliveryMethodId, setDeliveryMethodId] = useState<number | null>(null);
  const [paymentMethodId, setPaymentMethodId] = useState<number | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [district, setDistrict] = useState('Cumilla');
  const [converting, setConverting] = useState(false);

  const [printOpen, setPrintOpen] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await commerceApi.listCustomerQuotations({ status: statusFilter, limit: 50 });
      setQuotes(res.items);
      setTotal(res.total);
      if (res.items.length > 0 && !selectedQuote) {
        const detail = await commerceApi.getCustomerQuotation(res.items[0].id);
        setSelectedQuote(detail.quotation);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load quotations.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadQuotations();
  }, [loadQuotations]);

  const openQuoteDetail = async (id: number) => {
    setDetailLoading(true);
    setActionError(null);
    setActionNotice(null);
    setShowConvertPanel(false);
    try {
      const res = await commerceApi.getCustomerQuotation(id);
      setSelectedQuote(res.quotation);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load quotation details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDecision = async (decision: 'accept' | 'reject' | 'request_revision') => {
    if (!selectedQuote) return;
    if (decision === 'request_revision' && decisionNote.trim().length < 4) {
      setActionError(
        isBn
          ? 'রিভিশন অনুরোধের জন্য কমপক্ষে ৪ অক্ষরের নোট লিখুন।'
          : 'Please include revision instructions before requesting a revision.',
      );
      return;
    }
    setSubmittingDecision(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.customerQuotationDecision(
        selectedQuote.id,
        decision,
        decisionNote.trim() || undefined,
      );
      setSelectedQuote(res.quotation);
      setDecisionNote('');
      setActionNotice(
        decision === 'accept'
          ? isBn
            ? 'কোটেশন অনুমোদিত হয়েছে! এখন অর্ডারে রূপান্তর করতে পারেন।'
            : 'Quotation accepted! You can now convert it into an order.'
          : decision === 'request_revision'
            ? isBn
              ? 'রিভিশনের অনুরোধ পাঠানো হয়েছে।'
              : 'Revision request sent to ColorLab estimator team.'
            : isBn
              ? 'কোটেশন প্রত্যাখ্যান করা হয়েছে।'
              : 'Quotation marked as rejected.',
      );
      await loadQuotations();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record decision.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  const openConvertOrderForm = async () => {
    if (!selectedQuote) return;
    setActionError(null);
    setShowConvertPanel(true);
    if (!checkoutOpts) {
      try {
        const opts = await commerceApi.getCheckoutOptions();
        setCheckoutOpts(opts);
        if (opts.deliveryMethods.length > 0) setDeliveryMethodId(opts.deliveryMethods[0].id);
        if (opts.paymentMethods.length > 0) setPaymentMethodId(opts.paymentMethods[0].id);
        if (opts.savedAddresses.length > 0) {
          const def = opts.savedAddresses.find((a) => a.isDefaultDelivery) ?? opts.savedAddresses[0];
          setSelectedAddressId(def.id);
        }
        setRecipientName(selectedQuote.contactName);
        setRecipientPhone(selectedQuote.contactPhone);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to load delivery options.');
      }
    }
  };

  const handleConvertToOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuote) return;
    setConverting(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const payload: Record<string, unknown> = {
        deliveryMethodId,
        paymentMethodId,
      };
      if (selectedAddressId !== 'new') {
        payload.shippingAddressId = selectedAddressId;
      } else {
        payload.shippingAddress = {
          recipientName: recipientName.trim() || selectedQuote.contactName,
          recipientPhone: recipientPhone.trim() || selectedQuote.contactPhone,
          addressLine1: addressLine1.trim(),
          district: district.trim() || 'Cumilla',
        };
      }
      const res = await commerceApi.convertCustomerQuotation(selectedQuote.id, payload);
      setShowConvertPanel(false);
      setActionNotice(
        isBn
          ? `অর্ডার তৈরি হয়েছে: ${res.orderNumber} (ট্র্যাকিং: ${res.trackingId})`
          : `Converted to Order ${res.orderNumber} (Tracking: ${res.trackingId}).`,
      );
      await openQuoteDetail(selectedQuote.id);
      await loadQuotations();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to convert quotation.');
    } finally {
      setConverting(false);
    }
  };

  const handlePrint = async (quote: QuotationDetailView) => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    try {
      const html = await commerceApi.fetchQuotationDocumentHtml('customer', quote.id, language);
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
            {isBn ? 'আমার কাস্টম কোটেশন' : 'My Custom Quotations'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBn
              ? `মোট ${total}টি কোটেশন অনুরোধ ও অনুমোদন ইতিহাস`
              : `Review pricing proposals, download print quotes, approve, or convert ${total} quotations to orders.`}
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="primary" onClick={() => navigate('/request-quote')}>
            {isBn ? '+ নতুন কোটেশন অনুরোধ' : '+ Request New Quote'}
          </Button>
          <button
            type="button"
            onClick={() => void loadQuotations()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
        <label className="text-xs font-semibold text-slate-600">
          {isBn ? 'স্ট্যাটাস:' : 'Filter Status:'}
        </label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-[#142B4A]"
        >
          <option value="all">{isBn ? 'সকল কোটেশন' : 'All Quotations'}</option>
          <option value="requested">{isBn ? 'অনুরোধকৃত' : 'Requested'}</option>
          <option value="in_review">{isBn ? 'পর্যালোচনাধীন' : 'In Review'}</option>
          <option value="quoted">{isBn ? 'মূল্য প্রেরিত (Quoted)' : 'Quoted'}</option>
          <option value="accepted">{isBn ? 'গৃহীত (Accepted)' : 'Accepted'}</option>
          <option value="converted">{isBn ? 'অর্ডারে রূপান্তরিত' : 'Converted to Order'}</option>
          <option value="rejected">{isBn ? 'প্রত্যাখ্যাত' : 'Rejected'}</option>
          <option value="expired">{isBn ? 'মেয়াদোত্তীর্ণ' : 'Expired'}</option>
        </select>
      </div>

      {error && <StateNotice tone="error" title={error} />}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          {isBn ? 'কোটেশন লোড হচ্ছে...' : 'Loading your quotations...'}
        </div>
      ) : quotes.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="font-bold text-[#142B4A]">
            {isBn ? 'কোনো কোটেশন পাওয়া যায়নি' : 'No Quotations Yet'}
          </div>
          <p className="text-sm text-slate-600">
            {isBn
              ? 'কাস্টম বা বাল্ক প্রিন্টিং কাজের জন্য কোটেশন অনুরোধ পাঠান।'
              : 'Need custom paper, die-cut packaging, or high-volume offset printing? Submit a quote request.'}
          </p>
          <Button variant="primary" onClick={() => navigate('/request-quote')}>
            {isBn ? 'কোটেশন অনুরোধ করুন' : 'Request Custom Quote'}
          </Button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            {quotes.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => void openQuoteDetail(q.id)}
                className={`w-full text-left bg-white rounded-xl border p-4 transition-colors cursor-pointer space-y-2 ${
                  selectedQuote?.id === q.id
                    ? 'border-[#F28C28] ring-2 ring-[#F28C28]/20'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#142B4A] font-mono">
                      {q.quoteNumber}
                    </div>
                    <div className="text-xs text-slate-500">
                      v{q.activeVersionNumber} · {formatDisplayDate(q.createdAt, language)}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase border ${getQuoteStatusBadge(
                      q.status,
                      q.isExpired,
                    )}`}
                  >
                    {q.isExpired && q.status !== 'converted' ? 'EXPIRED' : q.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
                  <span className="text-slate-600">
                    {q.itemCount} {isBn ? 'আইটেম' : 'items'}
                  </span>
                  <span className="font-bold text-[#142B4A] tabular-nums">
                    {q.totalAmount > 0
                      ? formatBdt(q.totalAmount, language)
                      : isBn
                        ? 'মূল্য নির্ধারণাধীন'
                        : 'Pending Quote'}
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {detailLoading ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                {isBn ? 'কোটেশন লোড হচ্ছে...' : 'Loading quotation details...'}
              </div>
            ) : selectedQuote ? (
              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
                {actionError && <StateNotice tone="error" title={actionError} />}
                {actionNotice && <StateNotice tone="success" title={actionNotice} />}

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#142B4A] font-mono">
                        {selectedQuote.quoteNumber}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded text-xs font-semibold uppercase border ${getQuoteStatusBadge(
                          selectedQuote.status,
                          selectedQuote.isExpired,
                        )}`}
                      >
                        {selectedQuote.isExpired && selectedQuote.status !== 'converted'
                          ? 'EXPIRED'
                          : selectedQuote.status.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-slate-500">
                        v{selectedQuote.activeVersionNumber}
                      </span>
                    </div>
                    {selectedQuote.validUntil && (
                      <p className="text-xs text-slate-600">
                        {isBn ? 'মেয়াদ উত্তীর্ণের তারিখ:' : 'Valid Until:'}{' '}
                        <strong>{formatDisplayDate(selectedQuote.validUntil, language)}</strong>
                      </p>
                    )}
                    {selectedQuote.convertedOrderNumber && (
                      <p className="text-xs font-semibold text-emerald-700">
                        {isBn ? 'রূপান্তরিত অর্ডার:' : 'Converted Order:'}{' '}
                        <span className="font-mono">{selectedQuote.convertedOrderNumber}</span>
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handlePrint(selectedQuote)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer self-start"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isBn ? 'প্রিন্ট / PDF' : 'Print Quotation'}</span>
                  </button>
                </div>

                {/* Line items */}
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-[#142B4A]">
                    {isBn ? 'প্রস্তাবিত আইটেমসমূহ' : 'Quoted Items'}
                  </h4>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                    {selectedQuote.items.map((item) => (
                      <div key={item.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="font-bold text-sm text-[#142B4A]">{item.itemTitle}</div>
                          <div className="text-slate-600">
                            {isBn ? 'পরিমাণ:' : 'Qty:'} {item.quantity}
                            {item.widthInch && item.heightInch
                              ? ` · ${item.widthInch}" × ${item.heightInch}"`
                              : ''}
                            {item.unitPrice > 0
                              ? ` · ${isBn ? 'একক:' : 'Rate:'} ${formatBdt(item.unitPrice, language)}`
                              : ''}
                          </div>
                          {item.notes && <p className="text-slate-500">{item.notes}</p>}
                        </div>
                        <div className="font-bold text-sm text-[#142B4A] tabular-nums shrink-0">
                          {item.lineTotal > 0 ? formatBdt(item.lineTotal, language) : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pricing Summary */}
                {selectedQuote.totalAmount > 0 && (
                  <div className="rounded-xl bg-[#F7F8FA] border border-slate-200 p-4 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span>{isBn ? 'সাবটোটাল:' : 'Subtotal:'}</span>
                      <span className="tabular-nums">
                        {formatBdt(selectedQuote.subtotalAmount, language)}
                      </span>
                    </div>
                    {selectedQuote.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>{isBn ? 'ডিসকাউন্ট:' : 'Discount:'}</span>
                        <span className="tabular-nums">
                          -{formatBdt(selectedQuote.discountAmount, language)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>{isBn ? 'ডেলিভারি চার্জ:' : 'Delivery Charge:'}</span>
                      <span className="tabular-nums">
                        {formatBdt(selectedQuote.deliveryCharge, language)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>{isBn ? 'ভ্যাট/ট্যাক্স:' : 'Tax / VAT:'}</span>
                      <span className="tabular-nums">
                        {formatBdt(selectedQuote.taxAmount, language)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-sm text-[#142B4A] border-t border-slate-200 pt-1.5">
                      <span>{isBn ? 'সর্বমোট কোটেশন মূল্য:' : 'Total Quote Amount:'}</span>
                      <span className="tabular-nums">
                        {formatBdt(selectedQuote.totalAmount, language)}
                      </span>
                    </div>
                    {selectedQuote.requiredAdvanceAmount > 0 && (
                      <div className="flex justify-between font-semibold text-[#F28C28]">
                        <span>{isBn ? 'প্রয়োজনীয় অগ্রিম:' : 'Required Advance:'}</span>
                        <span className="tabular-nums">
                          {formatBdt(selectedQuote.requiredAdvanceAmount, language)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {selectedQuote.paymentTerms && (
                  <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <strong>{isBn ? 'পেমেন্ট শর্তাবলী:' : 'Payment Terms:'}</strong>{' '}
                    {selectedQuote.paymentTerms}
                  </div>
                )}

                {selectedQuote.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#142B4A]">
                      {isBn ? 'সংযুক্ত রেফারেন্স ফাইল' : 'Attached Reference Files'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedQuote.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={`/api/v1/quotations/attachments/${att.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-[#142B4A]"
                        >
                          <Download className="w-3.5 h-3.5 text-[#F28C28]" />
                          <span>{att.originalFilename}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Customer Decision Actions */}
                {selectedQuote.status === 'quoted' && !selectedQuote.isExpired && (
                  <div className="rounded-xl border border-[#F28C28]/40 bg-[#FFFDF9] p-4 space-y-3">
                    <div className="text-xs font-bold text-[#142B4A]">
                      {isBn ? 'আপনার সিদ্ধান্ত জানান' : 'Respond to Quotation'}
                    </div>
                    <textarea
                      rows={2}
                      value={decisionNote}
                      onChange={(e) => setDecisionNote(e.target.value)}
                      placeholder={
                        isBn
                          ? 'প্রয়োজনে রিভিশন বা মন্তব্য লিখুন...'
                          : 'Optional comments or revision notes...'
                      }
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-xs bg-white"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        disabled={submittingDecision}
                        onClick={() => void handleDecision('accept')}
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1.5" />
                        {isBn ? 'কোটেশন গ্রহণ করুন' : 'Accept Quotation'}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={submittingDecision}
                        onClick={() => void handleDecision('request_revision')}
                      >
                        <MessageSquare className="w-4 h-4 mr-1.5" />
                        {isBn ? 'রিভিশন অনুরোধ' : 'Request Revision'}
                      </Button>
                      <button
                        type="button"
                        disabled={submittingDecision}
                        onClick={() => void handleDecision('reject')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Convert Accepted Quotation to Order */}
                {selectedQuote.status === 'accepted' && !selectedQuote.convertedOrderId && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                    {!showConvertPanel ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-emerald-900">
                          <strong>
                            {isBn ? 'কোটেশন অনুমোদিত হয়েছে!' : 'Quotation Accepted!'}
                          </strong>{' '}
                          {isBn
                            ? 'ডেলিভারি ও পেমেন্ট মাধ্যম নির্বাচন করে অর্ডার নিশ্চিত করুন।'
                            : 'Select delivery & payment preferences to convert this quote into a live order.'}
                        </div>
                        <Button variant="primary" onClick={() => void openConvertOrderForm()}>
                          <ShoppingBag className="w-4 h-4 mr-1.5" />
                          {isBn ? 'অর্ডারে রূপান্তর করুন' : 'Convert to Order'}
                        </Button>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleConvertToOrder(e)} className="space-y-3">
                        <div className="font-bold text-sm text-[#142B4A]">
                          {isBn ? 'অর্ডারে রূপান্তর নিশ্চিত করুন' : 'Confirm Delivery & Payment Details'}
                        </div>
                        {checkoutOpts && checkoutOpts.savedAddresses.length > 0 && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              {isBn ? 'সংরক্ষিত ঠিকানা' : 'Saved Address'}
                            </label>
                            <select
                              value={selectedAddressId}
                              onChange={(e) =>
                                setSelectedAddressId(
                                  e.target.value === 'new' ? 'new' : Number(e.target.value),
                                )
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              {checkoutOpts.savedAddresses.map((addr) => (
                                <option key={addr.id} value={addr.id}>
                                  {addr.label} — {addr.addressLine1}, {addr.district}
                                </option>
                              ))}
                              <option value="new">
                                {isBn ? '+ নতুন ঠিকানা ব্যবহার করুন' : '+ Enter New Shipping Address'}
                              </option>
                            </select>
                          </div>
                        )}

                        {selectedAddressId === 'new' && (
                          <div className="grid sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              required
                              placeholder={isBn ? 'প্রাপকের নাম' : 'Recipient Name'}
                              value={recipientName}
                              onChange={(e) => setRecipientName(e.target.value)}
                              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                            />
                            <input
                              type="text"
                              required
                              placeholder={isBn ? 'ফোন নম্বর' : 'Recipient Phone'}
                              value={recipientPhone}
                              onChange={(e) => setRecipientPhone(e.target.value)}
                              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                            />
                            <input
                              type="text"
                              required
                              placeholder={isBn ? 'বাড়ি/রোড/এলাকা' : 'Address Line 1'}
                              value={addressLine1}
                              onChange={(e) => setAddressLine1(e.target.value)}
                              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:col-span-2"
                            />
                            <input
                              type="text"
                              required
                              placeholder={isBn ? 'জেলা' : 'District'}
                              value={district}
                              onChange={(e) => setDistrict(e.target.value)}
                              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:col-span-2"
                            />
                          </div>
                        )}

                        {checkoutOpts && (
                          <div className="grid sm:grid-cols-2 gap-2.5">
                            <select
                              value={deliveryMethodId ?? ''}
                              onChange={(e) => setDeliveryMethodId(Number(e.target.value))}
                              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              {checkoutOpts.deliveryMethods.map((dm) => (
                                <option key={dm.id} value={dm.id}>
                                  {isBn ? dm.nameBn : dm.nameEn}
                                </option>
                              ))}
                            </select>
                            <select
                              value={paymentMethodId ?? ''}
                              onChange={(e) => setPaymentMethodId(Number(e.target.value))}
                              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              {checkoutOpts.paymentMethods.map((pm) => (
                                <option key={pm.id} value={pm.id}>
                                  {isBn ? pm.nameBn : pm.nameEn}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="flex gap-2">
                          <Button type="submit" variant="primary" disabled={converting}>
                            {converting
                              ? isBn
                                ? 'তৈরি হচ্ছে...'
                                : 'Creating Order...'
                              : isBn
                                ? 'অর্ডার কনফার্ম করুন'
                                : 'Confirm & Create Order'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowConvertPanel(false)}
                          >
                            {isBn ? 'বাতিল' : 'Cancel'}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      <PrintableDocumentModal
        open={printOpen}
        title={
          selectedQuote
            ? `${selectedQuote.quoteNumber} — ${isBn ? 'কোটেশন' : 'Commercial Quotation'}`
            : 'Quotation'
        }
        htmlContent={printHtml}
        loading={printLoading}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
