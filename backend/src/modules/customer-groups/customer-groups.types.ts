import type { PaymentTermType } from '../customers/customers.types.js';

export interface CustomerGroupRecord {
  id: number;
  groupCode: string;
  nameEn: string;
  nameBn: string;
  description: string | null;
  defaultDiscountPercent: number;
  pricingEligibility: boolean;
  discountEligibility: boolean;
  paymentTermType: PaymentTermType;
  paymentDueDays: number;
  notes: string | null;
  isActive: boolean;
  isArchived: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerGroupMemberItem {
  id: number;
  customerCode: string;
  displayName: string;
  companyName: string | null;
  phone: string;
  status: string;
  assignedSalesExecutiveName: string | null;
}
