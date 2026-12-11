import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import { queryRows, withTransaction } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { artworkService } from '../artwork/artwork.service.js';
import { cartService } from '../cart/cart.service.js';
import {
  buildCanonicalSpecHash,
  calculateCheckoutTotals,
  calculateRequiredAdvancePayment,
  type AdvancePolicyCandidate,
} from '../checkout/checkout.calculator.js';
import { calculateDynamicPrice } from '../pricing/pricing.engine.js';
import { pricingRepository } from '../pricing/pricing.repository.js';
import { buildOrderConfirmationHtml } from './orders.document.js';
import { ordersRepository } from './orders.repository.js';
import type { CreateOrderItemTxInput, CreateOrderTxInput, OrderDetailView } from './orders.types.js';
import {
  determineInitialOrderStatus,
  isCustomerCancellationEligible,
  validateOrderStatusTransition,
  type OrderStatusKey,
} from './orders.workflow.js';

export class OrdersService {
  async createOrderFromTransaction(
    conn: PoolConnection,
    input: CreateOrderTxInput,
  ): Promise<{ orderId: number; orderNumber: string; trackingId: string }> {
    return ordersRepository.createOrderTx(conn, input);
  }

  private async resolveCustomerIdForAuth(auth: AuthContextData): Promise<number> {
    const existing = await ordersRepository.findCustomerByUserId(auth.user.id);
    if (existing) return Number(existing.id);

    return withTransaction(async (conn) =>
      ordersRepository.ensureCustomerRecord(
        {
          userId: auth.user.id,
          displayName: auth.user.fullName,
          phone: auth.user.phone || '01000000000',
          email: auth.user.email,
        },
        conn,
      ),
    );
  }

  async listCustomerOrders(
    auth: AuthContextData,
    query: { status?: string; q?: string; page: number; limit: number },
  ) {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    return ordersRepository.listOrders({
      customerId,
      status: query.status,
      q: query.q,
      page: query.page,
      limit: query.limit,
    });
  }

  async getCustomerOrder(auth: AuthContextData, idOrNumber: string | number): Promise<OrderDetailView> {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    const detail = await ordersRepository.getOrderDetail({
      idOrNumber,
      customerId,
      includeInternalData: false,
      includeCostBreakdown: false,
    });
    if (!detail) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }
    return detail;
  }

  async getCustomerOrderDocument(
    auth: AuthContextData,
    idOrNumber: string | number,
    lang: 'en' | 'bn',
  ): Promise<string> {
    const detail = await this.getCustomerOrder(auth, idOrNumber);
    return buildOrderConfirmationHtml(detail, lang);
  }

  async requestCustomerCancellation(
    auth: AuthContextData,
    idOrNumber: string | number,
    reason: string,
    meta: { ipAddress: string; userAgent: string },
  ) {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    const order = await this.getCustomerOrder(auth, idOrNumber);
    const eligibility = isCustomerCancellationEligible(
      order.statusKey,
      order.productionStatusContract,
    );

    if (!eligibility.eligible) {
      throw new AppError(eligibility.reasonEn, 422, 'CANCELLATION_NOT_ELIGIBLE');
    }

    await withTransaction(async (conn) => {
      const locked = await ordersRepository.lockOrderById(conn, order.id);
      if (!locked || Number(locked.customer_id) !== customerId) {
        throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
      }

      const [existingCancel] = await conn.execute<RowDataPacket[]>(
        `SELECT id, status FROM order_cancellations WHERE order_id = ? FOR UPDATE`,
        [order.id],
      );
      if (existingCancel[0]) {
        throw new AppError(
          'A cancellation request already exists for this order.',
          409,
          'CANCELLATION_ALREADY_REQUESTED',
        );
      }

      await conn.execute(
        `INSERT INTO order_cancellations (
          order_id, cancelled_by, requested_by, requested_by_role,
          reason, refund_required, status
        ) VALUES (?, ?, ?, 'customer', ?, ?, 'pending')`,
        [
          order.id,
          auth.user.id,
          auth.user.id,
          sanitizePlainText(reason, 500) || reason.trim(),
          order.paidAmount > 0 ? 1 : 0,
        ],
      );

      await conn.execute(
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id,
          summary, ip_address, user_agent
        ) VALUES (?, 'ecommerce_orders', 'ORDER_CANCEL_REQUESTED', 'orders', ?, ?, ?, ?)`,
        [
          auth.user.id,
          String(order.id),
          `Customer requested cancellation for ${order.orderNumber}`,
          meta.ipAddress,
          meta.userAgent.slice(0, 500),
        ],
      ).catch(() => undefined);
    });

    return this.getCustomerOrder(auth, order.id);
  }

  async reorderIntoCart(params: {
    auth: AuthContextData;
    guestCookieRaw?: string;
    idOrNumber: string | number;
  }) {
    const order = await this.getCustomerOrder(params.auth, params.idOrNumber);
    const addedItems: string[] = [];
    const skippedItems: { productName: string; reason: string }[] = [];

    let latestCartResult = await cartService.getCart({
      auth: params.auth,
      guestCookieRaw: params.guestCookieRaw,
    });

    for (const item of order.items) {
      if (!item.productId) {
        skippedItems.push({
          productName: item.productNameEn,
          reason: 'Custom bespoke line item cannot be re-added directly to cart; please request a fresh quote.',
        });
        continue;
      }

      const spec = item.specSnapshot as {
        width?: number | null;
        height?: number | null;
        dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
        pageCount?: number | null;
        colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
        paperTypeId?: number | null;
        gsm?: number | null;
        finishingOptionCodes?: string[];
        selections?: Record<string, string | number | boolean | string[]>;
      };

      try {
        latestCartResult = await cartService.addItem({
          auth: params.auth,
          guestCookieRaw: params.guestCookieRaw,
          body: {
            productId: item.productId,
            productVariantId: item.productVariantId,
            quantity: item.quantity,
            width: spec.width ?? item.widthInch,
            height: spec.height ?? item.heightInch,
            dimensionUnit: spec.dimensionUnit ?? 'in',
            pageCount: spec.pageCount ?? null,
            sideMode: 'double_side',
            colorMode: spec.colorMode ?? 'full_color_cmyk',
            paperTypeId: spec.paperTypeId ?? null,
            gsm: spec.gsm ?? null,
            finishingOptionCodes: spec.finishingOptionCodes ?? [],
            selections: spec.selections ?? {},
          },
        });
        addedItems.push(item.productNameEn);
      } catch (err) {
        skippedItems.push({
          productName: item.productNameEn,
          reason: err instanceof Error ? err.message : 'Product configuration or pricing unavailable.',
        });
      }
    }

    return {
      cart: latestCartResult.cart,
      addedItems,
      skippedItems,
    };
  }

  async getAdminSummary() {
    return ordersRepository.getAdminStatusSummary();
  }

  async listAdminOrders(query: {
    status?: string;
    channel?: string;
    source?: string;
    paymentStatus?: string;
    q?: string;
    dateFrom?: string;
    dateTo?: string;
    page: number;
    limit: number;
  }) {
    return ordersRepository.listOrders(query);
  }

  async getAdminOrder(auth: AuthContextData, idOrNumber: string | number): Promise<OrderDetailView> {
    const canViewCosts =
      auth.roles.includes('super_admin') || auth.permissions.includes('pricing.view_costs');
    const detail = await ordersRepository.getOrderDetail({
      idOrNumber,
      includeInternalData: true,
      includeCostBreakdown: canViewCosts,
    });
    if (!detail) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }
    return detail;
  }

  async getAdminOrderDocument(
    auth: AuthContextData,
    idOrNumber: string | number,
    lang: 'en' | 'bn',
  ): Promise<string> {
    const detail = await this.getAdminOrder(auth, idOrNumber);
    return buildOrderConfirmationHtml(detail, lang);
  }

  async updateOrderStatus(
    auth: AuthContextData,
    idOrNumber: string | number,
    input: {
      statusKey: OrderStatusKey;
      notes?: string | null;
      isCustomerVisible: boolean;
      forceOverride: boolean;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const existing = await this.getAdminOrder(auth, idOrNumber);
    const canForce = auth.roles.includes('super_admin') || auth.roles.includes('admin');

    await withTransaction(async (conn) => {
      const locked = await ordersRepository.lockOrderById(conn, existing.id);
      if (!locked) {
        throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
      }

      const verdict = validateOrderStatusTransition({
        fromStatus: locked.status_key as OrderStatusKey,
        toStatus: input.statusKey,
        requiresArtwork: Boolean(locked.requires_artwork),
        artworkStatusContract: String(locked.artwork_status_contract ?? 'not_required'),
        requiredAdvanceAmount: Number(locked.required_advance_amount ?? 0),
        paidAmount: Number(locked.paid_amount ?? 0),
        reason: input.notes,
        forceStaffOverride: input.forceOverride && canForce,
      });

      if (!verdict.allowed) {
        throw new AppError(verdict.messageEn, 422, verdict.code);
      }

      if (
        input.statusKey === 'production_queued' &&
        Boolean(locked.requires_artwork) &&
        !(input.forceOverride && canForce)
      ) {
        const readinessGate = await artworkService.evaluateOrderReadinessGate(existing.id);
        if (!readinessGate.canReleaseOrderToProduction) {
          throw new AppError(
            `Order cannot be released to print production: ${readinessGate.blockers.map((b) => b.messageEn).join(' ')}`,
            422,
            'ARTWORK_PRODUCTION_GATE_BLOCKED',
          );
        }
      }

      await ordersRepository.applyStatusUpdateTx(conn, {
        orderId: existing.id,
        fromStatus: String(locked.status_key),
        toStatus: input.statusKey,
        changedBy: auth.user.id,
        notes: sanitizePlainText(input.notes, 500),
        isCustomerVisible: input.isCustomerVisible,
        customerUserId: locked.customer_user_id ? Number(locked.customer_user_id) : null,
        orderNumber: String(locked.order_number),
      });

      if (['on_hold', 'cancelled', 'rejected', 'refunded'].includes(input.statusKey)) {
        const { productionService } = await import('../production/production.service.js');
        await productionService.handleOrderStatusSynchronizationTx(conn, {
          orderId: existing.id,
          toStatus: input.statusKey,
          actorUserId: auth.user.id,
          reason: sanitizePlainText(input.notes, 300) || `Order status changed to ${input.statusKey}`,
          forceOverride: input.forceOverride && canForce,
        });
      }

      await conn.execute(
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id,
          summary, old_values_json, new_values_json, ip_address, user_agent
        ) VALUES (?, 'ecommerce_orders', 'ORDER_STATUS_UPDATED', 'orders', ?, ?, ?, ?, ?, ?)`,
        [
          auth.user.id,
          String(existing.id),
          `Order ${locked.order_number} transitioned ${locked.status_key} -> ${input.statusKey}`,
          JSON.stringify({ statusKey: locked.status_key }),
          JSON.stringify({ statusKey: input.statusKey, notes: input.notes }),
          meta.ipAddress,
          meta.userAgent.slice(0, 500),
        ],
      ).catch(() => undefined);
    });

    return this.getAdminOrder(auth, existing.id);
  }

  async addOrderNote(
    auth: AuthContextData,
    idOrNumber: string | number,
    input: { noteType: 'internal' | 'customer_visible'; noteText: string },
  ) {
    const existing = await this.getAdminOrder(auth, idOrNumber);
    await ordersRepository.addNote({
      orderId: existing.id,
      authorUserId: auth.user.id,
      noteType: input.noteType,
      noteText: sanitizePlainText(input.noteText, 2000) || input.noteText.trim(),
    });
    return this.getAdminOrder(auth, existing.id);
  }

  async addOrderAdjustment(
    auth: AuthContextData,
    idOrNumber: string | number,
    input: {
      adjustmentType: 'surcharge' | 'discount' | 'correction';
      amount: number;
      reason: string;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const existing = await this.getAdminOrder(auth, idOrNumber);

    await withTransaction(async (conn) => {
      const locked = await ordersRepository.lockOrderById(conn, existing.id);
      if (!locked) {
        throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
      }
      if (['cancelled', 'rejected', 'refunded'].includes(String(locked.status_key))) {
        throw new AppError(
          'Cannot apply financial adjustments to cancelled or refunded orders.',
          422,
          'ORDER_TERMINAL_STATUS',
        );
      }

      await ordersRepository.addAdjustmentTx(conn, {
        orderId: existing.id,
        adjustmentType: input.adjustmentType,
        amount: input.amount,
        reason: sanitizePlainText(input.reason, 500) || input.reason.trim(),
        createdBy: auth.user.id,
        currentAdjustmentAmount: Number(locked.adjustment_amount ?? 0),
        currentSubtotal: Number(locked.subtotal_amount ?? 0),
        currentDiscount: Number(locked.discount_amount ?? 0),
        currentDelivery: Number(locked.delivery_charge ?? 0),
        currentTax: Number(locked.tax_amount ?? 0),
        currentPaid: Number(locked.paid_amount ?? 0),
      });

      await conn.execute(
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id,
          summary, new_values_json, ip_address, user_agent
        ) VALUES (?, 'ecommerce_orders', 'ORDER_ADJUSTMENT_ADDED', 'orders', ?, ?, ?, ?, ?)`,
        [
          auth.user.id,
          String(existing.id),
          `Applied ${input.adjustmentType} of ৳${input.amount.toFixed(2)} to ${locked.order_number}`,
          JSON.stringify(input),
          meta.ipAddress,
          meta.userAgent.slice(0, 500),
        ],
      ).catch(() => undefined);
    });

    return this.getAdminOrder(auth, existing.id);
  }

  async assignOrderStaff(
    auth: AuthContextData,
    idOrNumber: string | number,
    salesExecutiveId: number | null,
  ) {
    const existing = await this.getAdminOrder(auth, idOrNumber);
    await ordersRepository.assignStaff(existing.id, salesExecutiveId);
    return this.getAdminOrder(auth, existing.id);
  }

  async reviewCancellation(
    auth: AuthContextData,
    idOrNumber: string | number,
    cancellationId: number,
    input: { decision: 'approved' | 'rejected'; decisionNote: string; refundRequired: boolean },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const existing = await this.getAdminOrder(auth, idOrNumber);

    await withTransaction(async (conn) => {
      const locked = await ordersRepository.lockOrderById(conn, existing.id);
      if (!locked) {
        throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
      }

      const [cancelRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM order_cancellations WHERE id = ? AND order_id = ? FOR UPDATE`,
        [cancellationId, existing.id],
      );
      const cancelRow = cancelRows[0];
      if (!cancelRow) {
        throw new AppError('Cancellation request not found.', 404, 'CANCELLATION_NOT_FOUND');
      }
      if (cancelRow.status !== 'pending') {
        throw new AppError(
          'This cancellation request has already been reviewed.',
          409,
          'CANCELLATION_ALREADY_REVIEWED',
        );
      }

      await conn.execute(
        `UPDATE order_cancellations
         SET status = ?, reviewed_by = ?, reviewed_at = NOW(),
             decision_note = ?, refund_required = ?
         WHERE id = ?`,
        [
          input.decision,
          auth.user.id,
          sanitizePlainText(input.decisionNote, 500),
          input.refundRequired ? 1 : 0,
          cancellationId,
        ],
      );

      if (input.decision === 'approved') {
        await ordersRepository.applyStatusUpdateTx(conn, {
          orderId: existing.id,
          fromStatus: String(locked.status_key),
          toStatus: 'cancelled',
          changedBy: auth.user.id,
          notes: `Cancellation approved: ${input.decisionNote}`,
          isCustomerVisible: true,
          customerUserId: locked.customer_user_id ? Number(locked.customer_user_id) : null,
          orderNumber: String(locked.order_number),
        });

        const { productionService } = await import('../production/production.service.js');
        await productionService.handleOrderStatusSynchronizationTx(conn, {
          orderId: existing.id,
          toStatus: 'cancelled',
          actorUserId: auth.user.id,
          reason: sanitizePlainText(input.decisionNote, 300) || 'Customer cancellation approved',
          forceOverride: false,
        });
      }

      await conn.execute(
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id,
          summary, new_values_json, ip_address, user_agent
        ) VALUES (?, 'ecommerce_orders', 'ORDER_CANCELLATION_REVIEWED', 'orders', ?, ?, ?, ?, ?)`,
        [
          auth.user.id,
          String(existing.id),
          `${input.decision.toUpperCase()} cancellation for ${locked.order_number}`,
          JSON.stringify(input),
          meta.ipAddress,
          meta.userAgent.slice(0, 500),
        ],
      ).catch(() => undefined);
    });

    return this.getAdminOrder(auth, existing.id);
  }

  async createManualOrder(
    auth: AuthContextData,
    input: {
      customerId?: number;
      customerName: string;
      customerPhone: string;
      customerEmail?: string | null;
      companyName?: string | null;
      orderChannel: 'website' | 'walk_in' | 'telephone' | 'whatsapp' | 'corporate' | 'institutional';
      deliveryMethodId?: number | null;
      deliveryZoneId?: number | null;
      paymentMethodId?: number | null;
      deliveryCharge?: number;
      expectedDeliveryDate?: string | null;
      customerNotes?: string | null;
      skipApprovalPending: boolean;
      billingAddress?: CreateOrderTxInput['billingAddressSnapshot'];
      shippingAddress: CreateOrderTxInput['shippingAddressSnapshot'];
      items: {
        productId?: number | null;
        productTitle?: string;
        quantity: number;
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
        selections?: Record<string, string | number | boolean | string[]>;
        manualUnitPrice?: number | null;
        notes?: string | null;
      }[];
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const canOverridePrice =
      auth.roles.includes('super_admin') ||
      auth.roles.includes('admin') ||
      auth.permissions.includes('pricing.override_price');

    const dataset = await pricingRepository.loadEngineDataset();
    const orderItems: CreateOrderItemTxInput[] = [];
    const productIds: number[] = [];
    const categoryIds: number[] = [];
    let requiresArtwork = false;

    for (const itemIn of input.items) {
      if (itemIn.productId) {
        const product = await pricingRepository.getProductForPricing({
          id: itemIn.productId,
          includeInactive: false,
        });
        if (!product) {
          throw new AppError(`Product ID ${itemIn.productId} not found.`, 404, 'PRODUCT_NOT_FOUND');
        }
        if (itemIn.manualUnitPrice !== undefined && itemIn.manualUnitPrice !== null && !canOverridePrice) {
          throw new AppError(
            'You do not have permission (pricing.override_price) to manually override calculated unit prices.',
            403,
            'FORBIDDEN_PRICE_OVERRIDE',
          );
        }

        const overrideTotal =
          itemIn.manualUnitPrice !== undefined && itemIn.manualUnitPrice !== null
            ? Number(new Decimal(itemIn.manualUnitPrice).times(itemIn.quantity).toDecimalPlaces(2).toFixed(2))
            : null;

        const out = calculateDynamicPrice(
          {
            product,
            quantity: itemIn.quantity,
            width: itemIn.width,
            height: itemIn.height,
            dimensionUnit: itemIn.dimensionUnit,
            pageCount: itemIn.pageCount,
            sideMode: itemIn.sideMode,
            colorMode: itemIn.colorMode,
            paperTypeId: itemIn.paperTypeId,
            gsm: itemIn.gsm,
            finishingOptionCodes: itemIn.finishingOptionCodes,
            isUrgent: itemIn.isUrgent,
            includeDesignService: itemIn.includeDesignService,
            customerGroupId: null,
            selections: itemIn.selections ?? {},
            manualPriceOverrideTotal: overrideTotal,
          },
          dataset,
        );

        if (out.status !== 'calculated') {
          throw new AppError(
            out.reasonMessageEn || `Cannot compute pricing for ${product.nameEn}. Provide a manual unit price if authorized.`,
            422,
            'MANUAL_PRICE_OR_VALID_RULE_REQUIRED',
          );
        }

        productIds.push(product.id);
        categoryIds.push(product.categoryId);
        if (product.requiresArtwork) requiresArtwork = true;

        orderItems.push({
          productId: product.id,
          productVariantId: null,
          skuSnapshot: product.sku,
          productNameEn: product.nameEn,
          productNameBn: product.nameBn,
          pricingMethod: out.pricingMethod,
          pricingRuleVersion: out.ruleVersionNumber,
          quantity: itemIn.quantity,
          widthInch: itemIn.width ?? null,
          heightInch: itemIn.height ?? null,
          specHash: buildCanonicalSpecHash({
            productId: product.id,
            quantity: itemIn.quantity,
            width: itemIn.width ?? null,
            height: itemIn.height ?? null,
            dimensionUnit: itemIn.dimensionUnit ?? 'in',
            pageCount: itemIn.pageCount ?? null,
            sideMode: itemIn.sideMode ?? 'double_side',
            colorMode: itemIn.colorMode ?? 'full_color_cmyk',
            paperTypeId: itemIn.paperTypeId ?? null,
            gsm: itemIn.gsm ?? null,
            finishingOptionCodes: itemIn.finishingOptionCodes ?? [],
            isUrgent: Boolean(itemIn.isUrgent),
            includeDesignService: Boolean(itemIn.includeDesignService),
            selections: itemIn.selections ?? {},
          } as never),
          unitPrice: out.unitPrice,
          subtotalAmount: Number((out.subtotal + out.customerChargesTotal).toFixed(2)),
          discountAmount: out.discountAmount,
          taxAmount: out.taxAmount,
          lineTotal: out.estimatedTotal,
          specSnapshot: {
            selections: itemIn.selections ?? {},
            width: itemIn.width ?? null,
            height: itemIn.height ?? null,
            dimensionUnit: itemIn.dimensionUnit ?? 'in',
            pageCount: itemIn.pageCount ?? null,
            colorMode: itemIn.colorMode ?? 'full_color_cmyk',
            paperTypeId: itemIn.paperTypeId ?? null,
            gsm: itemIn.gsm ?? null,
            finishingOptionCodes: itemIn.finishingOptionCodes ?? [],
            notes: itemIn.notes ?? null,
          },
          pricingSnapshot: out.publicBreakdown,
          internalCostSnapshot: out.internalCostBreakdown as unknown as Record<string, unknown>,
          artworkRequirements: product.requiresArtwork ? { required: true } : null,
          options: [],
        });
      } else {
        if (!itemIn.productTitle || itemIn.manualUnitPrice === undefined || itemIn.manualUnitPrice === null) {
          throw new AppError(
            'Bespoke line items require both productTitle and manualUnitPrice.',
            422,
            'BESPOKE_ITEM_FIELDS_REQUIRED',
          );
        }
        if (!canOverridePrice) {
          throw new AppError(
            'You do not have permission (pricing.override_price) to enter custom prices.',
            403,
            'FORBIDDEN_PRICE_OVERRIDE',
          );
        }

        const lineTotal = Number(
          new Decimal(itemIn.manualUnitPrice).times(itemIn.quantity).toDecimalPlaces(2).toFixed(2),
        );
        orderItems.push({
          productId: null,
          productVariantId: null,
          skuSnapshot: null,
          productNameEn: itemIn.productTitle,
          productNameBn: itemIn.productTitle,
          pricingMethod: 'manual_quote',
          pricingRuleVersion: null,
          quantity: itemIn.quantity,
          widthInch: itemIn.width ?? null,
          heightInch: itemIn.height ?? null,
          specHash: buildCanonicalSpecHash({
            productId: 0,
            selections: { title: itemIn.productTitle },
          }),
          unitPrice: Number(itemIn.manualUnitPrice),
          subtotalAmount: lineTotal,
          discountAmount: 0,
          taxAmount: 0,
          lineTotal,
          specSnapshot: { bespoke: true, notes: itemIn.notes ?? null },
          pricingSnapshot: [{ code: 'manual_rate', labelEn: 'Custom Staff Rate', amount: lineTotal }],
          internalCostSnapshot: null,
          artworkRequirements: null,
          options: [],
        });
      }
    }

    let deliveryCharge = input.deliveryCharge ?? 0;
    if (input.deliveryCharge === undefined && input.deliveryZoneId) {
      const zoneRows = await queryRows<RowDataPacket[]>(
        `SELECT base_charge FROM delivery_zones WHERE id = ? AND is_active = 1 LIMIT 1`,
        [input.deliveryZoneId],
      );
      if (zoneRows[0]) deliveryCharge = Number(zoneRows[0].base_charge ?? 0);
    }

    const totals = calculateCheckoutTotals({
      lines: orderItems.map((it) => ({
        subtotal: it.subtotalAmount,
        itemDiscountAmount: it.discountAmount,
        taxAmount: it.taxAmount,
        isTaxInclusive: false,
      })),
      couponDiscountAmount: 0,
      deliveryCharge,
    });

    const policyRows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM advance_payment_policies WHERE is_active = 1 ORDER BY priority ASC`,
    );
    const policies: AdvancePolicyCandidate[] = policyRows.map((p) => ({
      id: Number(p.id),
      policyName: String(p.policy_name),
      productId: p.product_id ? Number(p.product_id) : null,
      categoryId: p.category_id ? Number(p.category_id) : null,
      customerGroupId: p.customer_group_id ? Number(p.customer_group_id) : null,
      advanceType: p.advance_type,
      advanceValue: Number(p.advance_value ?? 0),
      minOrderAmount: p.min_order_amount !== null ? Number(p.min_order_amount) : null,
      priority: Number(p.priority ?? 100),
    }));

    const adv = calculateRequiredAdvancePayment({
      grandTotal: totals.grandTotal,
      policies,
      productIds,
      categoryIds,
      customerGroupId: null,
    });

    const initialStatus = determineInitialOrderStatus({
      requiresArtwork,
      requiredAdvanceAmount: adv.requiredAdvanceAmount,
      orderSource: 'admin_manual',
      skipApprovalPending: input.skipApprovalPending,
    });

    const created = await withTransaction(async (conn) => {
      let customerId = input.customerId;
      let customerUserId: number | null = null;
      if (customerId) {
        const cust = await ordersRepository.findCustomerById(customerId, conn);
        if (!cust) {
          throw new AppError('Selected customer record not found.', 404, 'CUSTOMER_NOT_FOUND');
        }
        customerUserId = cust.user_id ? Number(cust.user_id) : null;
      } else {
        customerId = await ordersRepository.ensureCustomerRecord(
          {
            displayName: input.customerName,
            phone: input.customerPhone,
            email: input.customerEmail || null,
            companyName: input.companyName || null,
          },
          conn,
        );
      }

      const orderRes = await ordersRepository.createOrderTx(conn, {
        customerId,
        customerUserId,
        salesExecutiveId: auth.user.id,
        createdByUserId: auth.user.id,
        orderSource: 'admin_manual',
        orderChannel: input.orderChannel,
        statusKey: initialStatus,
        subtotalAmount: totals.subtotalAmount,
        discountAmount: totals.totalDiscountAmount,
        deliveryCharge: totals.deliveryCharge,
        taxAmount: totals.taxAmount,
        totalAmount: totals.grandTotal,
        requiredAdvanceAmount: adv.requiredAdvanceAmount,
        advancePolicySnapshot: adv.policySnapshot,
        deliveryMethodId: input.deliveryMethodId ?? null,
        deliveryZoneId: input.deliveryZoneId ?? null,
        paymentMethodId: input.paymentMethodId ?? null,
        customerNameSnapshot: input.customerName,
        customerPhoneSnapshot: input.customerPhone,
        customerEmailSnapshot: input.customerEmail || null,
        billingAddressSnapshot: input.billingAddress ?? input.shippingAddress,
        shippingAddressSnapshot: input.shippingAddress,
        customerNotes: sanitizePlainText(input.customerNotes, 1500),
        requiresArtwork,
        expectedDeliveryDate: input.expectedDeliveryDate ?? null,
        items: orderItems,
        initialHistoryNote: `Manual staff order created via ${input.orderChannel} channel by ${auth.user.fullName}.`,
      });

      if (requiresArtwork) {
        await artworkService.initializeArtworkForOrderTx(conn, {
          orderId: orderRes.orderId,
          customerId,
          actorUserId: auth.user.id,
        });
      }

      await conn.execute(
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id,
          summary, ip_address, user_agent
        ) VALUES (?, 'ecommerce_orders', 'MANUAL_ORDER_CREATED', 'orders', ?, ?, ?, ?)`,
        [
          auth.user.id,
          String(orderRes.orderId),
          `Staff created manual order ${orderRes.orderNumber} (${input.orderChannel})`,
          meta.ipAddress,
          meta.userAgent.slice(0, 500),
        ],
      ).catch(() => undefined);

      return orderRes;
    });

    return this.getAdminOrder(auth, created.orderId);
  }
}

export const ordersService = new OrdersService();
