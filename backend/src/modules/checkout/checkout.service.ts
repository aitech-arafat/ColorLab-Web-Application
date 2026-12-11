import crypto from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { checkDatabaseReadiness, withTransaction } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';
import {
  BANGLADESH_DISTRICTS,
  BANGLADESH_DIVISIONS,
  normalizeBangladeshPhone,
  sanitizePlainText,
} from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { artworkService } from '../artwork/artwork.service.js';
import { cartRepository } from '../cart/cart.repository.js';
import { cartService } from '../cart/cart.service.js';
import { couponsRepository } from '../coupons/coupons.repository.js';
import { ordersRepository } from '../orders/orders.repository.js';
import { ordersService } from '../orders/orders.service.js';
import type { CreateOrderItemTxInput, OrderAddressSnapshot } from '../orders/orders.types.js';
import { determineInitialOrderStatus } from '../orders/orders.workflow.js';
import { calculateDynamicPrice } from '../pricing/pricing.engine.js';
import { pricingRepository } from '../pricing/pricing.repository.js';
import type { PricingCalculationInput } from '../pricing/pricing.types.js';
import {
  calculateCheckoutTotals,
  calculateRequiredAdvancePayment,
  computeRequestPayloadHash,
  evaluateCouponEligibility,
  validateBangladeshAddressInput,
} from './checkout.calculator.js';
import { checkoutRepository } from './checkout.repository.js';
import type { CheckoutOptionsView, CheckoutPreviewView } from './checkout.types.js';

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

export class CheckoutService {
  private async ensureAuthCustomer(auth: AuthContextData) {
    const existing = await ordersRepository.findCustomerByUserId(auth.user.id);
    if (existing) return existing;

    return withTransaction(async (conn) => {
      const custId = await ordersRepository.ensureCustomerRecord(
        {
          userId: auth.user.id,
          displayName: auth.user.fullName,
          phone: auth.user.phone || '01000000000',
          email: auth.user.email,
        },
        conn,
      );
      const created = await ordersRepository.findCustomerById(custId, conn);
      return created!;
    });
  }

  async listAddresses(auth: AuthContextData) {
    const cust = await this.ensureAuthCustomer(auth);
    return checkoutRepository.listCustomerAddresses(Number(cust.id));
  }

  async createAddress(auth: AuthContextData, input: Record<string, unknown>) {
    const cust = await this.ensureAuthCustomer(auth);
    const phone = normalizeBangladeshPhone(String(input.recipientPhone ?? ''));
    const validation = validateBangladeshAddressInput({
      recipientName: String(input.recipientName ?? ''),
      recipientPhone: phone,
      addressLine1: String(input.addressLine1 ?? ''),
      district: String(input.district ?? ''),
    });
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 422, 'INVALID_ADDRESS');
    }

    const id = await checkoutRepository.createCustomerAddress(Number(cust.id), {
      addressType: (input.addressType as 'billing' | 'shipping' | 'both') ?? 'both',
      label: sanitizePlainText(String(input.label ?? 'Address'), 80) || 'Address',
      recipientName: sanitizePlainText(String(input.recipientName), 150) || String(input.recipientName),
      recipientPhone: phone,
      alternativePhone: input.alternativePhone
        ? normalizeBangladeshPhone(String(input.alternativePhone))
        : null,
      companyName: sanitizePlainText(input.companyName as string | undefined, 191),
      addressLine1: sanitizePlainText(String(input.addressLine1), 255) || String(input.addressLine1),
      addressLine2: sanitizePlainText(input.addressLine2 as string | undefined, 255),
      division: sanitizePlainText(input.division as string | undefined, 80),
      district: sanitizePlainText(String(input.district), 100) || String(input.district),
      upazilaThana: sanitizePlainText(input.upazilaThana as string | undefined, 120),
      postalCode: sanitizePlainText(input.postalCode as string | undefined, 20),
      deliveryInstructions: sanitizePlainText(input.deliveryInstructions as string | undefined, 500),
      isDefaultBilling: Boolean(input.isDefaultBilling),
      isDefaultDelivery: Boolean(input.isDefaultDelivery),
    });

    return checkoutRepository.findCustomerAddressById(id, Number(cust.id));
  }

  async updateAddress(auth: AuthContextData, id: number, input: Record<string, unknown>) {
    const cust = await this.ensureAuthCustomer(auth);
    const existing = await checkoutRepository.findCustomerAddressById(id, Number(cust.id));
    if (!existing) {
      throw new AppError('Address not found.', 404, 'ADDRESS_NOT_FOUND');
    }

    const nextPhone =
      input.recipientPhone !== undefined
        ? normalizeBangladeshPhone(String(input.recipientPhone))
        : existing.recipientPhone;
    const validation = validateBangladeshAddressInput({
      recipientName:
        input.recipientName !== undefined ? String(input.recipientName) : existing.recipientName,
      recipientPhone: nextPhone,
      addressLine1:
        input.addressLine1 !== undefined ? String(input.addressLine1) : existing.addressLine1,
      district: input.district !== undefined ? String(input.district) : existing.district,
    });
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 422, 'INVALID_ADDRESS');
    }

    await checkoutRepository.updateCustomerAddress(id, Number(cust.id), {
      ...(input.addressType !== undefined
        ? { addressType: input.addressType as 'billing' | 'shipping' | 'both' }
        : {}),
      ...(input.label !== undefined
        ? { label: sanitizePlainText(String(input.label), 80) || existing.label }
        : {}),
      ...(input.recipientName !== undefined
        ? {
            recipientName:
              sanitizePlainText(String(input.recipientName), 150) || existing.recipientName,
          }
        : {}),
      ...(input.recipientPhone !== undefined ? { recipientPhone: nextPhone } : {}),
      ...(input.alternativePhone !== undefined
        ? {
            alternativePhone: input.alternativePhone
              ? normalizeBangladeshPhone(String(input.alternativePhone))
              : null,
          }
        : {}),
      ...(input.companyName !== undefined
        ? { companyName: sanitizePlainText(input.companyName as string | null, 191) }
        : {}),
      ...(input.addressLine1 !== undefined
        ? {
            addressLine1:
              sanitizePlainText(String(input.addressLine1), 255) || existing.addressLine1,
          }
        : {}),
      ...(input.addressLine2 !== undefined
        ? { addressLine2: sanitizePlainText(input.addressLine2 as string | null, 255) }
        : {}),
      ...(input.division !== undefined
        ? { division: sanitizePlainText(input.division as string | null, 80) }
        : {}),
      ...(input.district !== undefined
        ? { district: sanitizePlainText(String(input.district), 100) || existing.district }
        : {}),
      ...(input.upazilaThana !== undefined
        ? { upazilaThana: sanitizePlainText(input.upazilaThana as string | null, 120) }
        : {}),
      ...(input.postalCode !== undefined
        ? { postalCode: sanitizePlainText(input.postalCode as string | null, 20) }
        : {}),
      ...(input.deliveryInstructions !== undefined
        ? {
            deliveryInstructions: sanitizePlainText(
              input.deliveryInstructions as string | null,
              500,
            ),
          }
        : {}),
      ...(input.isDefaultBilling !== undefined
        ? { isDefaultBilling: Boolean(input.isDefaultBilling) }
        : {}),
      ...(input.isDefaultDelivery !== undefined
        ? { isDefaultDelivery: Boolean(input.isDefaultDelivery) }
        : {}),
    });

    return checkoutRepository.findCustomerAddressById(id, Number(cust.id));
  }

  async deleteAddress(auth: AuthContextData, id: number) {
    const cust = await this.ensureAuthCustomer(auth);
    const deleted = await checkoutRepository.deleteCustomerAddress(id, Number(cust.id));
    if (!deleted) {
      throw new AppError('Address not found.', 404, 'ADDRESS_NOT_FOUND');
    }
  }

  async getCheckoutOptions(auth?: AuthContextData): Promise<CheckoutOptionsView> {
    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);
    if (readiness.status !== 'ready') {
      return {
        checkoutReady: false,
        guestCheckoutEnabled: false,
        divisions: BANGLADESH_DIVISIONS,
        districts: BANGLADESH_DISTRICTS,
        deliveryMethods: [],
        deliveryZones: [],
        paymentMethods: [],
        savedAddresses: [],
        customerProfile: null,
      };
    }

    const [guestCheckoutEnabled, deliveryMethods, deliveryZones, paymentMethods] = await Promise.all([
      checkoutRepository.isGuestCheckoutEnabled(),
      checkoutRepository.listDeliveryMethods(),
      checkoutRepository.listDeliveryZones(),
      checkoutRepository.listPaymentMethods(),
    ]);

    let savedAddresses: CheckoutOptionsView['savedAddresses'] = [];
    let customerProfile: CheckoutOptionsView['customerProfile'] = null;
    if (auth) {
      const cust = await this.ensureAuthCustomer(auth);
      savedAddresses = await checkoutRepository.listCustomerAddresses(Number(cust.id));
      customerProfile = {
        customerId: Number(cust.id),
        displayName: String(cust.display_name || auth.user.fullName),
        phone: String(cust.phone || auth.user.phone || ''),
        email: cust.email ? String(cust.email) : auth.user.email,
        companyName: cust.company_name ? String(cust.company_name) : null,
      };
    }

    return {
      checkoutReady: true,
      guestCheckoutEnabled,
      divisions: BANGLADESH_DIVISIONS,
      districts: BANGLADESH_DISTRICTS,
      deliveryMethods,
      deliveryZones,
      paymentMethods,
      savedAddresses,
      customerProfile,
    };
  }

  async previewCheckout(params: {
    auth?: AuthContextData;
    guestCookieRaw?: string;
    deliveryMethodId?: number | null;
    deliveryZoneId?: number | null;
    paymentMethodId?: number | null;
  }): Promise<CheckoutPreviewView> {
    const [{ cart }, guestEnabled, methods, zones, payments, policies, fallbackAdv] = await Promise.all([
      cartService.getCart({ auth: params.auth, guestCookieRaw: params.guestCookieRaw }),
      checkoutRepository.isGuestCheckoutEnabled(),
      checkoutRepository.listDeliveryMethods(),
      checkoutRepository.listDeliveryZones(),
      checkoutRepository.listPaymentMethods(),
      checkoutRepository.listActiveAdvancePolicies(),
      checkoutRepository.getDefaultAdvanceSetting(),
    ]);

    const blockers: CheckoutPreviewView['blockers'] = [];
    if (!params.auth && !guestEnabled) {
      blockers.push({
        code: 'AUTH_REQUIRED_FOR_CHECKOUT',
        messageEn: 'Please sign in or create an account to complete checkout. Your cart items are preserved.',
        messageBn: 'অর্ডার সম্পন্ন করতে অনুগ্রহ করে লগইন বা রেজিস্টার করুন। আপনার কার্টের পণ্য সুরক্ষিত থাকবে।',
      });
    }
    if (cart.items.length === 0) {
      blockers.push({
        code: 'EMPTY_CART',
        messageEn: 'Your shopping cart is empty.',
        messageBn: 'আপনার শপিং কার্ট খালি।',
      });
    }
    if (cart.hasManualQuoteItems || cart.hasUnavailablePricingItems) {
      blockers.push({
        code: 'MANUAL_QUOTE_REQUIRED',
        messageEn: 'One or more cart items require a custom quotation review before direct checkout.',
        messageBn: 'কার্টের এক বা একাধিক পণ্যের জন্য সরাসরি অর্ডারের আগে কাস্টম কোটেশন প্রয়োজন।',
      });
    }

    const deliveryMethod =
      params.deliveryMethodId
        ? methods.find((m) => m.id === params.deliveryMethodId) ?? null
        : methods[0] ?? null;
    const deliveryZone =
      params.deliveryZoneId ? zones.find((z) => z.id === params.deliveryZoneId) ?? null : null;
    const paymentMethod =
      params.paymentMethodId
        ? payments.find((p) => p.id === params.paymentMethodId) ?? null
        : payments[0] ?? null;

    let deliveryCharge = 0;
    let deliveryFeeStatus: CheckoutPreviewView['deliveryFeeStatus'] = 'not_selected';
    if (deliveryMethod) {
      if (deliveryMethod.methodType === 'store_pickup') {
        deliveryCharge = 0;
        deliveryFeeStatus = 'confirmed';
      } else if (deliveryZone) {
        deliveryCharge = deliveryZone.baseCharge;
        deliveryFeeStatus = 'confirmed';
      } else if (zones.length > 0) {
        deliveryFeeStatus = 'not_selected';
        blockers.push({
          code: 'DELIVERY_ZONE_REQUIRED',
          messageEn: 'Please select a delivery zone to calculate shipping charges.',
          messageBn: 'ডেলিভারি চার্জ হিসাবের জন্য অনুগ্রহ করে একটি ডেলিভারি জোন নির্বাচন করুন।',
        });
      } else {
        deliveryCharge = 0;
        deliveryFeeStatus = 'to_be_confirmed';
      }
    } else {
      blockers.push({
        code: 'DELIVERY_METHOD_REQUIRED',
        messageEn: 'Please select a delivery method.',
        messageBn: 'অনুগ্রহ করে একটি ডেলিভারি পদ্ধতি নির্বাচন করুন।',
      });
    }

    if (!paymentMethod) {
      blockers.push({
        code: 'PAYMENT_METHOD_REQUIRED',
        messageEn: 'Please select a payment method.',
        messageBn: 'অনুগ্রহ করে একটি পেমেন্ট পদ্ধতি নির্বাচন করুন।',
      });
    }

    const totals = calculateCheckoutTotals({
      lines: cart.items.map((item) => ({
        subtotal: Math.max(0, item.lineTotal + item.discountAmount - item.taxAmount),
        itemDiscountAmount: item.discountAmount,
        taxAmount: item.taxAmount,
        isTaxInclusive: false,
      })),
      couponDiscountAmount: cart.couponDiscountAmount,
      deliveryCharge,
    });

    const customerGroupId = params.auth
      ? await ordersRepository
          .findCustomerByUserId(params.auth.user.id)
          .then((c) => (c?.customer_group_id ? Number(c.customer_group_id) : null))
      : null;

    const adv = calculateRequiredAdvancePayment({
      grandTotal: totals.grandTotal,
      policies,
      productIds: cart.items.map((i) => i.productId),
      categoryIds: cart.items.map((i) => i.categoryId),
      customerGroupId,
      fallbackType: fallbackAdv.advanceType,
      fallbackValue: fallbackAdv.advanceValue,
    });

    return {
      canPlaceOrder: blockers.length === 0,
      blockers,
      deliveryMethod,
      deliveryZone,
      deliveryFeeStatus,
      paymentMethod,
      subtotalAmount: totals.subtotalAmount,
      itemDiscountAmount: totals.itemDiscountAmount,
      couponDiscountAmount: totals.couponDiscountAmount,
      totalDiscountAmount: totals.totalDiscountAmount,
      deliveryCharge: totals.deliveryCharge,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      requiredAdvanceAmount: adv.requiredAdvanceAmount,
      advancePolicySnapshot: adv.policySnapshot,
      requiresArtwork: cart.items.some((i) => i.requiresArtwork),
    };
  }

  async placeOrder(params: {
    auth?: AuthContextData;
    guestCookieRaw?: string;
    idempotencyKeyHeader?: string;
    body: {
      idempotencyKey?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string | null;
      deliveryMethodId: number;
      deliveryZoneId?: number | null;
      paymentMethodId: number;
      shippingAddressId?: number | null;
      billingAddressId?: number | null;
      sameAsShipping: boolean;
      shippingAddress?: OrderAddressSnapshot & { saveAddress?: boolean };
      billingAddress?: OrderAddressSnapshot & { saveAddress?: boolean };
      customerNotes?: string | null;
      termsAccepted: true;
    };
    meta: { ipAddress: string; userAgent: string };
  }) {
    const guestEnabled = await checkoutRepository.isGuestCheckoutEnabled();
    if (!params.auth && !guestEnabled) {
      throw new AppError(
        'Please sign in or register before placing your order. Your cart items are safely saved.',
        401,
        'AUTH_REQUIRED_FOR_CHECKOUT',
      );
    }

    const idempotencyKey =
      params.idempotencyKeyHeader?.trim() ||
      params.body.idempotencyKey?.trim() ||
      crypto.randomUUID();
    const requestHash = computeRequestPayloadHash(params.body);

    const resolvedCart = await cartService.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: false,
    });
    if (!resolvedCart.cart) {
      throw new AppError('Your shopping cart is empty.', 400, 'EMPTY_CART');
    }

    const cartId = Number(resolvedCart.cart.id);
    const dataset = await pricingRepository.loadEngineDataset();
    const methods = await checkoutRepository.listDeliveryMethods();
    const zones = await checkoutRepository.listDeliveryZones();
    const payments = await checkoutRepository.listPaymentMethods();
    const policies = await checkoutRepository.listActiveAdvancePolicies();
    const fallbackAdv = await checkoutRepository.getDefaultAdvanceSetting();

    const selectedDeliveryMethod = methods.find((m) => m.id === params.body.deliveryMethodId);
    if (!selectedDeliveryMethod) {
      throw new AppError('Selected delivery method is invalid or inactive.', 422, 'INVALID_DELIVERY_METHOD');
    }

    const selectedPaymentMethod = payments.find((p) => p.id === params.body.paymentMethodId);
    if (!selectedPaymentMethod) {
      throw new AppError('Selected payment method is invalid or inactive.', 422, 'INVALID_PAYMENT_METHOD');
    }

    let deliveryCharge = 0;
    let selectedZoneId: number | null = params.body.deliveryZoneId ?? null;
    if (selectedDeliveryMethod.methodType === 'store_pickup') {
      deliveryCharge = 0;
      selectedZoneId = null;
    } else if (selectedZoneId) {
      const z = zones.find((zone) => zone.id === selectedZoneId);
      if (!z) {
        throw new AppError('Selected delivery zone is invalid or inactive.', 422, 'INVALID_DELIVERY_ZONE');
      }
      deliveryCharge = z.baseCharge;
    } else if (zones.length > 0) {
      throw new AppError(
        'Please select a delivery zone for shipping calculation.',
        422,
        'DELIVERY_ZONE_REQUIRED',
      );
    }

    const orderResult = await withTransaction(async (conn) => {
      let customerId = resolvedCart.customerId;
      let customerGroupId = resolvedCart.customerGroupId;
      let customerUserId = params.auth?.user.id ?? null;

      if (!customerId) {
        if (!params.body.customerName || !params.body.customerPhone) {
          throw new AppError(
            'Customer full name and Bangladesh phone number are required.',
            422,
            'CUSTOMER_DETAILS_REQUIRED',
          );
        }
        customerId = await ordersRepository.ensureCustomerRecord(
          {
            userId: customerUserId,
            displayName: params.body.customerName,
            phone: normalizeBangladeshPhone(params.body.customerPhone),
            email: params.body.customerEmail || null,
          },
          conn,
        );
      }

      const customerRow = await ordersRepository.findCustomerById(customerId, conn);
      if (!customerRow) {
        throw new AppError('Customer account record could not be loaded.', 404, 'CUSTOMER_NOT_FOUND');
      }
      if (!customerGroupId && customerRow.customer_group_id) {
        customerGroupId = Number(customerRow.customer_group_id);
      }

      const [existingIdemRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM checkout_idempotency_keys WHERE customer_id = ? AND idempotency_key = ? FOR UPDATE`,
        [customerId, idempotencyKey],
      );
      if (existingIdemRows[0]) {
        const existingIdem = existingIdemRows[0];
        if (existingIdem.request_hash !== requestHash) {
          throw new AppError(
            'Duplicate idempotency key with modified checkout payload.',
            409,
            'IDEMPOTENCY_KEY_CONFLICT',
          );
        }
        if (existingIdem.status === 'completed' && existingIdem.response_json) {
          return {
            replayed: true,
            response: parseJsonSafe<Record<string, unknown>>(existingIdem.response_json, {}),
          };
        }
        if (existingIdem.status === 'in_progress') {
          throw new AppError(
            'This order submission is already being processed.',
            409,
            'CHECKOUT_IN_PROGRESS',
          );
        }
      } else {
        await conn.execute(
          `INSERT INTO checkout_idempotency_keys (
            customer_id, idempotency_key, request_hash, status, expires_at
          ) VALUES (?, ?, ?, 'in_progress', DATE_ADD(NOW(), INTERVAL 24 HOUR))`,
          [customerId, idempotencyKey, requestHash],
        );
      }

      // Resolve shipping address
      let shippingSnap: OrderAddressSnapshot | null = null;
      if (params.body.shippingAddressId) {
        const saved = await checkoutRepository.findCustomerAddressById(
          params.body.shippingAddressId,
          customerId,
          conn,
        );
        if (!saved) {
          throw new AppError('Saved shipping address not found.', 404, 'SHIPPING_ADDRESS_NOT_FOUND');
        }
        shippingSnap = {
          label: saved.label,
          recipientName: saved.recipientName,
          recipientPhone: saved.recipientPhone,
          alternativePhone: saved.alternativePhone,
          companyName: saved.companyName,
          addressLine1: saved.addressLine1,
          addressLine2: saved.addressLine2,
          division: saved.division,
          district: saved.district,
          upazilaThana: saved.upazilaThana,
          areaThana: saved.areaThana,
          postalCode: saved.postalCode,
          country: saved.country,
          deliveryInstructions: saved.deliveryInstructions,
        };
      } else if (params.body.shippingAddress) {
        const normalizedPhone = normalizeBangladeshPhone(params.body.shippingAddress.recipientPhone);
        const addrCheck = validateBangladeshAddressInput({
          recipientName: params.body.shippingAddress.recipientName,
          recipientPhone: normalizedPhone,
          addressLine1: params.body.shippingAddress.addressLine1,
          district: params.body.shippingAddress.district,
        });
        if (!addrCheck.valid) {
          throw new AppError(addrCheck.errors.join(' '), 422, 'INVALID_SHIPPING_ADDRESS');
        }
        shippingSnap = {
          ...params.body.shippingAddress,
          recipientPhone: normalizedPhone,
          country: 'Bangladesh',
        };
        if (params.body.shippingAddress.saveAddress && params.auth) {
          await checkoutRepository.createCustomerAddress(
            customerId,
            {
              addressType: 'shipping',
              label: params.body.shippingAddress.label || 'Delivery Address',
              recipientName: shippingSnap.recipientName,
              recipientPhone: shippingSnap.recipientPhone,
              alternativePhone: shippingSnap.alternativePhone,
              companyName: shippingSnap.companyName,
              addressLine1: shippingSnap.addressLine1,
              addressLine2: shippingSnap.addressLine2,
              division: shippingSnap.division,
              district: shippingSnap.district,
              upazilaThana: shippingSnap.upazilaThana,
              postalCode: shippingSnap.postalCode,
              deliveryInstructions: shippingSnap.deliveryInstructions,
              isDefaultDelivery: false,
            },
            conn,
          );
        }
      } else {
        throw new AppError('Shipping address is required.', 422, 'SHIPPING_ADDRESS_REQUIRED');
      }

      // Resolve billing address
      let billingSnap: OrderAddressSnapshot = shippingSnap;
      if (!params.body.sameAsShipping) {
        if (params.body.billingAddressId) {
          const savedBilling = await checkoutRepository.findCustomerAddressById(
            params.body.billingAddressId,
            customerId,
            conn,
          );
          if (!savedBilling) {
            throw new AppError('Saved billing address not found.', 404, 'BILLING_ADDRESS_NOT_FOUND');
          }
          billingSnap = {
            label: savedBilling.label,
            recipientName: savedBilling.recipientName,
            recipientPhone: savedBilling.recipientPhone,
            alternativePhone: savedBilling.alternativePhone,
            companyName: savedBilling.companyName,
            addressLine1: savedBilling.addressLine1,
            addressLine2: savedBilling.addressLine2,
            division: savedBilling.division,
            district: savedBilling.district,
            upazilaThana: savedBilling.upazilaThana,
            areaThana: savedBilling.areaThana,
            postalCode: savedBilling.postalCode,
            country: savedBilling.country,
          };
        } else if (params.body.billingAddress) {
          billingSnap = {
            ...params.body.billingAddress,
            recipientPhone: normalizeBangladeshPhone(params.body.billingAddress.recipientPhone),
            country: 'Bangladesh',
          };
        }
      }

      const rawCartItems = await cartRepository.listCartItems(cartId, conn);
      if (rawCartItems.length === 0) {
        throw new AppError('Your shopping cart is empty.', 400, 'EMPTY_CART');
      }

      const orderItems: CreateOrderItemTxInput[] = [];
      const couponEvalItems: {
        productId: number;
        categoryId: number;
        subtotalAfterAutomaticDiscount: number;
        hasAutomaticDiscount: boolean;
        isManualQuote: boolean;
      }[] = [];
      const productIds: number[] = [];
      const categoryIds: number[] = [];
      let requiresArtwork = false;

      for (const row of rawCartItems) {
        const product = await pricingRepository.getProductForPricing({
          id: Number(row.product_id),
          includeInactive: false,
        });
        if (!product) {
          throw new AppError(
            `Product "${row.product_name_en}" is no longer available.`,
            422,
            'PRODUCT_UNAVAILABLE',
          );
        }

        const specSnap = parseJsonSafe<Record<string, unknown>>(row.spec_snapshot_json, {});
        const calcInput: PricingCalculationInput = {
          product,
          quantity: Number(row.quantity),
          width: (specSnap.width as number | null) ?? (row.width_inch !== null ? Number(row.width_inch) : null),
          height: (specSnap.height as number | null) ?? (row.height_inch !== null ? Number(row.height_inch) : null),
          dimensionUnit: (specSnap.dimensionUnit as PricingCalculationInput['dimensionUnit']) || 'in',
          pageCount: (specSnap.pageCount as number | null) ?? null,
          sideMode: row.side_mode === 'single_side' ? 'single_side' : 'double_side',
          colorMode: (specSnap.colorMode as PricingCalculationInput['colorMode']) || 'full_color_cmyk',
          paperTypeId: (specSnap.paperTypeId as number | null) ?? null,
          gsm: (specSnap.gsm as number | null) ?? null,
          finishingOptionCodes: (specSnap.finishingOptionCodes as string[]) ?? [],
          isUrgent: Boolean(row.is_urgent),
          includeDesignService: Boolean(row.include_design_service),
          customerGroupId,
          selections: (specSnap.selections as Record<string, string | number | boolean | string[]>) ?? {},
          manualPriceOverrideTotal: null,
        };

        const out = calculateDynamicPrice(calcInput, dataset);
        if (out.status !== 'calculated') {
          throw new AppError(
            `Unable to finalize price for "${product.nameEn}". Please submit a custom quotation request.`,
            422,
            'MANUAL_QUOTE_REQUIRED',
          );
        }

        if (product.requiresArtwork) requiresArtwork = true;
        productIds.push(product.id);
        categoryIds.push(product.categoryId);

        const itemSubtotal = Number((out.subtotal + out.customerChargesTotal).toFixed(2));
        const lineAfterDiscount = Math.max(0, Number((itemSubtotal - out.discountAmount).toFixed(2)));
        couponEvalItems.push({
          productId: product.id,
          categoryId: product.categoryId,
          subtotalAfterAutomaticDiscount: lineAfterDiscount,
          hasAutomaticDiscount: out.discountAmount > 0,
          isManualQuote: false,
        });

        orderItems.push({
          productId: product.id,
          productVariantId: row.product_variant_id ? Number(row.product_variant_id) : null,
          skuSnapshot: product.sku,
          productNameEn: product.nameEn,
          productNameBn: product.nameBn,
          pricingMethod: out.pricingMethod,
          pricingRuleVersion: out.ruleVersionNumber,
          quantity: Number(row.quantity),
          widthInch: row.width_inch !== null ? Number(row.width_inch) : null,
          heightInch: row.height_inch !== null ? Number(row.height_inch) : null,
          specHash: row.spec_hash,
          unitPrice: out.unitPrice,
          subtotalAmount: itemSubtotal,
          discountAmount: out.discountAmount,
          taxAmount: out.taxAmount,
          lineTotal: out.estimatedTotal,
          specSnapshot: {
            ...specSnap,
            isUrgent: Boolean(row.is_urgent),
            includeDesignService: Boolean(row.include_design_service),
            sideMode: row.side_mode,
          },
          pricingSnapshot: out.publicBreakdown,
          internalCostSnapshot: out.internalCostBreakdown as unknown as Record<string, unknown>,
          artworkRequirements: product.requiresArtwork
            ? {
                requiresArtwork: true,
                workflowChoice:
                  specSnap.artworkChoice === 'design_service' || Boolean(row.include_design_service)
                    ? 'design_service'
                    : specSnap.artworkChoice === 'artwork_reuse'
                      ? 'artwork_reuse'
                      : 'customer_upload',
                dimensionUnit: (specSnap.dimensionUnit as string) || 'in',
                finishedWidthInch:
                  (specSnap.width as number | null) ??
                  (row.width_inch !== null ? Number(row.width_inch) : null),
                finishedHeightInch:
                  (specSnap.height as number | null) ??
                  (row.height_inch !== null ? Number(row.height_inch) : null),
                pageCount: (specSnap.pageCount as number | null) ?? null,
                sideMode: row.side_mode === 'single_side' ? 'single_side' : 'double_side',
                colorModeRequirement: (specSnap.colorMode as string) || 'full_color_cmyk',
                finishingRequirements: (specSnap.finishingOptionCodes as string[]) ?? [],
                designServiceIncluded: Boolean(row.include_design_service),
                reusedSourceFileId: (specSnap.reusedSourceFileId as number | null) ?? null,
              }
            : null,
          options: [],
        });
      }

      // Coupon validation inside transaction with row lock
      let couponId: number | null = resolvedCart.cart!.coupon_id
        ? Number(resolvedCart.cart!.coupon_id)
        : null;
      let couponCodeSnapshot: string | null = null;
      let couponDiscountApplied = 0;

      if (couponId) {
        const lockedCoupon = await couponsRepository.lockById(conn, couponId);
        const customerRedemptions = lockedCoupon
          ? await couponsRepository.countCustomerRedemptions(lockedCoupon.id, customerId, conn)
          : 0;
        const evalRes = evaluateCouponEligibility({
          coupon: lockedCoupon,
          items: couponEvalItems,
          customerGroupId,
          customerRedemptionCount: customerRedemptions,
        });
        if (!evalRes.valid || !lockedCoupon) {
          throw new AppError(evalRes.messageEn, 422, evalRes.reasonCode);
        }
        couponCodeSnapshot = lockedCoupon.code;
        couponDiscountApplied = evalRes.discountAmount;
      }

      const totals = calculateCheckoutTotals({
        lines: orderItems.map((it) => ({
          subtotal: it.subtotalAmount,
          itemDiscountAmount: it.discountAmount,
          taxAmount: it.taxAmount,
          isTaxInclusive: false,
        })),
        couponDiscountAmount: couponDiscountApplied,
        deliveryCharge,
      });

      const adv = calculateRequiredAdvancePayment({
        grandTotal: totals.grandTotal,
        policies,
        productIds,
        categoryIds,
        customerGroupId,
        fallbackType: fallbackAdv.advanceType,
        fallbackValue: fallbackAdv.advanceValue,
      });

      const initialStatus = determineInitialOrderStatus({
        requiresArtwork,
        requiredAdvanceAmount: adv.requiredAdvanceAmount,
        orderSource: 'web_storefront',
      });

      const created = await ordersService.createOrderFromTransaction(conn, {
        customerId,
        customerUserId,
        createdByUserId: customerUserId,
        couponId,
        couponCodeSnapshot,
        couponDiscountApplied,
        idempotencyKey,
        orderSource: 'web_storefront',
        orderChannel: 'website',
        isGuestOrder: !params.auth,
        statusKey: initialStatus,
        subtotalAmount: totals.subtotalAmount,
        discountAmount: totals.totalDiscountAmount,
        deliveryCharge: totals.deliveryCharge,
        taxAmount: totals.taxAmount,
        totalAmount: totals.grandTotal,
        requiredAdvanceAmount: adv.requiredAdvanceAmount,
        advancePolicySnapshot: adv.policySnapshot,
        deliveryMethodId: selectedDeliveryMethod.id,
        deliveryZoneId: selectedZoneId,
        paymentMethodId: selectedPaymentMethod.id,
        customerNameSnapshot: String(customerRow.display_name || shippingSnap.recipientName),
        customerPhoneSnapshot: String(customerRow.phone || shippingSnap.recipientPhone),
        customerEmailSnapshot: customerRow.email ? String(customerRow.email) : params.body.customerEmail || null,
        billingAddressSnapshot: billingSnap,
        shippingAddressSnapshot: shippingSnap,
        customerNotes: sanitizePlainText(params.body.customerNotes, 1500),
        requiresArtwork,
        termsAcceptedAt: new Date(),
        items: orderItems,
        initialHistoryNote: `Order placed via website checkout (${selectedPaymentMethod.nameEn}, ${selectedDeliveryMethod.nameEn}).`,
      });

      if (requiresArtwork) {
        await artworkService.initializeArtworkForOrderTx(conn, {
          orderId: created.orderId,
          customerId,
          actorUserId: customerUserId,
        });
      }

      await cartRepository.clearCartItems(cartId, conn);
      await cartRepository.setCartCouponId(cartId, null, conn);

      const responsePayload = {
        orderId: created.orderId,
        orderNumber: created.orderNumber,
        trackingId: created.trackingId,
        statusKey: initialStatus,
        paymentStatus: 'unpaid',
        totalAmount: totals.grandTotal,
        requiredAdvanceAmount: adv.requiredAdvanceAmount,
        currencyCode: 'BDT',
        deliveryMethodNameEn: selectedDeliveryMethod.nameEn,
        paymentMethodNameEn: selectedPaymentMethod.nameEn,
      };

      await conn.execute(
        `UPDATE checkout_idempotency_keys
         SET status = 'completed', order_id = ?, response_json = ?
         WHERE customer_id = ? AND idempotency_key = ?`,
        [created.orderId, JSON.stringify(responsePayload), customerId, idempotencyKey],
      );

      await conn.execute(
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id,
          summary, ip_address, user_agent
        ) VALUES (?, 'ecommerce_orders', 'ORDER_PLACED_CHECKOUT', 'orders', ?, ?, ?, ?)`,
        [
          customerUserId,
          String(created.orderId),
          `Placed order ${created.orderNumber} (৳${totals.grandTotal.toFixed(2)})`,
          params.meta.ipAddress,
          params.meta.userAgent.slice(0, 500),
        ],
      ).catch(() => undefined);

      return {
        replayed: false,
        response: responsePayload,
      };
    });

    return orderResult;
  }
}

export const checkoutService = new CheckoutService();
