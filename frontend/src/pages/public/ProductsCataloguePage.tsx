import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, Search, X } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { SeoHead } from '../../components/SeoHead';
import { ProductCard } from '../../components/catalog/ProductCard';
import {
  Button,
  Drawer,
  ProductCardSkeleton,
  StateNotice,
} from '../../components/ui/Primitives';
import { CATEGORY_DIVISIONS } from '../../config/categories';
import { fetchPublicProducts } from '../../services/publicApi';
import type { PublicProductSummary } from '../../types/catalog';

type SortOption = 'newest' | 'name_asc' | 'name_desc';

export function ProductsCataloguePage() {
  const { language, t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const categoryParam = searchParams.get('category') ?? '';
  const queryParam = searchParams.get('q') ?? '';
  const sortParam = (searchParams.get('sort') as SortOption | null) ?? 'newest';
  const pageParam = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [searchDraft, setSearchDraft] = useState(queryParam);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [items, setItems] = useState<PublicProductSummary[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    setSearchDraft(queryParam);
  }, [queryParam]);

  const loadCatalog = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      setError(false);

      fetchPublicProducts({
        category: categoryParam || undefined,
        q: queryParam || undefined,
        sort: sortParam,
        page: pageParam,
        limit: 12,
        lang: language,
        signal,
      })
        .then((res) => {
          setCatalogReady(res.data.catalogReady);
          setItems(res.data.items);
          setTotal(res.data.pagination.total);
          setTotalPages(res.data.pagination.totalPages);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setError(true);
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [categoryParam, queryParam, sortParam, pageParam, language],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(controller.signal);
    return () => controller.abort();
  }, [loadCatalog]);

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (!value) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    if (!('page' in updates)) {
      next.delete('page');
    }
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setSearchDraft('');
    setSearchParams({});
  };

  const renderCategoryFilters = (onSelectDone?: () => void) => (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => {
          updateParams({ category: null });
          onSelectDone?.();
        }}
        className={`w-full min-h-[44px] text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
          !categoryParam
            ? 'bg-[#142B4A] text-white font-semibold'
            : 'text-[#142B4A] hover:bg-slate-100'
        }`}
      >
        {t.productsPage.allCategoriesOption}
      </button>
      {CATEGORY_DIVISIONS.map((cat) => {
        const active = categoryParam === cat.slug;
        const label = language === 'bn' ? cat.titleBn : cat.titleEn;
        return (
          <button
            key={cat.slug}
            type="button"
            onClick={() => {
              updateParams({ category: cat.slug });
              onSelectDone?.();
            }}
            className={`w-full min-h-[44px] text-left px-3 py-2.5 rounded-lg text-sm transition-colors cursor-pointer ${
              active
                ? 'bg-[#142B4A] text-white font-semibold'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6 sm:space-y-8">
      <SeoHead title={t.productsPage.title} description={t.productsPage.subtitle} />

      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
            {t.productsPage.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1.5 max-w-2xl">
            {t.productsPage.subtitle}
          </p>
        </div>

        <Link
          to="/request-quote"
          className="min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors shrink-0 self-start md:self-auto"
        >
          {t.nav.requestQuote}
        </Link>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ q: searchDraft.trim() || null });
          }}
          className="flex-1 max-w-lg flex items-center gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder={t.productsPage.searchPlaceholder}
              aria-label={t.productsPage.searchLabel}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-[#142B4A]"
            />
          </div>
          <Button type="submit" variant="secondary" size="md">
            {t.nav.searchSubmit}
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-[#142B4A] cursor-pointer"
          >
            <Filter className="w-4 h-4 text-[#F28C28]" />
            <span>{t.productsPage.mobileFilterButton}</span>
          </button>

          <label className="inline-flex items-center gap-2 text-sm text-slate-600 flex-1 sm:flex-initial">
            <span className="hidden sm:inline whitespace-nowrap">{t.productsPage.sortLabel}:</span>
            <select
              value={sortParam}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="w-full sm:w-auto min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#142B4A]"
            >
              <option value="newest">{t.productsPage.sortNewest}</option>
              <option value="name_asc">{t.productsPage.sortNameAsc}</option>
              <option value="name_desc">{t.productsPage.sortNameDesc}</option>
            </select>
          </label>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#142B4A]">
              {t.productsPage.filterHeading}
            </h2>
            {(categoryParam || queryParam) && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-semibold text-[#D97714] hover:underline cursor-pointer"
              >
                {t.productsPage.clearFilters}
              </button>
            )}
          </div>
          {renderCategoryFilters()}
        </aside>

        {/* Product Results */}
        <div className="lg:col-span-9 space-y-6">
          {(categoryParam || queryParam) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {categoryParam && (
                <button
                  type="button"
                  onClick={() => updateParams({ category: null })}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white border border-slate-300 text-[#142B4A] font-medium cursor-pointer"
                >
                  <span>{categoryParam}</span>
                  <X className="w-3.5 h-3.5 text-slate-500" />
                </button>
              )}
              {queryParam && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft('');
                    updateParams({ q: null });
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white border border-slate-300 text-[#142B4A] font-medium cursor-pointer"
                >
                  <span>“{queryParam}”</span>
                  <X className="w-3.5 h-3.5 text-slate-500" />
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <StateNotice
              tone="error"
              title={t.featuredSection.errorTitle}
              message={t.featuredSection.errorMessage}
              action={
                <Button variant="secondary" size="sm" onClick={() => loadCatalog()}>
                  {t.featuredSection.retryLabel}
                </Button>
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
                    className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold"
                  >
                    {t.categoriesSection.viewAllCta}
                  </Link>
                  <Link
                    to="/products/preview-specification"
                    className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] text-xs font-semibold hover:border-[#142B4A]"
                  >
                    {t.productDetailPage.samplePreviewTitle}
                  </Link>
                </div>
              }
            />
          ) : items.length === 0 ? (
            <StateNotice
              tone="empty"
              title={t.featuredSection.emptyTitle}
              message={t.featuredSection.emptyMessage}
              action={
                <div className="flex flex-wrap gap-3">
                  {(categoryParam || queryParam) && (
                    <Button variant="outline" size="sm" onClick={clearAllFilters}>
                      {t.productsPage.clearFilters}
                    </Button>
                  )}
                  <Link
                    to="/request-quote"
                    className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold"
                  >
                    {t.nav.requestQuote}
                  </Link>
                </div>
              }
            />
          ) : (
            <>
              <div className="text-xs font-medium text-slate-600 tabular-nums">
                {t.productsPage.resultsCount}: {items.length} / {total}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                  <Button
                    variant="outline"
                    size="md"
                    disabled={pageParam <= 1}
                    onClick={() => updateParams({ page: String(pageParam - 1) })}
                  >
                    {t.productsPage.prevPage}
                  </Button>
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {pageParam} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="md"
                    disabled={pageParam >= totalPages}
                    onClick={() => updateParams({ page: String(pageParam + 1) })}
                  >
                    {t.productsPage.nextPage}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <Drawer
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        title={t.productsPage.filterHeading}
        side="left"
      >
        <div className="space-y-4">
          {renderCategoryFilters(() => setMobileFilterOpen(false))}
          {(categoryParam || queryParam) && (
            <Button
              variant="outline"
              size="md"
              className="w-full"
              onClick={() => {
                clearAllFilters();
                setMobileFilterOpen(false);
              }}
            >
              {t.productsPage.clearFilters}
            </Button>
          )}
        </div>
      </Drawer>
    </div>
  );
}
