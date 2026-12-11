import { checkDatabaseReadiness } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';
import type { AuthContextData } from '../auth/auth.types.js';
import {
  buildSnapshotIntegrityHash,
  calculateDynamicPrice,
} from './pricing.engine.js';
import { pricingRepository } from './pricing.repository.js';
import type {
  PricingCalculationInput,
  PricingCalculationOutput,
} from './pricing.types.js';

export interface PublicPricingResponse {
  status: PricingCalculationOutput['status'];
  reasonCode: string | null;
  reasonMessageEn: string | null;
  reasonMessageBn: string | null;
  currency: 'BDT';
  currencySymbol: '৳';
  pricingMethod: PricingCalculationOutput['pricingMethod'];
  productId: number;
  productVersion: number;
  ruleVersionNumber: number | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  customerChargesTotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  isTaxInclusive: boolean;
  taxCode: string | null;
  taxRatePercent: number;
  estimatedTotal: number;
  minimumOrderChargeApplied: boolean;
  priceValidUntil: string;
  publicBreakdown: PricingCalculationOutput['publicBreakdown'];
  snapshotUuid?: string;
}

export function stripConfidentialPricingFields(
  out: PricingCalculationOutput,
  snapshotUuid?: string,
): PublicPricingResponse {
  return {
    status: out.status,
    reasonCode: out.reasonCode,
    reasonMessageEn: out.reasonMessageEn,
    reasonMessageBn: out.reasonMessageBn,
    currency: out.currency,
    currencySymbol: out.currencySymbol,
    pricingMethod: out.pricingMethod,
    productId: out.productId,
    productVersion: out.productVersion,
    ruleVersionNumber: out.ruleVersionNumber,
    quantity: out.quantity,
    unitPrice: out.unitPrice,
    subtotal: out.subtotal,
    customerChargesTotal: out.customerChargesTotal,
    discountAmount: out.discountAmount,
    taxableAmount: out.taxableAmount,
    taxAmount: out.taxAmount,
    isTaxInclusive: out.isTaxInclusive,
    taxCode: out.taxCode,
    taxRatePercent: out.taxRatePercent,
    estimatedTotal: out.estimatedTotal,
    minimumOrderChargeApplied: out.minimumOrderChargeApplied,
    priceValidUntil: out.priceValidUntil,
    publicBreakdown: out.publicBreakdown,
    ...(snapshotUuid ? { snapshotUuid } : {}),
  };
}

export class PricingService {
  async calculatePublic(input: {
    productSlug?: string;
    productId?: number;
    quantity: number;
    width?: number | null;
    height?: number | null;
    dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
    pageCount?: number | null;
    sideMode?: 'single_side' | 'double_side';
    colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
    paperTypeId?: number | null;
    gsm?: number | null;
    coverPaperTypeId?: number | null;
    coverGsm?: number | null;
    finishingOptionIds?: number[];
    finishingOptionCodes?: string[];
    isUrgent?: boolean;
    includeDesignService?: boolean;
    selections?: Record<string, string | number | boolean | string[]>;
    saveSnapshot?: boolean;
  }): Promise<PublicPricingResponse> {
    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);
    if (readiness.status !== 'ready') {
      return {
        status: 'pricing_unavailable',
        reasonCode: 'DATABASE_NOT_READY',
        reasonMessageEn: 'Live MySQL pricing database is not yet initialized.',
        reasonMessageBn: 'লাইভ প্রাইসিং ডাটাবেজ এখনো প্রস্তুত নয়।',
        currency: 'BDT',
        currencySymbol: '৳',
        pricingMethod: 'manual_quote',
        productId: input.productId ?? 0,
        productVersion: 1,
        ruleVersionNumber: null,
        quantity: input.quantity,
        unitPrice: 0,
        subtotal: 0,
        customerChargesTotal: 0,
        discountAmount: 0,
        taxableAmount: 0,
        taxAmount: 0,
        isTaxInclusive: false,
        taxCode: null,
        taxRatePercent: 0,
        estimatedTotal: 0,
        minimumOrderChargeApplied: false,
        priceValidUntil: new Date(Date.now() + 3600 * 1000).toISOString(),
        publicBreakdown: [],
      };
    }

    if (!input.productId && !input.productSlug) {
      throw new AppError('Product slug or product ID is required.', 400, 'VALIDATION_ERROR');
    }

    const product = await pricingRepository.getProductForPricing({
      id: input.productId,
      slug: input.productSlug,
      includeInactive: false,
    });
    if (!product) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }

    const dataset = await pricingRepository.loadEngineDataset();
    const calcInput: PricingCalculationInput = {
      product,
      quantity: input.quantity,
      width: input.width,
      height: input.height,
      dimensionUnit: input.dimensionUnit,
      pageCount: input.pageCount,
      sideMode: input.sideMode,
      colorMode: input.colorMode,
      paperTypeId: input.paperTypeId,
      gsm: input.gsm,
      coverPaperTypeId: input.coverPaperTypeId,
      coverGsm: input.coverGsm,
      finishingOptionIds: input.finishingOptionIds,
      finishingOptionCodes: input.finishingOptionCodes,
      isUrgent: input.isUrgent,
      includeDesignService: input.includeDesignService,
      selections: input.selections,
      // Explicitly prohibit any manual override or internal group rate on public storefront
      manualPriceOverrideTotal: null,
    };

    const output = calculateDynamicPrice(calcInput, dataset);

    let snapshotUuid: string | undefined;
    if (input.saveSnapshot && output.status === 'calculated') {
      const hash = buildSnapshotIntegrityHash({
        productId: output.productId,
        ruleId: output.ruleId,
        ruleVersionNumber: output.ruleVersionNumber,
        quantity: output.quantity,
        estimatedTotal: output.estimatedTotal,
        rateVersions: output.rateVersions,
      });
      snapshotUuid = await pricingRepository.savePricingSnapshot({
        input: calcInput,
        output,
        isInternal: false,
        actorUserId: null,
        integrityHash: hash,
      });
    }

    return stripConfidentialPricingFields(output, snapshotUuid);
  }

  async calculateInternal(
    actor: AuthContextData,
    input: {
      productSlug?: string;
      productId?: number;
      quantity: number;
      width?: number | null;
      height?: number | null;
      dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
      pageCount?: number | null;
      sideMode?: 'single_side' | 'double_side';
      colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
      paperTypeId?: number | null;
      gsm?: number | null;
      coverPaperTypeId?: number | null;
      coverGsm?: number | null;
      machineId?: number | null;
      finishingOptionIds?: number[];
      finishingOptionCodes?: string[];
      isUrgent?: boolean;
      includeDesignService?: boolean;
      customerGroupId?: number | null;
      selectedAdditionalCostCodes?: string[];
      manualPriceOverrideTotal?: number | null;
      selections?: Record<string, string | number | boolean | string[]>;
      saveSnapshot?: boolean;
    },
  ) {
    const canViewCosts =
      actor.roles.includes('super_admin') || actor.permissions.includes('pricing.view_costs');
    const canViewMargins =
      actor.roles.includes('super_admin') || actor.permissions.includes('pricing.view_margins');
    const canOverride =
      actor.roles.includes('super_admin') || actor.permissions.includes('pricing.override_price');

    if (
      input.manualPriceOverrideTotal !== undefined &&
      input.manualPriceOverrideTotal !== null &&
      !canOverride
    ) {
      throw new AppError(
        'You do not have permission (pricing.override_price) to apply a custom price override.',
        403,
        'FORBIDDEN',
      );
    }

    if (!input.productId && !input.productSlug) {
      throw new AppError('Product slug or product ID is required.', 400, 'VALIDATION_ERROR');
    }

    const product = await pricingRepository.getProductForPricing({
      id: input.productId,
      slug: input.productSlug,
      includeInactive: true,
    });
    if (!product) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }

    const dataset = await pricingRepository.loadEngineDataset();
    const calcInput: PricingCalculationInput = {
      product,
      quantity: input.quantity,
      width: input.width,
      height: input.height,
      dimensionUnit: input.dimensionUnit,
      pageCount: input.pageCount,
      sideMode: input.sideMode,
      colorMode: input.colorMode,
      paperTypeId: input.paperTypeId,
      gsm: input.gsm,
      coverPaperTypeId: input.coverPaperTypeId,
      coverGsm: input.coverGsm,
      machineId: input.machineId,
      finishingOptionIds: input.finishingOptionIds,
      finishingOptionCodes: input.finishingOptionCodes,
      isUrgent: input.isUrgent,
      includeDesignService: input.includeDesignService,
      customerGroupId: input.customerGroupId,
      selectedAdditionalCostCodes: input.selectedAdditionalCostCodes,
      manualPriceOverrideTotal: input.manualPriceOverrideTotal,
      selections: input.selections,
    };

    const output = calculateDynamicPrice(calcInput, dataset);

    let snapshotUuid: string | undefined;
    if (input.saveSnapshot && output.status === 'calculated') {
      const hash = buildSnapshotIntegrityHash({
        productId: output.productId,
        ruleId: output.ruleId,
        ruleVersionNumber: output.ruleVersionNumber,
        quantity: output.quantity,
        estimatedTotal: output.estimatedTotal,
        rateVersions: output.rateVersions,
      });
      snapshotUuid = await pricingRepository.savePricingSnapshot({
        input: calcInput,
        output,
        isInternal: true,
        actorUserId: actor.user.id,
        integrityHash: hash,
      });
    }

    // Filter confidential fields per caller's RBAC permissions
    if (!canViewCosts && !canViewMargins) {
      return stripConfidentialPricingFields(output, snapshotUuid);
    }

    const sanitizedBreakdown = output.internalCostBreakdown
      ? {
          ...output.internalCostBreakdown,
          ...(canViewCosts
            ? {}
            : {
                rawPaperCost: undefined,
                paperWastageCost: undefined,
                printingImpressionCost: undefined,
                plateAndSetupCost: undefined,
                finishingCost: undefined,
                additionalProductionCost: undefined,
                totalProductionCost: undefined,
                components: [],
              }),
          ...(canViewMargins
            ? {}
            : {
                profitAmount: undefined,
                markupPercentEffective: undefined,
                grossMarginPercentEffective: undefined,
              }),
        }
      : null;

    return {
      ...output,
      internalCostBreakdown: sanitizedBreakdown,
      ...(snapshotUuid ? { snapshotUuid } : {}),
    };
  }
}

export const pricingService = new PricingService();
