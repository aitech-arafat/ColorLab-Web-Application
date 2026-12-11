import type { NextFunction, Request, Response } from 'express';
import { extractUploadedImageFiles } from '../media/media.routes.js';
import { categoriesService } from './categories.service.js';

function getMeta(req: Request) {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

export class CategoriesController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await categoriesService.listCategories({
        q: String(req.query.q || ''),
        status: (req.query.status as 'all' | 'active' | 'inactive' | 'archived') || 'all',
        parentId: req.query.parentId ? Number(req.query.parentId) : undefined,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const category = await categoriesService.getCategory(Number(req.params.id));
      res.status(200).json({ success: true, data: { category } });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const category = await categoriesService.createCategory(req.auth!, req.body, getMeta(req));
      res.status(201).json({ success: true, data: { category } });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const category = await categoriesService.updateCategory(
        req.auth!,
        Number(req.params.id),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { category } });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const category = await categoriesService.updateCategory(
        req.auth!,
        Number(req.params.id),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { category } });
    } catch (error) {
      next(error);
    }
  }

  async reorder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await categoriesService.reorderCategories(req.auth!, req.body.items, getMeta(req));
      res.status(200).json({ success: true, data: { reordered: true } });
    } catch (error) {
      next(error);
    }
  }

  async archive(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await categoriesService.archiveCategory(req.auth!, Number(req.params.id), getMeta(req));
      res.status(200).json({ success: true, data: { archived: true } });
    } catch (error) {
      next(error);
    }
  }

  async restore(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const category = await categoriesService.restoreCategory(
        req.auth!,
        Number(req.params.id),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { category } });
    } catch (error) {
      next(error);
    }
  }

  async uploadImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { mainFile, thumbnailFile } = extractUploadedImageFiles(req);
      const category = await categoriesService.uploadImage(
        req.auth!,
        Number(req.params.id),
        mainFile,
        thumbnailFile,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { category } });
    } catch (error) {
      next(error);
    }
  }

  async removeImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const category = await categoriesService.removeImage(
        req.auth!,
        Number(req.params.id),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { category } });
    } catch (error) {
      next(error);
    }
  }
}

export const categoriesController = new CategoriesController();
