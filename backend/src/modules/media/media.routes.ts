import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { mediaController } from './media.controller.js';

const imageMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MEDIA_MAX_UPLOAD_BYTES,
    files: 2,
    fieldSize: 64 * 1024,
  },
}).fields([
  { name: 'file', maxCount: 1 },
  { name: 'thumbnail', maxCount: 1 },
]);

export function uploadImageMiddleware(req: Request, res: Response, next: NextFunction): void {
  imageMemoryUpload(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            `Uploaded image exceeds the maximum file size limit of ${Math.round(env.MEDIA_MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`,
            400,
            'IMAGE_TOO_LARGE',
          ),
        );
        return;
      }
      next(new AppError(`Image upload rejected: ${err.message}`, 400, 'IMAGE_UPLOAD_ERROR'));
      return;
    }
    next(err);
  });
}

export function extractUploadedImageFiles(req: Request): {
  mainFile?: Express.Multer.File;
  thumbnailFile?: Express.Multer.File;
} {
  const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
  return {
    mainFile: filesMap?.file?.[0],
    thumbnailFile: filesMap?.thumbnail?.[0],
  };
}

export const mediaPublicRouter = Router();

mediaPublicRouter.get('/public/:scope/:filename', (req, res, next) =>
  mediaController.servePublic(req, res, next),
);

export const mediaAdminRouter = Router();
mediaAdminRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

mediaAdminRouter.get(
  '/orphans',
  requireAnyPermission('products.manage_images', 'categories.manage_images'),
  (req, res, next) => mediaController.listOrphans(req, res, next),
);

mediaAdminRouter.delete(
  '/orphans',
  csrfProtection,
  requireAnyPermission('products.manage_images', 'categories.manage_images'),
  (req, res, next) => mediaController.cleanupOrphans(req, res, next),
);
