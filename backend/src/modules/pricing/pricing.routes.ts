import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { createRateLimiter } from '../../middleware/security.js';
import { validateRequest } from '../../middleware/validate.js';
import { pricingController } from './pricing.controller.js';
import {
  createAdditionalCostSchema,
  createDiscountSchema,
  createFinishingRateSchema,
  createMachineSchema,
  createPaperRateSchema,
  createPricingRuleSchema,
  createPrintingRateSchema,
  createTaxRateSchema,
  idParamSchema,
  internalCalculatePriceSchema,
  publicCalculatePriceSchema,
  publishRuleSchema,
  ruleVersionParamSchema,
  updateAdditionalCostSchema,
  updateDiscountSchema,
  updateFinishingRateSchema,
  updateMachineSchema,
  updatePaperRateSchema,
  updatePricingRuleSchema,
  updatePrintingRateSchema,
  updateTaxRateSchema,
} from './pricing.validator.js';

const publicPricingRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 90,
  keyPrefix: 'public-pricing-calc',
});

export const publicPricingRouter = Router();

publicPricingRouter.post(
  '/calculate',
  publicPricingRateLimiter,
  validateRequest({ body: publicCalculatePriceSchema }),
  (req, res, next) => pricingController.calculatePublic(req, res, next),
);

export const adminPricingRouter = Router();
adminPricingRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminPricingRouter.get(
  '/overview',
  requireAnyPermission('pricing.view', 'pricing.manage', 'pricing.calculate_internal'),
  (req, res, next) => pricingController.overview(req, res, next),
);

adminPricingRouter.post(
  '/calculate',
  csrfProtection,
  requireAnyPermission('pricing.calculate_internal', 'pricing.manage'),
  validateRequest({ body: internalCalculatePriceSchema }),
  (req, res, next) => pricingController.calculateInternal(req, res, next),
);

adminPricingRouter.post(
  '/paper-rates',
  csrfProtection,
  requireAnyPermission('pricing.manage_paper_rates', 'pricing.manage'),
  validateRequest({ body: createPaperRateSchema }),
  (req, res, next) => pricingController.createPaperRate(req, res, next),
);

adminPricingRouter.patch(
  '/paper-rates/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_paper_rates', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updatePaperRateSchema }),
  (req, res, next) => pricingController.updatePaperRate(req, res, next),
);

adminPricingRouter.post(
  '/machines',
  csrfProtection,
  requireAnyPermission('pricing.manage_machines', 'pricing.manage'),
  validateRequest({ body: createMachineSchema }),
  (req, res, next) => pricingController.createMachine(req, res, next),
);

adminPricingRouter.patch(
  '/machines/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_machines', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updateMachineSchema }),
  (req, res, next) => pricingController.updateMachine(req, res, next),
);

adminPricingRouter.post(
  '/printing-rates',
  csrfProtection,
  requireAnyPermission('pricing.manage_printing_rates', 'pricing.manage'),
  validateRequest({ body: createPrintingRateSchema }),
  (req, res, next) => pricingController.createPrintingRate(req, res, next),
);

adminPricingRouter.patch(
  '/printing-rates/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_printing_rates', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updatePrintingRateSchema }),
  (req, res, next) => pricingController.updatePrintingRate(req, res, next),
);

adminPricingRouter.post(
  '/finishing-rates',
  csrfProtection,
  requireAnyPermission('pricing.manage_finishing_rates', 'pricing.manage'),
  validateRequest({ body: createFinishingRateSchema }),
  (req, res, next) => pricingController.createFinishingRate(req, res, next),
);

adminPricingRouter.patch(
  '/finishing-rates/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_finishing_rates', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updateFinishingRateSchema }),
  (req, res, next) => pricingController.updateFinishingRate(req, res, next),
);

adminPricingRouter.post(
  '/additional-costs',
  csrfProtection,
  requireAnyPermission('pricing.manage_rules', 'pricing.manage'),
  validateRequest({ body: createAdditionalCostSchema }),
  (req, res, next) => pricingController.createAdditionalCost(req, res, next),
);

adminPricingRouter.patch(
  '/additional-costs/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_rules', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updateAdditionalCostSchema }),
  (req, res, next) => pricingController.updateAdditionalCost(req, res, next),
);

adminPricingRouter.post(
  '/rules',
  csrfProtection,
  requireAnyPermission('pricing.manage_rules', 'pricing.manage'),
  validateRequest({ body: createPricingRuleSchema }),
  (req, res, next) => pricingController.createRule(req, res, next),
);

adminPricingRouter.patch(
  '/rules/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_rules', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updatePricingRuleSchema }),
  (req, res, next) => pricingController.updateRule(req, res, next),
);

adminPricingRouter.post(
  '/rules/:id/publish',
  csrfProtection,
  requireAnyPermission('pricing.publish_rules', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: publishRuleSchema }),
  (req, res, next) => pricingController.publishRule(req, res, next),
);

adminPricingRouter.post(
  '/rules/:id/retire',
  csrfProtection,
  requireAnyPermission('pricing.publish_rules', 'pricing.manage'),
  validateRequest({ params: idParamSchema }),
  (req, res, next) => pricingController.retireRule(req, res, next),
);

adminPricingRouter.get(
  '/rules/:id/versions',
  requireAnyPermission('pricing.view', 'pricing.view_audit', 'pricing.manage_rules'),
  validateRequest({ params: idParamSchema }),
  (req, res, next) => pricingController.ruleVersions(req, res, next),
);

adminPricingRouter.post(
  '/rules/:id/versions/:versionNumber/restore',
  csrfProtection,
  requireAnyPermission('pricing.manage_rules', 'pricing.publish_rules', 'pricing.manage'),
  validateRequest({ params: ruleVersionParamSchema }),
  (req, res, next) => pricingController.restoreRuleVersion(req, res, next),
);

adminPricingRouter.post(
  '/discounts',
  csrfProtection,
  requireAnyPermission('pricing.manage_discounts', 'pricing.manage'),
  validateRequest({ body: createDiscountSchema }),
  (req, res, next) => pricingController.createDiscount(req, res, next),
);

adminPricingRouter.patch(
  '/discounts/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_discounts', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updateDiscountSchema }),
  (req, res, next) => pricingController.updateDiscount(req, res, next),
);

adminPricingRouter.post(
  '/tax-rates',
  csrfProtection,
  requireAnyPermission('pricing.manage_tax_rates', 'pricing.manage'),
  validateRequest({ body: createTaxRateSchema }),
  (req, res, next) => pricingController.createTaxRate(req, res, next),
);

adminPricingRouter.patch(
  '/tax-rates/:id',
  csrfProtection,
  requireAnyPermission('pricing.manage_tax_rates', 'pricing.manage'),
  validateRequest({ params: idParamSchema, body: updateTaxRateSchema }),
  (req, res, next) => pricingController.updateTaxRate(req, res, next),
);

adminPricingRouter.get(
  '/audit-logs',
  requireAnyPermission('pricing.view_audit', 'audit.view', 'pricing.manage'),
  (req, res, next) => pricingController.auditLogs(req, res, next),
);

adminPricingRouter.get(
  '/inventory-cost-comparison',
  requireAnyPermission('pricing.view_costs', 'pricing.manage'),
  (req, res, next) => pricingController.inventoryCostComparison(req, res, next),
);
