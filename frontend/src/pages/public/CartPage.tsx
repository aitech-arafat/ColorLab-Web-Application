import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Edit3,
  FileWarning,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import { useCart } from '../../app/CartContext';
import { useLanguage } from '../../app/LanguageContext';
import { SeoHead } from '../../components/SeoHead';
import { Button, StateNotice } from '../../components/ui/Primitives';

export function CartPage() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { cart, loading, mutating, updateItem, removeItem, clearCart, applyCoupon, removeCoupon } =
    useCart();

  const [couponInput, setCouponInput] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const handleQuantityChange = async (itemId: number, nextQty: number) => {
    setFeedback(null);
    try {
      await updateItem(itemId, { quantity: Math.max(1, nextQty) });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to update quantity.',
      });
    }
  };

  const handleRemove = async (itemId: number) => {
    setFeedback(null);
    try {
      await removeItem(itemId);
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove item.',
      });
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setFeedback(null);
    try {
      await applyCoupon(couponInput.trim().toUpperCase());
      setCouponInput('');
      setFeedback({
        tone: 'success',
        text: isBn ? 'কুপন কোড সফলভাবে প্রয়োগ হয়েছে।' : 'Coupon code applied cleanly.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Coupon code could not be applied.',
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <SeoHead
        title={isBn ? 'শপিং কার্ট — কালারল্যাব প্রিন্টার্স' : 'Shopping Cart — ColorLab Printers'}
        description={
          isBn
            ? 'আপনার নির্বাচিত প্রিন্টিং পণ্য, স্পেসিফিকেশন ও BDT মূল্য পর্যালোচনা করুন।'
            : 'Review your configured printing items, specifications, and verified BDT totals before checkout.'
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
            {isBn ? 'আপনার শপিং কার্ট' : 'Shopping Cart'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isBn
              ? `${cart.itemCount}টি আইটেম · মোট ${cart.totalUnits} ইউনিট`
              : `${cart.itemCount} configured item(s) · ${cart.totalUnits.toLocaleString()} total units`}
          </p>
        </div>
        {cart.items.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={mutating}
            onClick={() => void clearCart()}
          >
            {isBn ? 'কার্ট খালি করুন' : 'Clear Cart'}
          </Button>
        )}
      </div>

      {!cart.cartReady && (
        <StateNotice
          tone="database"
          title={isBn ? 'ডাটাবেজ সংযোগ অপেক্ষমান' : 'Database Connection Pending'}
          message={
            isBn
              ? 'অনলাইন শপিং কার্ট ব্যবহারের জন্য MySQL ডাটাবেজ সংযুক্ত থাকতে হবে।'
              : 'Online shopping cart persistence activates automatically once the MySQL database is connected.'
          }
        />
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-600">
          {isBn ? 'কার্টের তথ্য লোড হচ্ছে...' : 'Loading your saved shopping cart...'}
        </div>
      ) : cart.items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF4E8] text-[#F28C28] flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl font-bold text-[#142B4A]">
              {isBn ? 'আপনার শপিং কার্ট খালি' : 'Your shopping cart is empty'}
            </h2>
            <p className="text-sm text-slate-600">
              {isBn
                ? 'ক্যাটালগ থেকে আপনার পছন্দের প্রিন্টিং পণ্য কনফিগার করুন অথবা কাস্টম কোটেশন অনুরোধ করুন।'
                : 'Configure a commercial printing product from our catalog or request a custom quotation for bespoke specifications.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/products"
              className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold"
            >
              {isBn ? 'পণ্য ব্রাউজ করুন' : 'Browse Printing Catalog'}
            </Link>
            <Link
              to="/request-quote"
              className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold"
            >
              {isBn ? 'কাস্টম কোটেশন চান' : 'Request Custom Quote'}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Items Column */}
          <div className="lg:col-span-8 space-y-4">
            {cart.items.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex gap-4 min-w-0">
                    {item.primaryImagePath ? (
                      <img
                        src={item.primaryImagePath}
                        alt={isBn ? item.productNameBn : item.productNameEn}
                        className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-[#F7F8FA] border border-slate-200 flex items-center justify-center shrink-0 text-xs font-bold text-[#142B4A]">
                        PRINT
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-[#D97714]">
                        {isBn ? item.categoryNameBn : item.categoryNameEn} ·{' '}
                        <span className="font-mono text-slate-500">{item.productSku}</span>
                      </div>
                      <Link
                        to={`/products/${encodeURIComponent(item.productSlug)}`}
                        className="text-base font-bold text-[#142B4A] hover:text-[#D97714] block"
                      >
                        {isBn ? item.productNameBn : item.productNameEn}
                      </Link>
                      <div className="flex flex-wrap gap-2 text-xs text-slate-600 pt-1">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] font-medium">
                          {item.sideMode === 'double_side'
                            ? isBn
                              ? 'দুইপাশ'
                              : 'Double-Sided'
                            : isBn
                              ? 'একপাশ'
                              : 'Single-Sided'}
                        </span>
                        {item.isUrgent && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
                            {isBn ? 'জরুরি অর্ডার' : 'Urgent Priority'}
                          </span>
                        )}
                        {item.includeDesignService && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-semibold">
                            {isBn ? 'ডিজাইন সেবা যুক্ত' : 'Design Service'}
                          </span>
                        )}
                        {item.requiresArtwork && (
                          <span className="px-2 py-0.5 rounded bg-[#FFF4E8] text-[#9A4A05] font-medium">
                            {item.specSnapshot?.tempUploadUuids?.length
                              ? isBn
                                ? `আর্টওয়ার্ক যুক্ত (${item.specSnapshot.tempUploadUuids.length} ফাইল)`
                                : `Artwork Attached (${item.specSnapshot.tempUploadUuids.length})`
                              : item.specSnapshot?.artworkChoice === 'design_service'
                                ? isBn
                                  ? 'ডিজাইন সার্ভিস অনুরোধ'
                                  : 'Design Service Brief'
                                : item.specSnapshot?.artworkChoice === 'artwork_reuse'
                                  ? isBn
                                    ? 'পূর্বের আর্টওয়ার্ক পুনঃব্যবহার'
                                    : 'Reuse Approved Artwork'
                                  : isBn
                                    ? 'অর্ডারের পর আর্টওয়ার্ক দিন'
                                    : 'Artwork Required After Order'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-lg font-extrabold text-[#142B4A] tabular-nums">
                      ৳{item.lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      ৳{item.unitPrice.toFixed(2)} / {isBn ? 'ইউনিট' : 'unit'}
                    </div>
                  </div>
                </div>

                {item.specSnapshot.normalizedSummary?.length > 0 && (
                  <div className="rounded-xl bg-[#F7F8FA] border border-slate-100 p-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-700">
                    {item.specSnapshot.normalizedSummary.map((s) => (
                      <span key={s.optionCode}>
                        <strong className="text-[#142B4A]">
                          {isBn ? s.optionNameBn : s.optionNameEn}:
                        </strong>{' '}
                        {isBn ? s.valueDisplayBn : s.valueDisplayEn}
                      </span>
                    ))}
                  </div>
                )}

                {item.priceChangedSinceAdded && (
                  <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    <FileWarning className="w-4 h-4 shrink-0" />
                    <span>
                      {isBn
                        ? 'বর্তমান সার্ভার প্রাইসিং অনুযায়ী এই আইটেমের মূল্য হালনাগাদ করা হয়েছে।'
                        : 'Unit pricing was refreshed automatically from active server rate tables.'}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      {isBn ? 'পরিমাণ:' : 'Qty:'}
                    </span>
                    <div className="inline-flex items-center rounded-lg border border-slate-300 overflow-hidden">
                      <button
                        type="button"
                        disabled={mutating || item.quantity <= 1}
                        onClick={() => void handleQuantityChange(item.id, item.quantity - 50)}
                        className="w-9 h-9 inline-flex items-center justify-center bg-[#F7F8FA] hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-sm font-bold text-[#142B4A] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={mutating}
                        onClick={() => void handleQuantityChange(item.id, item.quantity + 50)}
                        className="w-9 h-9 inline-flex items-center justify-center bg-[#F7F8FA] hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <Link
                      to={`/products/${encodeURIComponent(item.productSlug)}?editCartItem=${item.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#142B4A] hover:text-[#D97714]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'স্পেক পরিবর্তন' : 'Edit Specs'}</span>
                    </Link>
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void handleRemove(item.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'সরান' : 'Remove'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Summary Column */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <h2 className="text-lg font-bold text-[#142B4A]">
                {isBn ? 'অর্ডার সারসংক্ষেপ (BDT)' : 'Order Summary (BDT)'}
              </h2>

              {/* Coupon Box */}
              <form onSubmit={handleApplyCoupon} className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600">
                  {isBn ? 'কুপন কোড' : 'Promotional Coupon Code'}
                </label>
                {cart.coupon ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 font-bold text-emerald-800">
                      <Tag className="w-3.5 h-3.5" />
                      <span>{cart.coupon.code}</span>
                      <span>(-৳{cart.coupon.discountAmount.toFixed(2)})</span>
                    </div>
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void removeCoupon()}
                      className="text-red-700 font-semibold hover:underline cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Remove'}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder={isBn ? 'যেমন: PRINT10' : 'Enter coupon code'}
                      className="flex-1 min-w-0 min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm uppercase"
                    />
                    <Button type="submit" variant="secondary" size="sm" disabled={mutating}>
                      {isBn ? 'প্রয়োগ' : 'Apply'}
                    </Button>
                  </div>
                )}
              </form>

              <div className="space-y-2 text-sm border-t border-slate-100 pt-4">
                <div className="flex justify-between text-slate-600">
                  <span>{isBn ? 'সাবটোটাল' : 'Subtotal'}</span>
                  <span className="tabular-nums font-medium">
                    ৳{cart.subtotalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                {cart.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>{isBn ? 'ছাড় (পণ্য + কুপন)' : 'Total Discount'}</span>
                    <span className="tabular-nums">
                      -৳{cart.discountAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{isBn ? 'ভ্যাট/কর' : 'Tax / VAT'}</span>
                  <span className="tabular-nums font-medium">
                    ৳{cart.taxAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>{isBn ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                  <span>{isBn ? 'চেকআউটে নির্ধারিত' : 'Calculated at checkout'}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-[#142B4A] border-t border-slate-200 pt-3">
                  <span>{isBn ? 'আনুমানিক মোট' : 'Estimated Total'}</span>
                  <span className="tabular-nums">
                    ৳{cart.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {(cart.hasManualQuoteItems || cart.hasUnavailablePricingItems) && (
                <StateNotice
                  tone="warning"
                  title={isBn ? 'কাস্টম কোটেশন প্রয়োজন' : 'Quotation Review Needed'}
                  message={
                    isBn
                      ? 'আপনার কার্টে কাস্টম কোটেশনযোগ্য আইটেম রয়েছে। অনুগ্রহ করে সরাসরি কোটেশন জমা দিন।'
                      : 'Some items require manual press quotation before direct checkout.'
                  }
                />
              )}

              <Link
                to="/checkout"
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-bold transition-colors"
              >
                <span>{isBn ? 'চেকআউটে এগিয়ে যান' : 'Proceed to Checkout'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
