export type InquirySource =
  | 'website_contact'
  | 'telephone'
  | 'whatsapp'
  | 'walk_in'
  | 'email'
  | 'referral'
  | 'existing_customer';

export type InquiryStatus =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'quoted'
  | 'won'
  | 'lost'
  | 'closed';

export type CommunicationChannel =
  | 'telephone'
  | 'in_person'
  | 'email'
  | 'whatsapp'
  | 'website_inquiry'
  | 'quotation_discussion'
  | 'order_update'
  | 'artwork_discussion'
  | 'follow_up';

export type CommunicationDirection = 'inbound' | 'outbound' | 'internal_summary';

export type FollowUpPriority = 'low' | 'normal' | 'high' | 'urgent';
export type FollowUpStatus = 'pending' | 'completed' | 'cancelled';

export type CustomerDocumentCategory =
  | 'purchase_order'
  | 'business_registration'
  | 'customer_agreement'
  | 'pricing_agreement'
  | 'tax_registration'
  | 'printing_requirement'
  | 'other';

export type ServiceIssueCategory =
  | 'order_inquiry'
  | 'printing_quality'
  | 'artwork_concern'
  | 'delivery_concern'
  | 'payment_inquiry'
  | 'quotation_inquiry'
  | 'product_specification'
  | 'other';

export type ServiceIssueStatus =
  | 'open'
  | 'in_progress'
  | 'awaiting_customer'
  | 'resolved'
  | 'closed';

export interface CustomerInquiryRecord {
  id: number;
  inquiryNumber: string;
  customerId: number | null;
  customerCode: string | null;
  customerDisplayName: string | null;
  prospectName: string;
  prospectPhone: string;
  prospectEmail: string | null;
  companyName: string | null;
  inquirySource: InquirySource;
  subject: string;
  printingRequirements: string;
  categoryId: number | null;
  categoryNameEn: string | null;
  estimatedQuantity: number | null;
  expectedCompletionDate: string | null;
  assignedSalesExecutiveId: number | null;
  assignedSalesExecutiveName: string | null;
  status: InquiryStatus;
  followUpDate: string | null;
  convertedQuoteId: number | null;
  convertedQuoteNumber: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerCommunicationRecord {
  id: number;
  customerId: number;
  customerCode: string | null;
  customerName: string | null;
  inquiryId: number | null;
  quoteId: number | null;
  orderId: number | null;
  channel: CommunicationChannel;
  direction: CommunicationDirection;
  subject: string;
  summary: string;
  communicationAt: string;
  followUpRequired: boolean;
  nextFollowUpAt: string | null;
  staffUserId: number | null;
  staffName: string | null;
  createdAt: string;
}

export interface CustomerFollowUpRecord {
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
  priority: FollowUpPriority;
  instructions: string | null;
  status: FollowUpStatus;
  completionNotes: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface CustomerDocumentRecord {
  id: number;
  documentUuid: string;
  customerId: number;
  documentCategory: CustomerDocumentCategory;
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

export interface CustomerServiceIssueRecord {
  id: number;
  issueNumber: string;
  customerId: number;
  customerCode: string | null;
  customerName: string | null;
  orderId: number | null;
  orderNumber: string | null;
  category: ServiceIssueCategory;
  subject: string;
  description: string;
  priority: FollowUpPriority;
  assignedStaffId: number | null;
  assignedStaffName: string | null;
  status: ServiceIssueStatus;
  resolutionNotes: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
