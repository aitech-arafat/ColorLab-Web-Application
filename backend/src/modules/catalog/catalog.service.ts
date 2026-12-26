import { AppError } from '../../errors/AppError.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { mediaService } from '../media/media.service.js';
import { seoService } from '../seo/seo.service.js';
import { catalogRepository } from './catalog.repository.js';
import { evaluatePublishReadiness } from './catalog.rules.js';
import type {
  AdminProductDetail,
  CatalogReferencesPayload,
  ProductImageDetail,
  ProductOptionDetail,
  ProductOptionRuleDetail,
  ProductSpecDetail,
  ProductVariantDetail,
} from './catalog.types.js';
import { normalizeProductSlug } from './catalog.validator.js';

export class CatalogService {
  async getReferences(): Promise<CatalogReferencesPayload> {
    return catalogRepository.getCatalogReferences();
  }

  async listProducts(params: {
    q: string;
    categoryId?: number;
    subcategoryId?: number;
    status: 'all' | 'draft' | 'active' | 'inactive' | 'archived';
    productType: string;
    featured: string;
    sort: string;
    page: number;
    limit: number;
  }) {
    return catalogRepository.listProducts(params);
  }

  async getProduct(id: number): Promise<{
    product: AdminProductDetail;
    publishReadiness: ReturnType<typeof evaluatePublishReadiness>;
  }> {
    const product = await catalogRepository.getProductById(id);
    if (!product) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    return {
      product,
      publishReadiness: evaluatePublishReadiness(product),
    };
  }

  async createProduct(
    actor: AuthContextData,
    rawBody: Record<string, unknown> & { nameEn: string; slug?: string },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    const slug = rawBody.slug ? normalizeProductSlug(rawBody.slug) : normalizeProductSlug(rawBody.nameEn);
    if (!slug || slug.length < 2) {
      throw new AppError('Please provide a valid URL-friendly product slug.', 400, 'INVALID_PRODUCT_SLUG');
    }
    return catalogRepository.createProduct(
      actor,
      {
        ...(rawBody as Parameters<typeof catalogRepository.createProduct>[1]),
        slug,
      },
      meta,
    );
  }

  async updateProduct(
    actor: AuthContextData,
    productId: number,
    rawBody: Record<string, unknown> & { slug?: string; expectedVersion?: number },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    const payload = { ...rawBody };
    if (payload.slug !== undefined) {
      payload.slug = normalizeProductSlug(payload.slug);
      if (payload.slug.length < 2) {
        throw new AppError('Please provide a valid URL-friendly product slug.', 400, 'INVALID_PRODUCT_SLUG');
      }
    }
    const previous = payload.slug !== undefined ? await catalogRepository.getProductById(productId) : null;
    const updated = await catalogRepository.updateProduct(actor, productId, payload, meta);
    if (previous && previous.slug && updated.slug && previous.slug !== updated.slug) {
      seoService
        .createAutoSlugRedirect({
          entityType: 'product',
          oldSlug: previous.slug,
          newSlug: updated.slug,
          actorUserId: actor.user.id,
        })
        .catch(() => undefined);
    }
    return updated;
  }

  async publishProduct(
    actor: AuthContextData,
    productId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    return catalogRepository.publishOrUnpublish(actor, productId, 'publish', meta);
  }

  async unpublishProduct(
    actor: AuthContextData,
    productId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    return catalogRepository.publishOrUnpublish(actor, productId, 'unpublish', meta);
  }

  async archiveProduct(
    actor: AuthContextData,
    productId: number,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return catalogRepository.archiveProduct(actor, productId, meta);
  }

  async restoreProduct(
    actor: AuthContextData,
    productId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    return catalogRepository.restoreProduct(actor, productId, meta);
  }

  async bulkAction(
    actor: AuthContextData,
    input: Parameters<typeof catalogRepository.bulkAction>[1],
    meta: { ipAddress: string; userAgent: string },
  ) {
    return catalogRepository.bulkAction(actor, input, meta);
  }

  async uploadProductImage(
    actor: AuthContextData,
    productId: number,
    mainFile: Express.Multer.File | undefined,
    thumbnailFile: Express.Multer.File | undefined,
    metadata: { altTextEn?: string | null; altTextBn?: string | null; isPrimary?: boolean },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductImageDetail> {
    if (!mainFile?.buffer) {
      throw new AppError('Please attach an image file under the "file" field.', 400, 'MISSING_IMAGE_FILE');
    }
    const existing = await catalogRepository.getProductById(productId);
    if (!existing) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }

    const stored = await mediaService.saveUploadedImage({
      scope: 'products',
      mainBuffer: mainFile.buffer,
      thumbnailBuffer: thumbnailFile?.buffer,
      entityType: 'product',
      entityId: productId,
      uploadedBy: actor.user.id,
    });

    try {
      return await catalogRepository.addProductImage(
        actor,
        productId,
        {
          imagePath: stored.publicUrl,
          thumbnailPath: stored.thumbnailPublicUrl,
          altTextEn: metadata.altTextEn ?? existing.nameEn,
          altTextBn: metadata.altTextBn ?? existing.nameBn,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          widthPx: stored.widthPx,
          heightPx: stored.heightPx,
          isPrimary: Boolean(metadata.isPrimary),
        },
        meta,
      );
    } catch (err) {
      await mediaService
        .deleteMediaUrlIfUnreferenced(stored.publicUrl, stored.thumbnailPublicUrl)
        .catch(() => undefined);
      throw err;
    }
  }

  async updateProductImage(
    actor: AuthContextData,
    productId: number,
    imageId: number,
    input: { altTextEn?: string | null; altTextBn?: string | null; isPrimary?: boolean; sortOrder?: number },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await catalogRepository.updateProductImage(actor, productId, imageId, input, meta);
  }

  async deleteProductImage(
    actor: AuthContextData,
    productId: number,
    imageId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    const deleted = await catalogRepository.deleteProductImage(actor, productId, imageId, meta);
    await mediaService
      .deleteMediaUrlIfUnreferenced(deleted.imagePath, deleted.thumbnailPath)
      .catch(() => undefined);
  }

  async reorderProductImages(
    actor: AuthContextData,
    productId: number,
    items: { id: number; sortOrder: number; isPrimary?: boolean }[],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await catalogRepository.reorderProductImages(actor, productId, items, meta);
  }

  async getSpecifications(productId: number): Promise<ProductSpecDetail[]> {
    const { product } = await this.getProduct(productId);
    return product.specifications;
  }

  async putSpecifications(
    actor: AuthContextData,
    productId: number,
    specifications: ProductSpecDetail[],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductSpecDetail[]> {
    return catalogRepository.putSpecifications(actor, productId, specifications, meta);
  }

  async getOptionsAndRules(productId: number): Promise<{
    options: ProductOptionDetail[];
    optionRules: ProductOptionRuleDetail[];
  }> {
    const { product } = await this.getProduct(productId);
    return {
      options: product.options,
      optionRules: product.optionRules,
    };
  }

  async putOptionsAndRules(
    actor: AuthContextData,
    productId: number,
    payload: { options: ProductOptionDetail[]; optionRules: ProductOptionRuleDetail[] },
    meta: { ipAddress: string; userAgent: string },
  ) {
    return catalogRepository.putOptionsAndRules(actor, productId, payload, meta);
  }

  async getVariants(productId: number): Promise<ProductVariantDetail[]> {
    const { product } = await this.getProduct(productId);
    return product.variants;
  }

  async createVariant(
    actor: AuthContextData,
    productId: number,
    input: Parameters<typeof catalogRepository.createVariant>[2],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductVariantDetail> {
    return catalogRepository.createVariant(actor, productId, input, meta);
  }

  async generateVariants(
    actor: AuthContextData,
    productId: number,
    combinations: Parameters<typeof catalogRepository.generateVariants>[2],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductVariantDetail[]> {
    return catalogRepository.generateVariants(actor, productId, combinations, meta);
  }

  async updateVariant(
    actor: AuthContextData,
    productId: number,
    variantId: number,
    input: Parameters<typeof catalogRepository.updateVariant>[3],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductVariantDetail> {
    return catalogRepository.updateVariant(actor, productId, variantId, input, meta);
  }

  async deleteVariant(
    actor: AuthContextData,
    productId: number,
    variantId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await catalogRepository.deleteVariant(actor, productId, variantId, meta);
  }
}

export const catalogService = new CatalogService();
