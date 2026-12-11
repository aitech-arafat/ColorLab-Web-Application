import type {
  ConfigurationValidationResponse,
  PublicCategoriesResponse,
  PublicCategoryDetailResponse,
  PublicProductDetailResponse,
  PublicProductsResponse,
} from '../types/catalog';
import type { Language } from '../types/system';

const API_BASE = '/api/v1/public';

export interface ProductQueryParams {
  q?: string;
  category?: string;
  subcategory?: string;
  productType?: string;
  featured?: boolean;
  sort?: 'newest' | 'display_order' | 'name_asc' | 'name_desc';
  lang?: Language;
  page?: number;
  limit?: number;
  signal?: AbortSignal;
}

export async function fetchPublicCategories(
  signal?: AbortSignal,
): Promise<PublicCategoriesResponse> {
  const response = await fetch(`${API_BASE}/categories`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Unable to load categories (HTTP ${response.status}).`);
  }

  return (await response.json()) as PublicCategoriesResponse;
}

export async function fetchPublicCategoryBySlug(
  slug: string,
  signal?: AbortSignal,
): Promise<PublicCategoryDetailResponse> {
  const response = await fetch(`${API_BASE}/categories/${encodeURIComponent(slug)}`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (response.status === 404) {
    throw new Error('CATEGORY_NOT_FOUND');
  }

  if (!response.ok) {
    throw new Error(`Unable to load category (HTTP ${response.status}).`);
  }

  return (await response.json()) as PublicCategoryDetailResponse;
}

export async function fetchPublicProducts(
  params: ProductQueryParams = {},
): Promise<PublicProductsResponse> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.category) search.set('category', params.category);
  if (params.subcategory) search.set('subcategory', params.subcategory);
  if (params.productType && params.productType !== 'all') {
    search.set('productType', params.productType);
  }
  if (params.featured) search.set('featured', '1');
  if (params.sort) search.set('sort', params.sort);
  if (params.lang) search.set('lang', params.lang);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));

  const qs = search.toString();
  const response = await fetch(`${API_BASE}/products${qs ? `?${qs}` : ''}`, {
    headers: { Accept: 'application/json' },
    signal: params.signal,
  });

  if (!response.ok) {
    throw new Error(`Unable to load products (HTTP ${response.status}).`);
  }

  return (await response.json()) as PublicProductsResponse;
}

export async function fetchPublicProductBySlug(
  slug: string,
  signal?: AbortSignal,
): Promise<PublicProductDetailResponse> {
  const response = await fetch(`${API_BASE}/products/${encodeURIComponent(slug)}`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (response.status === 404) {
    throw new Error('PRODUCT_NOT_FOUND');
  }

  if (!response.ok) {
    throw new Error(`Unable to load product details (HTTP ${response.status}).`);
  }

  return (await response.json()) as PublicProductDetailResponse;
}

export async function validatePublicProductConfiguration(
  slug: string,
  body: {
    quantity: number;
    selections: Record<string, string | number | boolean | string[]>;
  },
): Promise<ConfigurationValidationResponse> {
  const response = await fetch(
    `${API_BASE}/products/${encodeURIComponent(slug)}/validate-configuration`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    },
  );

  const json = (await response.json().catch(() => null)) as ConfigurationValidationResponse | null;
  if (!json?.data) {
    throw new Error(`Unable to validate configuration (HTTP ${response.status}).`);
  }
  return json;
}
