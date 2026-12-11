import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { CategoryVisual } from '../../components/CategoryVisual';
import { SeoHead } from '../../components/SeoHead';
import { ProductCard } from '../../components/catalog/ProductCard';
import { ProductCardSkeleton, StateNotice } from '../../components/ui/Primitives';
import { findCategoryDivision } from '../../config/categories';
import { fetchPublicCategoryBySlug, fetchPublicProducts } from '../../services/publicApi';
import type { PublicCategory, PublicProductSummary } from '../../types/catalog';

export function CategoryDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const { language, t } = useLanguage();
  const division = findCategoryDivision(slug);

  const [dbCategory, setDbCategory] = useState<PublicCategory | null>(null);
  const [subcategories, setSubcategories] = useState<PublicCategory[]>([]);
  const [products, setProducts] = useState<PublicProductSummary[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setNotFound(false);

    Promise.all([
      fetchPublicCategoryBySlug(slug, controller.signal).catch((err) => {
        if (err instanceof Error && err.message === 'CATEGORY_NOT_FOUND') {
          return null;
        }
        throw err;
      }),
      fetchPublicProducts({
        category: slug,
        limit: 24,
        lang: language,
        signal: controller.signal,
      }),
    ])
      .then(([catRes, prodRes]) => {
        if (catRes) {
          setDbCategory(catRes.data.category);
          setSubcategories(catRes.data.subcategories);
          if (catRes.data.catalogReady && !catRes.data.category && !division) {
            setNotFound(true);
          }
        } else if (!division) {
          setNotFound(true);
        }
        setCatalogReady(prodRes.data.catalogReady);
        setProducts(prodRes.data.items);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(true);
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [slug, division, language]);

  if ((!division && notFound) || (!division && !loading && !dbCategory)) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-6">
        <SeoHead title={t.notFoundPage.title} description={t.notFoundPage.message} noIndex />
        <StateNotice
          tone="empty"
          title={t.notFoundPage.title}
          message={t.notFoundPage.message}
          action={
            <Link
              to="/categories"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.categoriesSection.viewAllCta}</span>
            </Link>
          }
        />
      </div>
    );
  }

  const title = dbCategory
    ? language === 'bn'
      ? dbCategory.nameBn
      : dbCategory.nameEn
    : division
      ? language === 'bn'
        ? division.titleBn
        : division.titleEn
      : slug ?? '';

  const description =
    (dbCategory && (language === 'bn' ? dbCategory.descriptionBn : dbCategory.descriptionEn)) ||
    (division
      ? language === 'bn'
        ? division.descriptionBn
        : division.descriptionEn
      : '');

  const items = division ? (language === 'bn' ? division.itemsBn : division.itemsEn) : [];
  const activeSlug = dbCategory?.slug ?? division?.slug ?? slug ?? '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <SeoHead
        title={dbCategory?.seoTitle || title}
        description={dbCategory?.seoDescription || description}
      />

      <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#142B4A]">
          {t.nav.home}
        </Link>
        <span>/</span>
        <Link to="/categories" className="hover:text-[#142B4A]">
          {t.nav.categories}
        </Link>
        <span>/</span>
        <span className="text-[#142B4A] font-semibold">{title}</span>
      </div>

      {/* Division Hero */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5">
          {dbCategory?.imagePath ? (
            <img
              src={dbCategory.imagePath}
              alt={title}
              className="w-full h-64 lg:h-full object-cover"
            />
          ) : (
            <CategoryVisual
              slug={activeSlug}
              photo={division?.photo}
              alt={title}
              className="w-full h-64 lg:h-full"
            />
          )}
        </div>

        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
              {title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{description}</p>
            {items.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                {items.map((item) => (
                  <div key={item} className="flex items-center gap-2 text-sm text-[#142B4A] font-medium">
                    <CheckCircle2 className="w-4 h-4 text-[#F28C28] shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}

            {subcategories.length > 0 && (
              <div className="pt-3 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {language === 'bn' ? 'সাবক্যাটাগরি' : 'Subcategories'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {subcategories.map((sub) => (
                    <Link
                      key={sub.id}
                      to={`/products?category=${encodeURIComponent(activeSlug)}&subcategory=${encodeURIComponent(sub.slug)}`}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:border-[#F28C28] text-xs font-semibold text-[#142B4A]"
                    >
                      {language === 'bn' ? sub.nameBn : sub.nameEn}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-4 border-t border-slate-100">
            <Link
              to={`/request-quote?category=${encodeURIComponent(activeSlug)}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors"
            >
              <span>{t.nav.requestQuote}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to={`/products?category=${encodeURIComponent(activeSlug)}`}
              className="inline-flex items-center px-5 py-2.5 rounded-lg border border-slate-300 hover:border-[#142B4A] text-[#142B4A] text-sm font-semibold transition-colors"
            >
              {t.featuredSection.viewCatalogCta}
            </Link>
          </div>
        </div>
      </div>

      {/* Division Catalog Items */}
      <section className="space-y-5">
        <h2 className="text-xl font-bold text-[#142B4A]">{t.featuredSection.heading}</h2>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[0, 1, 2, 3].map((idx) => (
              <ProductCardSkeleton key={idx} />
            ))}
          </div>
        ) : error ? (
          <StateNotice
            tone="error"
            title={t.featuredSection.errorTitle}
            message={t.featuredSection.errorMessage}
          />
        ) : !catalogReady ? (
          <StateNotice
            tone="database"
            title={t.featuredSection.pendingTitle}
            message={t.featuredSection.pendingMessage}
          />
        ) : products.length === 0 ? (
          <StateNotice
            tone="empty"
            title={t.featuredSection.emptyTitle}
            message={t.featuredSection.emptyMessage}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
