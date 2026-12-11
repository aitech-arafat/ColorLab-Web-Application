import crypto from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import {
  checkDatabaseReadiness,
  queryRows,
  withTransaction,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';
import { hashToken } from '../../utils/password.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { validateProductConfiguration } from '../catalog/catalog.rules.js';
import type {
  OptionInputType,
  ProductOptionDetail,
  ProductOptionRuleDetail,
  ProductQuantityPresetDetail,
  RuleAction,
  RuleOperator,
} from '../catalog/catalog.types.js';
import {
  buildCanonicalSpecHash,
  calculateCheckoutTotals,
  evaluateCouponEligibility,
} from '../checkout/checkout.calculator.js';
import { couponsRepository } from '../coupons/coupons.repository.js';
import { calculateDynamicPrice } from '../pricing/pricing.engine.js';
import { pricingRepository } from '../pricing/pricing.repository.js';
import type { PricingCalculationInput } from '../pricing/pricing.types.js';
import { cartRepository, type CartRow } from './cart.repository.js';
import type { CartItemView, CartView } from './cart.types.js';

export const CART_COOKIE_NAME = 'cl_cart';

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

function emptyCartView(cartReady: boolean): CartView {
  return {
    cartReady,
    cartUuid: null,
    itemCount: 0,
    totalUnits: 0,
    currencyCode: 'BDT',
    currencySymbol: '৳',
    coupon: null,
    subtotalAmount: 0,
    itemDiscountAmount: 0,
    couponDiscountAmount: 0,
    discountAmount: 0,
    deliveryEstimateAmount: 0,
    taxAmount: 0,
    totalAmount: 0,
    hasManualQuoteItems: false,
    hasUnavailablePricingItems: false,
    lastCalculatedAt: null,
    items: [],
  };
}

export class CartService {
  private async loadProductValidationRules(productId: number): Promise<{
    options: ProductOptionDetail[];
    optionRules: ProductOptionRuleDetail[];
    quantityPresets: ProductQuantityPresetDetail[];
    minimumQuantity: number;
    maximumQuantity: number | null;
    quantityIncrement: number;
    allowCustomQuantity: boolean;
    pricingMode: 'calculated' | 'manual_quote' | 'hybrid';
    supportsDoubleSide: boolean;
    supportsSingleSide: boolean;
    requiresArtwork: boolean;
  }> {
    const [prodRows, optionRows, ruleRows, presetRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT p.id, p.minimum_quantity, p.maximum_quantity, p.quantity_increment,
                p.allow_custom_quantity, p.pricing_mode, p.supports_double_side,
                p.supports_single_side, p.requires_artwork
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.id = ? AND p.status = 'active' AND p.deleted_at IS NULL
           AND c.is_active = 1 AND c.deleted_at IS NULL
         LIMIT 1`,
        [productId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT po.id AS option_id, po.option_code, po.name_en AS option_name_en, po.name_bn AS option_name_bn,
                po.input_type, po.is_required, po.is_active, po.is_customer_visible, po.is_internal_only,
                po.default_value, po.min_value, po.max_value, po.help_text_en, po.help_text_bn,
                po.validation_rules_json, po.sort_order AS option_sort,
                ov.id AS value_id, ov.value_code, ov.label_en, ov.label_bn, ov.is_default,
                ov.is_active AS val_is_active, ov.sort_order AS val_sort
         FROM product_options po
         LEFT JOIN option_values ov ON ov.product_option_id = po.id AND ov.is_active = 1
         WHERE po.product_id = ? AND po.is_active = 1
         ORDER BY po.sort_order ASC, po.id ASC, ov.sort_order ASC, ov.id ASC`,
        [productId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM product_option_rules WHERE product_id = ? AND is_active = 1 ORDER BY sort_order ASC`,
        [productId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM product_quantity_presets WHERE product_id = ? AND is_active = 1 ORDER BY sort_order ASC`,
        [productId],
      ),
    ]);

    const pRow = prodRows[0];
    if (!pRow) {
      throw new AppError('Selected product is not available for purchase.', 404, 'PRODUCT_NOT_FOUND');
    }

    const optionsMap = new Map<string, ProductOptionDetail>();
    for (const row of optionRows) {
      const optId = String(row.option_id);
      let existing = optionsMap.get(optId);
      if (!existing) {
        existing = {
          id: Number(row.option_id),
          optionCode: String(row.option_code),
          nameEn: String(row.option_name_en),
          nameBn: String(row.option_name_bn),
          inputType: row.input_type as OptionInputType,
          isRequired: Boolean(row.is_required),
          isActive: Boolean(row.is_active),
          isCustomerVisible: Boolean(row.is_customer_visible),
          isInternalOnly: Boolean(row.is_internal_only),
          defaultValue: row.default_value ? String(row.default_value) : null,
          minValue: row.min_value !== null && row.min_value !== undefined ? Number(row.min_value) : null,
          maxValue: row.max_value !== null && row.max_value !== undefined ? Number(row.max_value) : null,
          helpTextEn: row.help_text_en ? String(row.help_text_en) : null,
          helpTextBn: row.help_text_bn ? String(row.help_text_bn) : null,
          validationRules: parseJsonSafe<Record<string, unknown> | null>(row.validation_rules_json, null),
          sortOrder: Number(row.option_sort ?? 0),
          values: [],
        };
        optionsMap.set(optId, existing);
      }
      if (row.value_id && row.value_code) {
        existing.values.push({
          id: Number(row.value_id),
          valueCode: String(row.value_code),
          labelEn: String(row.label_en ?? row.value_code),
          labelBn: String(row.label_bn ?? row.label_en ?? row.value_code),
          isDefault: Boolean(row.is_default),
          isActive: Boolean(row.val_is_active ?? 1),
          sortOrder: Number(row.val_sort ?? 0),
          pricingFactorCode: null,
          paperTypeId: null,
          finishingOptionId: null,
          metadata: null,
        });
      }
    }

    return {
      options: Array.from(optionsMap.values()),
      optionRules: ruleRows.map((rule) => ({
        id: Number(rule.id),
        sourceOptionCode: String(rule.source_option_code),
        operator: rule.operator as RuleOperator,
        triggerValues: parseJsonSafe<string[]>(rule.trigger_values_json, []),
        targetOptionCode: String(rule.target_option_code),
        ruleAction: rule.rule_action as RuleAction,
        allowedValues: parseJsonSafe<string[] | null>(rule.allowed_values_json, null),
        errorMessageEn: rule.error_message_en ? String(rule.error_message_en) : null,
        errorMessageBn: rule.error_message_bn ? String(rule.error_message_bn) : null,
        isActive: Boolean(rule.is_active),
        sortOrder: Number(rule.sort_order ?? 0),
      })),
      quantityPresets: presetRows.map((p) => ({
        id: Number(p.id),
        quantityValue: Number(p.quantity_value),
        labelEn: p.label_en ? String(p.label_en) : null,
        labelBn: p.label_bn ? String(p.label_bn) : null,
        isDefault: Boolean(p.is_default),
        sortOrder: Number(p.sort_order ?? 0),
        isActive: Boolean(p.is_active),
      })),
      minimumQuantity: Number(pRow.minimum_quantity ?? 1),
      maximumQuantity: pRow.maximum_quantity !== null ? Number(pRow.maximum_quantity) : null,
      quantityIncrement: Number(pRow.quantity_increment ?? 1),
      allowCustomQuantity: Boolean(pRow.allow_custom_quantity ?? 1),
      pricingMode: pRow.pricing_mode,
      supportsDoubleSide: Boolean(pRow.supports_double_side),
      supportsSingleSide: Boolean(pRow.supports_single_side),
      requiresArtwork: Boolean(pRow.requires_artwork),
    };
  }

  async resolveContextCart(params: {
    auth?: AuthContextData;
    guestCookieRaw?: string;
    createIfMissing?: boolean;
  }): Promise<{
    cart: CartRow | null;
    customerId: number | null;
    customerGroupId: number | null;
    newGuestCookieRaw: string | null;
    shouldClearGuestCookie: boolean;
  }> {
    let customerId: number | null = null;
    let customerGroupId: number | null = null;
    if (params.auth) {
      const cust = await cartRepository.ensureCustomerForUser(params.auth.user.id);
      customerId = Number(cust.id);
      customerGroupId = cust.customer_group_id ? Number(cust.customer_group_id) : null;
    }

    const guestHash =
      params.guestCookieRaw && params.guestCookieRaw.length >= 24
        ? hashToken(params.guestCookieRaw)
        : null;

    if (customerId !== null) {
      if (guestHash) {
        await this.mergeGuestCartIntoCustomerCart(guestHash, customerId, customerGroupId);
      }
      let cart = await cartRepository.findCartByCustomerId(customerId);
      if (!cart && params.createIfMissing) {
        cart = await cartRepository.createCart({ customerId, guestTokenHash: null });
      }
      return {
        cart,
        customerId,
        customerGroupId,
        newGuestCookieRaw: null,
        shouldClearGuestCookie: Boolean(guestHash),
      };
    }

    if (guestHash) {
      const existing = await cartRepository.findCartByGuestTokenHash(guestHash);
      if (existing) {
        return {
          cart: existing,
          customerId: null,
          customerGroupId: null,
          newGuestCookieRaw: null,
          shouldClearGuestCookie: false,
        };
      }
    }

    if (!params.createIfMissing) {
      return {
        cart: null,
        customerId: null,
        customerGroupId: null,
        newGuestCookieRaw: null,
        shouldClearGuestCookie: false,
      };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const created = await cartRepository.createCart({
      customerId: null,
      guestTokenHash: hashToken(rawToken),
    });

    return {
      cart: created,
      customerId: null,
      customerGroupId: null,
      newGuestCookieRaw: rawToken,
      shouldClearGuestCookie: false,
    };
  }

  async mergeGuestCartIntoCustomerCart(
    guestTokenHash: string,
    customerId: number,
    customerGroupId: number | null,
  ): Promise<void> {
    const guestCart = await cartRepository.findCartByGuestTokenHash(guestTokenHash);
    if (!guestCart) return;

    await withTransaction(async (conn) => {
      const guestCartId = Number(guestCart.id);
      const guestItems = await cartRepository.listCartItems(guestCartId, conn);

      let customerCart = await cartRepository.findCartByCustomerId(customerId, conn);
      if (!customerCart) {
        customerCart = await cartRepository.createCart({ customerId, guestTokenHash: null }, conn);
      }
      const customerCartId = Number(customerCart.id);

      for (const gItem of guestItems) {
        const existingMatch = await cartRepository.findCartItemByHash(
          customerCartId,
          Number(gItem.product_id),
          gItem.spec_hash,
          conn,
        );

        if (existingMatch) {
          const mergedQty = Number(existingMatch.quantity) + Number(gItem.quantity);
          await cartRepository.upsertCartItem(
            {
              id: Number(existingMatch.id),
              cartId: customerCartId,
              productId: Number(existingMatch.product_id),
              productVariantId: existingMatch.product_variant_id
                ? Number(existingMatch.product_variant_id)
                : null,
              quantity: mergedQty,
              widthInch: existingMatch.width_inch !== null ? Number(existingMatch.width_inch) : null,
              heightInch: existingMatch.height_inch !== null ? Number(existingMatch.height_inch) : null,
              specHash: existingMatch.spec_hash,
              pricingMethod: existingMatch.pricing_method,
              pricingRuleVersion: existingMatch.pricing_rule_version,
              specSnapshotJson: JSON.stringify(parseJsonSafe(existingMatch.spec_snapshot_json, {})),
              pricingSnapshotJson: JSON.stringify(parseJsonSafe(existingMatch.pricing_snapshot_json, {})),
              unitPrice: Number(existingMatch.unit_price),
              discountAmount: Number(existingMatch.discount_amount),
              taxAmount: Number(existingMatch.tax_amount),
              lineTotal: Number(existingMatch.line_total),
              isManualQuote: Boolean(existingMatch.is_manual_quote),
              pricingStatus: existingMatch.pricing_status,
              priceValidUntil: existingMatch.price_valid_until
                ? new Date(existingMatch.price_valid_until).toISOString()
                : null,
              isUrgent: Boolean(existingMatch.is_urgent),
              includeDesignService: Boolean(existingMatch.include_design_service),
              sideMode: existingMatch.side_mode,
              pricingSnapshotUuid: existingMatch.pricing_snapshot_uuid,
              notes: existingMatch.notes,
            },
            conn,
          );
        } else {
          await cartRepository.upsertCartItem(
            {
              cartId: customerCartId,
              productId: Number(gItem.product_id),
              productVariantId: gItem.product_variant_id ? Number(gItem.product_variant_id) : null,
              quantity: Number(gItem.quantity),
              widthInch: gItem.width_inch !== null ? Number(gItem.width_inch) : null,
              heightInch: gItem.height_inch !== null ? Number(gItem.height_inch) : null,
              specHash: gItem.spec_hash,
              pricingMethod: gItem.pricing_method,
              pricingRuleVersion: gItem.pricing_rule_version,
              specSnapshotJson: JSON.stringify(parseJsonSafe(gItem.spec_snapshot_json, {})),
              pricingSnapshotJson: JSON.stringify(parseJsonSafe(gItem.pricing_snapshot_json, {})),
              unitPrice: Number(gItem.unit_price),
              discountAmount: Number(gItem.discount_amount),
              taxAmount: Number(gItem.tax_amount),
              lineTotal: Number(gItem.line_total),
              isManualQuote: Boolean(gItem.is_manual_quote),
              pricingStatus: gItem.pricing_status,
              priceValidUntil: gItem.price_valid_until
                ? new Date(gItem.price_valid_until).toISOString()
                : null,
              isUrgent: Boolean(gItem.is_urgent),
              includeDesignService: Boolean(gItem.include_design_service),
              sideMode: gItem.side_mode,
              pricingSnapshotUuid: gItem.pricing_snapshot_uuid,
              notes: gItem.notes,
            },
            conn,
          );
        }
      }

      if (!customerCart.coupon_id && guestCart.coupon_id) {
        await cartRepository.setCartCouponId(customerCartId, Number(guestCart.coupon_id), conn);
      }

      await cartRepository.deleteCart(guestCartId, conn);
    });

    const refreshed = await cartRepository.findCartByCustomerId(customerId);
    if (refreshed) {
      await this.recalculateAndHydrateCart(refreshed, customerId, customerGroupId);
    }
  }

  async recalculateAndHydrateCart(
    cart: CartRow,
    customerId: number | null,
    customerGroupId: number | null,
  ): Promise<CartView> {
    const rawItems = await cartRepository.listCartItems(Number(cart.id));
    if (rawItems.length === 0) {
      await cartRepository.updateCartSummary(Number(cart.id), {
        couponId: null,
        subtotalAmount: 0,
        discountAmount: 0,
        discountDetailsJson: null,
        deliveryEstimateAmount: 0,
        taxAmount: 0,
        totalAmount: 0,
      });
      return {
        ...emptyCartView(true),
        cartUuid: cart.cart_uuid,
      };
    }

    const dataset = await pricingRepository.loadEngineDataset();
    const hydratedItems: CartItemView[] = [];
    const totalLines: {
      subtotal: number;
      itemDiscountAmount: number;
      taxAmount: number;
      isTaxInclusive: boolean;
    }[] = [];
    const couponEvalItems: {
      productId: number;
      categoryId: number;
      subtotalAfterAutomaticDiscount: number;
      hasAutomaticDiscount: boolean;
      isManualQuote: boolean;
    }[] = [];

    for (const row of rawItems) {
      const specSnap = parseJsonSafe<CartItemView['specSnapshot']>(row.spec_snapshot_json, {
        selections: {},
        normalizedSummary: [],
        width: row.width_inch !== null ? Number(row.width_inch) : null,
        height: row.height_inch !== null ? Number(row.height_inch) : null,
        dimensionUnit: 'in',
        pageCount: null,
        colorMode: 'full_color_cmyk',
        paperTypeId: null,
        gsm: null,
        finishingOptionCodes: [],
      });

      const productForPricing = await pricingRepository.getProductForPricing({
        id: Number(row.product_id),
        includeInactive: false,
      });

      let unitPrice = Number(row.unit_price);
      let lineSubtotal = Number(row.line_total);
      let itemDiscount = Number(row.discount_amount);
      let taxAmount = Number(row.tax_amount);
      let isTaxInclusive = false;
      let pricingMethod = row.pricing_method;
      let ruleVersion = row.pricing_rule_version;
      let pricingStatus = row.pricing_status as CartItemView['pricingStatus'];
      let isManualQuote = Boolean(row.is_manual_quote);
      let priceValidUntil = row.price_valid_until
        ? new Date(row.price_valid_until).toISOString()
        : null;
      let breakdown = parseJsonSafe<CartItemView['pricingBreakdown']>(
        row.pricing_snapshot_json,
        [],
      );
      let priceChangedSinceAdded = false;

      if (productForPricing) {
        const calcInput: PricingCalculationInput = {
          product: productForPricing,
          quantity: Number(row.quantity),
          width: specSnap.width,
          height: specSnap.height,
          dimensionUnit: (specSnap.dimensionUnit as PricingCalculationInput['dimensionUnit']) || 'in',
          pageCount: specSnap.pageCount,
          sideMode: row.side_mode === 'single_side' ? 'single_side' : 'double_side',
          colorMode: (specSnap.colorMode as PricingCalculationInput['colorMode']) || 'full_color_cmyk',
          paperTypeId: specSnap.paperTypeId,
          gsm: specSnap.gsm,
          finishingOptionCodes: specSnap.finishingOptionCodes ?? [],
          isUrgent: Boolean(row.is_urgent),
          includeDesignService: Boolean(row.include_design_service),
          customerGroupId,
          selections: specSnap.selections ?? {},
          manualPriceOverrideTotal: null,
        };
        const out = calculateDynamicPrice(calcInput, dataset);
        if (out.status === 'calculated') {
          if (Math.abs(out.estimatedTotal - Number(row.line_total)) >= 0.01) {
            priceChangedSinceAdded = true;
          }
          unitPrice = out.unitPrice;
          lineSubtotal = Number((out.subtotal + out.customerChargesTotal).toFixed(2));
          itemDiscount = out.discountAmount;
          taxAmount = out.taxAmount;
          isTaxInclusive = out.isTaxInclusive;
          pricingMethod = out.pricingMethod;
          ruleVersion = out.ruleVersionNumber;
          pricingStatus = out.status;
          isManualQuote = false;
          priceValidUntil = out.priceValidUntil;
          breakdown = out.publicBreakdown;

          await cartRepository.upsertCartItem({
            id: Number(row.id),
            cartId: Number(cart.id),
            productId: Number(row.product_id),
            productVariantId: row.product_variant_id ? Number(row.product_variant_id) : null,
            quantity: Number(row.quantity),
            widthInch: row.width_inch !== null ? Number(row.width_inch) : null,
            heightInch: row.height_inch !== null ? Number(row.height_inch) : null,
            specHash: row.spec_hash,
            pricingMethod,
            pricingRuleVersion: ruleVersion,
            specSnapshotJson: JSON.stringify(specSnap),
            pricingSnapshotJson: JSON.stringify(breakdown),
            unitPrice,
            discountAmount: itemDiscount,
            taxAmount,
            lineTotal: out.estimatedTotal,
            isManualQuote: false,
            pricingStatus: out.status,
            priceValidUntil,
            isUrgent: Boolean(row.is_urgent),
            includeDesignService: Boolean(row.include_design_service),
            sideMode: row.side_mode,
            pricingSnapshotUuid: row.pricing_snapshot_uuid,
            notes: row.notes,
          });
        } else {
          pricingStatus = out.status;
          isManualQuote = out.status === 'manual_quote_required';
        }
      } else {
        pricingStatus = 'pricing_unavailable';
      }

      totalLines.push({
        subtotal: lineSubtotal,
        itemDiscountAmount: itemDiscount,
        taxAmount,
        isTaxInclusive,
      });

      const afterItemDiscount = Math.max(0, Number((lineSubtotal - itemDiscount).toFixed(2)));
      couponEvalItems.push({
        productId: Number(row.product_id),
        categoryId: Number(row.category_id),
        subtotalAfterAutomaticDiscount: afterItemDiscount,
        hasAutomaticDiscount: itemDiscount > 0,
        isManualQuote,
      });

      hydratedItems.push({
        id: Number(row.id),
        cartId: Number(cart.id),
        productId: Number(row.product_id),
        productSlug: row.product_slug,
        productSku: row.product_sku,
        productNameEn: row.product_name_en,
        productNameBn: row.product_name_bn,
        categoryId: Number(row.category_id),
        categoryNameEn: row.category_name_en,
        categoryNameBn: row.category_name_bn,
        primaryImagePath: row.primary_image_path,
        productVariantId: row.product_variant_id ? Number(row.product_variant_id) : null,
        quantity: Number(row.quantity),
        widthInch: row.width_inch !== null ? Number(row.width_inch) : null,
        heightInch: row.height_inch !== null ? Number(row.height_inch) : null,
        sideMode: row.side_mode === 'single_side' ? 'single_side' : 'double_side',
        isUrgent: Boolean(row.is_urgent),
        includeDesignService: Boolean(row.include_design_service),
        requiresArtwork: Boolean(row.requires_artwork),
        pricingMethod,
        pricingRuleVersion: ruleVersion,
        pricingStatus,
        isManualQuote,
        unitPrice,
        discountAmount: itemDiscount,
        taxAmount,
        lineTotal: Number((lineSubtotal - itemDiscount + (isTaxInclusive ? 0 : taxAmount)).toFixed(2)),
        priceValidUntil,
        notes: row.notes,
        specSnapshot: specSnap,
        pricingBreakdown: Array.isArray(breakdown) ? breakdown : [],
        ...(priceChangedSinceAdded ? { priceChangedSinceAdded } : {}),
      });
    }

    let couponInfo: CartView['coupon'] = null;
    let couponDiscountAmount = 0;
    let activeCouponId: number | null = cart.coupon_id ? Number(cart.coupon_id) : null;

    if (activeCouponId) {
      const cRows = await queryRows<RowDataPacket[]>(`SELECT code FROM coupons WHERE id = ? LIMIT 1`, [
        activeCouponId,
      ]);
      const code = cRows[0]?.code ? String(cRows[0].code) : null;
      const candidate = code ? await couponsRepository.findByCode(code) : null;
      const customerRedemptionCount = candidate
        ? await couponsRepository.countCustomerRedemptions(candidate.id, customerId)
        : 0;
      const evalRes = evaluateCouponEligibility({
        coupon: candidate,
        items: couponEvalItems,
        customerGroupId,
        customerRedemptionCount,
      });

      if (evalRes.valid && candidate) {
        couponInfo = {
          id: candidate.id,
          code: candidate.code,
          description: candidate.description,
          discountAmount: evalRes.discountAmount,
        };
        couponDiscountAmount = evalRes.discountAmount;
      } else {
        activeCouponId = null;
      }
    }

    const totals = calculateCheckoutTotals({
      lines: totalLines,
      couponDiscountAmount,
      deliveryCharge: 0,
    });

    await cartRepository.updateCartSummary(Number(cart.id), {
      couponId: activeCouponId,
      subtotalAmount: totals.subtotalAmount,
      discountAmount: totals.totalDiscountAmount,
      discountDetailsJson: JSON.stringify({
        itemDiscountAmount: totals.itemDiscountAmount,
        couponDiscountAmount: totals.couponDiscountAmount,
        couponCode: couponInfo?.code ?? null,
      }),
      deliveryEstimateAmount: 0,
      taxAmount: totals.taxAmount,
      totalAmount: totals.grandTotal,
    });

    return {
      cartReady: true,
      cartUuid: cart.cart_uuid,
      itemCount: hydratedItems.length,
      totalUnits: hydratedItems.reduce((sum, item) => sum + item.quantity, 0),
      currencyCode: 'BDT',
      currencySymbol: '৳',
      coupon: couponInfo,
      subtotalAmount: totals.subtotalAmount,
      itemDiscountAmount: totals.itemDiscountAmount,
      couponDiscountAmount: totals.couponDiscountAmount,
      discountAmount: totals.totalDiscountAmount,
      deliveryEstimateAmount: totals.deliveryCharge,
      taxAmount: totals.taxAmount,
      totalAmount: totals.grandTotal,
      hasManualQuoteItems: hydratedItems.some((i) => i.isManualQuote),
      hasUnavailablePricingItems: hydratedItems.some((i) => i.pricingStatus !== 'calculated'),
      lastCalculatedAt: new Date().toISOString(),
      items: hydratedItems,
    };
  }

  async getCart(params: { auth?: AuthContextData; guestCookieRaw?: string }): Promise<{
    cart: CartView;
    newGuestCookieRaw: string | null;
    shouldClearGuestCookie: boolean;
  }> {
    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);
    if (readiness.status !== 'ready') {
      return {
        cart: emptyCartView(false),
        newGuestCookieRaw: null,
        shouldClearGuestCookie: false,
      };
    }

    const resolved = await this.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: false,
    });
    if (!resolved.cart) {
      return {
        cart: emptyCartView(true),
        newGuestCookieRaw: resolved.newGuestCookieRaw,
        shouldClearGuestCookie: resolved.shouldClearGuestCookie,
      };
    }

    const cartView = await this.recalculateAndHydrateCart(
      resolved.cart,
      resolved.customerId,
      resolved.customerGroupId,
    );
    return {
      cart: cartView,
      newGuestCookieRaw: resolved.newGuestCookieRaw,
      shouldClearGuestCookie: resolved.shouldClearGuestCookie,
    };
  }

  async addItem(params: {
    auth?: AuthContextData;
    guestCookieRaw?: string;
    body: {
      productSlug?: string;
      productId?: number;
      productVariantId?: number | null;
      quantity: number;
      width?: number | null;
      height?: number | null;
      dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
      pageCount?: number | null;
      sideMode?: 'single_side' | 'double_side';
      colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
      paperTypeId?: number | null;
      gsm?: number | null;
      coverPaperTypeId?: number | null;
      coverGsm?: number | null;
      finishingOptionIds?: number[];
      finishingOptionCodes?: string[];
      isUrgent?: boolean;
      includeDesignService?: boolean;
      artworkChoice?: 'customer_upload' | 'design_service' | 'submit_after_order' | 'artwork_reuse';
      tempUploadUuids?: string[];
      designBriefNotes?: string | null;
      reusedSourceFileId?: number | null;
      selections?: Record<string, string | number | boolean | string[]>;
      notes?: string | null;
    };
  }): Promise<{
    cart: CartView;
    newGuestCookieRaw: string | null;
    shouldClearGuestCookie: boolean;
  }> {
    const product = await pricingRepository.getProductForPricing({
      id: params.body.productId,
      slug: params.body.productSlug,
      includeInactive: false,
    });
    if (!product) {
      throw new AppError('Product not found or is not published.', 404, 'PRODUCT_NOT_FOUND');
    }

    const productMeta = await this.loadProductValidationRules(product.id);
    if (productMeta.pricingMode === 'manual_quote') {
      throw new AppError(
        'This custom product requires an official quotation before ordering. Please submit a quote request.',
        422,
        'MANUAL_QUOTE_REQUIRED',
      );
    }

    const configValidation = validateProductConfiguration(
      {
        minimumQuantity: productMeta.minimumQuantity,
        maximumQuantity: productMeta.maximumQuantity,
        quantityIncrement: productMeta.quantityIncrement,
        allowCustomQuantity: productMeta.allowCustomQuantity,
        quantityPresets: productMeta.quantityPresets,
        options: productMeta.options,
        optionRules: productMeta.optionRules,
      },
      {
        quantity: params.body.quantity,
        selections: params.body.selections ?? {},
      },
    );

    if (!configValidation.valid) {
      throw new AppError(
        configValidation.errors.map((e) => e.messageEn).join(' '),
        422,
        'INVALID_PRODUCT_CONFIGURATION',
      );
    }

    const resolved = await this.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: true,
    });
    const cart = resolved.cart!;
    const cartId = Number(cart.id);

    const normalizedSelections: Record<string, string | number | boolean | string[]> = {};
    for (const entry of configValidation.normalizedSpecSummary) {
      normalizedSelections[entry.optionCode] = entry.rawValue;
    }
    for (const [k, v] of Object.entries(params.body.selections ?? {})) {
      if (v !== undefined && v !== null && !(k in normalizedSelections)) {
        normalizedSelections[k] = v;
      }
    }

    const specHash = buildCanonicalSpecHash({
      productId: product.id,
      productVariantId: params.body.productVariantId ?? null,
      width: params.body.width ?? null,
      height: params.body.height ?? null,
      dimensionUnit: params.body.dimensionUnit ?? 'in',
      pageCount: params.body.pageCount ?? null,
      sideMode: params.body.sideMode ?? 'double_side',
      colorMode: params.body.colorMode ?? 'full_color_cmyk',
      paperTypeId: params.body.paperTypeId ?? null,
      gsm: params.body.gsm ?? null,
      coverPaperTypeId: params.body.coverPaperTypeId ?? null,
      coverGsm: params.body.coverGsm ?? null,
      finishingOptionIds: params.body.finishingOptionIds ?? [],
      finishingOptionCodes: params.body.finishingOptionCodes ?? [],
      isUrgent: Boolean(params.body.isUrgent),
      includeDesignService: Boolean(params.body.includeDesignService),
      selections: normalizedSelections,
    });

    const existingSameSpec = await cartRepository.findCartItemByHash(cartId, product.id, specHash);
    const targetQuantity = existingSameSpec
      ? Number(existingSameSpec.quantity) + params.body.quantity
      : params.body.quantity;

    if (productMeta.maximumQuantity && targetQuantity > productMeta.maximumQuantity) {
      throw new AppError(
        `Combined quantity (${targetQuantity}) exceeds maximum allowed (${productMeta.maximumQuantity}).`,
        422,
        'QUANTITY_LIMIT_EXCEEDED',
      );
    }

    const dataset = await pricingRepository.loadEngineDataset();
    const pricingOut = calculateDynamicPrice(
      {
        product,
        quantity: targetQuantity,
        width: params.body.width,
        height: params.body.height,
        dimensionUnit: params.body.dimensionUnit,
        pageCount: params.body.pageCount,
        sideMode: params.body.sideMode,
        colorMode: params.body.colorMode,
        paperTypeId: params.body.paperTypeId,
        gsm: params.body.gsm,
        coverPaperTypeId: params.body.coverPaperTypeId,
        coverGsm: params.body.coverGsm,
        finishingOptionIds: params.body.finishingOptionIds,
        finishingOptionCodes: params.body.finishingOptionCodes,
        isUrgent: params.body.isUrgent,
        includeDesignService: params.body.includeDesignService,
        customerGroupId: resolved.customerGroupId,
        selections: normalizedSelections,
        manualPriceOverrideTotal: null,
      },
      dataset,
    );

    if (pricingOut.status !== 'calculated') {
      throw new AppError(
        pricingOut.reasonMessageEn ||
          'Dynamic pricing could not finalize this specification. Please submit a custom quote request.',
        422,
        pricingOut.status === 'manual_quote_required' ? 'MANUAL_QUOTE_REQUIRED' : 'PRICING_UNAVAILABLE',
      );
    }

    const existingSpec = existingSameSpec
      ? parseJsonSafe<CartItemView['specSnapshot']>(existingSameSpec.spec_snapshot_json, {
          selections: {},
          normalizedSummary: [],
          width: null,
          height: null,
          dimensionUnit: 'in',
          pageCount: null,
          colorMode: 'full_color_cmyk',
          paperTypeId: null,
          gsm: null,
          finishingOptionCodes: [],
        })
      : null;

    const mergedTempUuids = Array.from(
      new Set([...(existingSpec?.tempUploadUuids ?? []), ...(params.body.tempUploadUuids ?? [])]),
    );

    const specSnapshot = {
      selections: normalizedSelections,
      normalizedSummary: configValidation.normalizedSpecSummary,
      width: params.body.width ?? null,
      height: params.body.height ?? null,
      dimensionUnit: params.body.dimensionUnit ?? 'in',
      pageCount: params.body.pageCount ?? null,
      colorMode: params.body.colorMode ?? 'full_color_cmyk',
      paperTypeId: params.body.paperTypeId ?? null,
      gsm: params.body.gsm ?? null,
      finishingOptionCodes: params.body.finishingOptionCodes ?? [],
      artworkChoice:
        params.body.artworkChoice ??
        existingSpec?.artworkChoice ??
        (params.body.includeDesignService ? 'design_service' : 'submit_after_order'),
      ...(mergedTempUuids.length > 0 ? { tempUploadUuids: mergedTempUuids } : {}),
      ...(params.body.designBriefNotes !== undefined
        ? { designBriefNotes: sanitizePlainText(params.body.designBriefNotes, 1500) }
        : existingSpec?.designBriefNotes
          ? { designBriefNotes: existingSpec.designBriefNotes }
          : {}),
      ...(params.body.reusedSourceFileId !== undefined
        ? { reusedSourceFileId: params.body.reusedSourceFileId }
        : existingSpec?.reusedSourceFileId
          ? { reusedSourceFileId: existingSpec.reusedSourceFileId }
          : {}),
    };

    await cartRepository.upsertCartItem({
      ...(existingSameSpec ? { id: Number(existingSameSpec.id) } : {}),
      cartId,
      productId: product.id,
      productVariantId: params.body.productVariantId ?? null,
      quantity: targetQuantity,
      widthInch: params.body.width ?? null,
      heightInch: params.body.height ?? null,
      specHash,
      pricingMethod: pricingOut.pricingMethod,
      pricingRuleVersion: pricingOut.ruleVersionNumber,
      specSnapshotJson: JSON.stringify(specSnapshot),
      pricingSnapshotJson: JSON.stringify(pricingOut.publicBreakdown),
      unitPrice: pricingOut.unitPrice,
      discountAmount: pricingOut.discountAmount,
      taxAmount: pricingOut.taxAmount,
      lineTotal: pricingOut.estimatedTotal,
      isManualQuote: false,
      pricingStatus: pricingOut.status,
      priceValidUntil: pricingOut.priceValidUntil,
      isUrgent: Boolean(params.body.isUrgent),
      includeDesignService: Boolean(params.body.includeDesignService),
      sideMode: params.body.sideMode ?? 'double_side',
      pricingSnapshotUuid: null,
      notes: sanitizePlainText(params.body.notes, 500),
    });

    const refreshedCart = await this.recalculateAndHydrateCart(
      cart,
      resolved.customerId,
      resolved.customerGroupId,
    );

    return {
      cart: refreshedCart,
      newGuestCookieRaw: resolved.newGuestCookieRaw,
      shouldClearGuestCookie: resolved.shouldClearGuestCookie,
    };
  }

  async updateItem(params: {
    auth?: AuthContextData;
    guestCookieRaw?: string;
    itemId: number;
    body: {
      quantity?: number;
      width?: number | null;
      height?: number | null;
      dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
      pageCount?: number | null;
      sideMode?: 'single_side' | 'double_side';
      colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
      paperTypeId?: number | null;
      gsm?: number | null;
      finishingOptionCodes?: string[];
      isUrgent?: boolean;
      includeDesignService?: boolean;
      artworkChoice?: 'customer_upload' | 'design_service' | 'submit_after_order' | 'artwork_reuse';
      tempUploadUuids?: string[];
      designBriefNotes?: string | null;
      reusedSourceFileId?: number | null;
      selections?: Record<string, string | number | boolean | string[]>;
      notes?: string | null;
    };
  }) {
    const resolved = await this.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: false,
    });
    if (!resolved.cart) {
      throw new AppError('Shopping cart not found.', 404, 'CART_NOT_FOUND');
    }

    const cartId = Number(resolved.cart.id);
    const existing = await cartRepository.findCartItemById(params.itemId, cartId);
    if (!existing) {
      throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
    }

    const prevSpec = parseJsonSafe<CartItemView['specSnapshot']>(existing.spec_snapshot_json, {
      selections: {},
      normalizedSummary: [],
      width: existing.width_inch !== null ? Number(existing.width_inch) : null,
      height: existing.height_inch !== null ? Number(existing.height_inch) : null,
      dimensionUnit: 'in',
      pageCount: null,
      colorMode: 'full_color_cmyk',
      paperTypeId: null,
      gsm: null,
      finishingOptionCodes: [],
    });

    const nextQuantity = params.body.quantity ?? Number(existing.quantity);
    const nextWidth = params.body.width !== undefined ? params.body.width : prevSpec.width;
    const nextHeight = params.body.height !== undefined ? params.body.height : prevSpec.height;
    const nextUnit =
      params.body.dimensionUnit ?? (prevSpec.dimensionUnit as 'mm' | 'cm' | 'in' | 'ft' | 'm') ?? 'in';
    const nextSide =
      params.body.sideMode ?? (existing.side_mode === 'single_side' ? 'single_side' : 'double_side');
    const nextColor =
      params.body.colorMode ??
      (prevSpec.colorMode as 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk') ??
      'full_color_cmyk';
    const nextPaperId =
      params.body.paperTypeId !== undefined ? params.body.paperTypeId : prevSpec.paperTypeId;
    const nextGsm = params.body.gsm !== undefined ? params.body.gsm : prevSpec.gsm;
    const nextFinishCodes =
      params.body.finishingOptionCodes !== undefined
        ? params.body.finishingOptionCodes
        : prevSpec.finishingOptionCodes ?? [];
    const nextUrgent =
      params.body.isUrgent !== undefined ? params.body.isUrgent : Boolean(existing.is_urgent);
    const nextDesign =
      params.body.includeDesignService !== undefined
        ? params.body.includeDesignService
        : Boolean(existing.include_design_service);
    const nextSelections = params.body.selections ?? prevSpec.selections ?? {};

    const product = await pricingRepository.getProductForPricing({
      id: Number(existing.product_id),
      includeInactive: false,
    });
    if (!product) {
      throw new AppError('Product is no longer available.', 404, 'PRODUCT_NOT_FOUND');
    }

    const productMeta = await this.loadProductValidationRules(product.id);
    const validation = validateProductConfiguration(
      {
        minimumQuantity: productMeta.minimumQuantity,
        maximumQuantity: productMeta.maximumQuantity,
        quantityIncrement: productMeta.quantityIncrement,
        allowCustomQuantity: productMeta.allowCustomQuantity,
        quantityPresets: productMeta.quantityPresets,
        options: productMeta.options,
        optionRules: productMeta.optionRules,
      },
      { quantity: nextQuantity, selections: nextSelections },
    );
    if (!validation.valid) {
      throw new AppError(
        validation.errors.map((e) => e.messageEn).join(' '),
        422,
        'INVALID_PRODUCT_CONFIGURATION',
      );
    }

    const normalizedSelections: Record<string, string | number | boolean | string[]> = {};
    for (const entry of validation.normalizedSpecSummary) {
      normalizedSelections[entry.optionCode] = entry.rawValue;
    }
    for (const [k, v] of Object.entries(nextSelections)) {
      if (v !== undefined && v !== null && !(k in normalizedSelections)) {
        normalizedSelections[k] = v;
      }
    }

    const dataset = await pricingRepository.loadEngineDataset();
    const pricingOut = calculateDynamicPrice(
      {
        product,
        quantity: nextQuantity,
        width: nextWidth,
        height: nextHeight,
        dimensionUnit: nextUnit,
        pageCount: params.body.pageCount ?? prevSpec.pageCount,
        sideMode: nextSide,
        colorMode: nextColor,
        paperTypeId: nextPaperId,
        gsm: nextGsm,
        finishingOptionCodes: nextFinishCodes,
        isUrgent: nextUrgent,
        includeDesignService: nextDesign,
        customerGroupId: resolved.customerGroupId,
        selections: normalizedSelections,
        manualPriceOverrideTotal: null,
      },
      dataset,
    );

    if (pricingOut.status !== 'calculated') {
      throw new AppError(
        pricingOut.reasonMessageEn || 'Could not calculate updated configuration.',
        422,
        'PRICING_UNAVAILABLE',
      );
    }

    const specHash = buildCanonicalSpecHash({
      productId: product.id,
      productVariantId: existing.product_variant_id ? Number(existing.product_variant_id) : null,
      width: nextWidth,
      height: nextHeight,
      dimensionUnit: nextUnit,
      pageCount: params.body.pageCount ?? prevSpec.pageCount,
      sideMode: nextSide,
      colorMode: nextColor,
      paperTypeId: nextPaperId,
      gsm: nextGsm,
      finishingOptionCodes: nextFinishCodes,
      isUrgent: nextUrgent,
      includeDesignService: nextDesign,
      selections: normalizedSelections,
    });

    await cartRepository.upsertCartItem({
      id: Number(existing.id),
      cartId,
      productId: product.id,
      productVariantId: existing.product_variant_id ? Number(existing.product_variant_id) : null,
      quantity: nextQuantity,
      widthInch: nextWidth,
      heightInch: nextHeight,
      specHash,
      pricingMethod: pricingOut.pricingMethod,
      pricingRuleVersion: pricingOut.ruleVersionNumber,
      specSnapshotJson: JSON.stringify({
        selections: normalizedSelections,
        normalizedSummary: validation.normalizedSpecSummary,
        width: nextWidth,
        height: nextHeight,
        dimensionUnit: nextUnit,
        pageCount: params.body.pageCount ?? prevSpec.pageCount,
        colorMode: nextColor,
        paperTypeId: nextPaperId,
        gsm: nextGsm,
        finishingOptionCodes: nextFinishCodes,
        artworkChoice:
          params.body.artworkChoice ??
          prevSpec.artworkChoice ??
          (nextDesign ? 'design_service' : 'submit_after_order'),
        tempUploadUuids:
          params.body.tempUploadUuids !== undefined
            ? params.body.tempUploadUuids
            : prevSpec.tempUploadUuids,
        designBriefNotes:
          params.body.designBriefNotes !== undefined
            ? sanitizePlainText(params.body.designBriefNotes, 1500)
            : prevSpec.designBriefNotes,
        reusedSourceFileId:
          params.body.reusedSourceFileId !== undefined
            ? params.body.reusedSourceFileId
            : prevSpec.reusedSourceFileId,
      }),
      pricingSnapshotJson: JSON.stringify(pricingOut.publicBreakdown),
      unitPrice: pricingOut.unitPrice,
      discountAmount: pricingOut.discountAmount,
      taxAmount: pricingOut.taxAmount,
      lineTotal: pricingOut.estimatedTotal,
      isManualQuote: false,
      pricingStatus: pricingOut.status,
      priceValidUntil: pricingOut.priceValidUntil,
      isUrgent: nextUrgent,
      includeDesignService: nextDesign,
      sideMode: nextSide,
      pricingSnapshotUuid: existing.pricing_snapshot_uuid,
      notes:
        params.body.notes !== undefined
          ? sanitizePlainText(params.body.notes, 500)
          : existing.notes,
    });

    const cartView = await this.recalculateAndHydrateCart(
      resolved.cart,
      resolved.customerId,
      resolved.customerGroupId,
    );
    return {
      cart: cartView,
      newGuestCookieRaw: resolved.newGuestCookieRaw,
      shouldClearGuestCookie: resolved.shouldClearGuestCookie,
    };
  }

  async removeItem(params: { auth?: AuthContextData; guestCookieRaw?: string; itemId: number }) {
    const resolved = await this.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: false,
    });
    if (!resolved.cart) {
      throw new AppError('Shopping cart not found.', 404, 'CART_NOT_FOUND');
    }

    const removed = await cartRepository.deleteCartItem(params.itemId, Number(resolved.cart.id));
    if (!removed) {
      throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
    }

    const cartView = await this.recalculateAndHydrateCart(
      resolved.cart,
      resolved.customerId,
      resolved.customerGroupId,
    );
    return {
      cart: cartView,
      newGuestCookieRaw: resolved.newGuestCookieRaw,
      shouldClearGuestCookie: resolved.shouldClearGuestCookie,
    };
  }

  async clearCart(params: { auth?: AuthContextData; guestCookieRaw?: string }) {
    const resolved = await this.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: false,
    });
    if (!resolved.cart) {
      return {
        cart: emptyCartView(true),
        newGuestCookieRaw: resolved.newGuestCookieRaw,
        shouldClearGuestCookie: resolved.shouldClearGuestCookie,
      };
    }

    await cartRepository.clearCartItems(Number(resolved.cart.id));
    await cartRepository.setCartCouponId(Number(resolved.cart.id), null);
    const cartView = await this.recalculateAndHydrateCart(
      resolved.cart,
      resolved.customerId,
      resolved.customerGroupId,
    );
    return {
      cart: cartView,
      newGuestCookieRaw: resolved.newGuestCookieRaw,
      shouldClearGuestCookie: resolved.shouldClearGuestCookie,
    };
  }

  async applyCoupon(params: { auth?: AuthContextData; guestCookieRaw?: string; code: string }) {
    const resolved = await this.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: false,
    });
    if (!resolved.cart) {
      throw new AppError('Add items to your cart before applying a coupon.', 400, 'EMPTY_CART');
    }

    const hydratedBefore = await this.recalculateAndHydrateCart(
      resolved.cart,
      resolved.customerId,
      resolved.customerGroupId,
    );
    if (hydratedBefore.items.length === 0) {
      throw new AppError('Add items to your cart before applying a coupon.', 400, 'EMPTY_CART');
    }

    const candidate = await couponsRepository.findByCode(params.code);
    const customerRedemptions = candidate
      ? await couponsRepository.countCustomerRedemptions(candidate.id, resolved.customerId)
      : 0;

    const evalRes = evaluateCouponEligibility({
      coupon: candidate,
      items: hydratedBefore.items.map((item) => ({
        productId: item.productId,
        categoryId: item.categoryId,
        subtotalAfterAutomaticDiscount: Math.max(0, item.lineTotal - item.taxAmount),
        hasAutomaticDiscount: item.discountAmount > 0,
        isManualQuote: item.isManualQuote,
      })),
      customerGroupId: resolved.customerGroupId,
      customerRedemptionCount: customerRedemptions,
    });

    if (!evalRes.valid || !candidate) {
      throw new AppError(evalRes.messageEn, 422, evalRes.reasonCode);
    }

    await cartRepository.setCartCouponId(Number(resolved.cart.id), candidate.id);
    const refreshedRow = { ...resolved.cart, coupon_id: candidate.id };
    const cartView = await this.recalculateAndHydrateCart(
      refreshedRow,
      resolved.customerId,
      resolved.customerGroupId,
    );

    return {
      cart: cartView,
      newGuestCookieRaw: resolved.newGuestCookieRaw,
      shouldClearGuestCookie: resolved.shouldClearGuestCookie,
    };
  }

  async removeCoupon(params: { auth?: AuthContextData; guestCookieRaw?: string }) {
    const resolved = await this.resolveContextCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
      createIfMissing: false,
    });
    if (!resolved.cart) {
      return {
        cart: emptyCartView(true),
        newGuestCookieRaw: resolved.newGuestCookieRaw,
        shouldClearGuestCookie: resolved.shouldClearGuestCookie,
      };
    }

    await cartRepository.setCartCouponId(Number(resolved.cart.id), null);
    const cartView = await this.recalculateAndHydrateCart(
      { ...resolved.cart, coupon_id: null },
      resolved.customerId,
      resolved.customerGroupId,
    );
    return {
      cart: cartView,
      newGuestCookieRaw: resolved.newGuestCookieRaw,
      shouldClearGuestCookie: resolved.shouldClearGuestCookie,
    };
  }
}

export const cartService = new CartService();
