import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const deliveryMethodSchema = z.object({
  code: z.string().trim().min(2).max(48).regex(/^[a-z0-9_]+$/),
  nameEn: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(1).max(120),
  methodType: z.enum(['in_house_rider', 'courier', 'store_pickup', 'transport']),
  descriptionEn: z.string().trim().max(500).nullable().optional(),
  descriptionBn: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
  isCustomerVisible: z.boolean().optional(),
  codAllowed: z.boolean().optional(),
  trackingEnabled: z.boolean().optional(),
  requiresAddress: z.boolean().optional(),
  pricingMode: z
    .enum(['fixed', 'zone', 'weight', 'package', 'quantity', 'distance', 'order_value', 'free_above', 'manual_quote'])
    .optional(),
  fixedCharge: z.coerce.number().min(0).nullable().optional(),
  minWeightKg: z.coerce.number().min(0).nullable().optional(),
  maxWeightKg: z.coerce.number().min(0).nullable().optional(),
  estimatedMinDays: z.coerce.number().int().min(0).max(90).nullable().optional(),
  estimatedMaxDays: z.coerce.number().int().min(0).max(90).nullable().optional(),
  handlingNotes: z.string().trim().max(500).nullable().optional(),
});

export const deliveryZoneSchema = z.object({
  zoneCode: z.string().trim().min(2).max(48).regex(/^[a-z0-9_-]+$/i),
  nameEn: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(1).max(120),
  division: z.string().trim().max(80).nullable().optional(),
  district: z.string().trim().max(100).nullable().optional(),
  upazilaThana: z.string().trim().max(120).nullable().optional(),
  locality: z.string().trim().max(150).nullable().optional(),
  postalCodePattern: z.string().trim().max(60).nullable().optional(),
  customServiceArea: z.string().trim().max(255).nullable().optional(),
  zoneGroup: z.string().trim().max(64).optional(),
  descriptionEn: z.string().trim().max(400).nullable().optional(),
  descriptionBn: z.string().trim().max(400).nullable().optional(),
  pricingMode: z.enum(['fixed', 'zone', 'weight', 'package', 'quantity', 'manual_quote']).optional(),
  baseCharge: z.coerce.number().min(0).default(0),
  perKgCharge: z.coerce.number().min(0).nullable().optional(),
  perPackageCharge: z.coerce.number().min(0).nullable().optional(),
  handlingSurcharge: z.coerce.number().min(0).optional(),
  freeAboveAmount: z.coerce.number().min(0).nullable().optional(),
  codAllowed: z.boolean().optional(),
  codFeeType: z.enum(['none', 'fixed', 'percentage']).optional(),
  codFeeValue: z.coerce.number().min(0).optional(),
  minCharge: z.coerce.number().min(0).nullable().optional(),
  maxCharge: z.coerce.number().min(0).nullable().optional(),
  estimatedDays: z.string().trim().max(60).nullable().optional(),
  isServiceableVerified: z.boolean().optional(),
  isPricingConfigured: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const deliveryPricingRuleSchema = z.object({
  ruleCode: z.string().trim().min(2).max(48),
  nameEn: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().min(1).max(150),
  deliveryMethodId: z.coerce.number().int().positive().nullable().optional(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  courierProviderId: z.coerce.number().int().positive().nullable().optional(),
  pricingType: z.enum([
    'fixed',
    'zone',
    'weight',
    'package',
    'quantity',
    'distance',
    'order_value',
    'free_above',
    'manual_quote',
    'handling_surcharge',
  ]),
  minWeightKg: z.coerce.number().min(0).nullable().optional(),
  maxWeightKg: z.coerce.number().min(0).nullable().optional(),
  minOrderValue: z.coerce.number().min(0).nullable().optional(),
  maxOrderValue: z.coerce.number().min(0).nullable().optional(),
  minQuantity: z.coerce.number().int().min(0).nullable().optional(),
  maxQuantity: z.coerce.number().int().min(0).nullable().optional(),
  baseAmount: z.coerce.number().min(0).default(0),
  ratePerUnit: z.coerce.number().min(0).default(0),
  minCharge: z.coerce.number().min(0).nullable().optional(),
  maxCharge: z.coerce.number().min(0).nullable().optional(),
  priority: z.coerce.number().int().min(1).max(9999).default(100),
  isStackable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
});

export const deliveryQuoteRequestSchema = z.object({
  deliveryMethodId: z.coerce.number().int().positive(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  courierProviderId: z.coerce.number().int().positive().nullable().optional(),
  orderSubtotal: z.coerce.number().min(0).default(0),
  totalQuantity: z.coerce.number().int().min(1).default(1),
  packageCount: z.coerce.number().int().min(1).default(1),
  actualWeightKg: z.coerce.number().min(0).nullable().optional(),
  lengthCm: z.coerce.number().min(0).nullable().optional(),
  widthCm: z.coerce.number().min(0).nullable().optional(),
  heightCm: z.coerce.number().min(0).nullable().optional(),
  distanceKm: z.coerce.number().min(0).nullable().optional(),
});

export const courierProviderSchema = z.object({
  providerCode: z.string().trim().min(2).max(48).regex(/^[a-z0-9_]+$/),
  nameEn: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().min(1).max(150),
  contactPerson: z.string().trim().max(120).nullable().optional(),
  contactPhone: z.string().trim().max(40).nullable().optional(),
  contactEmail: z.string().trim().email().max(191).nullable().optional().or(z.literal('')),
  websiteUrl: z.string().trim().max(255).nullable().optional(),
  trackingUrlTemplate: z.string().trim().max(500).nullable().optional(),
  integrationMode: z.enum(['manual', 'api']).default('manual'),
  codSupported: z.boolean().optional(),
  maxWeightKg: z.coerce.number().min(0).nullable().optional(),
  volumetricDivisor: z.coerce.number().int().min(1000).max(20000).nullable().optional(),
  settlementTerms: z.string().trim().max(255).nullable().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const createShipmentSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  deliveryMethodId: z.coerce.number().int().positive(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  courierProviderId: z.coerce.number().int().positive().nullable().optional(),
  courierServiceId: z.coerce.number().int().positive().nullable().optional(),
  warehouseId: z.coerce.number().int().positive().nullable().optional(),
  assignedStaffId: z.coerce.number().int().positive().nullable().optional(),
  deliveryType: z
    .enum([
      'standard',
      'customer_pickup',
      'local_delivery',
      'courier',
      'third_party_logistics',
      'customer_transport',
      'bulk_transport',
      'replacement',
    ])
    .optional(),
  recipientName: z.string().trim().min(2).max(150).optional(),
  recipientPhone: z.string().trim().min(6).max(30).optional(),
  authorizedRecipientName: z.string().trim().max(150).nullable().optional(),
  deliveryAddress: z.record(z.string(), z.unknown()).optional(),
  deliveryCharge: z.coerce.number().min(0).optional(),
  codAmount: z.coerce.number().min(0).default(0),
  scheduledDispatchDate: z.string().regex(isoDateRegex).nullable().optional(),
  requestedDeliveryDate: z.string().regex(isoDateRegex).nullable().optional(),
  expectedDeliveryDate: z.string().regex(isoDateRegex).nullable().optional(),
  expectedDeliveryEndDate: z.string().regex(isoDateRegex).nullable().optional(),
  deliveryTimeWindow: z.string().trim().max(60).nullable().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  pickupLocation: z.string().trim().max(255).nullable().optional(),
  pickupInstructions: z.string().trim().max(500).nullable().optional(),
  specialInstructions: z.string().trim().max(500).nullable().optional(),
  customerNotes: z.string().trim().max(500).nullable().optional(),
  internalNotes: z.string().trim().max(500).nullable().optional(),
  replacementForShipmentId: z.coerce.number().int().positive().nullable().optional(),
  items: z
    .array(
      z.object({
        orderItemId: z.coerce.number().int().positive(),
        quantityShipped: z.coerce.number().int().positive(),
        productionPackageId: z.coerce.number().int().positive().nullable().optional(),
        finishedGoodsReceiptId: z.coerce.number().int().positive().nullable().optional(),
        packagingType: z
          .enum([
            'carton',
            'bundle',
            'paper_wrap',
            'document_envelope',
            'protective_box',
            'poster_tube',
            'roll_packaging',
            'pallet',
            'custom',
          ])
          .optional(),
        lineWeightKg: z.coerce.number().min(0).nullable().optional(),
      }),
    )
    .min(1),
  packages: z
    .array(
      z.object({
        productionPackageId: z.coerce.number().int().positive().nullable().optional(),
        packagingType: z
          .enum([
            'carton',
            'bundle',
            'paper_wrap',
            'document_envelope',
            'protective_box',
            'poster_tube',
            'roll_packaging',
            'pallet',
            'custom',
          ])
          .default('carton'),
        contentsDescription: z.string().trim().max(400).nullable().optional(),
        itemQuantity: z.coerce.number().int().positive().default(1),
        actualWeightKg: z.coerce.number().min(0).nullable().optional(),
        estimatedWeightKg: z.coerce.number().min(0).nullable().optional(),
        lengthCm: z.coerce.number().min(0).nullable().optional(),
        widthCm: z.coerce.number().min(0).nullable().optional(),
        heightCm: z.coerce.number().min(0).nullable().optional(),
        isFragile: z.boolean().optional(),
        handlingInstructions: z.string().trim().max(400).nullable().optional(),
      }),
    )
    .optional(),
});

export const assignStaffSchema = z.object({
  assignedStaffId: z.coerce.number().int().positive().nullable(),
  reason: z.string().trim().max(400).nullable().optional(),
});

export const scheduleShipmentSchema = z.object({
  scheduleType: z.enum(['dispatch', 'delivery', 'courier_pickup', 'customer_pickup']).default('delivery'),
  scheduledDate: z.string().regex(isoDateRegex),
  timeWindow: z.string().trim().max(60).nullable().optional(),
  isConfirmed: z.boolean().default(false),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  reason: z.string().trim().max(400).nullable().optional(),
});

export const dispatchShipmentSchema = z.object({
  handoverReceivedBy: z.string().trim().max(150).nullable().optional(),
  actualDeliveryCost: z.coerce.number().min(0).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  bypassEligibilityWarning: z.boolean().optional(),
});

export const manualCourierBookingSchema = z.object({
  courierProviderId: z.coerce.number().int().positive(),
  courierServiceId: z.coerce.number().int().positive().nullable().optional(),
  consignmentNumber: z.string().trim().max(120).nullable().optional(),
  trackingNumber: z.string().trim().min(2).max(120),
  receiptReference: z.string().trim().max(120).nullable().optional(),
  bookedDeliveryCharge: z.coerce.number().min(0).nullable().optional(),
  bookedCodAmount: z.coerce.number().min(0).default(0),
  expectedDeliveryMin: z.string().regex(isoDateRegex).nullable().optional(),
  expectedDeliveryMax: z.string().regex(isoDateRegex).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const recordAttemptSchema = z.object({
  outcome: z.enum(['delivered', 'customer_unavailable', 'address_issue', 'rescheduled', 'returned']),
  failureReasonCode: z.string().trim().max(48).nullable().optional(),
  customerContactOutcome: z
    .enum(['reached', 'no_answer', 'switched_off', 'wrong_number', 'callback_requested', 'not_attempted'])
    .default('not_attempted'),
  rescheduledTo: z.string().regex(isoDateRegex).nullable().optional(),
  nextTimeWindow: z.string().trim().max(60).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  evidenceUuid: z.string().trim().max(64).nullable().optional(),
});

export const completeDeliverySchema = z.object({
  proofSignatureName: z.string().trim().min(2).max(150),
  proofNote: z.string().trim().max(500).nullable().optional(),
  verificationCode: z.string().trim().max(12).nullable().optional(),
  evidenceUuid: z.string().trim().max(64).nullable().optional(),
});

export const cancelShipmentSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const recordCodCollectionSchema = z.object({
  shipmentId: z.coerce.number().int().positive(),
  custodyType: z.enum(['delivery_staff', 'courier', 'store_counter']).default('delivery_staff'),
  collectedAmount: z.coerce.number().positive(),
  collectionMethod: z.enum(['cash', 'bkash', 'nagad', 'rocket', 'upay', 'bank_transfer', 'other']).default('cash'),
  externalReference: z.string().trim().max(120).nullable().optional(),
  isPartial: z.boolean().optional(),
  shortfallReason: z.string().trim().max(400).nullable().optional(),
  evidenceUuid: z.string().trim().max(64).nullable().optional(),
});

export const verifyCodCollectionSchema = z.object({
  approve: z.boolean(),
  rejectionReason: z.string().trim().max(400).nullable().optional(),
});

export const createStaffHandoverSchema = z.object({
  staffUserId: z.coerce.number().int().positive(),
  paymentAccountId: z.coerce.number().int().positive(),
  handoverDate: z.string().regex(isoDateRegex),
  collectionIds: z.array(z.coerce.number().int().positive()).min(1),
  actualAmount: z.coerce.number().min(0),
  varianceNotes: z.string().trim().max(400).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createCourierSettlementSchema = z.object({
  courierProviderId: z.coerce.number().int().positive(),
  externalSettlementRef: z.string().trim().max(120).nullable().optional(),
  periodStart: z.string().regex(isoDateRegex).nullable().optional(),
  periodEnd: z.string().regex(isoDateRegex).nullable().optional(),
  paymentAccountId: z.coerce.number().int().positive().nullable().optional(),
  remittanceDate: z.string().regex(isoDateRegex),
  deliveryChargeDeduction: z.coerce.number().min(0).default(0),
  codFeeDeduction: z.coerce.number().min(0).default(0),
  otherDeductions: z.coerce.number().min(0).default(0),
  adjustmentAmount: z.coerce.number().default(0),
  receivedAmount: z.coerce.number().min(0).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        shipmentId: z.coerce.number().int().positive().nullable().optional(),
        codCollectionId: z.coerce.number().int().positive().nullable().optional(),
        externalTrackingRef: z.string().trim().max(120).nullable().optional(),
        expectedCod: z.coerce.number().min(0).default(0),
        settledGrossCod: z.coerce.number().min(0).default(0),
        deliveryFee: z.coerce.number().min(0).default(0),
        codFee: z.coerce.number().min(0).default(0),
        otherDeduction: z.coerce.number().min(0).default(0),
        discrepancyNote: z.string().trim().max(400).nullable().optional(),
      }),
    )
    .min(1),
});

export const createReturnSchema = z.object({
  shipmentId: z.coerce.number().int().positive(),
  returnType: z.enum(['rto', 'customer_return']).default('rto'),
  reasonCode: z.string().trim().max(48).nullable().optional(),
  reasonDescription: z.string().trim().min(5).max(500),
  courierReturnRef: z.string().trim().max(120).nullable().optional(),
  returnShippingCost: z.coerce.number().min(0).nullable().optional(),
  items: z
    .array(
      z.object({
        orderItemId: z.coerce.number().int().positive().optional(),
        quantity: z.coerce.number().int().positive(),
        reason: z.string().trim().max(250).optional(),
      }),
    )
    .min(1),
});

export const inspectReturnSchema = z.object({
  inspectionCondition: z.enum([
    'reusable',
    'customer_specific',
    'damaged',
    'quarantined',
    'rework_required',
    'scrap',
  ]),
  inventoryDisposition: z.enum(['none', 'restocked_sellable', 'quarantined', 'rework', 'scrapped']),
  resolutionType: z
    .enum(['none', 'replacement', 'refund_review', 'credit_note_review', 'cancel_remaining', 'customer_pickup'])
    .default('none'),
  warehouseId: z.coerce.number().int().positive().nullable().optional(),
  inspectionNotes: z.string().trim().max(500).nullable().optional(),
});

export const createIncidentSchema = z.object({
  shipmentId: z.coerce.number().int().positive(),
  incidentType: z.enum([
    'damaged_package',
    'missing_package',
    'partial_loss',
    'lost_shipment',
    'incorrect_delivery',
    'courier_incident',
    'customer_complaint',
  ]),
  affectedQuantity: z.coerce.number().int().positive().default(1),
  description: z.string().trim().min(5).max(1000),
  evidenceUuid: z.string().trim().max(64).nullable().optional(),
});

export const resolveIncidentSchema = z.object({
  responsibleParty: z.enum(['undetermined', 'courier', 'in_house_staff', 'packaging', 'customer', 'other']),
  investigationStatus: z.enum(['open', 'investigating', 'resolved', 'closed']),
  resolutionNotes: z.string().trim().min(3).max(1000),
  financialAdjustmentAmount: z.coerce.number().min(0).nullable().optional(),
});

export const createManifestSchema = z.object({
  dispatchDate: z.string().regex(isoDateRegex),
  groupType: z.enum(['courier', 'staff', 'zone', 'batch']).default('batch'),
  courierProviderId: z.coerce.number().int().positive().nullable().optional(),
  assignedStaffId: z.coerce.number().int().positive().nullable().optional(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  shipmentIds: z.array(z.coerce.number().int().positive()).min(1),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const publicTrackingLookupSchema = z.object({
  token: z.string().trim().min(8).max(80).optional(),
  shipmentNumber: z.string().trim().min(4).max(40).optional(),
  phoneLast4: z.string().trim().regex(/^\d{4}$/).optional(),
});
