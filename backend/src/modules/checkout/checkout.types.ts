import type { OrderAddressSnapshot } from '../orders/orders.types.js';

export interface CustomerAddressView {
  id: number;
  customerId: number;
  addressType: 'billing' | 'shipping' | 'both';
  label: string;
  recipientName: string;
  recipientPhone: string;
  alternativePhone: string | null;
  companyName: string | null;
  addressLine1: string;
  addressLine2: string | null;
  division: string | null;
  district: string;
  upazilaThana: string | null;
  areaThana: string | null;
  postalCode: string | null;
  country: string;
  deliveryInstructions: string | null;
  isDefault: boolean;
  isDefaultBilling: boolean;
  isDefaultDelivery: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryMethodOption {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  methodType: 'in_house_rider' | 'courier' | 'store_pickup' | 'transport';
}

export interface DeliveryZoneOption {
  id: number;
  zoneCode: string;
  nameEn: string;
  nameBn: string;
  baseCharge: number;
  estimatedDays: string | null;
}

export interface PaymentMethodOption {
  id: number;
  methodKey: string;
  nameEn: string;
  nameBn: string;
  methodType: 'cash' | 'bank_transfer' | 'mobile_wallet' | 'gateway' | 'other';
  instructionsEn: string | null;
  instructionsBn: string | null;
  requiresManualVerification: boolean;
}

export interface CheckoutOptionsView {
  checkoutReady: boolean;
  guestCheckoutEnabled: boolean;
  divisions: readonly string[];
  districts: readonly string[];
  deliveryMethods: DeliveryMethodOption[];
  deliveryZones: DeliveryZoneOption[];
  paymentMethods: PaymentMethodOption[];
  savedAddresses: CustomerAddressView[];
  customerProfile: {
    customerId: number;
    displayName: string;
    phone: string;
    email: string | null;
    companyName: string | null;
  } | null;
}

export interface CheckoutPreviewView {
  canPlaceOrder: boolean;
  blockers: { code: string; messageEn: string; messageBn: string }[];
  deliveryMethod: DeliveryMethodOption | null;
  deliveryZone: DeliveryZoneOption | null;
  deliveryFeeStatus: 'confirmed' | 'to_be_confirmed' | 'not_selected';
  paymentMethod: PaymentMethodOption | null;
  subtotalAmount: number;
  itemDiscountAmount: number;
  couponDiscountAmount: number;
  totalDiscountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  grandTotal: number;
  requiredAdvanceAmount: number;
  advancePolicySnapshot: {
    policyId: number | null;
    policyName: string;
    advanceType: 'none' | 'fixed' | 'percentage' | 'full';
    advanceValue: number;
  };
  requiresArtwork: boolean;
}

export interface PlaceOrderAddressPayload extends OrderAddressSnapshot {
  saveAddress?: boolean;
}
