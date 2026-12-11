import { z } from 'zod';
import {
  COST_CATEGORIES,
  COST_STAGES,
  DEFECT_SEVERITIES,
  HOLD_REASON_CODES,
  MACHINE_CATEGORIES,
  MACHINE_OPERATING_STATUSES,
  MATERIAL_CATEGORIES,
  PRODUCTION_JOB_TYPES,
  PRODUCTION_PRIORITIES,
  PRODUCTION_STAGES,
  QC_INSPECTION_TYPES,
  QC_RESULTS,
  WASTAGE_TYPES,
} from './production.types.js';

export const eligibilityCheckSchema = z.object({
  orderId: z.coerce.number().int().positive(),
});

export const createProductionJobSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  orderItemId: z.coerce.number().int().positive().nullable().optional(),
  jobType: z.enum(PRODUCTION_JOB_TYPES).default('standard'),
  batchLabel: z.string().trim().max(80).nullable().optional(),
  plannedQuantity: z.coerce.number().int().positive().optional(),
  priority: z.enum(PRODUCTION_PRIORITIES).default('normal'),
  priorityReason: z.string().trim().max(500).nullable().optional(),
  assignedManagerId: z.coerce.number().int().positive().nullable().optional(),
  dueAt: z.string().trim().max(40).nullable().optional(),
  planOnly: z.boolean().default(false),
  allowCreditRelease: z.boolean().default(false),
  creditOverrideReason: z.string().trim().max(500).nullable().optional(),
  routingTemplateId: z.coerce.number().int().positive().nullable().optional(),
  specialInstructions: z.string().trim().max(2000).nullable().optional(),
  idempotencyKey: z.string().trim().max(128).nullable().optional(),
});

export const updateJobCardSchema = z.object({
  finishingInstructions: z.string().trim().max(2000).nullable().optional(),
  packagingInstructions: z.string().trim().max(2000).nullable().optional(),
  qcRequirements: z.string().trim().max(2000).nullable().optional(),
  specialInstructions: z.string().trim().max(2000).nullable().optional(),
  internalNotes: z.string().trim().max(2000).nullable().optional(),
  priority: z.enum(PRODUCTION_PRIORITIES).optional(),
  assignedTo: z.coerce.number().int().positive().nullable().optional(),
  assignedQcStaffId: z.coerce.number().int().positive().nullable().optional(),
  assignedPackagingStaffId: z.coerce.number().int().positive().nullable().optional(),
  changeType: z
    .enum(['instruction_update', 'material_override', 'change_control', 'rework_update'])
    .default('instruction_update'),
  changeReason: z.string().trim().min(3).max(500),
});

export const stageTransitionSchema = z.object({
  toStageKey: z.enum(PRODUCTION_STAGES),
  reason: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  isCustomerVisible: z.boolean().default(true),
  forceOverride: z.boolean().default(false),
});

export const holdJobSchema = z.object({
  reasonCode: z.enum(HOLD_REASON_CODES),
  reason: z.string().trim().min(5).max(500),
});

export const resumeJobSchema = z.object({
  resolutionNotes: z.string().trim().min(3).max(500),
  targetStageKey: z.enum(PRODUCTION_STAGES).optional(),
});

export const createTaskSchema = z.object({
  stageKey: z.enum(PRODUCTION_STAGES),
  operationType: z.string().trim().min(2).max(64),
  taskNameEn: z.string().trim().min(2).max(180),
  taskNameBn: z.string().trim().max(180).nullable().optional(),
  sequenceOrder: z.coerce.number().int().min(1).max(200),
  dependsOnTaskId: z.coerce.number().int().positive().nullable().optional(),
  isParallelAllowed: z.boolean().default(false),
  isMandatory: z.boolean().default(true),
  assignedStaffId: z.coerce.number().int().positive().nullable().optional(),
  machineId: z.coerce.number().int().positive().nullable().optional(),
  plannedQuantity: z.coerce.number().int().min(0).default(0),
  completionRequirements: z.string().trim().max(500).nullable().optional(),
  isOutsourced: z.boolean().default(false),
  outsourcedSupplierName: z.string().trim().max(180).nullable().optional(),
  outsourcedExpectedReturn: z.string().trim().max(20).nullable().optional(),
  outsourcedCostEstimate: z.coerce.number().min(0).nullable().optional(),
});

export const taskActionSchema = z.object({
  action: z.enum([
    'start',
    'pause',
    'resume',
    'log_progress',
    'complete',
    'flag_exception',
    'cancel',
  ]),
  processedQuantity: z.coerce.number().int().min(0).optional(),
  acceptedQuantity: z.coerce.number().int().min(0).optional(),
  rejectedQuantity: z.coerce.number().int().min(0).optional(),
  wastedQuantity: z.coerce.number().min(0).optional(),
  wastageType: z.enum(WASTAGE_TYPES).optional(),
  wastageUnit: z.string().trim().max(24).optional(),
  durationSeconds: z.coerce.number().int().min(0).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  operationDetails: z.record(z.string(), z.unknown()).optional(),
  exceptionReason: z.string().trim().max(500).nullable().optional(),
  outsourcedReceivedQty: z.coerce.number().int().min(0).optional(),
});

export const createScheduleSchema = z.object({
  jobCardId: z.coerce.number().int().positive(),
  productionTaskId: z.coerce.number().int().positive().nullable().optional(),
  machineId: z.coerce.number().int().positive().nullable().optional(),
  assignedStaffId: z.coerce.number().int().positive().nullable().optional(),
  scheduledStart: z.string().trim().min(10).max(40),
  scheduledEnd: z.string().trim().min(10).max(40),
  priority: z.enum(PRODUCTION_PRIORITIES).default('normal'),
  notes: z.string().trim().max(500).nullable().optional(),
  allowSoftConflictOverride: z.boolean().default(false),
  overrideReason: z.string().trim().max(500).nullable().optional(),
});

export const updateScheduleSchema = z.object({
  machineId: z.coerce.number().int().positive().nullable().optional(),
  assignedStaffId: z.coerce.number().int().positive().nullable().optional(),
  scheduledStart: z.string().trim().min(10).max(40).optional(),
  scheduledEnd: z.string().trim().min(10).max(40).optional(),
  priority: z.enum(PRODUCTION_PRIORITIES).optional(),
  scheduleStatus: z
    .enum(['scheduled', 'in_progress', 'completed', 'rescheduled', 'cancelled'])
    .optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  allowSoftConflictOverride: z.boolean().default(false),
  overrideReason: z.string().trim().max(500).nullable().optional(),
});

export const updateMachineConfigSchema = z.object({
  machineCategory: z.enum(MACHINE_CATEGORIES).optional(),
  operatingStatus: z.enum(MACHINE_OPERATING_STATUSES).optional(),
  capacityPerHour: z.coerce.number().positive().nullable().optional(),
  capacityUnit: z.string().trim().min(2).max(40).optional(),
  setupDurationMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  operatingHours: z
    .object({
      startHour: z.string().regex(/^\d{2}:\d{2}$/),
      endHour: z.string().regex(/^\d{2}:\d{2}$/),
      closedWeekdays: z.array(z.number().int().min(0).max(6)).optional(),
    })
    .nullable()
    .optional(),
  operatingInstructions: z.string().trim().max(2000).nullable().optional(),
  maintenanceNotes: z.string().trim().max(500).nullable().optional(),
});

export const machineWindowSchema = z.object({
  windowType: z.enum(['maintenance', 'downtime', 'unavailable', 'available_override']),
  reasonCode: z.enum([
    'machine_breakdown',
    'material_shortage',
    'power_interruption',
    'artwork_correction',
    'staff_unavailability',
    'maintenance',
    'quality_issue',
    'order_hold',
    'other',
  ]),
  jobCardId: z.coerce.number().int().positive().nullable().optional(),
  startsAt: z.string().trim().min(10).max(40),
  endsAt: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().min(3).max(500),
});

export const resolveMachineWindowSchema = z.object({
  status: z.enum(['resolved', 'cancelled']).default('resolved'),
  resolutionNotes: z.string().trim().min(3).max(500),
});

export const updateMaterialRequirementSchema = z.object({
  materialName: z.string().trim().min(2).max(180).optional(),
  materialCategory: z.enum(MATERIAL_CATEGORIES).optional(),
  measurementUnitCode: z.string().trim().min(1).max(24).optional(),
  netRequiredQuantity: z.coerce.number().min(0),
  plannedWastageQuantity: z.coerce.number().min(0).default(0),
  setupWastageQuantity: z.coerce.number().min(0).default(0),
  overrideReason: z.string().trim().min(3).max(500),
  impositionOverride: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const materialRequestSchema = z.object({
  requestType: z.enum([
    'reserve',
    'release_reservation',
    'issue',
    'additional_issue',
    'return',
    'consumption_confirm',
    'wastage',
  ]),
  requestedQuantity: z.coerce.number().positive(),
  measurementUnitCode: z.string().trim().min(1).max(24).default('sheet'),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const qcChecklistItemSchema = z.object({
  itemKey: z.string().trim().min(2).max(64),
  labelEn: z.string().trim().min(2).max(150),
  labelBn: z.string().trim().max(150).optional(),
  passed: z.boolean().nullable(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createQcInspectionSchema = z.object({
  productionTaskId: z.coerce.number().int().positive().nullable().optional(),
  batchLabel: z.string().trim().max(80).nullable().optional(),
  inspectionType: z.enum(QC_INSPECTION_TYPES).default('final_quality'),
  result: z.enum(QC_RESULTS),
  inspectedQuantity: z.coerce.number().int().min(0),
  acceptedQuantity: z.coerce.number().int().min(0),
  rejectedQuantity: z.coerce.number().int().min(0),
  checklistResults: z.array(qcChecklistItemSchema).min(1),
  defectNotes: z.string().trim().max(2000).nullable().optional(),
  correctiveAction: z.string().trim().max(2000).nullable().optional(),
  finalizeNow: z.boolean().default(false),
  defects: z
    .array(
      z.object({
        defectCategory: z.string().trim().min(2).max(80),
        severity: z.enum(DEFECT_SEVERITIES).default('major'),
        affectedQuantity: z.coerce.number().int().min(0),
        description: z.string().trim().min(3).max(1000),
        recommendedAction: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .optional(),
});

export const createReworkSchema = z.object({
  qcRecordId: z.coerce.number().int().positive().nullable().optional(),
  defectId: z.coerce.number().int().positive().nullable().optional(),
  reason: z.string().trim().min(5).max(1000),
  affectedQuantity: z.coerce.number().int().positive(),
  assignedStaffId: z.coerce.number().int().positive().nullable().optional(),
  scheduledStart: z.string().trim().max(40).nullable().optional(),
  scheduledEnd: z.string().trim().max(40).nullable().optional(),
  requiresArtworkReapproval: z.boolean().default(false),
  reworkCostEstimate: z.coerce.number().min(0).nullable().optional(),
  correctiveOperations: z
    .array(
      z.object({
        stageKey: z.enum(PRODUCTION_STAGES),
        operationType: z.string().trim().min(2).max(64),
        taskNameEn: z.string().trim().min(2).max(180),
        taskNameBn: z.string().trim().max(180).nullable().optional(),
      }),
    )
    .optional(),
});

export const resolveReworkSchema = z.object({
  status: z.enum(['in_progress', 'completed', 'cancelled']),
  resolutionNotes: z.string().trim().min(3).max(1000),
  reworkQcRecordId: z.coerce.number().int().positive().nullable().optional(),
});

export const createReprintSchema = z.object({
  reprintCategory: z.enum([
    'internal_correction',
    'quality_reprint',
    'customer_additional',
    'customer_spec_change',
  ]),
  reason: z.string().trim().min(5).max(500),
  reprintQuantity: z.coerce.number().int().positive(),
  customerChargeable: z.boolean().default(false),
  estimatedCost: z.coerce.number().min(0).nullable().optional(),
  autoCreateJob: z.boolean().default(false),
});

export const recordWastageSchema = z.object({
  productionTaskId: z.coerce.number().int().positive().nullable().optional(),
  materialRequirementId: z.coerce.number().int().positive().nullable().optional(),
  wastageType: z.enum(WASTAGE_TYPES),
  isPlanned: z.boolean().default(false),
  wastageQuantity: z.coerce.number().positive(),
  measurementUnitCode: z.string().trim().min(1).max(24).default('sheet'),
  reason: z.string().trim().min(3).max(500),
  supportingNotes: z.string().trim().max(1000).nullable().optional(),
});

export const recordCostSchema = z.object({
  costStage: z.enum(COST_STAGES),
  costCategory: z.enum(COST_CATEGORIES),
  description: z.string().trim().min(3).max(255),
  amount: z.coerce.number().min(0).nullable(),
  valuationStatus: z
    .enum(['calculated', 'manual_estimate', 'unavailable_pending_phase11', 'verified'])
    .default('manual_estimate'),
  sourceRef: z.string().trim().max(120).nullable().optional(),
});

export const createPackageSchema = z.object({
  packagingType: z.string().trim().min(2).max(80).default('carton'),
  packagingInstructions: z.string().trim().max(1000).nullable().optional(),
  unitsPerPackage: z.coerce.number().int().positive(),
  packageCount: z.coerce.number().int().positive(),
  totalPackagedQuantity: z.coerce.number().int().positive(),
  lengthCm: z.coerce.number().positive().nullable().optional(),
  widthCm: z.coerce.number().positive().nullable().optional(),
  heightCm: z.coerce.number().positive().nullable().optional(),
  weightKg: z.coerce.number().positive().nullable().optional(),
  packagingMaterialNotes: z.string().trim().max(500).nullable().optional(),
  markHandoverReady: z.boolean().default(true),
});

export const completeProductionSchema = z.object({
  completionNotes: z.string().trim().max(1000).nullable().optional(),
  confirmDeliveryHandover: z.boolean().default(true),
  handoverNotes: z.string().trim().max(500).nullable().optional(),
});

export const changeRequestSchema = z.object({
  changeType: z.enum([
    'machine_reassignment',
    'staff_reassignment',
    'schedule_change',
    'material_substitution',
    'quantity_adjustment',
    'finishing_adjustment',
    'file_replacement',
  ]),
  reason: z.string().trim().min(5).max(500),
  requiresCustomerReapproval: z.boolean().default(false),
  requestedValue: z.record(z.string(), z.unknown()),
});
