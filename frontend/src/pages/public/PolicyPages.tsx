import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { SeoHead } from '../../components/SeoHead';
import { StateNotice } from '../../components/ui/Primitives';

export type PolicyPageKind =
  | 'privacy'
  | 'terms'
  | 'delivery'
  | 'refund'
  | 'artwork';

export function PolicyPage({ kind }: { kind: PolicyPageKind }) {
  const { t } = useLanguage();

  const contentMap: Record<
    PolicyPageKind,
    { title: string; sections: { heading: string; body: string }[] }
  > = {
    privacy: {
      title: t.policyPages.privacyTitle,
      sections: t.policyPages.privacySections,
    },
    terms: {
      title: t.policyPages.termsTitle,
      sections: t.policyPages.termsSections,
    },
    delivery: {
      title: t.policyPages.deliveryTitle,
      sections: t.policyPages.deliverySections,
    },
    refund: {
      title: t.policyPages.refundTitle,
      sections: t.policyPages.refundSections,
    },
    artwork: {
      title: t.policyPages.artworkTitle,
      sections: t.policyPages.artworkSections,
    },
  };

  const { title, sections } = contentMap[kind];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <SeoHead title={title} description={sections[0]?.body ?? title} />

      <div className="space-y-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#142B4A] hover:text-[#D97714]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.common.backHome}</span>
        </Link>
        <h1 className="text-3xl font-extrabold text-[#142B4A] tracking-tight">{title}</h1>
      </div>

      <StateNotice
        tone="info"
        title={t.policyPages.draftNoticeTitle}
        message={t.policyPages.draftNoticeBody}
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        {sections.map((section) => (
          <section key={section.heading} className="space-y-2">
            <h2 className="text-lg font-bold text-[#142B4A]">{section.heading}</h2>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-6">
      <SeoHead title={t.notFoundPage.title} description={t.notFoundPage.message} noIndex />
      <div className="text-5xl font-extrabold text-[#F28C28] tabular-nums">
        {t.notFoundPage.code}
      </div>
      <h1 className="text-3xl font-extrabold text-[#142B4A]">{t.notFoundPage.title}</h1>
      <p className="text-base text-slate-600 max-w-lg mx-auto">{t.notFoundPage.message}</p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/"
          className="px-5 py-3 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold transition-colors"
        >
          {t.notFoundPage.backHome}
        </Link>
        <Link
          to="/products"
          className="px-5 py-3 rounded-lg border border-slate-300 hover:border-[#142B4A] text-[#142B4A] text-sm font-semibold transition-colors"
        >
          {t.notFoundPage.browseProducts}
        </Link>
      </div>
    </div>
  );
}
