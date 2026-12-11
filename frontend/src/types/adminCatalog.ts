export type ProductStatus = 'draft' | 'active' | 'inactive' | 'archived';

export type ProductType =
  | 'standard_print'
  | 'custom_print'
  | 'packaging'
  | 'publication'
  | 'large_format'
  | 'merchandise'
  | 'document';

export type PricingMode = 'calculated' | 'manual_quote' | 'hybrid';

export type OptionInputType =
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'dimension'
  | 'number'
  | 'text'
  | 'quantity'
  | 'color';

export type SpecGroup =
  | 'dimensions'
  | 'paper_material'
  | 'printing'
  | 'finishing'
  | 'artwork'
  | 'packaging'
  | 'general';

export type RuleOperator = 'equals' | 'not_equals' | 'in';
export type RuleAction = 'show' | 'hide' | 'require' | 'restrict_values' | 'exclude_values';

export interface AdminCategoryRecord {
  id: number;
  parentId: number | null;
  parentSlug: string | null;
  parentNameEn: string | null;
  parentNameBn: string | null;
  slug: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  imagePath: string | null;
  iconName: string | null;
  sortOrder: number;
  isFeatured: boolean;
  showInNav: boolean;
  showInHome: boolean;
  isActive: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  productCount: number;
  activeProductCount: number;
  childCount: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AdminCategoryTreeNode extends AdminCategoryRecord {
  children: AdminCategoryTreeNode[];
}

export interface AdminProductSummary {
  id: number;
  sku: string;
  slug: string;
  categoryId: number;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  subcategoryId: number | null;
  subcategoryNameEn: string | null;
  subcategoryNameBn: string | null;
  productType: ProductType;
  pricingMode: PricingMode;
  basePrice: string | null;
  status: ProductStatus;
  isFeatured: boolean;
  displayOrder: number;
  minimumQuantity: number;
  maximumQuantity: number | null;
  quantityIncrement: number;
  requiresArtwork: boolean;
  isUrgentEligible: boolean;
  nameEn: string;
  nameBn: string;
  shortDescriptionEn: string;
  shortDescriptionBn: string;
  primaryImagePath: string | null;
  thumbnailPath: string | null;
  optionCount: number;
  variantCount: number;
  version: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ProductImageDetail {
  id: number;
  productId: number;
  imagePath: string;
  thumbnailPath: string | null;
  altTextEn: string | null;
  altTextBn: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  widthPx: number | null;
  heightPx: number | null;
  isPrimary: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface ProductOptionValueDraft {
  id?: number;
  valueCode: string;
  labelEn: string;
  labelBn: string;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  pricingFactorCode: string | null;
  paperTypeId: number | null;
  finishingOptionId: number | null;
}

export interface ProductOptionDraft {
  id?: number;
  optionCode: string;
  nameEn: string;
  nameBn: string;
  inputType: OptionInputType;
  isRequired: boolean;
  isActive: boolean;
  isCustomerVisible: boolean;
  isInternalOnly: boolean;
  defaultValue: string | null;
  minValue: number | null;
  maxValue: number | null;
  helpTextEn: string | null;
  helpTextBn: string | null;
  sortOrder: number;
  values: ProductOptionValueDraft[];
}

export interface ProductOptionRuleDraft {
  id?: number;
  sourceOptionCode: string;
  operator: RuleOperator;
  triggerValues: string[];
  targetOptionCode: string;
  ruleAction: RuleAction;
  allowedValues: string[] | null;
  errorMessageEn: string | null;
  errorMessageBn: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface ProductSpecDraft {
  id?: number;
  specGroup: SpecGroup;
  specKey: string;
  specLabelEn: string;
  specLabelBn: string;
  specValueEn: string;
  specValueBn: string;
  unitId: number | null;
  isCustomerVisible: boolean;
  sortOrder: number;
}

export interface ProductMaterialLinkDraft {
  id?: number;
  paperTypeId: number | null;
  finishingOptionId: number | null;
  machineId: number | null;
  supportedGsm: number[] | null;
  isDefault: boolean;
  notes: string | null;
}

export interface ProductQuantityPresetDraft {
  id?: number;
  quantityValue: number;
  labelEn: string | null;
  labelBn: string | null;
  isDefault: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductVariantDetail {
  id: number;
  productId: number;
  variantSku: string;
  titleEn: string;
  titleBn: string;
  attributes: Record<string, string>;
  combinationHash: string;
  imageId: number | null;
  minimumQuantity: number | null;
  pricingReferenceCode: string | null;
  inventoryItemId: number | null;
  isActive: boolean;
  status: 'active' | 'inactive' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductDetail {
  id: number;
  categoryId: number;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  categoryIsActive: boolean;
  subcategoryId: number | null;
  subcategorySlug: string | null;
  subcategoryNameEn: string | null;
  subcategoryNameBn: string | null;
  sku: string;
  slug: string;
  productType: ProductType;
  tags: string[];
  pricingMode: PricingMode;
  basePrice: string | null;
  taxRateId: number | null;
  isDiscountEligible: boolean;
  minimumQuantity: number;
  maximumQuantity: number | null;
  quantityIncrement: number;
  unitId: number | null;
  allowCustomQuantity: boolean;
  supportsSingleSide: boolean;
  supportsDoubleSide: boolean;
  requiresArtwork: boolean;
  designServiceAvailable: boolean;
  isUrgentEligible: boolean;
  estimatedProductionHours: number | null;
  estimatedDeliveryTextEn: string | null;
  estimatedDeliveryTextBn: string | null;
  defaultMachineId: number | null;
  productionWorkflowCode: string | null;
  materialSpecNotes: string | null;
  artworkSpecNotes: string | null;
  productionNotes: string | null;
  internalAdminNotes: string | null;
  isFeatured: boolean;
  displayOrder: number;
  status: ProductStatus;
  seoTitle: string | null;
  seoDescription: string | null;
  seoKeywords: string | null;
  canonicalUrl: string | null;
  socialImagePath: string | null;
  isSearchVisible: boolean;
  version: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  nameEn: string;
  shortDescriptionEn: string;
  descriptionEn: string;
  printingGuidelinesEn: string;
  nameBn: string;
  shortDescriptionBn: string;
  descriptionBn: string;
  printingGuidelinesBn: string;
  images: ProductImageDetail[];
  specifications: ProductSpecDraft[];
  options: ProductOptionDraft[];
  optionRules: ProductOptionRuleDraft[];
  materialLinks: ProductMaterialLinkDraft[];
  quantityPresets: ProductQuantityPresetDraft[];
  variants: ProductVariantDetail[];
}

export interface PublishReadinessResult {
  ready: boolean;
  issues: string[];
}

export interface CatalogReferencesPayload {
  paperTypes: { id: number; code: string; nameEn: string; nameBn: string }[];
  finishingOptions: { id: number; code: string; category: string; nameEn: string; nameBn: string }[];
  specificationTemplates: {
    id: number;
    specKey: string;
    specGroup: SpecGroup;
    labelEn: string;
    labelBn: string;
    placeholderEn: string | null;
    placeholderBn: string | null;
    unitId: number | null;
  }[];
  measurementUnits: { id: number; code: string; nameEn: string; nameBn: string; symbol: string }[];
  printingMachines: { id: number; code: string; name: string; machineType: string }[];
  taxRates: { id: number; code: string; name: string; ratePercent: string }[];
}
