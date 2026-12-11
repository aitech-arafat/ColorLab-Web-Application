import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { CategoryVisual } from '../../components/CategoryVisual';
import { SeoHead } from '../../components/SeoHead';
import { CATEGORY_DIVISIONS } from '../../config/categories';
import { fetchPublicCategories } from '../../services/publicApi';
import type { PublicCategory } from '../../types/catalog';

export function CategoriesPage() {
  const { language, t } = useLanguage();
  const [liveCategories, setLiveCategories] = useState<PublicCategory[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicCategories(controller.signal)
      .then((res) => {
        if (res.data.catalogReady && res.data.items.length > 0) {
          setLiveCategories(res.data.items);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const liveBySlug = new Map(liveCategories.map((c) => [c.slug, c]));
  const customTopCategories = liveCategories.filter(
    (c) => !c.parentId && !CATEGORY_DIVISIONS.some((d) => d.slug === c.slug),
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <SeoHead
        title={t.categoriesSection.heading}
        description={t.categoriesSection.subheading}
      />

      <div className="max-w-3xl space-y-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#142B4A] tracking-tight">
          {t.categoriesSection.heading}
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          {t.categoriesSection.subheading}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {CATEGORY_DIVISIONS.map((category) => {
          const dbMatch = liveBySlug.get(category.slug);
          const title = dbMatch
            ? language === 'bn'
              ? dbMatch.nameBn
              : dbMatch.nameEn
            : language === 'bn'
              ? category.titleBn
              : category.titleEn;
          const desc =
            (dbMatch && (language === 'bn' ? dbMatch.descriptionBn : dbMatch.descriptionEn)) ||
            (language === 'bn' ? category.descriptionBn : category.descriptionEn);
          const items = language === 'bn' ? category.itemsBn : category.itemsEn;
          const childSubcats = dbMatch
            ? liveCategories.filter((c) => c.parentId === dbMatch.id)
            : [];

          return (
            <div
              key={category.slug}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-12"
            >
              <div className="sm:col-span-5">
                {dbMatch?.imagePath ? (
                  <img
                    src={dbMatch.imagePath}
                    alt={title}
                    className="w-full h-52 sm:h-full object-cover"
                  />
                ) : (
                  <CategoryVisual
                    slug={category.slug}
                    photo={category.photo}
                    alt={title}
                    className="w-full h-52 sm:h-full"
                  />
                )}
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#142B4A]">{title}</h2>
                    {dbMatch && dbMatch.activeProductCount > 0 && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] text-[11px] font-semibold">
                        {dbMatch.activeProductCount}{' '}
                        {language === 'bn' ? 'টি পণ্য' : 'items'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
                  <div className="pt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 font-medium">
                    {items.map((item) => (
                      <span key={item} className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F28C28]" />
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>
                  {childSubcats.length > 0 && (
                    <div className="pt-2 flex flex-wrap gap-1.5">
                      {childSubcats.map((sub) => (
                        <Link
                          key={sub.id}
                          to={`/categories/${sub.slug}`}
                          className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-medium text-[#142B4A] hover:border-[#F28C28]"
                        >
                          {language === 'bn' ? sub.nameBn : sub.nameEn}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  <Link
                    to={`/categories/${category.slug}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-xs font-semibold transition-colors"
                  >
                    <span>{t.categoriesSection.exploreLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to={`/request-quote?category=${encodeURIComponent(category.slug)}`}
                    className="text-xs font-semibold text-[#D97714] hover:underline"
                  >
                    {t.nav.requestQuote}
                  </Link>
                </div>
              </div>
            </div>
          );
        })}

        {/* Dynamically added top-level categories created in Admin ERP */}
        {customTopCategories.map((cat) => {
          const title = language === 'bn' ? cat.nameBn : cat.nameEn;
          const desc = (language === 'bn' ? cat.descriptionBn : cat.descriptionEn) || '';
          return (
            <div
              key={cat.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-12"
            >
              <div className="sm:col-span-5">
                {cat.imagePath ? (
                  <img
                    src={cat.imagePath}
                    alt={title}
                    className="w-full h-52 sm:h-full object-cover"
                  />
                ) : (
                  <CategoryVisual slug={cat.slug} alt={title} className="w-full h-52 sm:h-full" />
                )}
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <h2 className="text-lg font-bold text-[#142B4A]">{title}</h2>
                  {desc && <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  <Link
                    to={`/categories/${cat.slug}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-xs font-semibold transition-colors"
                  >
                    <span>{t.categoriesSection.exploreLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
