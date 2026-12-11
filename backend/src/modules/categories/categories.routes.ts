import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { uploadImageMiddleware } from '../media/media.routes.js';
import { categoriesController } from './categories.controller.js';
import {
  categoryIdParamSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  reorderCategoriesSchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
} from './categories.validator.js';

export const adminCategoriesRouter = Router();

adminCategoriesRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCategoriesRouter.get(
  '/',
  requirePermission('categories.view'),
  validateRequest({ query: listCategoriesQuerySchema }),
  (req, res, next) => categoriesController.list(req, res, next),
);

adminCategoriesRouter.post(
  '/',
  csrfProtection,
  requirePermission('categories.create'),
  validateRequest({ body: createCategorySchema }),
  (req, res, next) => categoriesController.create(req, res, next),
);

adminCategoriesRouter.put(
  '/reorder',
  csrfProtection,
  requirePermission('categories.update'),
  validateRequest({ body: reorderCategoriesSchema }),
  (req, res, next) => categoriesController.reorder(req, res, next),
);

adminCategoriesRouter.get(
  '/:id',
  requirePermission('categories.view'),
  validateRequest({ params: categoryIdParamSchema }),
  (req, res, next) => categoriesController.getById(req, res, next),
);

adminCategoriesRouter.patch(
  '/:id',
  csrfProtection,
  requirePermission('categories.update'),
  validateRequest({ params: categoryIdParamSchema, body: updateCategorySchema }),
  (req, res, next) => categoriesController.update(req, res, next),
);

adminCategoriesRouter.patch(
  '/:id/status',
  csrfProtection,
  requirePermission('categories.update'),
  validateRequest({ params: categoryIdParamSchema, body: updateCategoryStatusSchema }),
  (req, res, next) => categoriesController.updateStatus(req, res, next),
);

adminCategoriesRouter.delete(
  '/:id',
  csrfProtection,
  requirePermission('categories.archive'),
  validateRequest({ params: categoryIdParamSchema }),
  (req, res, next) => categoriesController.archive(req, res, next),
);

adminCategoriesRouter.post(
  '/:id/restore',
  csrfProtection,
  requirePermission('categories.archive'),
  validateRequest({ params: categoryIdParamSchema }),
  (req, res, next) => categoriesController.restore(req, res, next),
);

adminCategoriesRouter.post(
  '/:id/image',
  csrfProtection,
  requirePermission('categories.manage_images'),
  validateRequest({ params: categoryIdParamSchema }),
  uploadImageMiddleware,
  (req, res, next) => categoriesController.uploadImage(req, res, next),
);

adminCategoriesRouter.delete(
  '/:id/image',
  csrfProtection,
  requirePermission('categories.manage_images'),
  validateRequest({ params: categoryIdParamSchema }),
  (req, res, next) => categoriesController.removeImage(req, res, next),
);
