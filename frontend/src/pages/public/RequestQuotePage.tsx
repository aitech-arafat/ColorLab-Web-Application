import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, FileUp, MessageCircle, Phone } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { SeoHead } from '../../components/SeoHead';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { VERIFIED_BUSINESS_PROFILE } from '../../config/business';
import { CATEGORY_DIVISIONS } from '../../config/categories';
import { commerceApi } from '../../services/commerceApi';

export function RequestQuotePage() {
  const { language, t } = useLanguage();
  const isBn = language === 'bn';
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') ?? CATEGORY_DIVISIONS[0].slug;
  const initialQty = searchParams.get('qty') ?? '1000';
  const initialProductSlug = searchParams.get('product') ?? '';

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [company, setCompany] = useState('');
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [itemTitle, setItemTitle] = useState(
    initialProductSlug ? initialProductSlug.replace(/-/g, ' ') : '',
  );
  const [quantity, setQuantity] = useState(initialQty);
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [dimensionUnit, setDimensionUnit] = useState<'in' | 'cm' | 'mm' | 'ft' | 'm'>('in');
  const [paperFinish, setPaperFinish] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [expectedTimeline, setExpectedTimeline] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{
    quoteId: number;
    quoteNumber: string;
    attachmentUploaded: boolean;
    summaryText: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.fullName);
      setPhone((prev) => prev || user.phone || '');
      setEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  const selectedCategory =
    CATEGORY_DIVISIONS.find((c) => c.slug === categorySlug) ?? CATEGORY_DIVISIONS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedQty = Number(quantity);
    if (!fullName.trim() || !phone.trim() || !Number.isFinite(parsedQty) || parsedQty < 1) {
      setValidationError(t.quotePage.validationRequired);
      setSubmittedResult(null);
      return;
    }

    setValidationError('');
    setSubmitting(true);
    try {
      const categoryLabel = isBn ? selectedCategory.titleBn : selectedCategory.titleEn;
      const computedTitle = itemTitle.trim() || `${categoryLabel} Custom Print Job`;
      const created = await commerceApi.submitQuotation({
        contactName: fullName.trim(),
        contactPhone: phone.trim(),
        contactEmail: email.trim() || null,
        companyName: company.trim() || null,
        itemTitle: computedTitle,
        quantity: Math.round(parsedQty),
        width: width ? Number(width) : null,
        height: height ? Number(height) : null,
        dimensionUnit,
        paperStock: paperFinish.trim() || null,
        finishingSummary: paperFinish.trim() || null,
        deliveryLocation: deliveryLocation.trim() || null,
        expectedTimeline: expectedTimeline.trim() || null,
        notes: [
          `Division: ${categoryLabel}`,
          initialProductSlug ? `Reference Slug: ${initialProductSlug}` : null,
          notes.trim() || null,
        ]
          .filter(Boolean)
          .join('\n'),
      });

      let attachmentUploaded = false;
      if (attachmentFile) {
        await commerceApi.uploadQuoteAttachment(
          created.quoteId,
          attachmentFile,
          created.uploadToken,
        );
        attachmentUploaded = true;
      }

      const lines = [
        `ColorLab Printers — Quote Request ${created.quoteNumber}`,
        `Name: ${fullName.trim()}`,
        `Phone: ${phone.trim()}`,
        company.trim() ? `Organization: ${company.trim()}` : null,
        `Item: ${computedTitle} (${categoryLabel})`,
        `Quantity: ${Math.round(parsedQty)}`,
        width || height ? `Dimensions: ${width || '?'} x ${height || '?'} ${dimensionUnit}` : null,
        paperFinish.trim() ? `Paper & Finishing: ${paperFinish.trim()}` : null,
        deliveryLocation.trim() ? `Delivery: ${deliveryLocation.trim()}` : null,
        notes.trim() ? `Notes: ${notes.trim()}` : null,
      ].filter(Boolean);

      setSubmittedResult({
        quoteId: created.quoteId,
        quoteNumber: created.quoteNumber,
        attachmentUploaded,
        summaryText: lines.join('\n'),
      });
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'কোটেশন জমা দেওয়া সম্ভব হয়নি।'
            : 'Failed to submit quotation request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setCompany('');
    setItemTitle('');
    setQuantity('1000');
    setWidth('');
    setHeight('');
    setPaperFinish('');
    setDeliveryLocation('');
    setExpectedTimeline('');
    setNotes('');
    setAttachmentFile(null);
    setValidationError('');
    setSubmittedResult(null);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <SeoHead title={t.quotePage.title} description={t.quotePage.subtitle} />

      <div className="space-y-2 max-w-3xl">
        <h1 className="text-3xl font-extrabold text-[#142B4A] tracking-tight">
          {t.quotePage.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          {t.quotePage.subtitle}
        </p>
      </div>

      <StateNotice
        tone="info"
        title={isBn ? 'সরাসরি ডাটাবেজ কোটেশন অনুরোধ সচল' : 'Live Custom Quotation Portal Active'}
        message={
          isBn
            ? 'আপনার কোটেশন অনুরোধ ও সংযুক্ত ডিজাইন ফাইল সরাসরি কালারল্যাব প্রিন্টার্সের এস্টিমেশন ডেস্কে জমা হয় এবং অফিসিয়াল রেফারেন্স নম্বর তৈরি করে।'
            : 'Submissions are saved directly to our Cumilla estimation queue with a tracked quote reference number (CLP-QTN) and secure attachment storage.'
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-4"
        >
          {validationError && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
            >
              {validationError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="quote-full-name"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {t.quotePage.fullNameLabel} *
              </label>
              <input
                id="quote-full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>

            <div>
              <label
                htmlFor="quote-phone"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {t.quotePage.phoneLabel} *
              </label>
              <input
                id="quote-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="quote-email"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {isBn ? 'ইমেইল (ঐচ্ছিক)' : 'Email Address (Optional)'}
              </label>
              <input
                id="quote-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>

            <div>
              <label
                htmlFor="quote-company"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {t.quotePage.companyLabel}
              </label>
              <input
                id="quote-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="quote-category"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {t.quotePage.categoryLabel}
              </label>
              <select
                id="quote-category"
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#142B4A]"
              >
                {CATEGORY_DIVISIONS.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {isBn ? cat.titleBn : cat.titleEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="quote-item-title"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {isBn ? 'পণ্যের নাম / কাজের বিবরণ *' : 'Print Item Title *'}
              </label>
              <input
                id="quote-item-title"
                type="text"
                required
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder={isBn ? 'যেমন: ডাই-কাট প্যাকেজিং বক্স' : 'e.g. Custom Die-Cut Packaging Box'}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label
                htmlFor="quote-quantity"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {t.quotePage.quantityLabel} *
              </label>
              <input
                id="quote-quantity"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#142B4A] mb-1.5">
                {isBn ? 'প্রস্থ' : 'Width'}
              </label>
              <input
                type="number"
                step="0.1"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                placeholder="8.5"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#142B4A] mb-1.5">
                {isBn ? 'উচ্চতা' : 'Height'}
              </label>
              <input
                type="number"
                step="0.1"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                placeholder="11"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#142B4A] mb-1.5">
                {isBn ? 'একক' : 'Unit'}
              </label>
              <select
                value={dimensionUnit}
                onChange={(e) =>
                  setDimensionUnit(e.target.value as 'in' | 'cm' | 'mm' | 'ft' | 'm')
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-sm text-[#142B4A]"
              >
                <option value="in">Inch</option>
                <option value="cm">CM</option>
                <option value="mm">MM</option>
                <option value="ft">Feet</option>
                <option value="m">Meter</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="quote-paper"
              className="block text-xs font-semibold text-[#142B4A] mb-1.5"
            >
              {t.quotePage.paperFinishLabel}
            </label>
            <input
              id="quote-paper"
              type="text"
              value={paperFinish}
              onChange={(e) => setPaperFinish(e.target.value)}
              placeholder="e.g. 300 GSM Art Card, Matte Lamination, Spot UV"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#142B4A] mb-1.5">
                {isBn ? 'ডেলিভারি এলাকা' : 'Delivery Location (District / Area)'}
              </label>
              <input
                type="text"
                value={deliveryLocation}
                onChange={(e) => setDeliveryLocation(e.target.value)}
                placeholder="e.g. Cumilla Sadar / Dhaka Courier"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#142B4A] mb-1.5">
                {isBn ? 'প্রত্যাশিত সময়সীমা' : 'Expected Timeline'}
              </label>
              <input
                type="text"
                value={expectedTimeline}
                onChange={(e) => setExpectedTimeline(e.target.value)}
                placeholder="e.g. Within 5 business days"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#142B4A] mb-1.5">
              {isBn
                ? 'রেফারেন্স ফাইল / আর্টওয়ার্ক সংযুক্তি (PDF, PNG, JPG, ZIP, AI, EPS — সর্বোচ্চ ১০ MB)'
                : 'Sample / Reference File Attachment (PDF, PNG, JPG, WebP, ZIP, AI, EPS — max 10 MB)'}
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-[#F7F8FA] px-4 py-3 text-xs text-slate-700 cursor-pointer hover:border-[#F28C28]">
              <FileUp className="w-4 h-4 text-[#F28C28] shrink-0" />
              <span className="truncate">
                {attachmentFile
                  ? `${attachmentFile.name} (${(attachmentFile.size / 1024).toFixed(0)} KB)`
                  : isBn
                    ? 'ডিজাইন বা স্পেক ফাইল নির্বাচন করুন...'
                    : 'Choose reference file to attach securely...'}
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,.ai,.eps"
                className="sr-only"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div>
            <label
              htmlFor="quote-notes"
              className="block text-xs font-semibold text-[#142B4A] mb-1.5"
            >
              {t.quotePage.notesLabel}
            </label>
            <textarea
              id="quote-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting
                ? isBn
                  ? 'কোটেশন জমা হচ্ছে...'
                  : 'Submitting Quote Request...'
                : isBn
                  ? 'কোটেশন অনুরোধ জমা দিন'
                  : 'Submit Quotation Request'}
            </Button>
            <Button type="button" variant="outline" onClick={handleReset} disabled={submitting}>
              {t.quotePage.resetButton}
            </Button>
          </div>
        </form>

        <aside className="lg:col-span-5 space-y-5">
          {submittedResult ? (
            <div className="bg-white rounded-2xl border border-[#F28C28] p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#142B4A] font-bold">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <h2>
                  {isBn
                    ? `কোটেশন অনুরোধ ${submittedResult.quoteNumber} জমা হয়েছে`
                    : `Quote Request ${submittedResult.quoteNumber} Saved`}
                </h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {submittedResult.attachmentUploaded
                  ? isBn
                    ? 'আপনার স্পেসিফিকেশন ও সংযুক্ত ফাইল নিরাপদে সংরক্ষিত হয়েছে।'
                    : 'Your specifications and uploaded reference file are safely stored in our quotation queue.'
                  : isBn
                    ? 'আপনার স্পেসিফিকেশন আমাদের এস্টিমেশন টিমের কাছে পৌঁছেছে।'
                    : 'Your quotation specifications have been saved for our Cumilla estimation desk.'}
              </p>
              <pre className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-4 text-xs text-[#142B4A] whitespace-pre-wrap font-sans leading-relaxed">
                {submittedResult.summaryText}
              </pre>
              {user && (
                <Link
                  to="/customer"
                  className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-xs font-semibold"
                >
                  {isBn ? 'কাস্টমার পোর্টালে কোটেশন দেখুন' : 'Track Quote in Customer Portal'}
                </Link>
              )}
              <a
                href={`${VERIFIED_BUSINESS_PROFILE.whatsappHref}?text=${encodeURIComponent(submittedResult.summaryText)}`}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.quotePage.sendViaWhatsapp}</span>
              </a>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="font-bold text-lg text-[#142B4A]">{t.contactSection.heading}</h2>
              <p className="text-sm text-slate-600">{t.contactSection.verifiedDeskNote}</p>
              <div className="space-y-2 text-sm">
                <div className="font-semibold text-[#142B4A]">{t.location}</div>
                <a
                  href={VERIFIED_BUSINESS_PROFILE.phoneHref}
                  className="inline-flex items-center gap-2 font-bold text-[#D97714] tabular-nums"
                >
                  <Phone className="w-4 h-4" />
                  <span>{t.phone}</span>
                </a>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
