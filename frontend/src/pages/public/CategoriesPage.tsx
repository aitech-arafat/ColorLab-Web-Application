import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { CategoryVisual } from '../../components/CategoryVisual';
import { SeoHead } from '../../components/SeoHead';
import { CATEGORY_DIVISIONS } from '../../config/categories';

export function CategoriesPage() {
  const { language, t } = useLanguage();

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
          const title = language === 'bn' ? category.titleBn : category.titleEn;
          const desc = language === 'bn' ? category.descriptionBn : category.descriptionEn;
          const items = language === 'bn' ? category.itemsBn : category.itemsEn;

          return (
            <div
              key={category.slug}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-12"
            >
              <div className="sm:col-span-5">
                <CategoryVisual
                  slug={category.slug}
                  photo={category.photo}
                  alt={title}
                  className="w-full h-52 sm:h-full"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <h2 className="text-lg font-bold text-[#142B4A]">{title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
                  <div className="pt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 font-medium">
                    {items.map((item) => (
                      <span key={item} className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F28C28]" />
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>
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
      </div>
    </div>
  );
}
