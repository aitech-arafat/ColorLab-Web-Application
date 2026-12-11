import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Clock,
  FileCheck2,
  Info,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useCart } from '../../app/CartContext';
import { useLanguage } from '../../app/LanguageContext';
import { CategoryVisual } from '../../components/CategoryVisual';
import { SeoHead } from '../../components/SeoHead';
import { ProductCard } from '../../components/catalog/ProductCard';
import { Button, SkeletonBox, StateNotice } from '../../components/ui/Primitives';
import { STUDIO_MEDIA } from '../../config/categories';
import { artworkApi } from '../../services/artworkApi';
import {
  fetchPublicProductBySlug,
  validatePublicProductConfiguration,
} from '../../services/publicApi';
import { calculatePublicProductPrice } from '../../services/pricingApi';
import type {
  ArtworkChoiceMode,
  ReusableArtworkFileItem,
  TempUploadResult,
} from '../../types/artwork';
import type {
  ConfigurationValidationResponse,
  PublicProductDetail,
  PublicProductSummary,
} from '../../types/catalog';
import type { PublicPriceCalculationResult } from '../../types/pricing';
import {
  evaluateClientOptionStates,
  type ClientOptionSelections,
} from '../../utils/productRules';

export function ProductDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const editCartItemIdRaw = searchParams.get('editCartItem');
  const editCartItemId = editCartItemIdRaw ? Number(editCartItemIdRaw) : null;
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const { cart, addItem, updateItem, setDrawerOpen } = useCart();

  const [product, setProduct] = useState<PublicProductDetail | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<PublicProductSummary[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<ClientOptionSelections>({});
  const [selectedSide, setSelectedSide] = useState<'single' | 'double'>('double');
  const [quantity, setQuantity] = useState<number>(100);
  const [isUrgent, setIsUrgent] = useState(false);
  const [includeDesignService, setIncludeDesignService] = useState(false);
  const [artworkChoice, setArtworkChoice] = useState<ArtworkChoiceMode>('upload_later');
  const [tempUploads, setTempUploads] = useState<TempUploadResult[]>([]);
  const [uploadingTemp, setUploadingTemp] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [designBriefNotes, setDesignBriefNotes] = useState('');
  const [reusableFiles, setReusableFiles] = useState<ReusableArtworkFileItem[]>([]);
  const [reusedSourceFileId, setReusedSourceFileId] = useState<number | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  const [cartAdding, setCartAdding] = useState(false);
  const [cartFeedback, setCartFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [validatingConfig, setValidatingConfig] = useState(false);
  const [validationResult, setValidationResult] = useState<ConfigurationValidationResponse['data'] | null>(
    null,
  );
  const [calculatingPrice, setCalculatingPrice] = useState(false);
  const [priceResult, setPriceResult] = useState<PublicPriceCalculationResult | null>(null);
  const calcSeqRef = useRef(0);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setNotFound(false);
    setSelectedImageIdx(0);
    setValidationResult(null);

    fetchPublicProductBySlug(slug, controller.signal)
      .then((res) => {
        setCatalogReady(res.data.catalogReady);
        setProduct(res.data.product);
        setRelatedProducts(res.data.relatedProducts ?? []);
        if (res.data.product) {
          const defaultPreset = res.data.product.quantityPresets?.find((p) => p.isDefault);
          setQuantity(
            defaultPreset?.quantityValue ?? Math.max(1, res.data.product.minimumQuantity || 1),
          );
          const initialOpts: ClientOptionSelections = {};
          for (const opt of res.data.product.options) {
            if (opt.inputType === 'checkbox') {
              const defs = opt.values.filter((v) => v.isDefault).map((v) => v.code);
              if (defs.length > 0) initialOpts[opt.code] = defs;
            } else if (opt.values.length > 0) {
              const def = opt.values.find((v) => v.isDefault) ?? opt.values[0];
              if (def) initialOpts[opt.code] = def.code;
            } else if (opt.defaultValue) {
              initialOpts[opt.code] = opt.defaultValue;
            }
          }
          setSelectedOptions(initialOpts);
          setSelectedSide(res.data.product.supportsDoubleSide ? 'double' : 'single');

          if (editCartItemId) {
            const match = cart.items.find((ci) => ci.id === editCartItemId);
            if (match) {
              setQuantity(match.quantity);
              setSelectedSide(match.sideMode === 'single_side' ? 'single' : 'double');
              setIsUrgent(match.isUrgent);
              setIncludeDesignService(match.includeDesignService);
              if (match.specSnapshot?.selections) {
                setSelectedOptions(match.specSnapshot.selections as ClientOptionSelections);
              }
              if (match.specSnapshot?.artworkChoice) {
                setArtworkChoice(match.specSnapshot.artworkChoice);
              }
              if (match.specSnapshot?.designBriefNotes) {
                setDesignBriefNotes(match.specSnapshot.designBriefNotes);
              }
              if (match.specSnapshot?.reusedSourceFileId) {
                setReusedSourceFileId(match.specSnapshot.reusedSourceFileId);
              }
            }
          }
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
  }, [slug, editCartItemId, cart.items]);

  const optionStates = useMemo(() => {
    if (!product) return {};
    return evaluateClientOptionStates(
      product.options,
      product.optionRules ?? [],
      selectedOptions,
    );
  }, [product, selectedOptions]);

  const handleValidateConfiguration = async () => {
    if (!product) return;
    setValidatingConfig(true);
    try {
      const res = await validatePublicProductConfiguration(product.slug, {
        quantity,
        selections: selectedOptions,
      });
      setValidationResult(res.data);
    } catch {
      setValidationResult(null);
    } finally {
      setValidatingConfig(false);
    }
  };

  useEffect(() => {
    if (!user || !product?.requiresArtwork) {
      setReusableFiles([]);
      return;
    }
    artworkApi
      .listCustomerReusableFiles()
      .then((res) => setReusableFiles(res.items || []))
      .catch(() => setReusableFiles([]));
  }, [user, product?.requiresArtwork]);

  const handleTempFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setUploadingTemp(true);
    setUploadProgress(0);
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      for (const file of Array.from(fileList)) {
        const res = await artworkApi.uploadTempArtworkWithProgress(
          file,
          'print_ready_file',
          undefined,
          (pct) => setUploadProgress(pct),
          controller.signal,
        );
        setTempUploads((prev) => [...prev, res]);
      }
      setArtworkChoice('upload_now');
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setUploadError(err instanceof Error ? err.message : 'Artwork upload failed.');
      }
    } finally {
      setUploadingTemp(false);
      setUploadProgress(0);
      uploadAbortRef.current = null;
    }
  };

  useEffect(() => {
    if (!product || !catalogReady) {
      setPriceResult(null);
      return;
    }

    const seq = ++calcSeqRef.current;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setCalculatingPrice(true);

      const finishingCodes: string[] = [];
      for (const [optKey, val] of Object.entries(selectedOptions)) {
        if (optKey.includes('finish') || optKey.includes('lamination') || optKey.includes('binding')) {
          if (Array.isArray(val)) finishingCodes.push(...val);
          else if (typeof val === 'string' && val) finishingCodes.push(val);
        }
      }

      calculatePublicProductPrice(
        {
          productSlug: product.slug,
          quantity,
          sideMode: selectedSide === 'double' ? 'double_side' : 'single_side',
          finishingOptionCodes: finishingCodes,
          isUrgent,
          includeDesignService,
          selections: selectedOptions,
        },
        controller.signal,
      )
        .then((res) => {
          if (calcSeqRef.current === seq) {
            setPriceResult(res);
          }
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (calcSeqRef.current === seq) {
            setPriceResult(null);
          }
        })
        .finally(() => {
          if (calcSeqRef.current === seq) {
            setCalculatingPrice(false);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    product,
    catalogReady,
    quantity,
    selectedSide,
    selectedOptions,
    isUrgent,
    includeDesignService,
  ]);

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
  const maxQty = product?.maximumQuantity ?? null;
  const stepSize = Math.max(1, product?.quantityIncrement ?? (minQty >= 50 ? 50 : minQty >= 10 ? 10 : 1));
  const activeImage = product?.images?.[selectedImageIdx] ?? product?.images?.[0];
  const deliveryText = product
    ? language === 'bn'
      ? product.estimatedDeliveryTextBn || product.estimatedDeliveryTextEn
      : product.estimatedDeliveryTextEn || product.estimatedDeliveryTextBn
    : null;

  const productJsonLd = product
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: displayName,
        sku: product.sku,
        description: displayDescription,
        category: language === 'bn' ? product.categoryNameBn : product.categoryNameEn,
      }
    : undefined;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      <SeoHead
        title={product?.seoTitle || displayName}
        description={product?.seoDescription || displayDescription}
        jsonLd={productJsonLd}
      />

      <div className="text-xs font-medium text-slate-500 flex items-center gap-2 min-w-0">
        <Link to="/" className="hover:text-[#142B4A] shrink-0">
          {t.nav.home}
        </Link>
        <span>/</span>
        <Link to="/products" className="hover:text-[#142B4A] shrink-0">
          {t.productDetailPage.breadcrumbProducts}
        </Link>
        {product && (
          <>
            <span>/</span>
            <Link
              to={`/categories/${encodeURIComponent(product.categorySlug)}`}
              className="hover:text-[#142B4A] shrink-0"
            >
              {language === 'bn' ? product.categoryNameBn : product.categoryNameEn}
            </Link>
          </>
        )}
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
                alt={language === 'bn' ? activeImage.altTextBn : activeImage.altTextEn}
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
              {product.images.slice(0, 8).map((img, idx) => {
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
                      src={img.thumbnailPath || img.imagePath}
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
              <div className="text-xs font-semibold text-[#D97714] uppercase tracking-wider flex flex-wrap items-center gap-2">
                <span>{language === 'bn' ? product.categoryNameBn : product.categoryNameEn}</span>
                {product.subcategoryNameEn && (
                  <span>
                    / {language === 'bn' ? product.subcategoryNameBn : product.subcategoryNameEn}
                  </span>
                )}
                <span>·</span>
                <span className="font-mono text-slate-500">
                  {t.productDetailPage.skuLabel}: {product.sku}
                </span>
              </div>
            )}
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142B4A] tracking-tight">
              {displayName}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {displayDescription}
            </p>
            {(deliveryText || product?.isUrgentEligible) && (
              <div className="flex flex-wrap gap-2 pt-2">
                {deliveryText && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-xs font-medium text-[#142B4A]">
                    <Clock className="w-3.5 h-3.5 text-[#F28C28]" />
                    <span>{deliveryText}</span>
                  </span>
                )}
                {product?.isUrgentEligible && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-xs font-semibold text-amber-800">
                    <Zap className="w-3.5 h-3.5 text-[#F28C28]" />
                    <span>{language === 'bn' ? 'জরুরি প্রোডাকশন সুবিধা' : 'Urgent Turnaround Eligible'}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Print Rules Meta */}
          {product && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3">
                <div className="text-slate-500">{t.productDetailPage.minimumOrderLabel}</div>
                <div className="font-bold text-[#142B4A] mt-0.5 tabular-nums">
                  {product.minimumQuantity}
                  {product.maximumQuantity ? ` – ${product.maximumQuantity}` : '+'}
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

            {product && product.options.length > 0 && (
              <div className="space-y-4">
                {product.options.map((group) => {
                  const state = optionStates[group.code] ?? {
                    visible: true,
                    required: group.isRequired,
                    allowedValueCodes: null,
                    excludedValueCodes: [],
                  };
                  if (!state.visible) return null;

                  const visibleValues = group.values.filter((v) => {
                    if (state.allowedValueCodes && !state.allowedValueCodes.includes(v.code)) {
                      return false;
                    }
                    if (state.excludedValueCodes.includes(v.code)) {
                      return false;
                    }
                    return true;
                  });

                  const currentVal = selectedOptions[group.code];

                  return (
                    <div key={group.id} className="space-y-1.5">
                      <label className="block text-sm font-semibold text-[#142B4A]">
                        {language === 'bn' ? group.nameBn : group.nameEn}
                        {state.required && <span className="text-[#D97714] ml-1">*</span>}
                      </label>

                      {group.inputType === 'radio' || group.inputType === 'color' ? (
                        <div className="flex flex-wrap gap-2">
                          {visibleValues.map((val) => {
                            const active = currentVal === val.code;
                            return (
                              <button
                                key={val.id}
                                type="button"
                                onClick={() => {
                                  setValidationResult(null);
                                  setSelectedOptions((prev) => ({ ...prev, [group.code]: val.code }));
                                }}
                                className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-[#142B4A] border-[#142B4A] text-white'
                                    : 'bg-white border-slate-300 text-[#142B4A] hover:border-[#F28C28]'
                                }`}
                              >
                                {language === 'bn' ? val.labelBn : val.labelEn}
                              </button>
                            );
                          })}
                        </div>
                      ) : group.inputType === 'checkbox' ? (
                        <div className="flex flex-wrap gap-3">
                          {visibleValues.map((val) => {
                            const list = Array.isArray(currentVal) ? currentVal : [];
                            const checked = list.includes(val.code);
                            return (
                              <label
                                key={val.id}
                                className="inline-flex items-center gap-2 text-xs font-medium text-[#142B4A] cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    setValidationResult(null);
                                    const next = e.target.checked
                                      ? [...list, val.code]
                                      : list.filter((c) => c !== val.code);
                                    setSelectedOptions((prev) => ({ ...prev, [group.code]: next }));
                                  }}
                                />
                                <span>{language === 'bn' ? val.labelBn : val.labelEn}</span>
                              </label>
                            );
                          })}
                        </div>
                      ) : group.inputType === 'number' || group.inputType === 'quantity' ? (
                        <input
                          type="number"
                          min={group.minValue ?? undefined}
                          max={group.maxValue ?? undefined}
                          value={typeof currentVal === 'number' || typeof currentVal === 'string' ? currentVal : ''}
                          onChange={(e) => {
                            setValidationResult(null);
                            setSelectedOptions((prev) => ({ ...prev, [group.code]: e.target.value }));
                          }}
                          className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#142B4A]"
                        />
                      ) : group.inputType === 'text' || group.inputType === 'dimension' ? (
                        <input
                          type="text"
                          value={typeof currentVal === 'string' ? currentVal : ''}
                          onChange={(e) => {
                            setValidationResult(null);
                            setSelectedOptions((prev) => ({ ...prev, [group.code]: e.target.value }));
                          }}
                          placeholder={
                            language === 'bn'
                              ? group.helpTextBn || 'মান লিখুন...'
                              : group.helpTextEn || 'Enter dimension or specification...'
                          }
                          className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#142B4A]"
                        />
                      ) : (
                        <select
                          value={typeof currentVal === 'string' ? currentVal : ''}
                          onChange={(e) => {
                            setValidationResult(null);
                            setSelectedOptions((prev) => ({ ...prev, [group.code]: e.target.value }));
                          }}
                          className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#142B4A]"
                        >
                          {visibleValues.map((val) => (
                            <option key={val.id} value={val.code}>
                              {language === 'bn' ? val.labelBn : val.labelEn}
                            </option>
                          ))}
                        </select>
                      )}

                      {(group.helpTextEn || group.helpTextBn) && (
                        <p className="text-[11px] text-slate-500">
                          {language === 'bn' ? group.helpTextBn || group.helpTextEn : group.helpTextEn}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Print Sides & Quantity Controls */}
            <div className="space-y-3 pt-1">
              {product?.quantityPresets && product.quantityPresets.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-600">
                    {language === 'bn' ? 'প্যাকেজ পরিমাণ নির্বাচন' : 'Quick Quantity Packages'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {product.quantityPresets.map((preset) => (
                      <button
                        key={preset.quantityValue}
                        type="button"
                        onClick={() => {
                          setValidationResult(null);
                          setQuantity(preset.quantityValue);
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          quantity === preset.quantityValue
                            ? 'bg-[#142B4A] border-[#142B4A] text-white'
                            : 'bg-white border-slate-300 text-[#142B4A] hover:border-[#F28C28]'
                        }`}
                      >
                        {language === 'bn'
                          ? preset.labelBn || `${preset.quantityValue} পিস`
                          : preset.labelEn || `${preset.quantityValue} pcs`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(!product || product.options.length === 0) && (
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
                )}

                {(!product || product.allowCustomQuantity || !product.quantityPresets?.length) && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      {language === 'bn' ? 'পরিমাণ' : 'Quantity'}
                    </label>
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setValidationResult(null);
                          setQuantity((q) => Math.max(minQty, q - stepSize));
                        }}
                        disabled={quantity <= minQty}
                        aria-label={t.productDetailPage.decreaseQtyLabel}
                        className="w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-l-lg border border-r-0 border-slate-300 bg-[#F7F8FA] text-[#142B4A] hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={minQty}
                        max={maxQty ?? undefined}
                        step={stepSize}
                        value={quantity}
                        onChange={(e) => {
                          setValidationResult(null);
                          const val = Math.max(minQty, Number(e.target.value) || minQty);
                          setQuantity(maxQty ? Math.min(maxQty, val) : val);
                        }}
                        aria-label={language === 'bn' ? 'পরিমাণ' : 'Quantity'}
                        className="w-full min-h-[44px] border border-slate-300 bg-white px-3 py-2 text-center text-sm font-semibold text-[#142B4A] tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setValidationResult(null);
                          setQuantity((q) => (maxQty ? Math.min(maxQty, q + stepSize) : q + stepSize));
                        }}
                        disabled={maxQty !== null && quantity >= maxQty}
                        aria-label={t.productDetailPage.increaseQtyLabel}
                        className="w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-r-lg border border-l-0 border-slate-300 bg-[#F7F8FA] text-[#142B4A] hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {product && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={validatingConfig}
                  onClick={() => void handleValidateConfiguration()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#142B4A] hover:underline cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#F28C28]" />
                  <span>
                    {validatingConfig
                      ? language === 'bn'
                        ? 'কনফিগারেশন যাচাই হচ্ছে...'
                        : 'Validating configuration...'
                      : language === 'bn'
                        ? 'সার্ভার-সাইড স্পেসিফিকেশন যাচাই করুন'
                        : 'Validate Selected Specification'}
                  </span>
                </button>
              </div>
            )}

            {validationResult && (
              <div
                className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                  validationResult.valid
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {validationResult.valid ? (
                  <>
                    <div className="font-semibold">
                      {language === 'bn'
                        ? `নির্বাচিত কনফিগারেশন সঠিক (${validationResult.quantity} পিস)।`
                        : `Configuration verified (${validationResult.quantity} pcs).`}
                    </div>
                    {validationResult.normalizedSpecSummary.length > 0 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {validationResult.normalizedSpecSummary.map((s) => (
                          <span key={s.optionCode}>
                            <strong>{language === 'bn' ? s.optionNameBn : s.optionNameEn}:</strong>{' '}
                            {language === 'bn' ? s.valueDisplayBn : s.valueDisplayEn}
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  validationResult.errors.map((err, i) => (
                    <div key={i}>
                      • {language === 'bn' ? err.messageBn : err.messageEn}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Add-on Urgent / Design Toggles when supported */}
          {product && (product.isUrgentEligible || product.designServiceAvailable) && (
            <div className="flex flex-wrap gap-4 text-xs font-medium text-[#142B4A]">
              {product.isUrgentEligible && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isUrgent}
                    onChange={(e) => setIsUrgent(e.target.checked)}
                  />
                  <span>
                    {language === 'bn' ? 'জরুরি প্রোডাকশন সুবিধা যুক্ত করুন' : 'Urgent Priority Turnaround'}
                  </span>
                </label>
              )}
              {product.designServiceAvailable && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDesignService}
                    onChange={(e) => {
                      setIncludeDesignService(e.target.checked);
                      if (e.target.checked) {
                        setArtworkChoice('design_service');
                      } else if (artworkChoice === 'design_service') {
                        setArtworkChoice('upload_later');
                      }
                    }}
                  />
                  <span>
                    {language === 'bn' ? 'ডিজাইন লেআউট সহায়তা' : 'Include Design Formatting Service'}
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Artwork & Design Method Selector */}
          {product && product.requiresArtwork && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#F28C28]" />
                  <span>
                    {language === 'bn'
                      ? 'আর্টওয়ার্ক ও ডিজাইন জমা পদ্ধতি'
                      : 'Artwork & Design Workflow'}
                  </span>
                </div>
                <Link
                  to="/artwork-guidelines"
                  className="text-[11px] font-semibold text-[#D97714] hover:underline"
                >
                  {language === 'bn' ? 'ফাইল গাইডলাইন' : 'Print File Guidelines'}
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`rounded-lg border p-2.5 cursor-pointer flex items-start gap-2 ${
                    artworkChoice === 'upload_now'
                      ? 'border-[#F28C28] bg-[#FFF4E8]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="artworkChoice"
                    checked={artworkChoice === 'upload_now'}
                    onChange={() => {
                      setArtworkChoice('upload_now');
                      setIncludeDesignService(false);
                    }}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-bold text-[#142B4A]">
                      {language === 'bn' ? 'এখনই প্রিন্ট-রেডি ফাইল দিন' : 'Upload Print-Ready File Now'}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      PDF, AI, PSD, CDR, EPS, TIFF, PNG, JPG, ZIP
                    </div>
                  </div>
                </label>

                <label
                  className={`rounded-lg border p-2.5 cursor-pointer flex items-start gap-2 ${
                    artworkChoice === 'upload_later'
                      ? 'border-[#F28C28] bg-[#FFF4E8]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="artworkChoice"
                    checked={artworkChoice === 'upload_later'}
                    onChange={() => {
                      setArtworkChoice('upload_later');
                      setIncludeDesignService(false);
                    }}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-bold text-[#142B4A]">
                      {language === 'bn' ? 'অর্ডারের পর আপলোড করবো' : 'Submit Artwork After Ordering'}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {language === 'bn' ? 'কাস্টমার পোর্টাল থেকে আপলোড করুন' : 'Upload later via Customer Portal'}
                    </div>
                  </div>
                </label>

                {product.designServiceAvailable && (
                  <label
                    className={`rounded-lg border p-2.5 cursor-pointer flex items-start gap-2 ${
                      artworkChoice === 'design_service'
                        ? 'border-[#F28C28] bg-[#FFF4E8]'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="artworkChoice"
                      checked={artworkChoice === 'design_service'}
                      onChange={() => {
                        setArtworkChoice('design_service');
                        setIncludeDesignService(true);
                      }}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {language === 'bn'
                          ? 'ColorLab ডিজাইন সার্ভিস অনুরোধ'
                          : 'Request ColorLab Design Service'}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {language === 'bn'
                          ? 'আমাদের ডিজাইনার আপনার জন্য লেআউট তৈরি করবেন'
                          : 'Our designers create & proof your print layout'}
                      </div>
                    </div>
                  </label>
                )}

                {user && reusableFiles.length > 0 && (
                  <label
                    className={`rounded-lg border p-2.5 cursor-pointer flex items-start gap-2 ${
                      artworkChoice === 'artwork_reuse'
                        ? 'border-[#F28C28] bg-[#FFF4E8]'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="artworkChoice"
                      checked={artworkChoice === 'artwork_reuse'}
                      onChange={() => {
                        setArtworkChoice('artwork_reuse');
                        setIncludeDesignService(false);
                        if (!reusedSourceFileId && reusableFiles[0]) {
                          setReusedSourceFileId(reusableFiles[0].fileId);
                        }
                      }}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {language === 'bn'
                          ? 'পূর্বের অনুমোদিত আর্টওয়ার্ক পুনঃব্যবহার'
                          : 'Reuse Previous Approved Artwork'}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {reusableFiles.length}{' '}
                        {language === 'bn' ? 'টি অনুমোদিত ফাইল পাওয়া গেছে' : 'verified files available'}
                      </div>
                    </div>
                  </label>
                )}
              </div>

              {artworkChoice === 'upload_now' && (
                <div className="rounded-lg bg-[#F7F8FA] border border-dashed border-slate-300 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {language === 'bn' ? 'আর্টওয়ার্ক ফাইল বাছুন' : 'Choose Artwork File(s)'}
                      </span>
                      <input
                        type="file"
                        className="sr-only"
                        multiple
                        accept=".pdf,.ai,.eps,.psd,.cdr,.tif,.tiff,.jpg,.jpeg,.png,.webp,.svg,.zip"
                        onChange={(e) => void handleTempFileUpload(e.target.files)}
                      />
                    </label>
                    {uploadingTemp && (
                      <button
                        type="button"
                        onClick={() => uploadAbortRef.current?.abort()}
                        className="text-red-700 font-semibold hover:underline cursor-pointer"
                      >
                        {language === 'bn' ? 'বাতিল' : 'Cancel Upload'}
                      </button>
                    )}
                  </div>

                  {uploadingTemp && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-medium text-[#142B4A]">
                        <span>{language === 'bn' ? 'যাচাই ও আপলোড হচ্ছে...' : 'Validating & Uploading...'}</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-[#F28C28] transition-all"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {uploadError && (
                    <div className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700">
                      {uploadError}
                    </div>
                  )}

                  {tempUploads.length > 0 && (
                    <ul className="space-y-1.5">
                      {tempUploads.map((u) => (
                        <li
                          key={u.uploadUuid}
                          className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-emerald-900"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{u.originalFilename}</div>
                            {u.warnings.length > 0 && (
                              <div className="text-[11px] text-amber-800">{u.warnings[0]}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${u.originalFilename}`}
                            onClick={() =>
                              setTempUploads((prev) =>
                                prev.filter((item) => item.uploadUuid !== u.uploadUuid),
                              )
                            }
                            className="p-1 text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {artworkChoice === 'design_service' && (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700">
                    {language === 'bn'
                      ? 'ডিজাইনের প্রাথমিক নির্দেশনা (টেক্সট, রঙ বা থিম)'
                      : 'Design Brief Summary (Text, Colors & Layout Notes)'}
                  </label>
                  <textarea
                    rows={2}
                    value={designBriefNotes}
                    onChange={(e) => setDesignBriefNotes(e.target.value)}
                    placeholder={
                      language === 'bn'
                        ? 'কোম্পানির নাম, ফোন নম্বর, রঙ ও পছন্দের লেআউট লিখুন (অর্ডারের পর সম্পূর্ণ ব্রিফ ও রেফারেন্স লোগো দিতে পারবেন)...'
                        : 'Mention text, phone numbers, preferred colors, or theme (full brief & logo upload also available after order)...'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              {artworkChoice === 'artwork_reuse' && reusableFiles.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700">
                    {language === 'bn' ? 'পূর্বের অনুমোদিত ফাইল নির্বাচন করুন' : 'Select Approved Artwork File'}
                  </label>
                  <select
                    value={reusedSourceFileId ?? ''}
                    onChange={(e) =>
                      setReusedSourceFileId(e.target.value ? Number(e.target.value) : null)
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    {reusableFiles.map((rf) => (
                      <option key={rf.fileId} value={rf.fileId}>
                        {rf.originalFilename} ({rf.orderNumber} ·{' '}
                        {language === 'bn' ? rf.productNameBn : rf.productNameEn})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Live Dynamic Price Estimator Panel */}
          <div className="rounded-xl bg-[#F7F8FA] border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#142B4A]">
                <Calculator className="w-4 h-4 text-[#F28C28]" />
                <span>{t.productDetailPage.pricingNoticeTitle}</span>
              </div>
              {calculatingPrice && (
                <span className="text-[11px] font-medium text-[#D97714]">
                  {language === 'bn' ? 'হিসাব হচ্ছে...' : 'Calculating...'}
                </span>
              )}
            </div>

            {priceResult?.status === 'calculated' ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-baseline justify-between border-b border-slate-200 pb-2.5">
                  <div>
                    <div className="text-slate-500">
                      {language === 'bn' ? 'আনুমানিক মোট মূল্য' : 'Estimated Total'}
                    </div>
                    <div className="text-2xl font-bold text-[#142B4A] tabular-nums">
                      ৳{priceResult.estimatedTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">
                      {language === 'bn' ? 'ইউনিট প্রতি' : 'Unit Rate'}
                    </div>
                    <div className="font-bold text-[#142B4A] tabular-nums">
                      ৳{priceResult.unitPrice.toFixed(2)}
                    </div>
                  </div>
                </div>

                <div className="space-y-1 text-slate-600">
                  {priceResult.publicBreakdown.map((line) => (
                    <div key={line.key} className="flex justify-between">
                      <span>{language === 'bn' ? line.labelBn : line.labelEn}</span>
                      <span className="tabular-nums font-medium">৳{line.amount.toFixed(2)}</span>
                    </div>
                  ))}
                  {priceResult.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>{language === 'bn' ? 'মূল্যছাড়' : 'Automatic Discount'}</span>
                      <span className="tabular-nums">-৳{priceResult.discountAmount.toFixed(2)}</span>
                    </div>
                  )}
                  {priceResult.taxAmount > 0 && (
                    <div className="flex justify-between">
                      <span>
                        {priceResult.taxCode || 'Tax'} ({priceResult.taxRatePercent}%
                        {priceResult.isTaxInclusive ? ' incl.' : ''})
                      </span>
                      <span className="tabular-nums">৳{priceResult.taxAmount.toFixed(2)}</span>
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-slate-500 pt-1">
                  {language === 'bn' ? 'মূল্যের মেয়াদ' : 'Valid until'}:{' '}
                  {new Date(priceResult.priceValidUntil).toLocaleString()}
                </div>
              </div>
            ) : priceResult?.status === 'manual_quote_required' ? (
              <div className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                <Info className="w-4 h-4 text-[#D97714] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    {language === 'bn' ? 'কাস্টম কোটেশন প্রয়োজন' : 'Custom Quotation Required'}
                  </div>
                  <p>
                    {language === 'bn'
                      ? priceResult.reasonMessageBn
                      : priceResult.reasonMessageEn}
                  </p>
                </div>
              </div>
            ) : priceResult?.status === 'pricing_unavailable' ? (
              <div className="flex items-start gap-2.5 text-xs text-slate-700">
                <Info className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
                <p>
                  {language === 'bn'
                    ? priceResult.reasonMessageBn
                    : priceResult.reasonMessageEn}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.productDetailPage.pricingNoticeBody}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                variant="primary"
                disabled={
                  cartAdding ||
                  !product ||
                  !catalogReady ||
                  product.pricingMode === 'manual_quote' ||
                  priceResult?.status === 'manual_quote_required'
                }
                onClick={async () => {
                  if (!product) return;
                  setCartFeedback(null);
                  setCartAdding(true);
                  const finishingCodes: string[] = [];
                  for (const [optKey, val] of Object.entries(selectedOptions)) {
                    if (
                      optKey.includes('finish') ||
                      optKey.includes('lamination') ||
                      optKey.includes('binding')
                    ) {
                      if (Array.isArray(val)) finishingCodes.push(...val);
                      else if (typeof val === 'string' && val) finishingCodes.push(val);
                    }
                  }
                  try {
                    if (editCartItemId) {
                      await updateItem(editCartItemId, {
                        quantity,
                        sideMode: selectedSide === 'double' ? 'double_side' : 'single_side',
                        finishingOptionCodes: finishingCodes,
                        isUrgent,
                        includeDesignService,
                        selections: selectedOptions,
                        artworkChoice,
                        tempUploadUuids:
                          artworkChoice === 'upload_now' && tempUploads.length > 0
                            ? tempUploads.map((u) => u.uploadUuid)
                            : undefined,
                        designBriefNotes:
                          artworkChoice === 'design_service' && designBriefNotes.trim()
                            ? designBriefNotes.trim()
                            : null,
                        reusedSourceFileId:
                          artworkChoice === 'artwork_reuse' ? reusedSourceFileId : null,
                      });
                      navigate('/cart');
                    } else {
                      await addItem({
                        productSlug: product.slug,
                        productId: Number(product.id),
                        quantity,
                        sideMode: selectedSide === 'double' ? 'double_side' : 'single_side',
                        finishingOptionCodes: finishingCodes,
                        isUrgent,
                        includeDesignService,
                        selections: selectedOptions,
                        artworkChoice,
                        tempUploadUuids:
                          artworkChoice === 'upload_now' && tempUploads.length > 0
                            ? tempUploads.map((u) => u.uploadUuid)
                            : undefined,
                        designBriefNotes:
                          artworkChoice === 'design_service' && designBriefNotes.trim()
                            ? designBriefNotes.trim()
                            : null,
                        reusedSourceFileId:
                          artworkChoice === 'artwork_reuse' ? reusedSourceFileId : null,
                      });
                      setCartFeedback({
                        tone: 'success',
                        text:
                          language === 'bn'
                            ? 'পণ্যটি আপনার কার্টে যোগ করা হয়েছে।'
                            : 'Configured item added to your shopping cart.',
                      });
                      setDrawerOpen(true);
                    }
                  } catch (err) {
                    setCartFeedback({
                      tone: 'error',
                      text:
                        err instanceof Error
                          ? err.message
                          : language === 'bn'
                            ? 'কার্টে যোগ করা যায়নি।'
                            : 'Could not add configured item to cart.',
                    });
                  } finally {
                    setCartAdding(false);
                  }
                }}
                className="w-full"
              >
                <ShoppingBag className="w-4 h-4 mr-2" />
                {cartAdding
                  ? language === 'bn'
                    ? 'যোগ হচ্ছে...'
                    : 'Saving...'
                  : editCartItemId
                    ? language === 'bn'
                      ? 'কার্ট আইটেম আপডেট করুন'
                      : 'Update Cart Item'
                    : language === 'bn'
                      ? 'কার্টে যোগ করুন'
                      : 'Add to Cart'}
              </Button>
              <Link
                to={`/request-quote${
                  product
                    ? `?category=${encodeURIComponent(product.categorySlug)}&product=${encodeURIComponent(product.slug)}&qty=${quantity}`
                    : ''
                }`}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border-2 border-[#142B4A] hover:bg-[#142B4A] hover:text-white text-[#142B4A] text-sm font-semibold transition-colors"
              >
                <span>{t.productDetailPage.requestQuoteCta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {cartFeedback && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
                  cartFeedback.tone === 'error'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <span>{cartFeedback.text}</span>
                {cartFeedback.tone === 'success' && (
                  <Link to="/cart" className="font-bold underline shrink-0">
                    {language === 'bn' ? 'কার্ট দেখুন →' : 'View Cart →'}
                  </Link>
                )}
              </div>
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
              {product.artworkSpecNotes && (
                <p className="text-xs text-[#142B4A] bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  {product.artworkSpecNotes}
                </p>
              )}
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

      {/* Available Variants */}
      {product && product.variants && product.variants.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#142B4A]">
            {language === 'bn' ? 'প্রস্তুত ভ্যারিয়েন্ট সমূহ' : 'Standard Product Configurations'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {product.variants.map((variant) => (
              <div
                key={variant.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-1.5 text-xs"
              >
                <div className="font-mono text-[11px] text-slate-500">{variant.variantSku}</div>
                <div className="font-bold text-[#142B4A] text-sm">
                  {language === 'bn' ? variant.titleBn : variant.titleEn}
                </div>
                <div className="text-slate-600">
                  {Object.entries(variant.attributes)
                    .map(([k, val]) => `${k}: ${val}`)
                    .join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="space-y-5 pt-4 border-t border-slate-200">
          <h2 className="text-xl font-bold text-[#142B4A]">
            {language === 'bn' ? 'সম্পর্কিত প্রিন্টিং পণ্য' : 'Related Printing Products'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
