import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChevronDown, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { SeoHead } from '../../components/SeoHead';
import { StateNotice } from '../../components/ui/Primitives';
import { VERIFIED_BUSINESS_PROFILE } from '../../config/business';
import { STUDIO_MEDIA } from '../../config/categories';

export function AboutPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
      <SeoHead title={t.aboutPage.title} description={t.aboutPage.subtitle} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-4">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#142B4A] tracking-tight">
            {t.aboutPage.title}
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">{t.aboutPage.subtitle}</p>
          <div className="space-y-3 pt-2">
            <h2 className="text-xl font-bold text-[#142B4A]">{t.aboutPage.storyHeading}</h2>
            {t.aboutPage.storyParagraphs.map((para) => (
              <p key={para} className="text-sm sm:text-base text-slate-700 leading-relaxed">
                {para}
              </p>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white">
            <img
              src={STUDIO_MEDIA.serviceOffsetPress}
              alt={t.servicesSection.pressImageAlt}
              className="w-full aspect-[16/10] object-cover"
            />
          </div>
        </div>
      </div>

      <section className="space-y-6">
        <h2 className="text-2xl font-extrabold text-[#142B4A]">{t.aboutPage.standardsHeading}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {t.aboutPage.standards.map((std) => (
            <div key={std.title} className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
              <CheckCircle2 className="w-5 h-5 text-[#F28C28]" />
              <h3 className="font-bold text-base text-[#142B4A]">{std.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{std.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ContactPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <SeoHead title={t.contactSection.heading} description={t.contactSection.subheading} />

      <div className="max-w-2xl space-y-2">
        <h1 className="text-3xl font-extrabold text-[#142B4A] tracking-tight">
          {t.contactSection.heading}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">{t.contactSection.subheading}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t.contactSection.addressLabel}
              </div>
              <div className="font-bold text-base text-[#142B4A] mt-1">{t.location}</div>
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
                className="font-bold text-base text-[#142B4A] hover:text-[#D97714] mt-1 inline-block tabular-nums"
              >
                {t.phone}
              </a>
            </div>
          </div>

          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={VERIFIED_BUSINESS_PROFILE.phoneHref}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold"
            >
              <Phone className="w-4 h-4" />
              <span>{t.contactSection.callNow}</span>
            </a>
            <a
              href={VERIFIED_BUSINESS_PROFILE.whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{t.contactSection.whatsappAction}</span>
            </a>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-[#142B4A]">{t.nav.requestQuote}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {t.contactSection.verifiedDeskNote}
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.contactSection.noFakeChannelsNote}
            </p>
          </div>
          <Link
            to="/request-quote"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold"
          >
            <span>{t.nav.requestQuote}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function FaqPage() {
  const { t } = useLanguage();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <SeoHead title={t.faqSection.heading} description={t.faqSection.subheading} />

      <div className="space-y-2">
        <h1 className="text-3xl font-extrabold text-[#142B4A] tracking-tight">
          {t.faqSection.heading}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">{t.faqSection.subheading}</p>
      </div>

      <div className="space-y-3">
        {t.faqSection.items.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.question}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50"
              >
                <span className="font-semibold text-sm sm:text-base text-[#142B4A]">
                  {item.question}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                    isOpen ? 'rotate-180 text-[#F28C28]' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 pt-1 text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                  {item.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HelpSupportPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <SeoHead title={t.helpPage.title} description={t.helpPage.subtitle} />

      <div className="space-y-2 max-w-2xl">
        <h1 className="text-3xl font-extrabold text-[#142B4A] tracking-tight">
          {t.helpPage.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">{t.helpPage.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {t.helpPage.cards.map((card) => (
          <div
            key={card.to}
            className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-[#142B4A]">{card.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{card.description}</p>
            </div>
            <Link
              to={card.to}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D97714] hover:underline"
            >
              <span>{card.actionLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ))}
      </div>

      <StateNotice
        tone="info"
        title={t.contactSection.heading}
        message={`${t.location} · ${t.phone}`}
      />
    </div>
  );
}
