import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Layers,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Printer,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useLanguage } from '../app/LanguageContext';
import { CategoryVisual } from '../components/CategoryVisual';
import { SeoHead } from '../components/SeoHead';
import { ProductCard } from '../components/catalog/ProductCard';
import { ProductCardSkeleton, StateNotice } from '../components/ui/Primitives';
import { VERIFIED_BUSINESS_PROFILE } from '../config/business';
import { CATEGORY_DIVISIONS, STUDIO_MEDIA } from '../config/categories';
import { fetchPublicProducts } from '../services/publicApi';
import type { PublicProductSummary } from '../types/catalog';

const HIGHLIGHT_ICONS = [Printer, Layers, ShieldCheck, Package, Truck];

export function HomePage() {
  const { language, t } = useLanguage();
  const [featuredProducts, setFeaturedProducts] = useState<PublicProductSummary[]>([]);
  const [catalogReady, setCatalogReady] = useState<boolean>(false);
  const [loadingFeatured, setLoadingFeatured] = useState<boolean>(true);
  const [featuredError, setFeaturedError] = useState<boolean>(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const loadFeatured = useCallback(
    (signal?: AbortSignal) => {
      setLoadingFeatured(true);
      setFeaturedError(false);

      fetchPublicProducts({ featured: true, limit: 8, lang: language, signal })
        .then(async (res) => {
          setCatalogReady(res.data.catalogReady);
          if (res.data.catalogReady && res.data.items.length === 0) {
            const fallbackRes = await fetchPublicProducts({
              featured: false,
              limit: 8,
              lang: language,
              signal,
            });
            setCatalogReady(fallbackRes.data.catalogReady);
            setFeaturedProducts(fallbackRes.data.items);
            return;
          }
          setFeaturedProducts(res.data.items);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setFeaturedError(true);
        })
        .finally(() => {
          setLoadingFeatured(false);
        });
    },
    [language],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadFeatured(controller.signal);
    return () => controller.abort();
  }, [loadFeatured]);

  const homeJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: VERIFIED_BUSINESS_PROFILE.nameEn,
      url: VERIFIED_BUSINESS_PROFILE.website,
      telephone: VERIFIED_BUSINESS_PROFILE.phone,
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Laksam Bypass',
        addressLocality: 'Cumilla',
        addressCountry: 'BD',
      },
      priceRange: 'BDT (৳)',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: t.faqSection.items.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    },
  ];

  return (
    <div>
      <SeoHead
        title="ColorLab Printers — Commercial Printing, Packaging & Publications"
        description={t.hero.description}
        jsonLd={homeJsonLd}
      />

      {/* A. Commercial Printing Hero */}
      <section className="bg-[#142B4A] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-4 sm:space-y-5">
            <p className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-[#F28C28]">
              {t.hero.eyebrow}
            </p>
            <h1 className="text-[28px] sm:text-4xl lg:text-[44px] font-extrabold leading-[1.12] tracking-tight">
              {t.hero.title}
            </h1>
            <p className="text-sm sm:text-base lg:text-[17px] text-slate-200 leading-relaxed max-w-xl">
              {t.hero.description}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/products"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white font-semibold text-sm transition-colors shadow-xs"
              >
                <span>{t.hero.primaryCta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/request-quote"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-lg bg-white text-[#142B4A] hover:bg-slate-100 font-semibold text-sm transition-colors"
              >
                <span>{t.hero.secondaryCta}</span>
              </Link>
              <a
                href={VERIFIED_BUSINESS_PROFILE.whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/25 text-white hover:border-[#F28C28] hover:text-[#F28C28] font-medium text-sm transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#F28C28]" />
                <span>{t.hero.whatsappCta}</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#0F213A] shadow-2xl">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src={STUDIO_MEDIA.heroCommercialPrinting}
                  alt={t.hero.imageAlt}
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="px-4 sm:px-5 py-3 bg-[#0F213A] border-t border-white/10 flex flex-wrap items-center justify-center sm:grid sm:grid-cols-3 gap-x-4 gap-y-1.5 text-center text-[11px] sm:text-xs font-medium text-slate-200">
                {t.hero.highlightsBar.map((item) => (
                  <div key={item} className="leading-snug">
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B. Verified Printing Service Highlights (Hairline Strip) */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 lg:divide-x divide-slate-200">
          {t.highlightsSection.items.map((item, idx) => {
            const Icon = HIGHLIGHT_ICONS[idx % HIGHLIGHT_ICONS.length];
            return (
              <div
                key={item.title}
                className="flex items-start gap-3 py-3 sm:py-2 lg:py-0 lg:px-5 first:lg:pl-0 last:lg:pr-0"
              >
                <div className="w-9 h-9 rounded-lg bg-[#FFF4E8] text-[#D97714] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#142B4A]">{item.title}</h2>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* C. Shop by Printing Category (All 8 Divisions) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
              {t.categoriesSection.heading}
            </h2>
            <p className="mt-2 text-slate-600 text-sm sm:text-base">
              {t.categoriesSection.subheading}
            </p>
          </div>
          <Link
            to="/categories"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#D97714] hover:text-[#142B4A] transition-colors shrink-0"
          >
            <span>{t.categoriesSection.viewAllCta}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {CATEGORY_DIVISIONS.map((category) => {
            const title = language === 'bn' ? category.titleBn : category.titleEn;
            const subtitle = language === 'bn' ? category.subtitleBn : category.subtitleEn;
            const items = language === 'bn' ? category.itemsBn : category.itemsEn;
            return (
              <Link
                key={category.slug}
                to={`/categories/${category.slug}`}
                className="group bg-white rounded-xl border border-slate-200 hover:border-[#F28C28] hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col justify-between shadow-2xs"
              >
                <div>
                  <CategoryVisual
                    slug={category.slug}
                    photo={category.photo}
                    alt={title}
                    className="w-full aspect-[4/3]"
                  />
                  <div className="p-5">
                    <h3 className="font-bold text-base text-[#142B4A] group-hover:text-[#D97714] transition-colors">
                      {title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 mb-2.5">{subtitle}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {items.join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="px-5 pb-4 pt-2.5 flex items-center justify-between text-xs font-semibold text-[#142B4A] border-t border-slate-100">
                  <span>{t.categoriesSection.exploreLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#F28C28] transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* D. Featured Printing Products (Database-Driven with Honest Empty / Pending State) */}
      <section className="bg-white border-y border-slate-200 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
                {t.featuredSection.heading}
              </h2>
              <p className="mt-2 text-slate-600 text-sm sm:text-base">
                {t.featuredSection.subheading}
              </p>
            </div>
            <Link
              to="/products"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 hover:border-[#142B4A] text-sm font-semibold text-[#142B4A] transition-colors shrink-0 self-start md:self-auto"
            >
              <span>{t.featuredSection.viewCatalogCta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loadingFeatured ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[0, 1, 2, 3].map((idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : featuredError ? (
            <StateNotice
              tone="error"
              title={t.featuredSection.errorTitle}
              message={t.featuredSection.errorMessage}
              action={
                <button
                  type="button"
                  onClick={() => loadFeatured()}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  {t.featuredSection.retryLabel}
                </button>
              }
            />
          ) : !catalogReady ? (
            <StateNotice
              tone="database"
              title={t.featuredSection.pendingTitle}
              message={t.featuredSection.pendingMessage}
              action={
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/categories"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold"
                  >
                    <span>{t.categoriesSection.viewAllCta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to="/request-quote"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold"
                  >
                    <span>{t.nav.requestQuote}</span>
                  </Link>
                </div>
              }
            />
          ) : featuredProducts.length === 0 ? (
            <StateNotice
              tone="empty"
              title={t.featuredSection.emptyTitle}
              message={t.featuredSection.emptyMessage}
              action={
                <Link
                  to="/request-quote"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold"
                >
                  <span>{t.nav.requestQuote}</span>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* E. Commercial Printing Capabilities */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
              <div className="aspect-[16/11] overflow-hidden">
                <img
                  src={STUDIO_MEDIA.serviceOffsetPress}
                  alt={t.servicesSection.pressImageAlt}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-3">
                <h2 className="text-2xl font-extrabold text-[#142B4A] tracking-tight">
                  {t.servicesSection.heading}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t.servicesSection.subheading}
                </p>
                <Link
                  to="/services"
                  className="min-h-[40px] inline-flex items-center gap-2 text-sm font-semibold text-[#D97714] hover:text-[#142B4A] transition-colors pt-1"
                >
                  <span>{t.servicesSection.exploreServicesCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
            {t.servicesSection.items.map((service) => (
              <div
                key={service.id}
                className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between space-y-4"
              >
                <div>
                  <h3 className="font-bold text-base text-[#142B4A]">{service.title}</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{service.summary}</p>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 border-t border-slate-100 pt-3">
                  {service.capabilities.map((cap) => (
                    <li key={cap} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* F. How Ordering Works (Editorial Numbered Workflow) */}
      <section className="bg-white border-y border-slate-200 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
              {t.processSection.heading}
            </h2>
            <p className="mt-2 text-slate-600 text-sm sm:text-base">
              {t.processSection.subheading}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
            {t.processSection.steps.map((step) => (
              <div
                key={step.number}
                className="border-t-2 border-[#142B4A]/20 pt-4 space-y-2"
              >
                <div className="text-xs font-extrabold tracking-widest text-[#D97714] tabular-nums">
                  {step.number}
                </div>
                <h3 className="font-bold text-sm text-[#142B4A]">{step.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* G. Custom Printing CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16">
        <div className="bg-[#142B4A] text-white rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {t.customCtaSection.heading}
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {t.customCtaSection.subheading}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/request-quote"
              className="min-h-[44px] inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors"
            >
              <span>{t.customCtaSection.primaryCta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/custom-printing"
              className="min-h-[44px] inline-flex items-center px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors"
            >
              {t.customCtaSection.secondaryCta}
            </Link>
          </div>
        </div>
      </section>

      {/* H. Corporate, Institutional & Bulk Printing Solutions (Editorial Split) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-4 space-y-3">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
              {t.corporateSection.heading}
            </h2>
            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              {t.corporateSection.subheading}
            </p>
            <Link
              to="/request-quote"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#D97714] hover:text-[#142B4A] transition-colors pt-1"
            >
              <span>{t.nav.requestQuote}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
            {t.corporateSection.sectors.map((sector) => (
              <div
                key={sector.title}
                className="bg-white rounded-xl border border-slate-200 p-6 space-y-2.5"
              >
                <Building2 className="w-5 h-5 text-[#F28C28]" />
                <h3 className="font-bold text-base text-[#142B4A]">{sector.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{sector.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* I. FAQ Accordion + Contact Panel */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-end justify-between gap-4 mb-2">
            <div>
              <h2 className="text-2xl font-extrabold text-[#142B4A] tracking-tight">
                {t.faqSection.heading}
              </h2>
              <p className="text-sm text-slate-600 mt-1">{t.faqSection.subheading}</p>
            </div>
            <Link
              to="/faq"
              className="text-xs font-semibold text-[#D97714] hover:underline whitespace-nowrap"
            >
              {t.faqSection.viewAllFaqCta} →
            </Link>
          </div>

          <div className="space-y-3">
            {t.faqSection.items.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.question}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full min-h-[48px] px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50 transition-colors"
                  >
                    <span className="font-semibold text-sm text-[#142B4A]">{item.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#F28C28]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Contact Panel */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-xl font-extrabold text-[#142B4A]">{t.contactSection.heading}</h2>
            <p className="text-sm text-slate-600 mt-1">{t.contactSection.subheading}</p>
          </div>

          <div className="space-y-4 text-sm border-t border-slate-100 pt-4">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {t.contactSection.addressLabel}
                </div>
                <div className="font-semibold text-[#142B4A] mt-0.5">{t.location}</div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {t.contactSection.phoneLabel}
                </div>
                <a
                  href={VERIFIED_BUSINESS_PROFILE.phoneHref}
                  className="font-bold text-[#142B4A] hover:text-[#D97714] mt-0.5 inline-block tabular-nums"
                >
                  {t.phone}
                </a>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">{t.contactSection.verifiedDeskNote}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={VERIFIED_BUSINESS_PROFILE.phoneHref}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>{t.contactSection.callNow}</span>
            </a>
            <a
              href={VERIFIED_BUSINESS_PROFILE.whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{t.contactSection.whatsappAction}</span>
            </a>
          </div>
        </aside>
      </section>
    </div>
  );
}
