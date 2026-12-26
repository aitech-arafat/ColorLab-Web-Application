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

export interface DeliveryStatusMeta {
  key: DeliveryStatusKey;
  labelEn: string;
  labelBn: string;
  badgeClass: string;
}

export const DELIVERY_STATUS_META: Record<DeliveryStatusKey, DeliveryStatusMeta> = {
  pending: {
    key: 'pending',
    labelEn: 'Pending',
    labelBn: 'অপেক্ষমাণ',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  ready_for_dispatch: {
    key: 'ready_for_dispatch',
    labelEn: 'Ready for Dispatch',
    labelBn: 'পাঠানোর জন্য প্রস্তুত',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  dispatched: {
    key: 'dispatched',
    labelEn: 'Dispatched',
    labelBn: 'পাঠানো হয়েছে',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  in_transit: {
    key: 'in_transit',
    labelEn: 'In Transit',
    labelBn: 'পরিবহনে আছে',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  delivered: {
    key: 'delivered',
    labelEn: 'Delivered',
    labelBn: 'ডেলিভারি সম্পন্ন',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  failed_delivery: {
    key: 'failed_delivery',
    labelEn: 'Failed Delivery',
    labelBn: 'ডেলিভারি ব্যর্থ',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  returned: {
    key: 'returned',
    labelEn: 'Returned / RTO',
    labelBn: 'ফেরত এসেছে',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
};

export interface DeliveryOverviewPayload {
  counts: {
    total_shipments?: number;
    pending?: number;
    ready_for_dispatch?: number;
    dispatched?: number;
    in_transit?: number;
    delivered?: number;
    failed_delivery?: number;
    returned?: number;
    cod_shipments?: number;
    delivered_today?: number;
    overdue_shipments?: number;
  };
  readyForShipmentOrders: number;
  pendingCod: {
    count: number;
    totalAmount: number;
  };
  activeCouriers: number;
  unconfiguredCourierCount: number;
  openReturns: number;
  openIncidents: number;
  totalDeliveryCost?: number | null;
  totalDeliveryChargeRecovered?: number | null;
  recentActivity: Array<{
    id: number;
    shipment_id: number;
    shipment_number: string;
    status_key: DeliveryStatusKey;
    event_type: string;
    notes: string | null;
    created_at: string;
  }>;
}

export interface DeliveryMethodRecord {
  id: number;
  code: string;
  name_en: string;
  name_bn: string;
  method_type: 'in_house_rider' | 'courier' | 'store_pickup' | 'transport';
  description_en: string | null;
  description_bn: string | null;
  is_active: number | boolean;
  is_customer_visible: number | boolean;
  cod_allowed: number | boolean;
  tracking_enabled: number | boolean;
  requires_address: number | boolean;
  pricing_mode: string;
  fixed_charge: string | number | null;
  min_weight_kg: string | number | null;
  max_weight_kg: string | number | null;
  estimated_min_days: number | null;
  estimated_max_days: number | null;
  handling_notes: string | null;
}

export interface DeliveryZoneRecord {
  id: number;
  zone_code: string;
  name_en: string;
  name_bn: string;
  division: string | null;
  district: string | null;
  upazila_thana: string | null;
  locality: string | null;
  postal_code_pattern: string | null;
  custom_service_area: string | null;
  zone_group: string | null;
  pricing_mode: string;
  base_charge: string | number;
  per_kg_charge: string | number | null;
  per_package_charge: string | number | null;
  handling_surcharge: string | number;
  free_above_amount: string | number | null;
  cod_allowed: number | boolean;
  cod_fee_type: 'none' | 'fixed' | 'percentage';
  cod_fee_value: string | number;
  min_charge: string | number | null;
  max_charge: string | number | null;
  estimated_days: string | null;
  is_serviceable_verified: number | boolean;
  is_pricing_configured: number | boolean;
  is_active: number | boolean;
}

export interface DeliveryPricingRuleRecord {
  id: number;
  rule_code: string;
  name_en: string;
  name_bn: string;
  delivery_method_id: number | null;
  delivery_zone_id: number | null;
  courier_provider_id: number | null;
  pricing_type: string;
  base_amount: string | number;
  rate_per_unit: string | number;
  min_charge: string | number | null;
  max_charge: string | number | null;
  priority: number;
  is_stackable: number | boolean;
  is_active: number | boolean;
  notes: string | null;
}

export interface DeliveryFailureReasonRecord {
  id: number;
  reason_code: string;
  label_en: string;
  label_bn: string;
  category: string;
  is_reschedulable: number | boolean;
  requires_note: number | boolean;
  is_active: number | boolean;
}

export interface CourierProviderRecord {
  id: number;
  provider_code: string;
  name_en: string;
  name_bn: string;
  contact_person: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  website_url: string | null;
  tracking_url_template: string | null;
  integration_mode: 'manual' | 'api';
  credentials_status: 'unconfigured' | 'configured' | 'verified' | 'error';
  auto_booking_enabled: number | boolean;
  cod_supported: number | boolean;
  max_weight_kg: string | number | null;
  volumetric_divisor: number | null;
  settlement_terms: string | null;
  is_active: number | boolean;
  notes: string | null;
}

export interface DeliveryStaffOption {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  roles: string;
}

export interface ReadyOrderRecord {
  id: number;
  order_number: string;
  order_status_key: string;
  customer_name: string;
  customer_phone: string;
  grand_total: string | number;
  paid_total: string | number;
  due_total: string | number;
  ordered_qty: number;
  shipped_qty: number;
  created_at: string;
}

export interface ShipmentSummaryRecord {
  id: number;
  shipment_number: string;
  dispatch_number: string | null;
  challan_number: string | null;
  order_id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  delivery_method_id: number;
  method_name_en: string;
  method_name_bn: string;
  method_type: string;
  zone_name_en: string | null;
  zone_name_bn: string | null;
  courier_name_en: string | null;
  courier_name_bn: string | null;
  assigned_staff_id: number | null;
  assigned_staff_name: string | null;
  status_key: DeliveryStatusKey;
  delivery_type: string;
  tracking_number: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  delivery_charge: string | number;
  actual_delivery_cost?: string | number | null;
  cod_amount: string | number;
  cod_status: string;
  priority: string;
  scheduled_dispatch_date: string | null;
  expected_delivery_date: string | null;
  expected_delivery_end_date: string | null;
  delivery_time_window: string | null;
  delivered_at: string | null;
  is_cancelled: number | boolean;
  created_at: string;
}

export interface ShipmentTimelineEvent {
  id: number;
  status_key: DeliveryStatusKey;
  event_type: string;
  actor_type: string;
  reason?: string | null;
  notes: string | null;
  is_customer_visible: number | boolean;
  created_at: string;
}

export interface ShipmentDetailPayload {
  shipment: ShipmentSummaryRecord & {
    tracking_token?: string;
    tracking_url?: string | null;
    delivery_address_json?: Record<string, unknown> | string | null;
    pickup_location?: string | null;
    pickup_instructions?: string | null;
    special_instructions?: string | null;
    customer_notes?: string | null;
    internal_notes?: string | null;
    proof_signature_name?: string | null;
    proof_note?: string | null;
    order_grand_total?: string | number;
    order_due_total?: string | number;
    order_status_key?: string;
    cancelled_reason?: string | null;
  };
  items: Array<{
    id: number;
    order_item_id: number;
    product_name_en?: string;
    product_name_bn?: string;
    quantity_shipped: number;
    packaging_type?: string | null;
    line_weight_kg?: string | number | null;
  }>;
  packages: Array<{
    id: number;
    package_number: string;
    packaging_type: string;
    contents_description: string | null;
    item_quantity: number;
    actual_weight_kg: string | number | null;
    estimated_weight_kg: string | number | null;
    volumetric_weight_kg: string | number | null;
    is_fragile: number | boolean;
  }>;
  attempts: Array<{
    id: number;
    attempt_number: number;
    attempted_at: string;
    outcome: string;
    failure_reason_code: string | null;
    customer_contact_outcome: string | null;
    rescheduled_to: string | null;
    notes: string | null;
  }>;
  history: ShipmentTimelineEvent[];
  assignments: Array<{
    id: number;
    assigned_staff_name: string | null;
    reason: string | null;
    assigned_at: string;
    is_current: number | boolean;
  }>;
  schedules: Array<{
    id: number;
    schedule_type: string;
    scheduled_date: string;
    time_window: string | null;
    is_confirmed: number | boolean;
    priority: string;
    reason: string | null;
  }>;
  bookings: Array<{
    id: number;
    courier_name_en?: string;
    booking_mode: string;
    consignment_number: string | null;
    tracking_number: string;
    booking_status: string;
    booked_delivery_charge: string | number | null;
    booked_cod_amount: string | number;
    created_at: string;
  }>;
  evidence: Array<{
    id: number;
    evidence_uuid: string;
    category: string;
    original_name: string;
    mime_type: string;
    file_size_bytes: number;
    notes: string | null;
    created_at: string;
  }>;
  codCollections: CodCollectionRecord[];
  returns: ReturnRecord[];
  incidents: IncidentRecord[];
}

export interface CodCollectionRecord {
  id: number;
  collection_number: string;
  shipment_id: number;
  shipment_number?: string;
  order_number?: string;
  custody_type: string;
  collected_amount: string | number;
  collection_method: string;
  external_reference: string | null;
  verification_status: string;
  is_partial: number | boolean;
  shortfall_reason: string | null;
  collected_at: string;
  verified_at?: string | null;
}

export interface StaffHandoverRecord {
  id: number;
  handover_number: string;
  staff_user_id: number;
  staff_name?: string;
  account_name?: string;
  handover_date: string;
  expected_amount: string | number;
  actual_amount: string | number;
  variance_amount: string | number;
  status: string;
  created_at: string;
}

export interface CourierSettlementRecord {
  id: number;
  settlement_number: string;
  courier_provider_id: number;
  courier_name_en?: string;
  external_settlement_ref: string | null;
  remittance_date: string;
  expected_cod_total: string | number;
  settled_gross_total: string | number;
  delivery_charge_deduction: string | number;
  cod_fee_deduction: string | number;
  other_deductions: string | number;
  expected_net_remittance: string | number;
  received_amount: string | number;
  variance_amount: string | number;
  reconciliation_outcome: string;
  status: string;
  created_at: string;
}

export interface ReturnRecord {
  id: number;
  return_number: string;
  shipment_id: number;
  shipment_number?: string;
  order_number?: string;
  return_type: string;
  reason_code: string | null;
  reason_description: string;
  status: string;
  inspection_condition: string | null;
  inventory_disposition: string | null;
  resolution_type: string | null;
  created_at: string;
}

export interface IncidentRecord {
  id: number;
  incident_number: string;
  shipment_id: number;
  shipment_number?: string;
  order_number?: string;
  incident_type: string;
  affected_quantity: number;
  description: string;
  investigation_status: string;
  responsible_party: string;
  created_at: string;
}

export interface DeliveryQuoteResult {
  status: 'calculated' | 'quotation_required' | 'unavailable';
  chargeAmount: number | null;
  currency: 'BDT';
  chargeableWeightKg: number | null;
  appliedBreakdown: Array<{ label: string; amount: number }>;
  reasonCode: string;
  messageEn: string;
  messageBn: string;
}

export interface DeliveryReportsPayload {
  metrics: {
    totalShipments: number;
    deliveredCount: number;
    failedCount: number;
    returnedCount: number;
    onTimeDeliveredCount: number;
    onTimeEligibleCount: number;
    onTimeRatePercent: number | null;
    firstAttemptSuccessCount: number;
    firstAttemptSuccessRatePercent: number | null;
    returnRatePercent: number | null;
    codCollectionCount: number;
  };
  courierBreakdown: Array<{
    courier_name_en: string;
    total: number;
    delivered: number;
    failed: number;
    returned: number;
  }>;
  zoneBreakdown: Array<{
    zone_name_en: string;
    total: number;
    delivered: number;
  }>;
  financialSummary?: {
    totalChargedToCustomers: number;
    totalActualCourierCost: number;
    totalCodCollected: number;
    totalCodSettled: number;
    outstandingCod: number;
  } | null;
}

export interface PublicTrackingResponse {
  shipmentNumber: string;
  orderNumber: string;
  statusKey: DeliveryStatusKey;
  statusLabelEn: string;
  statusLabelBn: string;
  methodNameEn: string;
  methodNameBn: string;
  courierName: string | null;
  trackingNumber: string | null;
  safeTrackingUrl: string | null;
  expectedDeliveryDate: string | null;
  expectedDeliveryEndDate: string | null;
  deliveryTimeWindow: string | null;
  deliveredAt: string | null;
  recipientMasked: string | null;
  timeline: Array<{
    statusKey: DeliveryStatusKey;
    eventType: string;
    notes: string | null;
    createdAt: string;
  }>;
}
