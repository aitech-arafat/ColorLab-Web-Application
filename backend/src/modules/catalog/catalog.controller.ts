import type { NextFunction, Request, Response } from 'express';
import { extractUploadedImageFiles } from '../media/media.routes.js';
import { catalogService } from './catalog.service.js';

function getMeta(req: Request) {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

export class CatalogController {
  async references(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const references = await catalogService.getReferences();
      res.status(200).json({ success: true, data: references });
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await catalogService.listProducts({
        q: String(req.query.q || ''),
        categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
        subcategoryId: req.query.subcategoryId ? Number(req.query.subcategoryId) : undefined,
        status: (req.query.status as 'all' | 'draft' | 'active' | 'inactive' | 'archived') || 'all',
        productType: String(req.query.productType || 'all'),
        featured: String(req.query.featured || 'all'),
        sort: String(req.query.sort || 'updated_desc'),
        page: Number(req.query.page || 1),
        limit: Number(req.query.limit || 20),
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await catalogService.getProduct(Number(req.params.id));
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const product = await catalogService.createProduct(req.auth!, req.body, getMeta(req));
      res.status(201).json({ success: true, data: { product } });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const product = await catalogService.updateProduct(
        req.auth!,
        Number(req.params.id),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { product } });
    } catch (error) {
      next(error);
    }
  }

  async publish(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const product = await catalogService.publishProduct(
        req.auth!,
        Number(req.params.id),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { product } });
    } catch (error) {
      next(error);
    }
  }

  async unpublish(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const product = await catalogService.unpublishProduct(
        req.auth!,
        Number(req.params.id),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { product } });
    } catch (error) {
      next(error);
    }
  }

  async archive(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await catalogService.archiveProduct(
        req.auth!,
        Number(req.params.id),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async restore(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const product = await catalogService.restoreProduct(
        req.auth!,
        Number(req.params.id),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { product } });
    } catch (error) {
      next(error);
    }
  }

  async bulkAction(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await catalogService.bulkAction(req.auth!, req.body, getMeta(req));
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async uploadImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { mainFile, thumbnailFile } = extractUploadedImageFiles(req);
      const image = await catalogService.uploadProductImage(
        req.auth!,
        Number(req.params.id),
        mainFile,
        thumbnailFile,
        {
          altTextEn: typeof req.body?.altTextEn === 'string' ? req.body.altTextEn.trim() || null : null,
          altTextBn: typeof req.body?.altTextBn === 'string' ? req.body.altTextBn.trim() || null : null,
          isPrimary: req.body?.isPrimary === 'true' || req.body?.isPrimary === true,
        },
        getMeta(req),
      );
      res.status(201).json({ success: true, data: { image } });
    } catch (error) {
      next(error);
    }
  }

  async updateImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await catalogService.updateProductImage(
        req.auth!,
        Number(req.params.id),
        Number(req.params.imageId),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  }

  async deleteImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await catalogService.deleteProductImage(
        req.auth!,
        Number(req.params.id),
        Number(req.params.imageId),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { deleted: true } });
    } catch (error) {
      next(error);
    }
  }

  async reorderImages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await catalogService.reorderProductImages(
        req.auth!,
        Number(req.params.id),
        req.body.items,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { reordered: true } });
    } catch (error) {
      next(error);
    }
  }

  async getSpecifications(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const specifications = await catalogService.getSpecifications(Number(req.params.id));
      res.status(200).json({ success: true, data: { specifications } });
    } catch (error) {
      next(error);
    }
  }

  async putSpecifications(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const specifications = await catalogService.putSpecifications(
        req.auth!,
        Number(req.params.id),
        req.body.specifications,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { specifications } });
    } catch (error) {
      next(error);
    }
  }

  async getOptions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await catalogService.getOptionsAndRules(Number(req.params.id));
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async putOptions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await catalogService.putOptionsAndRules(
        req.auth!,
        Number(req.params.id),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getVariants(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const variants = await catalogService.getVariants(Number(req.params.id));
      res.status(200).json({ success: true, data: { variants } });
    } catch (error) {
      next(error);
    }
  }

  async createVariant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const variant = await catalogService.createVariant(
        req.auth!,
        Number(req.params.id),
        req.body,
        getMeta(req),
      );
      res.status(201).json({ success: true, data: { variant } });
    } catch (error) {
      next(error);
    }
  }

  async generateVariants(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const variants = await catalogService.generateVariants(
        req.auth!,
        Number(req.params.id),
        req.body.combinations,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { variants } });
    } catch (error) {
      next(error);
    }
  }

  async updateVariant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const variant = await catalogService.updateVariant(
        req.auth!,
        Number(req.params.id),
        Number(req.params.variantId),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { variant } });
    } catch (error) {
      next(error);
    }
  }

  async deleteVariant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await catalogService.deleteVariant(
        req.auth!,
        Number(req.params.id),
        Number(req.params.variantId),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { deleted: true } });
    } catch (error) {
      next(error);
    }
  }
}

export const catalogController = new CatalogController();
