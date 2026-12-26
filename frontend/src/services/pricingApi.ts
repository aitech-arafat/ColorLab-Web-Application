import { apiRequest } from './authApi';
import type {
  InternalPriceCalculationResult,
  LengthUnit,
  PricingOverviewPayload,
  PublicPriceCalculationResult,
} from '../types/pricing';

export interface CalculatePublicPricingPayload {
  productSlug?: string;
  productId?: number;
  quantity: number;
  width?: number | null;
  height?: number | null;
  dimensionUnit?: LengthUnit;
  pageCount?: number | null;
  sideMode?: 'single_side' | 'double_side';
  colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
  paperTypeId?: number | null;
  gsm?: number | null;
  finishingOptionIds?: number[];
  finishingOptionCodes?: string[];
  isUrgent?: boolean;
  includeDesignService?: boolean;
  selections?: Record<string, string | number | boolean | string[]>;
  saveSnapshot?: boolean;
}

export async function calculatePublicProductPrice(
  payload: CalculatePublicPricingPayload,
  signal?: AbortSignal,
): Promise<PublicPriceCalculationResult> {
  const response = await fetch('/api/v1/public/pricing/calculate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  });

  const json = (await response.json().catch(() => null)) as
    | { success: boolean; data?: PublicPriceCalculationResult; error?: { message?: string } }
    | null;

  if (!response.ok || !json?.success || !json.data) {
    throw new Error(json?.error?.message || `Pricing calculation failed (HTTP ${response.status}).`);
  }
  return json.data;
}

export async function fetchPricingOverview(): Promise<PricingOverviewPayload> {
  return apiRequest<PricingOverviewPayload>('/admin/pricing/overview');
}

export async function calculateInternalPrice(
  payload: CalculatePublicPricingPayload & {
    machineId?: number | null;
    manualPriceOverrideTotal?: number | null;
    selectedAdditionalCostCodes?: string[];
  },
): Promise<InternalPriceCalculationResult> {
  return apiRequest<InternalPriceCalculationResult>('/admin/pricing/calculate', {
    method: 'POST',
    body: payload,
  });
}

export async function createPaperRate(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/paper-rates', { method: 'POST', body });
}

export async function updatePaperRate(id: number, body: Record<string, unknown>) {
  return apiRequest<{ id: number; retiredPreviousId: number | null }>(
    `/admin/pricing/paper-rates/${id}`,
    { method: 'PATCH', body },
  );
}

export async function createPrintingMachine(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/machines', { method: 'POST', body });
}

export async function updatePrintingMachine(id: number, body: Record<string, unknown>) {
  return apiRequest<{ updated: boolean }>(`/admin/pricing/machines/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function createPrintingRate(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/printing-rates', { method: 'POST', body });
}

export async function updatePrintingRate(id: number, body: Record<string, unknown>) {
  return apiRequest<{ updated: boolean }>(`/admin/pricing/printing-rates/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function createFinishingRate(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/finishing-rates', { method: 'POST', body });
}

export async function updateFinishingRate(id: number, body: Record<string, unknown>) {
  return apiRequest<{ updated: boolean }>(`/admin/pricing/finishing-rates/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function createAdditionalCost(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/additional-costs', { method: 'POST', body });
}

export async function updateAdditionalCost(id: number, body: Record<string, unknown>) {
  return apiRequest<{ updated: boolean }>(`/admin/pricing/additional-costs/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function createPricingRule(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/rules', { method: 'POST', body });
}

export async function updatePricingRule(id: number, body: Record<string, unknown>) {
  return apiRequest<{ ruleId: number; versionNumber: number }>(`/admin/pricing/rules/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function publishPricingRule(id: number, body: Record<string, unknown> = {}) {
  return apiRequest<{ ruleId: number; status: string; versionNumber: number }>(
    `/admin/pricing/rules/${id}/publish`,
    { method: 'POST', body },
  );
}

export async function retirePricingRule(id: number) {
  return apiRequest<{ retired: boolean }>(`/admin/pricing/rules/${id}/retire`, {
    method: 'POST',
    body: {},
  });
}

export async function fetchRuleVersions(id: number) {
  return apiRequest<{
    versions: {
      id: number;
      versionNumber: number;
      versionStatus: string;
      changeNotes: string | null;
      authorName: string | null;
      createdAt: string | null;
    }[];
  }>(`/admin/pricing/rules/${id}/versions`);
}

export async function restoreRuleVersion(id: number, versionNumber: number) {
  return apiRequest<{ ruleId: number; versionNumber: number }>(
    `/admin/pricing/rules/${id}/versions/${versionNumber}/restore`,
    { method: 'POST', body: {} },
  );
}

export async function createDiscountRule(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/discounts', { method: 'POST', body });
}

export async function updateDiscountRule(id: number, body: Record<string, unknown>) {
  return apiRequest<{ updated: boolean }>(`/admin/pricing/discounts/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function createTaxRateRule(body: Record<string, unknown>) {
  return apiRequest<{ id: number }>('/admin/pricing/tax-rates', { method: 'POST', body });
}

export async function updateTaxRateRule(id: number, body: Record<string, unknown>) {
  return apiRequest<{ updated: boolean }>(`/admin/pricing/tax-rates/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function fetchPricingAuditLogs() {
  return apiRequest<{
    items: {
      id: number;
      actionType: string;
      entityType: string;
      entityId: string;
      summary: string;
      actorName: string | null;
      createdAt: string | null;
    }[];
  }>('/admin/pricing/audit-logs');
}

export async function fetchInventoryCostComparison() {
  return apiRequest<import('../types/erp').InventoryCostComparisonPayload>(
    '/admin/pricing/inventory-cost-comparison',
  );
}

