import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Send,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { adminCatalogApi } from '../../services/adminCatalogApi';
import { ApiClientError } from '../../services/authApi';
import type {
  AdminCategoryRecord,
  AdminProductDetail,
  CatalogReferencesPayload,
  OptionInputType,
  PricingMode,
  ProductMaterialLinkDraft,
  ProductOptionDraft,
  ProductOptionRuleDraft,
  ProductQuantityPresetDraft,
  ProductSpecDraft,
  ProductType,
  ProductVariantDetail,
  PublishReadinessResult,
  RuleAction,
  RuleOperator,
  SpecGroup,
} from '../../types/adminCatalog';

interface ProductEditorViewProps {
  mode: 'create' | 'edit';
  initialProduct: AdminProductDetail | null;
  initialReadiness: PublishReadinessResult | null;
  categories: AdminCategoryRecord[];
  references: CatalogReferencesPayload;
  onBack: () => void;
  onReloadProduct: (id: number) => Promise<void>;
}

type EditorTabKey =
  | 'basic'
  | 'categories'
  | 'images'
  | 'specifications'
  | 'options'
  | 'variants'
  | 'quantity'
  | 'pricing'
  | 'artwork'
  | 'production'
  | 'seo'
  | 'lifecycle';

const EDITOR_TABS: { key: EditorTabKey; en: string; bn: string }[] = [
  { key: 'basic', en: '1. Basic Info', bn: '১. মূল তথ্য' },
  { key: 'categories', en: '2. Categories', bn: '২. ক্যাটাগরি' },
  { key: 'images', en: '3. Images', bn: '৩. ছবিসমূহ' },
  { key: 'specifications', en: '4. Print Specs', bn: '৪. প্রিন্ট স্পেকস' },
  { key: 'options', en: '5. Options & Rules', bn: '৫. অপশন ও শর্ত' },
  { key: 'variants', en: '6. Variants', bn: '৬. ভ্যারিয়েন্ট' },
  { key: 'quantity', en: '7. Quantity', bn: '৭. পরিমাণ' },
  { key: 'pricing', en: '8. Pricing', bn: '৮. মূল্য কাঠামো' },
  { key: 'artwork', en: '9. Artwork', bn: '৯. আর্টওয়ার্ক' },
  { key: 'production', en: '10. Production', bn: '১০. প্রোডাকশন' },
  { key: 'seo', en: '11. SEO', bn: '১১. এসইও' },
  { key: 'lifecycle', en: '12. Publish', bn: '১২. প্রকাশনা' },
];

function slugifyProduct(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

function codeify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export function ProductEditorView({
  mode,
  initialProduct,
  initialReadiness,
  categories,
  references,
  onBack,
  onReloadProduct,
}: ProductEditorViewProps) {
  const { language } = useLanguage();
  const { hasPermission } = useAuth();

  const canPublish = hasPermission('products.publish');
  const canDelete = hasPermission('products.delete');
  const canRestore = hasPermission('products.restore');
  const canManageImages = hasPermission('products.manage_images');
  const canManageSpecs = hasPermission('products.manage_specifications');
  const canManageOptions = hasPermission('products.manage_options');
  const canManageVariants = hasPermission('products.manage_variants');

  const [activeTab, setActiveTab] = useState<EditorTabKey>('basic');
  const [isDirty, setIsDirty] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(initialProduct));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Core Form State
  const [nameEn, setNameEn] = useState(initialProduct?.nameEn ?? '');
  const [nameBn, setNameBn] = useState(initialProduct?.nameBn ?? '');
  const [shortDescriptionEn, setShortDescriptionEn] = useState(initialProduct?.shortDescriptionEn ?? '');
  const [shortDescriptionBn, setShortDescriptionBn] = useState(initialProduct?.shortDescriptionBn ?? '');
  const [descriptionEn, setDescriptionEn] = useState(initialProduct?.descriptionEn ?? '');
  const [descriptionBn, setDescriptionBn] = useState(initialProduct?.descriptionBn ?? '');
  const [printingGuidelinesEn, setPrintingGuidelinesEn] = useState(initialProduct?.printingGuidelinesEn ?? '');
  const [printingGuidelinesBn, setPrintingGuidelinesBn] = useState(initialProduct?.printingGuidelinesBn ?? '');

  const [sku, setSku] = useState(initialProduct?.sku ?? '');
  const [slug, setSlug] = useState(initialProduct?.slug ?? '');
  const [productType, setProductType] = useState<ProductType>(initialProduct?.productType ?? 'standard_print');
  const [tagsText, setTagsText] = useState((initialProduct?.tags ?? []).join(', '));
  const [isFeatured, setIsFeatured] = useState(initialProduct?.isFeatured ?? false);
  const [displayOrder, setDisplayOrder] = useState(initialProduct?.displayOrder ?? 0);

  const activeParentCategories = useMemo(
    () => categories.filter((c) => !c.deletedAt && !c.parentId),
    [categories],
  );
  const [categoryId, setCategoryId] = useState<number>(
    initialProduct?.categoryId ?? activeParentCategories[0]?.id ?? 0,
  );
  const subcategoryOptions = useMemo(
    () => categories.filter((c) => !c.deletedAt && c.parentId === categoryId),
    [categories, categoryId],
  );
  const [subcategoryId, setSubcategoryId] = useState<number | null>(initialProduct?.subcategoryId ?? null);

  // Quantity & Pricing
  const [minimumQuantity, setMinimumQuantity] = useState(initialProduct?.minimumQuantity ?? 100);
  const [maximumQuantity, setMaximumQuantity] = useState<string>(
    initialProduct?.maximumQuantity !== null && initialProduct?.maximumQuantity !== undefined
      ? String(initialProduct.maximumQuantity)
      : '',
  );
  const [quantityIncrement, setQuantityIncrement] = useState(initialProduct?.quantityIncrement ?? 1);
  const [unitId, setUnitId] = useState<number | null>(initialProduct?.unitId ?? null);
  const [allowCustomQuantity, setAllowCustomQuantity] = useState(initialProduct?.allowCustomQuantity ?? true);
  const [quantityPresets, setQuantityPresets] = useState<ProductQuantityPresetDraft[]>(
    initialProduct?.quantityPresets ?? [],
  );

  const [pricingMode, setPricingMode] = useState<PricingMode>(initialProduct?.pricingMode ?? 'calculated');
  const [basePrice, setBasePrice] = useState(initialProduct?.basePrice ?? '');
  const [taxRateId, setTaxRateId] = useState<number | null>(initialProduct?.taxRateId ?? null);
  const [isDiscountEligible, setIsDiscountEligible] = useState(initialProduct?.isDiscountEligible ?? true);

  // Artwork & Production
  const [supportsSingleSide, setSupportsSingleSide] = useState(initialProduct?.supportsSingleSide ?? true);
  const [supportsDoubleSide, setSupportsDoubleSide] = useState(initialProduct?.supportsDoubleSide ?? true);
  const [requiresArtwork, setRequiresArtwork] = useState(initialProduct?.requiresArtwork ?? true);
  const [designServiceAvailable, setDesignServiceAvailable] = useState(
    initialProduct?.designServiceAvailable ?? true,
  );
  const [isUrgentEligible, setIsUrgentEligible] = useState(initialProduct?.isUrgentEligible ?? false);
  const [estimatedProductionHours, setEstimatedProductionHours] = useState<string>(
    initialProduct?.estimatedProductionHours !== null && initialProduct?.estimatedProductionHours !== undefined
      ? String(initialProduct.estimatedProductionHours)
      : '',
  );
  const [estimatedDeliveryTextEn, setEstimatedDeliveryTextEn] = useState(
    initialProduct?.estimatedDeliveryTextEn ?? '',
  );
  const [estimatedDeliveryTextBn, setEstimatedDeliveryTextBn] = useState(
    initialProduct?.estimatedDeliveryTextBn ?? '',
  );
  const [defaultMachineId, setDefaultMachineId] = useState<number | null>(
    initialProduct?.defaultMachineId ?? null,
  );
  const [productionWorkflowCode, setProductionWorkflowCode] = useState(
    initialProduct?.productionWorkflowCode ?? '',
  );
  const [materialSpecNotes, setMaterialSpecNotes] = useState(initialProduct?.materialSpecNotes ?? '');
  const [artworkSpecNotes, setArtworkSpecNotes] = useState(initialProduct?.artworkSpecNotes ?? '');
  const [productionNotes, setProductionNotes] = useState(initialProduct?.productionNotes ?? '');
  const [internalAdminNotes, setInternalAdminNotes] = useState(initialProduct?.internalAdminNotes ?? '');
  const [materialLinks, setMaterialLinks] = useState<ProductMaterialLinkDraft[]>(
    initialProduct?.materialLinks ?? [],
  );

  // SEO
  const [seoTitle, setSeoTitle] = useState(initialProduct?.seoTitle ?? '');
  const [seoDescription, setSeoDescription] = useState(initialProduct?.seoDescription ?? '');
  const [seoKeywords, setSeoKeywords] = useState(initialProduct?.seoKeywords ?? '');
  const [canonicalUrl, setCanonicalUrl] = useState(initialProduct?.canonicalUrl ?? '');
  const [isSearchVisible, setIsSearchVisible] = useState(initialProduct?.isSearchVisible ?? true);

  // Sub-resources (Specifications, Options & Rules, Variants)
  const [specs, setSpecs] = useState<ProductSpecDraft[]>(initialProduct?.specifications ?? []);
  const [options, setOptions] = useState<ProductOptionDraft[]>(initialProduct?.options ?? []);
  const [optionRules, setOptionRules] = useState<ProductOptionRuleDraft[]>(
    initialProduct?.optionRules ?? [],
  );

  // Image Upload State
  const [uploadAltEn, setUploadAltEn] = useState('');
  const [uploadAltBn, setUploadAltBn] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  // Manual Variant Form & Selective Pair Generator
  const [newVariantSku, setNewVariantSku] = useState('');
  const [newVariantTitleEn, setNewVariantTitleEn] = useState('');
  const [newVariantTitleBn, setNewVariantTitleBn] = useState('');
  const [newVariantAttrsText, setNewVariantAttrsText] = useState('size=Standard, paper=300gsm');
  const [genOptA, setGenOptA] = useState('');
  const [genOptB, setGenOptB] = useState('');
  const [genValuesA, setGenValuesA] = useState<string[]>([]);
  const [genValuesB, setGenValuesB] = useState<string[]>([]);

  // Orphan cleanup preview
  const [orphanCount, setOrphanCount] = useState<number | null>(null);

  const markDirty = () => setIsDirty(true);

  const handleBackClick = () => {
    if (
      isDirty &&
      !window.confirm(
        language === 'en'
          ? 'You have unsaved product changes. Leave without saving?'
          : 'আপনার অসংরক্ষিত পরিবর্তন রয়েছে। সংরক্ষণ না করে ফিরে যেতে চান?',
      )
    ) {
      return;
    }
    onBack();
  };

  const buildCorePayload = () => ({
    categoryId,
    subcategoryId,
    sku: sku.trim(),
    slug: slug.trim() || slugifyProduct(nameEn),
    productType,
    tags: tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    pricingMode,
    basePrice: basePrice.trim() || null,
    taxRateId,
    isDiscountEligible,
    minimumQuantity: Number(minimumQuantity) || 1,
    maximumQuantity: maximumQuantity.trim() ? Number(maximumQuantity) : null,
    quantityIncrement: Number(quantityIncrement) || 1,
    unitId,
    allowCustomQuantity,
    supportsSingleSide,
    supportsDoubleSide,
    requiresArtwork,
    designServiceAvailable,
    isUrgentEligible,
    estimatedProductionHours: estimatedProductionHours.trim()
      ? Number(estimatedProductionHours)
      : null,
    estimatedDeliveryTextEn: estimatedDeliveryTextEn.trim() || null,
    estimatedDeliveryTextBn: estimatedDeliveryTextBn.trim() || null,
    defaultMachineId,
    productionWorkflowCode: productionWorkflowCode.trim() || null,
    materialSpecNotes: materialSpecNotes.trim() || null,
    artworkSpecNotes: artworkSpecNotes.trim() || null,
    productionNotes: productionNotes.trim() || null,
    internalAdminNotes: internalAdminNotes.trim() || null,
    isFeatured,
    displayOrder: Number(displayOrder) || 0,
    seoTitle: seoTitle.trim() || null,
    seoDescription: seoDescription.trim() || null,
    seoKeywords: seoKeywords.trim() || null,
    canonicalUrl: canonicalUrl.trim() || null,
    isSearchVisible,
    nameEn: nameEn.trim(),
    shortDescriptionEn: shortDescriptionEn.trim(),
    descriptionEn: descriptionEn.trim(),
    printingGuidelinesEn: printingGuidelinesEn.trim(),
    nameBn: nameBn.trim(),
    shortDescriptionBn: shortDescriptionBn.trim(),
    descriptionBn: descriptionBn.trim(),
    printingGuidelinesBn: printingGuidelinesBn.trim(),
    quantityPresets,
    materialLinks,
  });

  const handleSaveCore = async () => {
    setSaving(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      if (mode === 'create' || !initialProduct) {
        const res = await adminCatalogApi.createProduct({
          ...buildCorePayload(),
          status: 'draft',
        });
        setIsDirty(false);
        setActionMsg(
          language === 'en'
            ? `Created draft product "${res.product.nameEn}". You can now add images, specs, options, and variants.`
            : `"${res.product.nameBn}" ড্রাফট পণ্য তৈরি হয়েছে।`,
        );
        await onReloadProduct(res.product.id);
      } else {
        await adminCatalogApi.updateProduct(initialProduct.id, {
          ...buildCorePayload(),
          expectedVersion: initialProduct.version,
        });
        setIsDirty(false);
        setActionMsg(
          language === 'en' ? 'Product details saved.' : 'পণ্যের তথ্য সংরক্ষণ করা হয়েছে।',
        );
        await onReloadProduct(initialProduct.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycleAction = async (action: 'publish' | 'unpublish' | 'archive' | 'restore') => {
    if (!initialProduct) return;
    setSaving(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      if (action === 'publish') {
        await adminCatalogApi.publishProduct(initialProduct.id);
        setActionMsg(language === 'en' ? 'Product published to storefront.' : 'পণ্যটি স্টোরফ্রন্টে প্রকাশিত হয়েছে।');
      } else if (action === 'unpublish') {
        await adminCatalogApi.unpublishProduct(initialProduct.id);
        setActionMsg(language === 'en' ? 'Product unpublished.' : 'পণ্যটি অপ্রকাশিত করা হয়েছে।');
      } else if (action === 'archive') {
        await adminCatalogApi.archiveProduct(initialProduct.id);
        onBack();
        return;
      } else {
        await adminCatalogApi.restoreProduct(initialProduct.id);
        setActionMsg(language === 'en' ? 'Product restored to draft.' : 'পণ্যটি ড্রাফটে পুনরুদ্ধার হয়েছে।');
      }
      await onReloadProduct(initialProduct.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Lifecycle action failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !initialProduct) return;
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      await adminCatalogApi.uploadProductImage(initialProduct.id, file, {
        altTextEn: uploadAltEn.trim() || initialProduct.nameEn,
        altTextBn: uploadAltBn.trim() || initialProduct.nameBn,
        isPrimary: initialProduct.images.length === 0,
      });
      setUploadAltEn('');
      setUploadAltBn('');
      await onReloadProduct(initialProduct.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSaveSpecs = async () => {
    if (!initialProduct) return;
    setSaving(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      await adminCatalogApi.putSpecifications(initialProduct.id, specs);
      setActionMsg(
        language === 'en' ? 'Printing specifications saved.' : 'প্রিন্টিং স্পেসিফিকেশন সংরক্ষণ হয়েছে।',
      );
      await onReloadProduct(initialProduct.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to save specifications.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOptionsAndRules = async () => {
    if (!initialProduct) return;
    setSaving(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      await adminCatalogApi.putOptionsAndRules(initialProduct.id, options, optionRules);
      setActionMsg(
        language === 'en'
          ? 'Dynamic options and conditional rules saved.'
          : 'ডায়নামিক অপশন ও শর্তাবলি সংরক্ষণ করা হয়েছে।',
      );
      await onReloadProduct(initialProduct.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to save options & rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateManualVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!initialProduct) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const attributes: Record<string, string> = {};
      for (const pair of newVariantAttrsText.split(',')) {
        const [k, v] = pair.split('=').map((p) => p?.trim());
        if (k && v) attributes[k] = v;
      }
      if (Object.keys(attributes).length === 0) {
        throw new Error('Provide at least one attribute pair such as size=A4, paper=120gsm.');
      }
      await adminCatalogApi.createVariant(initialProduct.id, {
        variantSku: newVariantSku.trim(),
        titleEn: newVariantTitleEn.trim(),
        titleBn: newVariantTitleBn.trim(),
        attributes,
      });
      setNewVariantSku('');
      setNewVariantTitleEn('');
      setNewVariantTitleBn('');
      await onReloadProduct(initialProduct.id);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to create variant.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateSelectedVariants = async () => {
    if (!initialProduct) return;
    const optA = options.find((o) => o.optionCode === genOptA);
    const optB = options.find((o) => o.optionCode === genOptB);
    if (!optA || genValuesA.length === 0) {
      setErrorMsg('Select a primary option and at least one value to generate combinations.');
      return;
    }

    const pickedA = optA.values.filter((v) => genValuesA.includes(v.valueCode));
    const pickedB = optB ? optB.values.filter((v) => genValuesB.includes(v.valueCode)) : [];

    const combinations: {
      variantSku: string;
      titleEn: string;
      titleBn: string;
      attributes: Record<string, string>;
    }[] = [];

    for (const valA of pickedA) {
      if (pickedB.length === 0 || !optB) {
        combinations.push({
          variantSku: `${initialProduct.sku}-${valA.valueCode.toUpperCase()}`.slice(0, 80),
          titleEn: `${initialProduct.nameEn} (${valA.labelEn})`.slice(0, 180),
          titleBn: `${initialProduct.nameBn} (${valA.labelBn})`.slice(0, 180),
          attributes: { [optA.optionCode]: valA.valueCode },
        });
      } else {
        for (const valB of pickedB) {
          combinations.push({
            variantSku: `${initialProduct.sku}-${valA.valueCode.toUpperCase()}-${valB.valueCode.toUpperCase()}`.slice(0, 80),
            titleEn: `${initialProduct.nameEn} (${valA.labelEn} · ${valB.labelEn})`.slice(0, 180),
            titleBn: `${initialProduct.nameBn} (${valA.labelBn} · ${valB.labelBn})`.slice(0, 180),
            attributes: { [optA.optionCode]: valA.valueCode, [optB.optionCode]: valB.valueCode },
          });
        }
      }
    }

    if (combinations.length > 60) {
      setErrorMsg('Please select at most 60 combinations in a single generation batch.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await adminCatalogApi.generateVariants(initialProduct.id, combinations);
      setActionMsg(
        language === 'en'
          ? `Processed ${combinations.length} variant combinations.`
          : `${combinations.length}টি ভ্যারিয়েন্ট কম্বিনেশন প্রক্রিয়াজাত করা হয়েছে।`,
      );
      await onReloadProduct(initialProduct.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to generate variants.');
    } finally {
      setSaving(false);
    }
  };

  const requiresSavedProductNotice = (
    <div className="p-6 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-800 space-y-2">
      <div className="font-semibold">
        {language === 'en'
          ? 'Save Draft Product First'
          : 'প্রথমে ড্রাফট পণ্য সংরক্ষণ করুন'}
      </div>
      <p>
        {language === 'en'
          ? 'Save the product basic details first to generate a database product ID before uploading images or configuring specifications, options, and variants.'
          : 'ছবি আপলোড, স্পেসিফিকেশন, অপশন ও ভ্যারিয়েন্ট যুক্ত করার আগে অনুগ্রহ করে মূল তথ্য দিয়ে ড্রাফট পণ্য সংরক্ষণ করুন।'}
      </p>
      <button
        type="button"
        onClick={() => setActiveTab('basic')}
        className="px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
      >
        {language === 'en' ? 'Go to Basic Info' : 'মূল তথ্যে যান'}
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{language === 'en' ? 'All Products' : 'সব পণ্য'}</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-[#142B4A] truncate">
                {initialProduct
                  ? language === 'en'
                    ? initialProduct.nameEn
                    : initialProduct.nameBn
                  : language === 'en'
                    ? 'New Printing Product'
                    : 'নতুন প্রিন্টিং পণ্য'}
              </h2>
              {initialProduct && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    initialProduct.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : initialProduct.status === 'draft'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {initialProduct.status === 'active'
                    ? language === 'en'
                      ? 'Published'
                      : 'প্রকাশিত'
                    : initialProduct.status}
                </span>
              )}
              {isDirty && (
                <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-700 text-xs font-medium">
                  {language === 'en' ? 'Unsaved edits' : 'অসংরক্ষিত'}
                </span>
              )}
            </div>
            {initialProduct && (
              <p className="text-xs text-slate-500">
                SKU: {initialProduct.sku} · v{initialProduct.version} · /{initialProduct.slug}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {initialProduct?.status === 'active' && (
            <Link
              to={`/products/${initialProduct.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'Storefront Preview' : 'স্টোরফ্রন্ট প্রিভিউ'}</span>
            </Link>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveCore()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4 text-[#F28C28]" />
            <span>
              {saving
                ? language === 'en'
                  ? 'Saving...'
                  : 'সংরক্ষণ হচ্ছে...'
                : initialProduct
                  ? language === 'en'
                    ? 'Save Details'
                    : 'তথ্য সংরক্ষণ'
                  : language === 'en'
                    ? 'Save Draft Product'
                    : 'ড্রাফট সংরক্ষণ'}
            </span>
          </button>

          {initialProduct && canPublish && !initialProduct.deletedAt && (
            initialProduct.status === 'active' ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleLifecycleAction('unpublish')}
                className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold cursor-pointer"
              >
                {language === 'en' ? 'Unpublish' : 'অপ্রকাশ করুন'}
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleLifecycleAction('publish')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{language === 'en' ? 'Publish Product' : 'পণ্য প্রকাশ করুন'}</span>
              </button>
            )
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}
      {actionMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {actionMsg}
        </div>
      )}

      {/* 12-Section Navigation */}
      <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap gap-1.5">
        {EDITOR_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.key
                ? 'bg-[#142B4A] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {language === 'en' ? tab.en : tab.bn}
          </button>
        ))}
      </div>

      {/* Section Content Panel */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        {/* 1. BASIC INFO */}
        {activeTab === 'basic' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-[#142B4A]">
              {language === 'en' ? 'Bilingual Product Identity & Core Metadata' : 'দ্বিভাষিক পণ্যের পরিচিতি'}
            </h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Product Name (English) *
                </label>
                <input
                  type="text"
                  required
                  value={nameEn}
                  onChange={(e) => {
                    markDirty();
                    const v = e.target.value;
                    setNameEn(v);
                    if (!slugTouched) setSlug(slugifyProduct(v));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  পণ্যের নাম (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  value={nameBn}
                  onChange={(e) => {
                    markDirty();
                    setNameBn(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SKU *</label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => {
                    markDirty();
                    setSku(e.target.value);
                  }}
                  placeholder="e.g. CLP-BC-350"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">URL Slug *</label>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    markDirty();
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product Type</label>
                <select
                  value={productType}
                  onChange={(e) => {
                    markDirty();
                    setProductType(e.target.value as ProductType);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="standard_print">Standard Print</option>
                  <option value="custom_print">Custom Print</option>
                  <option value="packaging">Packaging & Box</option>
                  <option value="publication">Book / Publication</option>
                  <option value="large_format">Large Format / Banner</option>
                  <option value="merchandise">Gift & Merchandise</option>
                  <option value="document">Corporate Document</option>
                </select>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Short Description (English)
                </label>
                <textarea
                  rows={2}
                  value={shortDescriptionEn}
                  onChange={(e) => {
                    markDirty();
                    setShortDescriptionEn(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  সংক্ষিপ্ত বিবরণ (বাংলা)
                </label>
                <textarea
                  rows={2}
                  value={shortDescriptionBn}
                  onChange={(e) => {
                    markDirty();
                    setShortDescriptionBn(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Description (English)
                </label>
                <textarea
                  rows={4}
                  value={descriptionEn}
                  onChange={(e) => {
                    markDirty();
                    setDescriptionEn(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  বিস্তারিত বিবরণ (বাংলা)
                </label>
                <textarea
                  rows={4}
                  value={descriptionBn}
                  onChange={(e) => {
                    markDirty();
                    setDescriptionBn(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => {
                    markDirty();
                    setTagsText(e.target.value);
                  }}
                  placeholder="offset, matte, corporate"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Display Order</label>
                <input
                  type="number"
                  value={displayOrder}
                  onChange={(e) => {
                    markDirty();
                    setDisplayOrder(Number(e.target.value) || 0);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => {
                    markDirty();
                    setIsFeatured(e.target.checked);
                  }}
                />
                <span>{language === 'en' ? 'Featured Storefront Product' : 'ফিচার্ড পণ্য'}</span>
              </label>
            </div>
          </div>
        )}

        {/* 2. CATEGORIES */}
        {activeTab === 'categories' && (
          <div className="space-y-4 max-w-2xl">
            <h3 className="text-base font-bold text-[#142B4A]">
              {language === 'en' ? 'Category & Subcategory Assignment' : 'ক্যাটাগরি ও সাবক্যাটাগরি নির্বাচন'}
            </h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Category *
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    markDirty();
                    setCategoryId(Number(e.target.value));
                    setSubcategoryId(null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  {activeParentCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {language === 'en' ? c.nameEn : c.nameBn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subcategory (optional)
                </label>
                <select
                  value={subcategoryId ?? ''}
                  onChange={(e) => {
                    markDirty();
                    setSubcategoryId(e.target.value ? Number(e.target.value) : null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="">— None —</option>
                  {subcategoryOptions.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {language === 'en' ? sub.nameEn : sub.nameBn}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* 3. IMAGES */}
        {activeTab === 'images' &&
          (!initialProduct ? (
            requiresSavedProductNotice
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h3 className="text-base font-bold text-[#142B4A]">
                  {language === 'en' ? 'Product Gallery & Thumbnails' : 'পণ্যের ছবির গ্যালারি'}
                </h3>
                {canManageImages && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={uploadAltEn}
                      onChange={(e) => setUploadAltEn(e.target.value)}
                      placeholder="Alt text EN"
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      value={uploadAltBn}
                      onChange={(e) => setUploadAltBn(e.target.value)}
                      placeholder="Alt text বাংলা"
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingImage
                          ? language === 'en'
                            ? 'Uploading...'
                            : 'আপলোড হচ্ছে...'
                          : language === 'en'
                            ? 'Upload Image'
                            : 'ছবি যুক্ত করুন'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingImage}
                        onChange={(e) => void handleUploadImage(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                )}
              </div>

              {initialProduct.images.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-300 text-center text-sm text-slate-500">
                  <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  {language === 'en'
                    ? 'No product images uploaded yet. Upload verified JPG, PNG, or WebP files.'
                    : 'এখনো কোনো ছবি আপলোড করা হয়নি।'}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {initialProduct.images.map((img) => (
                    <div
                      key={img.id}
                      className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50"
                    >
                      <img
                        src={img.thumbnailPath || img.imagePath}
                        alt={img.altTextEn || initialProduct.nameEn}
                        className="w-full h-44 object-cover bg-white"
                      />
                      <div className="p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>
                            {img.widthPx}×{img.heightPx}px · {img.mimeType}
                          </span>
                          {img.isPrimary && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                              Primary
                            </span>
                          )}
                        </div>
                        {canManageImages && (
                          <div className="flex items-center gap-2 pt-1">
                            {!img.isPrimary && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminCatalogApi.updateProductImage(initialProduct.id, img.id, {
                                    isPrimary: true,
                                  });
                                  await onReloadProduct(initialProduct.id);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-xs font-medium cursor-pointer"
                              >
                                <Star className="w-3 h-3 text-[#F28C28]" />
                                <span>Set Primary</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await adminCatalogApi.deleteProductImage(initialProduct.id, img.id);
                                await onReloadProduct(initialProduct.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 bg-white text-red-700 text-xs font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

        {/* 4. PRINTING SPECIFICATIONS */}
        {activeTab === 'specifications' &&
          (!initialProduct ? (
            requiresSavedProductNotice
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-[#142B4A]">
                  {language === 'en' ? 'Printing Specifications' : 'প্রিন্টিং স্পেসিফিকেশন'}
                </h3>
                {canManageSpecs && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSpecs((prev) => [
                          ...prev,
                          {
                            specGroup: 'general',
                            specKey: `custom_spec_${prev.length + 1}`,
                            specLabelEn: '',
                            specLabelBn: '',
                            specValueEn: '',
                            specValueBn: '',
                            unitId: null,
                            isCustomerVisible: true,
                            sortOrder: prev.length,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Spec Row</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveSpecs()}
                      className="px-4 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Specifications
                    </button>
                  </div>
                )}
              </div>

              {/* Template Quick Add */}
              {canManageSpecs && references.specificationTemplates.length > 0 && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-600">
                    Quick-Add Reusable Printing Specification Definitions:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {references.specificationTemplates.map((tpl) => {
                      const exists = specs.some((s) => s.specKey === tpl.specKey);
                      return (
                        <button
                          key={tpl.specKey}
                          type="button"
                          disabled={exists}
                          onClick={() =>
                            setSpecs((prev) => [
                              ...prev,
                              {
                                specGroup: tpl.specGroup,
                                specKey: tpl.specKey,
                                specLabelEn: tpl.labelEn,
                                specLabelBn: tpl.labelBn,
                                specValueEn: '',
                                specValueBn: '',
                                unitId: tpl.unitId,
                                isCustomerVisible: true,
                                sortOrder: prev.length,
                              },
                            ])
                          }
                          className="px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-[#142B4A] hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                        >
                          + {language === 'en' ? tpl.labelEn : tpl.labelBn}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {specs.map((spec, idx) => (
                  <div
                    key={`${spec.specKey}-${idx}`}
                    className="p-3 rounded-lg border border-slate-200 grid md:grid-cols-6 gap-2 items-center"
                  >
                    <select
                      value={spec.specGroup}
                      onChange={(e) => {
                        const copy = [...specs];
                        copy[idx] = { ...copy[idx], specGroup: e.target.value as SpecGroup };
                        setSpecs(copy);
                      }}
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    >
                      <option value="dimensions">Dimensions</option>
                      <option value="paper_material">Paper/Material</option>
                      <option value="printing">Printing</option>
                      <option value="finishing">Finishing</option>
                      <option value="artwork">Artwork</option>
                      <option value="packaging">Packaging</option>
                      <option value="general">General</option>
                    </select>
                    <input
                      type="text"
                      value={spec.specKey}
                      onChange={(e) => {
                        const copy = [...specs];
                        copy[idx] = { ...copy[idx], specKey: codeify(e.target.value) };
                        setSpecs(copy);
                      }}
                      placeholder="spec_key"
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={spec.specLabelEn}
                      onChange={(e) => {
                        const copy = [...specs];
                        copy[idx] = { ...copy[idx], specLabelEn: e.target.value };
                        setSpecs(copy);
                      }}
                      placeholder="Label EN"
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs"
                    />
                    <input
                      type="text"
                      value={spec.specLabelBn}
                      onChange={(e) => {
                        const copy = [...specs];
                        copy[idx] = { ...copy[idx], specLabelBn: e.target.value };
                        setSpecs(copy);
                      }}
                      placeholder="Label বাংলা"
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={spec.specValueEn}
                        onChange={(e) => {
                          const copy = [...specs];
                          copy[idx] = { ...copy[idx], specValueEn: e.target.value };
                          setSpecs(copy);
                        }}
                        placeholder="Value EN"
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="text"
                        value={spec.specValueBn}
                        onChange={(e) => {
                          const copy = [...specs];
                          copy[idx] = { ...copy[idx], specValueBn: e.target.value };
                          setSpecs(copy);
                        }}
                        placeholder="Value বাংলা"
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <label className="text-[11px] flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={spec.isCustomerVisible}
                          onChange={(e) => {
                            const copy = [...specs];
                            copy[idx] = { ...copy[idx], isCustomerVisible: e.target.checked };
                            setSpecs(copy);
                          }}
                        />
                        <span>Public</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setSpecs(specs.filter((_, i) => i !== idx))}
                        className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

        {/* 5. OPTIONS & CONDITIONAL RULES */}
        {activeTab === 'options' &&
          (!initialProduct ? (
            requiresSavedProductNotice
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-[#142B4A]">
                  {language === 'en'
                    ? 'Dynamic Printing Options, Option Values & Conditional Rules'
                    : 'ডায়নামিক প্রিন্টিং অপশন ও শর্তাবলি'}
                </h3>
                {canManageOptions && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOptions((prev) => [
                          ...prev,
                          {
                            optionCode: `option_${prev.length + 1}`,
                            nameEn: 'New Option',
                            nameBn: 'নতুন অপশন',
                            inputType: 'select',
                            isRequired: true,
                            isActive: true,
                            isCustomerVisible: true,
                            isInternalOnly: false,
                            defaultValue: null,
                            minValue: null,
                            maxValue: null,
                            helpTextEn: null,
                            helpTextBn: null,
                            sortOrder: prev.length,
                            values: [],
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Option Group</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveOptionsAndRules()}
                      className="px-4 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Options & Rules
                    </button>
                  </div>
                )}
              </div>

              {options.map((opt, optIdx) => (
                <div key={optIdx} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/60">
                  <div className="grid md:grid-cols-5 gap-2">
                    <input
                      type="text"
                      value={opt.optionCode}
                      onChange={(e) => {
                        const copy = [...options];
                        copy[optIdx] = { ...copy[optIdx], optionCode: codeify(e.target.value) };
                        setOptions(copy);
                      }}
                      placeholder="option_code"
                      className="px-2.5 py-1.5 border border-slate-300 rounded text-xs font-mono bg-white"
                    />
                    <input
                      type="text"
                      value={opt.nameEn}
                      onChange={(e) => {
                        const copy = [...options];
                        copy[optIdx] = { ...copy[optIdx], nameEn: e.target.value };
                        setOptions(copy);
                      }}
                      placeholder="Option Name EN"
                      className="px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    />
                    <input
                      type="text"
                      value={opt.nameBn}
                      onChange={(e) => {
                        const copy = [...options];
                        copy[optIdx] = { ...copy[optIdx], nameBn: e.target.value };
                        setOptions(copy);
                      }}
                      placeholder="Option Name বাংলা"
                      className="px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    />
                    <select
                      value={opt.inputType}
                      onChange={(e) => {
                        const copy = [...options];
                        copy[optIdx] = {
                          ...copy[optIdx],
                          inputType: e.target.value as OptionInputType,
                        };
                        setOptions(copy);
                      }}
                      className="px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    >
                      <option value="select">Select Dropdown</option>
                      <option value="radio">Radio Cards</option>
                      <option value="checkbox">Checkboxes (Multi)</option>
                      <option value="dimension">Dimension Input</option>
                      <option value="number">Number Input</option>
                      <option value="text">Text Note</option>
                      <option value="quantity">Quantity Step</option>
                      <option value="color">Color Swatch</option>
                    </select>
                    <div className="flex items-center justify-end gap-2">
                      <label className="text-[11px] flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={opt.isRequired}
                          onChange={(e) => {
                            const copy = [...options];
                            copy[optIdx] = { ...copy[optIdx], isRequired: e.target.checked };
                            setOptions(copy);
                          }}
                        />
                        <span>Req</span>
                      </label>
                      <label className="text-[11px] flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={opt.isCustomerVisible}
                          onChange={(e) => {
                            const copy = [...options];
                            copy[optIdx] = { ...copy[optIdx], isCustomerVisible: e.target.checked };
                            setOptions(copy);
                          }}
                        />
                        <span>Public</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setOptions(options.filter((_, i) => i !== optIdx))}
                        className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Values inside Option */}
                  <div className="pl-4 border-l-2 border-[#F28C28]/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">Option Values</span>
                      <button
                        type="button"
                        onClick={() => {
                          const copy = [...options];
                          copy[optIdx] = {
                            ...copy[optIdx],
                            values: [
                              ...copy[optIdx].values,
                              {
                                valueCode: `val_${copy[optIdx].values.length + 1}`,
                                labelEn: '',
                                labelBn: '',
                                isDefault: copy[optIdx].values.length === 0,
                                isActive: true,
                                sortOrder: copy[optIdx].values.length,
                                pricingFactorCode: null,
                                paperTypeId: null,
                                finishingOptionId: null,
                              },
                            ],
                          };
                          setOptions(copy);
                        }}
                        className="text-xs font-semibold text-[#142B4A] hover:underline cursor-pointer"
                      >
                        + Add Value
                      </button>
                    </div>

                    {opt.values.map((val, valIdx) => (
                      <div key={valIdx} className="grid sm:grid-cols-6 gap-2 items-center">
                        <input
                          type="text"
                          value={val.valueCode}
                          onChange={(e) => {
                            const copy = [...options];
                            const vals = [...copy[optIdx].values];
                            vals[valIdx] = { ...vals[valIdx], valueCode: codeify(e.target.value) };
                            copy[optIdx] = { ...copy[optIdx], values: vals };
                            setOptions(copy);
                          }}
                          placeholder="value_code"
                          className="px-2 py-1 border border-slate-300 rounded text-xs font-mono bg-white"
                        />
                        <input
                          type="text"
                          value={val.labelEn}
                          onChange={(e) => {
                            const copy = [...options];
                            const vals = [...copy[optIdx].values];
                            vals[valIdx] = { ...vals[valIdx], labelEn: e.target.value };
                            copy[optIdx] = { ...copy[optIdx], values: vals };
                            setOptions(copy);
                          }}
                          placeholder="Label EN"
                          className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                        />
                        <input
                          type="text"
                          value={val.labelBn}
                          onChange={(e) => {
                            const copy = [...options];
                            const vals = [...copy[optIdx].values];
                            vals[valIdx] = { ...vals[valIdx], labelBn: e.target.value };
                            copy[optIdx] = { ...copy[optIdx], values: vals };
                            setOptions(copy);
                          }}
                          placeholder="Label বাংলা"
                          className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                        />
                        <select
                          value={val.paperTypeId ?? ''}
                          onChange={(e) => {
                            const copy = [...options];
                            const vals = [...copy[optIdx].values];
                            vals[valIdx] = {
                              ...vals[valIdx],
                              paperTypeId: e.target.value ? Number(e.target.value) : null,
                            };
                            copy[optIdx] = { ...copy[optIdx], values: vals };
                            setOptions(copy);
                          }}
                          className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                        >
                          <option value="">Paper ref (opt)</option>
                          {references.paperTypes.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nameEn}
                            </option>
                          ))}
                        </select>
                        <select
                          value={val.finishingOptionId ?? ''}
                          onChange={(e) => {
                            const copy = [...options];
                            const vals = [...copy[optIdx].values];
                            vals[valIdx] = {
                              ...vals[valIdx],
                              finishingOptionId: e.target.value ? Number(e.target.value) : null,
                            };
                            copy[optIdx] = { ...copy[optIdx], values: vals };
                            setOptions(copy);
                          }}
                          className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                        >
                          <option value="">Finish ref (opt)</option>
                          {references.finishingOptions.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.nameEn}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center justify-end gap-2">
                          <label className="text-[11px] flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={val.isDefault}
                              onChange={(e) => {
                                const copy = [...options];
                                const vals = [...copy[optIdx].values];
                                vals[valIdx] = { ...vals[valIdx], isDefault: e.target.checked };
                                copy[optIdx] = { ...copy[optIdx], values: vals };
                                setOptions(copy);
                              }}
                            />
                            <span>Def</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const copy = [...options];
                              copy[optIdx] = {
                                ...copy[optIdx],
                                values: copy[optIdx].values.filter((_, i) => i !== valIdx),
                              };
                              setOptions(copy);
                            }}
                            className="p-1 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Conditional Option Rules Builder */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-[#142B4A]">
                      {language === 'en' ? 'Conditional Option Rules (Structured JSON)' : 'শর্তসাপেক্ষ অপশন নিয়ম'}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {language === 'en'
                        ? 'Enforced both live on the storefront configurator and server-side on validation.'
                        : 'স্টোরফ্রন্ট কনফিগারেটর এবং সার্ভার-সাইড ভ্যালিডেশনে স্বয়ংক্রিয়ভাবে কার্যকর হয়।'}
                    </p>
                  </div>
                  {canManageOptions && options.length >= 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setOptionRules((prev) => [
                          ...prev,
                          {
                            sourceOptionCode: options[0].optionCode,
                            operator: 'equals',
                            triggerValues: [options[0].values[0]?.valueCode || ''],
                            targetOptionCode: options[1].optionCode,
                            ruleAction: 'show',
                            allowedValues: null,
                            errorMessageEn: null,
                            errorMessageBn: null,
                            isActive: true,
                            sortOrder: prev.length,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Rule</span>
                    </button>
                  )}
                </div>

                {optionRules.map((rule, rIdx) => (
                  <div
                    key={rIdx}
                    className="p-3 rounded-lg border border-slate-200 grid md:grid-cols-6 gap-2 items-center"
                  >
                    <select
                      value={rule.sourceOptionCode}
                      onChange={(e) => {
                        const copy = [...optionRules];
                        copy[rIdx] = { ...copy[rIdx], sourceOptionCode: e.target.value };
                        setOptionRules(copy);
                      }}
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    >
                      {options.map((o) => (
                        <option key={o.optionCode} value={o.optionCode}>
                          If: {o.nameEn}
                        </option>
                      ))}
                    </select>
                    <select
                      value={rule.operator}
                      onChange={(e) => {
                        const copy = [...optionRules];
                        copy[rIdx] = { ...copy[rIdx], operator: e.target.value as RuleOperator };
                        setOptionRules(copy);
                      }}
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    >
                      <option value="equals">equals</option>
                      <option value="not_equals">not_equals</option>
                      <option value="in">in list</option>
                    </select>
                    <input
                      type="text"
                      value={rule.triggerValues.join(', ')}
                      onChange={(e) => {
                        const copy = [...optionRules];
                        copy[rIdx] = {
                          ...copy[rIdx],
                          triggerValues: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setOptionRules(copy);
                      }}
                      placeholder="trigger value_code"
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs font-mono"
                    />
                    <select
                      value={rule.ruleAction}
                      onChange={(e) => {
                        const copy = [...optionRules];
                        copy[rIdx] = { ...copy[rIdx], ruleAction: e.target.value as RuleAction };
                        setOptionRules(copy);
                      }}
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    >
                      <option value="show">Show target</option>
                      <option value="hide">Hide target</option>
                      <option value="require">Require target</option>
                      <option value="restrict_values">Allow only values</option>
                      <option value="exclude_values">Exclude values</option>
                    </select>
                    <select
                      value={rule.targetOptionCode}
                      onChange={(e) => {
                        const copy = [...optionRules];
                        copy[rIdx] = { ...copy[rIdx], targetOptionCode: e.target.value };
                        setOptionRules(copy);
                      }}
                      className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                    >
                      {options.map((o) => (
                        <option key={o.optionCode} value={o.optionCode}>
                          Target: {o.nameEn}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1">
                      {(rule.ruleAction === 'restrict_values' ||
                        rule.ruleAction === 'exclude_values') && (
                        <input
                          type="text"
                          value={(rule.allowedValues ?? []).join(', ')}
                          onChange={(e) => {
                            const copy = [...optionRules];
                            copy[rIdx] = {
                              ...copy[rIdx],
                              allowedValues: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            };
                            setOptionRules(copy);
                          }}
                          placeholder="value codes..."
                          className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs font-mono"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setOptionRules(optionRules.filter((_, i) => i !== rIdx))}
                        className="p-1 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

        {/* 6. VARIANTS */}
        {activeTab === 'variants' &&
          (!initialProduct ? (
            requiresSavedProductNotice
          ) : (
            <div className="space-y-6">
              <h3 className="text-base font-bold text-[#142B4A]">
                {language === 'en' ? 'Product Variants & Controlled Combination Generator' : 'ভ্যারিয়েন্ট ব্যবস্থাপনা'}
              </h3>

              {/* Controlled Generator */}
              {canManageVariants && options.length > 0 && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="text-xs font-bold text-[#142B4A]">
                    Selective Combination Generator (Duplicate Combinations Automatically Guarded)
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <select
                        value={genOptA}
                        onChange={(e) => {
                          setGenOptA(e.target.value);
                          setGenValuesA([]);
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white mb-2"
                      >
                        <option value="">Select Primary Option...</option>
                        {options.map((o) => (
                          <option key={o.optionCode} value={o.optionCode}>
                            {o.nameEn}
                          </option>
                        ))}
                      </select>
                      <div className="flex flex-wrap gap-2">
                        {options
                          .find((o) => o.optionCode === genOptA)
                          ?.values.map((v) => (
                            <label key={v.valueCode} className="text-xs flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={genValuesA.includes(v.valueCode)}
                                onChange={(e) =>
                                  setGenValuesA((prev) =>
                                    e.target.checked
                                      ? [...prev, v.valueCode]
                                      : prev.filter((c) => c !== v.valueCode),
                                  )
                                }
                              />
                              <span>{v.labelEn}</span>
                            </label>
                          ))}
                      </div>
                    </div>

                    <div>
                      <select
                        value={genOptB}
                        onChange={(e) => {
                          setGenOptB(e.target.value);
                          setGenValuesB([]);
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white mb-2"
                      >
                        <option value="">Optional Secondary Option...</option>
                        {options
                          .filter((o) => o.optionCode !== genOptA)
                          .map((o) => (
                            <option key={o.optionCode} value={o.optionCode}>
                              {o.nameEn}
                            </option>
                          ))}
                      </select>
                      <div className="flex flex-wrap gap-2">
                        {options
                          .find((o) => o.optionCode === genOptB)
                          ?.values.map((v) => (
                            <label key={v.valueCode} className="text-xs flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={genValuesB.includes(v.valueCode)}
                                onChange={(e) =>
                                  setGenValuesB((prev) =>
                                    e.target.checked
                                      ? [...prev, v.valueCode]
                                      : prev.filter((c) => c !== v.valueCode),
                                  )
                                }
                              />
                              <span>{v.labelEn}</span>
                            </label>
                          ))}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleGenerateSelectedVariants()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#F28C28]" />
                    <span>Generate Selected Variants</span>
                  </button>
                </div>
              )}

              {/* Manual Add Variant */}
              {canManageVariants && (
                <form
                  onSubmit={(e) => void handleCreateManualVariant(e)}
                  className="p-4 rounded-xl border border-slate-200 grid sm:grid-cols-5 gap-2 items-end"
                >
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Variant SKU</label>
                    <input
                      type="text"
                      required
                      value={newVariantSku}
                      onChange={(e) => setNewVariantSku(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title EN</label>
                    <input
                      type="text"
                      required
                      value={newVariantTitleEn}
                      onChange={(e) => setNewVariantTitleEn(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title বাংলা</label>
                    <input
                      type="text"
                      required
                      value={newVariantTitleBn}
                      onChange={(e) => setNewVariantTitleBn(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Attributes (k=v, ...)
                    </label>
                    <input
                      type="text"
                      required
                      value={newVariantAttrsText}
                      onChange={(e) => setNewVariantAttrsText(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
                  >
                    + Add Variant
                  </button>
                </form>
              )}

              {/* Variants Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Variant SKU</th>
                      <th className="px-3 py-2.5">Title</th>
                      <th className="px-3 py-2.5">Attributes</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {initialProduct.variants.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                          No variants defined yet.
                        </td>
                      </tr>
                    ) : (
                      initialProduct.variants.map((v: ProductVariantDetail) => (
                        <tr key={v.id}>
                          <td className="px-3 py-2.5 font-mono font-semibold text-[#142B4A]">
                            {v.variantSku}
                          </td>
                          <td className="px-3 py-2.5">
                            {v.titleEn}
                            <div className="text-slate-500">{v.titleBn}</div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-600">
                            {Object.entries(v.attributes)
                              .map(([k, val]) => `${k}: ${val}`)
                              .join(' · ')}
                          </td>
                          <td className="px-3 py-2.5">{v.status}</td>
                          <td className="px-3 py-2.5 text-right">
                            {canManageVariants && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminCatalogApi.deleteVariant(initialProduct.id, v.id);
                                  await onReloadProduct(initialProduct.id);
                                }}
                                className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

        {/* 7. QUANTITY CONFIGURATION */}
        {activeTab === 'quantity' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-[#142B4A]">
              {language === 'en' ? 'Quantity Bounds, Steps & Package Presets' : 'পরিমাণ সীমা ও প্যাকেজ প্রিসেট'}
            </h3>
            <div className="grid sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Minimum Quantity *
                </label>
                <input
                  type="number"
                  min={1}
                  value={minimumQuantity}
                  onChange={(e) => {
                    markDirty();
                    setMinimumQuantity(Number(e.target.value) || 1);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Maximum Quantity (optional)
                </label>
                <input
                  type="number"
                  value={maximumQuantity}
                  onChange={(e) => {
                    markDirty();
                    setMaximumQuantity(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantity Step / Increment
                </label>
                <input
                  type="number"
                  min={1}
                  value={quantityIncrement}
                  onChange={(e) => {
                    markDirty();
                    setQuantityIncrement(Number(e.target.value) || 1);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
                <select
                  value={unitId ?? ''}
                  onChange={(e) => {
                    markDirty();
                    setUnitId(e.target.value ? Number(e.target.value) : null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="">Default (Pieces)</option>
                  {references.measurementUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nameEn} ({u.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={allowCustomQuantity}
                onChange={(e) => {
                  markDirty();
                  setAllowCustomQuantity(e.target.checked);
                }}
              />
              <span>Allow Custom Customer Quantity Input</span>
            </label>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Predefined Quantity Presets</span>
                <button
                  type="button"
                  onClick={() => {
                    markDirty();
                    setQuantityPresets((prev) => [
                      ...prev,
                      {
                        quantityValue: Math.max(minimumQuantity, (prev.length + 1) * 100),
                        labelEn: '',
                        labelBn: '',
                        isDefault: prev.length === 0,
                        sortOrder: prev.length,
                        isActive: true,
                      },
                    ]);
                  }}
                  className="text-xs font-semibold text-[#142B4A] hover:underline cursor-pointer"
                >
                  + Add Preset Tier
                </button>
              </div>
              {quantityPresets.map((preset, idx) => (
                <div key={idx} className="grid sm:grid-cols-5 gap-2 items-center">
                  <input
                    type="number"
                    min={1}
                    value={preset.quantityValue}
                    onChange={(e) => {
                      markDirty();
                      const copy = [...quantityPresets];
                      copy[idx] = { ...copy[idx], quantityValue: Number(e.target.value) || 1 };
                      setQuantityPresets(copy);
                    }}
                    className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                  />
                  <input
                    type="text"
                    value={preset.labelEn ?? ''}
                    onChange={(e) => {
                      markDirty();
                      const copy = [...quantityPresets];
                      copy[idx] = { ...copy[idx], labelEn: e.target.value || null };
                      setQuantityPresets(copy);
                    }}
                    placeholder="Label EN (e.g. 500 pcs Pack)"
                    className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                  />
                  <input
                    type="text"
                    value={preset.labelBn ?? ''}
                    onChange={(e) => {
                      markDirty();
                      const copy = [...quantityPresets];
                      copy[idx] = { ...copy[idx], labelBn: e.target.value || null };
                      setQuantityPresets(copy);
                    }}
                    placeholder="Label বাংলা"
                    className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                  />
                  <label className="text-xs flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preset.isDefault}
                      onChange={(e) => {
                        markDirty();
                        const copy = [...quantityPresets];
                        copy[idx] = { ...copy[idx], isDefault: e.target.checked };
                        setQuantityPresets(copy);
                      }}
                    />
                    <span>Default</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      markDirty();
                      setQuantityPresets(quantityPresets.filter((_, i) => i !== idx));
                    }}
                    className="p-1 text-red-600 justify-self-end cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 8. PRICING CONFIGURATION */}
        {activeTab === 'pricing' && (
          <div className="space-y-4 max-w-2xl">
            <h3 className="text-base font-bold text-[#142B4A]">
              {language === 'en' ? 'Pricing Mode & Phase 06 Engine Preparation' : 'মূল্য কাঠামো ও ফেজ ০৬ প্রস্তুতি'}
            </h3>
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              {language === 'en'
                ? 'Dynamic sheet wastage, impression rates, plate setup charges, and finishing cost formulas will execute in Phase 06 (Dynamic Pricing Engine). Configure pricing mode, tax linkage, and discount eligibility here.'
                : 'ফেজ ০৬-এ ডায়নামিক প্রিন্টিং প্রাইসিং ইঞ্জিন চালু হবে। এখানে পণ্যের প্রাইসিং মোড, ট্যাক্স লিংক এবং ডিসকাউন্ট যোগ্যতা নির্ধারণ করুন।'}
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pricing Mode</label>
                <select
                  value={pricingMode}
                  onChange={(e) => {
                    markDirty();
                    setPricingMode(e.target.value as PricingMode);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="calculated">Calculated (Dynamic Formula)</option>
                  <option value="manual_quote">Manual Custom Quote</option>
                  <option value="hybrid">Hybrid (Calculator + Quote)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Optional Base Reference (BDT)
                </label>
                <input
                  type="text"
                  value={basePrice}
                  onChange={(e) => {
                    markDirty();
                    setBasePrice(e.target.value);
                  }}
                  placeholder="Optional reference only"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tax Rate Link</label>
                <select
                  value={taxRateId ?? ''}
                  onChange={(e) => {
                    markDirty();
                    setTaxRateId(e.target.value ? Number(e.target.value) : null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="">No Specific Tax Rate</option>
                  {references.taxRates.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name} ({tr.ratePercent}%)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isDiscountEligible}
                onChange={(e) => {
                  markDirty();
                  setIsDiscountEligible(e.target.checked);
                }}
              />
              <span>Eligible for Promo Codes & Volume Discounts</span>
            </label>
          </div>
        )}

        {/* 9. ARTWORK REQUIREMENTS */}
        {activeTab === 'artwork' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-[#142B4A]">
              {language === 'en' ? 'Artwork, Printing Sides & Pre-Press Guidelines' : 'আর্টওয়ার্ক ও প্রিন্টিং নির্দেশিকা'}
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={supportsSingleSide}
                  onChange={(e) => {
                    markDirty();
                    setSupportsSingleSide(e.target.checked);
                  }}
                />
                <span>Supports Single-Sided</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={supportsDoubleSide}
                  onChange={(e) => {
                    markDirty();
                    setSupportsDoubleSide(e.target.checked);
                  }}
                />
                <span>Supports Double-Sided</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={requiresArtwork}
                  onChange={(e) => {
                    markDirty();
                    setRequiresArtwork(e.target.checked);
                  }}
                />
                <span>Customer Artwork Required</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={designServiceAvailable}
                  onChange={(e) => {
                    markDirty();
                    setDesignServiceAvailable(e.target.checked);
                  }}
                />
                <span>In-House Design Service</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Artwork File Spec Notes (Bleed / DPI / Color Mode)
              </label>
              <input
                type="text"
                value={artworkSpecNotes}
                onChange={(e) => {
                  markDirty();
                  setArtworkSpecNotes(e.target.value);
                }}
                placeholder="e.g. CMYK PDF/AI/CDR, 300 DPI, 3mm bleed all around"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Printing Guidelines (English)
                </label>
                <textarea
                  rows={4}
                  value={printingGuidelinesEn}
                  onChange={(e) => {
                    markDirty();
                    setPrintingGuidelinesEn(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  প্রিন্টিং নির্দেশিকা (বাংলা)
                </label>
                <textarea
                  rows={4}
                  value={printingGuidelinesBn}
                  onChange={(e) => {
                    markDirty();
                    setPrintingGuidelinesBn(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* 10. PRODUCTION CONFIG */}
        {activeTab === 'production' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-[#142B4A]">
              {language === 'en' ? 'Production, Machine & Material Linkage' : 'প্রোডাকশন, মেশিন ও মেটেরিয়াল কনফিগারেশন'}
            </h3>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estimated Production Hours
                </label>
                <input
                  type="number"
                  value={estimatedProductionHours}
                  onChange={(e) => {
                    markDirty();
                    setEstimatedProductionHours(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Machine</label>
                <select
                  value={defaultMachineId ?? ''}
                  onChange={(e) => {
                    markDirty();
                    setDefaultMachineId(e.target.value ? Number(e.target.value) : null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="">Not Assigned</option>
                  {references.printingMachines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.machineType})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 pt-6 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isUrgentEligible}
                  onChange={(e) => {
                    markDirty();
                    setIsUrgentEligible(e.target.checked);
                  }}
                />
                <span>Eligible for Urgent Production</span>
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Delivery Text (EN)
                </label>
                <input
                  type="text"
                  value={estimatedDeliveryTextEn}
                  onChange={(e) => {
                    markDirty();
                    setEstimatedDeliveryTextEn(e.target.value);
                  }}
                  placeholder="e.g. Estimated 2–3 working days"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ডেলিভারি সময় তথ্য (বাংলা)
                </label>
                <input
                  type="text"
                  value={estimatedDeliveryTextBn}
                  onChange={(e) => {
                    markDirty();
                    setEstimatedDeliveryTextBn(e.target.value);
                  }}
                  placeholder="যেমন ২–৩ কর্মদিবস"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Workflow Reference Code
                </label>
                <input
                  type="text"
                  value={productionWorkflowCode}
                  onChange={(e) => {
                    markDirty();
                    setProductionWorkflowCode(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Material Specification Summary
                </label>
                <input
                  type="text"
                  value={materialSpecNotes}
                  onChange={(e) => {
                    markDirty();
                    setMaterialSpecNotes(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Internal Production Floor Notes (Hidden from Public)
                </label>
                <textarea
                  rows={3}
                  value={productionNotes}
                  onChange={(e) => {
                    markDirty();
                    setProductionNotes(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Internal Admin Notes (Hidden from Public)
                </label>
                <textarea
                  rows={3}
                  value={internalAdminNotes}
                  onChange={(e) => {
                    markDirty();
                    setInternalAdminNotes(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            {/* Paper & Finishing Material Links */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Linked Paper Types & Finishing Capabilities
                </span>
                <button
                  type="button"
                  onClick={() => {
                    markDirty();
                    setMaterialLinks((prev) => [
                      ...prev,
                      {
                        paperTypeId: references.paperTypes[0]?.id ?? null,
                        finishingOptionId: null,
                        machineId: null,
                        supportedGsm: [120, 300],
                        isDefault: prev.length === 0,
                        notes: null,
                      },
                    ]);
                  }}
                  className="text-xs font-semibold text-[#142B4A] hover:underline cursor-pointer"
                >
                  + Add Material Link
                </button>
              </div>
              {materialLinks.map((link, idx) => (
                <div key={idx} className="grid sm:grid-cols-5 gap-2 items-center">
                  <select
                    value={link.paperTypeId ?? ''}
                    onChange={(e) => {
                      markDirty();
                      const copy = [...materialLinks];
                      copy[idx] = {
                        ...copy[idx],
                        paperTypeId: e.target.value ? Number(e.target.value) : null,
                      };
                      setMaterialLinks(copy);
                    }}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                  >
                    <option value="">Paper Type...</option>
                    {references.paperTypes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameEn}
                      </option>
                    ))}
                  </select>
                  <select
                    value={link.finishingOptionId ?? ''}
                    onChange={(e) => {
                      markDirty();
                      const copy = [...materialLinks];
                      copy[idx] = {
                        ...copy[idx],
                        finishingOptionId: e.target.value ? Number(e.target.value) : null,
                      };
                      setMaterialLinks(copy);
                    }}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                  >
                    <option value="">Finishing Option...</option>
                    {references.finishingOptions.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nameEn}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={(link.supportedGsm ?? []).join(', ')}
                    onChange={(e) => {
                      markDirty();
                      const copy = [...materialLinks];
                      const gsms = e.target.value
                        .split(',')
                        .map((x) => Number(x.trim()))
                        .filter((n) => Number.isFinite(n) && n >= 40);
                      copy[idx] = { ...copy[idx], supportedGsm: gsms.length ? gsms : null };
                      setMaterialLinks(copy);
                    }}
                    placeholder="GSMs: 120, 300"
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs"
                  />
                  <input
                    type="text"
                    value={link.notes ?? ''}
                    onChange={(e) => {
                      markDirty();
                      const copy = [...materialLinks];
                      copy[idx] = { ...copy[idx], notes: e.target.value || null };
                      setMaterialLinks(copy);
                    }}
                    placeholder="Notes"
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      markDirty();
                      setMaterialLinks(materialLinks.filter((_, i) => i !== idx));
                    }}
                    className="p-1 text-red-600 justify-self-end cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 11. SEO */}
        {activeTab === 'seo' && (
          <div className="space-y-4 max-w-2xl">
            <h3 className="text-base font-bold text-[#142B4A]">
              {language === 'en' ? 'Search Engine & Storefront Discovery Settings' : 'এসইও এবং সার্চ সেটিংস'}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SEO Title</label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => {
                  markDirty();
                  setSeoTitle(e.target.value);
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SEO Description</label>
              <textarea
                rows={3}
                value={seoDescription}
                onChange={(e) => {
                  markDirty();
                  setSeoDescription(e.target.value);
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SEO Keywords</label>
                <input
                  type="text"
                  value={seoKeywords}
                  onChange={(e) => {
                    markDirty();
                    setSeoKeywords(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Canonical URL</label>
                <input
                  type="text"
                  value={canonicalUrl}
                  onChange={(e) => {
                    markDirty();
                    setCanonicalUrl(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isSearchVisible}
                onChange={(e) => {
                  markDirty();
                  setIsSearchVisible(e.target.checked);
                }}
              />
              <span>Include in Storefront Search Results</span>
            </label>
          </div>
        )}

        {/* 12. PUBLISHING & LIFECYCLE */}
        {activeTab === 'lifecycle' &&
          (!initialProduct ? (
            requiresSavedProductNotice
          ) : (
            <div className="space-y-5 max-w-2xl">
              <h3 className="text-base font-bold text-[#142B4A]">
                {language === 'en' ? 'Publishing Readiness & Lifecycle Controls' : 'প্রকাশনা ও আর্কাইভ নিয়ন্ত্রণ'}
              </h3>

              {initialReadiness && (
                <div
                  className={`p-4 rounded-xl border ${
                    initialReadiness.ready
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm mb-2">
                    {initialReadiness.ready ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-800">
                          Ready to publish on public storefront.
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-amber-700" />
                        <span className="text-amber-900">
                          Resolve these checks before publishing:
                        </span>
                      </>
                    )}
                  </div>
                  {initialReadiness.issues.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-amber-800 space-y-1">
                      {initialReadiness.issues.map((issue, idx) => (
                        <li key={idx}>{issue}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                {canPublish && !initialProduct.deletedAt && (
                  <>
                    <button
                      type="button"
                      disabled={saving || (initialReadiness ? !initialReadiness.ready : false)}
                      onClick={() => void handleLifecycleAction('publish')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Now</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving || initialProduct.status !== 'active'}
                      onClick={() => void handleLifecycleAction('unpublish')}
                      className="px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Unpublish to Inactive
                    </button>
                  </>
                )}

                {canDelete && !initialProduct.deletedAt && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleLifecycleAction('archive')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Archive Product</span>
                  </button>
                )}

                {canRestore && initialProduct.deletedAt && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleLifecycleAction('restore')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore to Draft</span>
                  </button>
                )}
              </div>

              {canManageImages && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="text-xs font-semibold text-[#142B4A]">
                    cPanel Local Media Maintenance
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminCatalogApi.listOrphanedMedia();
                        setOrphanCount(res.items.length);
                      }}
                      className="px-3 py-1.5 rounded border border-slate-300 bg-white text-xs font-medium cursor-pointer"
                    >
                      Scan Orphaned Media
                    </button>
                    {orphanCount !== null && (
                      <span className="text-xs text-slate-600">
                        {orphanCount} orphaned file(s) found
                      </span>
                    )}
                    {orphanCount !== null && orphanCount > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await adminCatalogApi.cleanupOrphanedMedia();
                          setOrphanCount(0);
                          setActionMsg(
                            `Removed ${res.deletedCount} orphaned media file(s) (${res.freedBytes} bytes).`,
                          );
                        }}
                        className="px-3 py-1.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Clean Up Orphans
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
