export type PricingMode = 'calculated' | 'manual_quote' | 'hybrid';

export interface PublicCategory {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  sortOrder: number;
  activeProductCount: number;
}

export interface PublicProductSummary {
  id: string;
  sku: string;
  slug: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  name: string;
  shortDescription: string;
  pricingMode: PricingMode;
  minimumQuantity: number;
  allowCustomQuantity: boolean;
  supportsSingleSide: boolean;
  supportsDoubleSide: boolean;
  requiresArtwork: boolean;
  isFeatured: boolean;
  primaryImagePath: string | null;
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
  values: ProductOptionValue[];
}

export interface ProductSpecification {
  key: string;
  labelEn: string;
  labelBn: string;
  valueEn: string;
  valueBn: string;
}

export interface ProductImageItem {
  id: string;
  imagePath: string;
  altTextEn: string;
  altTextBn: string;
  isPrimary: boolean;
}

export interface PublicProductDetail {
  id: string;
  sku: string;
  slug: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  pricingMode: PricingMode;
  minimumQuantity: number;
  allowCustomQuantity: boolean;
  supportsSingleSide: boolean;
  supportsDoubleSide: boolean;
  requiresArtwork: boolean;
  isFeatured: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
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
  specifications: ProductSpecification[];
}

export interface PublicCategoriesResponse {
  success: boolean;
  data: {
    items: PublicCategory[];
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
    catalogReady: boolean;
    databaseStatus: string;
  };
}
