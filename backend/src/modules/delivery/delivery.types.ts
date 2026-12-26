export const CANONICAL_DELIVERY_STATUSES = [
  'pending',
  'ready_for_dispatch',
  'dispatched',
  'in_transit',
  'delivered',
  'failed_delivery',
  'returned',
] as const;

export type DeliveryStatusKey = (typeof CANONICAL_DELIVERY_STATUSES)[number];

export type DeliveryOperationalEvent =
  | 'prepare'
  | 'ready_for_pickup'
  | 'dispatch'
  | 'handover'
  | 'in_transit'
  | 'delivery_attempt_failed'
  | 'reschedule'
  | 'deliver'
  | 'customer_pickup_complete'
  | 'initiate_return'
  | 'receive_return'
  | 'cancel';

export type DeliveryMethodType = 'in_house_rider' | 'courier' | 'store_pickup' | 'transport';
export type DeliveryType =
  | 'standard'
  | 'customer_pickup'
  | 'local_delivery'
  | 'courier'
  | 'third_party_logistics'
  | 'customer_transport'
  | 'bulk_transport'
  | 'replacement';

export type PackagingType =
  | 'carton'
  | 'bundle'
  | 'paper_wrap'
  | 'document_envelope'
  | 'protective_box'
  | 'poster_tube'
  | 'roll_packaging'
  | 'pallet'
  | 'custom';

export type DeliveryPricingMode =
  | 'fixed'
  | 'zone'
  | 'weight'
  | 'package'
  | 'quantity'
  | 'distance'
  | 'order_value'
  | 'free_above'
  | 'manual_quote';

export type DeliveryPricingRuleType = DeliveryPricingMode | 'handling_surcharge';

export type CodStatus =
  | 'not_applicable'
  | 'pending'
  | 'partially_collected'
  | 'collected_unverified'
  | 'verified'
  | 'held_by_staff'
  | 'held_by_courier'
  | 'remitted'
  | 'reconciled';

export type SettlementReconciliationOutcome =
  | 'reconciled'
  | 'partial'
  | 'missing'
  | 'over_remittance'
  | 'under_remittance'
  | 'unmatched'
  | 'duplicate'
  | 'disputed';

export type DeliveryEvidenceCategory =
  | 'pod_photo'
  | 'signature'
  | 'handover'
  | 'booking_receipt'
  | 'attempt'
  | 'return'
  | 'incident'
  | 'cod_receipt'
  | 'other';

export interface DeliveryPricingRuleInput {
  id?: number;
  ruleCode: string;
  pricingType: DeliveryPricingRuleType;
  deliveryMethodId?: number | null;
  deliveryZoneId?: number | null;
  courierProviderId?: number | null;
  minWeightKg?: number | null;
  maxWeightKg?: number | null;
  minOrderValue?: number | null;
  maxOrderValue?: number | null;
  minQuantity?: number | null;
  maxQuantity?: number | null;
  baseAmount: number;
  ratePerUnit: number;
  minCharge?: number | null;
  maxCharge?: number | null;
  priority: number;
  isStackable: boolean;
  isActive: boolean;
}

export interface DeliveryChargeCalculationInput {
  methodType: DeliveryMethodType;
  methodPricingMode: DeliveryPricingMode;
  methodFixedCharge?: number | null;
  zoneBaseCharge?: number | null;
  zonePerKgCharge?: number | null;
  zonePerPackageCharge?: number | null;
  zonePerUnitCharge?: number | null;
  zoneHandlingSurcharge?: number | null;
  zoneFreeAboveAmount?: number | null;
  zoneMinCharge?: number | null;
  zoneMaxCharge?: number | null;
  zonePricingConfigured?: boolean;
  zoneRequired: boolean;
  orderSubtotal: number;
  totalQuantity: number;
  packageCount: number;
  actualWeightKg?: number | null;
  volumetricWeightKg?: number | null;
  distanceKm?: number | null;
  rules?: DeliveryPricingRuleInput[];
  deliveryMethodId?: number | null;
  deliveryZoneId?: number | null;
  courierProviderId?: number | null;
}

export interface DeliveryChargeCalculationResult {
  status: 'calculated' | 'quotation_required' | 'unavailable';
  chargeAmount: number | null;
  currency: 'BDT';
  chargeableWeightKg: number | null;
  appliedBreakdown: Array<{ label: string; amount: number }>;
  reasonCode: string;
  messageEn: string;
  messageBn: string;
}

export interface ShipmentEligibilityInput {
  orderStatusKey: string;
  isOnHold: boolean;
  hasBlockingCancellationRequest: boolean;
  requiresArtwork: boolean;
  artworkStatusContract: string;
  productionStatusContract: string;
  productionCompleted: boolean;
  qcReleased: boolean;
  acceptedFinishedQty: number;
  packagedQty: number;
  requestedShipQty: number;
  alreadyAllocatedQty: number;
  orderedQty: number;
  hasValidAddress: boolean;
  requiresAddress: boolean;
  hasApprovedDeliveryMethod: boolean;
  stockCheckRequired: boolean;
  availableStockQty: number;
  requiredAdvanceAmount: number;
  verifiedPaidAmount: number;
  hasAuthorizedCreditTerms: boolean;
  isCodAllowed: boolean;
  codAmountRequested: number;
  orderDueAmount: number;
}

export interface ShipmentEligibilityIssue {
  code: string;
  severity: 'blocking' | 'warning';
  messageEn: string;
  messageBn: string;
}

export interface ShipmentEligibilityResult {
  eligible: boolean;
  issues: ShipmentEligibilityIssue[];
  remainingEligibleQty: number;
}

export interface CodCalculationInput {
  invoiceOrOrderTotal: number;
  verifiedAdvancePayments: number;
  allocatedPayments: number;
  approvedCreditNotes: number;
  refundAdjustments: number;
  deliveryCharge: number;
  deliveryChargeAlreadyInTotal: boolean;
  codServiceFee: number;
  previouslyCollectedCod: number;
  otherActiveShipmentCodCommitments: number;
}

export interface CodCalculationResult {
  grossObligation: number;
  totalCreditsAndPayments: number;
  netOutstandingReceivable: number;
  maxEligibleCodAmount: number;
  recommendedCodAmount: number;
}

export interface SettlementReconciliationInput {
  expectedTotal: number;
  verifiedCollectionTotal: number;
  settledGrossTotal: number;
  deliveryFeeDeduction: number;
  codFeeDeduction: number;
  otherDeductions: number;
  adjustmentAmount: number;
  actualReceivedFunds: number;
  hasUnmatchedItems?: boolean;
  hasDuplicateItems?: boolean;
  isDisputed?: boolean;
}

export interface SettlementReconciliationResult {
  totalFeesAndDeductions: number;
  expectedNetRemittance: number;
  varianceAmount: number;
  remainingReceivable: number;
  outcome: SettlementReconciliationOutcome;
}
