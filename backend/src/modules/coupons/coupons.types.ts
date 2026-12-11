export type CouponScope = 'all_orders' | 'product' | 'category' | 'customer_group';
export type CouponDiscountType = 'percentage' | 'fixed_amount';
export type CouponStackMode = 'stackable' | 'exclusive';

export interface CouponRecord {
  id: number;
  code: string;
  description: string | null;
  scope: CouponScope;
  applicableProductIds: number[];
  applicableCategoryIds: number[];
  applicableGroupIds: number[];
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  stackMode: CouponStackMode;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  isArchived: boolean;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CouponRedemptionRecord {
  id: number;
  couponId: number;
  couponCode: string;
  orderId: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string | null;
  discountApplied: number;
  status: 'reserved' | 'redeemed' | 'released';
  redeemedAt: string;
  releasedAt: string | null;
}
