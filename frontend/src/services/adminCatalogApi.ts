import { ApiClientError, apiRequest, ensureCsrfToken } from './authApi';
import type {
  AdminCategoryRecord,
  AdminCategoryTreeNode,
  AdminProductDetail,
  AdminProductSummary,
  CatalogReferencesPayload,
  ProductImageDetail,
  ProductOptionDraft,
  ProductOptionRuleDraft,
  ProductSpecDraft,
  ProductVariantDetail,
  PublishReadinessResult,
} from '../types/adminCatalog';

const API_BASE = '/api/v1';

export async function createBrowserThumbnailBlob(
  file: File,
  maxDimension = 360,
): Promise<Blob | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return null;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(16, Math.round(bitmap.width * scale));
    const height = Math.max(16, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.82);
    });
  } catch {
    return null;
  }
}

async function multipartUpload<T>(path: string, formData: FormData): Promise<T> {
  let token = await ensureCsrfToken();
  let response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-CSRF-Token': token,
    },
    body: formData,
  });

  if (response.status === 403) {
    const clone = (await response.clone().json().catch(() => null)) as {
      error?: { code?: string };
    } | null;
    if (clone?.error?.code === 'CSRF_TOKEN_INVALID') {
      token = await ensureCsrfToken(true);
      response = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-CSRF-Token': token,
        },
        body: formData,
      });
    }
  }

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  } | null;

  if (!response.ok || !json?.success) {
    throw new ApiClientError(
      json?.error?.message || `Upload failed (${response.status})`,
      response.status,
      json?.error?.code || 'UPLOAD_FAILED',
    );
  }
  return json.data as T;
}

export const adminCatalogApi = {
  // Categories
  listCategories(params: { q?: string; status?: 'all' | 'active' | 'inactive' | 'archived' } = {}) {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.status) search.set('status', params.status);
    const qs = search.toString();
    return apiRequest<{ items: AdminCategoryRecord[]; tree: AdminCategoryTreeNode[] }>(
      `/admin/categories${qs ? `?${qs}` : ''}`,
    );
  },

  createCategory(body: Record<string, unknown>) {
    return apiRequest<{ category: AdminCategoryRecord }>('/admin/categories', {
      method: 'POST',
      body,
    });
  },

  updateCategory(id: number, body: Record<string, unknown>) {
    return apiRequest<{ category: AdminCategoryRecord }>(`/admin/categories/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  reorderCategories(items: { id: number; sortOrder: number; parentId?: number | null }[]) {
    return apiRequest<{ reordered: boolean }>('/admin/categories/reorder', {
      method: 'PUT',
      body: { items },
    });
  },

  archiveCategory(id: number) {
    return apiRequest<{ archived: boolean }>(`/admin/categories/${id}`, {
      method: 'DELETE',
    });
  },

  restoreCategory(id: number) {
    return apiRequest<{ category: AdminCategoryRecord }>(`/admin/categories/${id}/restore`, {
      method: 'POST',
    });
  },

  async uploadCategoryImage(id: number, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const thumb = await createBrowserThumbnailBlob(file);
    if (thumb) {
      formData.append('thumbnail', thumb, 'thumb.webp');
    }
    return multipartUpload<{ category: AdminCategoryRecord }>(
      `/admin/categories/${id}/image`,
      formData,
    );
  },

  removeCategoryImage(id: number) {
    return apiRequest<{ category: AdminCategoryRecord }>(`/admin/categories/${id}/image`, {
      method: 'DELETE',
    });
  },

  // References
  getReferences() {
    return apiRequest<CatalogReferencesPayload>('/admin/catalog/references');
  },

  // Products
  listProducts(params: {
    q?: string;
    categoryId?: number;
    subcategoryId?: number;
    status?: 'all' | 'draft' | 'active' | 'inactive' | 'archived';
    productType?: string;
    featured?: 'all' | 'true' | 'false';
    sort?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.categoryId) search.set('categoryId', String(params.categoryId));
    if (params.subcategoryId) search.set('subcategoryId', String(params.subcategoryId));
    if (params.status) search.set('status', params.status);
    if (params.productType && params.productType !== 'all') search.set('productType', params.productType);
    if (params.featured && params.featured !== 'all') search.set('featured', params.featured);
    if (params.sort) search.set('sort', params.sort);
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    return apiRequest<{
      items: AdminProductSummary[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/admin/products${qs ? `?${qs}` : ''}`);
  },

  getProduct(id: number) {
    return apiRequest<{
      product: AdminProductDetail;
      publishReadiness: PublishReadinessResult;
    }>(`/admin/products/${id}`);
  },

  createProduct(body: Record<string, unknown>) {
    return apiRequest<{ product: AdminProductDetail }>('/admin/products', {
      method: 'POST',
      body,
    });
  },

  updateProduct(id: number, body: Record<string, unknown>) {
    return apiRequest<{ product: AdminProductDetail }>(`/admin/products/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  publishProduct(id: number) {
    return apiRequest<{ product: AdminProductDetail }>(`/admin/products/${id}/publish`, {
      method: 'POST',
    });
  },

  unpublishProduct(id: number) {
    return apiRequest<{ product: AdminProductDetail }>(`/admin/products/${id}/unpublish`, {
      method: 'POST',
    });
  },

  archiveProduct(id: number) {
    return apiRequest<{ archived: boolean; hasHistoricalReferences: boolean }>(
      `/admin/products/${id}`,
      { method: 'DELETE' },
    );
  },

  restoreProduct(id: number) {
    return apiRequest<{ product: AdminProductDetail }>(`/admin/products/${id}/restore`, {
      method: 'POST',
    });
  },

  bulkProductAction(body: {
    productIds: number[];
    action:
      | 'activate'
      | 'deactivate'
      | 'archive'
      | 'restore'
      | 'change_category'
      | 'set_featured'
      | 'unset_featured';
    categoryId?: number;
    subcategoryId?: number | null;
  }) {
    return apiRequest<{ affectedCount: number }>('/admin/products/bulk-actions', {
      method: 'POST',
      body,
    });
  },

  // Images
  async uploadProductImage(
    productId: number,
    file: File,
    meta: { altTextEn?: string; altTextBn?: string; isPrimary?: boolean },
  ) {
    const formData = new FormData();
    formData.append('file', file);
    const thumb = await createBrowserThumbnailBlob(file);
    if (thumb) {
      formData.append('thumbnail', thumb, 'thumb.webp');
    }
    if (meta.altTextEn) formData.append('altTextEn', meta.altTextEn);
    if (meta.altTextBn) formData.append('altTextBn', meta.altTextBn);
    formData.append('isPrimary', meta.isPrimary ? 'true' : 'false');
    return multipartUpload<{ image: ProductImageDetail }>(
      `/admin/products/${productId}/images`,
      formData,
    );
  },

  updateProductImage(
    productId: number,
    imageId: number,
    body: { altTextEn?: string | null; altTextBn?: string | null; isPrimary?: boolean },
  ) {
    return apiRequest<{ updated: boolean }>(`/admin/products/${productId}/images/${imageId}`, {
      method: 'PATCH',
      body,
    });
  },

  deleteProductImage(productId: number, imageId: number) {
    return apiRequest<{ deleted: boolean }>(`/admin/products/${productId}/images/${imageId}`, {
      method: 'DELETE',
    });
  },

  reorderProductImages(
    productId: number,
    items: { id: number; sortOrder: number; isPrimary?: boolean }[],
  ) {
    return apiRequest<{ reordered: boolean }>(`/admin/products/${productId}/images/reorder`, {
      method: 'PUT',
      body: { items },
    });
  },

  // Specifications
  putSpecifications(productId: number, specifications: ProductSpecDraft[]) {
    return apiRequest<{ specifications: ProductSpecDraft[] }>(
      `/admin/products/${productId}/specifications`,
      {
        method: 'PUT',
        body: { specifications },
      },
    );
  },

  // Options & Conditional Rules
  putOptionsAndRules(
    productId: number,
    options: ProductOptionDraft[],
    optionRules: ProductOptionRuleDraft[],
  ) {
    return apiRequest<{ options: ProductOptionDraft[]; optionRules: ProductOptionRuleDraft[] }>(
      `/admin/products/${productId}/options`,
      {
        method: 'PUT',
        body: { options, optionRules },
      },
    );
  },

  // Variants
  createVariant(
    productId: number,
    body: {
      variantSku: string;
      titleEn: string;
      titleBn: string;
      attributes: Record<string, string>;
      minimumQuantity?: number | null;
      pricingReferenceCode?: string | null;
      status?: 'active' | 'inactive';
    },
  ) {
    return apiRequest<{ variant: ProductVariantDetail }>(`/admin/products/${productId}/variants`, {
      method: 'POST',
      body,
    });
  },

  generateVariants(
    productId: number,
    combinations: {
      variantSku: string;
      titleEn: string;
      titleBn: string;
      attributes: Record<string, string>;
      minimumQuantity?: number | null;
      pricingReferenceCode?: string | null;
    }[],
  ) {
    return apiRequest<{ variants: ProductVariantDetail[] }>(
      `/admin/products/${productId}/variants/generate`,
      {
        method: 'POST',
        body: { combinations },
      },
    );
  },

  updateVariant(
    productId: number,
    variantId: number,
    body: Partial<{
      variantSku: string;
      titleEn: string;
      titleBn: string;
      attributes: Record<string, string>;
      minimumQuantity: number | null;
      pricingReferenceCode: string | null;
      status: 'active' | 'inactive' | 'archived';
    }>,
  ) {
    return apiRequest<{ variant: ProductVariantDetail }>(
      `/admin/products/${productId}/variants/${variantId}`,
      {
        method: 'PATCH',
        body,
      },
    );
  },

  deleteVariant(productId: number, variantId: number) {
    return apiRequest<{ deleted: boolean }>(`/admin/products/${productId}/variants/${variantId}`, {
      method: 'DELETE',
    });
  },

  // Media Cleanup
  listOrphanedMedia() {
    return apiRequest<{ items: { id: string; relativePath: string; fileSizeBytes: number }[] }>(
      '/admin/media/orphans',
    );
  },

  cleanupOrphanedMedia() {
    return apiRequest<{ deletedCount: number; freedBytes: number }>('/admin/media/orphans', {
      method: 'DELETE',
    });
  },
};
