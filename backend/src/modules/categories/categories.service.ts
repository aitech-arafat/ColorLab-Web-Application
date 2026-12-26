import { AppError } from '../../errors/AppError.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { mediaService } from '../media/media.service.js';
import { seoService } from '../seo/seo.service.js';
import { categoriesRepository } from './categories.repository.js';
import type {
  AdminCategoryRecord,
  AdminCategoryTreeNode,
  CreateCategoryInput,
  UpdateCategoryInput,
} from './categories.types.js';
import { normalizeSlug } from './categories.validator.js';

export class CategoriesService {
  async listCategories(params: {
    q?: string;
    status?: 'all' | 'active' | 'inactive' | 'archived';
    parentId?: number;
  }): Promise<{ items: AdminCategoryRecord[]; tree: AdminCategoryTreeNode[] }> {
    return categoriesRepository.listCategories(params);
  }

  async getCategory(id: number): Promise<AdminCategoryRecord> {
    const record = await categoriesRepository.getCategoryById(id);
    if (!record) {
      throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
    }
    return record;
  }

  async createCategory(
    actor: AuthContextData,
    raw: Omit<CreateCategoryInput, 'slug'> & { slug?: string },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    const slug = raw.slug ? normalizeSlug(raw.slug) : normalizeSlug(raw.nameEn);
    if (!slug || slug.length < 2) {
      throw new AppError('Please provide a valid URL-friendly category slug.', 400, 'INVALID_CATEGORY_SLUG');
    }
    return categoriesRepository.createCategory(
      actor,
      {
        ...raw,
        slug,
      },
      meta,
    );
  }

  async updateCategory(
    actor: AuthContextData,
    id: number,
    raw: UpdateCategoryInput,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    const payload = { ...raw };
    if (payload.slug !== undefined) {
      payload.slug = normalizeSlug(payload.slug);
      if (payload.slug.length < 2) {
        throw new AppError('Please provide a valid URL-friendly category slug.', 400, 'INVALID_CATEGORY_SLUG');
      }
    }
    const previous = payload.slug !== undefined ? await categoriesRepository.getCategoryById(id) : null;
    const updated = await categoriesRepository.updateCategory(actor, id, payload, meta);
    if (previous && previous.slug && updated.slug && previous.slug !== updated.slug) {
      seoService
        .createAutoSlugRedirect({
          entityType: 'category',
          oldSlug: previous.slug,
          newSlug: updated.slug,
          actorUserId: actor.user.id,
        })
        .catch(() => undefined);
    }
    return updated;
  }

  async reorderCategories(
    actor: AuthContextData,
    items: { id: number; sortOrder: number; parentId?: number | null }[],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await categoriesRepository.reorderCategories(actor, items, meta);
  }

  async archiveCategory(
    actor: AuthContextData,
    id: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await categoriesRepository.archiveCategory(actor, id, meta);
  }

  async restoreCategory(
    actor: AuthContextData,
    id: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    return categoriesRepository.restoreCategory(actor, id, meta);
  }

  async uploadImage(
    actor: AuthContextData,
    categoryId: number,
    mainFile: Express.Multer.File | undefined,
    thumbnailFile: Express.Multer.File | undefined,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    if (!mainFile?.buffer) {
      throw new AppError('Please attach an image file under the "file" field.', 400, 'MISSING_IMAGE_FILE');
    }

    const existing = await this.getCategory(categoryId);
    const stored = await mediaService.saveUploadedImage({
      scope: 'categories',
      mainBuffer: mainFile.buffer,
      thumbnailBuffer: thumbnailFile?.buffer,
      entityType: 'category',
      entityId: existing.id,
      uploadedBy: actor.user.id,
    });

    try {
      const { previousImagePath, category } = await categoriesRepository.updateCategoryImage(
        actor,
        categoryId,
        stored.publicUrl,
        meta,
      );
      if (previousImagePath && previousImagePath !== stored.publicUrl) {
        await mediaService.deleteMediaUrlIfUnreferenced(previousImagePath).catch(() => undefined);
      }
      return category;
    } catch (error) {
      await mediaService
        .deleteMediaUrlIfUnreferenced(stored.publicUrl, stored.thumbnailPublicUrl)
        .catch(() => undefined);
      throw error;
    }
  }

  async removeImage(
    actor: AuthContextData,
    categoryId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    const { previousImagePath, category } = await categoriesRepository.updateCategoryImage(
      actor,
      categoryId,
      null,
      meta,
    );
    if (previousImagePath) {
      await mediaService.deleteMediaUrlIfUnreferenced(previousImagePath).catch(() => undefined);
    }
    return category;
  }
}

export const categoriesService = new CategoriesService();
