export const PRODUCTION_STAGES = [
  'pre_press',
  'design_approval',
  'plate_setup',
  'printing',
  'cutting',
  'lamination',
  'binding_finishing',
  'quality_check',
  'packaging',
  'ready_for_dispatch',
] as const;

export type ProductionStageKey = (typeof PRODUCTION_STAGES)[number];

export const PRODUCTION_JOB_STATUSES = [
  'draft_plan',
  'queued',
  'released',
  'in_progress',
  'on_hold',
  'awaiting_qc',
  'rework_required',
  'completed',
  'cancelled',
] as const;

export type ProductionJobStatus = (typeof PRODUCTION_JOB_STATUSES)[number];

export const PRODUCTION_PRIORITIES = [
  'normal',
  'high',
  'urgent',
  'scheduled',
  'on_hold',
] as const;

export type ProductionPriority = (typeof PRODUCTION_PRIORITIES)[number];

export const PRODUCTION_JOB_TYPES = [
  'standard',
  'partial_batch',
  'rework',
  'reprint',
  'outsourced',
] as const;

export type ProductionJobType = (typeof PRODUCTION_JOB_TYPES)[number];

export const PRODUCTION_TASK_STATUSES = [
  'pending',
  'ready',
  'in_progress',
  'paused',
  'completed',
  'blocked',
  'on_hold',
  'exception',
  'cancelled',
] as const;

export type ProductionTaskStatus = (typeof PRODUCTION_TASK_STATUSES)[number];

export const MACHINE_CATEGORIES = [
  'offset_press',
  'digital_press',
  'large_format_printer',
  'cutting_machine',
  'lamination_machine',
  'binding_machine',
  'die_cutting_machine',
  'packaging_equipment',
  'other',
] as const;

export type MachineCategory = (typeof MACHINE_CATEGORIES)[number];

export const MACHINE_OPERATING_STATUSES = [
  'available',
  'scheduled',
  'in_operation',
  'temporarily_unavailable',
  'under_maintenance',
  'out_of_service',
] as const;

export type MachineOperatingStatus = (typeof MACHINE_OPERATING_STATUSES)[number];

export const SCHEDULE_STATUSES = [
  'scheduled',
  'in_progress',
  'completed',
  'rescheduled',
  'cancelled',
] as const;

export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

export const MATERIAL_CATEGORIES = [
  'paper',
  'cardstock',
  'printing_material',
  'ink',
  'plate',
  'lamination_film',
  'binding_material',
  'adhesive',
  'packaging_material',
  'other',
] as const;

export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

export const QC_RESULTS = ['passed', 'conditional_pass', 'rework_required', 'rejected'] as const;
export type QcResult = (typeof QC_RESULTS)[number];

export const QC_INSPECTION_TYPES = [
  'in_process',
  'post_printing',
  'post_finishing',
  'final_quality',
  'batch',
  'rework',
] as const;
export type QcInspectionType = (typeof QC_INSPECTION_TYPES)[number];

export const DEFECT_SEVERITIES = ['minor', 'major', 'critical'] as const;
export type DefectSeverity = (typeof DEFECT_SEVERITIES)[number];

export const WASTAGE_TYPES = [
  'setup',
  'printing',
  'material_defect',
  'cutting',
  'finishing',
  'rejected_production',
  'rework',
  'other',
] as const;
export type WastageType = (typeof WASTAGE_TYPES)[number];

export const HOLD_REASON_CODES = [
  'machine_breakdown',
  'material_shortage',
  'power_interruption',
  'artwork_correction',
  'staff_unavailability',
  'customer_request',
  'payment_hold',
  'quality_issue',
  'outsourced_delay',
  'other',
] as const;
export type HoldReasonCode = (typeof HOLD_REASON_CODES)[number];

export const COST_STAGES = ['quoted_estimated', 'planned', 'recorded_operational'] as const;
export type CostStage = (typeof COST_STAGES)[number];

export const COST_CATEGORIES = [
  'material',
  'printing',
  'machine_setup',
  'machine_operating',
  'labor',
  'finishing',
  'outsourced',
  'packaging',
  'wastage',
  'rework',
] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

export interface ProductionEligibilityBlocker {
  code: string;
  category: 'order' | 'artwork' | 'payment' | 'specification' | 'duplicate';
  severity: 'hard_blocker' | 'planning_only';
  messageEn: string;
  messageBn: string;
}

export interface ProductionEligibilityResult {
  orderId: number;
  orderNumber: string;
  canPlanDraft: boolean;
  canReleaseExecution: boolean;
  creditOverrideAllowed: boolean;
  requiresArtwork: boolean;
  artworkReady: boolean;
  paymentCleared: boolean;
  orderConfirmed: boolean;
  orderNotHeldOrCancelled: boolean;
  blockers: ProductionEligibilityBlocker[];
  checkedAt: string;
}

export interface ProductionJobListItem {
  id: number;
  jobNumber: string;
  orderId: number;
  orderNumber: string;
  trackingId: string;
  orderItemId: number | null;
  customerId: number | null;
  customerName: string;
  productId: number | null;
  productNameEn: string;
  productNameBn: string;
  jobType: ProductionJobType;
  batchLabel: string | null;
  requiredQuantity: number;
  plannedQuantity: number;
  printingMethod: string | null;
  priority: ProductionPriority;
  status: ProductionJobStatus;
  productionReleaseEligible: boolean;
  blockingReason: string | null;
  holdReasonCode: string | null;
  holdReason: string | null;
  assignedManagerId: number | null;
  assignedManagerName: string | null;
  dueAt: string | null;
  handoverReady: boolean;
  createdAt: string;
  updatedAt: string;
  primaryJobCard: {
    id: number;
    jobCardNumber: string;
    activeVersionNumber: number;
    currentStageKey: ProductionStageKey;
    currentStageNameEn: string;
    currentStageNameBn: string;
    quantityTarget: number;
    quantityCompleted: number;
    quantityPackaged: number;
    quantityDeliveryReady: number;
    quantityWasted: number;
    isOnHold: boolean;
    assignedStaffId: number | null;
    assignedStaffName: string | null;
    scheduledStart: string | null;
    scheduledEnd: string | null;
  } | null;
}

export interface ProductionStageDefinition {
  id: number;
  stageKey: ProductionStageKey;
  nameEn: string;
  nameBn: string;
  sequenceOrder: number;
  isActive: boolean;
}

export interface ProductionCostSummary {
  visible: boolean;
  currencyCode: string;
  quotedEstimatedTotal: number | null;
  plannedTotal: number | null;
  recordedOperationalTotal: number | null;
  varianceAmount: number | null;
  variancePercent: number | null;
  costCompletenessStatus: 'complete' | 'incomplete_pending_phase11_12';
  limitationNoteEn: string;
  limitationNoteBn: string;
  records: Array<{
    id: number;
    costStage: CostStage;
    costCategory: CostCategory;
    description: string;
    amount: number | null;
    valuationStatus: string;
    sourceRef: string | null;
    recordedByName: string | null;
    createdAt: string;
  }>;
}

export interface CustomerOrderProductionTracking {
  orderId: number;
  orderNumber: string;
  productionStatusContract: string;
  overallProgressPercent: number;
  currentCustomerStageKey: string;
  currentCustomerStageEn: string;
  currentCustomerStageBn: string;
  expectedDeliveryDate: string | null;
  isOnHold: boolean;
  qualityChecked: boolean;
  readyForDelivery: boolean;
  jobs: Array<{
    jobNumber: string;
    jobCardNumber: string;
    productNameEn: string;
    productNameBn: string;
    batchLabel: string | null;
    quantityTarget: number;
    quantityCompleted: number;
    currentStageKey: ProductionStageKey;
    currentStageLabelEn: string;
    currentStageLabelBn: string;
    status: ProductionJobStatus;
    isOnHold: boolean;
    scheduledWindow: { start: string; end: string } | null;
    stagesCompleted: ProductionStageKey[];
  }>;
  milestones: Array<{
    key: string;
    labelEn: string;
    labelBn: string;
    completed: boolean;
    active: boolean;
  }>;
  timeline: Array<{
    stageKey: string;
    labelEn: string;
    labelBn: string;
    notes: string | null;
    changedAt: string;
  }>;
}
