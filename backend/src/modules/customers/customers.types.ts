export type CustomerType = 'individual' | 'business';
export type CustomerStatus = 'active' | 'inactive' | 'restricted' | 'blocked' | 'archived';
export type CustomerSource =
  | 'website'
  | 'walk_in'
  | 'telephone'
  | 'whatsapp'
  | 'email'
  | 'referral'
  | 'corporate'
  | 'institutional'
  | 'admin_manual';
export type PreferredLanguage = 'en' | 'bn';
export type PreferredChannel = 'phone' | 'whatsapp' | 'email' | 'in_person' | 'portal';
export type PaymentTermType =
  | 'advance_required'
  | 'full_payment_required'
  | 'partial_advance'
  | 'payment_on_delivery'
  | 'approved_credit';
export type CreditStatus =
  | 'not_applicable'
  | 'pending_review'
  | 'approved'
  | 'restricted'
  | 'suspended';

export interface CustomerClassificationRecord {
  id: number;
  classificationKey: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  baseType: CustomerType;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface CustomerListItem {
  id: number;
  customerCode: string;
  userId: number | null;
  linkedUserEmail: string | null;
  customerType: CustomerType;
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
  status: CustomerStatus;
  customerSource: CustomerSource;
  assignedSalesExecutiveId: number | null;
  assignedSalesExecutiveName: string | null;
  paymentTermType: PaymentTermType;
  creditStatus: CreditStatus;
  creditLimit: number;
  ordersCount: number;
  totalOrderValue: number | null;
  unpaidOrderAmount: number | null;
  lastOrderAt: string | null;
  primaryDistrict: string | null;
  createdAt: string;
}

export interface CustomerContactRecord {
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

export interface CustomerAddressRecord {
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

export interface CustomerNoteRecord {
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

export interface CustomerSpecialPricingRecord {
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

export interface CreditControlAssessment {
  creditEligible: boolean;
  creditStatus: CreditStatus;
  creditLimit: number;
  operationalUnpaidOrdersTotal: number;
  authoritativeCreditAvailable: false;
  reasonCode: 'PHASE_12_LEDGER_REQUIRED';
  manualReviewRequired: true;
  messageEn: string;
  messageBn: string;
}

export interface CustomerDetailRecord {
  id: number;
  customerCode: string;
  userId: number | null;
  linkedAccount: {
    userId: number;
    fullName: string;
    email: string;
    status: string;
    emailVerifiedAt: string | null;
  } | null;
  customerType: CustomerType;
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
  department: string | null;
  designation: string | null;
  customerSource: CustomerSource;
  assignedSalesExecutiveId: number | null;
  assignedSalesExecutiveName: string | null;
  phone: string;
  alternatePhone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  preferredLanguage: PreferredLanguage;
  preferredChannel: PreferredChannel;
  taxBinTin: string | null;
  businessRegistrationNo: string | null;
  requiresPoReference: boolean;
  paymentTermType: PaymentTermType;
  paymentDueDays: number;
  paymentConditions: string | null;
  creditEligible: boolean;
  creditLimit: number;
  creditStatus: CreditStatus;
  creditApprovalReference: string | null;
  creditApprovedAt: string | null;
  creditRestrictionReason: string | null;
  printingPreferences: Record<string, unknown>;
  internalNotesSummary: string | null;
  status: CustomerStatus;
  statusReason: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  creditAssessment: CreditControlAssessment | null;
  ledgerCreditEvaluation?: {
    creditEligible: boolean;
    creditStatus: string;
    creditLimit: number;
    ledgerReceivableBalance: number;
    customerAdvanceCredit: number;
    unbilledConfirmedOrders: number;
    totalExposure: number;
    availableCredit: number;
    wouldExceedLimit: boolean;
    excessAmount: number;
    authoritativeCreditAvailable: boolean;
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

export interface DuplicateCandidateMatch {
  customerId: number;
  customerCode: string;
  displayName: string;
  companyName: string | null;
  phone: string;
  email: string | null;
  status: CustomerStatus;
  matchReasons: Array<
    'exact_phone' | 'exact_whatsapp' | 'exact_email' | 'exact_company_name' | 'similar_name'
  >;
  score: number;
}

export interface UnifiedTimelineEntry {
  id: string;
  eventType:
    | 'customer_created'
    | 'order'
    | 'quotation'
    | 'artwork'
    | 'communication'
    | 'follow_up'
    | 'note'
    | 'assignment'
    | 'account_link'
    | 'document'
    | 'service_issue'
    | 'audit';
  timestamp: string;
  titleEn: string;
  titleBn: string;
  summary: string;
  actorName: string | null;
  referenceId: string | null;
  statusBadge: string | null;
}

export interface CustomerImportPreviewRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  duplicateMatches: DuplicateCandidateMatch[];
  normalized: {
    displayName: string;
    customerType: CustomerType;
    classificationKey: string | null;
    companyName: string | null;
    contactPerson: string | null;
    phone: string;
    alternatePhone: string | null;
    whatsappNumber: string | null;
    email: string | null;
    district: string | null;
    addressLine1: string | null;
    taxBinTin: string | null;
    customerSource: CustomerSource;
    preferredLanguage: PreferredLanguage;
    paymentTermType: PaymentTermType;
  };
}
