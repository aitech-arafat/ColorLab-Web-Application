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

  async getInventoryCostComparison() {
    const { queryRows } = await import('../../config/database.js');
    const [policyRows, rows] = await Promise.all([
      queryRows<any[]>(
        `SELECT setting_value FROM settings WHERE setting_key = 'inventory_valuation_method' LIMIT 1`,
      ),
      queryRows<any[]>(
        `SELECT pr.id AS paper_rate_id, pt.id AS paper_type_id, pt.name_en AS paper_type_name_en,
                pt.name_bn AS paper_type_name_bn, pr.gsm, pr.sheet_size_label,
                pr.cost_per_sheet AS pricing_cost_per_sheet, pr.purchase_rate AS pricing_purchase_rate,
                ii.id AS inventory_item_id, ii.sku, ii.name_en AS inventory_item_name_en,
                ii.average_unit_cost, ii.last_purchase_cost, ii.sheets_per_ream,
                COALESCE(SUM(sb.quantity_on_hand), 0) AS on_hand_qty,
                mu.unit_code AS inventory_unit_code,
                sup.name AS preferred_supplier_name,
                si.last_unit_price AS supplier_last_price
         FROM paper_rates pr
         JOIN paper_types pt ON pt.id = pr.paper_type_id
         LEFT JOIN inventory_items ii
           ON ii.paper_type_id = pr.paper_type_id
          AND (ii.gsm IS NULL OR ii.gsm = pr.gsm)
          AND ii.deleted_at IS NULL
          AND ii.archived_at IS NULL
         LEFT JOIN measurement_units mu ON mu.id = ii.unit_id
         LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id
         LEFT JOIN suppliers sup ON sup.id = ii.preferred_supplier_id
         LEFT JOIN supplier_items si ON si.supplier_id = ii.preferred_supplier_id AND si.inventory_item_id = ii.id
         WHERE pr.is_active = 1
         GROUP BY pr.id, pt.id, pr.gsm, pr.sheet_size_label, pr.cost_per_sheet, pr.purchase_rate,
                  ii.id, ii.sku, ii.name_en, ii.average_unit_cost, ii.last_purchase_cost,
                  ii.sheets_per_ream, mu.unit_code, sup.name, si.last_unit_price
         ORDER BY pt.name_en ASC, pr.gsm ASC
         LIMIT 60`,
      ),
    ]);

    const valMethod = String(policyRows[0]?.setting_value ?? 'unconfigured');
    const valuationConfigured = valMethod === 'weighted_average' || valMethod === 'fifo';

    return {
      readOnly: true,
      valuationMethod: valuationConfigured ? valMethod : 'unconfigured',
      noteEn:
        'Read-only comparison between configured paper pricing rates and live inventory costs. Public and customer selling calculations are never auto-overwritten.',
      noteBn:
        'প্রাইসিং পেপার রেট ও লাইভ ইনভেন্টরি খরচের শুধুমাত্র পাঠযোগ্য তুলনা। পাবলিক বা কাস্টমার বিক্রয়মূল্য স্বয়ংক্রিয়ভাবে পরিবর্তিত হয় না।',
      items: rows.map((r) => {
        const pricingCost = Number(r.pricing_cost_per_sheet ?? 0);
        const invCost =
          valuationConfigured && r.average_unit_cost !== null && r.average_unit_cost !== undefined
            ? Number(r.average_unit_cost)
            : null;
        const variancePercent =
          invCost !== null && pricingCost > 0
            ? Number((((invCost - pricingCost) / pricingCost) * 100).toFixed(2))
            : null;
        return {
          paperRateId: Number(r.paper_rate_id),
          paperTypeNameEn: String(r.paper_type_name_en),
          paperTypeNameBn: String(r.paper_type_name_bn),
          gsm: Number(r.gsm),
          sheetSizeLabel: r.sheet_size_label ? String(r.sheet_size_label) : null,
          pricingCostPerSheet: pricingCost,
          pricingPurchaseRate: r.pricing_purchase_rate !== null ? Number(r.pricing_purchase_rate) : null,
          inventoryItemId: r.inventory_item_id ? Number(r.inventory_item_id) : null,
          inventorySku: r.sku ? String(r.sku) : null,
          inventoryItemNameEn: r.inventory_item_name_en ? String(r.inventory_item_name_en) : null,
          inventoryUnitCode: r.inventory_unit_code ? String(r.inventory_unit_code) : null,
          inventoryAverageCost: invCost,
          inventoryLastPurchaseCost:
            r.last_purchase_cost !== null && r.last_purchase_cost !== undefined
              ? Number(r.last_purchase_cost)
              : null,
          preferredSupplierName: r.preferred_supplier_name ? String(r.preferred_supplier_name) : null,
          supplierLastPrice: r.supplier_last_price !== null ? Number(r.supplier_last_price) : null,
          onHandQty: Number(r.on_hand_qty ?? 0),
          variancePercent,
        };
      }),
    };
  }
}

export const pricingService = new PricingService();
