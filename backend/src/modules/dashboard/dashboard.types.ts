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

export interface ResolvedDhakaDateRange {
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

export interface DashboardOverviewResponse {
  range: ResolvedDhakaDateRange;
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

export interface ActionCenterItem {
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
  items: {
    id: number;
    title: string;
    subtitle: string;
    statusLabel?: string;
    targetRoute: string;
  }[];
}
