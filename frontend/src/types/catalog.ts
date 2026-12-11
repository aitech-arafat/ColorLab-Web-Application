export type PricingMode = 'calculated' | 'manual_quote' | 'hybrid';

export type RuleOperator = 'equals' | 'not_equals' | 'in';
export type RuleAction = 'show' | 'hide' | 'require' | 'restrict_values' | 'exclude_values';

export interface PublicCategory {
  id: string;
  parentId?: string | null;
  slug: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  imagePath?: string | null;
  iconName?: string | null;
  sortOrder: number;
  isFeatured?: boolean;
  showInNav?: boolean;
  showInHome?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  activeProductCount: number;
}

export interface PublicProductSummary {
  id: string;
  sku: string;
  slug: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  subcategorySlug?: string | null;
  subcategoryNameEn?: string | null;
  subcategoryNameBn?: string | null;
  productType?: string;
  name: string;
  shortDescription: string;
  pricingMode: PricingMode;
  startingPrice?: {
    displayType: 'starting_from' | 'base_unit' | 'configured' | 'manual_quote';
    amount: number | null;
    currency: 'BDT';
  };
  minimumQuantity: number;
  maximumQuantity?: number | null;
  quantityIncrement?: number;
  allowCustomQuantity: boolean;
  supportsSingleSide: boolean;
  supportsDoubleSide: boolean;
  requiresArtwork: boolean;
  designServiceAvailable?: boolean;
  isUrgentEligible?: boolean;
  estimatedDeliveryTextEn?: string | null;
  estimatedDeliveryTextBn?: string | null;
  isFeatured: boolean;
  primaryImagePath: string | null;
  primaryThumbnailPath?: string | null;
  primaryImageAlt: string | null;
}

export interface ProductOptionValue {
  id: string;
  code: string;
  labelEn: string;
  labelBn: string;
  isDefault: boolean;
}

export interface ProductOptionGroup {
  id: string;
  code: string;
  nameEn: string;
  nameBn: string;
  inputType: string;
  isRequired: boolean;
  defaultValue?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  helpTextEn?: string | null;
  helpTextBn?: string | null;
  values: ProductOptionValue[];
}

export interface PublicOptionRule {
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

export interface PublicQuantityPreset {
  id?: number;
  quantityValue: number;
  labelEn: string | null;
  labelBn: string | null;
  isDefault: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface PublicProductVariant {
  id: string;
  variantSku: string;
  titleEn: string;
  titleBn: string;
  attributes: Record<string, string>;
  imageId: string | null;
  minimumQuantity: number | null;
}

export interface ProductSpecification {
  group?: string;
  key: string;
  labelEn: string;
  labelBn: string;
  valueEn: string;
  valueBn: string;
}

export interface ProductImageItem {
  id: string;
  imagePath: string;
  thumbnailPath?: string | null;
  altTextEn: string;
  altTextBn: string;
  widthPx?: number | null;
  heightPx?: number | null;
  isPrimary: boolean;
}

export interface PublicProductDetail {
  id: string;
  sku: string;
  slug: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  subcategorySlug?: string | null;
  subcategoryNameEn?: string | null;
  subcategoryNameBn?: string | null;
  productType?: string;
  tags?: string[];
  pricingMode: PricingMode;
  minimumQuantity: number;
  maximumQuantity?: number | null;
  quantityIncrement?: number;
  allowCustomQuantity: boolean;
  supportsSingleSide: boolean;
  supportsDoubleSide: boolean;
  requiresArtwork: boolean;
  designServiceAvailable?: boolean;
  isUrgentEligible?: boolean;
  estimatedProductionHours?: number | null;
  estimatedDeliveryTextEn?: string | null;
  estimatedDeliveryTextBn?: string | null;
  materialSpecNotes?: string | null;
  artworkSpecNotes?: string | null;
  isFeatured: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  seoKeywords?: string | null;
  canonicalUrl?: string | null;
  socialImagePath?: string | null;
  nameEn: string;
  shortDescriptionEn: string;
  descriptionEn: string;
  printingGuidelinesEn: string;
  nameBn: string;
  shortDescriptionBn: string;
  descriptionBn: string;
  printingGuidelinesBn: string;
  images: ProductImageItem[];
  options: ProductOptionGroup[];
  optionRules?: PublicOptionRule[];
  quantityPresets?: PublicQuantityPreset[];
  specifications: ProductSpecification[];
  variants?: PublicProductVariant[];
}

export interface PublicCategoriesResponse {
  success: boolean;
  data: {
    items: PublicCategory[];
    catalogReady: boolean;
    databaseStatus: string;
  };
}

export interface PublicCategoryDetailResponse {
  success: boolean;
  data: {
    category: PublicCategory | null;
    subcategories: PublicCategory[];
    catalogReady: boolean;
    databaseStatus: string;
  };
}

export interface PublicProductsResponse {
  success: boolean;
  data: {
    items: PublicProductSummary[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
    catalogReady: boolean;
    databaseStatus: string;
  };
}

export interface PublicProductDetailResponse {
  success: boolean;
  data: {
    product: PublicProductDetail | null;
    relatedProducts?: PublicProductSummary[];
    catalogReady: boolean;
    databaseStatus: string;
  };
}

export interface ConfigurationValidationResponse {
  success: boolean;
  data: {
    valid: boolean;
    quantity: number;
    errors: {
      field: string;
      code: string;
      messageEn: string;
      messageBn: string;
    }[];
    normalizedSpecSummary: {
      optionCode: string;
      optionNameEn: string;
      optionNameBn: string;
      valueDisplayEn: string;
      valueDisplayBn: string;
    }[];
    pricingStatus: 'pending_phase_06';
  };
}
