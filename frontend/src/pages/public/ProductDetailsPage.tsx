import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, FileCheck2, Info, Minus, Plus } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { CategoryVisual } from '../../components/CategoryVisual';
import { SeoHead } from '../../components/SeoHead';
import { Button, SkeletonBox, StateNotice } from '../../components/ui/Primitives';
import { STUDIO_MEDIA } from '../../config/categories';
import { fetchPublicProductBySlug } from '../../services/publicApi';
import type { PublicProductDetail } from '../../types/catalog';

export function ProductDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const { language, t } = useLanguage();

  const [product, setProduct] = useState<PublicProductDetail | null>(null);
  const [catalogReady, setCatalogReady] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [selectedSide, setSelectedSide] = useState<'single' | 'double'>('double');
  const [quantity, setQuantity] = useState<number>(100);
  const [cartNoticeVisible, setCartNoticeVisible] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setNotFound(false);
    setSelectedImageIdx(0);

    fetchPublicProductBySlug(slug, controller.signal)
      .then((res) => {
        setCatalogReady(res.data.catalogReady);
        setProduct(res.data.product);
        if (res.data.product) {
          setQuantity(Math.max(1, res.data.product.minimumQuantity || 1));
          const initialOpts: Record<string, string> = {};
          for (const opt of res.data.product.options) {
            const def = opt.values.find((v) => v.isDefault) ?? opt.values[0];
            if (def) initialOpts[opt.code] = def.code;
          }
          setSelectedOptions(initialOpts);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof Error && err.message === 'PRODUCT_NOT_FOUND') {
          setNotFound(true);
        } else {
          setError(true);
        }
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [slug]);

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label={language === 'bn' ? 'পণ্যের তথ্য লোড হচ্ছে' : 'Loading product details'}
        className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8"
      >
        <SkeletonBox className="lg:col-span-6 aspect-[4/3]" />
        <div className="lg:col-span-6 space-y-4">
          <SkeletonBox className="h-8 w-3/4" />
          <SkeletonBox className="h-4 w-full" />
          <SkeletonBox className="h-32 w-full" />
          <SkeletonBox className="h-12 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <StateNotice
          tone="error"
          title={t.featuredSection.errorTitle}
          message={t.featuredSection.errorMessage}
        />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <SeoHead
          title={t.productDetailPage.notFoundTitle}
          description={t.productDetailPage.notFoundMessage}
          noIndex
        />
        <StateNotice
          tone="empty"
          title={t.productDetailPage.notFoundTitle}
          message={t.productDetailPage.notFoundMessage}
          action={
            <Link
              to="/products"
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.productsPage.title}</span>
            </Link>
          }
        />
      </div>
    );
  }

  const displayName = product
    ? language === 'bn'
      ? product.nameBn
      : product.nameEn
    : t.productDetailPage.samplePreviewTitle;

  const displayDescription = product
    ? language === 'bn'
      ? product.descriptionBn || product.shortDescriptionBn
      : product.descriptionEn || product.shortDescriptionEn
    : t.productDetailPage.samplePreviewDescription;

  const guidelines = product
    ? language === 'bn'
      ? product.printingGuidelinesBn
      : product.printingGuidelinesEn
    : '';

  const minQty = Math.max(1, product?.minimumQuantity ?? 1);
  const stepSize = minQty >= 50 ? 50 : minQty >= 10 ? 10 : 1;
  const activeImage = product?.images?.[selectedImageIdx] ?? product?.images?.[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <SeoHead title={displayName} description={displayDescription} />

      <div className="text-xs font-medium text-slate-500 flex items-center gap-2 min-w-0">
        <Link to="/" className="hover:text-[#142B4A] shrink-0">
          {t.nav.home}
        </Link>
        <span>/</span>
        <Link to="/products" className="hover:text-[#142B4A] shrink-0">
          {t.productDetailPage.breadcrumbProducts}
        </Link>
        <span>/</span>
        <span className="text-[#142B4A] font-semibold truncate">{displayName}</span>
      </div>

      {!catalogReady && (
        <StateNotice
          tone="database"
          title={t.productDetailPage.catalogPendingTitle}
          message={t.productDetailPage.catalogPendingMessage}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sticky Product Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {activeImage?.imagePath ? (
              <img
                src={activeImage.imagePath}
                alt={
                  language === 'bn'
                    ? activeImage.altTextBn
                    : activeImage.altTextEn
                }
                className="w-full aspect-[4/3] object-cover"
              />
            ) : product ? (
              <CategoryVisual
                slug={product.categorySlug}
                alt={displayName}
                className="w-full aspect-[4/3]"
              />
            ) : (
              <img
                src={STUDIO_MEDIA.heroCommercialPrinting}
                alt={displayName}
                className="w-full aspect-[4/3] object-cover"
              />
            )}
          </div>

          {product && product.images.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {product.images.slice(0, 4).map((img, idx) => {
                const isSelected = idx === selectedImageIdx;
                return (
                  <button
                    key={img.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`rounded-xl border-2 overflow-hidden bg-white aspect-square cursor-pointer transition-colors ${
                      isSelected ? 'border-[#F28C28]' : 'border-slate-200 hover:border-[#142B4A]'
                    }`}
                  >
                    <img
                      src={img.imagePath}
                      alt={language === 'bn' ? img.altTextBn : img.altTextEn}
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Configurator & Spec Summary */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-slate-100 pb-5">
            {product && (
              <div className="text-xs font-semibold text-[#D97714] uppercase tracking-wider">
                {language === 'bn' ? product.categoryNameBn : product.categoryNameEn} ·{' '}
                <span className="font-mono text-slate-500">
                  {t.productDetailPage.skuLabel}: {product.sku}
                </span>
              </div>
            )}
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
              {displayName}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{displayDescription}</p>
          </div>

          {/* Print Rules Meta */}
          {product && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3">
                <div className="text-slate-500">{t.productDetailPage.minimumOrderLabel}</div>
                <div className="font-bold text-[#142B4A] mt-0.5 tabular-nums">
                  {product.minimumQuantity}
                </div>
              </div>
              <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3">
                <div className="text-slate-500">{t.productDetailPage.sidesLabel}</div>
                <div className="font-bold text-[#142B4A] mt-0.5">
                  {product.supportsDoubleSide
                    ? t.productDetailPage.singleAndDoubleSides
                    : t.productDetailPage.singleSideOnly}
                </div>
              </div>
              <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3">
                <div className="text-slate-500">{t.productDetailPage.artworkLabel}</div>
                <div className="font-bold text-[#142B4A] mt-0.5">
                  {product.requiresArtwork
                    ? t.productDetailPage.artworkRequiredYes
                    : t.productDetailPage.artworkRequiredOptional}
                </div>
              </div>
            </div>
          )}

          {/* Configurable Option Selectors */}
          <div className="space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#142B4A]">
              {t.productDetailPage.optionsPreviewHeading}
            </h2>

            {product && product.options.length > 0 ? (
              product.options.map((group) => (
                <div key={group.id} className="space-y-1.5">
                  <label className="block text-sm font-semibold text-[#142B4A]">
                    {language === 'bn' ? group.nameBn : group.nameEn}
                  </label>
                  <select
                    value={selectedOptions[group.code] ?? ''}
                    onChange={(e) =>
                      setSelectedOptions((prev) => ({ ...prev, [group.code]: e.target.value }))
                    }
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#142B4A]"
                  >
                    {group.values.map((val) => (
                      <option key={val.id} value={val.code}>
                        {language === 'bn' ? val.labelBn : val.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    {language === 'bn' ? 'প্রিন্টের পাশ' : 'Print Sides'}
                  </label>
                  <select
                    value={selectedSide}
                    onChange={(e) => setSelectedSide(e.target.value as 'single' | 'double')}
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#142B4A]"
                  >
                    <option value="single">
                      {language === 'bn' ? 'একপাশ (Single Side)' : 'Single-Sided'}
                    </option>
                    <option value="double">
                      {language === 'bn' ? 'দুইপাশ (Double Side)' : 'Double-Sided'}
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    {language === 'bn' ? 'পরিমাণ' : 'Quantity'}
                  </label>
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(minQty, q - stepSize))}
                      disabled={quantity <= minQty}
                      aria-label={t.productDetailPage.decreaseQtyLabel}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-l-lg border border-r-0 border-slate-300 bg-[#F7F8FA] text-[#142B4A] hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      min={minQty}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(minQty, Number(e.target.value) || minQty))}
                      aria-label={language === 'bn' ? 'পরিমাণ' : 'Quantity'}
                      className="w-full min-h-[44px] border border-slate-300 bg-white px-3 py-2 text-center text-sm font-semibold text-[#142B4A] tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => q + stepSize)}
                      aria-label={t.productDetailPage.increaseQtyLabel}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-r-lg border border-l-0 border-slate-300 bg-[#F7F8FA] text-[#142B4A] hover:bg-slate-200 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Honest Phase 06 / 07 Notice (Zero Fake Price Calculations) */}
          <div className="rounded-xl bg-[#F7F8FA] border border-slate-200 p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-bold text-[#142B4A]">
                {t.productDetailPage.pricingNoticeTitle}
              </div>
              <p className="text-slate-600 leading-relaxed">
                {t.productDetailPage.pricingNoticeBody}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                variant="outline"
                onClick={() => setCartNoticeVisible(true)}
                className="w-full"
              >
                {t.productDetailPage.addToCartDisabledCta}
              </Button>
              <Link
                to={`/request-quote${product ? `?category=${encodeURIComponent(product.categorySlug)}` : ''}`}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors"
              >
                <span>{t.productDetailPage.requestQuoteCta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {cartNoticeVisible && (
              <p className="text-xs text-[#142B4A] bg-[#FFF4E8] border border-[#F28C28]/40 rounded-lg p-3">
                {t.productDetailPage.addToCartNotice}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Specifications & Artwork Guidelines */}
      {product && (product.specifications.length > 0 || guidelines) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {product.specifications.length > 0 && (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#142B4A]">
                {t.productDetailPage.specificationsHeading}
              </h2>
              <dl className="divide-y divide-slate-100 text-sm">
                {product.specifications.map((spec) => (
                  <div key={spec.key} className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500 font-medium">
                      {language === 'bn' ? spec.labelBn : spec.labelEn}
                    </dt>
                    <dd className="text-[#142B4A] font-semibold text-right">
                      {language === 'bn' ? spec.valueBn : spec.valueEn}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {guidelines && (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-[#F28C28]" />
                <h2 className="text-lg font-bold text-[#142B4A]">
                  {t.productDetailPage.guidelinesHeading}
                </h2>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {guidelines}
              </p>
              <Link
                to="/artwork-guidelines"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97714] hover:underline"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t.nav.artworkGuidelines}</span>
              </Link>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
