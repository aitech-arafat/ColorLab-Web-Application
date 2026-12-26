import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Calculator,
  CheckCircle2,
  Cpu,
  Edit3,
  FileSpreadsheet,
  History,
  Layers,
  Percent,
  Plus,
  Power,
  RefreshCw,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { InternalCalculatorPanel } from '../../components/admin/pricing/InternalCalculatorPanel';
import { adminCatalogApi } from '../../services/adminCatalogApi';
import {
  createAdditionalCost,
  createDiscountRule,
  createFinishingRate,
  createPaperRate,
  createPricingRule,
  createPrintingMachine,
  createPrintingRate,
  createTaxRateRule,
  fetchInventoryCostComparison,
  fetchPricingAuditLogs,
  fetchPricingOverview,
  fetchRuleVersions,
  publishPricingRule,
  restoreRuleVersion,
  retirePricingRule,
  updateAdditionalCost,
  updateDiscountRule,
  updateFinishingRate,
  updatePaperRate,
  updatePricingRule,
  updatePrintingMachine,
  updatePrintingRate,
  updateTaxRateRule,
} from '../../services/pricingApi';
import type { InventoryCostComparisonPayload } from '../../types/erp';
import type {
  AdditionalCostItem,
  DiscountItem,
  FinishingRateItem,
  PaperRateItem,
  PricingMethod,
  PricingOverviewPayload,
  PricingRuleItem,
  PrintingMachineItem,
  PrintingRateItem,
  TaxRateItem,
} from '../../types/pricing';

type PricingTabKey =
  | 'overview'
  | 'paper_rates'
  | 'machines_printing'
  | 'finishing_costs'
  | 'rules_versions'
  | 'discounts_taxes'
  | 'calculator'
  | 'audit';

interface TierDraftRow {
  minQuantity: string;
  maxQuantity: string;
  calculationMode: 'single_tier' | 'graduated' | 'rate_replacement';
  unitPriceOverride: string;
  discountPercent: string;
  fixedDiscountAmount: string;
}

const ALL_PRICING_METHODS: { key: PricingMethod; en: string; bn: string }[] = [
  { key: 'fixed', en: 'Fixed Price', bn: 'নির্ধারিত মূল্য' },
  { key: 'per_unit', en: 'Per Unit', bn: 'প্রতি ইউনিট' },
  { key: 'quantity_based', en: 'Quantity Based', bn: 'পরিমাণ ভিত্তিক' },
  { key: 'quantity_tier', en: 'Quantity Tier / Slab', bn: 'পরিমাণ টায়ার' },
  { key: 'per_sheet', en: 'Per Sheet', bn: 'প্রতি শিট' },
  { key: 'per_page', en: 'Per Page (Books)', bn: 'প্রতি পৃষ্ঠা' },
  { key: 'dimension_based', en: 'Dimension Based', bn: 'মাপ ভিত্তিক' },
  { key: 'area_based', en: 'Area Based (sq.ft/sq.m)', bn: 'আয়তন ভিত্তিক' },
  { key: 'material_based', en: 'Material Based', bn: 'উপকরণ ভিত্তিক' },
  { key: 'paper_consumption', en: 'Paper Consumption & Imposition', bn: 'কাগজ ও ইম্পোজিশন' },
  { key: 'printing_side_based', en: 'Printing Side Based', bn: 'প্রিন্টিং সাইড ভিত্তিক' },
  { key: 'color_based', en: 'Color Mode Based', bn: 'কালার মোড ভিত্তিক' },
  { key: 'production_setup', en: 'Production Setup / Plate', bn: 'সেটআপ ও প্লেট চার্জ' },
  { key: 'finishing_based', en: 'Finishing Operation Based', bn: 'ফিনিশিং ভিত্তিক' },
  { key: 'manual_quote', en: 'Manual Quotation Only', bn: 'ম্যানুয়াল কোটেশন' },
  { key: 'hybrid', en: 'Hybrid Multi-Component', bn: 'হাইব্রিড সূত্র' },
];

const PRINTING_RATE_BASES = [
  { value: 'per_impression', label: 'Per Impression' },
  { value: 'per_sheet', label: 'Per Sheet' },
  { value: 'per_side', label: 'Per Side' },
  { value: 'per_color', label: 'Per Color' },
  { value: 'per_page', label: 'Per Page' },
  { value: 'per_unit', label: 'Per Unit' },
  { value: 'per_sqft', label: 'Per Sq.Ft' },
  { value: 'per_sqm', label: 'Per Sq.M' },
  { value: 'per_run', label: 'Per Run (Batch)' },
  { value: 'per_hour', label: 'Per Hour' },
  { value: 'flat_setup', label: 'Flat Setup' },
];

const FINISHING_CHARGE_BASES = [
  { value: 'per_unit', label: 'Per Unit' },
  { value: 'per_sheet', label: 'Per Sheet' },
  { value: 'per_page', label: 'Per Page' },
  { value: 'per_side', label: 'Per Side' },
  { value: 'per_sqft', label: 'Per Sq.Ft' },
  { value: 'per_sqm', label: 'Per Sq.M' },
  { value: 'flat_batch', label: 'Flat Batch' },
  { value: 'fixed_setup', label: 'Fixed Setup' },
];

const EMPTY_PAPER_FORM = {
  paperTypeId: '',
  gsm: '300',
  sheetWidthInch: '23',
  sheetHeightInch: '36',
  purchaseUnit: 'ream' as 'sheet' | 'ream' | 'kg' | 'pack',
  sheetsPerReam: '500',
  conversionFactor: '1',
  purchaseRate: '',
  wastagePercent: '5',
  notes: '',
};

const EMPTY_MACHINE_FORM = {
  machineCode: '',
  name: '',
  machineType: 'offset' as 'offset' | 'digital' | 'large_format' | 'sublimation' | 'other',
  printingTechnology: 'offset',
  minWidthInch: '',
  minHeightInch: '',
  maxWidthInch: '28',
  maxHeightInch: '40',
  minGsm: '',
  maxGsm: '',
  plateSetupCost: '0',
  minimumRunCharge: '0',
  hourlyRate: '0',
  capacityPerHour: '',
  wastagePercent: '3',
  notes: '',
};

const EMPTY_PRINT_RATE_FORM = {
  machineId: '',
  printingTechnology: 'offset',
  colorMode: 'full_color_cmyk',
  sideMode: 'double_side',
  rateBasis: 'per_impression',
  minGsm: '',
  maxGsm: '',
  minQuantity: '1',
  maxQuantity: '',
  rateAmount: '',
  minimumImpressionCharge: '0',
  laborCostPerBatch: '0',
  setupCharge: '0',
  priority: '100',
  notes: '',
};

const EMPTY_FINISH_FORM = {
  finishingOptionId: '',
  chargeBasis: 'per_unit',
  rateAmount: '',
  minimumCharge: '0',
  setupCharge: '0',
  wastagePercent: '0',
  notes: '',
};

const EMPTY_EXTRA_COST_FORM = {
  costCode: '',
  nameEn: '',
  nameBn: '',
  costCategory: 'plate_prep',
  calculationBasis: 'fixed',
  applicability: 'optional',
  amountOrRate: '',
  isCustomerVisible: false,
};

const EMPTY_RULE_FORM = {
  productId: '',
  categoryId: '',
  ruleName: '',
  pricingMethod: 'paper_consumption' as PricingMethod,
  defaultMachineId: '',
  minimumOrderQuantity: '100',
  minimumOrderCharge: '0',
  baseSetupCost: '0',
  designCostDefault: '0',
  packagingCostDefault: '0',
  wastagePercent: '5',
  sellingStrategy: 'markup_percent' as 'fixed_profit' | 'markup_percent' | 'gross_margin_percent',
  profitMarginPercent: '25',
  fixedProfitAmount: '0',
  urgentSurchargePercent: '0',
  roundingMode: 'nearest_1',
  taxRateId: '',
  isTaxExempt: false,
  belowCostProtection: true,
  priority: '100',
  baseUnitRate: '',
  baseFixedPrice: '',
  perPageRate: '',
  areaRatePerSqft: '',
  includePaperCost: true,
  includePrintingCost: true,
  bleedMm: '3',
  gutterXMm: '2',
  gutterYMm: '2',
  gripperMm: '10',
  allowRotation: true,
  wasteSetupSheets: '5',
  changeNotes: '',
};

const EMPTY_DISCOUNT_FORM = {
  nameEn: '',
  nameBn: '',
  discountType: 'percentage' as 'percentage' | 'fixed_amount',
  discountValue: '',
  scope: 'product',
  productId: '',
  categoryId: '',
  stackMode: 'exclusive' as 'exclusive' | 'stackable',
  priority: '100',
};

const EMPTY_TAX_FORM = {
  code: '',
  nameEn: '',
  nameBn: '',
  ratePercent: '',
  isInclusive: false,
  calculationOrder: '10',
};

export function PricingManagementView() {
  const { language } = useLanguage();
  const { hasAnyPermission } = useAuth();

  const canViewCosts = hasAnyPermission('pricing.view_costs', 'pricing.manage');
  const canManagePaper = hasAnyPermission('pricing.manage_paper_rates', 'pricing.manage');
  const canManageMachines = hasAnyPermission('pricing.manage_machines', 'pricing.manage');
  const canManagePrinting = hasAnyPermission('pricing.manage_printing_rates', 'pricing.manage');
  const canManageFinishing = hasAnyPermission('pricing.manage_finishing_rates', 'pricing.manage');
  const canManageRules = hasAnyPermission('pricing.manage_rules', 'pricing.manage');
  const canPublishRules = hasAnyPermission('pricing.publish_rules', 'pricing.manage');
  const canManageDiscounts = hasAnyPermission('pricing.manage_discounts', 'pricing.manage');
  const canManageTax = hasAnyPermission('pricing.manage_tax_rates', 'pricing.manage');
  const canCalculateInternal = hasAnyPermission('pricing.calculate_internal', 'pricing.manage');
  const canViewAudit = hasAnyPermission('pricing.view_audit', 'audit.view', 'pricing.manage');

  const [tab, setTab] = useState<PricingTabKey>('overview');
  const [overview, setOverview] = useState<PricingOverviewPayload | null>(null);
  const [products, setProducts] = useState<
    { id: number; sku: string; slug: string; nameEn: string; nameBn: string }[]
  >([]);
  const [categories, setCategories] = useState<{ id: number; nameEn: string; nameBn: string }[]>([]);
  const [auditItems, setAuditItems] = useState<
    {
      id: number;
      actionType: string;
      entityType: string;
      entityId: string;
      summary: string;
      actorName: string | null;
      createdAt: string | null;
    }[]
  >([]);
  const [selectedRuleVersions, setSelectedRuleVersions] = useState<{
    ruleId: number;
    versions: {
      id: number;
      versionNumber: number;
      versionStatus: string;
      changeNotes: string | null;
      authorName: string | null;
      createdAt: string | null;
    }[];
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [costComparison, setCostComparison] = useState<InventoryCostComparisonPayload | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Edit IDs for create/update modes
  const [editingPaperId, setEditingPaperId] = useState<number | null>(null);
  const [editingMachineId, setEditingMachineId] = useState<number | null>(null);
  const [editingPrintRateId, setEditingPrintRateId] = useState<number | null>(null);
  const [editingFinishId, setEditingFinishId] = useState<number | null>(null);
  const [editingExtraCostId, setEditingExtraCostId] = useState<number | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [editingDiscountId, setEditingDiscountId] = useState<number | null>(null);
  const [editingTaxId, setEditingTaxId] = useState<number | null>(null);

  const [paperForm, setPaperForm] = useState(EMPTY_PAPER_FORM);
  const [machineForm, setMachineForm] = useState(EMPTY_MACHINE_FORM);
  const [printRateForm, setPrintRateForm] = useState(EMPTY_PRINT_RATE_FORM);
  const [finishForm, setFinishForm] = useState(EMPTY_FINISH_FORM);
  const [extraCostForm, setExtraCostForm] = useState(EMPTY_EXTRA_COST_FORM);
  const [ruleForm, setRuleForm] = useState(EMPTY_RULE_FORM);
  const [ruleTiers, setRuleTiers] = useState<TierDraftRow[]>([]);
  const [discountForm, setDiscountForm] = useState(EMPTY_DISCOUNT_FORM);
  const [taxForm, setTaxForm] = useState(EMPTY_TAX_FORM);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [ov, prodRes, catRes, compRes] = await Promise.all([
        fetchPricingOverview(),
        adminCatalogApi.listProducts({ limit: 100 }).catch(() => ({ items: [] })),
        adminCatalogApi.listCategories().catch(() => ({ items: [] })),
        canViewCosts ? fetchInventoryCostComparison().catch(() => null) : Promise.resolve(null),
      ]);
      setOverview(ov);
      setCostComparison(compRes);
      setProducts(
        (prodRes.items ?? []).map((p) => ({
          id: Number(p.id),
          sku: p.sku,
          slug: p.slug,
          nameEn: p.nameEn,
          nameBn: p.nameBn,
        })),
      );
      setCategories(
        (catRes.items ?? []).map((c) => ({
          id: Number(c.id),
          nameEn: c.nameEn,
          nameBn: c.nameBn,
        })),
      );
      setPaperForm((prev) => ({
        ...prev,
        paperTypeId: prev.paperTypeId || (ov.paperTypes?.[0]?.id ? String(ov.paperTypes[0].id) : ''),
      }));
      setPrintRateForm((prev) => ({
        ...prev,
        machineId: prev.machineId || (ov.machines?.[0]?.id ? String(ov.machines[0].id) : ''),
      }));
      setFinishForm((prev) => ({
        ...prev,
        finishingOptionId:
          prev.finishingOptionId ||
          (ov.finishingOptions?.[0]?.id ? String(ov.finishingOptions[0].id) : ''),
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load pricing workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (tab === 'audit' && canViewAudit) {
      fetchPricingAuditLogs()
        .then((res) => setAuditItems(res.items))
        .catch(() => setAuditItems([]));
    }
  }, [tab, canViewAudit]);

  const notifyOk = async (msg: string) => {
    setStatusMessage(msg);
    setErrorMessage(null);
    await loadData();
  };

  // --- Paper Rate Handlers ---
  const resetPaperForm = () => {
    setEditingPaperId(null);
    setPaperForm({
      ...EMPTY_PAPER_FORM,
      paperTypeId: overview?.paperTypes[0]?.id ? String(overview.paperTypes[0].id) : '',
    });
  };

  const startEditPaper = (r: PaperRateItem) => {
    setEditingPaperId(r.id);
    setPaperForm({
      paperTypeId: String(r.paperTypeId),
      gsm: String(r.gsm),
      sheetWidthInch: String(r.sheetWidthInch),
      sheetHeightInch: String(r.sheetHeightInch),
      purchaseUnit: r.purchaseUnit,
      sheetsPerReam: r.sheetsPerReam !== null ? String(r.sheetsPerReam) : '500',
      conversionFactor: String(r.conversionFactor ?? 1),
      purchaseRate: r.purchaseRate !== null ? String(r.purchaseRate) : String(r.costPerSheet),
      wastagePercent: String(r.wastagePercent ?? 0),
      notes: r.notes ?? '',
    });
  };

  const handlePaperSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        gsm: Number(paperForm.gsm),
        sheetWidthInch: Number(paperForm.sheetWidthInch),
        sheetHeightInch: Number(paperForm.sheetHeightInch),
        purchaseUnit: paperForm.purchaseUnit,
        sheetsPerReam: paperForm.purchaseUnit === 'ream' ? Number(paperForm.sheetsPerReam || 500) : null,
        conversionFactor: Number(paperForm.conversionFactor || 1),
        purchaseRate: Number(paperForm.purchaseRate),
        wastagePercent: Number(paperForm.wastagePercent || 0),
        notes: paperForm.notes || null,
      };
      if (editingPaperId) {
        const res = await updatePaperRate(editingPaperId, payload);
        resetPaperForm();
        await notifyOk(
          res.retiredPreviousId
            ? `Updated paper rate: retired #${res.retiredPreviousId} and activated historical replacement #${res.id}.`
            : `Updated paper rate #${res.id}.`,
        );
      } else {
        await createPaperRate({
          paperTypeId: Number(paperForm.paperTypeId),
          ...payload,
        });
        resetPaperForm();
        await notifyOk('Paper rate saved.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save paper rate.');
    }
  };

  const togglePaperActive = async (r: PaperRateItem) => {
    try {
      await updatePaperRate(r.id, { isActive: !r.isActive });
      await notifyOk(`Paper rate #${r.id} marked ${!r.isActive ? 'Active' : 'Retired'}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to toggle paper rate.');
    }
  };

  // --- Machine Handlers ---
  const resetMachineForm = () => {
    setEditingMachineId(null);
    setMachineForm(EMPTY_MACHINE_FORM);
  };

  const startEditMachine = (m: PrintingMachineItem) => {
    setEditingMachineId(m.id);
    setMachineForm({
      machineCode: m.machineCode,
      name: m.name,
      machineType: m.machineType as typeof EMPTY_MACHINE_FORM.machineType,
      printingTechnology: m.printingTechnology,
      minWidthInch: m.minWidthInch !== null && m.minWidthInch !== undefined ? String(m.minWidthInch) : '',
      minHeightInch: m.minHeightInch !== null && m.minHeightInch !== undefined ? String(m.minHeightInch) : '',
      maxWidthInch: m.maxWidthInch !== null ? String(m.maxWidthInch) : '',
      maxHeightInch: m.maxHeightInch !== null ? String(m.maxHeightInch) : '',
      minGsm: m.minGsm !== null ? String(m.minGsm) : '',
      maxGsm: m.maxGsm !== null ? String(m.maxGsm) : '',
      plateSetupCost: String(m.plateSetupCost ?? 0),
      minimumRunCharge: String(m.minimumRunCharge ?? 0),
      hourlyRate: String(m.hourlyRate ?? 0),
      capacityPerHour: m.capacityPerHour !== null && m.capacityPerHour !== undefined ? String(m.capacityPerHour) : '',
      wastagePercent: String(m.wastagePercent ?? 0),
      notes: m.notes ?? '',
    });
  };

  const handleMachineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const common = {
        name: machineForm.name,
        machineType: machineForm.machineType,
        printingTechnology: machineForm.printingTechnology,
        minWidthInch: machineForm.minWidthInch ? Number(machineForm.minWidthInch) : null,
        minHeightInch: machineForm.minHeightInch ? Number(machineForm.minHeightInch) : null,
        maxWidthInch: machineForm.maxWidthInch ? Number(machineForm.maxWidthInch) : null,
        maxHeightInch: machineForm.maxHeightInch ? Number(machineForm.maxHeightInch) : null,
        minGsm: machineForm.minGsm ? Number(machineForm.minGsm) : null,
        maxGsm: machineForm.maxGsm ? Number(machineForm.maxGsm) : null,
        plateSetupCost: Number(machineForm.plateSetupCost || 0),
        minimumRunCharge: Number(machineForm.minimumRunCharge || 0),
        hourlyRate: Number(machineForm.hourlyRate || 0),
        capacityPerHour: machineForm.capacityPerHour ? Number(machineForm.capacityPerHour) : null,
        wastagePercent: Number(machineForm.wastagePercent || 0),
        notes: machineForm.notes || null,
      };
      if (editingMachineId) {
        await updatePrintingMachine(editingMachineId, common);
        resetMachineForm();
        await notifyOk('Printing machine updated.');
      } else {
        await createPrintingMachine({
          machineCode: machineForm.machineCode,
          ...common,
        });
        resetMachineForm();
        await notifyOk('Printing machine registered.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save machine.');
    }
  };

  const toggleMachineActive = async (m: PrintingMachineItem) => {
    try {
      await updatePrintingMachine(m.id, { isActive: !m.isActive });
      await notifyOk(`Machine ${m.name} marked ${!m.isActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update machine status.');
    }
  };

  // --- Printing Rate Handlers ---
  const resetPrintRateForm = () => {
    setEditingPrintRateId(null);
    setPrintRateForm({
      ...EMPTY_PRINT_RATE_FORM,
      machineId: overview?.machines[0]?.id ? String(overview.machines[0].id) : '',
    });
  };

  const startEditPrintRate = (pr: PrintingRateItem) => {
    setEditingPrintRateId(pr.id);
    setPrintRateForm({
      machineId: String(pr.machineId),
      printingTechnology: pr.printingTechnology,
      colorMode: pr.colorMode,
      sideMode: pr.sideMode,
      rateBasis: pr.rateBasis,
      minGsm: pr.minGsm !== null && pr.minGsm !== undefined ? String(pr.minGsm) : '',
      maxGsm: pr.maxGsm !== null && pr.maxGsm !== undefined ? String(pr.maxGsm) : '',
      minQuantity: String(pr.minQuantity ?? 1),
      maxQuantity: pr.maxQuantity !== null ? String(pr.maxQuantity) : '',
      rateAmount: String(pr.rateAmount),
      minimumImpressionCharge: String(pr.minimumImpressionCharge ?? 0),
      laborCostPerBatch: String(pr.laborCostPerBatch ?? 0),
      setupCharge: String(pr.setupCharge ?? 0),
      priority: String(pr.priority ?? 100),
      notes: pr.notes ?? '',
    });
  };

  const handlePrintRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        machineId: Number(printRateForm.machineId),
        printingTechnology: printRateForm.printingTechnology,
        colorMode: printRateForm.colorMode,
        sideMode: printRateForm.sideMode,
        rateBasis: printRateForm.rateBasis,
        minGsm: printRateForm.minGsm ? Number(printRateForm.minGsm) : null,
        maxGsm: printRateForm.maxGsm ? Number(printRateForm.maxGsm) : null,
        minQuantity: Number(printRateForm.minQuantity || 1),
        maxQuantity: printRateForm.maxQuantity ? Number(printRateForm.maxQuantity) : null,
        rateAmount: Number(printRateForm.rateAmount),
        minimumImpressionCharge: Number(printRateForm.minimumImpressionCharge || 0),
        laborCostPerBatch: Number(printRateForm.laborCostPerBatch || 0),
        setupCharge: Number(printRateForm.setupCharge || 0),
        priority: Number(printRateForm.priority || 100),
        notes: printRateForm.notes || null,
      };
      if (editingPrintRateId) {
        await updatePrintingRate(editingPrintRateId, payload);
        resetPrintRateForm();
        await notifyOk('Printing rate updated.');
      } else {
        await createPrintingRate(payload);
        resetPrintRateForm();
        await notifyOk('Printing rate saved.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save printing rate.');
    }
  };

  const togglePrintRateActive = async (pr: PrintingRateItem) => {
    try {
      await updatePrintingRate(pr.id, { isActive: !pr.isActive });
      await notifyOk(`Printing rate #${pr.id} marked ${!pr.isActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update printing rate.');
    }
  };

  // --- Finishing Rate Handlers ---
  const resetFinishForm = () => {
    setEditingFinishId(null);
    setFinishForm({
      ...EMPTY_FINISH_FORM,
      finishingOptionId: overview?.finishingOptions[0]?.id ? String(overview.finishingOptions[0].id) : '',
    });
  };

  const startEditFinish = (fr: FinishingRateItem) => {
    setEditingFinishId(fr.id);
    setFinishForm({
      finishingOptionId: String(fr.finishingOptionId),
      chargeBasis: fr.chargeBasis,
      rateAmount: String(fr.rateAmount),
      minimumCharge: String(fr.minimumCharge ?? 0),
      setupCharge: String(fr.setupCharge ?? 0),
      wastagePercent: String(fr.wastagePercent ?? 0),
      notes: fr.notes ?? '',
    });
  };

  const handleFinishingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        chargeBasis: finishForm.chargeBasis,
        rateAmount: Number(finishForm.rateAmount),
        minimumCharge: Number(finishForm.minimumCharge || 0),
        setupCharge: Number(finishForm.setupCharge || 0),
        wastagePercent: Number(finishForm.wastagePercent || 0),
        notes: finishForm.notes || null,
      };
      if (editingFinishId) {
        await updateFinishingRate(editingFinishId, payload);
        resetFinishForm();
        await notifyOk('Finishing rate updated.');
      } else {
        await createFinishingRate({
          finishingOptionId: Number(finishForm.finishingOptionId),
          ...payload,
        });
        resetFinishForm();
        await notifyOk('Finishing rate saved.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save finishing rate.');
    }
  };

  const toggleFinishingActive = async (fr: FinishingRateItem) => {
    try {
      await updateFinishingRate(fr.id, { isActive: !fr.isActive });
      await notifyOk(`Finishing rate #${fr.id} marked ${!fr.isActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update finishing rate.');
    }
  };

  // --- Additional Cost Handlers ---
  const resetExtraCostForm = () => {
    setEditingExtraCostId(null);
    setExtraCostForm(EMPTY_EXTRA_COST_FORM);
  };

  const startEditExtraCost = (c: AdditionalCostItem) => {
    setEditingExtraCostId(c.id);
    setExtraCostForm({
      costCode: c.costCode,
      nameEn: c.nameEn,
      nameBn: c.nameBn,
      costCategory: c.costCategory,
      calculationBasis: c.calculationBasis,
      applicability: c.applicability,
      amountOrRate: String(c.amountOrRate),
      isCustomerVisible: c.isCustomerVisible,
    });
  };

  const handleExtraCostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const common = {
        nameEn: extraCostForm.nameEn,
        nameBn: extraCostForm.nameBn,
        costCategory: extraCostForm.costCategory,
        calculationBasis: extraCostForm.calculationBasis,
        applicability: extraCostForm.applicability,
        amountOrRate: Number(extraCostForm.amountOrRate),
        isCustomerVisible: extraCostForm.isCustomerVisible,
      };
      if (editingExtraCostId) {
        await updateAdditionalCost(editingExtraCostId, common);
        resetExtraCostForm();
        await notifyOk('Additional production cost updated.');
      } else {
        await createAdditionalCost({
          costCode: extraCostForm.costCode,
          ...common,
        });
        resetExtraCostForm();
        await notifyOk('Additional production cost saved.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save production cost.');
    }
  };

  const toggleExtraCostActive = async (c: AdditionalCostItem) => {
    try {
      await updateAdditionalCost(c.id, { isActive: !c.isActive });
      await notifyOk(`Production cost ${c.costCode} marked ${!c.isActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update production cost.');
    }
  };

  // --- Pricing Rule Handlers ---
  const resetRuleForm = () => {
    setEditingRuleId(null);
    setRuleForm(EMPTY_RULE_FORM);
    setRuleTiers([]);
  };

  const startEditRule = (r: PricingRuleItem) => {
    setEditingRuleId(r.id);
    const comp = r.componentsConfig ?? {};
    const imp = r.impositionConfig ?? {};
    setRuleForm({
      productId: r.productId ? String(r.productId) : '',
      categoryId: r.categoryId ? String(r.categoryId) : '',
      ruleName: r.ruleName,
      pricingMethod: r.pricingMethod,
      defaultMachineId: r.defaultMachineId ? String(r.defaultMachineId) : '',
      minimumOrderQuantity: String(r.minimumOrderQuantity ?? 1),
      minimumOrderCharge: String(r.minimumOrderCharge ?? 0),
      baseSetupCost: String(r.baseSetupCost ?? 0),
      designCostDefault: String(r.designCostDefault ?? 0),
      packagingCostDefault: String(r.packagingCostDefault ?? 0),
      wastagePercent: String(r.wastagePercent ?? 0),
      sellingStrategy: r.sellingStrategy,
      profitMarginPercent: String(r.profitMarginPercent ?? 0),
      fixedProfitAmount: String(r.fixedProfitAmount ?? 0),
      urgentSurchargePercent: String(r.urgentSurchargePercent ?? 0),
      roundingMode: r.roundingMode || 'nearest_1',
      taxRateId: r.taxRateId ? String(r.taxRateId) : '',
      isTaxExempt: Boolean(r.isTaxExempt),
      belowCostProtection: Boolean(r.belowCostProtection),
      priority: String(r.priority ?? 100),
      baseUnitRate: comp.baseUnitRate !== undefined ? String(comp.baseUnitRate) : '',
      baseFixedPrice: comp.baseFixedPrice !== undefined ? String(comp.baseFixedPrice) : '',
      perPageRate: comp.perPageRate !== undefined ? String(comp.perPageRate) : '',
      areaRatePerSqft: comp.areaRatePerSqft !== undefined ? String(comp.areaRatePerSqft) : '',
      includePaperCost: comp.includePaperCost !== false,
      includePrintingCost: comp.includePrintingCost !== false,
      bleedMm: imp.bleedMm !== undefined ? String(imp.bleedMm) : '3',
      gutterXMm: imp.gutterXMm !== undefined ? String(imp.gutterXMm) : '2',
      gutterYMm: imp.gutterYMm !== undefined ? String(imp.gutterYMm) : '2',
      gripperMm: imp.gripperMm !== undefined ? String(imp.gripperMm) : '10',
      allowRotation: imp.allowRotation !== false,
      wasteSetupSheets: imp.wasteSetupSheets !== undefined ? String(imp.wasteSetupSheets) : '5',
      changeNotes: '',
    });
    setRuleTiers(
      (r.tiers ?? []).map((tier) => ({
        minQuantity: String(tier.minQuantity),
        maxQuantity: tier.maxQuantity !== null ? String(tier.maxQuantity) : '',
        calculationMode: (tier.calculationMode as TierDraftRow['calculationMode']) || 'single_tier',
        unitPriceOverride: tier.unitPriceOverride !== null ? String(tier.unitPriceOverride) : '',
        discountPercent: String(tier.discountPercent ?? 0),
        fixedDiscountAmount: String(tier.fixedDiscountAmount ?? 0),
      })),
    );
  };

  const handleRuleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const common = {
        ruleName: ruleForm.ruleName,
        pricingMethod: ruleForm.pricingMethod,
        defaultMachineId: ruleForm.defaultMachineId ? Number(ruleForm.defaultMachineId) : null,
        minimumOrderQuantity: Number(ruleForm.minimumOrderQuantity || 1),
        minimumOrderCharge: Number(ruleForm.minimumOrderCharge || 0),
        baseSetupCost: Number(ruleForm.baseSetupCost || 0),
        designCostDefault: Number(ruleForm.designCostDefault || 0),
        packagingCostDefault: Number(ruleForm.packagingCostDefault || 0),
        wastagePercent: Number(ruleForm.wastagePercent || 0),
        sellingStrategy: ruleForm.sellingStrategy,
        profitMarginPercent: Number(ruleForm.profitMarginPercent || 0),
        fixedProfitAmount: Number(ruleForm.fixedProfitAmount || 0),
        urgentSurchargePercent: Number(ruleForm.urgentSurchargePercent || 0),
        roundingMode: ruleForm.roundingMode,
        taxRateId: ruleForm.taxRateId ? Number(ruleForm.taxRateId) : null,
        isTaxExempt: ruleForm.isTaxExempt,
        belowCostProtection: ruleForm.belowCostProtection,
        priority: Number(ruleForm.priority || 100),
        impositionConfig: {
          bleedMm: Number(ruleForm.bleedMm || 0),
          gutterXMm: Number(ruleForm.gutterXMm || 0),
          gutterYMm: Number(ruleForm.gutterYMm || 0),
          gripperMm: Number(ruleForm.gripperMm || 0),
          allowRotation: ruleForm.allowRotation,
          wasteSetupSheets: Number(ruleForm.wasteSetupSheets || 0),
        },
        componentsConfig: {
          includePaperCost: ruleForm.includePaperCost,
          includePrintingCost: ruleForm.includePrintingCost,
          ...(ruleForm.baseUnitRate ? { baseUnitRate: Number(ruleForm.baseUnitRate) } : {}),
          ...(ruleForm.baseFixedPrice ? { baseFixedPrice: Number(ruleForm.baseFixedPrice) } : {}),
          ...(ruleForm.perPageRate ? { perPageRate: Number(ruleForm.perPageRate) } : {}),
          ...(ruleForm.areaRatePerSqft ? { areaRatePerSqft: Number(ruleForm.areaRatePerSqft) } : {}),
        },
        tiers: ruleTiers
          .filter((row) => Number(row.minQuantity) >= 1)
          .map((row) => ({
            minQuantity: Number(row.minQuantity),
            maxQuantity: row.maxQuantity ? Number(row.maxQuantity) : null,
            calculationMode: row.calculationMode,
            unitPriceOverride: row.unitPriceOverride ? Number(row.unitPriceOverride) : null,
            discountPercent: Number(row.discountPercent || 0),
            fixedDiscountAmount: Number(row.fixedDiscountAmount || 0),
          })),
        changeNotes: ruleForm.changeNotes || null,
      };

      if (editingRuleId) {
        const res = await updatePricingRule(editingRuleId, common);
        resetRuleForm();
        await notifyOk(
          `Rule #${res.ruleId} saved as draft v${res.versionNumber} (publish to activate on storefront).`,
        );
      } else {
        await createPricingRule({
          productId: ruleForm.productId ? Number(ruleForm.productId) : null,
          categoryId: ruleForm.categoryId ? Number(ruleForm.categoryId) : null,
          ...common,
        });
        resetRuleForm();
        await notifyOk('Draft pricing rule created (publish it to activate on storefront).');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save pricing rule.');
    }
  };

  const handlePublishRule = async (ruleId: number) => {
    try {
      await publishPricingRule(ruleId, {});
      await notifyOk(`Pricing rule #${ruleId} published.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Publish failed.');
    }
  };

  const handleRetireRule = async (ruleId: number) => {
    try {
      await retirePricingRule(ruleId);
      await notifyOk(`Pricing rule #${ruleId} retired.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Retire failed.');
    }
  };

  const handleViewVersions = async (ruleId: number) => {
    try {
      const res = await fetchRuleVersions(ruleId);
      setSelectedRuleVersions({ ruleId, versions: res.versions });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load rule versions.');
    }
  };

  const handleRestoreVersion = async (ruleId: number, ver: number) => {
    try {
      await restoreRuleVersion(ruleId, ver);
      await handleViewVersions(ruleId);
      await notifyOk(`Restored v${ver} into new draft on rule #${ruleId}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  // --- Discount & Tax Handlers ---
  const resetDiscountForm = () => {
    setEditingDiscountId(null);
    setDiscountForm(EMPTY_DISCOUNT_FORM);
  };

  const startEditDiscount = (d: DiscountItem) => {
    setEditingDiscountId(d.id);
    setDiscountForm({
      nameEn: d.nameEn,
      nameBn: d.nameBn,
      discountType: d.discountType,
      discountValue: String(d.discountValue),
      scope: d.scope,
      productId: d.productId ? String(d.productId) : '',
      categoryId: d.categoryId ? String(d.categoryId) : '',
      stackMode: d.stackMode,
      priority: String(d.priority ?? 100),
    });
  };

  const handleDiscountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        nameEn: discountForm.nameEn,
        nameBn: discountForm.nameBn,
        discountType: discountForm.discountType,
        discountValue: Number(discountForm.discountValue),
        scope: discountForm.scope,
        productId: discountForm.productId ? Number(discountForm.productId) : null,
        categoryId: discountForm.categoryId ? Number(discountForm.categoryId) : null,
        stackMode: discountForm.stackMode,
        priority: Number(discountForm.priority || 100),
      };
      if (editingDiscountId) {
        await updateDiscountRule(editingDiscountId, payload);
        resetDiscountForm();
        await notifyOk('Discount rule updated.');
      } else {
        await createDiscountRule(payload);
        resetDiscountForm();
        await notifyOk('Discount rule saved.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save discount rule.');
    }
  };

  const toggleDiscountActive = async (d: DiscountItem) => {
    try {
      await updateDiscountRule(d.id, { isActive: !d.isActive });
      await notifyOk(`Discount "${d.nameEn}" marked ${!d.isActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update discount.');
    }
  };

  const resetTaxForm = () => {
    setEditingTaxId(null);
    setTaxForm(EMPTY_TAX_FORM);
  };

  const startEditTax = (tr: TaxRateItem) => {
    setEditingTaxId(tr.id);
    setTaxForm({
      code: tr.code,
      nameEn: tr.nameEn,
      nameBn: tr.nameBn,
      ratePercent: String(tr.ratePercent),
      isInclusive: tr.isInclusive,
      calculationOrder: String(tr.calculationOrder ?? 10),
    });
  };

  const handleTaxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        code: taxForm.code,
        nameEn: taxForm.nameEn,
        nameBn: taxForm.nameBn,
        ratePercent: Number(taxForm.ratePercent),
        isInclusive: taxForm.isInclusive,
        calculationOrder: Number(taxForm.calculationOrder || 10),
      };
      if (editingTaxId) {
        await updateTaxRateRule(editingTaxId, payload);
        resetTaxForm();
        await notifyOk('Tax rate updated.');
      } else {
        await createTaxRateRule(payload);
        resetTaxForm();
        await notifyOk('Tax rate saved.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save tax rate.');
    }
  };

  const toggleTaxActive = async (tr: TaxRateItem) => {
    try {
      await updateTaxRateRule(tr.id, { isActive: !tr.isActive });
      await notifyOk(`Tax rule ${tr.code} marked ${!tr.isActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update tax rate.');
    }
  };

  const tabs: { key: PricingTabKey; en: string; bn: string; icon: typeof Layers; show: boolean }[] = [
    { key: 'overview', en: 'Overview', bn: 'ওভারভিউ', icon: Activity, show: true },
    { key: 'paper_rates', en: 'Paper Rates', bn: 'কাগজের দর', icon: FileSpreadsheet, show: canViewCosts || canManagePaper },
    { key: 'machines_printing', en: 'Machines & Press', bn: 'মেশিন ও প্রিন্ট', icon: Cpu, show: true },
    { key: 'finishing_costs', en: 'Finishing & Costs', bn: 'ফিনিশিং ও চার্জ', icon: Scissors, show: true },
    { key: 'rules_versions', en: 'Pricing Rules', bn: 'প্রাইসিং নিয়ম', icon: Layers, show: true },
    { key: 'discounts_taxes', en: 'Discounts & Tax', bn: 'ছাড় ও ভ্যাট', icon: Percent, show: true },
    { key: 'calculator', en: 'Cost Simulator', bn: 'কস্ট ক্যালকুলেটর', icon: Calculator, show: canCalculateInternal },
    { key: 'audit', en: 'Audit History', bn: 'অডিট ইতিহাস', icon: History, show: canViewAudit },
  ];

  const sheetCostPreview = (() => {
    const rate = Number(paperForm.purchaseRate);
    if (!rate || rate < 0) return null;
    if (paperForm.purchaseUnit === 'sheet') return rate;
    if (paperForm.purchaseUnit === 'ream') {
      const sheets = Number(paperForm.sheetsPerReam) || 500;
      return rate / sheets;
    }
    const factor = Number(paperForm.conversionFactor) || 1;
    return rate / factor;
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#142B4A]">
            {language === 'bn' ? 'ডায়নামিক প্রিন্টিং প্রাইসিং ইঞ্জিন' : 'Dynamic Printing Pricing Engine'}
          </h2>
          <p className="text-sm text-slate-600">
            {language === 'bn'
              ? 'কাগজ, মেশিন, ইম্পোজিশন, ফিনিশিং, মার্জিন ও ভ্যাট ভিত্তিক ১৬টি প্রিন্টিং মূল্য পদ্ধতি পরিচালনা করুন।'
              : 'Configure paper stocks, machine capacities, sheet imposition, finishing operations, 16 pricing methods, and tax rules.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs
          .filter((item) => item.show)
          .map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#142B4A] text-white'
                    : 'bg-white border border-slate-200 text-[#142B4A] hover:border-[#F28C28]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>{language === 'bn' ? item.bn : item.en}</span>
              </button>
            );
          })}
      </div>

      {loading && !overview ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {language === 'bn' ? 'প্রাইসিং ডাটা লোড হচ্ছে...' : 'Loading MySQL pricing tables...'}
        </div>
      ) : !overview ? null : (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: 'Paper Rates', value: overview.counts?.activePaperRates ?? 0 },
                  { label: 'Press Machines', value: overview.counts?.machines ?? 0 },
                  { label: 'Printing Rates', value: overview.counts?.activePrintingRates ?? 0 },
                  { label: 'Published Rules', value: overview.counts?.publishedRules ?? 0 },
                  { label: 'Active Tax Rules', value: overview.counts?.activeTaxRates ?? 0 },
                  { label: 'Price Snapshots', value: overview.counts?.snapshotsCount ?? 0 },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-white rounded-xl border border-slate-200 p-4 space-y-1"
                  >
                    <div className="text-xs text-slate-500 font-medium">{stat.label}</div>
                    <div className="text-2xl font-bold text-[#142B4A] tabular-nums">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-bold text-[#142B4A]">
                  {language === 'bn'
                    ? 'সমর্থিত ১৬টি প্রিন্টিং প্রাইসিং পদ্ধতি'
                    : '16 Supported Dynamic Printing Pricing Methods'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  {ALL_PRICING_METHODS.map((m) => (
                    <div
                      key={m.key}
                      className="rounded-lg bg-[#F7F8FA] border border-slate-200 px-3 py-2 flex flex-col gap-0.5"
                    >
                      <span className="font-semibold text-[#142B4A]">
                        {language === 'bn' ? m.bn : m.en}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{m.key}</span>
                    </div>
                  ))}
                </div>
              </div>

              {canViewCosts && costComparison && (
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-[#142B4A]">
                        {language === 'bn'
                          ? 'ইনভেন্টরি ও প্রাইসিং কাগজ খরচ তুলনা (শুধুমাত্র পাঠযোগ্য)'
                          : 'Read-Only Inventory Cost Comparison'}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {language === 'bn' ? costComparison.noteBn : costComparison.noteEn}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                      Valuation: {costComparison.valuationMethod}
                    </span>
                  </div>
                  {(costComparison.items ?? []).length === 0 ? (
                    <p className="text-slate-500">
                      {language === 'bn'
                        ? 'তুলনার জন্য কোনো সক্রিয় কাগজের রেট পাওয়া যায়নি।'
                        : 'No active paper rates available for inventory cost comparison yet.'}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5">Paper / GSM</th>
                            <th className="p-2.5">Pricing Cost/Sheet</th>
                            <th className="p-2.5">Linked Inventory SKU</th>
                            <th className="p-2.5">Inv. Avg Cost</th>
                            <th className="p-2.5">Last PO Cost</th>
                            <th className="p-2.5">On Hand</th>
                            <th className="p-2.5">Variance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(costComparison.items ?? []).map((row) => (
                            <tr key={row.paperRateId}>
                              <td className="p-2.5 font-semibold text-[#142B4A]">
                                {language === 'bn' ? row.paperTypeNameBn : row.paperTypeNameEn} ·{' '}
                                {row.gsm} GSM
                              </td>
                              <td className="p-2.5 tabular-nums">
                                ৳{Number(row.pricingCostPerSheet).toFixed(4)}
                              </td>
                              <td className="p-2.5 font-mono text-slate-600">
                                {row.inventorySku || 'Unlinked'}
                              </td>
                              <td className="p-2.5 tabular-nums">
                                {row.inventoryAverageCost !== null
                                  ? `৳${row.inventoryAverageCost.toFixed(4)}`
                                  : '—'}
                              </td>
                              <td className="p-2.5 tabular-nums">
                                {row.inventoryLastPurchaseCost !== null
                                  ? `৳${row.inventoryLastPurchaseCost.toFixed(4)}`
                                  : '—'}
                              </td>
                              <td className="p-2.5 tabular-nums">
                                {row.onHandQty} {row.inventoryUnitCode || ''}
                              </td>
                              <td className="p-2.5 tabular-nums">
                                {row.variancePercent !== null
                                  ? `${row.variancePercent > 0 ? '+' : ''}${row.variancePercent}%`
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'paper_rates' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {canManagePaper && (
                <form
                  onSubmit={(e) => void handlePaperSubmit(e)}
                  className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-[#142B4A] flex items-center gap-2">
                      {editingPaperId ? (
                        <Edit3 className="w-4 h-4 text-[#F28C28]" />
                      ) : (
                        <Plus className="w-4 h-4 text-[#F28C28]" />
                      )}
                      <span>
                        {editingPaperId
                          ? `Edit Paper Rate #${editingPaperId}`
                          : language === 'bn'
                            ? 'নতুন কাগজের দর'
                            : 'Add Paper / Material Rate'}
                      </span>
                    </h3>
                    {editingPaperId && (
                      <button
                        type="button"
                        onClick={resetPaperForm}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#142B4A] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                  {editingPaperId && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                      Changing cost automatically retires rate #{editingPaperId} and records a new effective rate to preserve historical quotes.
                    </p>
                  )}
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Paper Type</label>
                      <select
                        value={paperForm.paperTypeId}
                        disabled={Boolean(editingPaperId)}
                        onChange={(e) => setPaperForm({ ...paperForm, paperTypeId: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white disabled:bg-slate-100"
                        required
                      >
                        {overview.paperTypes.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">GSM</label>
                        <input
                          type="number"
                          value={paperForm.gsm}
                          onChange={(e) => setPaperForm({ ...paperForm, gsm: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">Width (in)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={paperForm.sheetWidthInch}
                          onChange={(e) =>
                            setPaperForm({ ...paperForm, sheetWidthInch: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">Height (in)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={paperForm.sheetHeightInch}
                          onChange={(e) =>
                            setPaperForm({ ...paperForm, sheetHeightInch: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">Purchase Unit</label>
                        <select
                          value={paperForm.purchaseUnit}
                          onChange={(e) =>
                            setPaperForm({
                              ...paperForm,
                              purchaseUnit: e.target.value as 'sheet' | 'ream' | 'kg' | 'pack',
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                        >
                          <option value="sheet">Sheet</option>
                          <option value="ream">Ream (Configurable Sheets)</option>
                          <option value="pack">Pack</option>
                          <option value="kg">Kg</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">
                          {paperForm.purchaseUnit === 'ream' ? 'Sheets / Ream' : 'Sheets / Unit'}
                        </label>
                        <input
                          type="number"
                          value={
                            paperForm.purchaseUnit === 'ream'
                              ? paperForm.sheetsPerReam
                              : paperForm.conversionFactor
                          }
                          disabled={paperForm.purchaseUnit === 'sheet'}
                          onChange={(e) =>
                            setPaperForm({
                              ...paperForm,
                              ...(paperForm.purchaseUnit === 'ream'
                                ? { sheetsPerReam: e.target.value }
                                : { conversionFactor: e.target.value }),
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums disabled:bg-slate-100"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">
                          Purchase Rate (৳)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={paperForm.purchaseRate}
                          onChange={(e) =>
                            setPaperForm({ ...paperForm, purchaseRate: e.target.value })
                          }
                          placeholder="e.g. 4200"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">Wastage (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={paperForm.wastagePercent}
                          onChange={(e) =>
                            setPaperForm({ ...paperForm, wastagePercent: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                        />
                      </div>
                    </div>

                    <input
                      placeholder="Supplier / stock note (optional)"
                      value={paperForm.notes}
                      onChange={(e) => setPaperForm({ ...paperForm, notes: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                    />

                    {sheetCostPreview !== null && (
                      <div className="rounded bg-[#FFF4E8] border border-[#F28C28]/40 px-3 py-2 text-[#142B4A] font-semibold tabular-nums">
                        Derived Sheet Cost: ৳{sheetCostPreview.toFixed(4)} / sheet
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
                    >
                      {editingPaperId ? 'Update Paper Rate' : 'Save Paper Rate'}
                    </button>
                  </div>
                </form>
              )}

              <div className={`${canManagePaper ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white rounded-xl border border-slate-200 overflow-hidden`}>
                <div className="p-4 border-b border-slate-200 font-bold text-sm text-[#142B4A]">
                  Configured Paper & Material Rates ({overview.paperRates.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-3">Stock</th>
                        <th className="p-3">Sheet Size</th>
                        <th className="p-3">Purchase Basis</th>
                        <th className="p-3">Sheet Cost</th>
                        <th className="p-3">Wastage</th>
                        <th className="p-3">Status</th>
                        {canManagePaper && <th className="p-3 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.paperRates.length === 0 ? (
                        <tr>
                          <td colSpan={canManagePaper ? 7 : 6} className="p-6 text-center text-slate-500">
                            No paper rates configured yet. Configure real supplier/purchase sheet rates above.
                          </td>
                        </tr>
                      ) : (
                        overview.paperRates.map((r) => (
                          <tr key={r.id} className={!r.isActive ? 'opacity-60 bg-slate-50/50' : ''}>
                            <td className="p-3 font-semibold text-[#142B4A]">
                              {r.paperNameEn} · {r.gsm} GSM
                            </td>
                            <td className="p-3 tabular-nums">
                              {r.sheetWidthInch} × {r.sheetHeightInch} {r.sheetUnit}
                            </td>
                            <td className="p-3 tabular-nums">
                              {r.purchaseRate !== null ? `৳${r.purchaseRate} / ${r.purchaseUnit}` : r.purchaseUnit}
                            </td>
                            <td className="p-3 font-bold tabular-nums">
                              {canViewCosts ? `৳${r.costPerSheet.toFixed(4)}` : 'Restricted'}
                            </td>
                            <td className="p-3 tabular-nums">{r.wastagePercent}%</td>
                            <td className="p-3">{r.isActive ? 'Active' : 'Retired'}</td>
                            {canManagePaper && (
                              <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditPaper(r)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void togglePaperActive(r)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-slate-700 hover:border-[#142B4A] cursor-pointer"
                                >
                                  <Power className="w-3 h-3" />
                                  <span>{r.isActive ? 'Retire' : 'Activate'}</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'machines_printing' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {canManageMachines && (
                  <form
                    onSubmit={(e) => void handleMachineSubmit(e)}
                    className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-sm text-[#142B4A]">
                        {editingMachineId
                          ? `Edit Printing Machine #${editingMachineId}`
                          : 'Register Printing Machine'}
                      </h3>
                      {editingMachineId && (
                        <button
                          type="button"
                          onClick={resetMachineForm}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        placeholder="Machine Code (e.g. OFFSET-4C)"
                        value={machineForm.machineCode}
                        disabled={Boolean(editingMachineId)}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, machineCode: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                        required
                      />
                      <input
                        placeholder="Machine Name"
                        value={machineForm.name}
                        onChange={(e) => setMachineForm({ ...machineForm, name: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2"
                        required
                      />
                      <select
                        value={machineForm.machineType}
                        onChange={(e) =>
                          setMachineForm({
                            ...machineForm,
                            machineType: e.target.value as 'offset' | 'digital' | 'large_format' | 'sublimation' | 'other',
                            printingTechnology: e.target.value,
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                      >
                        <option value="offset">Offset</option>
                        <option value="digital">Digital Press</option>
                        <option value="large_format">Large Format</option>
                        <option value="sublimation">Sublimation</option>
                        <option value="other">Other</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Plate / Setup Cost (৳)"
                        value={machineForm.plateSetupCost}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, plateSetupCost: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Min Width (in)"
                        value={machineForm.minWidthInch}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, minWidthInch: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Max Width (in)"
                        value={machineForm.maxWidthInch}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, maxWidthInch: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Min Height (in)"
                        value={machineForm.minHeightInch}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, minHeightInch: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Max Height (in)"
                        value={machineForm.maxHeightInch}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, maxHeightInch: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        placeholder="Min GSM"
                        value={machineForm.minGsm}
                        onChange={(e) => setMachineForm({ ...machineForm, minGsm: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        placeholder="Max GSM"
                        value={machineForm.maxGsm}
                        onChange={(e) => setMachineForm({ ...machineForm, maxGsm: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Min Run Charge (৳)"
                        value={machineForm.minimumRunCharge}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, minimumRunCharge: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Hourly Rate (৳)"
                        value={machineForm.hourlyRate}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, hourlyRate: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        placeholder="Capacity / Hour"
                        value={machineForm.capacityPerHour}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, capacityPerHour: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Wastage (%)"
                        value={machineForm.wastagePercent}
                        onChange={(e) =>
                          setMachineForm({ ...machineForm, wastagePercent: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
                    >
                      {editingMachineId ? 'Update Machine' : 'Save Machine'}
                    </button>
                  </form>
                )}

                {canManagePrinting && (
                  <form
                    onSubmit={(e) => void handlePrintRateSubmit(e)}
                    className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-sm text-[#142B4A]">
                        {editingPrintRateId
                          ? `Edit Printing Rate #${editingPrintRateId}`
                          : 'Add Printing Rate'}
                      </h3>
                      {editingPrintRateId && (
                        <button
                          type="button"
                          onClick={resetPrintRateForm}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={printRateForm.machineId}
                        disabled={Boolean(editingPrintRateId)}
                        onChange={(e) => {
                          const m = overview.machines.find((item) => String(item.id) === e.target.value);
                          setPrintRateForm({
                            ...printRateForm,
                            machineId: e.target.value,
                            printingTechnology: m?.printingTechnology || printRateForm.printingTechnology,
                          });
                        }}
                        className="rounded-lg border border-slate-300 px-3 py-2 bg-white disabled:bg-slate-100"
                        required
                      >
                        <option value="">Select Machine...</option>
                        {overview.machines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={printRateForm.rateBasis}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, rateBasis: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                      >
                        {PRINTING_RATE_BASES.map((rb) => (
                          <option key={rb.value} value={rb.value}>
                            {rb.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={printRateForm.colorMode}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, colorMode: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                      >
                        <option value="full_color_cmyk">Full Color CMYK</option>
                        <option value="two_color">2-Color</option>
                        <option value="single_color">1-Color</option>
                        <option value="black_white">Black & White</option>
                      </select>
                      <select
                        value={printRateForm.sideMode}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, sideMode: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                      >
                        <option value="single_side">Single Side</option>
                        <option value="double_side">Double Side</option>
                      </select>
                      <input
                        type="number"
                        step="0.0001"
                        placeholder="Rate Amount (৳)"
                        value={printRateForm.rateAmount}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, rateAmount: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                        required
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Min Run Charge (৳)"
                        value={printRateForm.minimumImpressionCharge}
                        onChange={(e) =>
                          setPrintRateForm({
                            ...printRateForm,
                            minimumImpressionCharge: e.target.value,
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        placeholder="Min Qty"
                        value={printRateForm.minQuantity}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, minQuantity: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        placeholder="Max Qty (optional)"
                        value={printRateForm.maxQuantity}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, maxQuantity: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Batch Labor (৳)"
                        value={printRateForm.laborCostPerBatch}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, laborCostPerBatch: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Setup Charge (৳)"
                        value={printRateForm.setupCharge}
                        onChange={(e) =>
                          setPrintRateForm({ ...printRateForm, setupCharge: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
                    >
                      {editingPrintRateId ? 'Update Printing Rate' : 'Save Printing Rate'}
                    </button>
                  </form>
                )}
              </div>

              {/* Registered Printing Machines Table */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 text-xs space-y-2">
                <div className="font-bold text-sm text-[#142B4A]">
                  Registered Printing Machines ({overview.machines.length})
                </div>
                {overview.machines.length === 0 ? (
                  <p className="text-slate-500 py-3">
                    No printing machines registered yet. Register offset, digital, or large-format presses above.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="p-2.5">Code / Machine</th>
                          <th className="p-2.5">Technology</th>
                          <th className="p-2.5">Sheet Bounds (in)</th>
                          <th className="p-2.5">GSM Range</th>
                          <th className="p-2.5">Setup / Hourly</th>
                          <th className="p-2.5">Wastage</th>
                          <th className="p-2.5">Status</th>
                          {canManageMachines && <th className="p-2.5 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {overview.machines.map((m) => (
                          <tr key={m.id} className={!m.isActive ? 'opacity-60 bg-slate-50/50' : ''}>
                            <td className="p-2.5 font-semibold text-[#142B4A]">
                              <span className="font-mono text-[11px] text-slate-500 mr-1.5">{m.machineCode}</span>
                              {m.name}
                            </td>
                            <td className="p-2.5">{m.machineType} / {m.printingTechnology}</td>
                            <td className="p-2.5 tabular-nums">
                              {m.minWidthInch ?? '—'}×{m.minHeightInch ?? '—'} to {m.maxWidthInch ?? '—'}×{m.maxHeightInch ?? '—'}
                            </td>
                            <td className="p-2.5 tabular-nums">
                              {m.minGsm ?? '—'}–{m.maxGsm ?? '—'}
                            </td>
                            <td className="p-2.5 tabular-nums">
                              ৳{m.plateSetupCost} / ৳{m.hourlyRate} hr
                            </td>
                            <td className="p-2.5 tabular-nums">{m.wastagePercent}%</td>
                            <td className="p-2.5">{m.isActive ? 'Active' : 'Inactive'}</td>
                            {canManageMachines && (
                              <td className="p-2.5 text-right whitespace-nowrap space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditMachine(m)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void toggleMachineActive(m)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-slate-700 hover:border-[#142B4A] cursor-pointer"
                                >
                                  <Power className="w-3 h-3" />
                                  <span>{m.isActive ? 'Disable' : 'Enable'}</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Active Printing Rates Table */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 text-xs space-y-2">
                <div className="font-bold text-sm text-[#142B4A]">
                  Configured Printing Rates ({overview.printingRates.length})
                </div>
                {overview.printingRates.length === 0 ? (
                  <p className="text-slate-500 py-3">No printing rates configured yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="p-2.5">Machine</th>
                          <th className="p-2.5">Color / Side</th>
                          <th className="p-2.5">Basis</th>
                          <th className="p-2.5">Qty Range</th>
                          <th className="p-2.5">Rate</th>
                          <th className="p-2.5">Min Charge</th>
                          <th className="p-2.5">Status</th>
                          {canManagePrinting && <th className="p-2.5 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {overview.printingRates.map((pr) => (
                          <tr key={pr.id} className={!pr.isActive ? 'opacity-60 bg-slate-50/50' : ''}>
                            <td className="p-2.5 font-semibold">{pr.machineName}</td>
                            <td className="p-2.5">
                              {pr.colorMode} · {pr.sideMode}
                            </td>
                            <td className="p-2.5 font-mono">{pr.rateBasis}</td>
                            <td className="p-2.5 tabular-nums">
                              {pr.minQuantity}–{pr.maxQuantity ?? '∞'}
                            </td>
                            <td className="p-2.5 tabular-nums font-bold">৳{pr.rateAmount}</td>
                            <td className="p-2.5 tabular-nums">৳{pr.minimumImpressionCharge}</td>
                            <td className="p-2.5">{pr.isActive ? 'Active' : 'Inactive'}</td>
                            {canManagePrinting && (
                              <td className="p-2.5 text-right whitespace-nowrap space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditPrintRate(pr)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void togglePrintRateActive(pr)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-slate-700 hover:border-[#142B4A] cursor-pointer"
                                >
                                  <Power className="w-3 h-3" />
                                  <span>{pr.isActive ? 'Disable' : 'Enable'}</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'finishing_costs' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-[#142B4A]">
                    {editingFinishId
                      ? `Edit Finishing Rate #${editingFinishId}`
                      : 'Finishing Operation Rates'}
                  </h3>
                  {editingFinishId && (
                    <button
                      type="button"
                      onClick={resetFinishForm}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#142B4A] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
                {canManageFinishing && (
                  <form onSubmit={(e) => void handleFinishingSubmit(e)} className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={finishForm.finishingOptionId}
                        disabled={Boolean(editingFinishId)}
                        onChange={(e) =>
                          setFinishForm({ ...finishForm, finishingOptionId: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white disabled:bg-slate-100"
                      >
                        {overview.finishingOptions.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.nameEn}
                          </option>
                        ))}
                      </select>
                      <select
                        value={finishForm.chargeBasis}
                        onChange={(e) =>
                          setFinishForm({ ...finishForm, chargeBasis: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                      >
                        {FINISHING_CHARGE_BASES.map((fb) => (
                          <option key={fb.value} value={fb.value}>
                            {fb.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.0001"
                        placeholder="Rate Amount (৳)"
                        value={finishForm.rateAmount}
                        onChange={(e) =>
                          setFinishForm({ ...finishForm, rateAmount: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                        required
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Min Charge (৳)"
                        value={finishForm.minimumCharge}
                        onChange={(e) =>
                          setFinishForm({ ...finishForm, minimumCharge: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Setup Charge (৳)"
                        value={finishForm.setupCharge}
                        onChange={(e) =>
                          setFinishForm({ ...finishForm, setupCharge: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Wastage (%)"
                        value={finishForm.wastagePercent}
                        onChange={(e) =>
                          setFinishForm({ ...finishForm, wastagePercent: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
                    >
                      {editingFinishId ? 'Update Finishing Rate' : 'Save Finishing Rate'}
                    </button>
                  </form>
                )}

                <div className="divide-y divide-slate-100 text-xs">
                  {overview.finishingRates.length === 0 ? (
                    <p className="text-slate-500">No finishing rates defined yet.</p>
                  ) : (
                    overview.finishingRates.map((fr) => (
                      <div key={fr.id} className={`py-2.5 flex flex-wrap items-center justify-between gap-2 ${!fr.isActive ? 'opacity-60' : ''}`}>
                        <div>
                          <span className="font-semibold text-[#142B4A]">
                            {fr.finishingNameEn} ({fr.chargeBasis})
                          </span>
                          <span className="ml-2 tabular-nums text-slate-600">
                            ৳{fr.rateAmount} · min ৳{fr.minimumCharge}
                          </span>
                        </div>
                        {canManageFinishing && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditFinish(fr)}
                              className="px-2 py-1 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleFinishingActive(fr)}
                              className="px-2 py-1 rounded border border-slate-300 text-slate-700 cursor-pointer"
                            >
                              {fr.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-[#142B4A]">
                    {editingExtraCostId
                      ? `Edit Production Cost #${editingExtraCostId}`
                      : 'Additional Production Costs (Design, Plate, Packaging, Outsourced)'}
                  </h3>
                  {editingExtraCostId && (
                    <button
                      type="button"
                      onClick={resetExtraCostForm}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#142B4A] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
                {canManageRules && (
                  <form onSubmit={(e) => void handleExtraCostSubmit(e)} className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        placeholder="Cost Code (e.g. DIE-PLATE)"
                        value={extraCostForm.costCode}
                        disabled={Boolean(editingExtraCostId)}
                        onChange={(e) =>
                          setExtraCostForm({ ...extraCostForm, costCode: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 disabled:bg-slate-100"
                        required
                      />
                      <input
                        placeholder="Name (EN)"
                        value={extraCostForm.nameEn}
                        onChange={(e) =>
                          setExtraCostForm({ ...extraCostForm, nameEn: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2"
                        required
                      />
                      <input
                        placeholder="নাম (বাংলা)"
                        value={extraCostForm.nameBn}
                        onChange={(e) =>
                          setExtraCostForm({ ...extraCostForm, nameBn: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2"
                        required
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Amount / Rate"
                        value={extraCostForm.amountOrRate}
                        onChange={(e) =>
                          setExtraCostForm({ ...extraCostForm, amountOrRate: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                        required
                      />
                      <select
                        value={extraCostForm.costCategory}
                        onChange={(e) =>
                          setExtraCostForm({ ...extraCostForm, costCategory: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                      >
                        <option value="plate_prep">Plate Preparation</option>
                        <option value="design">Design Service</option>
                        <option value="artwork_prep">Artwork Prep</option>
                        <option value="machine_setup">Machine Setup</option>
                        <option value="labor">Labor / Operator</option>
                        <option value="packaging">Packaging & Bundling</option>
                        <option value="outsourced">Outsourced Processing</option>
                        <option value="handling">Handling</option>
                        <option value="urgent">Urgent Handling</option>
                        <option value="other">Other</option>
                      </select>
                      <select
                        value={extraCostForm.calculationBasis}
                        onChange={(e) =>
                          setExtraCostForm({ ...extraCostForm, calculationBasis: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                      >
                        <option value="fixed">Fixed Amount (৳)</option>
                        <option value="per_unit">Per Unit</option>
                        <option value="per_sheet">Per Sheet</option>
                        <option value="percentage_of_cost">% of Production Cost</option>
                      </select>
                      <select
                        value={extraCostForm.applicability}
                        onChange={(e) =>
                          setExtraCostForm({ ...extraCostForm, applicability: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                      >
                        <option value="optional">Optional</option>
                        <option value="always">Always Apply</option>
                        <option value="conditional">Conditional</option>
                      </select>
                      <label className="inline-flex items-center gap-2 px-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={extraCostForm.isCustomerVisible}
                          onChange={(e) =>
                            setExtraCostForm({ ...extraCostForm, isCustomerVisible: e.target.checked })
                          }
                        />
                        <span>Customer-visible line item</span>
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
                    >
                      {editingExtraCostId ? 'Update Production Cost' : 'Save Production Cost'}
                    </button>
                  </form>
                )}

                <div className="divide-y divide-slate-100 text-xs">
                  {overview.additionalCosts.length === 0 ? (
                    <p className="text-slate-500">No additional production cost items configured.</p>
                  ) : (
                    overview.additionalCosts.map((c) => (
                      <div key={c.id} className={`py-2.5 flex flex-wrap items-center justify-between gap-2 ${!c.isActive ? 'opacity-60' : ''}`}>
                        <span>
                          <strong>{c.nameEn}</strong> ({c.costCode}) · {c.costCategory} ({c.applicability}) ·{' '}
                          <span className="tabular-nums font-semibold">৳{c.amountOrRate}</span>
                        </span>
                        {canManageRules && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditExtraCost(c)}
                              className="px-2 py-1 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleExtraCostActive(c)}
                              className="px-2 py-1 rounded border border-slate-300 text-slate-700 cursor-pointer"
                            >
                              {c.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'rules_versions' && (
            <div className="space-y-6">
              {canManageRules && (
                <form
                  onSubmit={(e) => void handleRuleSubmit(e)}
                  className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-[#142B4A]">
                      {editingRuleId
                        ? `Edit Pricing Rule #${editingRuleId} (Saves New Draft Version)`
                        : 'Create Declarative Pricing Rule'}
                    </h3>
                    {editingRuleId && (
                      <button
                        type="button"
                        onClick={resetRuleForm}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel Edit</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input
                      placeholder="Rule Name"
                      value={ruleForm.ruleName}
                      onChange={(e) => setRuleForm({ ...ruleForm, ruleName: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2"
                      required
                    />
                    <select
                      value={ruleForm.productId}
                      disabled={Boolean(editingRuleId)}
                      onChange={(e) => setRuleForm({ ...ruleForm, productId: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white disabled:bg-slate-100"
                    >
                      <option value="">Scope: Category Default</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          Product: {p.nameEn}
                        </option>
                      ))}
                    </select>
                    <select
                      value={ruleForm.categoryId}
                      disabled={Boolean(editingRuleId)}
                      onChange={(e) => setRuleForm({ ...ruleForm, categoryId: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white disabled:bg-slate-100"
                    >
                      <option value="">Select Category (if category-scoped)...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          Category: {c.nameEn}
                        </option>
                      ))}
                    </select>
                    <select
                      value={ruleForm.pricingMethod}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, pricingMethod: e.target.value as PricingMethod })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      {ALL_PRICING_METHODS.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.en}
                        </option>
                      ))}
                    </select>
                    <select
                      value={ruleForm.defaultMachineId}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, defaultMachineId: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="">Auto-Select Compatible Machine</option>
                      {overview.machines.map((m) => (
                        <option key={m.id} value={m.id}>
                          Default Press: {m.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={ruleForm.sellingStrategy}
                      onChange={(e) =>
                        setRuleForm({
                          ...ruleForm,
                          sellingStrategy: e.target.value as 'fixed_profit' | 'markup_percent' | 'gross_margin_percent',
                        })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="markup_percent">Markup % on Cost</option>
                      <option value="gross_margin_percent">Gross Margin % (Target)</option>
                      <option value="fixed_profit">Fixed Profit (BDT)</option>
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      placeholder={ruleForm.sellingStrategy === 'fixed_profit' ? 'Fixed Profit (৳)' : 'Profit / Margin %'}
                      value={
                        ruleForm.sellingStrategy === 'fixed_profit'
                          ? ruleForm.fixedProfitAmount
                          : ruleForm.profitMarginPercent
                      }
                      onChange={(e) =>
                        setRuleForm({
                          ...ruleForm,
                          ...(ruleForm.sellingStrategy === 'fixed_profit'
                            ? { fixedProfitAmount: e.target.value }
                            : { profitMarginPercent: e.target.value }),
                        })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <select
                      value={ruleForm.roundingMode}
                      onChange={(e) => setRuleForm({ ...ruleForm, roundingMode: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="nearest_1">Round Nearest ৳1</option>
                      <option value="nearest_5">Round Nearest ৳5</option>
                      <option value="nearest_10">Round Nearest ৳10</option>
                      <option value="ceil_1">Ceil ৳1</option>
                      <option value="decimal_2">Exact 2 Decimals</option>
                    </select>
                    <input
                      type="number"
                      placeholder="Min Order Qty"
                      value={ruleForm.minimumOrderQuantity}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, minimumOrderQuantity: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Min Order Charge (৳)"
                      value={ruleForm.minimumOrderCharge}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, minimumOrderCharge: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Base Setup Cost (৳)"
                      value={ruleForm.baseSetupCost}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, baseSetupCost: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Wastage (%)"
                      value={ruleForm.wastagePercent}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, wastagePercent: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Base Unit Rate (৳)"
                      value={ruleForm.baseUnitRate}
                      onChange={(e) => setRuleForm({ ...ruleForm, baseUnitRate: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Area Rate / Sq.Ft (৳)"
                      value={ruleForm.areaRatePerSqft}
                      onChange={(e) => setRuleForm({ ...ruleForm, areaRatePerSqft: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Fixed Base Price (৳)"
                      value={ruleForm.baseFixedPrice}
                      onChange={(e) => setRuleForm({ ...ruleForm, baseFixedPrice: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                    />
                    <select
                      value={ruleForm.taxRateId}
                      onChange={(e) => setRuleForm({ ...ruleForm, taxRateId: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="">Default Tax / Zero Tax</option>
                      {overview.taxRates.map((t) => (
                        <option key={t.id} value={t.id}>
                          Tax: {t.code} ({t.ratePercent}%)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Sheet Imposition & Cost Component Flags */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                    <div className="font-semibold text-[#142B4A]">
                      Imposition Geometry & Cost Components
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Bleed (mm)"
                        value={ruleForm.bleedMm}
                        onChange={(e) => setRuleForm({ ...ruleForm, bleedMm: e.target.value })}
                        className="rounded border border-slate-300 px-2.5 py-1.5 bg-white tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Gutter X (mm)"
                        value={ruleForm.gutterXMm}
                        onChange={(e) => setRuleForm({ ...ruleForm, gutterXMm: e.target.value })}
                        className="rounded border border-slate-300 px-2.5 py-1.5 bg-white tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Gutter Y (mm)"
                        value={ruleForm.gutterYMm}
                        onChange={(e) => setRuleForm({ ...ruleForm, gutterYMm: e.target.value })}
                        className="rounded border border-slate-300 px-2.5 py-1.5 bg-white tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Gripper (mm)"
                        value={ruleForm.gripperMm}
                        onChange={(e) => setRuleForm({ ...ruleForm, gripperMm: e.target.value })}
                        className="rounded border border-slate-300 px-2.5 py-1.5 bg-white tabular-nums"
                      />
                      <input
                        type="number"
                        placeholder="Setup Waste Sheets"
                        value={ruleForm.wasteSetupSheets}
                        onChange={(e) =>
                          setRuleForm({ ...ruleForm, wasteSetupSheets: e.target.value })
                        }
                        className="rounded border border-slate-300 px-2.5 py-1.5 bg-white tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Urgent Surcharge %"
                        value={ruleForm.urgentSurchargePercent}
                        onChange={(e) =>
                          setRuleForm({ ...ruleForm, urgentSurchargePercent: e.target.value })
                        }
                        className="rounded border border-slate-300 px-2.5 py-1.5 bg-white tabular-nums"
                      />
                    </div>
                    <div className="flex flex-wrap gap-4 pt-1">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ruleForm.includePaperCost}
                          onChange={(e) =>
                            setRuleForm({ ...ruleForm, includePaperCost: e.target.checked })
                          }
                        />
                        <span>Include Paper Cost</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ruleForm.includePrintingCost}
                          onChange={(e) =>
                            setRuleForm({ ...ruleForm, includePrintingCost: e.target.checked })
                          }
                        />
                        <span>Include Press Cost</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ruleForm.allowRotation}
                          onChange={(e) =>
                            setRuleForm({ ...ruleForm, allowRotation: e.target.checked })
                          }
                        />
                        <span>Optimize Rotation</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ruleForm.belowCostProtection}
                          onChange={(e) =>
                            setRuleForm({ ...ruleForm, belowCostProtection: e.target.checked })
                          }
                        />
                        <span>Below-Cost Guard</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ruleForm.isTaxExempt}
                          onChange={(e) =>
                            setRuleForm({ ...ruleForm, isTaxExempt: e.target.checked })
                          }
                        />
                        <span>Tax Exempt</span>
                      </label>
                    </div>
                  </div>

                  {/* Quantity Tiers Builder */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#142B4A]">
                        Quantity Tiers / Slabs ({ruleTiers.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRuleTiers((prev) => [
                            ...prev,
                            {
                              minQuantity: prev.length === 0 ? '100' : '500',
                              maxQuantity: '',
                              calculationMode: 'single_tier',
                              unitPriceOverride: '',
                              discountPercent: '0',
                              fixedDiscountAmount: '0',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-[#142B4A] font-semibold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Quantity Tier</span>
                      </button>
                    </div>
                    {ruleTiers.map((tier, idx) => (
                      <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                        <input
                          type="number"
                          placeholder="Min Qty"
                          value={tier.minQuantity}
                          onChange={(e) =>
                            setRuleTiers((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, minQuantity: e.target.value } : row,
                              ),
                            )
                          }
                          className="rounded border border-slate-300 px-2 py-1.5 bg-white tabular-nums"
                        />
                        <input
                          type="number"
                          placeholder="Max Qty"
                          value={tier.maxQuantity}
                          onChange={(e) =>
                            setRuleTiers((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, maxQuantity: e.target.value } : row,
                              ),
                            )
                          }
                          className="rounded border border-slate-300 px-2 py-1.5 bg-white tabular-nums"
                        />
                        <select
                          value={tier.calculationMode}
                          onChange={(e) =>
                            setRuleTiers((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      calculationMode: e.target.value as TierDraftRow['calculationMode'],
                                    }
                                  : row,
                              ),
                            )
                          }
                          className="rounded border border-slate-300 px-2 py-1.5 bg-white"
                        >
                          <option value="single_tier">Single Tier</option>
                          <option value="graduated">Graduated</option>
                          <option value="rate_replacement">Rate Replace</option>
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Unit Override (৳)"
                          value={tier.unitPriceOverride}
                          onChange={(e) =>
                            setRuleTiers((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, unitPriceOverride: e.target.value } : row,
                              ),
                            )
                          }
                          className="rounded border border-slate-300 px-2 py-1.5 bg-white tabular-nums"
                        />
                        <input
                          type="number"
                          step="0.1"
                          placeholder="Discount %"
                          value={tier.discountPercent}
                          onChange={(e) =>
                            setRuleTiers((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, discountPercent: e.target.value } : row,
                              ),
                            )
                          }
                          className="rounded border border-slate-300 px-2 py-1.5 bg-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRuleTiers((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-red-200 bg-white text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                    <input
                      placeholder="Version change notes (optional)"
                      value={ruleForm.changeNotes}
                      onChange={(e) => setRuleForm({ ...ruleForm, changeNotes: e.target.value })}
                      className="w-full sm:max-w-md rounded-lg border border-slate-300 px-3 py-2"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer shrink-0"
                    >
                      {editingRuleId ? 'Save Updated Draft Version' : 'Save Draft Rule'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
                <h3 className="font-bold text-sm text-[#142B4A]">
                  Configured Pricing Rules ({overview.rules.length})
                </h3>
                {overview.rules.length === 0 ? (
                  <p className="text-slate-500">No pricing rules created yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {overview.rules.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-lg border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-[#142B4A] text-sm">
                            {r.ruleName}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              (v{r.activeVersionNumber} · {r.versionStatus})
                            </span>
                          </div>
                          <div className="text-slate-600">
                            Method: <strong>{r.pricingMethod}</strong> · Strategy: {r.sellingStrategy}{' '}
                            ({r.profitMarginPercent}%) · Rounding: {r.roundingMode} · Tiers: {r.tiers?.length ?? 0}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {canManageRules && (
                            <button
                              type="button"
                              onClick={() => startEditRule(r)}
                              className="px-2.5 py-1.5 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] font-semibold cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleViewVersions(r.id)}
                            className="px-2.5 py-1.5 rounded border border-slate-300 text-[#142B4A] font-semibold cursor-pointer"
                          >
                            Versions
                          </button>
                          {canPublishRules && r.versionStatus !== 'published' && (
                            <button
                              type="button"
                              onClick={() => void handlePublishRule(r.id)}
                              className="px-2.5 py-1.5 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              Publish
                            </button>
                          )}
                          {canPublishRules && r.versionStatus === 'published' && (
                            <button
                              type="button"
                              onClick={() => void handleRetireRule(r.id)}
                              className="px-2.5 py-1.5 rounded bg-red-600 text-white font-semibold cursor-pointer"
                            >
                              Retire
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {selectedRuleVersions && (
                  <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2">
                    <div className="font-bold text-[#142B4A]">
                      Version History — Rule #{selectedRuleVersions.ruleId}
                    </div>
                    {selectedRuleVersions.versions.map((v) => (
                      <div key={v.id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-200 last:border-0">
                        <span>
                          v{v.versionNumber} ({v.versionStatus}) — {v.changeNotes || 'Snapshot'}
                        </span>
                        {canManageRules && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleRestoreVersion(selectedRuleVersions.ruleId, v.versionNumber)
                            }
                            className="px-2 py-1 rounded border border-slate-300 bg-white font-semibold cursor-pointer"
                          >
                            Restore as Draft
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'discounts_taxes' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-[#142B4A]">
                    {editingDiscountId
                      ? `Edit Discount #${editingDiscountId}`
                      : 'Discount & Volume Rules'}
                  </h3>
                  {editingDiscountId && (
                    <button
                      type="button"
                      onClick={resetDiscountForm}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
                {canManageDiscounts && (
                  <form onSubmit={(e) => void handleDiscountSubmit(e)} className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        placeholder="Title (EN)"
                        value={discountForm.nameEn}
                        onChange={(e) =>
                          setDiscountForm({ ...discountForm, nameEn: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2"
                        required
                      />
                      <input
                        placeholder="নাম (বাংলা)"
                        value={discountForm.nameBn}
                        onChange={(e) =>
                          setDiscountForm({ ...discountForm, nameBn: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2"
                        required
                      />
                      <select
                        value={discountForm.discountType}
                        onChange={(e) =>
                          setDiscountForm({
                            ...discountForm,
                            discountType: e.target.value as 'percentage' | 'fixed_amount',
                          })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed_amount">Fixed Amount (৳)</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Discount Value"
                        value={discountForm.discountValue}
                        onChange={(e) =>
                          setDiscountForm({ ...discountForm, discountValue: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                        required
                      />
                      <select
                        value={discountForm.scope}
                        onChange={(e) => setDiscountForm({ ...discountForm, scope: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                      >
                        <option value="product">Scope: Product</option>
                        <option value="category">Scope: Category</option>
                        <option value="quantity">Scope: Quantity</option>
                        <option value="customer_group">Scope: Customer Group</option>
                        <option value="promotional">Scope: Promotional</option>
                      </select>
                      <select
                        value={discountForm.stackMode}
                        onChange={(e) =>
                          setDiscountForm({
                            ...discountForm,
                            stackMode: e.target.value as 'exclusive' | 'stackable',
                          })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                      >
                        <option value="exclusive">Exclusive (Highest Priority)</option>
                        <option value="stackable">Stackable</option>
                      </select>
                      {discountForm.scope === 'product' && (
                        <select
                          value={discountForm.productId}
                          onChange={(e) =>
                            setDiscountForm({ ...discountForm, productId: e.target.value })
                          }
                          className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                        >
                          <option value="">All Products / Unscoped</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nameEn}
                            </option>
                          ))}
                        </select>
                      )}
                      {discountForm.scope === 'category' && (
                        <select
                          value={discountForm.categoryId}
                          onChange={(e) =>
                            setDiscountForm({ ...discountForm, categoryId: e.target.value })
                          }
                          className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                        >
                          <option value="">All Categories</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nameEn}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
                    >
                      {editingDiscountId ? 'Update Discount' : 'Save Discount'}
                    </button>
                  </form>
                )}
                <div className="divide-y divide-slate-100">
                  {overview.discounts.length === 0 ? (
                    <p className="text-slate-500">No discounts configured yet.</p>
                  ) : (
                    overview.discounts.map((d) => (
                      <div key={d.id} className={`py-2 flex flex-wrap items-center justify-between gap-2 ${!d.isActive ? 'opacity-60' : ''}`}>
                        <span>
                          <strong>{d.nameEn}</strong> ({d.scope} · {d.stackMode}) ·{' '}
                          <span className="font-bold tabular-nums">
                            {d.discountType === 'percentage' ? `${d.discountValue}%` : `৳${d.discountValue}`}
                          </span>
                        </span>
                        {canManageDiscounts && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditDiscount(d)}
                              className="px-2 py-1 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleDiscountActive(d)}
                              className="px-2 py-1 rounded border border-slate-300 text-slate-700 cursor-pointer"
                            >
                              {d.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-[#142B4A]">
                    {editingTaxId
                      ? `Edit Tax Rule #${editingTaxId}`
                      : 'Tax & VAT Rules (Inclusive / Exclusive)'}
                  </h3>
                  {editingTaxId && (
                    <button
                      type="button"
                      onClick={resetTaxForm}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
                {canManageTax && (
                  <form onSubmit={(e) => void handleTaxSubmit(e)} className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        placeholder="Tax Code (e.g. VAT-15)"
                        value={taxForm.code}
                        onChange={(e) => setTaxForm({ ...taxForm, code: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-2"
                        required
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Rate %"
                        value={taxForm.ratePercent}
                        onChange={(e) => setTaxForm({ ...taxForm, ratePercent: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-2 tabular-nums"
                        required
                      />
                      <input
                        placeholder="Tax Name (EN)"
                        value={taxForm.nameEn}
                        onChange={(e) => setTaxForm({ ...taxForm, nameEn: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-2"
                        required
                      />
                      <input
                        placeholder="ট্যাক্স নাম (বাংলা)"
                        value={taxForm.nameBn}
                        onChange={(e) => setTaxForm({ ...taxForm, nameBn: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-2"
                        required
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={taxForm.isInclusive}
                        onChange={(e) => setTaxForm({ ...taxForm, isInclusive: e.target.checked })}
                      />
                      <span>Tax Inclusive (included inside selling price)</span>
                    </label>
                    <div>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer"
                      >
                        {editingTaxId ? 'Update Tax Rule' : 'Save Tax Rule'}
                      </button>
                    </div>
                  </form>
                )}
                <div className="divide-y divide-slate-100">
                  {overview.taxRates.length === 0 ? (
                    <p className="text-slate-500">No active tax rates configured (zero tax assumed until configured).</p>
                  ) : (
                    overview.taxRates.map((tr) => (
                      <div key={tr.id} className={`py-2 flex flex-wrap items-center justify-between gap-2 ${!tr.isActive ? 'opacity-60' : ''}`}>
                        <span>
                          <strong>{tr.code}</strong> · {tr.nameEn} ({tr.isInclusive ? 'Inclusive' : 'Exclusive'}) ·{' '}
                          <span className="font-bold tabular-nums">{tr.ratePercent}%</span>
                        </span>
                        {canManageTax && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditTax(tr)}
                              className="px-2 py-1 rounded border border-slate-300 text-[#142B4A] hover:border-[#F28C28] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleTaxActive(tr)}
                              className="px-2 py-1 rounded border border-slate-300 text-slate-700 cursor-pointer"
                            >
                              {tr.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'calculator' && canCalculateInternal && (
            <InternalCalculatorPanel overview={overview} products={products} />
          )}

          {tab === 'audit' && canViewAudit && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
              <h3 className="font-bold text-sm text-[#142B4A]">Pricing Engine Audit Trail</h3>
              {auditItems.length === 0 ? (
                <p className="text-slate-500">No pricing audit records recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {auditItems.map((log) => (
                    <div key={log.id} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <div>
                        <span className="font-mono text-[#D97714] mr-2">{log.actionType}</span>
                        <span className="text-[#142B4A] font-medium">{log.summary}</span>
                      </div>
                      <span className="text-slate-500 shrink-0">
                        {log.actorName || 'System'} · {log.createdAt?.slice(0, 19).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
