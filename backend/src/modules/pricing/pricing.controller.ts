import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { pricingRepository } from './pricing.repository.js';
import { pricingService } from './pricing.service.js';

function getActor(req: Request): AuthContextData {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  return req.auth;
}

function getRequestMeta(req: Request) {
  return {
    ipAddress: req.ip || 'unknown',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

function parseId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError('Invalid numeric identifier.', 400, 'VALIDATION_ERROR');
  }
  return num;
}

export class PricingController {
  async calculatePublic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await pricingService.calculatePublic(req.body);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async calculateInternal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await pricingService.calculateInternal(getActor(req), req.body);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async overview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = getActor(req);
      const canViewCosts =
        actor.roles.includes('super_admin') || actor.permissions.includes('pricing.view_costs');
      const data = await pricingRepository.getOverview();

      const sanitizedPaperRates = canViewCosts
        ? data.dataset.paperRates
        : data.dataset.paperRates.map((r) => ({
            ...r,
            purchaseRate: null,
            costPerSheet: 0,
            supplierId: null,
            notes: null,
          }));

      res.status(200).json({
        success: true,
        data: {
          counts: data.counts,
          paperTypes: data.paperTypes,
          finishingOptions: data.finishingOptions,
          paperRates: sanitizedPaperRates,
          machines: data.dataset.machines,
          printingRates: data.dataset.printingRates,
          finishingRates: data.dataset.finishingRates,
          additionalCosts: canViewCosts
            ? data.dataset.additionalCosts
            : data.dataset.additionalCosts.filter((c) => c.isCustomerVisible),
          rules: data.dataset.rules,
          tiers: data.dataset.tiers,
          discounts: data.dataset.discounts,
          taxRates: data.dataset.taxRates,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async createPaperRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createPaperRate(getActor(req), req.body, getRequestMeta(req));
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updatePaperRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await pricingRepository.updatePaperRate(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async createMachine(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createMachine(getActor(req), req.body, getRequestMeta(req));
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updateMachine(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await pricingRepository.updateMachine(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  }

  async createPrintingRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createPrintingRate(
        getActor(req),
        req.body,
        getRequestMeta(req),
      );
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updatePrintingRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await pricingRepository.updatePrintingRate(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  }

  async createFinishingRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createFinishingRate(
        getActor(req),
        req.body,
        getRequestMeta(req),
      );
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updateFinishingRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await pricingRepository.updateFinishingRate(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  }

  async createAdditionalCost(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createAdditionalCost(
        getActor(req),
        req.body,
        getRequestMeta(req),
      );
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updateAdditionalCost(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await pricingRepository.updateAdditionalCost(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  }

  async createRule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createPricingRule(
        getActor(req),
        req.body,
        getRequestMeta(req),
      );
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updateRule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await pricingRepository.updatePricingRule(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async publishRule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await pricingRepository.publishPricingRule(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async retireRule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await pricingRepository.retirePricingRule(
        getActor(req),
        parseId(req.params.id),
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: { retired: true } });
    } catch (error) {
      next(error);
    }
  }

  async ruleVersions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const versions = await pricingRepository.getRuleVersions(parseId(req.params.id));
      res.status(200).json({ success: true, data: { versions } });
    } catch (error) {
      next(error);
    }
  }

  async restoreRuleVersion(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await pricingRepository.restoreRuleVersion(
        getActor(req),
        parseId(req.params.id),
        parseId(req.params.versionNumber),
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async createDiscount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createDiscount(
        getActor(req),
        req.body,
        getRequestMeta(req),
      );
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updateDiscount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await pricingRepository.updateDiscount(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  }

  async createTaxRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = await pricingRepository.createTaxRate(
        getActor(req),
        req.body,
        getRequestMeta(req),
      );
      res.status(201).json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
  }

  async updateTaxRate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await pricingRepository.updateTaxRate(
        getActor(req),
        parseId(req.params.id),
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  }

  async auditLogs(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const items = await pricingRepository.getPricingAuditLogs(80);
      res.status(200).json({ success: true, data: { items } });
    } catch (error) {
      next(error);
    }
  }

  async inventoryCostComparison(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await pricingService.getInventoryCostComparison();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}

export const pricingController = new PricingController();
