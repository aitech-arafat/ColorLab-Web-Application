import crypto from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  executeWithConnection,
  queryRows,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { computeCostPerSheetFromPurchase } from './pricing.decimal.js';
import type { PricingEngineDataset } from './pricing.engine.js';
import { validateTierOverlaps } from './pricing.rules.js';
import type {
  AdditionalProductionCostRecord,
  DiscountRuleRecord,
  FinishingOptionRecord,
  FinishingRateRecord,
  ImpositionConfig,
  PaperRateRecord,
  PaperTypeRecord,
  PricingCalculationInput,
  PricingCalculationOutput,
  PricingMethod,
  PricingRuleComponentsConfig,
  PricingRuleRecord,
  PrintingMachineRecord,
  PrintingRateRecord,
  QuantityTierRecord,
  TaxRateRecord,
} from './pricing.types.js';

function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const s = String(val).trim();
  if (!s) return null;
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? s : parsed.toISOString();
}

function toMysqlDateTime(val: string | null | undefined): string | null {
  if (!val) return null;
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 19).replace('T', ' ');
}

function optSql(val: unknown): SqlParam {
  if (val === undefined || val === null || val === '') return null;
  if (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean' ||
    val instanceof Date
  ) {
    return val;
  }
  return String(val);
}

function formulaTypeFromMethod(
  method: PricingMethod,
): 'sheet_offset' | 'digital_click' | 'area_sqft' | 'unit_tier' | 'manual_quote' {
  switch (method) {
    case 'manual_quote':
      return 'manual_quote';
    case 'area_based':
    case 'dimension_based':
      return 'area_sqft';
    case 'quantity_tier':
    case 'quantity_based':
    case 'per_unit':
    case 'fixed':
      return 'unit_tier';
    case 'paper_consumption':
    case 'per_sheet':
    case 'material_based':
      return 'sheet_offset';
    default:
      return 'digital_click';
  }
}

export class PricingRepository {
  private async writeAuditLog(
    conn: PoolConnection,
    actor: AuthContextData,
    actionType: string,
    entityType: string,
    entityId: number | string,
    summary: string,
    oldValues: unknown,
    newValues: unknown,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await executeWithConnection(
      conn,
      `INSERT INTO system_audit_logs (
         actor_user_id, module_key, action_type, entity_type, entity_id,
         summary, old_values_json, new_values_json, ip_address, user_agent
       ) VALUES (?, 'pricing_engine', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actor.user.id,
        actionType,
        entityType,
        String(entityId),
        summary,
        oldValues ? JSON.stringify(redactSensitiveData(oldValues)) : null,
        newValues ? JSON.stringify(redactSensitiveData(newValues)) : null,
        meta.ipAddress,
        meta.userAgent.slice(0, 500),
      ],
    );
  }

  async loadEngineDataset(): Promise<PricingEngineDataset> {
    const [
      ruleRows,
      tierRows,
      paperRateRows,
      machineRows,
      printingRateRows,
      finishingOptRows,
      finishingRateRows,
      additionalCostRows,
      discountRows,
      taxRateRows,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>('SELECT * FROM pricing_rules ORDER BY priority ASC, id DESC'),
      queryRows<RowDataPacket[]>(
        'SELECT * FROM quantity_tiers WHERE is_active = 1 ORDER BY min_quantity ASC, id ASC',
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pr.*, pt.code AS paper_code, pt.name_en AS paper_name_en, pt.name_bn AS paper_name_bn
         FROM paper_rates pr
         INNER JOIN paper_types pt ON pt.id = pr.paper_type_id
         ORDER BY pr.effective_from DESC, pr.id DESC`,
      ),
      queryRows<RowDataPacket[]>('SELECT * FROM printing_machines ORDER BY id ASC'),
      queryRows<RowDataPacket[]>(
        `SELECT pr.*, pm.machine_code, pm.name AS machine_name
         FROM printing_rates pr
         INNER JOIN printing_machines pm ON pm.id = pr.machine_id
         ORDER BY pr.priority ASC, pr.id DESC`,
      ),
      queryRows<RowDataPacket[]>('SELECT * FROM finishing_options ORDER BY id ASC'),
      queryRows<RowDataPacket[]>(
        `SELECT fr.*, fo.code AS finishing_code, fo.name_en AS finishing_name_en, fo.name_bn AS finishing_name_bn
         FROM finishing_rates fr
         INNER JOIN finishing_options fo ON fo.id = fr.finishing_option_id
         ORDER BY fr.id DESC`,
      ),
      queryRows<RowDataPacket[]>('SELECT * FROM additional_production_costs ORDER BY id ASC'),
      queryRows<RowDataPacket[]>('SELECT * FROM discounts ORDER BY priority ASC, id DESC'),
      queryRows<RowDataPacket[]>('SELECT * FROM tax_rates ORDER BY calculation_order ASC, id ASC'),
    ]);

    const tiers: QuantityTierRecord[] = tierRows.map((row) => ({
      id: Number(row.id),
      pricingRuleId: row.pricing_rule_id ? Number(row.pricing_rule_id) : null,
      productId: row.product_id ? Number(row.product_id) : null,
      categoryId: row.category_id ? Number(row.category_id) : null,
      minQuantity: Number(row.min_quantity),
      maxQuantity: row.max_quantity !== null ? Number(row.max_quantity) : null,
      calculationMode: (row.calculation_mode || 'single_tier') as QuantityTierRecord['calculationMode'],
      unitPriceOverride:
        row.unit_price_override !== null && row.unit_price_override !== undefined
          ? Number(row.unit_price_override)
          : null,
      discountPercent: Number(row.discount_percent ?? 0),
      fixedDiscountAmount: Number(row.fixed_discount_amount ?? 0),
      effectiveFrom: toIsoOrNull(row.effective_from),
      effectiveTo: toIsoOrNull(row.effective_to),
      isActive: Boolean(row.is_active ?? 1),
    }));

    const rules: PricingRuleRecord[] = ruleRows.map((row) => ({
      id: Number(row.id),
      productId: row.product_id ? Number(row.product_id) : null,
      categoryId: row.category_id ? Number(row.category_id) : null,
      ruleName: String(row.rule_name),
      description: row.description ? String(row.description) : null,
      formulaType: row.formula_type as PricingRuleRecord['formulaType'],
      pricingMethod: (row.pricing_method || 'hybrid') as PricingMethod,
      defaultMachineId: row.default_machine_id ? Number(row.default_machine_id) : null,
      minimumOrderQuantity: Number(row.minimum_order_quantity ?? 1),
      minimumOrderCharge: Number(row.minimum_order_charge ?? 0),
      baseSetupCost: Number(row.base_setup_cost ?? 0),
      designCostDefault: Number(row.design_cost_default ?? 0),
      packagingCostDefault: Number(row.packaging_cost_default ?? 0),
      wastagePercent: Number(row.wastage_percent ?? 0),
      sellingStrategy: (row.selling_strategy || 'markup_percent') as PricingRuleRecord['sellingStrategy'],
      profitMarginPercent: Number(row.profit_margin_percent ?? 0),
      fixedProfitAmount: Number(row.fixed_profit_amount ?? 0),
      minimumSellingPrice:
        row.minimum_selling_price !== null && row.minimum_selling_price !== undefined
          ? Number(row.minimum_selling_price)
          : null,
      belowCostProtection: Boolean(row.below_cost_protection ?? 1),
      urgentSurchargePercent: Number(row.urgent_surcharge_percent ?? 0),
      roundingMode: (row.rounding_mode || 'nearest_1') as PricingRuleRecord['roundingMode'],
      taxRateId: row.tax_rate_id ? Number(row.tax_rate_id) : null,
      isTaxExempt: Boolean(row.is_tax_exempt ?? 0),
      impositionConfig: parseJson<ImpositionConfig>(row.imposition_config_json, {}),
      conditions: parseJson<PricingRuleRecord['conditions']>(row.conditions_json, []),
      componentsConfig: parseJson<PricingRuleComponentsConfig>(row.components_json, {}),
      priority: Number(row.priority ?? 100),
      activeVersionNumber: Number(row.active_version_number ?? 1),
      versionStatus: (row.version_status || 'draft') as PricingRuleRecord['versionStatus'],
      effectiveFrom: toIsoOrNull(row.effective_from),
      effectiveTo: toIsoOrNull(row.effective_to),
      isActive: Boolean(row.is_active),
      tiers: tiers.filter((t) => t.pricingRuleId === Number(row.id)),
    }));

    const paperRates: PaperRateRecord[] = paperRateRows.map((row) => ({
      id: Number(row.id),
      paperTypeId: Number(row.paper_type_id),
      paperCode: String(row.paper_code ?? ''),
      paperNameEn: String(row.paper_name_en ?? ''),
      paperNameBn: String(row.paper_name_bn ?? ''),
      gsm: Number(row.gsm),
      sheetWidthInch: Number(row.sheet_width_inch),
      sheetHeightInch: Number(row.sheet_height_inch),
      sheetUnit: (row.sheet_unit || 'inch') as PaperRateRecord['sheetUnit'],
      purchaseUnit: (row.purchase_unit || 'sheet') as PaperRateRecord['purchaseUnit'],
      sheetsPerReam: row.sheets_per_ream ? Number(row.sheets_per_ream) : null,
      conversionFactor: Number(row.conversion_factor ?? 1),
      purchaseRate: row.purchase_rate !== null && row.purchase_rate !== undefined ? Number(row.purchase_rate) : null,
      costPerSheet: Number(row.cost_per_sheet),
      wastagePercent: Number(row.wastage_percent ?? 0),
      supplierId: row.supplier_id ? Number(row.supplier_id) : null,
      isActive: Boolean(row.is_active),
      effectiveFrom: toIsoOrNull(row.effective_from) ?? new Date().toISOString(),
      effectiveTo: toIsoOrNull(row.effective_to),
      notes: row.notes ? String(row.notes) : null,
    }));

    const machines: PrintingMachineRecord[] = machineRows.map((row) => ({
      id: Number(row.id),
      machineCode: String(row.machine_code),
      name: String(row.name),
      machineType: row.machine_type as PrintingMachineRecord['machineType'],
      printingTechnology: (row.printing_technology || row.machine_type || 'offset') as PrintingMachineRecord['printingTechnology'],
      minWidthInch: row.min_width_inch !== null && row.min_width_inch !== undefined ? Number(row.min_width_inch) : null,
      minHeightInch: row.min_height_inch !== null && row.min_height_inch !== undefined ? Number(row.min_height_inch) : null,
      maxWidthInch: row.max_width_inch !== null && row.max_width_inch !== undefined ? Number(row.max_width_inch) : null,
      maxHeightInch: row.max_height_inch !== null && row.max_height_inch !== undefined ? Number(row.max_height_inch) : null,
      supportedMaterials: parseJson<string[]>(row.supported_materials_json, []),
      minGsm: row.min_gsm ? Number(row.min_gsm) : null,
      maxGsm: row.max_gsm ? Number(row.max_gsm) : null,
      supportedColors: parseJson<PrintingMachineRecord['supportedColors']>(row.supported_colors_json, ['full_color_cmyk']),
      supportedSides: parseJson<PrintingMachineRecord['supportedSides']>(row.supported_sides_json, ['single_side', 'double_side']),
      plateSetupCost: Number(row.plate_setup_cost ?? 0),
      minimumRunCharge: Number(row.minimum_run_charge ?? 0),
      hourlyRate: Number(row.hourly_rate ?? 0),
      capacityPerHour: row.capacity_per_hour ? Number(row.capacity_per_hour) : null,
      wastagePercent: Number(row.wastage_percent ?? 0),
      isActive: Boolean(row.is_active),
      notes: row.notes ? String(row.notes) : null,
    }));

    const printingRates: PrintingRateRecord[] = printingRateRows.map((row) => ({
      id: Number(row.id),
      machineId: Number(row.machine_id),
      machineCode: String(row.machine_code ?? ''),
      machineName: String(row.machine_name ?? ''),
      printingTechnology: (row.printing_technology || 'offset') as PrintingRateRecord['printingTechnology'],
      colorMode: row.color_mode as PrintingRateRecord['colorMode'],
      sideMode: row.side_mode as PrintingRateRecord['sideMode'],
      rateBasis: (row.rate_basis || 'per_impression') as PrintingRateRecord['rateBasis'],
      materialType: row.material_type ? String(row.material_type) : null,
      paperTypeId: row.paper_type_id ? Number(row.paper_type_id) : null,
      minGsm: row.min_gsm ? Number(row.min_gsm) : null,
      maxGsm: row.max_gsm ? Number(row.max_gsm) : null,
      minQuantity: Number(row.min_quantity ?? 1),
      maxQuantity: row.max_quantity ? Number(row.max_quantity) : null,
      categoryId: row.category_id ? Number(row.category_id) : null,
      productId: row.product_id ? Number(row.product_id) : null,
      ratePerImpression: Number(row.rate_per_impression ?? 0),
      rateAmount: Number(row.rate_amount ?? row.rate_per_impression ?? 0),
      minimumImpressionCharge: Number(row.minimum_impression_charge ?? 0),
      laborCostPerBatch: Number(row.labor_cost_per_batch ?? 0),
      setupCharge: Number(row.setup_charge ?? 0),
      isActive: Boolean(row.is_active),
      effectiveFrom: toIsoOrNull(row.effective_from) ?? new Date().toISOString(),
      effectiveTo: toIsoOrNull(row.effective_to),
      priority: Number(row.priority ?? 100),
      notes: row.notes ? String(row.notes) : null,
    }));

    const finishingOptions: FinishingOptionRecord[] = finishingOptRows.map((row) => ({
      id: Number(row.id),
      code: String(row.code),
      category: row.category as FinishingOptionRecord['category'],
      nameEn: String(row.name_en),
      nameBn: String(row.name_bn),
      isActive: Boolean(row.is_active),
    }));

    const finishingRates: FinishingRateRecord[] = finishingRateRows.map((row) => ({
      id: Number(row.id),
      finishingOptionId: Number(row.finishing_option_id),
      finishingCode: String(row.finishing_code ?? ''),
      finishingNameEn: String(row.finishing_name_en ?? ''),
      finishingNameBn: String(row.finishing_name_bn ?? ''),
      chargeBasis: row.charge_basis as FinishingRateRecord['chargeBasis'],
      rateAmount: Number(row.rate_amount),
      minimumCharge: Number(row.minimum_charge ?? 0),
      setupCharge: Number(row.setup_charge ?? 0),
      wastagePercent: Number(row.wastage_percent ?? 0),
      isActive: Boolean(row.is_active),
      effectiveFrom: toIsoOrNull(row.effective_from) ?? new Date().toISOString(),
      effectiveTo: toIsoOrNull(row.effective_to),
      notes: row.notes ? String(row.notes) : null,
    }));

    const additionalCosts: AdditionalProductionCostRecord[] = additionalCostRows.map((row) => ({
      id: Number(row.id),
      costCode: String(row.cost_code),
      nameEn: String(row.name_en),
      nameBn: String(row.name_bn),
      costCategory: row.cost_category as AdditionalProductionCostRecord['costCategory'],
      calculationBasis: row.calculation_basis as AdditionalProductionCostRecord['calculationBasis'],
      applicability: row.applicability as AdditionalProductionCostRecord['applicability'],
      amountOrRate: Number(row.amount_or_rate),
      productId: row.product_id ? Number(row.product_id) : null,
      categoryId: row.category_id ? Number(row.category_id) : null,
      isCustomerVisible: Boolean(row.is_customer_visible),
      isInternalCost: Boolean(row.is_internal_cost),
      effectiveFrom: toIsoOrNull(row.effective_from),
      effectiveTo: toIsoOrNull(row.effective_to),
      isActive: Boolean(row.is_active),
    }));

    const discounts: DiscountRuleRecord[] = discountRows.map((row) => ({
      id: Number(row.id),
      nameEn: String(row.name_en),
      nameBn: String(row.name_bn),
      discountType: row.discount_type as DiscountRuleRecord['discountType'],
      discountValue: Number(row.discount_value),
      scope: (row.scope || 'product') as DiscountRuleRecord['scope'],
      productId: row.product_id ? Number(row.product_id) : null,
      categoryId: row.category_id ? Number(row.category_id) : null,
      customerGroupId: row.customer_group_id ? Number(row.customer_group_id) : null,
      minPurchaseAmount: row.min_purchase_amount !== null ? Number(row.min_purchase_amount) : null,
      maxDiscountAmount: row.max_discount_amount !== null ? Number(row.max_discount_amount) : null,
      stackMode: (row.stack_mode || 'exclusive') as DiscountRuleRecord['stackMode'],
      priority: Number(row.priority ?? 100),
      startsAt: toIsoOrNull(row.starts_at),
      endsAt: toIsoOrNull(row.ends_at),
      isActive: Boolean(row.is_active),
    }));

    const taxRates: TaxRateRecord[] = taxRateRows.map((row) => ({
      id: Number(row.id),
      code: String(row.code),
      nameEn: String(row.name_en),
      nameBn: String(row.name_bn),
      ratePercent: Number(row.rate_percent),
      isInclusive: Boolean(row.is_inclusive),
      isActive: Boolean(row.is_active),
      effectiveFrom: toIsoOrNull(row.effective_from),
      effectiveTo: toIsoOrNull(row.effective_to),
      calculationOrder: Number(row.calculation_order ?? 10),
    }));

    return {
      rules,
      tiers,
      paperRates,
      machines,
      printingRates,
      finishingOptions,
      finishingRates,
      additionalCosts,
      discounts,
      taxRates,
    };
  }

  async getProductForPricing(identifier: { id?: number; slug?: string; includeInactive?: boolean }) {
    const whereClause = identifier.id
      ? 'p.id = ?'
      : 'p.slug = ?';
    const param = identifier.id ?? identifier.slug ?? '';
    const statusClause = identifier.includeInactive ? 'p.deleted_at IS NULL' : "p.status = 'active' AND p.deleted_at IS NULL";

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
         p.id, p.sku, p.slug, p.category_id, p.pricing_mode, p.product_type,
         p.minimum_quantity, p.maximum_quantity, p.quantity_increment,
         p.base_price, p.tax_rate_id, p.is_discount_eligible, p.is_urgent_eligible,
         p.requires_artwork, p.version,
         pt_en.name AS name_en, pt_bn.name AS name_bn
       FROM products p
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       WHERE ${whereClause} AND ${statusClause}
       LIMIT 1`,
      [param],
    );
    const row = rows[0];
    if (!row) return null;

    return {
      id: Number(row.id),
      sku: String(row.sku ?? ''),
      slug: String(row.slug),
      categoryId: Number(row.category_id),
      pricingMode: row.pricing_mode as 'calculated' | 'manual_quote' | 'hybrid',
      productType: String(row.product_type || 'standard_print'),
      minimumQuantity: Number(row.minimum_quantity ?? 1),
      maximumQuantity: row.maximum_quantity !== null ? Number(row.maximum_quantity) : null,
      quantityIncrement: Number(row.quantity_increment ?? 1),
      basePrice: row.base_price !== null && row.base_price !== undefined ? Number(row.base_price) : null,
      taxRateId: row.tax_rate_id ? Number(row.tax_rate_id) : null,
      isDiscountEligible: Boolean(row.is_discount_eligible ?? 1),
      isUrgentEligible: Boolean(row.is_urgent_eligible ?? 0),
      requiresArtwork: Boolean(row.requires_artwork ?? 0),
      version: Number(row.version ?? 1),
      nameEn: String(row.name_en ?? row.slug),
      nameBn: String(row.name_bn ?? row.name_en ?? row.slug),
    };
  }

  async getOverview(): Promise<{
    counts: {
      paperTypes: number;
      activePaperRates: number;
      machines: number;
      activePrintingRates: number;
      finishingOptions: number;
      activeFinishingRates: number;
      additionalCosts: number;
      publishedRules: number;
      draftRules: number;
      activeDiscounts: number;
      activeTaxRates: number;
      snapshotsCount: number;
    };
    paperTypes: PaperTypeRecord[];
    finishingOptions: FinishingOptionRecord[];
    dataset: PricingEngineDataset;
  }> {
    const [paperTypeRows, snapRows, dataset] = await Promise.all([
      queryRows<RowDataPacket[]>('SELECT * FROM paper_types ORDER BY id ASC'),
      queryRows<RowDataPacket[]>('SELECT COUNT(*) AS total FROM pricing_snapshots'),
      this.loadEngineDataset(),
    ]);

    const paperTypes: PaperTypeRecord[] = paperTypeRows.map((row) => ({
      id: Number(row.id),
      code: String(row.code),
      nameEn: String(row.name_en),
      nameBn: String(row.name_bn),
      description: row.description ? String(row.description) : null,
      isActive: Boolean(row.is_active),
    }));

    return {
      counts: {
        paperTypes: paperTypes.length,
        activePaperRates: dataset.paperRates.filter((r) => r.isActive).length,
        machines: dataset.machines.filter((m) => m.isActive).length,
        activePrintingRates: dataset.printingRates.filter((r) => r.isActive).length,
        finishingOptions: dataset.finishingOptions.length,
        activeFinishingRates: dataset.finishingRates.filter((r) => r.isActive).length,
        additionalCosts: dataset.additionalCosts.filter((c) => c.isActive).length,
        publishedRules: dataset.rules.filter((r) => r.versionStatus === 'published' && r.isActive).length,
        draftRules: dataset.rules.filter((r) => r.versionStatus === 'draft').length,
        activeDiscounts: dataset.discounts.filter((d) => d.isActive).length,
        activeTaxRates: dataset.taxRates.filter((t) => t.isActive).length,
        snapshotsCount: Number(snapRows[0]?.total ?? 0),
      },
      paperTypes,
      finishingOptions: dataset.finishingOptions,
      dataset,
    };
  }

  async createPaperRate(
    actor: AuthContextData,
    input: {
      paperTypeId: number;
      gsm: number;
      sheetWidthInch: number;
      sheetHeightInch: number;
      sheetUnit: 'inch' | 'cm' | 'mm';
      purchaseUnit: 'sheet' | 'ream' | 'kg' | 'pack';
      sheetsPerReam?: number | null;
      conversionFactor: number;
      purchaseRate?: number | null;
      costPerSheet?: number;
      wastagePercent: number;
      supplierId?: number | null;
      effectiveFrom?: string;
      effectiveTo?: string | null;
      notes?: string | null;
      isActive: boolean;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const resolvedCostPerSheet =
      input.purchaseRate !== undefined && input.purchaseRate !== null
        ? computeCostPerSheetFromPurchase({
            purchaseUnit: input.purchaseUnit,
            purchaseRate: input.purchaseRate,
            sheetsPerReam: input.sheetsPerReam,
            conversionFactor: input.conversionFactor,
          })
        : Number(input.costPerSheet ?? 0);

    return withTransaction(async (conn) => {
      const result = await executeWithConnection(
        conn,
        `INSERT INTO paper_rates (
           paper_type_id, gsm, sheet_width_inch, sheet_height_inch, sheet_unit,
           purchase_unit, sheets_per_ream, conversion_factor, purchase_rate,
           cost_per_sheet, wastage_percent, supplier_id, is_active,
           effective_from, effective_to, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?)`,
        [
          input.paperTypeId,
          input.gsm,
          input.sheetWidthInch,
          input.sheetHeightInch,
          input.sheetUnit,
          input.purchaseUnit,
          input.sheetsPerReam ?? null,
          input.conversionFactor,
          input.purchaseRate ?? null,
          resolvedCostPerSheet,
          input.wastagePercent,
          input.supplierId ?? null,
          input.isActive ? 1 : 0,
          toMysqlDateTime(input.effectiveFrom),
          toMysqlDateTime(input.effectiveTo),
          input.notes ?? null,
          actor.user.id,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'paper_rate.created',
        'paper_rates',
        result.insertId,
        `Created paper rate (${input.gsm} GSM, ৳${resolvedCostPerSheet}/sheet)`,
        null,
        { ...input, costPerSheet: resolvedCostPerSheet },
        meta,
      );
      return result.insertId;
    });
  }

  /**
   * Preserves historical paper rate records by expiring old row and inserting new effective row when cost changes.
   */
  async updatePaperRate(
    actor: AuthContextData,
    id: number,
    input: Partial<{
      gsm: number;
      sheetWidthInch: number;
      sheetHeightInch: number;
      sheetUnit: 'inch' | 'cm' | 'mm';
      purchaseUnit: 'sheet' | 'ream' | 'kg' | 'pack';
      sheetsPerReam: number | null;
      conversionFactor: number;
      purchaseRate: number | null;
      costPerSheet: number;
      wastagePercent: number;
      supplierId: number | null;
      effectiveTo: string | null;
      notes: string | null;
      isActive: boolean;
    }>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM paper_rates WHERE id = ? LIMIT 1',
        [id],
      );
      const existing = rows[0];
      if (!existing) {
        throw new AppError('Paper rate record not found.', 404, 'PAPER_RATE_NOT_FOUND');
      }

      const nextPurchaseUnit = (input.purchaseUnit ?? existing.purchase_unit ?? 'sheet') as 'sheet' | 'ream' | 'kg' | 'pack';
      const nextSheetsPerReam =
        input.sheetsPerReam !== undefined
          ? input.sheetsPerReam
          : existing.sheets_per_ream
            ? Number(existing.sheets_per_ream)
            : null;
      const nextConv = Number(input.conversionFactor ?? existing.conversion_factor ?? 1);
      const nextPurchaseRate =
        input.purchaseRate !== undefined
          ? input.purchaseRate
          : existing.purchase_rate !== null
            ? Number(existing.purchase_rate)
            : null;

      const nextCost =
        input.purchaseRate !== undefined && input.purchaseRate !== null
          ? computeCostPerSheetFromPurchase({
              purchaseUnit: nextPurchaseUnit,
              purchaseRate: input.purchaseRate,
              sheetsPerReam: nextSheetsPerReam,
              conversionFactor: nextConv,
            })
          : input.costPerSheet !== undefined
            ? input.costPerSheet
            : Number(existing.cost_per_sheet);

      const costChanged = Math.abs(nextCost - Number(existing.cost_per_sheet)) > 0.0001;

      if (costChanged) {
        // Retire old rate instead of mutating historical pricing record
        await executeWithConnection(
          conn,
          'UPDATE paper_rates SET is_active = 0, effective_to = CURRENT_TIMESTAMP WHERE id = ?',
          [id],
        );
        const inserted = await executeWithConnection(
          conn,
          `INSERT INTO paper_rates (
             paper_type_id, gsm, sheet_width_inch, sheet_height_inch, sheet_unit,
             purchase_unit, sheets_per_ream, conversion_factor, purchase_rate,
             cost_per_sheet, wastage_percent, supplier_id, is_active,
             effective_from, notes, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?)`,
          [
            existing.paper_type_id,
            input.gsm ?? existing.gsm,
            input.sheetWidthInch ?? existing.sheet_width_inch,
            input.sheetHeightInch ?? existing.sheet_height_inch,
            input.sheetUnit ?? existing.sheet_unit ?? 'inch',
            nextPurchaseUnit,
            nextSheetsPerReam,
            nextConv,
            nextPurchaseRate,
            nextCost,
            input.wastagePercent ?? existing.wastage_percent,
            input.supplierId !== undefined ? input.supplierId : existing.supplier_id,
            input.isActive !== undefined ? (input.isActive ? 1 : 0) : 1,
            input.notes !== undefined ? input.notes : existing.notes,
            actor.user.id,
          ],
        );
        await this.writeAuditLog(
          conn,
          actor,
          'paper_rate.versioned_update',
          'paper_rates',
          inserted.insertId,
          `Retired rate #${id} and inserted new rate #${inserted.insertId} (৳${nextCost}/sheet)`,
          existing,
          { id: inserted.insertId, costPerSheet: nextCost },
          meta,
        );
        return { id: inserted.insertId, retiredPreviousId: id };
      }

      await executeWithConnection(
        conn,
        `UPDATE paper_rates
         SET gsm = ?, sheet_width_inch = ?, sheet_height_inch = ?, sheet_unit = ?,
             wastage_percent = ?, supplier_id = ?, effective_to = ?, notes = ?, is_active = ?
         WHERE id = ?`,
        [
          input.gsm ?? existing.gsm,
          input.sheetWidthInch ?? existing.sheet_width_inch,
          input.sheetHeightInch ?? existing.sheet_height_inch,
          input.sheetUnit ?? existing.sheet_unit ?? 'inch',
          input.wastagePercent ?? existing.wastage_percent,
          input.supplierId !== undefined ? input.supplierId : existing.supplier_id,
          input.effectiveTo !== undefined ? toMysqlDateTime(input.effectiveTo) : existing.effective_to,
          input.notes !== undefined ? input.notes : existing.notes,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          id,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'paper_rate.updated',
        'paper_rates',
        id,
        `Updated metadata on paper rate #${id}`,
        existing,
        input,
        meta,
      );
      return { id, retiredPreviousId: null };
    });
  }

  async createMachine(
    actor: AuthContextData,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const result = await executeWithConnection(
        conn,
        `INSERT INTO printing_machines (
           machine_code, name, machine_type, printing_technology,
           min_width_inch, min_height_inch, max_width_inch, max_height_inch,
           supported_materials_json, min_gsm, max_gsm, supported_colors_json, supported_sides_json,
           plate_setup_cost, minimum_run_charge, hourly_rate, capacity_per_hour, wastage_percent, notes, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(input.machineCode),
          String(input.name),
          String(input.machineType),
          String(input.printingTechnology ?? input.machineType ?? 'offset'),
          optSql(input.minWidthInch),
          optSql(input.minHeightInch),
          optSql(input.maxWidthInch),
          optSql(input.maxHeightInch),
          JSON.stringify(input.supportedMaterials ?? []),
          optSql(input.minGsm),
          optSql(input.maxGsm),
          JSON.stringify(input.supportedColors ?? ['full_color_cmyk']),
          JSON.stringify(input.supportedSides ?? ['single_side', 'double_side']),
          Number(input.plateSetupCost ?? 0),
          Number(input.minimumRunCharge ?? 0),
          Number(input.hourlyRate ?? 0),
          optSql(input.capacityPerHour),
          Number(input.wastagePercent ?? 0),
          optSql(input.notes),
          input.isActive === false ? 0 : 1,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'machine.created',
        'printing_machines',
        result.insertId,
        `Created printing machine ${String(input.name)}`,
        null,
        input,
        meta,
      );
      return result.insertId;
    });
  }

  async updateMachine(
    actor: AuthContextData,
    id: number,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM printing_machines WHERE id = ? LIMIT 1',
        [id],
      );
      const existing = rows[0];
      if (!existing) throw new AppError('Printing machine not found.', 404, 'MACHINE_NOT_FOUND');

      await executeWithConnection(
        conn,
        `UPDATE printing_machines
         SET name = ?, machine_type = ?, printing_technology = ?,
             min_width_inch = ?, min_height_inch = ?, max_width_inch = ?, max_height_inch = ?,
             supported_materials_json = ?, min_gsm = ?, max_gsm = ?,
             supported_colors_json = ?, supported_sides_json = ?,
             plate_setup_cost = ?, minimum_run_charge = ?, hourly_rate = ?,
             capacity_per_hour = ?, wastage_percent = ?, notes = ?, is_active = ?
         WHERE id = ?`,
        [
          input.name ?? existing.name,
          input.machineType ?? existing.machine_type,
          input.printingTechnology ?? existing.printing_technology,
          input.minWidthInch !== undefined ? input.minWidthInch : existing.min_width_inch,
          input.minHeightInch !== undefined ? input.minHeightInch : existing.min_height_inch,
          input.maxWidthInch !== undefined ? input.maxWidthInch : existing.max_width_inch,
          input.maxHeightInch !== undefined ? input.maxHeightInch : existing.max_height_inch,
          input.supportedMaterials !== undefined
            ? JSON.stringify(input.supportedMaterials)
            : existing.supported_materials_json,
          input.minGsm !== undefined ? input.minGsm : existing.min_gsm,
          input.maxGsm !== undefined ? input.maxGsm : existing.max_gsm,
          input.supportedColors !== undefined
            ? JSON.stringify(input.supportedColors)
            : existing.supported_colors_json,
          input.supportedSides !== undefined
            ? JSON.stringify(input.supportedSides)
            : existing.supported_sides_json,
          input.plateSetupCost ?? existing.plate_setup_cost,
          input.minimumRunCharge ?? existing.minimum_run_charge,
          input.hourlyRate ?? existing.hourly_rate,
          input.capacityPerHour !== undefined ? input.capacityPerHour : existing.capacity_per_hour,
          input.wastagePercent ?? existing.wastage_percent,
          input.notes !== undefined ? input.notes : existing.notes,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          id,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'machine.updated',
        'printing_machines',
        id,
        `Updated printing machine #${id}`,
        existing,
        input,
        meta,
      );
    });
  }

  async createPrintingRate(
    actor: AuthContextData,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const rateAmount = Number(input.rateAmount ?? 0);
      const result = await executeWithConnection(
        conn,
        `INSERT INTO printing_rates (
           machine_id, printing_technology, color_mode, side_mode, rate_basis,
           material_type, paper_type_id, min_gsm, max_gsm, min_quantity, max_quantity,
           category_id, product_id, rate_per_impression, rate_amount,
           minimum_impression_charge, labor_cost_per_batch, setup_charge,
           effective_from, effective_to, priority, notes, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?, ?)`,
        [
          Number(input.machineId),
          String(input.printingTechnology ?? 'offset'),
          String(input.colorMode),
          String(input.sideMode),
          String(input.rateBasis ?? 'per_impression'),
          optSql(input.materialType),
          optSql(input.paperTypeId),
          optSql(input.minGsm),
          optSql(input.maxGsm),
          Number(input.minQuantity ?? 1),
          optSql(input.maxQuantity),
          optSql(input.categoryId),
          optSql(input.productId),
          rateAmount,
          rateAmount,
          Number(input.minimumImpressionCharge ?? 0),
          Number(input.laborCostPerBatch ?? 0),
          Number(input.setupCharge ?? 0),
          toMysqlDateTime(input.effectiveFrom as string | undefined),
          toMysqlDateTime(input.effectiveTo as string | null | undefined),
          Number(input.priority ?? 100),
          optSql(input.notes),
          input.isActive === false ? 0 : 1,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'printing_rate.created',
        'printing_rates',
        result.insertId,
        `Created printing rate #${result.insertId}`,
        null,
        input,
        meta,
      );
      return result.insertId;
    });
  }

  async updatePrintingRate(
    actor: AuthContextData,
    id: number,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM printing_rates WHERE id = ? LIMIT 1',
        [id],
      );
      const existing = rows[0];
      if (!existing) throw new AppError('Printing rate not found.', 404, 'PRINTING_RATE_NOT_FOUND');

      const nextRateAmt =
        input.rateAmount !== undefined ? Number(input.rateAmount) : Number(existing.rate_amount);

      await executeWithConnection(
        conn,
        `UPDATE printing_rates
         SET printing_technology = ?, color_mode = ?, side_mode = ?, rate_basis = ?,
             min_gsm = ?, max_gsm = ?, min_quantity = ?, max_quantity = ?,
             rate_per_impression = ?, rate_amount = ?, minimum_impression_charge = ?,
             labor_cost_per_batch = ?, setup_charge = ?, effective_to = ?, priority = ?, notes = ?, is_active = ?
         WHERE id = ?`,
        [
          input.printingTechnology ?? existing.printing_technology,
          input.colorMode ?? existing.color_mode,
          input.sideMode ?? existing.side_mode,
          input.rateBasis ?? existing.rate_basis,
          input.minGsm !== undefined ? input.minGsm : existing.min_gsm,
          input.maxGsm !== undefined ? input.maxGsm : existing.max_gsm,
          input.minQuantity ?? existing.min_quantity,
          input.maxQuantity !== undefined ? input.maxQuantity : existing.max_quantity,
          nextRateAmt,
          nextRateAmt,
          input.minimumImpressionCharge ?? existing.minimum_impression_charge,
          input.laborCostPerBatch ?? existing.labor_cost_per_batch,
          input.setupCharge ?? existing.setup_charge,
          input.effectiveTo !== undefined
            ? toMysqlDateTime(input.effectiveTo as string | null)
            : existing.effective_to,
          input.priority ?? existing.priority,
          input.notes !== undefined ? input.notes : existing.notes,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          id,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'printing_rate.updated',
        'printing_rates',
        id,
        `Updated printing rate #${id}`,
        existing,
        input,
        meta,
      );
    });
  }

  async createFinishingRate(
    actor: AuthContextData,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const result = await executeWithConnection(
        conn,
        `INSERT INTO finishing_rates (
           finishing_option_id, charge_basis, rate_amount, minimum_charge,
           setup_charge, wastage_percent, effective_from, effective_to, notes, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?)`,
        [
          Number(input.finishingOptionId),
          String(input.chargeBasis ?? 'per_unit'),
          Number(input.rateAmount),
          Number(input.minimumCharge ?? 0),
          Number(input.setupCharge ?? 0),
          Number(input.wastagePercent ?? 0),
          toMysqlDateTime(input.effectiveFrom as string | undefined),
          toMysqlDateTime(input.effectiveTo as string | null | undefined),
          optSql(input.notes),
          input.isActive === false ? 0 : 1,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'finishing_rate.created',
        'finishing_rates',
        result.insertId,
        `Created finishing rate #${result.insertId}`,
        null,
        input,
        meta,
      );
      return result.insertId;
    });
  }

  async updateFinishingRate(
    actor: AuthContextData,
    id: number,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM finishing_rates WHERE id = ? LIMIT 1',
        [id],
      );
      const existing = rows[0];
      if (!existing) throw new AppError('Finishing rate not found.', 404, 'FINISHING_RATE_NOT_FOUND');

      await executeWithConnection(
        conn,
        `UPDATE finishing_rates
         SET charge_basis = ?, rate_amount = ?, minimum_charge = ?, setup_charge = ?,
             wastage_percent = ?, effective_to = ?, notes = ?, is_active = ?
         WHERE id = ?`,
        [
          input.chargeBasis ?? existing.charge_basis,
          input.rateAmount ?? existing.rate_amount,
          input.minimumCharge ?? existing.minimum_charge,
          input.setupCharge ?? existing.setup_charge,
          input.wastagePercent ?? existing.wastage_percent,
          input.effectiveTo !== undefined
            ? toMysqlDateTime(input.effectiveTo as string | null)
            : existing.effective_to,
          input.notes !== undefined ? input.notes : existing.notes,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          id,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'finishing_rate.updated',
        'finishing_rates',
        id,
        `Updated finishing rate #${id}`,
        existing,
        input,
        meta,
      );
    });
  }

  async createAdditionalCost(
    actor: AuthContextData,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const result = await executeWithConnection(
        conn,
        `INSERT INTO additional_production_costs (
           cost_code, name_en, name_bn, cost_category, calculation_basis, applicability,
           amount_or_rate, product_id, category_id, is_customer_visible, is_internal_cost,
           effective_from, effective_to, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(input.costCode),
          String(input.nameEn),
          String(input.nameBn),
          String(input.costCategory),
          String(input.calculationBasis),
          String(input.applicability ?? 'optional'),
          Number(input.amountOrRate),
          optSql(input.productId),
          optSql(input.categoryId),
          input.isCustomerVisible ? 1 : 0,
          input.isInternalCost === false ? 0 : 1,
          toMysqlDateTime(input.effectiveFrom as string | null | undefined),
          toMysqlDateTime(input.effectiveTo as string | null | undefined),
          input.isActive === false ? 0 : 1,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'additional_cost.created',
        'additional_production_costs',
        result.insertId,
        `Created additional production cost ${String(input.costCode)}`,
        null,
        input,
        meta,
      );
      return result.insertId;
    });
  }

  async updateAdditionalCost(
    actor: AuthContextData,
    id: number,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM additional_production_costs WHERE id = ? LIMIT 1',
        [id],
      );
      const existing = rows[0];
      if (!existing) {
        throw new AppError('Additional production cost not found.', 404, 'ADDITIONAL_COST_NOT_FOUND');
      }

      await executeWithConnection(
        conn,
        `UPDATE additional_production_costs
         SET name_en = ?, name_bn = ?, cost_category = ?, calculation_basis = ?,
             applicability = ?, amount_or_rate = ?, is_customer_visible = ?,
             is_internal_cost = ?, effective_from = ?, effective_to = ?, is_active = ?
         WHERE id = ?`,
        [
          input.nameEn ?? existing.name_en,
          input.nameBn ?? existing.name_bn,
          input.costCategory ?? existing.cost_category,
          input.calculationBasis ?? existing.calculation_basis,
          input.applicability ?? existing.applicability,
          input.amountOrRate ?? existing.amount_or_rate,
          input.isCustomerVisible !== undefined
            ? input.isCustomerVisible ? 1 : 0
            : existing.is_customer_visible,
          input.isInternalCost !== undefined
            ? input.isInternalCost ? 1 : 0
            : existing.is_internal_cost,
          input.effectiveFrom !== undefined
            ? toMysqlDateTime(input.effectiveFrom as string | null)
            : existing.effective_from,
          input.effectiveTo !== undefined
            ? toMysqlDateTime(input.effectiveTo as string | null)
            : existing.effective_to,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          id,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'additional_cost.updated',
        'additional_production_costs',
        id,
        `Updated additional production cost #${id}`,
        existing,
        input,
        meta,
      );
    });
  }

  async createPricingRule(
    actor: AuthContextData,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    const tiers = Array.isArray(input.tiers) ? (input.tiers as QuantityTierRecord[]) : [];
    const overlapErrors = validateTierOverlaps(tiers);
    if (overlapErrors.length > 0) {
      throw new AppError(overlapErrors.join(' '), 400, 'TIER_OVERLAP_ERROR');
    }

    return withTransaction(async (conn) => {
      const method = String(input.pricingMethod) as PricingMethod;
      const formulaType = formulaTypeFromMethod(method);
      const result = await executeWithConnection(
        conn,
        `INSERT INTO pricing_rules (
           product_id, category_id, rule_name, description, formula_type, pricing_method,
           default_machine_id, minimum_order_quantity, minimum_order_charge,
           base_setup_cost, design_cost_default, packaging_cost_default,
           wastage_percent, selling_strategy, profit_margin_percent, fixed_profit_amount,
           minimum_selling_price, below_cost_protection, urgent_surcharge_percent,
           rounding_mode, tax_rate_id, is_tax_exempt, imposition_config_json,
           conditions_json, components_json, priority, active_version_number,
           version_status, effective_from, effective_to, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'draft', ?, ?, ?)`,
        [
          optSql(input.productId),
          optSql(input.categoryId),
          String(input.ruleName),
          optSql(input.description),
          formulaType,
          method,
          optSql(input.defaultMachineId),
          Number(input.minimumOrderQuantity ?? 1),
          Number(input.minimumOrderCharge ?? 0),
          Number(input.baseSetupCost ?? 0),
          Number(input.designCostDefault ?? 0),
          Number(input.packagingCostDefault ?? 0),
          Number(input.wastagePercent ?? 0),
          String(input.sellingStrategy ?? 'markup_percent'),
          Number(input.profitMarginPercent ?? 0),
          Number(input.fixedProfitAmount ?? 0),
          optSql(input.minimumSellingPrice),
          input.belowCostProtection === false ? 0 : 1,
          Number(input.urgentSurchargePercent ?? 0),
          String(input.roundingMode ?? 'nearest_1'),
          optSql(input.taxRateId),
          input.isTaxExempt ? 1 : 0,
          JSON.stringify(input.impositionConfig ?? {}),
          JSON.stringify(input.conditions ?? []),
          JSON.stringify(input.componentsConfig ?? {}),
          Number(input.priority ?? 100),
          toMysqlDateTime(input.effectiveFrom as string | null | undefined),
          toMysqlDateTime(input.effectiveTo as string | null | undefined),
          input.isActive === false ? 0 : 1,
        ],
      );

      const ruleId = result.insertId;
      for (const tier of tiers) {
        await executeWithConnection(
          conn,
          `INSERT INTO quantity_tiers (
             pricing_rule_id, product_id, category_id, min_quantity, max_quantity,
             calculation_mode, unit_price_override, discount_percent, fixed_discount_amount, is_active
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ruleId,
            optSql(input.productId),
            optSql(input.categoryId),
            tier.minQuantity,
            tier.maxQuantity ?? null,
            tier.calculationMode ?? 'single_tier',
            tier.unitPriceOverride ?? null,
            tier.discountPercent ?? 0,
            tier.fixedDiscountAmount ?? 0,
            tier.isActive === false ? 0 : 1,
          ],
        );
      }

      await executeWithConnection(
        conn,
        `INSERT INTO pricing_rule_versions (
           pricing_rule_id, version_number, rule_snapshot_json,
           version_status, effective_from, effective_to, change_notes, created_by
         ) VALUES (?, 1, ?, 'draft', ?, ?, ?, ?)`,
        [
          ruleId,
          JSON.stringify(input),
          toMysqlDateTime(input.effectiveFrom as string | null | undefined),
          toMysqlDateTime(input.effectiveTo as string | null | undefined),
          optSql(input.changeNotes) ?? 'Initial rule draft created',
          actor.user.id,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'pricing_rule.created',
        'pricing_rules',
        ruleId,
        `Created pricing rule "${String(input.ruleName)}" (v1 draft)`,
        null,
        input,
        meta,
      );
      return ruleId;
    });
  }

  async updatePricingRule(
    actor: AuthContextData,
    ruleId: number,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    if (Array.isArray(input.tiers)) {
      const overlapErrors = validateTierOverlaps(input.tiers as QuantityTierRecord[]);
      if (overlapErrors.length > 0) {
        throw new AppError(overlapErrors.join(' '), 400, 'TIER_OVERLAP_ERROR');
      }
    }

    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM pricing_rules WHERE id = ? LIMIT 1',
        [ruleId],
      );
      const existing = rows[0];
      if (!existing) throw new AppError('Pricing rule not found.', 404, 'PRICING_RULE_NOT_FOUND');

      const nextMethod = (input.pricingMethod ?? existing.pricing_method) as PricingMethod;
      const nextVersion = Number(existing.active_version_number ?? 1) + 1;

      await executeWithConnection(
        conn,
        `UPDATE pricing_rules
         SET rule_name = ?, description = ?, formula_type = ?, pricing_method = ?,
             default_machine_id = ?, minimum_order_quantity = ?, minimum_order_charge = ?,
             base_setup_cost = ?, design_cost_default = ?, packaging_cost_default = ?,
             wastage_percent = ?, selling_strategy = ?, profit_margin_percent = ?,
             fixed_profit_amount = ?, minimum_selling_price = ?, below_cost_protection = ?,
             urgent_surcharge_percent = ?, rounding_mode = ?, tax_rate_id = ?, is_tax_exempt = ?,
             imposition_config_json = ?, conditions_json = ?, components_json = ?,
             priority = ?, active_version_number = ?, version_status = 'draft',
             effective_from = ?, effective_to = ?, is_active = ?
         WHERE id = ?`,
        [
          input.ruleName ?? existing.rule_name,
          input.description !== undefined ? input.description : existing.description,
          formulaTypeFromMethod(nextMethod),
          nextMethod,
          input.defaultMachineId !== undefined ? input.defaultMachineId : existing.default_machine_id,
          input.minimumOrderQuantity ?? existing.minimum_order_quantity,
          input.minimumOrderCharge ?? existing.minimum_order_charge,
          input.baseSetupCost ?? existing.base_setup_cost,
          input.designCostDefault ?? existing.design_cost_default,
          input.packagingCostDefault ?? existing.packaging_cost_default,
          input.wastagePercent ?? existing.wastage_percent,
          input.sellingStrategy ?? existing.selling_strategy,
          input.profitMarginPercent ?? existing.profit_margin_percent,
          input.fixedProfitAmount ?? existing.fixed_profit_amount,
          input.minimumSellingPrice !== undefined
            ? input.minimumSellingPrice
            : existing.minimum_selling_price,
          input.belowCostProtection !== undefined
            ? input.belowCostProtection ? 1 : 0
            : existing.below_cost_protection,
          input.urgentSurchargePercent ?? existing.urgent_surcharge_percent,
          input.roundingMode ?? existing.rounding_mode,
          input.taxRateId !== undefined ? input.taxRateId : existing.tax_rate_id,
          input.isTaxExempt !== undefined ? (input.isTaxExempt ? 1 : 0) : existing.is_tax_exempt,
          input.impositionConfig !== undefined
            ? JSON.stringify(input.impositionConfig)
            : existing.imposition_config_json,
          input.conditions !== undefined
            ? JSON.stringify(input.conditions)
            : existing.conditions_json,
          input.componentsConfig !== undefined
            ? JSON.stringify(input.componentsConfig)
            : existing.components_json,
          input.priority ?? existing.priority,
          nextVersion,
          input.effectiveFrom !== undefined
            ? toMysqlDateTime(input.effectiveFrom as string | null)
            : existing.effective_from,
          input.effectiveTo !== undefined
            ? toMysqlDateTime(input.effectiveTo as string | null)
            : existing.effective_to,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          ruleId,
        ],
      );

      if (Array.isArray(input.tiers)) {
        await executeWithConnection(conn, 'DELETE FROM quantity_tiers WHERE pricing_rule_id = ?', [
          ruleId,
        ]);
        for (const tier of input.tiers as QuantityTierRecord[]) {
          await executeWithConnection(
            conn,
            `INSERT INTO quantity_tiers (
               pricing_rule_id, product_id, category_id, min_quantity, max_quantity,
               calculation_mode, unit_price_override, discount_percent, fixed_discount_amount, is_active
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              ruleId,
              existing.product_id,
              existing.category_id,
              tier.minQuantity,
              tier.maxQuantity ?? null,
              tier.calculationMode ?? 'single_tier',
              tier.unitPriceOverride ?? null,
              tier.discountPercent ?? 0,
              tier.fixedDiscountAmount ?? 0,
              tier.isActive === false ? 0 : 1,
            ],
          );
        }
      }

      const [updatedRows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM pricing_rules WHERE id = ? LIMIT 1',
        [ruleId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO pricing_rule_versions (
           pricing_rule_id, version_number, rule_snapshot_json,
           version_status, effective_from, effective_to, change_notes, created_by
         ) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?)`,
        [
          ruleId,
          nextVersion,
          JSON.stringify(updatedRows[0] ?? input),
          updatedRows[0]?.effective_from ?? null,
          updatedRows[0]?.effective_to ?? null,
          input.changeNotes ?? `Updated pricing rule to v${nextVersion}`,
          actor.user.id,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'pricing_rule.updated',
        'pricing_rules',
        ruleId,
        `Updated pricing rule #${ruleId} (v${nextVersion} draft)`,
        existing,
        input,
        meta,
      );
      return { ruleId, versionNumber: nextVersion };
    });
  }

  async publishPricingRule(
    actor: AuthContextData,
    ruleId: number,
    input: { effectiveFrom?: string | null; effectiveTo?: string | null; changeNotes?: string | null },
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM pricing_rules WHERE id = ? LIMIT 1',
        [ruleId],
      );
      const rule = rows[0];
      if (!rule) throw new AppError('Pricing rule not found.', 404, 'PRICING_RULE_NOT_FOUND');

      const effFrom = input.effectiveFrom
        ? new Date(input.effectiveFrom)
        : rule.effective_from
          ? new Date(rule.effective_from)
          : new Date();
      const targetStatus = effFrom.getTime() > Date.now() ? 'scheduled' : 'published';

      await executeWithConnection(
        conn,
        `UPDATE pricing_rules
         SET version_status = ?, effective_from = ?, effective_to = ?, is_active = 1
         WHERE id = ?`,
        [
          targetStatus,
          toMysqlDateTime(effFrom.toISOString()),
          toMysqlDateTime(input.effectiveTo ?? (rule.effective_to ? String(rule.effective_to) : null)),
          ruleId,
        ],
      );

      await executeWithConnection(
        conn,
        `UPDATE pricing_rule_versions
         SET version_status = ?, effective_from = ?, effective_to = ?, change_notes = COALESCE(?, change_notes)
         WHERE pricing_rule_id = ? AND version_number = ?`,
        [
          targetStatus,
          toMysqlDateTime(effFrom.toISOString()),
          toMysqlDateTime(input.effectiveTo ?? null),
          input.changeNotes ?? null,
          ruleId,
          rule.active_version_number,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'pricing_rule.published',
        'pricing_rules',
        ruleId,
        `Marked pricing rule #${ruleId} v${rule.active_version_number} as ${targetStatus}`,
        { versionStatus: rule.version_status },
        { versionStatus: targetStatus, effectiveFrom: effFrom.toISOString() },
        meta,
      );
      return { ruleId, status: targetStatus, versionNumber: Number(rule.active_version_number) };
    });
  }

  async retirePricingRule(
    actor: AuthContextData,
    ruleId: number,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM pricing_rules WHERE id = ? LIMIT 1',
        [ruleId],
      );
      const rule = rows[0];
      if (!rule) throw new AppError('Pricing rule not found.', 404, 'PRICING_RULE_NOT_FOUND');

      await executeWithConnection(
        conn,
        "UPDATE pricing_rules SET version_status = 'retired', is_active = 0 WHERE id = ?",
        [ruleId],
      );
      await executeWithConnection(
        conn,
        "UPDATE pricing_rule_versions SET version_status = 'retired' WHERE pricing_rule_id = ? AND version_number = ?",
        [ruleId, rule.active_version_number],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'pricing_rule.retired',
        'pricing_rules',
        ruleId,
        `Retired pricing rule #${ruleId}`,
        rule,
        { versionStatus: 'retired', isActive: false },
        meta,
      );
    });
  }

  async getRuleVersions(ruleId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT prv.*, u.full_name AS author_name
       FROM pricing_rule_versions prv
       LEFT JOIN users u ON u.id = prv.created_by
       WHERE prv.pricing_rule_id = ?
       ORDER BY prv.version_number DESC`,
      [ruleId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      pricingRuleId: Number(r.pricing_rule_id),
      versionNumber: Number(r.version_number),
      versionStatus: String(r.version_status ?? 'published'),
      effectiveFrom: toIsoOrNull(r.effective_from),
      effectiveTo: toIsoOrNull(r.effective_to),
      changeNotes: r.change_notes ? String(r.change_notes) : null,
      authorName: r.author_name ? String(r.author_name) : null,
      createdAt: toIsoOrNull(r.created_at),
      snapshot: parseJson<Record<string, unknown>>(r.rule_snapshot_json, {}),
    }));
  }

  async restoreRuleVersion(
    actor: AuthContextData,
    ruleId: number,
    versionNumber: number,
    meta: { ipAddress: string; userAgent: string },
  ) {
    const rows = await queryRows<RowDataPacket[]>(
      'SELECT * FROM pricing_rule_versions WHERE pricing_rule_id = ? AND version_number = ? LIMIT 1',
      [ruleId, versionNumber],
    );
    const ver = rows[0];
    if (!ver) throw new AppError('Rule version snapshot not found.', 404, 'RULE_VERSION_NOT_FOUND');

    const snap = parseJson<Record<string, unknown>>(ver.rule_snapshot_json, {});
    return this.updatePricingRule(
      actor,
      ruleId,
      {
        ruleName: snap.ruleName ?? snap.rule_name,
        description: snap.description,
        pricingMethod: snap.pricingMethod ?? snap.pricing_method,
        minimumOrderQuantity: snap.minimumOrderQuantity ?? snap.minimum_order_quantity,
        minimumOrderCharge: snap.minimumOrderCharge ?? snap.minimum_order_charge,
        baseSetupCost: snap.baseSetupCost ?? snap.base_setup_cost,
        wastagePercent: snap.wastagePercent ?? snap.wastage_percent,
        sellingStrategy: snap.sellingStrategy ?? snap.selling_strategy,
        profitMarginPercent: snap.profitMarginPercent ?? snap.profit_margin_percent,
        fixedProfitAmount: snap.fixedProfitAmount ?? snap.fixed_profit_amount,
        roundingMode: snap.roundingMode ?? snap.rounding_mode,
        impositionConfig: parseJson(snap.impositionConfig ?? snap.imposition_config_json, {}),
        conditions: parseJson(snap.conditions ?? snap.conditions_json, []),
        componentsConfig: parseJson(snap.componentsConfig ?? snap.components_json, {}),
        changeNotes: `Restored draft from historical v${versionNumber}`,
      },
      meta,
    );
  }

  async createDiscount(
    actor: AuthContextData,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const result = await executeWithConnection(
        conn,
        `INSERT INTO discounts (
           name_en, name_bn, discount_type, discount_value, scope,
           product_id, category_id, customer_group_id, min_purchase_amount,
           max_discount_amount, stack_mode, priority, starts_at, ends_at, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(input.nameEn),
          String(input.nameBn),
          String(input.discountType),
          Number(input.discountValue),
          String(input.scope ?? 'product'),
          optSql(input.productId),
          optSql(input.categoryId),
          optSql(input.customerGroupId),
          optSql(input.minPurchaseAmount),
          optSql(input.maxDiscountAmount),
          String(input.stackMode ?? 'exclusive'),
          Number(input.priority ?? 100),
          toMysqlDateTime(input.startsAt as string | null | undefined),
          toMysqlDateTime(input.endsAt as string | null | undefined),
          input.isActive === false ? 0 : 1,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'discount.created',
        'discounts',
        result.insertId,
        `Created discount "${String(input.nameEn)}"`,
        null,
        input,
        meta,
      );
      return result.insertId;
    });
  }

  async updateDiscount(
    actor: AuthContextData,
    id: number,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>('SELECT * FROM discounts WHERE id = ? LIMIT 1', [
        id,
      ]);
      const existing = rows[0];
      if (!existing) throw new AppError('Discount record not found.', 404, 'DISCOUNT_NOT_FOUND');

      await executeWithConnection(
        conn,
        `UPDATE discounts
         SET name_en = ?, name_bn = ?, discount_type = ?, discount_value = ?,
             scope = ?, min_purchase_amount = ?, max_discount_amount = ?,
             stack_mode = ?, priority = ?, starts_at = ?, ends_at = ?, is_active = ?
         WHERE id = ?`,
        [
          input.nameEn ?? existing.name_en,
          input.nameBn ?? existing.name_bn,
          input.discountType ?? existing.discount_type,
          input.discountValue ?? existing.discount_value,
          input.scope ?? existing.scope,
          input.minPurchaseAmount !== undefined ? input.minPurchaseAmount : existing.min_purchase_amount,
          input.maxDiscountAmount !== undefined ? input.maxDiscountAmount : existing.max_discount_amount,
          input.stackMode ?? existing.stack_mode,
          input.priority ?? existing.priority,
          input.startsAt !== undefined
            ? toMysqlDateTime(input.startsAt as string | null)
            : existing.starts_at,
          input.endsAt !== undefined
            ? toMysqlDateTime(input.endsAt as string | null)
            : existing.ends_at,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          id,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'discount.updated',
        'discounts',
        id,
        `Updated discount #${id}`,
        existing,
        input,
        meta,
      );
    });
  }

  async createTaxRate(
    actor: AuthContextData,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const result = await executeWithConnection(
        conn,
        `INSERT INTO tax_rates (
           code, name_en, name_bn, rate_percent, is_inclusive,
           is_active, effective_from, effective_to, calculation_order
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(input.code),
          String(input.nameEn),
          String(input.nameBn),
          Number(input.ratePercent),
          input.isInclusive ? 1 : 0,
          input.isActive === false ? 0 : 1,
          toMysqlDateTime(input.effectiveFrom as string | null | undefined),
          toMysqlDateTime(input.effectiveTo as string | null | undefined),
          Number(input.calculationOrder ?? 10),
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'tax_rate.created',
        'tax_rates',
        result.insertId,
        `Created tax rate ${String(input.code)} (${String(input.ratePercent)}%)`,
        null,
        input,
        meta,
      );
      return result.insertId;
    });
  }

  async updateTaxRate(
    actor: AuthContextData,
    id: number,
    input: Record<string, unknown>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>('SELECT * FROM tax_rates WHERE id = ? LIMIT 1', [
        id,
      ]);
      const existing = rows[0];
      if (!existing) throw new AppError('Tax rate not found.', 404, 'TAX_RATE_NOT_FOUND');

      await executeWithConnection(
        conn,
        `UPDATE tax_rates
         SET name_en = ?, name_bn = ?, rate_percent = ?, is_inclusive = ?,
             is_active = ?, effective_from = ?, effective_to = ?, calculation_order = ?
         WHERE id = ?`,
        [
          input.nameEn ?? existing.name_en,
          input.nameBn ?? existing.name_bn,
          input.ratePercent ?? existing.rate_percent,
          input.isInclusive !== undefined ? (input.isInclusive ? 1 : 0) : existing.is_inclusive,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
          input.effectiveFrom !== undefined
            ? toMysqlDateTime(input.effectiveFrom as string | null)
            : existing.effective_from,
          input.effectiveTo !== undefined
            ? toMysqlDateTime(input.effectiveTo as string | null)
            : existing.effective_to,
          input.calculationOrder ?? existing.calculation_order,
          id,
        ],
      );
      await this.writeAuditLog(
        conn,
        actor,
        'tax_rate.updated',
        'tax_rates',
        id,
        `Updated tax rate #${id}`,
        existing,
        input,
        meta,
      );
    });
  }

  async savePricingSnapshot(params: {
    input: PricingCalculationInput;
    output: PricingCalculationOutput;
    isInternal: boolean;
    actorUserId: number | null;
    integrityHash: string;
  }): Promise<string> {
    const snapshotUuid = crypto.randomUUID();
    await executeStatement(
      `INSERT INTO pricing_snapshots (
         snapshot_uuid, product_id, product_version, pricing_rule_id, rule_version_number,
         pricing_method, quantity, dimensions_json, selected_options_json, rate_versions_json,
         public_breakdown_json, internal_cost_breakdown_json, unit_price, subtotal_amount,
         charges_amount, discount_amount, tax_amount, total_amount, currency_code,
         is_internal_calculation, created_by, expires_at, integrity_hash
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BDT', ?, ?, ?, ?)`,
      [
        snapshotUuid,
        params.output.productId,
        params.output.productVersion,
        params.output.ruleId,
        params.output.ruleVersionNumber,
        params.output.pricingMethod,
        params.output.quantity,
        JSON.stringify({
          width: params.input.width ?? null,
          height: params.input.height ?? null,
          dimensionUnit: params.input.dimensionUnit ?? 'in',
          pageCount: params.input.pageCount ?? null,
        }),
        JSON.stringify({
          sideMode: params.input.sideMode ?? 'single_side',
          colorMode: params.input.colorMode ?? 'full_color_cmyk',
          paperTypeId: params.input.paperTypeId ?? null,
          gsm: params.input.gsm ?? null,
          finishingOptionIds: params.input.finishingOptionIds ?? [],
          selections: params.input.selections ?? {},
        }),
        JSON.stringify(params.output.rateVersions),
        JSON.stringify(params.output.publicBreakdown),
        params.isInternal && params.output.internalCostBreakdown
          ? JSON.stringify(params.output.internalCostBreakdown)
          : null,
        params.output.unitPrice,
        params.output.subtotal,
        params.output.customerChargesTotal,
        params.output.discountAmount,
        params.output.taxAmount,
        params.output.estimatedTotal,
        params.isInternal ? 1 : 0,
        params.actorUserId,
        toMysqlDateTime(params.output.priceValidUntil),
        params.integrityHash,
      ],
    );
    return snapshotUuid;
  }

  async getPricingAuditLogs(limit = 60) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT l.id, l.action_type, l.entity_type, l.entity_id, l.summary, l.created_at,
              u.full_name AS actor_name
       FROM system_audit_logs l
       LEFT JOIN users u ON u.id = l.actor_user_id
       WHERE l.module_key = 'pricing_engine'
       ORDER BY l.id DESC
       LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      actionType: String(r.action_type),
      entityType: String(r.entity_type),
      entityId: String(r.entity_id),
      summary: String(r.summary),
      actorName: r.actor_name ? String(r.actor_name) : null,
      createdAt: toIsoOrNull(r.created_at),
    }));
  }
}

export const pricingRepository = new PricingRepository();
