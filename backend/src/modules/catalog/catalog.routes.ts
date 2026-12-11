import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { uploadImageMiddleware } from '../media/media.routes.js';
import { catalogController } from './catalog.controller.js';
import {
  bulkProductActionSchema,
  createProductSchema,
  createVariantSchema,
  generateVariantsSchema,
  listAdminProductsQuerySchema,
  productIdParamSchema,
  productImageParamSchema,
  productVariantParamSchema,
  putOptionsAndRulesSchema,
  putSpecificationsSchema,
  reorderProductImagesSchema,
  updateProductImageSchema,
  updateProductSchema,
  updateVariantSchema,
} from './catalog.validator.js';

function requireBulkPermission(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    return;
  }
  if (req.auth.roles.includes('super_admin')) {
    next();
    return;
  }
  const action = String(req.body?.action || '');
  const perms = req.auth.permissions;
  const required =
    action === 'activate' || action === 'deactivate'
      ? 'products.publish'
      : action === 'archive'
        ? 'products.delete'
        : action === 'restore'
          ? 'products.restore'
          : 'products.update';

  if (!perms.includes(required)) {
    next(new AppError(`Missing permission "${required}" for bulk action "${action}".`, 403, 'FORBIDDEN'));
    return;
  }
  next();
}

export const adminCatalogRefsRouter = Router();
adminCatalogRefsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCatalogRefsRouter.get(
  '/references',
  requireAnyPermission(
    'products.view',
    'products.create',
    'products.update',
    'categories.view',
  ),
  (req, res, next) => catalogController.references(req, res, next),
);

export const adminCatalogRouter = Router();
adminCatalogRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCatalogRouter.get(
  '/',
  requirePermission('products.view'),
  validateRequest({ query: listAdminProductsQuerySchema }),
  (req, res, next) => catalogController.list(req, res, next),
);

adminCatalogRouter.post(
  '/',
  csrfProtection,
  requirePermission('products.create'),
  validateRequest({ body: createProductSchema }),
  (req, res, next) => catalogController.create(req, res, next),
);

adminCatalogRouter.post(
  '/bulk-actions',
  csrfProtection,
  validateRequest({ body: bulkProductActionSchema }),
  requireBulkPermission,
  (req, res, next) => catalogController.bulkAction(req, res, next),
);

adminCatalogRouter.get(
  '/:id',
  requirePermission('products.view'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.getById(req, res, next),
);

adminCatalogRouter.patch(
  '/:id',
  csrfProtection,
  requirePermission('products.update'),
  validateRequest({ params: productIdParamSchema, body: updateProductSchema }),
  (req, res, next) => catalogController.update(req, res, next),
);

adminCatalogRouter.post(
  '/:id/publish',
  csrfProtection,
  requirePermission('products.publish'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.publish(req, res, next),
);

adminCatalogRouter.post(
  '/:id/unpublish',
  csrfProtection,
  requirePermission('products.publish'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.unpublish(req, res, next),
);

adminCatalogRouter.delete(
  '/:id',
  csrfProtection,
  requirePermission('products.delete'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.archive(req, res, next),
);

adminCatalogRouter.post(
  '/:id/restore',
  csrfProtection,
  requirePermission('products.restore'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.restore(req, res, next),
);

adminCatalogRouter.post(
  '/:id/images',
  csrfProtection,
  requirePermission('products.manage_images'),
  validateRequest({ params: productIdParamSchema }),
  uploadImageMiddleware,
  (req, res, next) => catalogController.uploadImage(req, res, next),
);

adminCatalogRouter.put(
  '/:id/images/reorder',
  csrfProtection,
  requirePermission('products.manage_images'),
  validateRequest({ params: productIdParamSchema, body: reorderProductImagesSchema }),
  (req, res, next) => catalogController.reorderImages(req, res, next),
);

adminCatalogRouter.patch(
  '/:id/images/:imageId',
  csrfProtection,
  requirePermission('products.manage_images'),
  validateRequest({ params: productImageParamSchema, body: updateProductImageSchema }),
  (req, res, next) => catalogController.updateImage(req, res, next),
);

adminCatalogRouter.delete(
  '/:id/images/:imageId',
  csrfProtection,
  requirePermission('products.manage_images'),
  validateRequest({ params: productImageParamSchema }),
  (req, res, next) => catalogController.deleteImage(req, res, next),
);

adminCatalogRouter.get(
  '/:id/specifications',
  requirePermission('products.view'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.getSpecifications(req, res, next),
);

adminCatalogRouter.put(
  '/:id/specifications',
  csrfProtection,
  requirePermission('products.manage_specifications'),
  validateRequest({ params: productIdParamSchema, body: putSpecificationsSchema }),
  (req, res, next) => catalogController.putSpecifications(req, res, next),
);

adminCatalogRouter.get(
  '/:id/options',
  requirePermission('products.view'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.getOptions(req, res, next),
);

adminCatalogRouter.put(
  '/:id/options',
  csrfProtection,
  requirePermission('products.manage_options'),
  validateRequest({ params: productIdParamSchema, body: putOptionsAndRulesSchema }),
  (req, res, next) => catalogController.putOptions(req, res, next),
);

adminCatalogRouter.get(
  '/:id/variants',
  requirePermission('products.view'),
  validateRequest({ params: productIdParamSchema }),
  (req, res, next) => catalogController.getVariants(req, res, next),
);

adminCatalogRouter.post(
  '/:id/variants/generate',
  csrfProtection,
  requirePermission('products.manage_variants'),
  validateRequest({ params: productIdParamSchema, body: generateVariantsSchema }),
  (req, res, next) => catalogController.generateVariants(req, res, next),
);

adminCatalogRouter.post(
  '/:id/variants',
  csrfProtection,
  requirePermission('products.manage_variants'),
  validateRequest({ params: productIdParamSchema, body: createVariantSchema }),
  (req, res, next) => catalogController.createVariant(req, res, next),
);

adminCatalogRouter.patch(
  '/:id/variants/:variantId',
  csrfProtection,
  requirePermission('products.manage_variants'),
  validateRequest({ params: productVariantParamSchema, body: updateVariantSchema }),
  (req, res, next) => catalogController.updateVariant(req, res, next),
);

adminCatalogRouter.delete(
  '/:id/variants/:variantId',
  csrfProtection,
  requirePermission('products.manage_variants'),
  validateRequest({ params: productVariantParamSchema }),
  (req, res, next) => catalogController.deleteVariant(req, res, next),
);
