import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Layers, Printer, Sparkles } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { SeoHead } from '../../components/SeoHead';
import { CATEGORY_DIVISIONS, STUDIO_MEDIA } from '../../config/categories';

export function ServicesPage({
  mode = 'services',
}: {
  mode?: 'services' | 'custom-printing' | 'how-it-works';
}) {
  const { language, t } = useLanguage();

  const heading =
    mode === 'custom-printing'
      ? t.nav.customPrinting
      : mode === 'how-it-works'
        ? t.processSection.heading
        : t.servicesSection.heading;

  const subheading =
    mode === 'custom-printing'
      ? t.customCtaSection.subheading
      : mode === 'how-it-works'
        ? t.processSection.subheading
        : t.servicesSection.subheading;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
      <SeoHead title={heading} description={subheading} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="lg:col-span-6 p-6 sm:p-10 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#D97714]">
            <Printer className="w-4 h-4" />
            <span>{t.brandName}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#142B4A] tracking-tight">
            {heading}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{subheading}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/request-quote"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors"
            >
              <span>{t.nav.requestQuote}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/products"
              className="inline-flex items-center px-5 py-3 rounded-lg border border-slate-300 hover:border-[#142B4A] text-[#142B4A] text-sm font-semibold transition-colors"
            >
              {t.nav.allProducts}
            </Link>
          </div>
        </div>
        <div className="lg:col-span-6 h-64 lg:h-full">
          <img
            src={STUDIO_MEDIA.serviceOffsetPress}
            alt={t.servicesSection.pressImageAlt}
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Printing Services Matrix */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {t.servicesSection.items.map((service) => (
          <div
            key={service.id}
            className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#FFF4E8] text-[#D97714] flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#142B4A]">{service.title}</h2>
                <p className="text-sm text-slate-600 mt-1">{service.summary}</p>
              </div>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-sm text-slate-700">
              {service.capabilities.map((cap) => (
                <li key={cap} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#F28C28] shrink-0" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* 5-Step Production Process */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-extrabold text-[#142B4A]">{t.processSection.heading}</h2>
          <p className="text-sm text-slate-600 mt-1">{t.processSection.subheading}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {t.processSection.steps.map((step) => (
            <div
              key={step.number}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-2"
            >
              <div className="text-xs font-extrabold text-[#D97714] tabular-nums">
                {step.number}
              </div>
              <h3 className="font-bold text-sm text-[#142B4A]">{step.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{step.description}</p>
            </div>
          ))}
        </div>
      </section>

      {mode === 'custom-printing' && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#F28C28]" />
            <h2 className="text-xl font-bold text-[#142B4A]">{t.categoriesSection.heading}</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CATEGORY_DIVISIONS.map((cat) => (
              <Link
                key={cat.slug}
                to={`/request-quote?category=${encodeURIComponent(cat.slug)}`}
                className="p-4 rounded-xl bg-[#F7F8FA] border border-slate-200 hover:border-[#F28C28] transition-colors"
              >
                <div className="font-bold text-sm text-[#142B4A]">
                  {language === 'bn' ? cat.titleBn : cat.titleEn}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {language === 'bn' ? cat.subtitleBn : cat.subtitleEn}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
