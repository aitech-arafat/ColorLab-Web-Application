import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Printer,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useCart } from '../../app/CartContext';
import { useLanguage } from '../../app/LanguageContext';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { SeoHead } from '../../components/SeoHead';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { commerceApi } from '../../services/commerceApi';
import type {
  CheckoutOptionsView,
  CheckoutPreviewView,
  PlacedOrderReceipt,
} from '../../types/commerce';

export function CheckoutPage() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { user } = useAuth();
  const { cart, refreshCart } = useCart();

  const [options, setOptions] = useState<CheckoutOptionsView | null>(null);
  const [preview, setPreview] = useState<CheckoutPreviewView | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PlacedOrderReceipt | null>(null);

  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `chk-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  // Selected Checkout Controls
  const [selectedAddressId, setSelectedAddressId] = useState<number | 'new'>('new');
  const [deliveryMethodId, setDeliveryMethodId] = useState<number | null>(null);
  const [deliveryZoneId, setDeliveryZoneId] = useState<number | null>(null);
  const [paymentMethodId, setPaymentMethodId] = useState<number | null>(null);
  const [sameAsShipping, setSameAsShipping] = useState(true);
  const [saveShippingAddress, setSaveShippingAddress] = useState(true);
  const [customerNotes, setCustomerNotes] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  // New Bangladesh Address Form
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [division, setDivision] = useState('Chattogram');
  const [district, setDistrict] = useState('Cumilla');
  const [upazilaThana, setUpazilaThana] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  // Printable Order Summary Modal
  const [printOpen, setPrintOpen] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    commerceApi
      .getCheckoutOptions()
      .then((opts) => {
        if (!active) return;
        setOptions(opts);
        if (opts.deliveryMethods.length > 0) setDeliveryMethodId(opts.deliveryMethods[0].id);
        if (opts.deliveryZones.length > 0) setDeliveryZoneId(opts.deliveryZones[0].id);
        if (opts.paymentMethods.length > 0) setPaymentMethodId(opts.paymentMethods[0].id);
        if (opts.savedAddresses.length > 0) {
          const def =
            opts.savedAddresses.find((a) => a.isDefaultDelivery) ?? opts.savedAddresses[0];
          setSelectedAddressId(def.id);
        }
        if (opts.customerProfile) {
          setRecipientName(opts.customerProfile.displayName || '');
          setRecipientPhone(opts.customerProfile.phone || '');
          setCompanyName(opts.customerProfile.companyName || '');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load checkout.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!options?.checkoutReady || cart.items.length === 0) return;
    commerceApi
      .previewCheckout({ deliveryMethodId, deliveryZoneId, paymentMethodId })
      .then((res) => setPreview(res.preview))
      .catch(() => setPreview(null));
  }, [
    options?.checkoutReady,
    cart.items.length,
    cart.totalAmount,
    deliveryMethodId,
    deliveryZoneId,
    paymentMethodId,
  ]);

  const handleOpenPrintable = async () => {
    if (!receipt) return;
    setPrintOpen(true);
    setPrintLoading(true);
    try {
      const html = await commerceApi.fetchOrderDocumentHtml(
        'customer',
        receipt.orderId,
        isBn ? 'bn' : 'en',
      );
      setPrintHtml(html);
    } catch {
      setPrintHtml(null);
    } finally {
      setPrintLoading(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryMethodId || !paymentMethodId) {
      setError(
        isBn
          ? 'ডেলিভারি এবং পেমেন্ট পদ্ধতি নির্বাচন করুন।'
          : 'Please select both delivery and payment methods.',
      );
      return;
    }
    if (!termsAccepted) {
      setError(
        isBn
          ? 'অর্ডার নিশ্চিত করতে শর্তাবলী অনুমোদন করুন।'
          : 'Please accept ColorLab Printers order & printing terms.',
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await commerceApi.placeOrder({
        idempotencyKey,
        deliveryMethodId,
        deliveryZoneId,
        paymentMethodId,
        sameAsShipping,
        ...(selectedAddressId !== 'new'
          ? { shippingAddressId: selectedAddressId }
          : {
              shippingAddress: {
                label: 'Delivery Address',
                recipientName,
                recipientPhone,
                companyName: companyName || null,
                addressLine1,
                addressLine2: addressLine2 || null,
                division,
                district,
                upazilaThana: upazilaThana || null,
                postalCode: postalCode || null,
                deliveryInstructions: deliveryInstructions || null,
                saveAddress: saveShippingAddress,
              },
            }),
        customerNotes: customerNotes || null,
        termsAccepted: true,
      });

      setReceipt(result);
      await refreshCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order placement failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <SeoHead
          title={isBn ? 'অর্ডার কনফার্মেশন' : 'Order Confirmation'}
          description="ColorLab Printers order confirmation summary"
        />
        <div className="bg-white rounded-2xl border border-emerald-200 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                {isBn ? 'অর্ডার সফলভাবে গ্রহণ করা হয়েছে' : 'Order Placed Successfully'}
              </div>
              <h1 className="text-2xl font-extrabold text-[#142B4A] mt-1">
                {receipt.orderNumber}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {isBn
                  ? `ট্র্যাকিং আইডি: ${receipt.trackingId} · অবস্থা: ${receipt.statusKey}`
                  : `Tracking Code: ${receipt.trackingId} · Current Stage: ${receipt.statusKey}`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="rounded-xl bg-[#F7F8FA] border border-slate-200 p-4">
              <div className="text-xs text-slate-500">{isBn ? 'সর্বমোট বিল' : 'Order Total'}</div>
              <div className="text-lg font-extrabold text-[#142B4A] tabular-nums">
                ৳{receipt.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="rounded-xl bg-[#FFF4E8] border border-[#F28C28]/40 p-4">
              <div className="text-xs text-[#9A4A05]">
                {isBn ? 'প্রয়োজনীয় অগ্রিম' : 'Required Advance'}
              </div>
              <div className="text-lg font-extrabold text-[#9A4A05] tabular-nums">
                ৳{receipt.requiredAdvanceAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="rounded-xl bg-[#F7F8FA] border border-slate-200 p-4">
              <div className="text-xs text-slate-500">
                {isBn ? 'ডেলিভারি ও পেমেন্ট' : 'Fulfillment & Payment'}
              </div>
              <div className="text-xs font-bold text-[#142B4A] mt-1">
                {receipt.deliveryMethodNameEn} · {receipt.paymentMethodNameEn}
              </div>
            </div>
          </div>

          <StateNotice
            tone="info"
            title={
              isBn
                ? 'এটি একটি অর্ডার কনফার্মেশন সারসংক্ষেপ'
                : 'Order Confirmation Summary Notice'
            }
            message={
              isBn
                ? 'যাচাইকৃত পেমেন্ট রসিদ বা ইনভয়েস নয়। পেমেন্ট যাচাই ও প্রি-প্রেস নির্দেশনার জন্য কাস্টমার পোর্টাল থেকে অর্ডারটি অনুসরণ করুন।'
                : 'This is an Order Confirmation Summary (not a verified tax invoice or paid receipt). Track production stages, artwork submission, and updates inside your Customer Portal.'
            }
          />

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => void handleOpenPrintable()}>
              <Printer className="w-4 h-4 mr-2" />
              {isBn ? 'কনফার্মেশন প্রিন্ট করুন' : 'Print Order Confirmation'}
            </Button>
            {(preview?.requiresArtwork ||
              receipt.statusKey === 'awaiting_artwork' ||
              receipt.statusKey === 'artwork_review') && (
              <Link
                to="/customer?tab=artwork"
                className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold"
              >
                {isBn ? 'আর্টওয়ার্ক আপলোড / প্রুফ দেখুন' : 'Upload Artwork / Track Proofs'}
              </Link>
            )}
            <Link
              to="/customer"
              className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold"
            >
              {isBn ? 'কাস্টমার পোর্টালে অর্ডার দেখুন' : 'View in Customer Portal'}
            </Link>
            <Link
              to="/products"
              className="min-h-[44px] inline-flex items-center px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-[#142B4A]"
            >
              {isBn ? 'আরও পণ্য দেখুন' : 'Continue Shopping'}
            </Link>
          </div>
        </div>

        <PrintableDocumentModal
          open={printOpen}
          title={`${receipt.orderNumber} — Order Confirmation`}
          htmlContent={printHtml}
          loading={printLoading}
          onClose={() => setPrintOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <SeoHead
        title={isBn ? 'চেকআউট — কালারল্যাব প্রিন্টার্স' : 'Checkout — ColorLab Printers'}
        description={
          isBn
            ? 'ডেলিভারি ঠিকানা, কুরিয়ার বা পিকআপ পদ্ধতি এবং পেমেন্ট নিশ্চিত করে অর্ডার সম্পন্ন করুন।'
            : 'Complete your printing order with verified Bangladesh delivery details, BDT pricing, and advance terms.'
        }
      />

      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A]">
          {isBn ? 'নিরাপদ চেকআউট' : 'Checkout & Order Confirmation'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {isBn
            ? 'লাকসাম বাইপাস, কুমিল্লা এবং সমগ্র বাংলাদেশে প্রিন্টিং অর্ডার ডেলিভারি।'
            : 'Verified commercial print checkout across Cumilla and all 64 districts of Bangladesh.'}
        </p>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-600">
          {isBn ? 'চেকআউট তথ্য লোড হচ্ছে...' : 'Loading checkout configuration...'}
        </div>
      ) : !options?.checkoutReady ? (
        <StateNotice
          tone="database"
          title={isBn ? 'ডাটাবেজ সংযোগ অপেক্ষমান' : 'Database Connection Pending'}
          message={
            isBn
              ? 'চেকআউট কার্যক্রম চালুর জন্য MySQL ডাটাবেজ সক্রিয় থাকা প্রয়োজন।'
              : 'Live checkout requires an active MySQL database connection.'
          }
        />
      ) : !user && !options.guestCheckoutEnabled ? (
        <div className="max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3 text-[#142B4A]">
            <Lock className="w-6 h-6 text-[#F28C28]" />
            <h2 className="text-xl font-bold">
              {isBn ? 'অর্ডার করতে সাইন ইন করুন' : 'Sign In to Complete Your Order'}
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isBn
              ? 'আপনার কার্টের সকল প্রিন্টিং স্পেসিফিকেশন ও পরিমাণ নিরাপদ রয়েছে। সাইন ইন বা অ্যাকাউন্ট তৈরি করলেই আপনার কার্ট স্বয়ংক্রিয়ভাবে যুক্ত হয়ে যাবে।'
              : 'Guest checkout is disabled by store policy. Sign in or create a customer account to complete your order — all items in your shopping cart will remain preserved and merge automatically.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/login?redirect=/checkout"
              className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold"
            >
              {isBn ? 'সাইন ইন করুন' : 'Sign In to Checkout'}
            </Link>
            <Link
              to="/register?redirect=/checkout"
              className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold"
            >
              {isBn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Customer Account'}
            </Link>
            <Link
              to="/cart"
              className="min-h-[44px] inline-flex items-center px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-[#142B4A]"
            >
              {isBn ? 'কার্টে ফিরুন' : 'Back to Cart'}
            </Link>
          </div>
        </div>
      ) : cart.items.length === 0 ? (
        <StateNotice
          tone="empty"
          title={isBn ? 'আপনার কার্ট খালি' : 'Your Shopping Cart is Empty'}
          message={
            isBn
              ? 'চেকআউট করার আগে অনুগ্রহ করে প্রিন্টিং পণ্য কার্টে যোগ করুন।'
              : 'Add configured printing products to your cart before proceeding to checkout.'
          }
          action={
            <Link
              to="/products"
              className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold"
            >
              {isBn ? 'পণ্য দেখুন' : 'Browse Products'}
            </Link>
          }
        />
      ) : (
        <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form Sections */}
          <div className="lg:col-span-8 space-y-6">
            {error && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {/* Step 1: Delivery Address */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#142B4A] font-bold text-base">
                <MapPin className="w-5 h-5 text-[#F28C28]" />
                <h2>{isBn ? '১. ডেলিভারি ও যোগাযোগের ঠিকানা (বাংলাদেশ)' : '1. Delivery Address (Bangladesh)'}</h2>
              </div>

              {options.savedAddresses.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {options.savedAddresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`rounded-xl border p-3.5 text-xs cursor-pointer transition-colors ${
                        selectedAddressId === addr.id
                          ? 'border-[#142B4A] bg-[#F7F8FA]'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-[#142B4A]">
                        <input
                          type="radio"
                          name="savedAddress"
                          checked={selectedAddressId === addr.id}
                          onChange={() => setSelectedAddressId(addr.id)}
                        />
                        <span>{addr.label}</span>
                      </div>
                      <div className="mt-1 text-slate-700 font-medium">
                        {addr.recipientName} · {addr.recipientPhone}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {addr.addressLine1}, {addr.upazilaThana ? `${addr.upazilaThana}, ` : ''}
                        {addr.district}
                      </div>
                    </label>
                  ))}
                  <label
                    className={`rounded-xl border border-dashed p-3.5 text-xs flex items-center gap-2 font-bold text-[#142B4A] cursor-pointer ${
                      selectedAddressId === 'new'
                        ? 'border-[#F28C28] bg-[#FFF4E8]'
                        : 'border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="savedAddress"
                      checked={selectedAddressId === 'new'}
                      onChange={() => setSelectedAddressId('new')}
                    />
                    <span>{isBn ? '+ নতুন ঠিকানা ব্যবহার করুন' : '+ Use a New Bangladesh Address'}</span>
                  </label>
                </div>
              )}

              {selectedAddressId === 'new' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'প্রাপকের নাম *' : 'Recipient Full Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'বাংলাদেশ মোবাইল নম্বর *' : 'Bangladesh Mobile Phone *'}
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="01XXXXXXXXX"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'প্রতিষ্ঠানের নাম (ঐচ্ছিক)' : 'Company / Organization (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'বিভাগ *' : 'Division *'}
                    </label>
                    <select
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {options.divisions.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'জেলা *' : 'District *'}
                    </label>
                    <select
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {options.districts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'উপজেলা / থানা *' : 'Upazila / Thana *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Cumilla Sadar / Dhanmondi"
                      value={upazilaThana}
                      onChange={(e) => setUpazilaThana(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'বাড়ি, রোড ও এলাকার ঠিকানা *' : 'House, Road & Street Address *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={addressLine1}
                      onChange={(e) => setAddressLine1(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'অতিরিক্ত ঠিকানা (ঐচ্ছিক)' : 'Floor / Landmark (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={addressLine2}
                      onChange={(e) => setAddressLine2(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'পোস্টাল কোড' : 'Postal Code'}
                    </label>
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                      {isBn ? 'ডেলিভারি নির্দেশনা' : 'Delivery Instructions'}
                    </label>
                    <input
                      type="text"
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs font-medium text-[#142B4A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveShippingAddress}
                      onChange={(e) => setSaveShippingAddress(e.target.checked)}
                    />
                    <span>
                      {isBn
                        ? 'ভবিষ্যতের অর্ডারের জন্য এই ঠিকানা সংরক্ষণ করুন'
                        : 'Save this delivery address to my address book'}
                    </span>
                  </label>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={sameAsShipping}
                  onChange={(e) => setSameAsShipping(e.target.checked)}
                />
                <span>
                  {isBn
                    ? 'বিলিং ও ডেলিভারি ঠিকানা একই'
                    : 'Billing snapshot matches delivery address'}
                </span>
              </label>
            </section>

            {/* Step 2: Delivery Method & Zone */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#142B4A] font-bold text-base">
                <Truck className="w-5 h-5 text-[#F28C28]" />
                <h2>{isBn ? '২. ডেলিভারি পদ্ধতি ও এলাকা' : '2. Delivery Method & Coverage'}</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {options.deliveryMethods.map((m) => (
                  <label
                    key={m.id}
                    className={`rounded-xl border p-3.5 text-xs cursor-pointer ${
                      deliveryMethodId === m.id
                        ? 'border-[#142B4A] bg-[#F7F8FA]'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-[#142B4A]">
                      <input
                        type="radio"
                        name="deliveryMethod"
                        checked={deliveryMethodId === m.id}
                        onChange={() => setDeliveryMethodId(m.id)}
                      />
                      <span>{isBn ? m.nameBn : m.nameEn}</span>
                    </div>
                  </label>
                ))}
              </div>

              {options.deliveryZones.length > 0 &&
                options.deliveryMethods.find((m) => m.id === deliveryMethodId)?.methodType !==
                  'store_pickup' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#142B4A] mb-1.5">
                      {isBn ? 'ডেলিভারি জোন নির্বাচন করুন' : 'Select Delivery Zone'}
                    </label>
                    <select
                      value={deliveryZoneId ?? ''}
                      onChange={(e) =>
                        setDeliveryZoneId(e.target.value ? Number(e.target.value) : null)
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {options.deliveryZones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {isBn ? z.nameBn : z.nameEn} — ৳{z.baseCharge.toFixed(2)}
                          {z.estimatedDays ? ` (${z.estimatedDays})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              {preview?.deliveryFeeStatus === 'to_be_confirmed' && (
                <p className="text-xs text-slate-600 bg-[#F7F8FA] rounded-lg px-3 py-2 border border-slate-200">
                  {isBn
                    ? 'কুরিয়ার ডেলিভারি চার্জ ওজন ও গন্তব্য অনুযায়ী কনফার্মেশনের পর জানানো হবে।'
                    : 'Delivery zone charges are not pre-configured yet; courier fees will be confirmed after weight inspection.'}
                </p>
              )}
            </section>

            {/* Step 3: Payment Method */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#142B4A] font-bold text-base">
                <CreditCard className="w-5 h-5 text-[#F28C28]" />
                <h2>{isBn ? '৩. পেমেন্ট পদ্ধতি নির্বাচন' : '3. Payment Method'}</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {options.paymentMethods.map((pm) => (
                  <label
                    key={pm.id}
                    className={`rounded-xl border p-3.5 text-xs cursor-pointer ${
                      paymentMethodId === pm.id
                        ? 'border-[#142B4A] bg-[#F7F8FA]'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-[#142B4A]">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethodId === pm.id}
                        onChange={() => setPaymentMethodId(pm.id)}
                      />
                      <span>{isBn ? pm.nameBn : pm.nameEn}</span>
                    </div>
                    {(pm.instructionsEn || pm.instructionsBn) && (
                      <p className="text-slate-500 mt-1">
                        {isBn ? pm.instructionsBn || pm.instructionsEn : pm.instructionsEn}
                      </p>
                    )}
                  </label>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#142B4A] mb-1">
                  {isBn ? 'অর্ডার ও প্রিন্টিং নোট (ঐচ্ছিক)' : 'Order & Print Notes (Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder={
                    isBn
                      ? 'প্রুফিং, ডেলিভারি সময় বা প্যাকিং সংক্রান্ত বিশেষ নির্দেশনা...'
                      : 'Any special instructions regarding press proof, packing, or delivery timing...'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#142B4A] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  {isBn ? (
                    <>
                      আমি কালারল্যাব প্রিন্টার্সের{' '}
                      <Link to="/terms" className="text-[#D97714] underline font-semibold">
                        শর্তাবলী ও প্রুফিং নীতি
                      </Link>{' '}
                      মেনে অর্ডার নিশ্চিত করছি।
                    </>
                  ) : (
                    <>
                      I accept ColorLab Printers{' '}
                      <Link to="/terms" className="text-[#D97714] underline font-semibold">
                        Order Terms & Pre-Press Proof Policy
                      </Link>{' '}
                      and authorize order creation.
                    </>
                  )}
                </span>
              </label>
            </section>
          </div>

          {/* Right Summary Column */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#142B4A] font-bold">
                <ShieldCheck className="w-5 h-5 text-[#F28C28]" />
                <h2>{isBn ? 'অর্ডার ও অগ্রিম সারসংক্ষেপ' : 'Order & Advance Summary'}</h2>
              </div>

              <div className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
                {cart.items.map((item) => (
                  <div key={item.id} className="py-2 flex justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#142B4A]">
                        {isBn ? item.productNameBn : item.productNameEn}
                      </div>
                      <div className="text-slate-500">
                        {isBn ? 'পরিমাণ:' : 'Qty:'} {item.quantity}
                        {item.requiresArtwork
                          ? item.specSnapshot?.tempUploadUuids?.length
                            ? ` · ${item.specSnapshot.tempUploadUuids.length} artwork file(s)`
                            : item.specSnapshot?.artworkChoice === 'design_service'
                              ? ' · Design service'
                              : ' · Artwork portal'
                          : ''}
                      </div>
                    </div>
                    <div className="font-bold text-[#142B4A] tabular-nums">
                      ৳{item.lineTotal.toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 text-sm border-t border-slate-200 pt-3">
                <div className="flex justify-between text-slate-600">
                  <span>{isBn ? 'সাবটোটাল' : 'Subtotal'}</span>
                  <span className="tabular-nums">
                    ৳{(preview?.subtotalAmount ?? cart.subtotalAmount).toFixed(2)}
                  </span>
                </div>
                {(preview?.totalDiscountAmount ?? cart.discountAmount) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>{isBn ? 'মোট ছাড়' : 'Discount'}</span>
                    <span className="tabular-nums">
                      -৳{(preview?.totalDiscountAmount ?? cart.discountAmount).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{isBn ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                  <span className="tabular-nums">
                    ৳{(preview?.deliveryCharge ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{isBn ? 'ভ্যাট/কর' : 'Tax / VAT'}</span>
                  <span className="tabular-nums">
                    ৳{(preview?.taxAmount ?? cart.taxAmount).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-[#142B4A] border-t border-slate-200 pt-3">
                  <span>{isBn ? 'সর্বমোট' : 'Total Payable (BDT)'}</span>
                  <span className="tabular-nums">
                    ৳{(preview?.grandTotal ?? cart.totalAmount).toFixed(2)}
                  </span>
                </div>
                {preview && preview.requiredAdvanceAmount > 0 && (
                  <div className="flex justify-between text-xs font-bold text-[#9A4A05] bg-[#FFF4E8] rounded-lg px-3 py-2">
                    <span>{isBn ? 'প্রয়োজনীয় অগ্রিম' : 'Required Advance'}</span>
                    <span className="tabular-nums">
                      ৳{preview.requiredAdvanceAmount.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              {preview && preview.blockers.length > 0 && (
                <div className="space-y-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {preview.blockers.map((b) => (
                    <div key={b.code}>• {isBn ? b.messageBn : b.messageEn}</div>
                  ))}
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                disabled={submitting || (preview ? !preview.canPlaceOrder : false)}
                className="w-full min-h-[48px]"
              >
                {submitting
                  ? isBn
                    ? 'অর্ডার জমা হচ্ছে...'
                    : 'Placing Order...'
                  : isBn
                    ? 'অর্ডার নিশ্চিত করুন'
                    : 'Place Printing Order'}
              </Button>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
