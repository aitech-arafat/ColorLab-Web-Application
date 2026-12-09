import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, MessageCircle, Phone } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { SeoHead } from '../../components/SeoHead';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { VERIFIED_BUSINESS_PROFILE } from '../../config/business';
import { CATEGORY_DIVISIONS } from '../../config/categories';

export function RequestQuotePage() {
  const { language, t } = useLanguage();
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') ?? CATEGORY_DIVISIONS[0].slug;

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [quantity, setQuantity] = useState('');
  const [sizeSpec, setSizeSpec] = useState('');
  const [paperFinish, setPaperFinish] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState('');
  const [preparedSummary, setPreparedSummary] = useState<string | null>(null);

  const selectedCategory =
    CATEGORY_DIVISIONS.find((c) => c.slug === categorySlug) ?? CATEGORY_DIVISIONS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || !quantity.trim()) {
      setValidationError(t.quotePage.validationRequired);
      setPreparedSummary(null);
      return;
    }

    setValidationError('');
    const categoryLabel =
      language === 'bn' ? selectedCategory.titleBn : selectedCategory.titleEn;

    const lines = [
      `ColorLab Printers — Quote Specification`,
      `Name: ${fullName.trim()}`,
      `Phone: ${phone.trim()}`,
      company.trim() ? `Organization: ${company.trim()}` : null,
      `Category: ${categoryLabel}`,
      `Quantity: ${quantity.trim()}`,
      sizeSpec.trim() ? `Dimensions: ${sizeSpec.trim()}` : null,
      paperFinish.trim() ? `Paper & Finishing: ${paperFinish.trim()}` : null,
      notes.trim() ? `Notes: ${notes.trim()}` : null,
    ].filter(Boolean);

    setPreparedSummary(lines.join('\n'));
  };

  const handleReset = () => {
    setFullName('');
    setPhone('');
    setCompany('');
    setQuantity('');
    setSizeSpec('');
    setPaperFinish('');
    setNotes('');
    setValidationError('');
    setPreparedSummary(null);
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
        title={t.quotePage.backendNoticeTitle}
        message={t.quotePage.backendNoticeBody}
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
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    {language === 'bn' ? cat.titleBn : cat.titleEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="quote-quantity"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {t.quotePage.quantityLabel} *
              </label>
              <input
                id="quote-quantity"
                type="text"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                placeholder="e.g. 1000"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
            </div>

            <div>
              <label
                htmlFor="quote-size"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {t.quotePage.sizeSpecLabel}
              </label>
              <input
                id="quote-size"
                type="text"
                value={sizeSpec}
                onChange={(e) => setSizeSpec(e.target.value)}
                placeholder="e.g. A4 / 3.5 x 2 inch"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
              />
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
              placeholder="e.g. 300 GSM Art Card, Matte Lamination"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
            />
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
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A]"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button type="submit" variant="primary">
              {t.quotePage.submitButton}
            </Button>
            <Button type="button" variant="outline" onClick={handleReset}>
              {t.quotePage.resetButton}
            </Button>
          </div>
        </form>

        <aside className="lg:col-span-5 space-y-5">
          {preparedSummary ? (
            <div className="bg-white rounded-2xl border border-[#F28C28] p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#142B4A] font-bold">
                <CheckCircle2 className="w-5 h-5 text-[#F28C28]" />
                <h2>{t.quotePage.preparedSummaryTitle}</h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.quotePage.preparedSummaryNote}
              </p>
              <pre className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-4 text-xs text-[#142B4A] whitespace-pre-wrap font-sans leading-relaxed">
                {preparedSummary}
              </pre>
              <a
                href={`${VERIFIED_BUSINESS_PROFILE.whatsappHref}?text=${encodeURIComponent(preparedSummary)}`}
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
