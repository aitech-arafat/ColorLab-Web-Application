export type DashboardDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_week'
  | 'this_month'
  | 'previous_month'
  | 'this_year'
  | 'custom';

export interface DashboardDateRangeInfo {
  preset: DashboardDatePreset;
  startDateDhaka: string;
  endDateDhaka: string;
  startUtcSql: string;
  endUtcSql: string;
  prevStartUtcSql: string | null;
  prevEndUtcSql: string | null;
  daySpan: number;
  labelEn: string;
  labelBn: string;
}

export interface DashboardOverviewData {
  range: DashboardDateRangeInfo;
  roleProfile: {
    primaryRole: string;
    roles: string[];
    canViewAllCustomers: boolean;
    canViewAllOrders: boolean;
    canViewQuotations: boolean;
    canViewAllArtwork: boolean;
    canViewAssignedArtwork: boolean;
    canViewFinancialSummary: boolean;
    canViewAudit: boolean;
  };
  customers: {
    accessible: boolean;
    totalCustomers: number;
    activeCustomers: number;
    newCustomersInRange: number;
    newCustomersPrevRange: number | null;
    newCustomersChangePercent: number | null;
    metricScope: 'all' | 'assigned_only';
  };
  orders: {
    accessible: boolean;
    totalOrdersInRange: number;
    totalOrdersPrevRange: number | null;
    ordersChangePercent: number | null;
    ordersTodayDhaka: number;
    awaitingConfirmationCurrent: number;
    awaitingPaymentCurrent: number;
    activeOrdersCurrent: number;
    completedOrdersInRange: number;
    cancelledOrdersInRange: number;
    financialVisible: boolean;
    orderValueInRange: number | null;
    confirmedSalesOrderValueInRange: number | null;
    verifiedPaymentsInRange: number | null;
    outstandingOrderAmountCurrent: number | null;
    recognizedAccountingRevenue: null;
    accountingStatusNoteEn: string;
    accountingStatusNoteBn: string;
  };
  quotations: {
    accessible: boolean;
    openQuotationsCurrent: number;
    awaitingCustomerResponseCurrent: number;
    acceptedQuotationsInRange: number;
    totalQuotationsInRange: number;
    conversionRatePercent: number | null;
  };
  artwork: {
    accessible: boolean;
    metricScope: 'all' | 'assigned_only';
    awaitingSubmissionCurrent: number;
    awaitingReviewCurrent: number;
    awaitingCustomerApprovalCurrent: number;
    requiringRevisionCurrent: number;
    productionReadyCurrent: number;
  };
  crm: {
    accessible: boolean;
    metricScope: 'all' | 'assigned_only';
    openInquiriesCurrent: number;
    pendingFollowUpsCurrent: number;
    overdueFollowUpsCurrent: number;
    openServiceIssuesCurrent: number;
  };
  production?: {
    accessible: boolean;
    metricScope: 'all' | 'assigned_only';
    activeJobsCurrent: number;
    queuedOrReleasedCurrent: number;
    inProgressCurrent: number;
    onHoldCurrent: number;
    awaitingQcCurrent: number;
    completedInRange: number;
    handoverReadyCurrent: number;
  };
  inventory?: {
    accessible: boolean;
    costsVisible: boolean;
    valuationMethod: string;
    activeItems: number;
    lowStockCount: number;
    expiringBatchesCount: number;
    openQuarantines: number;
    pendingMaterialRequests: number;
    totalValuationBdt: number | null;
  };
  purchases?: {
    accessible: boolean;
    costsVisible: boolean;
    suppliersCount: number;
    openRequisitions: number;
    pendingApprovalPos: number;
    openPos: number;
    pendingGrns: number;
    discrepancyInvoices: number;
    monthSpendBdt: number | null;
  };
  futureModules: {
    productionManagement: { status: 'active_phase_10' | 'reserved_phase_10'; labelEn: string; labelBn: string };
    inventoryManagement: { status: 'active_phase_11' | 'reserved_phase_11'; labelEn: string; labelBn: string };
    accountingAndPayments: { status: 'reserved_phase_12'; labelEn: string; labelBn: string };
    deliveryManagement: { status: 'reserved_phase_13'; labelEn: string; labelBn: string };
  };
}

export interface DashboardActionItem {
  id: string;
  category:
    | 'order'
    | 'quotation'
    | 'artwork'
    | 'production'
    | 'inventory'
    | 'purchase'
    | 'follow_up'
    | 'service_issue';
  severity: 'info' | 'warning' | 'urgent';
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  referenceCode: string;
  targetRoute: string;
  dueOrCreatedAt: string;
}

export interface OrderActivityResponse {
  accessible: boolean;
  financialVisible: boolean;
  timeline: Array<{
    period: string;
    orderCount: number;
    orderValue: number | null;
  }>;
  statusDistribution: Array<{
    statusKey: string;
    nameEn: string;
    nameBn: string;
    count: number;
  }>;
  popularProducts: Array<{
    productId: number | null;
    nameEn: string;
    nameBn: string;
    orderCount: number;
    totalUnits: number;
    orderValue: number | null;
  }>;
  categoryPerformance: Array<{
    categoryId: number | null;
    nameEn: string;
    nameBn: string;
    orderCount: number;
    orderValue: number | null;
  }>;
}

export interface CustomerActivityResponse {
  accessible: boolean;
  registrationTrend: Array<{ period: string; count: number }>;
  orderFrequency: Array<{
    bucket: string;
    labelEn: string;
    labelBn: string;
    count: number;
  }>;
  groupPerformance: Array<{
    groupId: number | null;
    nameEn: string;
    nameBn: string;
    customerCount: number;
    orderCount: number;
    orderValue: number | null;
  }>;
}

export interface QuotationSummaryResponse {
  accessible: boolean;
  statusDistribution: Array<{ status: string; count: number }>;
  conversionTrend: Array<{
    period: string;
    createdCount: number;
    acceptedCount: number;
    convertedCount: number;
  }>;
}

export interface ArtworkSummaryResponse {
  accessible: boolean;
  stageDistribution: Array<{
    stageKey: string;
    nameEn: string;
    nameBn: string;
    count: number;
  }>;
  workflowDistribution: Array<{ workflowType: string; count: number }>;
  designerWorkload: Array<{
    designerId: number | null;
    designerName: string;
    activeCount: number;
    revisionCount: number;
    reviewCount: number;
  }>;
}

export interface GlobalSearchGroup {
  entityType:
    | 'customer'
    | 'order'
    | 'quotation'
    | 'artwork'
    | 'production'
    | 'inventory_item'
    | 'supplier'
    | 'purchase_order'
    | 'warehouse'
    | 'product'
    | 'category'
    | 'staff';
  labelEn: string;
  labelBn: string;
  items: Array<{
    id: number;
    title: string;
    subtitle: string;
    statusLabel?: string;
    targetRoute: string;
  }>;
}

export interface NotificationItem {
  id: number;
  eventKey: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  referenceType: string | null;
  referenceId: number | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface UnifiedAuditLogItem {
  logSource: 'system' | 'activity' | 'security';
  sourceId: number;
  actorUserId: number | null;
  actorName: string | null;
  moduleKey: string;
  actionType: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  oldValues: unknown;
  newValues: unknown;
  ipAddress: string | null;
  createdAt: string;
}

export interface OperationalReportsData {
  range: DashboardDateRangeInfo;
  canFinancial: boolean;
  metricDefinitions: Array<{
    key: string;
    labelEn: string;
    definitionEn: string;
  }>;
  customerRegistrations: Array<{ period: string; count: number }>;
  customerOrderFrequency: Array<{
    bucket: string;
    labelEn: string;
    labelBn: string;
    count: number;
  }>;
  customerGroupPerformance: Array<{
    groupId: number | null;
    nameEn: string;
    nameBn: string;
    customerCount: number;
    orderCount: number;
    orderValue: number | null;
  }>;
  orderStatusSummary: Array<{
    statusKey: string;
    nameEn: string;
    nameBn: string;
    count: number;
  }>;
  productOrderSummary: Array<{
    productId: number | null;
    nameEn: string;
    nameBn: string;
    orderCount: number;
    totalUnits: number;
    orderValue: number | null;
  }>;
  quotationStatusSummary: Array<{ status: string; count: number }>;
  quotationConversionSummary: Array<{
    period: string;
    createdCount: number;
    acceptedCount: number;
    convertedCount: number;
  }>;
  artworkWorkloadSummary: Array<{
    designerId: number | null;
    designerName: string;
    activeCount: number;
    revisionCount: number;
    reviewCount: number;
  }>;
  followUpSummary: {
    pending: number;
    completedInRange: number;
    overdueCurrent: number;
  };
  reservedFinancialStatementsNoteEn: string;
}

export interface CustomerClassificationView {
  id: number;
  classificationKey: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  baseType: 'individual' | 'business';
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface CustomerListItemView {
  id: number;
  customerCode: string;
  userId: number | null;
  linkedUserEmail: string | null;
  customerType: 'individual' | 'business';
  classificationId: number | null;
  classificationKey: string | null;
  classificationNameEn: string | null;
  classificationNameBn: string | null;
  customerGroupId: number | null;
  customerGroupNameEn: string | null;
  customerGroupNameBn: string | null;
  displayName: string;
  companyName: string | null;
  contactPerson: string | null;
  phone: string;
  whatsappNumber: string | null;
  email: string | null;
  status: 'active' | 'inactive' | 'restricted' | 'blocked' | 'archived';
  customerSource: string;
  assignedSalesExecutiveId: number | null;
  assignedSalesExecutiveName: string | null;
  paymentTermType: string;
  creditStatus: string;
  creditLimit: number;
  ordersCount: number;
  totalOrderValue: number | null;
  unpaidOrderAmount: number | null;
  lastOrderAt: string | null;
  primaryDistrict: string | null;
  createdAt: string;
}

export interface CustomerDetailView extends CustomerListItemView {
  linkedAccount: {
    userId: number;
    fullName: string;
    email: string;
    status: string;
    emailVerifiedAt: string | null;
  } | null;
  department: string | null;
  designation: string | null;
  alternatePhone: string | null;
  preferredLanguage: 'en' | 'bn';
  preferredChannel: 'phone' | 'whatsapp' | 'email' | 'in_person' | 'portal';
  taxBinTin: string | null;
  businessRegistrationNo: string | null;
  requiresPoReference: boolean;
  paymentDueDays: number;
  paymentConditions: string | null;
  creditEligible: boolean;
  creditApprovalReference: string | null;
  creditApprovedAt: string | null;
  creditRestrictionReason: string | null;
  printingPreferences: Record<string, unknown>;
  internalNotesSummary: string | null;
  statusReason: string | null;
  archivedAt: string | null;
  updatedAt: string;
  creditAssessment: {
    creditEligible: boolean;
    creditStatus: string;
    creditLimit: number;
    operationalUnpaidOrdersTotal: number;
    authoritativeCreditAvailable: false;
    reasonCode: 'PHASE_12_LEDGER_REQUIRED';
    manualReviewRequired: true;
    messageEn: string;
    messageBn: string;
  } | null;
  summary: {
    ordersCount: number;
    activeOrdersCount: number;
    completedOrdersCount: number;
    cancelledOrdersCount: number;
    quotationsCount: number;
    artworkRequestsCount: number;
    openServiceIssuesCount: number;
    pendingFollowUpsCount: number;
    totalOrderValue: number | null;
    verifiedPaidAmount: number | null;
    unpaidOrderAmount: number | null;
    lastOrderAt: string | null;
  };
}

export interface CustomerContactView {
  id: number;
  customerId: number;
  contactRole: 'primary' | 'billing' | 'delivery' | 'procurement' | 'executive' | 'other';
  fullName: string;
  department: string | null;
  designation: string | null;
  phone: string;
  alternatePhone: string | null;
  email: string | null;
  whatsappNumber: string | null;
  isPrimary: boolean;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
}

export interface CustomerCrmAddressView {
  id: number;
  customerId: number;
  addressType: 'billing' | 'shipping' | 'both';
  label: string;
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  addressLine2: string | null;
  division: string | null;
  areaThana: string | null;
  district: string;
  postalCode: string | null;
  country: string;
  isDefault: boolean;
  isDefaultBilling: boolean;
  isDefaultDelivery: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface CustomerNoteView {
  id: number;
  customerId: number;
  noteCategory:
    | 'general'
    | 'sales'
    | 'communication'
    | 'printing_preference'
    | 'internal_service'
    | 'follow_up';
  noteText: string;
  isInternal: boolean;
  isArchived: boolean;
  createdBy: number | null;
  createdByName: string | null;
  updatedBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSpecialPricingView {
  id: number;
  customerId: number | null;
  customerGroupId: number | null;
  productId: number | null;
  productNameEn: string | null;
  categoryId: number | null;
  categoryNameEn: string | null;
  arrangementType:
    | 'contract_discount'
    | 'special_quote_terms'
    | 'group_pricing'
    | 'rate_eligibility';
  title: string;
  discountPercent: number;
  specialTerms: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  approvedBy: number | null;
  approvedByName: string | null;
  createdAt: string;
}

export interface CustomerDocumentView {
  id: number;
  documentUuid: string;
  customerId: number;
  documentCategory: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  notes: string | null;
  isArchived: boolean;
  uploadedBy: number | null;
  uploadedByName: string | null;
  createdAt: string;
}

export interface CustomerCommunicationView {
  id: number;
  customerId: number;
  customerCode: string | null;
  customerName: string | null;
  inquiryId: number | null;
  quoteId: number | null;
  orderId: number | null;
  channel: string;
  direction: 'inbound' | 'outbound' | 'internal_summary';
  subject: string;
  summary: string;
  communicationAt: string;
  followUpRequired: boolean;
  nextFollowUpAt: string | null;
  staffUserId: number | null;
  staffName: string | null;
  createdAt: string;
}

export interface CustomerTimelineEntry {
  id: string;
  eventType: string;
  timestamp: string;
  titleEn: string;
  titleBn: string;
  summary: string;
  actorName: string | null;
  referenceId: string | null;
  statusBadge: string | null;
}

export interface DuplicateCandidateView {
  customerId: number;
  customerCode: string;
  displayName: string;
  companyName: string | null;
  phone: string;
  email: string | null;
  status: string;
  matchReasons: string[];
  score: number;
}

export interface CustomerGroupView {
  id: number;
  groupCode: string;
  nameEn: string;
  nameBn: string;
  description: string | null;
  defaultDiscountPercent: number;
  pricingEligibility: boolean;
  discountEligibility: boolean;
  paymentTermType: string;
  paymentDueDays: number;
  notes: string | null;
  isActive: boolean;
  isArchived: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerInquiryView {
  id: number;
  inquiryNumber: string;
  customerId: number | null;
  customerCode: string | null;
  customerDisplayName: string | null;
  prospectName: string;
  prospectPhone: string;
  prospectEmail: string | null;
  companyName: string | null;
  inquirySource: string;
  subject: string;
  printingRequirements: string;
  categoryId: number | null;
  categoryNameEn: string | null;
  estimatedQuantity: number | null;
  expectedCompletionDate: string | null;
  assignedSalesExecutiveId: number | null;
  assignedSalesExecutiveName: string | null;
  status: 'new' | 'contacted' | 'qualified' | 'quoted' | 'won' | 'lost' | 'closed';
  followUpDate: string | null;
  convertedQuoteId: number | null;
  convertedQuoteNumber: string | null;
  createdAt: string;
}

export interface CustomerFollowUpView {
  id: number;
  customerId: number;
  customerCode: string | null;
  customerName: string | null;
  inquiryId: number | null;
  quoteId: number | null;
  orderId: number | null;
  assignedStaffId: number;
  assignedStaffName: string | null;
  title: string;
  followUpDate: string;
  followUpTime: string | null;
  dueAt: string;
  isOverdue: boolean;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  instructions: string | null;
  status: 'pending' | 'completed' | 'cancelled';
  completionNotes: string | null;
  completedAt: string | null;
}

export interface CustomerServiceIssueView {
  id: number;
  issueNumber: string;
  customerId: number;
  customerCode: string | null;
  customerName: string | null;
  orderId: number | null;
  orderNumber: string | null;
  category: string;
  subject: string;
  description: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assignedStaffId: number | null;
  assignedStaffName: string | null;
  status: 'open' | 'in_progress' | 'awaiting_customer' | 'resolved' | 'closed';
  resolutionNotes: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

// =============================================================================
// Phase 10 — Commercial Printing Production Management Types
// =============================================================================

export type ProductionStageKey =
  | 'pre_press'
  | 'design_approval'
  | 'plate_setup'
  | 'printing'
  | 'cutting'
  | 'lamination'
  | 'binding_finishing'
  | 'quality_check'
  | 'packaging'
  | 'ready_for_dispatch';

export type ProductionJobStatus =
  | 'draft_plan'
  | 'queued'
  | 'released'
  | 'in_progress'
  | 'on_hold'
  | 'awaiting_qc'
  | 'rework_required'
  | 'completed'
  | 'cancelled';

export type ProductionPriority = 'normal' | 'high' | 'urgent' | 'scheduled' | 'on_hold';

export type ProductionJobType = 'standard' | 'partial_batch' | 'rework' | 'reprint' | 'outsourced';

export type ProductionTaskStatus =
  | 'pending'
  | 'ready'
  | 'in_progress'
  | 'paused'
  | 'completed'
  | 'blocked'
  | 'on_hold'
  | 'exception'
  | 'cancelled';

export interface ProductionStageDefinition {
  id: number;
  stageKey: ProductionStageKey;
  nameEn: string;
  nameBn: string;
  sequenceOrder: number;
  isActive: boolean;
}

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

export interface ProductionAwaitingOrderItem {
  orderId: number;
  orderNumber: string;
  trackingId: string;
  statusKey: string;
  paymentStatus: string;
  customerName: string;
  requiresArtwork: boolean;
  artworkStatusContract: string;
  expectedDeliveryDate: string | null;
  itemCount: number;
  existingJobCount: number;
  eligibility: ProductionEligibilityResult;
}

export interface ProductionDashboardSummary {
  scope: 'all' | 'assigned_only';
  totalJobs: number;
  draftPlanJobs: number;
  queuedJobs: number;
  inProgressJobs: number;
  onHoldJobs: number;
  awaitingQcJobs: number;
  reworkJobs: number;
  completedJobs: number;
  overdueJobs: number;
  urgentJobs: number;
  handoverReadyJobs: number;
  ordersAwaitingJobCreation: number;
  machinesTotal: number;
  machinesOperational: number;
  machinesUnavailable: number;
  totalWastedUnits: number;
  wastageEntries: number;
  stageCounts: Record<string, number>;
}

export interface ProductionRoutingTemplateItem {
  id: number;
  templateCode: string;
  categoryId: number | null;
  categoryNameEn: string | null;
  productId: number | null;
  productNameEn: string | null;
  printingTechnology: string | null;
  nameEn: string;
  nameBn: string;
  operations: unknown[];
  qcChecklist: string[];
}

export interface ProductionDashboardPayload {
  summary: ProductionDashboardSummary;
  stages: ProductionStageDefinition[];
  templates: ProductionRoutingTemplateItem[];
  eligibleOrders: ProductionAwaitingOrderItem[];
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

export interface ProductionScheduleItem {
  id: number;
  jobCardId: number;
  jobCardNumber: string;
  productionJobId: number;
  jobNumber: string;
  orderNumber: string;
  productNameEn: string;
  productionTaskId: number | null;
  taskNameEn: string | null;
  machineId: number | null;
  machineName: string | null;
  machineCode: string | null;
  assignedStaffId: number | null;
  assignedStaffName: string | null;
  scheduledStart: string;
  scheduledEnd: string;
  estimatedDurationMinutes: number | null;
  priority: ProductionPriority;
  scheduleStatus: string;
  currentStageKey: ProductionStageKey;
  jobStatus: ProductionJobStatus;
  dueAt: string | null;
  notes: string | null;
  conflictOverrideReason: string | null;
}

export interface ProductionCalendarPayload {
  schedules: ProductionScheduleItem[];
  unscheduledQueue: Array<{
    productionJobId: number;
    jobNumber: string;
    jobCardId: number;
    jobCardNumber: string;
    orderNumber: string;
    productNameEn: string;
    priority: ProductionPriority;
    status: ProductionJobStatus;
    currentStageKey: ProductionStageKey;
    quantityTarget: number;
    dueAt: string | null;
  }>;
}

export interface ProductionMachineItem {
  id: number;
  machineCode: string;
  name: string;
  machineType: string;
  machineCategory: string;
  printingTechnology: string;
  isActive: boolean;
  operatingStatus: string;
  capacityPerHour: number | null;
  capacityUnit: string;
  setupDurationMinutes: number;
  maxWidthInch: number | null;
  maxHeightInch: number | null;
  operatingHours: Record<string, { start: string; end: string } | null> | null;
  operatingInstructions: string | null;
  maintenanceNotes: string | null;
  activeScheduleCount: number;
}

export interface MachineAvailabilityWindowItem {
  id: number;
  machineId: number;
  machineName: string;
  machineCode: string;
  windowType: string;
  reasonCode: string;
  jobCardId: number | null;
  startsAt: string;
  endsAt: string | null;
  durationMinutes: number | null;
  notes: string;
  resolutionNotes: string | null;
  status: string;
  reportedByName: string | null;
  resolvedByName: string | null;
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
    costStage: string;
    costCategory: string;
    description: string;
    amount: number | null;
    valuationStatus: string;
    sourceRef: string | null;
    recordedByName: string | null;
    createdAt: string;
  }>;
}

export interface ProductionJobDetailData {
  job: Record<string, any>;
  jobCards: Array<Record<string, any>>;
  tasks: Array<Record<string, any>>;
  schedules: Array<Record<string, any>>;
  materials: Array<Record<string, any>>;
  materialRequests: Array<Record<string, any>>;
  logs: Array<Record<string, any>>;
  qcInspections: Array<Record<string, any>>;
  defects: Array<Record<string, any>>;
  qcEvidence: Array<Record<string, any>>;
  reworks: Array<Record<string, any>>;
  reprints: Array<Record<string, any>>;
  wastages: Array<Record<string, any>>;
  packages: Array<Record<string, any>>;
  changeRequests: Array<Record<string, any>>;
  staffAssignments: Array<Record<string, any>>;
  versions: Array<Record<string, any>>;
  statusHistory: Array<Record<string, any>>;
  auditLogs: Array<Record<string, any>>;
  costSummary: ProductionCostSummary;
  artworkContract: {
    orderId: number;
    allArtworkItemsReady: boolean;
    items: Array<{
      orderItemId: number;
      requestNumber: string;
      currentStageKey: string;
      isProductionReady: boolean;
      approvedArtworkVersionId: number | null;
      productionFiles: Array<{
        fileId: number;
        fileUuid: string;
        originalFilename: string;
        mimeType: string;
        fileSizeBytes: number;
      }>;
    }>;
  };
  eligibility: ProductionEligibilityResult;
  qualityGate: {
    canComplete: boolean;
    blockers: Array<{ code: string; messageEn: string; messageBn: string }>;
  } | null;
  qcChecklistCatalog: Array<{ key: string; labelEn: string; labelBn: string }>;
}

export interface ProductionOperationalReports {
  statusSummary: Array<{
    status: string;
    cnt: number;
    completed_on_time: number;
    completed_late: number;
  }>;
  stageDistribution: Array<{
    stage_key: string;
    name_en: string;
    name_bn: string;
    active_cards: number;
  }>;
  machineWorkload: Array<{
    id: number;
    machine_code: string;
    name: string;
    machine_category: string;
    operating_status: string;
    scheduled_slots: number;
    scheduled_minutes: number;
  }>;
  wastageSummary: Array<{
    wastage_type: string;
    is_planned: number;
    entry_count: number;
    total_qty: number;
  }>;
  defectSummary: Array<{
    defect_category: string;
    severity: string;
    status: string;
    defect_count: number;
    affected_qty: number;
  }>;
  reworkSummary: Array<{
    status: string;
    cnt: number;
    total_qty: number;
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

// --- Phase 11: Inventory, Warehouses, Suppliers & Purchases ---

export type ValuationPolicyMethod = 'unconfigured' | 'weighted_average' | 'fifo';

export interface InventoryOverviewPayload {
  policy: {
    valuationMethod: ValuationPolicyMethod;
    allowNegativeStock: boolean;
    grnOverReceiptTolerancePercent: number;
  };
  canViewCosts: boolean;
  kpis: {
    totalItems: number;
    activeItems: number;
    rawMaterialsCount: number;
    totalOnHandQty: number;
    totalReservedQty: number;
    totalQuarantinedQty: number;
    totalInTransitQty: number;
    totalStockValuationBdt: number | null;
    lowStockCount: number;
    openQuarantines: number;
    expiringBatchesCount: number;
    pendingProductionMaterialRequests: number;
    pendingOpeningStocks: number;
    pendingAdjustments: number;
    activeTransfers: number;
    openStockCounts: number;
  };
  lowStockItems: Array<{
    id: number;
    itemCode: string | null;
    sku: string;
    nameEn: string;
    nameBn: string;
    unitCode: string;
    usableAvailable: number;
    reorderLevel: number;
    status: string;
    shortageToReorder: number;
  }>;
  recentMovements: Array<{
    id: number;
    movementNumber: string;
    movementTypeKey: string;
    transactionReason: string;
    direction: string;
    quantityDelta: number;
    balanceAfter: number;
    unitCost: number | null;
    totalCost: number | null;
    sku: string;
    itemNameEn: string;
    itemNameBn: string;
    unitCode: string;
    warehouseCode: string;
    warehouseName: string;
    createdAt: string;
  }>;
}

export interface InventoryCategoryItem {
  id: number;
  parentId: number | null;
  code: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface MeasurementUnitItem {
  id: number;
  unitCode: string;
  nameEn: string;
  nameBn: string;
  symbol: string;
  dimensionCategory: string;
  baseReferenceUnitCode: string | null;
  baseMultiplier: number;
  isSystem: boolean;
}

export interface UnitConversionItem {
  id: number;
  inventoryItemId: number | null;
  itemSku: string | null;
  fromUnitId: number;
  fromUnitCode: string;
  toUnitId: number;
  toUnitCode: string;
  conversionFactor: number;
  isBidirectional: boolean;
  notes: string | null;
}

export interface InventoryCategoriesUnitsPayload {
  categories: InventoryCategoryItem[];
  units: MeasurementUnitItem[];
  conversions: UnitConversionItem[];
  paperTypes: Array<{ id: number; code: string; nameEn: string; nameBn: string }>;
  machines: Array<{ id: number; machineCode: string; name: string }>;
}

export interface InventoryItemSummary {
  id: number;
  itemCode: string | null;
  sku: string;
  barcode: string | null;
  itemClassification: string;
  materialSubtype: string | null;
  categoryId: number;
  categoryNameEn: string;
  categoryNameBn: string;
  unitId: number;
  unitCode: string;
  unitSymbol: string;
  nameEn: string;
  nameBn: string;
  brand: string | null;
  gsm: number | null;
  dimensionsText: string | null;
  sheetSizeLabel: string | null;
  trackBatches: boolean;
  trackExpiry: boolean;
  requiresQc: boolean;
  reorderLevel: number;
  minStockLevel: number;
  safetyStock: number;
  averageUnitCost: number | null;
  lastPurchaseCost: number | null;
  totalValuation: number | null;
  stock: {
    onHand: number;
    reserved: number;
    available: number;
    quarantined: number;
    damaged: number;
    inTransit: number;
  };
  reorderStatus: string;
  isActive: boolean;
  archivedAt: string | null;
}

export interface InventoryItemDetailPayload {
  canViewCosts: boolean;
  item: Record<string, any>;
  warehouseBalances: Array<Record<string, any>>;
  locationBalances: Array<Record<string, any>>;
  batches: Array<Record<string, any>>;
  reservations: Array<Record<string, any>>;
  movements: Array<Record<string, any>>;
  suppliers: Array<Record<string, any>>;
  documents: Array<{
    id: number;
    documentUuid: string;
    documentType: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    createdAt: string;
  }>;
  conversions: Array<Record<string, any>>;
  barcodes: Array<Record<string, any>>;
  productionUsage: Array<Record<string, any>>;
  auditLogs: Array<Record<string, any>>;
}

export interface WarehouseSummary {
  id: number;
  code: string;
  name: string;
  warehouseType: string;
  responsibleUserId: number | null;
  responsibleName: string | null;
  location: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  storageInstructions: string | null;
  notes: string | null;
  isDefault: boolean;
  isActive: boolean;
  isArchived: boolean;
  locationCount: number;
  stockedSkus: number;
  totalOnHand: number;
  totalReserved: number;
  totalValuation: number | null;
}

export interface WarehouseDetailPayload {
  canViewCosts: boolean;
  warehouse: WarehouseSummary;
  locations: Array<{
    id: number;
    locationCode: string;
    zoneName: string | null;
    rackCode: string | null;
    shelfCode: string | null;
    binCode: string | null;
    storageRestriction: string | null;
    notes: string | null;
    isActive: boolean;
  }>;
  stockItems: Array<{
    inventoryItemId: number;
    itemCode: string | null;
    sku: string;
    nameEn: string;
    nameBn: string;
    unitCode: string;
    onHand: number;
    reserved: number;
    quarantined: number;
    damaged: number;
    inTransit: number;
    valuationAmount: number | null;
  }>;
  staffAssignments: Array<{
    id: number;
    userId: number;
    fullName: string;
    email: string;
    canView: boolean;
    canTransact: boolean;
    canApprove: boolean;
  }>;
}

export interface SupplierClassificationItem {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  description: string | null;
}

export interface SupplierSummary {
  id: number;
  supplierCode: string;
  name: string;
  companyName: string | null;
  classificationId: number | null;
  classificationNameEn: string | null;
  classificationNameBn: string | null;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  paymentTerms: string | null;
  leadTimeDays: number | null;
  creditLimit: number | null;
  currentBalance: number | null;
  totalSpend: number | null;
  catalogCount: number;
  poCount: number;
  status: string;
  archivedAt: string | null;
}

export interface SupplierDetailPayload {
  canViewFinancials: boolean;
  supplier: Record<string, any>;
  performance: {
    totalPurchaseOrders: number;
    totalGoodsReceipts: number;
    onTimeDeliveryPercent: number | null;
    qcAcceptancePercent: number | null;
  };
  contacts: Array<Record<string, any>>;
  addresses: Array<Record<string, any>>;
  notes: Array<Record<string, any>>;
  suppliedItems: Array<Record<string, any>>;
  priceHistory: Array<Record<string, any>>;
  purchaseOrders: Array<Record<string, any>>;
  goodsReceipts: Array<Record<string, any>>;
  invoices: Array<Record<string, any>>;
  returns: Array<Record<string, any>>;
  documents: Array<Record<string, any>>;
}

export interface PurchaseOverviewPayload {
  canViewCosts: boolean;
  kpis: {
    openRequisitions: number;
    pendingApprovalPos: number;
    openPos: number;
    outsourcedOpenPos: number;
    pendingGrns: number;
    discrepancyInvoices: number;
    monthSpendBdt: number | null;
  };
  recentPos: Array<{
    id: number;
    poNumber: string;
    supplierId: number;
    supplierName: string;
    warehouseCode: string;
    orderDate: string;
    expectedDate: string | null;
    status: string;
    approvalStatus: string;
    receivingStatus: string;
    isOutsourcedService: boolean;
    totalAmount: number | null;
  }>;
  attentionInvoices: Array<{
    id: number;
    invoiceNumber: string;
    poNumber: string;
    supplierName: string;
    matchingStatus: string;
    approvalStatus: string;
    totalAmount: number | null;
  }>;
}

export interface InventoryCostComparisonPayload {
  readOnly: boolean;
  valuationMethod: string;
  noteEn: string;
  noteBn: string;
  items: Array<{
    paperRateId: number;
    paperTypeNameEn: string;
    paperTypeNameBn: string;
    gsm: number;
    sheetSizeLabel: string | null;
    pricingCostPerSheet: number;
    pricingPurchaseRate: number | null;
    inventoryItemId: number | null;
    inventorySku: string | null;
    inventoryItemNameEn: string | null;
    inventoryUnitCode: string | null;
    inventoryAverageCost: number | null;
    inventoryLastPurchaseCost: number | null;
    preferredSupplierName: string | null;
    supplierLastPrice: number | null;
    onHandQty: number;
    variancePercent: number | null;
  }>;
}

