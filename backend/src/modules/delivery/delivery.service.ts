import crypto from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import {
  executeWithConnection,
  queryRows as query,
  queryWithConnection,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import { postAccountingEventTx } from '../accounting/accounting.posting.js';
import { accountingService } from '../accounting/accounting.service.js';
import type { JournalLineInput } from '../accounting/accounting.types.js';
import type { OrderStatusKey } from '../orders/orders.workflow.js';
import {
  buildCustomerSafeTrackingView,
  buildSafeCourierTrackingUrl,
  calculateDeliveryCharge,
  calculateDeliveryPerformanceMetrics,
  calculateEligibleCodAmount,
  calculateVolumetricWeight,
  deriveOrderStatusFromShipments,
  evaluateShipmentEligibility,
  generateDeliveryVerificationCode,
  generateOpaqueTrackingToken,
  hashTrackingToken,
  isCanonicalDeliveryStatus,
  reconcileCodSettlement,
  roundMoney,
  roundWeight,
  sanitizeCsvCell,
  validateDeliveryTransition,
  verifyCourierWebhookSignature,
  verifyHashedCode,
} from './delivery.pure.js';
import {
  renderDeliveryChallanHtml,
  renderDeliveryManifestHtml,
  renderShippingLabelHtml,
} from './delivery.documents.js';
import { getCourierProviderAdapter } from './delivery.providers.js';
import { savePrivateDeliveryEvidence } from './delivery.storage.js';
import type {
  DeliveryMethodType,
  DeliveryPricingMode,
  DeliveryPricingRuleInput,
  DeliveryStatusKey,
} from './delivery.types.js';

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

function formatAddressSnapshot(snapshot: Record<string, unknown> | null | undefined): string {
  if (!snapshot) return '—';
  const parts = [
    snapshot.addressLine1 || snapshot.streetAddress,
    snapshot.addressLine2,
    snapshot.locality,
    snapshot.upazilaThana || snapshot.upazila,
    snapshot.district,
    snapshot.division,
    snapshot.postalCode,
  ]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : '—';
}

function toIsoDate(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function writeDeliveryAuditTx(
  conn: PoolConnection,
  params: {
    shipmentId?: number | null;
    entityType: string;
    entityId?: number | null;
    actionType: string;
    actorUserId?: number | null;
    source?: 'admin' | 'delivery_staff' | 'customer' | 'courier_manual' | 'courier_webhook' | 'system';
    details: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
): Promise<void> {
  await executeWithConnection(
    conn,
    `INSERT INTO delivery_audit_logs (
      shipment_id, entity_type, entity_id, action_type, actor_user_id,
      source, details, metadata_json, ip_address, user_agent
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.shipmentId ?? null,
      params.entityType,
      params.entityId ?? null,
      params.actionType,
      params.actorUserId ?? null,
      params.source ?? 'admin',
      params.details.slice(0, 500),
      params.metadata ? JSON.stringify(params.metadata) : null,
      params.ipAddress ?? null,
      params.userAgent ? params.userAgent.slice(0, 255) : null,
    ],
  );
}

async function emitDeliveryNotificationTx(
  conn: PoolConnection,
  params: {
    recipientUserId: number | null;
    eventKey: string;
    titleEn: string;
    titleBn: string;
    bodyEn: string;
    bodyBn: string;
    referenceId: number;
  },
): Promise<void> {
  if (!params.recipientUserId) return;
  await executeWithConnection(
    conn,
    `INSERT INTO notifications (
      recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
    ) VALUES (?, ?, ?, ?, ?, ?, 'shipment', ?)`,
    [
      params.recipientUserId,
      params.eventKey,
      params.titleEn.slice(0, 180),
      params.titleBn.slice(0, 180),
      params.bodyEn.slice(0, 500),
      params.bodyBn.slice(0, 500),
      params.referenceId,
    ],
  ).catch(() => undefined);
}

async function syncOrderFromShipmentsTx(
  conn: PoolConnection,
  orderId: number,
  actorUserId: number | null,
  reason: string,
): Promise<void> {
  const orderRows = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT id, status_key, delivery_status_contract FROM orders WHERE id = ? FOR UPDATE`,
    [orderId],
  );
  if (orderRows.length === 0) return;

  const ordItemsRows = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT COALESCE(SUM(quantity), 0) AS total_ordered FROM order_items WHERE order_id = ?`,
    [orderId],
  );
  const totalOrderedQty = Number(ordItemsRows[0]?.total_ordered ?? 0);

  const shipRows = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT s.id, s.status_key, s.cancelled_at,
            COALESCE(SUM(si.quantity_shipped), 0) AS shipped_qty,
            COALESCE(SUM(si.quantity_delivered), 0) AS delivered_qty
     FROM shipments s
     LEFT JOIN shipment_items si ON si.shipment_id = s.id
     WHERE s.order_id = ?
     GROUP BY s.id`,
    [orderId],
  );

  const derived = deriveOrderStatusFromShipments({
    currentOrderStatus: String(orderRows[0].status_key) as OrderStatusKey,
    totalOrderedQty,
    shipments: shipRows.map((r) => ({
      statusKey: String(r.status_key) as DeliveryStatusKey,
      shippedQty: Number(r.shipped_qty ?? 0),
      deliveredQty: Number(r.delivered_qty ?? 0),
      cancelled: Boolean(r.cancelled_at),
    })),
  });

  // Update delivery_status_contract honestly
  const activeShips = shipRows.filter((s) => !s.cancelled_at);
  let deliveryContract = String(orderRows[0].delivery_status_contract ?? 'pending');
  if (activeShips.length > 0) {
    if (derived === 'delivered') deliveryContract = 'delivered';
    else if (activeShips.some((s) => s.status_key === 'in_transit')) deliveryContract = 'in_transit';
    else if (activeShips.some((s) => s.status_key === 'dispatched')) deliveryContract = 'dispatched';
    else if (activeShips.some((s) => s.status_key === 'failed_delivery')) deliveryContract = 'failed_delivery';
    else if (activeShips.every((s) => s.status_key === 'returned')) deliveryContract = 'returned';
    else if (activeShips.some((s) => s.status_key === 'ready_for_dispatch')) deliveryContract = 'ready_for_dispatch';
  }

  const currentStatus = String(orderRows[0].status_key);
  if (derived && derived !== currentStatus) {
    await executeWithConnection(
      conn,
      `UPDATE orders SET status_key = ?, delivery_status_contract = ? WHERE id = ?`,
      [derived, deliveryContract, orderId],
    );
    await executeWithConnection(
      conn,
      `INSERT INTO order_status_history (
        order_id, from_status_key, to_status_key, changed_by, source, notes
      ) VALUES (?, ?, ?, ?, 'system', ?)`,
      [orderId, currentStatus, derived, actorUserId, reason.slice(0, 500)],
    ).catch(() => undefined);
  } else {
    await executeWithConnection(
      conn,
      `UPDATE orders SET delivery_status_contract = ? WHERE id = ?`,
      [deliveryContract, orderId],
    );
  }
}

export class DeliveryService {
  // ---------------- Overview Dashboard ----------------
  async getOverview(canViewCosts: boolean) {
    const [statusRows, codRows, staffRows, bookingRows, handoverRows, settlementRows] = await Promise.all([
      query<RowDataPacket[]>(
        `SELECT status_key, COUNT(*) AS cnt FROM shipments WHERE cancelled_at IS NULL GROUP BY status_key`,
      ),
      query<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(expected_amount), 0) AS expected_total,
           COALESCE(SUM(CASE WHEN verification_status IN ('verified','remitted','reconciled') THEN collected_amount ELSE 0 END), 0) AS verified_total,
           COALESCE(SUM(CASE WHEN custody_type = 'courier' AND verification_status = 'verified' THEN collected_amount ELSE 0 END), 0) AS pending_courier_remittance,
           COALESCE(SUM(CASE WHEN custody_type = 'delivery_staff' AND verification_status = 'verified' THEN collected_amount ELSE 0 END), 0) AS pending_staff_handover
         FROM cod_collections
         WHERE verification_status <> 'rejected'`,
      ),
      query<RowDataPacket[]>(
        `SELECT COUNT(DISTINCT ur.user_id) AS cnt
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         JOIN users u ON u.id = ur.user_id
         WHERE r.role_key = 'delivery_staff' AND u.status = 'active'`,
      ),
      query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM courier_bookings WHERE booking_status IN ('pending','uncertain_timeout')`,
      ),
      query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM cod_staff_handovers WHERE verification_status = 'submitted'`,
      ),
      query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM cod_courier_settlements WHERE reconciliation_status IN ('draft','pending_review','partially_reconciled','disputed')`,
      ),
    ]);

    const byStatus: Record<string, number> = {};
    for (const r of statusRows) {
      byStatus[String(r.status_key)] = Number(r.cnt ?? 0);
    }

    const cod = codRows[0] ?? {};
    return {
      readyForDispatchCount: byStatus.ready_for_dispatch ?? 0,
      scheduledCount: byStatus.pending ?? 0,
      dispatchedCount: byStatus.dispatched ?? 0,
      inTransitCount: byStatus.in_transit ?? 0,
      deliveredCount: byStatus.delivered ?? 0,
      failedDeliveryCount: byStatus.failed_delivery ?? 0,
      returnedCount: byStatus.returned ?? 0,
      activeDeliveryStaffCount: Number(staffRows[0]?.cnt ?? 0),
      pendingCourierBookingsCount: Number(bookingRows[0]?.cnt ?? 0),
      pendingStaffHandoversCount: Number(handoverRows[0]?.cnt ?? 0),
      unreconciledSettlementsCount: Number(settlementRows[0]?.cnt ?? 0),
      codSummary: canViewCosts
        ? {
            expectedCodTotal: roundMoney(cod.expected_total ?? 0),
            verifiedCodTotal: roundMoney(cod.verified_total ?? 0),
            pendingCourierRemittance: roundMoney(cod.pending_courier_remittance ?? 0),
            pendingStaffHandover: roundMoney(cod.pending_staff_handover ?? 0),
          }
        : null,
    };
  }

  // ---------------- Configuration: Methods, Zones, Pricing Rules, Failure Reasons, Couriers ----------------
  async listMethods(publicOnly = false) {
    const where = publicOnly ? 'WHERE is_active = 1 AND is_customer_visible = 1' : '';
    const rows = await query<RowDataPacket[]>(
      `SELECT * FROM delivery_methods ${where} ORDER BY sort_order ASC, id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      methodType: String(r.method_type) as DeliveryMethodType,
      descriptionEn: r.description_en ? String(r.description_en) : null,
      descriptionBn: r.description_bn ? String(r.description_bn) : null,
      isActive: Boolean(r.is_active),
      isCustomerVisible: Boolean(r.is_customer_visible),
      codAllowed: Boolean(r.cod_allowed),
      trackingEnabled: Boolean(r.tracking_enabled),
      requiresAddress: Boolean(r.requires_address),
      pricingMode: String(r.pricing_mode ?? 'zone') as DeliveryPricingMode,
      fixedCharge: r.fixed_charge !== null ? Number(r.fixed_charge) : null,
      minWeightKg: r.min_weight_kg !== null ? Number(r.min_weight_kg) : null,
      maxWeightKg: r.max_weight_kg !== null ? Number(r.max_weight_kg) : null,
      estimatedMinDays: r.estimated_min_days !== null ? Number(r.estimated_min_days) : null,
      estimatedMaxDays: r.estimated_max_days !== null ? Number(r.estimated_max_days) : null,
      handlingNotes: r.handling_notes ? String(r.handling_notes) : null,
      sortOrder: Number(r.sort_order ?? 0),
    }));
  }

  async upsertMethod(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id FROM delivery_methods WHERE code = ? LIMIT 1`,
        [String(input.code)],
      );
      let id: number;
      if (existing.length > 0) {
        id = Number(existing[0].id);
        await executeWithConnection(
          conn,
          `UPDATE delivery_methods
           SET name_en = ?, name_bn = ?, method_type = ?, description_en = ?, description_bn = ?,
               is_active = ?, is_customer_visible = ?, cod_allowed = ?, tracking_enabled = ?,
               requires_address = ?, pricing_mode = ?, fixed_charge = ?, min_weight_kg = ?,
               max_weight_kg = ?, estimated_min_days = ?, estimated_max_days = ?, handling_notes = ?
           WHERE id = ?`,
          [
            String(input.nameEn),
            String(input.nameBn),
            String(input.methodType),
            input.descriptionEn ?? null,
            input.descriptionBn ?? null,
            input.isActive === false ? 0 : 1,
            input.isCustomerVisible === false ? 0 : 1,
            input.codAllowed === false ? 0 : 1,
            input.trackingEnabled === false ? 0 : 1,
            input.requiresAddress === false ? 0 : 1,
            String(input.pricingMode ?? 'zone'),
            input.fixedCharge ?? null,
            input.minWeightKg ?? null,
            input.maxWeightKg ?? null,
            input.estimatedMinDays ?? null,
            input.estimatedMaxDays ?? null,
            input.handlingNotes ?? null,
            id,
          ],
        );
      } else {
        const res = await executeWithConnection(
          conn,
          `INSERT INTO delivery_methods (
            code, name_en, name_bn, method_type, description_en, description_bn,
            is_active, is_customer_visible, cod_allowed, tracking_enabled, requires_address,
            pricing_mode, fixed_charge, min_weight_kg, max_weight_kg,
            estimated_min_days, estimated_max_days, handling_notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(input.code),
            String(input.nameEn),
            String(input.nameBn),
            String(input.methodType),
            input.descriptionEn ?? null,
            input.descriptionBn ?? null,
            input.isActive === false ? 0 : 1,
            input.isCustomerVisible === false ? 0 : 1,
            input.codAllowed === false ? 0 : 1,
            input.trackingEnabled === false ? 0 : 1,
            input.requiresAddress === false ? 0 : 1,
            String(input.pricingMode ?? 'zone'),
            input.fixedCharge ?? null,
            input.minWeightKg ?? null,
            input.maxWeightKg ?? null,
            input.estimatedMinDays ?? null,
            input.estimatedMaxDays ?? null,
            input.handlingNotes ?? null,
          ],
        );
        id = Number(res.insertId);
      }

      await writeDeliveryAuditTx(conn, {
        entityType: 'delivery_method',
        entityId: id,
        actionType: existing.length > 0 ? 'method_updated' : 'method_created',
        actorUserId,
        details: `Delivery method ${String(input.code)} saved.`,
      });
      return { id };
    });
  }

  async listZones(activeOnly = false) {
    const where = activeOnly ? 'WHERE is_active = 1' : '';
    const rows = await query<RowDataPacket[]>(`SELECT * FROM delivery_zones ${where} ORDER BY zone_group ASC, name_en ASC`);
    return rows.map((r) => ({
      id: Number(r.id),
      zoneCode: String(r.zone_code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      division: r.division ? String(r.division) : null,
      district: r.district ? String(r.district) : null,
      upazilaThana: r.upazila_thana ? String(r.upazila_thana) : null,
      locality: r.locality ? String(r.locality) : null,
      postalCodePattern: r.postal_code_pattern ? String(r.postal_code_pattern) : null,
      customServiceArea: r.custom_service_area ? String(r.custom_service_area) : null,
      zoneGroup: String(r.zone_group ?? 'custom'),
      pricingMode: String(r.pricing_mode ?? 'zone'),
      baseCharge: Number(r.base_charge ?? 0),
      perKgCharge: r.per_kg_charge !== null ? Number(r.per_kg_charge) : null,
      perPackageCharge: r.per_package_charge !== null ? Number(r.per_package_charge) : null,
      handlingSurcharge: Number(r.handling_surcharge ?? 0),
      freeAboveAmount: r.free_above_amount !== null ? Number(r.free_above_amount) : null,
      codAllowed: Boolean(r.cod_allowed),
      codFeeType: String(r.cod_fee_type ?? 'none'),
      codFeeValue: Number(r.cod_fee_value ?? 0),
      minCharge: r.min_charge !== null ? Number(r.min_charge) : null,
      maxCharge: r.max_charge !== null ? Number(r.max_charge) : null,
      estimatedDays: r.estimated_days ? String(r.estimated_days) : null,
      isServiceableVerified: Boolean(r.is_serviceable_verified),
      isPricingConfigured: Boolean(r.is_pricing_configured),
      isActive: Boolean(r.is_active),
    }));
  }

  async upsertZone(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id FROM delivery_zones WHERE zone_code = ? LIMIT 1`,
        [String(input.zoneCode)],
      );
      let id: number;
      if (existing.length > 0) {
        id = Number(existing[0].id);
        await executeWithConnection(
          conn,
          `UPDATE delivery_zones
           SET name_en = ?, name_bn = ?, division = ?, district = ?, upazila_thana = ?,
               locality = ?, postal_code_pattern = ?, custom_service_area = ?, zone_group = ?,
               pricing_mode = ?, base_charge = ?, per_kg_charge = ?, per_package_charge = ?,
               handling_surcharge = ?, free_above_amount = ?, cod_allowed = ?, cod_fee_type = ?,
               cod_fee_value = ?, min_charge = ?, max_charge = ?, estimated_days = ?,
               is_serviceable_verified = ?, is_pricing_configured = ?, is_active = ?
           WHERE id = ?`,
          [
            String(input.nameEn),
            String(input.nameBn),
            input.division ?? null,
            input.district ?? null,
            input.upazilaThana ?? null,
            input.locality ?? null,
            input.postalCodePattern ?? null,
            input.customServiceArea ?? null,
            String(input.zoneGroup ?? 'custom'),
            String(input.pricingMode ?? 'zone'),
            roundMoney(Number(input.baseCharge ?? 0)),
            input.perKgCharge ?? null,
            input.perPackageCharge ?? null,
            roundMoney(Number(input.handlingSurcharge ?? 0)),
            input.freeAboveAmount ?? null,
            input.codAllowed === false ? 0 : 1,
            String(input.codFeeType ?? 'none'),
            Number(input.codFeeValue ?? 0),
            input.minCharge ?? null,
            input.maxCharge ?? null,
            input.estimatedDays ?? null,
            input.isServiceableVerified ? 1 : 0,
            input.isPricingConfigured === false ? 0 : 1,
            input.isActive === false ? 0 : 1,
            id,
          ],
        );
      } else {
        const res = await executeWithConnection(
          conn,
          `INSERT INTO delivery_zones (
            zone_code, name_en, name_bn, division, district, upazila_thana, locality,
            postal_code_pattern, custom_service_area, zone_group, pricing_mode,
            base_charge, per_kg_charge, per_package_charge, handling_surcharge,
            free_above_amount, cod_allowed, cod_fee_type, cod_fee_value, min_charge, max_charge,
            estimated_days, is_serviceable_verified, is_pricing_configured, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(input.zoneCode),
            String(input.nameEn),
            String(input.nameBn),
            input.division ?? null,
            input.district ?? null,
            input.upazilaThana ?? null,
            input.locality ?? null,
            input.postalCodePattern ?? null,
            input.customServiceArea ?? null,
            String(input.zoneGroup ?? 'custom'),
            String(input.pricingMode ?? 'zone'),
            roundMoney(Number(input.baseCharge ?? 0)),
            input.perKgCharge ?? null,
            input.perPackageCharge ?? null,
            roundMoney(Number(input.handlingSurcharge ?? 0)),
            input.freeAboveAmount ?? null,
            input.codAllowed === false ? 0 : 1,
            String(input.codFeeType ?? 'none'),
            Number(input.codFeeValue ?? 0),
            input.minCharge ?? null,
            input.maxCharge ?? null,
            input.estimatedDays ?? null,
            input.isServiceableVerified ? 1 : 0,
            input.isPricingConfigured === false ? 0 : 1,
            input.isActive === false ? 0 : 1,
          ],
        );
        id = Number(res.insertId);
      }
      await writeDeliveryAuditTx(conn, {
        entityType: 'delivery_zone',
        entityId: id,
        actionType: existing.length > 0 ? 'zone_updated' : 'zone_created',
        actorUserId,
        details: `Delivery zone ${String(input.zoneCode)} saved.`,
      });
      return { id };
    });
  }

  async listPricingRules() {
    const rows = await query<RowDataPacket[]>(
      `SELECT r.*, dm.name_en AS method_name, dz.name_en AS zone_name, cp.name_en AS courier_name
       FROM delivery_pricing_rules r
       LEFT JOIN delivery_methods dm ON dm.id = r.delivery_method_id
       LEFT JOIN delivery_zones dz ON dz.id = r.delivery_zone_id
       LEFT JOIN courier_providers cp ON cp.id = r.courier_provider_id
       ORDER BY r.priority ASC, r.id DESC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      ruleCode: String(r.rule_code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      deliveryMethodId: r.delivery_method_id ? Number(r.delivery_method_id) : null,
      methodName: r.method_name ? String(r.method_name) : null,
      deliveryZoneId: r.delivery_zone_id ? Number(r.delivery_zone_id) : null,
      zoneName: r.zone_name ? String(r.zone_name) : null,
      courierProviderId: r.courier_provider_id ? Number(r.courier_provider_id) : null,
      courierName: r.courier_name ? String(r.courier_name) : null,
      pricingType: String(r.pricing_type),
      minWeightKg: r.min_weight_kg !== null ? Number(r.min_weight_kg) : null,
      maxWeightKg: r.max_weight_kg !== null ? Number(r.max_weight_kg) : null,
      minOrderValue: r.min_order_value !== null ? Number(r.min_order_value) : null,
      maxOrderValue: r.max_order_value !== null ? Number(r.max_order_value) : null,
      minQuantity: r.min_quantity !== null ? Number(r.min_quantity) : null,
      maxQuantity: r.max_quantity !== null ? Number(r.max_quantity) : null,
      baseAmount: Number(r.base_amount ?? 0),
      ratePerUnit: Number(r.rate_per_unit ?? 0),
      minCharge: r.min_charge !== null ? Number(r.min_charge) : null,
      maxCharge: r.max_charge !== null ? Number(r.max_charge) : null,
      priority: Number(r.priority ?? 100),
      isStackable: Boolean(r.is_stackable),
      isActive: Boolean(r.is_active),
    }));
  }

  async createPricingRule(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const res = await executeWithConnection(
        conn,
        `INSERT INTO delivery_pricing_rules (
          rule_code, name_en, name_bn, delivery_method_id, delivery_zone_id, courier_provider_id,
          pricing_type, min_weight_kg, max_weight_kg, min_order_value, max_order_value,
          min_quantity, max_quantity, base_amount, rate_per_unit, min_charge, max_charge,
          priority, is_stackable, is_active, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(input.ruleCode),
          String(input.nameEn),
          String(input.nameBn),
          input.deliveryMethodId ?? null,
          input.deliveryZoneId ?? null,
          input.courierProviderId ?? null,
          String(input.pricingType),
          input.minWeightKg ?? null,
          input.maxWeightKg ?? null,
          input.minOrderValue ?? null,
          input.maxOrderValue ?? null,
          input.minQuantity ?? null,
          input.maxQuantity ?? null,
          roundMoney(Number(input.baseAmount ?? 0)),
          Number(input.ratePerUnit ?? 0),
          input.minCharge ?? null,
          input.maxCharge ?? null,
          Number(input.priority ?? 100),
          input.isStackable ? 1 : 0,
          input.isActive === false ? 0 : 1,
          input.notes ?? null,
          actorUserId,
        ],
      );
      const id = Number(res.insertId);
      await writeDeliveryAuditTx(conn, {
        entityType: 'delivery_pricing_rule',
        entityId: id,
        actionType: 'pricing_rule_created',
        actorUserId,
        details: `Delivery pricing rule ${String(input.ruleCode)} created.`,
      });
      return { id };
    });
  }

  async quoteDeliveryCharge(input: {
    deliveryMethodId: number;
    deliveryZoneId?: number | null;
    courierProviderId?: number | null;
    orderSubtotal: number;
    totalQuantity: number;
    packageCount: number;
    actualWeightKg?: number | null;
    lengthCm?: number | null;
    widthCm?: number | null;
    heightCm?: number | null;
    distanceKm?: number | null;
  }) {
    const [methodRows, zoneRows, ruleRows, courierRows] = await Promise.all([
      query<RowDataPacket[]>(`SELECT * FROM delivery_methods WHERE id = ? AND is_active = 1 LIMIT 1`, [
        input.deliveryMethodId,
      ]),
      input.deliveryZoneId
        ? query<RowDataPacket[]>(`SELECT * FROM delivery_zones WHERE id = ? AND is_active = 1 LIMIT 1`, [
            input.deliveryZoneId,
          ])
        : Promise.resolve([] as RowDataPacket[]),
      query<RowDataPacket[]>(`SELECT * FROM delivery_pricing_rules WHERE is_active = 1 ORDER BY priority ASC`),
      input.courierProviderId
        ? query<RowDataPacket[]>(`SELECT volumetric_divisor FROM courier_providers WHERE id = ? LIMIT 1`, [
            input.courierProviderId,
          ])
        : Promise.resolve([] as RowDataPacket[]),
    ]);

    if (methodRows.length === 0) {
      throw new AppError('Selected delivery method not found or inactive.', 404, 'DELIVERY_METHOD_NOT_FOUND');
    }
    const method = methodRows[0];
    const zone = zoneRows[0] ?? null;
    const divisor = courierRows[0]?.volumetric_divisor ? Number(courierRows[0].volumetric_divisor) : null;
    const volumetricWeightKg = calculateVolumetricWeight({
      lengthCm: input.lengthCm,
      widthCm: input.widthCm,
      heightCm: input.heightCm,
      divisor,
    });

    const rules: DeliveryPricingRuleInput[] = ruleRows.map((r) => ({
      id: Number(r.id),
      ruleCode: String(r.rule_code),
      pricingType: String(r.pricing_type) as DeliveryPricingRuleInput['pricingType'],
      deliveryMethodId: r.delivery_method_id ? Number(r.delivery_method_id) : null,
      deliveryZoneId: r.delivery_zone_id ? Number(r.delivery_zone_id) : null,
      courierProviderId: r.courier_provider_id ? Number(r.courier_provider_id) : null,
      minWeightKg: r.min_weight_kg !== null ? Number(r.min_weight_kg) : null,
      maxWeightKg: r.max_weight_kg !== null ? Number(r.max_weight_kg) : null,
      minOrderValue: r.min_order_value !== null ? Number(r.min_order_value) : null,
      maxOrderValue: r.max_order_value !== null ? Number(r.max_order_value) : null,
      minQuantity: r.min_quantity !== null ? Number(r.min_quantity) : null,
      maxQuantity: r.max_quantity !== null ? Number(r.max_quantity) : null,
      baseAmount: Number(r.base_amount ?? 0),
      ratePerUnit: Number(r.rate_per_unit ?? 0),
      minCharge: r.min_charge !== null ? Number(r.min_charge) : null,
      maxCharge: r.max_charge !== null ? Number(r.max_charge) : null,
      priority: Number(r.priority ?? 100),
      isStackable: Boolean(r.is_stackable),
      isActive: Boolean(r.is_active),
    }));

    return calculateDeliveryCharge({
      methodType: String(method.method_type) as DeliveryMethodType,
      methodPricingMode: String(method.pricing_mode ?? 'zone') as DeliveryPricingMode,
      methodFixedCharge: method.fixed_charge !== null ? Number(method.fixed_charge) : null,
      zoneBaseCharge: zone ? Number(zone.base_charge ?? 0) : null,
      zonePerKgCharge: zone && zone.per_kg_charge !== null ? Number(zone.per_kg_charge) : null,
      zonePerPackageCharge: zone && zone.per_package_charge !== null ? Number(zone.per_package_charge) : null,
      zonePerUnitCharge: zone && zone.per_unit_charge !== null ? Number(zone.per_unit_charge) : null,
      zoneHandlingSurcharge: zone ? Number(zone.handling_surcharge ?? 0) : null,
      zoneFreeAboveAmount: zone && zone.free_above_amount !== null ? Number(zone.free_above_amount) : null,
      zoneMinCharge: zone && zone.min_charge !== null ? Number(zone.min_charge) : null,
      zoneMaxCharge: zone && zone.max_charge !== null ? Number(zone.max_charge) : null,
      zonePricingConfigured: zone ? Boolean(zone.is_pricing_configured) : false,
      zoneRequired: Boolean(method.requires_address) && method.pricing_mode === 'zone',
      orderSubtotal: input.orderSubtotal,
      totalQuantity: input.totalQuantity,
      packageCount: input.packageCount,
      actualWeightKg: input.actualWeightKg ?? null,
      volumetricWeightKg,
      distanceKm: input.distanceKm ?? null,
      rules,
      deliveryMethodId: input.deliveryMethodId,
      deliveryZoneId: input.deliveryZoneId ?? null,
      courierProviderId: input.courierProviderId ?? null,
    });
  }

  async listFailureReasons() {
    const rows = await query<RowDataPacket[]>(`SELECT * FROM delivery_failure_reasons ORDER BY sort_order ASC`);
    return rows.map((r) => ({
      id: Number(r.id),
      reasonCode: String(r.reason_code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      category: String(r.category),
      requiresReschedule: Boolean(r.requires_reschedule),
      allowsReturnInitiation: Boolean(r.allows_return_initiation),
      isCustomerVisible: Boolean(r.is_customer_visible),
      isActive: Boolean(r.is_active),
    }));
  }

  async listCourierProviders() {
    const rows = await query<RowDataPacket[]>(
      `SELECT cp.*,
              (SELECT COUNT(*) FROM shipments s WHERE s.courier_provider_id = cp.id AND s.cancelled_at IS NULL) AS shipment_count
       FROM courier_providers cp
       ORDER BY cp.name_en ASC`,
    );
    return rows.map((r) => {
      const envKey = r.webhook_secret_env_key ? String(r.webhook_secret_env_key) : null;
      const envSecretConfigured = envKey ? Boolean((env as Record<string, unknown>)[envKey]) : false;
      return {
        id: Number(r.id),
        providerCode: String(r.provider_code),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        contactPerson: r.contact_person ? String(r.contact_person) : null,
        contactPhone: r.contact_phone ? String(r.contact_phone) : null,
        contactEmail: r.contact_email ? String(r.contact_email) : null,
        websiteUrl: r.website_url ? String(r.website_url) : null,
        trackingUrlTemplate: r.tracking_url_template ? String(r.tracking_url_template) : null,
        integrationMode: String(r.integration_mode),
        credentialsStatus: String(r.credentials_status),
        autoBookingEnabled: Boolean(r.auto_booking_enabled),
        webhookEnabled: Boolean(r.webhook_enabled),
        envSecretConfigured,
        codSupported: Boolean(r.cod_supported),
        maxWeightKg: r.max_weight_kg !== null ? Number(r.max_weight_kg) : null,
        volumetricDivisor: r.volumetric_divisor !== null ? Number(r.volumetric_divisor) : null,
        settlementTerms: r.settlement_terms ? String(r.settlement_terms) : null,
        isActive: Boolean(r.is_active),
        notes: r.notes ? String(r.notes) : null,
        shipmentCount: Number(r.shipment_count ?? 0),
      };
    });
  }

  async upsertCourierProvider(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id FROM courier_providers WHERE provider_code = ? LIMIT 1`,
        [String(input.providerCode)],
      );
      let id: number;
      if (existing.length > 0) {
        id = Number(existing[0].id);
        await executeWithConnection(
          conn,
          `UPDATE courier_providers
           SET name_en = ?, name_bn = ?, contact_person = ?, contact_phone = ?, contact_email = ?,
               website_url = ?, tracking_url_template = ?, integration_mode = ?, cod_supported = ?,
               max_weight_kg = ?, volumetric_divisor = ?, settlement_terms = ?, is_active = ?, notes = ?
           WHERE id = ?`,
          [
            String(input.nameEn),
            String(input.nameBn),
            input.contactPerson ?? null,
            input.contactPhone ?? null,
            input.contactEmail || null,
            input.websiteUrl ?? null,
            input.trackingUrlTemplate ?? null,
            String(input.integrationMode ?? 'manual'),
            input.codSupported === false ? 0 : 1,
            input.maxWeightKg ?? null,
            input.volumetricDivisor ?? null,
            input.settlementTerms ?? null,
            input.isActive === false ? 0 : 1,
            input.notes ?? null,
            id,
          ],
        );
      } else {
        const res = await executeWithConnection(
          conn,
          `INSERT INTO courier_providers (
            provider_code, name_en, name_bn, contact_person, contact_phone, contact_email,
            website_url, tracking_url_template, integration_mode, credentials_status,
            auto_booking_enabled, webhook_enabled, cod_supported, max_weight_kg,
            volumetric_divisor, settlement_terms, is_active, notes, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unconfigured', 0, 0, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(input.providerCode),
            String(input.nameEn),
            String(input.nameBn),
            input.contactPerson ?? null,
            input.contactPhone ?? null,
            input.contactEmail || null,
            input.websiteUrl ?? null,
            input.trackingUrlTemplate ?? null,
            String(input.integrationMode ?? 'manual'),
            input.codSupported === false ? 0 : 1,
            input.maxWeightKg ?? null,
            input.volumetricDivisor ?? null,
            input.settlementTerms ?? null,
            input.isActive === false ? 0 : 1,
            input.notes ?? null,
            actorUserId,
          ],
        );
        id = Number(res.insertId);
      }
      await writeDeliveryAuditTx(conn, {
        entityType: 'courier_provider',
        entityId: id,
        actionType: existing.length > 0 ? 'courier_updated' : 'courier_created',
        actorUserId,
        details: `Courier provider ${String(input.providerCode)} updated.`,
      });
      return { id };
    });
  }

  async listDeliveryStaff() {
    const rows = await query<RowDataPacket[]>(
      `SELECT u.id, u.full_name, u.email, u.phone,
              (SELECT COUNT(*) FROM shipments s WHERE s.assigned_staff_id = u.id AND s.status_key IN ('pending','ready_for_dispatch','dispatched','in_transit') AND s.cancelled_at IS NULL) AS active_shipments,
              (SELECT COUNT(*) FROM shipments s WHERE s.assigned_staff_id = u.id AND s.status_key = 'delivered') AS delivered_shipments,
              (SELECT COALESCE(SUM(c.collected_amount), 0) FROM cod_collections c WHERE c.collected_by_user_id = u.id AND c.custody_type = 'delivery_staff' AND c.verification_status = 'verified') AS pending_cod_amount
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE r.role_key = 'delivery_staff' AND u.status = 'active'
       ORDER BY u.full_name ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      fullName: String(r.full_name),
      email: String(r.email),
      phone: r.phone ? String(r.phone) : null,
      activeShipments: Number(r.active_shipments ?? 0),
      deliveredShipments: Number(r.delivered_shipments ?? 0),
      pendingCodAmount: roundMoney(r.pending_cod_amount ?? 0),
    }));
  }

  // ---------------- Eligible Orders & Shipments CRUD ----------------
  async listOrdersReadyForShipment() {
    const rows = await query<RowDataPacket[]>(
      `SELECT o.id, o.order_number, o.status_key, o.delivery_status_contract, o.production_status_contract,
              o.artwork_status_contract, o.customer_name_snapshot, o.customer_phone_snapshot,
              o.shipping_address_snapshot_json, o.total_amount, o.paid_amount, o.due_amount,
              o.delivery_method_id, o.delivery_zone_id, o.delivery_charge, o.expected_delivery_date
       FROM orders o
       WHERE o.status_key NOT IN ('cancelled','rejected','refunded','completed')
       ORDER BY
         CASE WHEN o.delivery_status_contract = 'ready_for_dispatch' THEN 0 ELSE 1 END,
         o.id DESC
       LIMIT 100`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      orderNumber: String(r.order_number),
      statusKey: String(r.status_key),
      deliveryStatusContract: String(r.delivery_status_contract ?? 'pending'),
      productionStatusContract: String(r.production_status_contract ?? 'not_started'),
      customerName: String(r.customer_name_snapshot),
      customerPhone: String(r.customer_phone_snapshot),
      shippingAddress: parseJsonSafe<Record<string, unknown>>(r.shipping_address_snapshot_json, {}),
      totalAmount: roundMoney(r.total_amount ?? 0),
      paidAmount: roundMoney(r.paid_amount ?? 0),
      dueAmount: roundMoney(r.due_amount ?? 0),
      deliveryMethodId: r.delivery_method_id ? Number(r.delivery_method_id) : null,
      deliveryZoneId: r.delivery_zone_id ? Number(r.delivery_zone_id) : null,
      deliveryCharge: roundMoney(r.delivery_charge ?? 0),
      expectedDeliveryDate: r.expected_delivery_date ? String(r.expected_delivery_date) : null,
    }));
  }

  async listShipments(params: {
    status?: string;
    courierId?: number;
    staffId?: number;
    zoneId?: number;
    codOnly?: boolean;
    q?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    pageSize?: number;
    canViewCosts: boolean;
  }) {
    const conditions: string[] = [];
    const values: SqlParam[] = [];

    if (params.status && isCanonicalDeliveryStatus(params.status)) {
      conditions.push('s.status_key = ?');
      values.push(params.status);
    }
    if (params.courierId) {
      conditions.push('s.courier_provider_id = ?');
      values.push(params.courierId);
    }
    if (params.staffId) {
      conditions.push('s.assigned_staff_id = ?');
      values.push(params.staffId);
    }
    if (params.zoneId) {
      conditions.push('s.delivery_zone_id = ?');
      values.push(params.zoneId);
    }
    if (params.codOnly) {
      conditions.push('s.cod_amount > 0');
    }
    if (params.dateFrom) {
      conditions.push('COALESCE(s.scheduled_dispatch_date, DATE(s.created_at)) >= ?');
      values.push(params.dateFrom);
    }
    if (params.dateTo) {
      conditions.push('COALESCE(s.scheduled_dispatch_date, DATE(s.created_at)) <= ?');
      values.push(params.dateTo);
    }
    if (params.q?.trim()) {
      const like = `%${params.q.trim()}%`;
      conditions.push('(s.shipment_number LIKE ? OR s.tracking_reference LIKE ? OR o.order_number LIKE ? OR s.recipient_name LIKE ? OR s.recipient_phone LIKE ?)');
      values.push(like, like, like, like, like);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
    const offset = (page - 1) * pageSize;

    const countRows = await query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM shipments s JOIN orders o ON o.id = s.order_id ${where}`,
      values,
    );
    const rows = await query<RowDataPacket[]>(
      `SELECT s.*, o.order_number, o.payment_status AS order_payment_status,
              dm.name_en AS method_name_en, dm.name_bn AS method_name_bn, dm.method_type,
              dz.name_en AS zone_name_en, dz.name_bn AS zone_name_bn,
              cp.name_en AS courier_name_en, cp.tracking_url_template,
              u.full_name AS assigned_staff_name
       FROM shipments s
       JOIN orders o ON o.id = s.order_id
       JOIN delivery_methods dm ON dm.id = s.delivery_method_id
       LEFT JOIN delivery_zones dz ON dz.id = s.delivery_zone_id
       LEFT JOIN courier_providers cp ON cp.id = s.courier_provider_id
       LEFT JOIN users u ON u.id = s.assigned_staff_id
       ${where}
       ORDER BY s.id DESC
       LIMIT ? OFFSET ?`,
      [...values, pageSize, offset],
    );

    return {
      total: Number(countRows[0]?.total ?? 0),
      page,
      pageSize,
      items: rows.map((r) => ({
        id: Number(r.id),
        shipmentNumber: String(r.shipment_number),
        dispatchNumber: r.dispatch_number ? String(r.dispatch_number) : null,
        challanNumber: r.challan_number ? String(r.challan_number) : null,
        orderId: Number(r.order_id),
        orderNumber: String(r.order_number),
        orderPaymentStatus: String(r.order_payment_status),
        deliveryMethodId: Number(r.delivery_method_id),
        methodNameEn: String(r.method_name_en),
        methodNameBn: String(r.method_name_bn),
        methodType: String(r.method_type),
        deliveryType: String(r.delivery_type ?? 'standard'),
        deliveryZoneId: r.delivery_zone_id ? Number(r.delivery_zone_id) : null,
        zoneNameEn: r.zone_name_en ? String(r.zone_name_en) : null,
        courierProviderId: r.courier_provider_id ? Number(r.courier_provider_id) : null,
        courierName: r.courier_name_en ? String(r.courier_name_en) : r.courier_name ? String(r.courier_name) : null,
        trackingReference: r.tracking_reference ? String(r.tracking_reference) : null,
        trackingUrl: buildSafeCourierTrackingUrl(
          r.tracking_url_template ? String(r.tracking_url_template) : null,
          r.tracking_reference ? String(r.tracking_reference) : null,
        ),
        assignedStaffId: r.assigned_staff_id ? Number(r.assigned_staff_id) : null,
        assignedStaffName: r.assigned_staff_name ? String(r.assigned_staff_name) : null,
        statusKey: String(r.status_key) as DeliveryStatusKey,
        priority: String(r.priority ?? 'normal'),
        recipientName: String(r.recipient_name),
        recipientPhone: String(r.recipient_phone),
        packageCount: Number(r.package_count ?? 1),
        totalWeightKg: r.total_weight_kg !== null ? Number(r.total_weight_kg) : null,
        weightIsEstimated: Boolean(r.weight_is_estimated),
        deliveryCharge: roundMoney(r.delivery_charge ?? 0),
        codAmount: roundMoney(r.cod_amount ?? 0),
        codCollectedAmount: roundMoney(r.cod_collected_amount ?? 0),
        codStatus: String(r.cod_status ?? 'not_applicable'),
        deliveryCostActual: params.canViewCosts && r.delivery_cost_actual !== null ? roundMoney(r.delivery_cost_actual) : null,
        scheduledDispatchDate: r.scheduled_dispatch_date ? String(r.scheduled_dispatch_date) : null,
        expectedDeliveryDate: r.expected_delivery_date ? String(r.expected_delivery_date) : null,
        expectedDeliveryEndDate: r.expected_delivery_end_date ? String(r.expected_delivery_end_date) : null,
        dispatchedAt: r.dispatched_at ? String(r.dispatched_at) : null,
        deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
        cancelledAt: r.cancelled_at ? String(r.cancelled_at) : null,
        createdAt: String(r.created_at),
      })),
    };
  }

  async getShipmentDetail(shipmentId: number, opts: { canViewCosts: boolean; scopedStaffUserId?: number; scopedCustomerId?: number }) {
    const rows = await query<RowDataPacket[]>(
      `SELECT s.*, o.order_number, o.customer_id, o.payment_status AS order_payment_status,
              o.total_amount AS order_total_amount, o.paid_amount AS order_paid_amount, o.due_amount AS order_due_amount,
              dm.name_en AS method_name_en, dm.name_bn AS method_name_bn, dm.method_type,
              dz.name_en AS zone_name_en, dz.name_bn AS zone_name_bn,
              cp.name_en AS courier_name_en, cp.tracking_url_template,
              u.full_name AS assigned_staff_name
       FROM shipments s
       JOIN orders o ON o.id = s.order_id
       JOIN delivery_methods dm ON dm.id = s.delivery_method_id
       LEFT JOIN delivery_zones dz ON dz.id = s.delivery_zone_id
       LEFT JOIN courier_providers cp ON cp.id = s.courier_provider_id
       LEFT JOIN users u ON u.id = s.assigned_staff_id
       WHERE s.id = ? LIMIT 1`,
      [shipmentId],
    );
    if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
    const r = rows[0];

    if (opts.scopedStaffUserId && Number(r.assigned_staff_id) !== opts.scopedStaffUserId) {
      throw new AppError('You are not assigned to this shipment.', 403, 'SHIPMENT_ACCESS_DENIED');
    }
    if (opts.scopedCustomerId && Number(r.customer_id) !== opts.scopedCustomerId) {
      throw new AppError('You do not have access to this shipment.', 403, 'SHIPMENT_ACCESS_DENIED');
    }

    const [items, packages, history, attempts, evidence, bookings, codCollections, returns, incidents] =
      await Promise.all([
        query<RowDataPacket[]>(
          `SELECT si.*, oi.product_name_en_snapshot, oi.product_name_bn_snapshot, oi.quantity AS ordered_qty
           FROM shipment_items si
           JOIN order_items oi ON oi.id = si.order_item_id
           WHERE si.shipment_id = ?`,
          [shipmentId],
        ),
        query<RowDataPacket[]>(`SELECT * FROM shipment_packages WHERE shipment_id = ? ORDER BY package_number ASC`, [shipmentId]),
        query<RowDataPacket[]>(
          `SELECT h.*, u.full_name AS actor_name
           FROM delivery_status_history h
           LEFT JOIN users u ON u.id = h.changed_by
           WHERE h.shipment_id = ? ${opts.scopedCustomerId ? 'AND h.is_customer_visible = 1' : ''}
           ORDER BY h.id ASC`,
          [shipmentId],
        ),
        query<RowDataPacket[]>(
          `SELECT a.*, u.full_name AS recorded_by_name
           FROM delivery_attempts a
           LEFT JOIN users u ON u.id = a.recorded_by
           WHERE a.shipment_id = ?
           ORDER BY a.attempt_number ASC`,
          [shipmentId],
        ),
        query<RowDataPacket[]>(
          `SELECT id, evidence_uuid, category, original_name, mime_type, file_size_bytes, notes, created_at
           FROM delivery_evidence WHERE shipment_id = ? ORDER BY id DESC`,
          [shipmentId],
        ),
        opts.scopedCustomerId
          ? Promise.resolve([] as RowDataPacket[])
          : query<RowDataPacket[]>(
              `SELECT b.*, cp.name_en AS courier_name_en FROM courier_bookings b
               JOIN courier_providers cp ON cp.id = b.courier_provider_id
               WHERE b.shipment_id = ? ORDER BY b.id DESC`,
              [shipmentId],
            ),
        opts.scopedCustomerId
          ? Promise.resolve([] as RowDataPacket[])
          : query<RowDataPacket[]>(`SELECT * FROM cod_collections WHERE shipment_id = ? ORDER BY id DESC`, [shipmentId]),
        query<RowDataPacket[]>(`SELECT * FROM shipment_returns WHERE shipment_id = ? ORDER BY id DESC`, [shipmentId]),
        opts.scopedCustomerId
          ? Promise.resolve([] as RowDataPacket[])
          : query<RowDataPacket[]>(`SELECT * FROM shipment_incidents WHERE shipment_id = ? ORDER BY id DESC`, [shipmentId]),
      ]);

    const addressSnapshot = parseJsonSafe<Record<string, unknown>>(r.delivery_address_snapshot_json, {});
    return {
      id: Number(r.id),
      shipmentNumber: String(r.shipment_number),
      dispatchNumber: r.dispatch_number ? String(r.dispatch_number) : null,
      challanNumber: r.challan_number ? String(r.challan_number) : null,
      podNumber: r.pod_number ? String(r.pod_number) : null,
      orderId: Number(r.order_id),
      orderNumber: String(r.order_number),
      orderPaymentStatus: String(r.order_payment_status),
      orderTotalAmount: roundMoney(r.order_total_amount ?? 0),
      orderPaidAmount: roundMoney(r.order_paid_amount ?? 0),
      orderDueAmount: roundMoney(r.order_due_amount ?? 0),
      deliveryMethodId: Number(r.delivery_method_id),
      methodNameEn: String(r.method_name_en),
      methodNameBn: String(r.method_name_bn),
      methodType: String(r.method_type),
      deliveryType: String(r.delivery_type ?? 'standard'),
      zoneNameEn: r.zone_name_en ? String(r.zone_name_en) : null,
      courierProviderId: r.courier_provider_id ? Number(r.courier_provider_id) : null,
      courierName: r.courier_name_en ? String(r.courier_name_en) : r.courier_name ? String(r.courier_name) : null,
      consignmentNumber: r.consignment_number ? String(r.consignment_number) : null,
      trackingReference: r.tracking_reference ? String(r.tracking_reference) : null,
      trackingUrl: buildSafeCourierTrackingUrl(
        r.tracking_url_template ? String(r.tracking_url_template) : null,
        r.tracking_reference ? String(r.tracking_reference) : null,
      ),
      assignedStaffId: r.assigned_staff_id ? Number(r.assigned_staff_id) : null,
      assignedStaffName: r.assigned_staff_name ? String(r.assigned_staff_name) : null,
      statusKey: String(r.status_key) as DeliveryStatusKey,
      priority: String(r.priority ?? 'normal'),
      recipientName: String(r.recipient_name),
      recipientPhone: String(r.recipient_phone),
      authorizedRecipientName: r.authorized_recipient_name ? String(r.authorized_recipient_name) : null,
      deliveryAddressSnapshot: addressSnapshot,
      formattedAddress: formatAddressSnapshot(addressSnapshot),
      packageCount: Number(r.package_count ?? 1),
      totalWeightKg: r.total_weight_kg !== null ? Number(r.total_weight_kg) : null,
      volumetricWeightKg: r.volumetric_weight_kg !== null ? Number(r.volumetric_weight_kg) : null,
      weightIsEstimated: Boolean(r.weight_is_estimated),
      deliveryCharge: roundMoney(r.delivery_charge ?? 0),
      codAmount: roundMoney(r.cod_amount ?? 0),
      codExpectedAmount: roundMoney(r.cod_expected_amount ?? 0),
      codCollectedAmount: roundMoney(r.cod_collected_amount ?? 0),
      codStatus: String(r.cod_status ?? 'not_applicable'),
      deliveryCostEstimated: opts.canViewCosts && r.delivery_cost_estimated !== null ? roundMoney(r.delivery_cost_estimated) : null,
      deliveryCostActual: opts.canViewCosts && r.delivery_cost_actual !== null ? roundMoney(r.delivery_cost_actual) : null,
      scheduledDispatchDate: r.scheduled_dispatch_date ? String(r.scheduled_dispatch_date) : null,
      requestedDeliveryDate: r.requested_delivery_date ? String(r.requested_delivery_date) : null,
      deliveryTimeWindow: r.delivery_time_window ? String(r.delivery_time_window) : null,
      expectedDeliveryDate: r.expected_delivery_date ? String(r.expected_delivery_date) : null,
      expectedDeliveryEndDate: r.expected_delivery_end_date ? String(r.expected_delivery_end_date) : null,
      pickupLocation: r.pickup_location ? String(r.pickup_location) : null,
      pickupInstructions: r.pickup_instructions ? String(r.pickup_instructions) : null,
      specialInstructions: r.special_instructions ? String(r.special_instructions) : null,
      customerNotes: r.customer_notes ? String(r.customer_notes) : null,
      internalNotes: opts.scopedCustomerId ? null : r.internal_notes ? String(r.internal_notes) : null,
      proofSignatureName: r.proof_signature_name ? String(r.proof_signature_name) : null,
      proofNote: r.proof_note ? String(r.proof_note) : null,
      dispatchedAt: r.dispatched_at ? String(r.dispatched_at) : null,
      handoverAt: r.handover_at ? String(r.handover_at) : null,
      handoverReceivedBy: r.handover_received_by ? String(r.handover_received_by) : null,
      deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
      cancelledAt: r.cancelled_at ? String(r.cancelled_at) : null,
      cancellationReason: r.cancellation_reason ? String(r.cancellation_reason) : null,
      revenueEventStatus: String(r.revenue_event_status ?? 'not_triggered'),
      cogsEventStatus: String(r.cogs_event_status ?? 'not_triggered'),
      items: items.map((i) => ({
        id: Number(i.id),
        orderItemId: Number(i.order_item_id),
        productNameEn: String(i.product_name_en_snapshot),
        productNameBn: String(i.product_name_bn_snapshot),
        orderedQty: Number(i.ordered_qty ?? 0),
        quantityShipped: Number(i.quantity_shipped ?? 0),
        quantityDelivered: Number(i.quantity_delivered ?? 0),
        quantityReturned: Number(i.quantity_returned ?? 0),
        quantityDamaged: Number(i.quantity_damaged ?? 0),
        productionPackageId: i.production_package_id ? Number(i.production_package_id) : null,
        packagingType: i.packaging_type ? String(i.packaging_type) : null,
        lineWeightKg: i.line_weight_kg !== null ? Number(i.line_weight_kg) : null,
      })),
      packages: packages.map((p) => ({
        id: Number(p.id),
        packageCode: String(p.package_code),
        packageNumber: Number(p.package_number),
        packagingType: String(p.packaging_type),
        contentsDescription: p.contents_description ? String(p.contents_description) : null,
        itemQuantity: Number(p.item_quantity),
        actualWeightKg: p.actual_weight_kg !== null ? Number(p.actual_weight_kg) : null,
        estimatedWeightKg: p.estimated_weight_kg !== null ? Number(p.estimated_weight_kg) : null,
        lengthCm: p.length_cm !== null ? Number(p.length_cm) : null,
        widthCm: p.width_cm !== null ? Number(p.width_cm) : null,
        heightCm: p.height_cm !== null ? Number(p.height_cm) : null,
        volumetricWeightKg: p.volumetric_weight_kg !== null ? Number(p.volumetric_weight_kg) : null,
        isFragile: Boolean(p.is_fragile),
        barcodeValue: String(p.barcode_value),
      })),
      timeline: history.map((h) => ({
        id: Number(h.id),
        fromStatusKey: h.from_status_key ? String(h.from_status_key) : null,
        toStatusKey: String(h.to_status_key),
        source: String(h.source ?? 'admin'),
        reason: h.reason ? String(h.reason) : null,
        notes: h.notes ? String(h.notes) : null,
        actorName: h.actor_name ? String(h.actor_name) : null,
        createdAt: String(h.created_at),
      })),
      attempts: attempts.map((a) => ({
        id: Number(a.id),
        attemptNumber: Number(a.attempt_number),
        outcome: String(a.outcome),
        failureReasonCode: a.failure_reason_code ? String(a.failure_reason_code) : null,
        customerContactOutcome: String(a.customer_contact_outcome ?? 'not_attempted'),
        rescheduledTo: a.rescheduled_to ? String(a.rescheduled_to) : null,
        notes: a.notes ? String(a.notes) : null,
        recordedByName: a.recorded_by_name ? String(a.recorded_by_name) : null,
        attemptedAt: String(a.attempted_at),
      })),
      evidence: evidence.map((e) => ({
        id: Number(e.id),
        evidenceUuid: String(e.evidence_uuid),
        category: String(e.category),
        originalName: String(e.original_name),
        mimeType: String(e.mime_type),
        fileSizeBytes: Number(e.file_size_bytes),
        notes: e.notes ? String(e.notes) : null,
        createdAt: String(e.created_at),
      })),
      bookings: bookings.map((b) => ({
        id: Number(b.id),
        courierNameEn: String(b.courier_name_en),
        bookingMode: String(b.booking_mode),
        bookingStatus: String(b.booking_status),
        consignmentNumber: b.consignment_number ? String(b.consignment_number) : null,
        trackingNumber: b.tracking_number ? String(b.tracking_number) : null,
        receiptReference: b.receipt_reference ? String(b.receipt_reference) : null,
        bookedDeliveryCharge: opts.canViewCosts && b.booked_delivery_charge !== null ? roundMoney(b.booked_delivery_charge) : null,
        bookedCodAmount: roundMoney(b.booked_cod_amount ?? 0),
        bookingDate: String(b.booking_date),
      })),
      codCollections: codCollections.map((c) => ({
        id: Number(c.id),
        collectionNumber: String(c.collection_number),
        custodyType: String(c.custody_type),
        expectedAmount: roundMoney(c.expected_amount ?? 0),
        collectedAmount: roundMoney(c.collected_amount ?? 0),
        shortfallAmount: roundMoney(c.shortfall_amount ?? 0),
        isPartial: Boolean(c.is_partial),
        collectionMethod: String(c.collection_method),
        verificationStatus: String(c.verification_status),
        collectedAt: String(c.collected_at),
      })),
      returns: returns.map((ret) => ({
        id: Number(ret.id),
        returnNumber: String(ret.return_number),
        returnType: String(ret.return_type),
        reasonDescription: String(ret.reason_description),
        status: String(ret.status),
        inspectionCondition: String(ret.inspection_condition),
        inventoryDisposition: String(ret.inventory_disposition),
        createdAt: String(ret.created_at),
      })),
      incidents: incidents.map((inc) => ({
        id: Number(inc.id),
        incidentNumber: String(inc.incident_number),
        incidentType: String(inc.incident_type),
        affectedQuantity: Number(inc.affected_quantity),
        description: String(inc.description),
        responsibleParty: String(inc.responsible_party),
        investigationStatus: String(inc.investigation_status),
        createdAt: String(inc.created_at),
      })),
    };
  }

  async createShipment(input: Record<string, any>, actorUserId: number, ipAddress?: string | null) {
    return withTransaction(async (conn) => {
      const orderId = Number(input.orderId);
      const orderRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT o.*, c.user_id AS customer_user_id
         FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.id = ? FOR UPDATE`,
        [orderId],
      );
      if (orderRows.length === 0) throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
      const order = orderRows[0];

      const methodRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM delivery_methods WHERE id = ? AND is_active = 1 LIMIT 1`,
        [Number(input.deliveryMethodId)],
      );
      if (methodRows.length === 0) throw new AppError('Active delivery method not found.', 404, 'DELIVERY_METHOD_NOT_FOUND');
      const method = methodRows[0];

      // Check existing active allocations to prevent duplicate shipment quantities
      const itemsInput = input.items as Array<{
        orderItemId: number;
        quantityShipped: number;
        productionPackageId?: number | null;
        finishedGoodsReceiptId?: number | null;
        packagingType?: string;
        lineWeightKg?: number | null;
      }>;

      const orderItemRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, quantity FROM order_items WHERE order_id = ? FOR UPDATE`,
        [orderId],
      );
      const orderedMap = new Map(orderItemRows.map((r) => [Number(r.id), Number(r.quantity)]));

      const allocRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT si.order_item_id, COALESCE(SUM(si.quantity_shipped - si.quantity_returned), 0) AS allocated_qty
         FROM shipment_items si
         JOIN shipments s ON s.id = si.shipment_id
         WHERE s.order_id = ? AND s.cancelled_at IS NULL
         GROUP BY si.order_item_id`,
        [orderId],
      );
      const allocatedMap = new Map(allocRows.map((r) => [Number(r.order_item_id), Number(r.allocated_qty)]));

      let totalOrdered = 0;
      let totalAllocated = 0;
      let totalRequested = 0;
      for (const it of itemsInput) {
        const ordered = orderedMap.get(it.orderItemId);
        if (ordered === undefined) {
          throw new AppError(`Order item #${it.orderItemId} does not belong to order #${orderId}.`, 422, 'ORDER_ITEM_MISMATCH');
        }
        const already = allocatedMap.get(it.orderItemId) ?? 0;
        if (it.quantityShipped > ordered - already) {
          throw new AppError(
            `Quantity (${it.quantityShipped}) exceeds remaining eligible quantity (${ordered - already}) for item #${it.orderItemId}.`,
            422,
            'EXCEEDS_REMAINING_QUANTITY',
          );
        }
        totalOrdered += ordered;
        totalAllocated += already;
        totalRequested += it.quantityShipped;
      }

      // Compute authoritative COD limit
      const existingCodRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT COALESCE(SUM(cod_amount), 0) AS active_cod
         FROM shipments WHERE order_id = ? AND cancelled_at IS NULL AND cod_status NOT IN ('reconciled','remitted')`,
        [orderId],
      );
      const codCalc = calculateEligibleCodAmount({
        invoiceOrOrderTotal: Number(order.total_amount ?? 0),
        verifiedAdvancePayments: Number(order.paid_amount ?? 0),
        allocatedPayments: 0,
        approvedCreditNotes: 0,
        refundAdjustments: 0,
        deliveryCharge: Number(order.delivery_charge ?? 0),
        deliveryChargeAlreadyInTotal: true,
        codServiceFee: 0,
        previouslyCollectedCod: 0,
        otherActiveShipmentCodCommitments: Number(existingCodRows[0]?.active_cod ?? 0),
      });

      const requestedCod = roundMoney(Number(input.codAmount ?? 0));
      const addressSnapshot =
        (input.deliveryAddress as Record<string, unknown> | undefined) ??
        parseJsonSafe<Record<string, unknown>>(order.shipping_address_snapshot_json, {});

      const eligibility = evaluateShipmentEligibility({
        orderStatusKey: String(order.status_key),
        isOnHold: String(order.status_key) === 'on_hold',
        hasBlockingCancellationRequest: false,
        requiresArtwork: Boolean(order.requires_artwork),
        artworkStatusContract: String(order.artwork_status_contract ?? 'not_required'),
        productionStatusContract: String(order.production_status_contract ?? 'not_started'),
        productionCompleted:
          Boolean(input.replacementForShipmentId) ||
          ['handover_ready', 'completed'].includes(String(order.production_status_contract ?? '')) ||
          ['ready_for_delivery', 'dispatched', 'delivered'].includes(String(order.status_key)),
        qcReleased:
          Boolean(input.replacementForShipmentId) ||
          ['handover_ready', 'completed'].includes(String(order.production_status_contract ?? '')) ||
          ['ready_for_delivery', 'dispatched', 'delivered'].includes(String(order.status_key)),
        acceptedFinishedQty: totalRequested,
        packagedQty: totalRequested,
        requestedShipQty: totalRequested,
        alreadyAllocatedQty: totalAllocated,
        orderedQty: totalOrdered,
        hasValidAddress: Boolean(addressSnapshot && (addressSnapshot.addressLine1 || addressSnapshot.district)),
        requiresAddress: Boolean(method.requires_address),
        hasApprovedDeliveryMethod: true,
        stockCheckRequired: false,
        availableStockQty: totalRequested,
        requiredAdvanceAmount: 0,
        verifiedPaidAmount: Number(order.paid_amount ?? 0),
        hasAuthorizedCreditTerms: true,
        isCodAllowed: Boolean(method.cod_allowed),
        codAmountRequested: requestedCod,
        orderDueAmount: codCalc.maxEligibleCodAmount,
      });

      if (!eligibility.eligible) {
        const first = eligibility.issues.find((i) => i.severity === 'blocking');
        throw new AppError(first?.messageEn || 'Shipment is not eligible.', 422, first?.code || 'SHIPMENT_NOT_ELIGIBLE');
      }

      const shipmentNumber = await allocateNextDocumentNumber(conn, 'shipment');
      const { rawToken, tokenHash } = generateOpaqueTrackingToken();

      const pkgsInput = (input.packages as Array<Record<string, any>> | undefined) ?? [];
      const packageCount = pkgsInput.length > 0 ? pkgsInput.length : 1;
      const totalWeightKg = pkgsInput.reduce(
        (acc, p) => acc + Number(p.actualWeightKg ?? p.estimatedWeightKg ?? 0),
        0,
      );
      const hasActualWeight = pkgsInput.some((p) => p.actualWeightKg != null && Number(p.actualWeightKg) > 0);
      const initialStatus: DeliveryStatusKey = 'ready_for_dispatch';

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO shipments (
          shipment_number, tracking_token_hash, order_id, delivery_method_id, delivery_type,
          delivery_zone_id, courier_provider_id, courier_service_id, assigned_staff_id, warehouse_id,
          status_key, priority, package_count, total_weight_kg, weight_is_estimated,
          delivery_charge, cod_amount, cod_expected_amount, cod_status,
          recipient_name, recipient_phone, authorized_recipient_name, delivery_address_snapshot_json,
          scheduled_dispatch_date, requested_delivery_date, delivery_time_window,
          expected_delivery_date, expected_delivery_end_date,
          pickup_location, pickup_instructions, special_instructions, customer_notes, internal_notes,
          is_partial_shipment, replacement_for_shipment_id, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          shipmentNumber,
          tokenHash,
          orderId,
          Number(input.deliveryMethodId),
          String(input.deliveryType ?? (method.method_type === 'store_pickup' ? 'customer_pickup' : method.method_type === 'courier' ? 'courier' : 'local_delivery')),
          input.deliveryZoneId ?? order.delivery_zone_id ?? null,
          input.courierProviderId ?? null,
          input.courierServiceId ?? null,
          input.assignedStaffId ?? null,
          input.warehouseId ?? null,
          initialStatus,
          String(input.priority ?? 'normal'),
          packageCount,
          totalWeightKg > 0 ? roundWeight(totalWeightKg) : null,
          hasActualWeight ? 0 : 1,
          roundMoney(Number(input.deliveryCharge ?? order.delivery_charge ?? 0)),
          requestedCod,
          requestedCod,
          requestedCod > 0 ? 'pending' : 'not_applicable',
          sanitizePlainText(String(input.recipientName ?? order.customer_name_snapshot), 150) || String(order.customer_name_snapshot),
          sanitizePlainText(String(input.recipientPhone ?? order.customer_phone_snapshot), 30) || String(order.customer_phone_snapshot),
          input.authorizedRecipientName ? sanitizePlainText(String(input.authorizedRecipientName), 150) : null,
          JSON.stringify(addressSnapshot),
          input.scheduledDispatchDate ?? null,
          input.requestedDeliveryDate ?? null,
          input.deliveryTimeWindow ?? null,
          input.expectedDeliveryDate ?? order.expected_delivery_date ?? null,
          input.expectedDeliveryEndDate ?? null,
          input.pickupLocation ?? (method.method_type === 'store_pickup' ? 'Laksam Bypass, Cumilla, Bangladesh (01575820538)' : null),
          input.pickupInstructions ?? null,
          input.specialInstructions ?? null,
          input.customerNotes ?? null,
          input.internalNotes ?? null,
          totalRequested < totalOrdered ? 1 : 0,
          input.replacementForShipmentId ?? null,
          actorUserId,
        ],
      );
      const shipmentId = Number(ins.insertId);

      for (const it of itemsInput) {
        await executeWithConnection(
          conn,
          `INSERT INTO shipment_items (
            shipment_id, order_item_id, production_package_id, finished_goods_receipt_id,
            quantity_shipped, packaging_type, line_weight_kg
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            shipmentId,
            it.orderItemId,
            it.productionPackageId ?? null,
            it.finishedGoodsReceiptId ?? null,
            it.quantityShipped,
            it.packagingType ?? null,
            it.lineWeightKg ?? null,
          ],
        );
      }

      if (pkgsInput.length > 0) {
        let idx = 1;
        for (const p of pkgsInput) {
          const pkgCode = await allocateNextDocumentNumber(conn, 'production_package');
          await executeWithConnection(
            conn,
            `INSERT INTO shipment_packages (
              shipment_id, production_package_id, package_code, package_number, packaging_type,
              contents_description, item_quantity, actual_weight_kg, estimated_weight_kg,
              length_cm, width_cm, height_cm, is_fragile, handling_instructions, barcode_value
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              shipmentId,
              p.productionPackageId ?? null,
              pkgCode,
              idx++,
              String(p.packagingType ?? 'carton'),
              p.contentsDescription ?? null,
              Number(p.itemQuantity ?? 1),
              p.actualWeightKg ?? null,
              p.estimatedWeightKg ?? null,
              p.lengthCm ?? null,
              p.widthCm ?? null,
              p.heightCm ?? null,
              p.isFragile ? 1 : 0,
              p.handlingInstructions ?? null,
              pkgCode,
            ],
          );
        }
      } else {
        const pkgCode = await allocateNextDocumentNumber(conn, 'production_package');
        await executeWithConnection(
          conn,
          `INSERT INTO shipment_packages (
            shipment_id, package_code, package_number, packaging_type, item_quantity, barcode_value
          ) VALUES (?, ?, 1, 'carton', ?, ?)`,
          [shipmentId, pkgCode, totalRequested, pkgCode],
        );
      }

      await executeWithConnection(
        conn,
        `INSERT INTO delivery_status_history (
          shipment_id, from_status_key, to_status_key, changed_by, source, reason, notes, is_customer_visible
        ) VALUES (?, NULL, ?, ?, 'admin', 'Shipment created', ?, 1)`,
        [shipmentId, initialStatus, actorUserId, `Shipment ${shipmentNumber} prepared for order ${String(order.order_number)}`],
      );

      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'shipment',
        entityId: shipmentId,
        actionType: 'shipment_created',
        actorUserId,
        details: `Created shipment ${shipmentNumber} for order ${String(order.order_number)} (qty: ${totalRequested}).`,
        ipAddress: ipAddress ?? null,
      });

      await emitDeliveryNotificationTx(conn, {
        recipientUserId: order.customer_user_id ? Number(order.customer_user_id) : null,
        eventKey: 'shipment_created',
        titleEn: `Shipment Prepared (${shipmentNumber})`,
        titleBn: `শিপমেন্ট প্রস্তুত (${shipmentNumber})`,
        bodyEn: `Your shipment for order ${String(order.order_number)} is ready for dispatch.`,
        bodyBn: `আপনার অর্ডার ${String(order.order_number)}-এর শিপমেন্ট পাঠানোর জন্য প্রস্তুত।`,
        referenceId: shipmentId,
      });

      await syncOrderFromShipmentsTx(conn, orderId, actorUserId, `Shipment ${shipmentNumber} created`);
      return { id: shipmentId, shipmentNumber, trackingToken: rawToken, statusKey: initialStatus };
    });
  }

  async assignStaff(shipmentId: number, assignedStaffId: number | null, reason: string | null, actorUserId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, shipment_number, assigned_staff_id, status_key FROM shipments WHERE id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
      const prev = rows[0].assigned_staff_id ? Number(rows[0].assigned_staff_id) : null;

      if (assignedStaffId !== null) {
        const staffRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
           WHERE u.id = ? AND u.status = 'active' AND r.role_key = 'delivery_staff' LIMIT 1`,
          [assignedStaffId],
        );
        if (staffRows.length === 0) {
          throw new AppError('Selected user is not an active delivery staff member.', 422, 'INVALID_DELIVERY_STAFF');
        }
      }

      await executeWithConnection(
        conn,
        `UPDATE shipments SET assigned_staff_id = ? WHERE id = ?`,
        [assignedStaffId, shipmentId],
      );
      const actionType = assignedStaffId === null ? 'unassigned' : prev ? 'reassigned' : 'assigned';
      await executeWithConnection(
        conn,
        `INSERT INTO shipment_assignments (shipment_id, previous_staff_id, assigned_staff_id, action_type, reason, assigned_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [shipmentId, prev, assignedStaffId, actionType, reason, actorUserId],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'shipment',
        entityId: shipmentId,
        actionType: `staff_${actionType}`,
        actorUserId,
        details: `Staff ${actionType} on ${String(rows[0].shipment_number)}.`,
      });
      await emitDeliveryNotificationTx(conn, {
        recipientUserId: assignedStaffId,
        eventKey: 'shipment_assigned',
        titleEn: `New Delivery Assigned (${String(rows[0].shipment_number)})`,
        titleBn: `নতুন ডেলিভারি নির্ধারিত (${String(rows[0].shipment_number)})`,
        bodyEn: `You have been assigned shipment ${String(rows[0].shipment_number)}.`,
        bodyBn: `আপনাকে শিপমেন্ট ${String(rows[0].shipment_number)} নির্ধারণ করা হয়েছে।`,
        referenceId: shipmentId,
      });
      return { shipmentId, assignedStaffId, actionType };
    });
  }

  async scheduleShipment(
    shipmentId: number,
    input: { scheduleType: string; scheduledDate: string; timeWindow?: string | null; isConfirmed: boolean; priority: string; reason?: string | null },
    actorUserId: number,
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, shipment_number, scheduled_dispatch_date, delivery_time_window FROM shipments WHERE id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');

      await executeWithConnection(
        conn,
        `INSERT INTO delivery_schedules (
          shipment_id, schedule_type, scheduled_date, time_window, is_confirmed, priority,
          previous_date, previous_time_window, reason, requested_by, approved_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          shipmentId,
          input.scheduleType,
          input.scheduledDate,
          input.timeWindow ?? null,
          input.isConfirmed ? 1 : 0,
          input.priority,
          rows[0].scheduled_dispatch_date ?? null,
          rows[0].delivery_time_window ?? null,
          input.reason ?? null,
          actorUserId,
          input.isConfirmed ? actorUserId : null,
        ],
      );

      await executeWithConnection(
        conn,
        `UPDATE shipments SET scheduled_dispatch_date = ?, delivery_time_window = ?, priority = ? WHERE id = ?`,
        [input.scheduledDate, input.timeWindow ?? null, input.priority, shipmentId],
      );

      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'shipment',
        entityId: shipmentId,
        actionType: 'shipment_scheduled',
        actorUserId,
        details: `Scheduled ${input.scheduleType} for ${input.scheduledDate}.`,
      });
      return { shipmentId, scheduledDate: input.scheduledDate };
    });
  }

  async dispatchShipment(
    shipmentId: number,
    input: { handoverReceivedBy?: string | null; actualDeliveryCost?: number | null; notes?: string | null },
    actorUserId: number,
    source: 'admin' | 'delivery_staff' = 'admin',
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT s.*, o.order_number, c.user_id AS customer_user_id
         FROM shipments s JOIN orders o ON o.id = s.order_id LEFT JOIN customers c ON c.id = o.customer_id
         WHERE s.id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
      const ship = rows[0];
      const fromStatus = String(ship.status_key) as DeliveryStatusKey;

      const check = validateDeliveryTransition(fromStatus, 'dispatched');
      if (!check.allowed) throw new AppError(check.messageEn, 422, check.code);

      const dispatchNumber = ship.dispatch_number || (await allocateNextDocumentNumber(conn, 'dispatch'));
      const challanNumber = ship.challan_number || (await allocateNextDocumentNumber(conn, 'delivery_challan'));

      await executeWithConnection(
        conn,
        `UPDATE shipments
         SET status_key = 'dispatched', dispatch_number = ?, challan_number = ?,
             dispatched_at = NOW(), handover_at = NOW(), handover_by = ?,
             handover_received_by = ?, delivery_cost_actual = COALESCE(?, delivery_cost_actual),
             dispatched_by = ?
         WHERE id = ?`,
        [
          dispatchNumber,
          challanNumber,
          actorUserId,
          input.handoverReceivedBy ?? null,
          input.actualDeliveryCost ?? null,
          actorUserId,
          shipmentId,
        ],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO delivery_status_history (
          shipment_id, from_status_key, to_status_key, changed_by, source, reason, notes, is_customer_visible
        ) VALUES (?, ?, 'dispatched', ?, ?, 'Dispatched from ColorLab Printers', ?, 1)`,
        [shipmentId, fromStatus, actorUserId, source, input.notes ?? null],
      );

      // Phase 12 Inventory-to-Accounting COGS hook (honest policy guard)
      const cogsEvt = await this.triggerDeliveryCogsEventIfConfiguredTx(conn, shipmentId, Number(ship.order_id), actorUserId);
      if (cogsEvt) {
        await executeWithConnection(conn, `UPDATE shipments SET cogs_event_status = ? WHERE id = ?`, [cogsEvt, shipmentId]);
      }

      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'shipment',
        entityId: shipmentId,
        actionType: 'shipment_dispatched',
        actorUserId,
        source,
        details: `Dispatched ${String(ship.shipment_number)} (${dispatchNumber}, ${challanNumber}).`,
      });

      await emitDeliveryNotificationTx(conn, {
        recipientUserId: ship.customer_user_id ? Number(ship.customer_user_id) : null,
        eventKey: 'shipment_dispatched',
        titleEn: `Shipment Dispatched (${String(ship.shipment_number)})`,
        titleBn: `শিপমেন্ট পাঠানো হয়েছে (${String(ship.shipment_number)})`,
        bodyEn: `Your order ${String(ship.order_number)} has been dispatched.`,
        bodyBn: `আপনার অর্ডার ${String(ship.order_number)} ডেলিভারির জন্য পাঠানো হয়েছে।`,
        referenceId: shipmentId,
      });

      await syncOrderFromShipmentsTx(conn, Number(ship.order_id), actorUserId, `Shipment ${String(ship.shipment_number)} dispatched`);
      return { shipmentId, statusKey: 'dispatched', dispatchNumber, challanNumber };
    });
  }

  private async triggerDeliveryCogsEventIfConfiguredTx(
    conn: PoolConnection,
    shipmentId: number,
    orderId: number,
    actorUserId: number | null,
  ): Promise<'posted' | 'unmapped' | 'failed' | 'ignored' | null> {
    const valRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT setting_value FROM settings WHERE setting_key IN ('inventory_valuation_method','delivery_cogs_trigger')`,
    );
    const valMap = new Map(valRows.map((r) => [String(r.setting_key), String(r.setting_value ?? '')]));
    const method = valMap.get('inventory_valuation_method') || 'unconfigured';
    if (method === 'unconfigured') {
      const evt = await postAccountingEventTx(conn, {
        eventKey: 'delivery_cogs_recognized',
        idempotencyKey: `delivery-cogs:${shipmentId}`,
        sourceModule: 'delivery_management',
        sourceType: 'shipment',
        sourceId: shipmentId,
        eventDate: toIsoDate(),
        amount: 0,
        voucherType: 'journal',
        referenceNumber: `SHP-${shipmentId}`,
        description: `COGS recognition deferred — valuation policy unconfigured`,
        payload: { shipmentId, orderId, inventoryValuationMethod: method },
        actorUserId,
        linesBuilder: () => [],
      });
      return evt.status;
    }
    return null;
  }

  async transitionShipmentStatus(
    shipmentId: number,
    toStatus: DeliveryStatusKey,
    actorUserId: number,
    source: 'admin' | 'delivery_staff' | 'courier_manual' | 'courier_webhook' = 'admin',
    reason?: string | null,
    notes?: string | null,
    externalEventId?: string | null,
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, order_id, shipment_number, status_key FROM shipments WHERE id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
      const fromStatus = String(rows[0].status_key) as DeliveryStatusKey;
      const check = validateDeliveryTransition(fromStatus, toStatus);
      if (!check.allowed) throw new AppError(check.messageEn, 422, check.code);

      await executeWithConnection(conn, `UPDATE shipments SET status_key = ? WHERE id = ?`, [toStatus, shipmentId]);
      await executeWithConnection(
        conn,
        `INSERT INTO delivery_status_history (
          shipment_id, from_status_key, to_status_key, changed_by, source, reason, notes, external_event_id, is_customer_visible
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [shipmentId, fromStatus, toStatus, actorUserId, source, reason ?? null, notes ?? null, externalEventId ?? null],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'shipment',
        entityId: shipmentId,
        actionType: 'status_updated',
        actorUserId,
        source,
        details: `${String(rows[0].shipment_number)}: ${fromStatus} -> ${toStatus}`,
      });
      await syncOrderFromShipmentsTx(conn, Number(rows[0].order_id), actorUserId, `Shipment status ${toStatus}`);
      return { shipmentId, statusKey: toStatus };
    });
  }

  async recordAttempt(
    shipmentId: number,
    input: {
      outcome: 'delivered' | 'customer_unavailable' | 'address_issue' | 'rescheduled' | 'returned';
      failureReasonCode?: string | null;
      customerContactOutcome: string;
      rescheduledTo?: string | null;
      nextTimeWindow?: string | null;
      notes?: string | null;
      evidenceUuid?: string | null;
    },
    actorUserId: number,
    source: 'admin' | 'staff' | 'courier_manual' | 'courier_webhook' = 'admin',
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT s.id, s.order_id, s.shipment_number, s.status_key, c.user_id AS customer_user_id
         FROM shipments s JOIN orders o ON o.id = s.order_id LEFT JOIN customers c ON c.id = o.customer_id
         WHERE s.id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');

      const numRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT COALESCE(MAX(attempt_number), 0) AS max_num FROM delivery_attempts WHERE shipment_id = ?`,
        [shipmentId],
      );
      const attemptNumber = Number(numRows[0]?.max_num ?? 0) + 1;

      await executeWithConnection(
        conn,
        `INSERT INTO delivery_attempts (
          shipment_id, attempt_number, outcome, failure_reason_code, customer_contact_outcome,
          rescheduled_to, next_time_window, notes, recorded_by, source, evidence_uuid
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          shipmentId,
          attemptNumber,
          input.outcome,
          input.failureReasonCode ?? null,
          input.customerContactOutcome,
          input.rescheduledTo ?? null,
          input.nextTimeWindow ?? null,
          input.notes ?? null,
          actorUserId,
          source,
          input.evidenceUuid ?? null,
        ],
      );

      if (input.outcome !== 'delivered') {
        const nextStatus: DeliveryStatusKey = input.outcome === 'returned' ? 'returned' : 'failed_delivery';
        const fromStatus = String(rows[0].status_key) as DeliveryStatusKey;
        if (validateDeliveryTransition(fromStatus, nextStatus).allowed) {
          await executeWithConnection(conn, `UPDATE shipments SET status_key = ? WHERE id = ?`, [nextStatus, shipmentId]);
          await executeWithConnection(
            conn,
            `INSERT INTO delivery_status_history (shipment_id, from_status_key, to_status_key, changed_by, source, reason, notes, is_customer_visible)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              shipmentId,
              fromStatus,
              nextStatus,
              actorUserId,
              source === 'staff' ? 'delivery_staff' : 'admin',
              input.failureReasonCode || `Attempt #${attemptNumber}: ${input.outcome}`,
              input.notes ?? null,
            ],
          );
          await syncOrderFromShipmentsTx(conn, Number(rows[0].order_id), actorUserId, `Attempt #${attemptNumber} ${input.outcome}`);
        }
        await emitDeliveryNotificationTx(conn, {
          recipientUserId: rows[0].customer_user_id ? Number(rows[0].customer_user_id) : null,
          eventKey: 'delivery_attempt_failed',
          titleEn: `Delivery Attempt Update (${String(rows[0].shipment_number)})`,
          titleBn: `ডেলিভারি চেষ্টার আপডেট (${String(rows[0].shipment_number)})`,
          bodyEn: input.rescheduledTo
            ? `Delivery attempt #${attemptNumber} was unsuccessful. Rescheduled to ${input.rescheduledTo}.`
            : `Delivery attempt #${attemptNumber} could not be completed.`,
          bodyBn: `ডেলিভারি চেষ্টা #${attemptNumber} সম্পন্ন হয়নি।`,
          referenceId: shipmentId,
        });
      }

      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'delivery_attempt',
        actionType: 'attempt_recorded',
        actorUserId,
        source: source === 'staff' ? 'delivery_staff' : 'admin',
        details: `Attempt #${attemptNumber} outcome=${input.outcome} on ${String(rows[0].shipment_number)}.`,
      });
      return { shipmentId, attemptNumber, outcome: input.outcome };
    });
  }

  async completeDelivery(
    shipmentId: number,
    input: { proofSignatureName: string; proofNote?: string | null; verificationCode?: string | null; evidenceUuid?: string | null },
    actorUserId: number,
    source: 'admin' | 'delivery_staff' = 'admin',
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT s.*, o.order_number, c.user_id AS customer_user_id
         FROM shipments s JOIN orders o ON o.id = s.order_id LEFT JOIN customers c ON c.id = o.customer_id
         WHERE s.id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
      const ship = rows[0];
      const fromStatus = String(ship.status_key) as DeliveryStatusKey;
      const check = validateDeliveryTransition(fromStatus, 'delivered');
      if (!check.allowed) throw new AppError(check.messageEn, 422, check.code);

      if (input.verificationCode) {
        const codeRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT * FROM delivery_verification_codes
           WHERE shipment_id = ? AND verified_at IS NULL AND expires_at > NOW()
           ORDER BY id DESC LIMIT 1 FOR UPDATE`,
          [shipmentId],
        );
        if (codeRows.length === 0) {
          throw new AppError('No active delivery verification code found.', 422, 'VERIFICATION_CODE_EXPIRED');
        }
        const cr = codeRows[0];
        if (Number(cr.attempts_used) >= Number(cr.max_attempts)) {
          throw new AppError('Verification code attempt limit exceeded.', 429, 'VERIFICATION_ATTEMPTS_EXCEEDED');
        }
        if (!verifyHashedCode(input.verificationCode, String(cr.code_hash))) {
          await executeWithConnection(conn, `UPDATE delivery_verification_codes SET attempts_used = attempts_used + 1 WHERE id = ?`, [Number(cr.id)]);
          throw new AppError('Invalid delivery verification code.', 422, 'VERIFICATION_CODE_INVALID');
        }
        await executeWithConnection(conn, `UPDATE delivery_verification_codes SET verified_at = NOW(), verified_by = ? WHERE id = ?`, [actorUserId, Number(cr.id)]);
      }

      const podNumber = ship.pod_number || (await allocateNextDocumentNumber(conn, 'proof_of_delivery'));

      await executeWithConnection(
        conn,
        `UPDATE shipments
         SET status_key = 'delivered', pod_number = ?, delivered_at = NOW(),
             proof_signature_name = ?, proof_note = ?, completed_by = ?
         WHERE id = ?`,
        [podNumber, input.proofSignatureName, input.proofNote ?? null, actorUserId, shipmentId],
      );
      await executeWithConnection(
        conn,
        `UPDATE shipment_items SET quantity_delivered = quantity_shipped WHERE shipment_id = ?`,
        [shipmentId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO delivery_status_history (
          shipment_id, from_status_key, to_status_key, changed_by, source, reason, notes, evidence_uuid, is_customer_visible
        ) VALUES (?, ?, 'delivered', ?, ?, ?, ?, ?, 1)`,
        [
          shipmentId,
          fromStatus,
          actorUserId,
          source,
          `Delivered (${podNumber})`,
          `Received by ${input.proofSignatureName}`,
          input.evidenceUuid ?? null,
        ],
      );

      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'shipment',
        entityId: shipmentId,
        actionType: 'delivery_completed',
        actorUserId,
        source,
        details: `Delivered ${String(ship.shipment_number)} (${podNumber}) to ${input.proofSignatureName}.`,
      });

      await emitDeliveryNotificationTx(conn, {
        recipientUserId: ship.customer_user_id ? Number(ship.customer_user_id) : null,
        eventKey: 'shipment_delivered',
        titleEn: `Order Delivered (${String(ship.shipment_number)})`,
        titleBn: `ডেলিভারি সম্পন্ন (${String(ship.shipment_number)})`,
        bodyEn: `Your shipment for order ${String(ship.order_number)} was delivered to ${input.proofSignatureName}.`,
        bodyBn: `আপনার অর্ডার ${String(ship.order_number)} সফলভাবে ডেলিভারি করা হয়েছে।`,
        referenceId: shipmentId,
      });

      await syncOrderFromShipmentsTx(conn, Number(ship.order_id), actorUserId, `Shipment ${String(ship.shipment_number)} delivered`);
      return { shipmentId, statusKey: 'delivered', podNumber };
    });
  }

  async cancelShipment(shipmentId: number, reason: string, actorUserId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, order_id, shipment_number, status_key FROM shipments WHERE id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (rows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
      const status = String(rows[0].status_key) as DeliveryStatusKey;
      if (!['pending', 'ready_for_dispatch'].includes(status)) {
        throw new AppError(
          'Only pending or ready-for-dispatch shipments can be cancelled directly. Use Return-to-Origin for dispatched shipments.',
          422,
          'CANNOT_CANCEL_AFTER_DISPATCH',
        );
      }

      await executeWithConnection(
        conn,
        `UPDATE shipments SET status_key = 'returned', cancelled_at = NOW(), cancellation_reason = ? WHERE id = ?`,
        [reason, shipmentId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO delivery_status_history (shipment_id, from_status_key, to_status_key, changed_by, source, reason, is_customer_visible)
         VALUES (?, ?, 'returned', ?, 'admin', ?, 1)`,
        [shipmentId, status, actorUserId, `Cancelled before dispatch: ${reason}`],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'shipment',
        entityId: shipmentId,
        actionType: 'shipment_cancelled',
        actorUserId,
        details: `Cancelled ${String(rows[0].shipment_number)}: ${reason}`,
      });
      await syncOrderFromShipmentsTx(conn, Number(rows[0].order_id), actorUserId, `Shipment cancelled: ${reason}`);
      return { shipmentId, cancelled: true };
    });
  }

  // ---------------- Courier Booking (Manual + Honest Auto Guard) ----------------
  async bookCourierManual(
    shipmentId: number,
    input: {
      courierProviderId: number;
      courierServiceId?: number | null;
      consignmentNumber?: string | null;
      trackingNumber: string;
      receiptReference?: string | null;
      bookedDeliveryCharge?: number | null;
      bookedCodAmount: number;
      expectedDeliveryMin?: string | null;
      expectedDeliveryMax?: string | null;
      notes?: string | null;
    },
    actorUserId: number,
  ) {
    return withTransaction(async (conn) => {
      const shipRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, shipment_number, order_id FROM shipments WHERE id = ? FOR UPDATE`,
        [shipmentId],
      );
      if (shipRows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');

      const provRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, name_en, provider_code FROM courier_providers WHERE id = ? AND is_active = 1 LIMIT 1`,
        [input.courierProviderId],
      );
      if (provRows.length === 0) throw new AppError('Courier provider not found.', 404, 'COURIER_NOT_FOUND');

      const idemKey = `manual-${shipmentId}-${input.courierProviderId}-${input.trackingNumber}`;
      const res = await executeWithConnection(
        conn,
        `INSERT INTO courier_bookings (
          shipment_id, courier_provider_id, courier_service_id, booking_mode, idempotency_key,
          booking_status, consignment_number, tracking_number, receipt_reference,
          booked_delivery_charge, booked_cod_amount, expected_delivery_min, expected_delivery_max,
          response_payload_json, booked_by
        ) VALUES (?, ?, ?, 'manual', ?, 'booked', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          shipmentId,
          input.courierProviderId,
          input.courierServiceId ?? null,
          idemKey,
          input.consignmentNumber ?? null,
          input.trackingNumber,
          input.receiptReference ?? null,
          input.bookedDeliveryCharge ?? null,
          roundMoney(input.bookedCodAmount),
          input.expectedDeliveryMin ?? null,
          input.expectedDeliveryMax ?? null,
          JSON.stringify({ notes: input.notes ?? null }),
          actorUserId,
        ],
      );

      await executeWithConnection(
        conn,
        `UPDATE shipments
         SET courier_provider_id = ?, courier_service_id = ?, courier_name = ?,
             consignment_number = ?, tracking_reference = ?,
             delivery_cost_estimated = COALESCE(?, delivery_cost_estimated),
             expected_delivery_date = COALESCE(?, expected_delivery_date),
             expected_delivery_end_date = COALESCE(?, expected_delivery_end_date)
         WHERE id = ?`,
        [
          input.courierProviderId,
          input.courierServiceId ?? null,
          String(provRows[0].name_en),
          input.consignmentNumber ?? null,
          input.trackingNumber,
          input.bookedDeliveryCharge ?? null,
          input.expectedDeliveryMin ?? null,
          input.expectedDeliveryMax ?? null,
          shipmentId,
        ],
      );

      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'courier_booking',
        entityId: Number(res.insertId),
        actionType: 'courier_booked_manual',
        actorUserId,
        details: `Manual courier booking on ${String(provRows[0].name_en)} (${input.trackingNumber}).`,
      });
      return { bookingId: Number(res.insertId), trackingNumber: input.trackingNumber, bookingMode: 'manual' };
    });
  }

  async bookCourierAuto(shipmentId: number, courierProviderId: number) {
    const provRows = await query<RowDataPacket[]>(
      `SELECT provider_code, integration_mode, credentials_status FROM courier_providers WHERE id = ? LIMIT 1`,
      [courierProviderId],
    );
    if (provRows.length === 0) throw new AppError('Courier provider not found.', 404, 'COURIER_NOT_FOUND');
    const adapter = getCourierProviderAdapter(
      String(provRows[0].provider_code),
      String(provRows[0].integration_mode) as 'manual' | 'api',
      String(provRows[0].credentials_status) as 'unconfigured' | 'configured',
    );
    return adapter.createBooking({
      idempotencyKey: `auto-${shipmentId}-${courierProviderId}`,
      shipmentNumber: String(shipmentId),
      recipientName: '',
      recipientPhone: '',
      address: '',
      district: '',
      weightKg: null,
      codAmount: 0,
    });
  }

  // ---------------- Webhook Security ----------------
  async processCourierWebhook(params: {
    providerCode: string;
    rawBody: string;
    signatureHeader: string;
    timestampHeader?: string | null;
    payload: Record<string, unknown>;
  }) {
    const provRows = await query<RowDataPacket[]>(
      `SELECT id, provider_code, webhook_enabled, webhook_secret_env_key FROM courier_providers WHERE provider_code = ? LIMIT 1`,
      [params.providerCode],
    );
    if (provRows.length === 0) throw new AppError('Courier provider not recognized.', 404, 'COURIER_NOT_FOUND');
    const prov = provRows[0];
    const envKey = prov.webhook_secret_env_key ? String(prov.webhook_secret_env_key) : '';
    const secret = envKey ? String((env as Record<string, unknown>)[envKey] ?? '') : '';

    const sigCheck = verifyCourierWebhookSignature({
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      timestampHeader: params.timestampHeader,
      secret,
    });

    if (!sigCheck.valid) {
      throw new AppError(`Webhook signature verification failed: ${sigCheck.reason}`, 401, sigCheck.reason || 'WEBHOOK_UNAUTHORIZED');
    }

    const externalEventId = String(params.payload.eventId ?? params.payload.event_id ?? '');
    if (!externalEventId) throw new AppError('Missing external event identifier.', 422, 'MISSING_EVENT_ID');

    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id FROM courier_webhook_events WHERE courier_provider_id = ? AND external_event_id = ? LIMIT 1`,
        [Number(prov.id), externalEventId],
      );
      if (existing.length > 0) {
        return { duplicate: true, eventId: externalEventId };
      }

      const trackingNumber = String(params.payload.trackingNumber ?? params.payload.tracking_number ?? '');
      const eventType = String(params.payload.eventType ?? params.payload.status ?? 'update');
      const shipRows = trackingNumber
        ? await queryWithConnection<RowDataPacket[]>(
            conn,
            `SELECT id, status_key FROM shipments WHERE courier_provider_id = ? AND tracking_reference = ? LIMIT 1 FOR UPDATE`,
            [Number(prov.id), trackingNumber],
          )
        : [];

      await executeWithConnection(
        conn,
        `INSERT INTO courier_webhook_events (
          courier_provider_id, external_event_id, tracking_number, event_type,
          signature_valid, processing_status, shipment_id, payload_json, processed_at
        ) VALUES (?, ?, ?, ?, 1, 'processed', ?, ?, NOW())`,
        [
          Number(prov.id),
          externalEventId,
          trackingNumber || null,
          eventType,
          shipRows[0] ? Number(shipRows[0].id) : null,
          JSON.stringify(params.payload),
        ],
      );

      return { duplicate: false, eventId: externalEventId, matchedShipmentId: shipRows[0] ? Number(shipRows[0].id) : null };
    });
  }

  // ---------------- Private Evidence Upload ----------------
  async uploadEvidence(params: {
    shipmentId: number;
    category: string;
    notes?: string | null;
    file: { originalname: string; buffer: Buffer };
    actorUserId: number;
  }) {
    const saved = await savePrivateDeliveryEvidence({
      shipmentId: params.shipmentId,
      originalName: params.file.originalname,
      buffer: params.file.buffer,
    });
    return withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        `INSERT INTO delivery_evidence (
          evidence_uuid, shipment_id, category, original_name, stored_filename,
          relative_path, mime_type, file_size_bytes, sha256_hash, notes, uploaded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          saved.evidenceUuid,
          params.shipmentId,
          params.category,
          sanitizePlainText(params.file.originalname, 255) || 'evidence',
          saved.storedFilename,
          saved.relativePath,
          saved.mimeType,
          saved.fileSizeBytes,
          saved.sha256Hash,
          params.notes ?? null,
          params.actorUserId,
        ],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId: params.shipmentId,
        entityType: 'delivery_evidence',
        actionType: 'evidence_uploaded',
        actorUserId: params.actorUserId,
        details: `Uploaded ${params.category} evidence (${saved.evidenceUuid}).`,
      });
      return { evidenceUuid: saved.evidenceUuid, mimeType: saved.mimeType, fileSizeBytes: saved.fileSizeBytes };
    });
  }

  async getEvidenceRecord(evidenceUuid: string) {
    const rows = await query<RowDataPacket[]>(
      `SELECT e.*, s.assigned_staff_id, o.customer_id
       FROM delivery_evidence e
       JOIN shipments s ON s.id = e.shipment_id
       JOIN orders o ON o.id = s.order_id
       WHERE e.evidence_uuid = ? LIMIT 1`,
      [evidenceUuid],
    );
    return rows[0] ?? null;
  }

  // ---------------- COD Collections, Staff Handovers, Courier Settlements ----------------
  async listCodCollections() {
    const rows = await query<RowDataPacket[]>(
      `SELECT c.*, s.shipment_number, o.order_number, u.full_name AS staff_name, cp.name_en AS courier_name
       FROM cod_collections c
       JOIN shipments s ON s.id = c.shipment_id
       JOIN orders o ON o.id = c.order_id
       LEFT JOIN users u ON u.id = c.collected_by_user_id
       LEFT JOIN courier_providers cp ON cp.id = c.courier_provider_id
       ORDER BY c.id DESC LIMIT 200`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      collectionNumber: String(r.collection_number),
      shipmentId: Number(r.shipment_id),
      shipmentNumber: String(r.shipment_number),
      orderNumber: String(r.order_number),
      custodyType: String(r.custody_type),
      staffName: r.staff_name ? String(r.staff_name) : null,
      courierName: r.courier_name ? String(r.courier_name) : null,
      expectedAmount: roundMoney(r.expected_amount ?? 0),
      collectedAmount: roundMoney(r.collected_amount ?? 0),
      shortfallAmount: roundMoney(r.shortfall_amount ?? 0),
      isPartial: Boolean(r.is_partial),
      collectionMethod: String(r.collection_method),
      externalReference: r.external_reference ? String(r.external_reference) : null,
      verificationStatus: String(r.verification_status),
      collectedAt: String(r.collected_at),
    }));
  }

  async recordCodCollection(
    input: {
      shipmentId: number;
      custodyType: 'delivery_staff' | 'courier' | 'store_counter';
      collectedAmount: number;
      collectionMethod: string;
      externalReference?: string | null;
      isPartial?: boolean;
      shortfallReason?: string | null;
      evidenceUuid?: string | null;
    },
    actorUserId: number,
  ) {
    return withTransaction(async (conn) => {
      const shipRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT s.*, o.customer_id FROM shipments s JOIN orders o ON o.id = s.order_id WHERE s.id = ? FOR UPDATE`,
        [input.shipmentId],
      );
      if (shipRows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
      const ship = shipRows[0];
      const expected = roundMoney(ship.cod_expected_amount || ship.cod_amount || 0);
      if (expected <= 0) {
        throw new AppError('This shipment does not have an expected COD balance.', 422, 'COD_NOT_APPLICABLE');
      }
      const alreadyRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT COALESCE(SUM(collected_amount), 0) AS collected FROM cod_collections WHERE shipment_id = ? AND verification_status <> 'rejected'`,
        [input.shipmentId],
      );
      const already = roundMoney(alreadyRows[0]?.collected ?? 0);
      const remaining = roundMoney(Decimal.max(0, new Decimal(expected).minus(already)));
      if (input.collectedAmount > remaining + 0.01) {
        throw new AppError(`Collected amount exceeds remaining COD balance (৳${remaining.toFixed(2)}).`, 422, 'COD_EXCEEDS_EXPECTED');
      }

      const shortfall = roundMoney(Decimal.max(0, new Decimal(remaining).minus(input.collectedAmount)));
      const collectionNumber = await allocateNextDocumentNumber(conn, 'cod_collection');
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO cod_collections (
          collection_number, shipment_id, order_id, customer_id, custody_type,
          collected_by_user_id, courier_provider_id, expected_amount, collected_amount,
          shortfall_amount, is_partial, shortfall_reason, collection_method, external_reference,
          evidence_uuid, verification_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reported')`,
        [
          collectionNumber,
          input.shipmentId,
          Number(ship.order_id),
          ship.customer_id ? Number(ship.customer_id) : null,
          input.custodyType,
          input.custodyType === 'delivery_staff' ? actorUserId : null,
          input.custodyType === 'courier' ? (ship.courier_provider_id ?? null) : null,
          remaining,
          roundMoney(input.collectedAmount),
          shortfall,
          shortfall > 0.01 ? 1 : 0,
          input.shortfallReason ?? null,
          input.collectionMethod,
          input.externalReference ?? null,
          input.evidenceUuid ?? null,
        ],
      );

      await executeWithConnection(
        conn,
        `UPDATE shipments SET cod_status = 'collected_unverified' WHERE id = ?`,
        [input.shipmentId],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId: input.shipmentId,
        entityType: 'cod_collection',
        entityId: Number(ins.insertId),
        actionType: 'cod_reported',
        actorUserId,
        details: `COD ${collectionNumber} reported: ৳${roundMoney(input.collectedAmount).toFixed(2)}.`,
      });
      return { id: Number(ins.insertId), collectionNumber, verificationStatus: 'reported' };
    });
  }

  async verifyCodCollection(collectionId: number, approve: boolean, rejectionReason: string | null, actorUserId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM cod_collections WHERE id = ? FOR UPDATE`,
        [collectionId],
      );
      if (rows.length === 0) throw new AppError('COD collection not found.', 404, 'COD_COLLECTION_NOT_FOUND');
      const coll = rows[0];
      if (String(coll.verification_status) !== 'reported') {
        throw new AppError('Only reported COD collections can be verified.', 422, 'COD_ALREADY_PROCESSED');
      }

      if (!approve) {
        await executeWithConnection(
          conn,
          `UPDATE cod_collections SET verification_status = 'rejected', rejection_reason = ?, verified_by = ?, verified_at = NOW() WHERE id = ?`,
          [rejectionReason ?? 'Rejected during verification', actorUserId, collectionId],
        );
        return { collectionId, verificationStatus: 'rejected' };
      }

      const eventKey = coll.custody_type === 'courier' ? 'cod_collected_courier' : 'cod_collected_staff';
      const amt = roundMoney(coll.collected_amount);
      const evt = await postAccountingEventTx(conn, {
        eventKey,
        idempotencyKey: `cod-verify:${String(coll.collection_number)}`,
        sourceModule: 'delivery_management',
        sourceType: 'cod_collection',
        sourceId: collectionId,
        eventDate: toIsoDate(),
        amount: amt,
        voucherType: 'receipt',
        referenceNumber: String(coll.collection_number),
        description: `Verified COD collection ${String(coll.collection_number)} (${String(coll.custody_type)})`,
        payload: { collectionId, shipmentId: Number(coll.shipment_id), custodyType: coll.custody_type },
        actorUserId,
        linesBuilder: (mapping): JournalLineInput[] => [
          {
            accountId: Number(mapping.debit_account_id),
            debitAmount: amt,
            creditAmount: 0,
            memo: `COD clearing — ${String(coll.collection_number)}`,
            orderId: Number(coll.order_id),
          },
          {
            accountId: Number(mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: amt,
            memo: `COD credit AR — Order #${Number(coll.order_id)}`,
            partyType: coll.customer_id ? 'customer' : 'none',
            partyId: coll.customer_id ? Number(coll.customer_id) : null,
            orderId: Number(coll.order_id),
          },
        ],
      });

      await executeWithConnection(
        conn,
        `UPDATE cod_collections
         SET verification_status = 'verified', verified_by = ?, verified_at = NOW(),
             journal_entry_id = ?, accounting_event_id = ?
         WHERE id = ?`,
        [actorUserId, evt.journalEntryId, evt.eventId, collectionId],
      );

      const shipCodStatus = coll.custody_type === 'courier' ? 'held_by_courier' : 'held_by_staff';
      await executeWithConnection(
        conn,
        `UPDATE shipments
         SET cod_collected_amount = cod_collected_amount + ?, cod_status = ?
         WHERE id = ?`,
        [amt, shipCodStatus, Number(coll.shipment_id)],
      );

      await writeDeliveryAuditTx(conn, {
        shipmentId: Number(coll.shipment_id),
        entityType: 'cod_collection',
        entityId: collectionId,
        actionType: 'cod_verified',
        actorUserId,
        details: `Verified COD ${String(coll.collection_number)} (৳${amt.toFixed(2)}, GL=${evt.status}).`,
      });
      return { collectionId, verificationStatus: 'verified', accountingEventStatus: evt.status };
    });
  }

  async listStaffHandovers() {
    const rows = await query<RowDataPacket[]>(
      `SELECT h.*, u.full_name AS staff_name, pa.account_name AS payment_account_name
       FROM cod_staff_handovers h
       JOIN users u ON u.id = h.staff_user_id
       JOIN payment_accounts pa ON pa.id = h.payment_account_id
       ORDER BY h.id DESC LIMIT 100`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      handoverNumber: String(r.handover_number),
      staffUserId: Number(r.staff_user_id),
      staffName: String(r.staff_name),
      paymentAccountName: String(r.payment_account_name),
      handoverDate: String(r.handover_date),
      expectedAmount: roundMoney(r.expected_amount ?? 0),
      actualAmount: roundMoney(r.actual_amount ?? 0),
      varianceAmount: roundMoney(r.variance_amount ?? 0),
      verificationStatus: String(r.verification_status),
    }));
  }

  async createStaffHandover(
    input: {
      staffUserId: number;
      paymentAccountId: number;
      handoverDate: string;
      collectionIds: number[];
      actualAmount: number;
      varianceNotes?: string | null;
      notes?: string | null;
    },
    actorUserId: number,
  ) {
    return withTransaction(async (conn) => {
      const placeholders = input.collectionIds.map(() => '?').join(',');
      const colls = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, shipment_id, collected_amount, verification_status
         FROM cod_collections
         WHERE id IN (${placeholders}) AND custody_type = 'delivery_staff' AND verification_status = 'verified'
         FOR UPDATE`,
        input.collectionIds,
      );
      if (colls.length !== input.collectionIds.length) {
        throw new AppError('One or more COD collections are not verified or already handed over.', 422, 'INVALID_HANDOVER_ITEMS');
      }

      const expected = roundMoney(colls.reduce((acc, c) => acc + Number(c.collected_amount ?? 0), 0));
      const actual = roundMoney(input.actualAmount);
      const variance = roundMoney(new Decimal(actual).minus(expected));
      const handoverNumber = await allocateNextDocumentNumber(conn, 'cod_handover');

      const paRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT gl_account_id FROM payment_accounts WHERE id = ? LIMIT 1`,
        [input.paymentAccountId],
      );
      if (paRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

      const evt = await postAccountingEventTx(conn, {
        eventKey: 'cod_staff_handover_posted',
        idempotencyKey: `cod-handover:${handoverNumber}`,
        sourceModule: 'delivery_management',
        sourceType: 'cod_staff_handover',
        sourceId: input.staffUserId,
        eventDate: input.handoverDate,
        amount: actual,
        voucherType: 'contra',
        referenceNumber: handoverNumber,
        description: `Staff COD Cash Handover ${handoverNumber}`,
        payload: { handoverNumber, expected, actual, variance },
        actorUserId,
        linesBuilder: (mapping): JournalLineInput[] => [
          {
            accountId: Number(paRows[0].gl_account_id),
            debitAmount: actual,
            creditAmount: 0,
            memo: `Cash received from staff handover ${handoverNumber}`,
          },
          {
            accountId: Number(mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: actual,
            memo: `Clear staff COD clearing — ${handoverNumber}`,
          },
        ],
      });

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO cod_staff_handovers (
          handover_number, staff_user_id, receiving_user_id, payment_account_id, handover_date,
          expected_amount, actual_amount, variance_amount, variance_notes, verification_status,
          verified_by, verified_at, journal_entry_id, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, NOW(), ?, ?, ?)`,
        [
          handoverNumber,
          input.staffUserId,
          actorUserId,
          input.paymentAccountId,
          input.handoverDate,
          expected,
          actual,
          variance,
          input.varianceNotes ?? null,
          actorUserId,
          evt.journalEntryId,
          input.notes ?? null,
          actorUserId,
        ],
      );
      const handoverId = Number(ins.insertId);
      for (const c of colls) {
        await executeWithConnection(
          conn,
          `INSERT INTO cod_staff_handover_items (handover_id, cod_collection_id, shipment_id, amount) VALUES (?, ?, ?, ?)`,
          [handoverId, Number(c.id), Number(c.shipment_id), roundMoney(c.collected_amount ?? 0)],
        );
        await executeWithConnection(conn, `UPDATE cod_collections SET verification_status = 'reconciled' WHERE id = ?`, [Number(c.id)]);
        await executeWithConnection(conn, `UPDATE shipments SET cod_status = 'reconciled' WHERE id = ?`, [Number(c.shipment_id)]);
      }

      await writeDeliveryAuditTx(conn, {
        entityType: 'cod_staff_handover',
        entityId: handoverId,
        actionType: 'staff_handover_verified',
        actorUserId,
        details: `Verified staff handover ${handoverNumber} (৳${actual.toFixed(2)}, variance ৳${variance.toFixed(2)}).`,
      });
      return { id: handoverId, handoverNumber, expectedAmount: expected, actualAmount: actual, varianceAmount: variance };
    });
  }

  async listCourierSettlements() {
    const rows = await query<RowDataPacket[]>(
      `SELECT cs.*, cp.name_en AS courier_name, pa.account_name AS payment_account_name
       FROM cod_courier_settlements cs
       JOIN courier_providers cp ON cp.id = cs.courier_provider_id
       LEFT JOIN payment_accounts pa ON pa.id = cs.payment_account_id
       ORDER BY cs.id DESC LIMIT 100`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      settlementNumber: String(r.settlement_number),
      courierProviderId: Number(r.courier_provider_id),
      courierName: String(r.courier_name),
      externalSettlementRef: r.external_settlement_ref ? String(r.external_settlement_ref) : null,
      remittanceDate: String(r.remittance_date),
      grossCodAmount: roundMoney(r.gross_cod_amount ?? 0),
      deliveryChargeDeduction: roundMoney(r.delivery_charge_deduction ?? 0),
      codFeeDeduction: roundMoney(r.cod_fee_deduction ?? 0),
      netRemittanceAmount: roundMoney(r.net_remittance_amount ?? 0),
      receivedAmount: r.received_amount !== null ? roundMoney(r.received_amount) : null,
      varianceAmount: roundMoney(r.variance_amount ?? 0),
      reconciliationStatus: String(r.reconciliation_status),
      paymentAccountName: r.payment_account_name ? String(r.payment_account_name) : null,
    }));
  }

  async createCourierSettlement(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const items = input.items as Array<{
        shipmentId?: number | null;
        codCollectionId?: number | null;
        externalTrackingRef?: string | null;
        expectedCod: number;
        settledGrossCod: number;
        deliveryFee: number;
        codFee: number;
        otherDeduction: number;
        discrepancyNote?: string | null;
      }>;

      const expectedTotal = roundMoney(items.reduce((a, i) => a + Number(i.expectedCod ?? 0), 0));
      const grossTotal = roundMoney(items.reduce((a, i) => a + Number(i.settledGrossCod ?? 0), 0));
      const delFee = roundMoney(Number(input.deliveryChargeDeduction ?? 0) || items.reduce((a, i) => a + Number(i.deliveryFee ?? 0), 0));
      const codFee = roundMoney(Number(input.codFeeDeduction ?? 0) || items.reduce((a, i) => a + Number(i.codFee ?? 0), 0));
      const otherDed = roundMoney(Number(input.otherDeductions ?? 0) || items.reduce((a, i) => a + Number(i.otherDeduction ?? 0), 0));
      const adj = roundMoney(Number(input.adjustmentAmount ?? 0));
      const received = input.receivedAmount !== null && input.receivedAmount !== undefined ? roundMoney(Number(input.receivedAmount)) : grossTotal - delFee - codFee - otherDed + adj;

      const recon = reconcileCodSettlement({
        expectedTotal,
        verifiedCollectionTotal: grossTotal,
        settledGrossTotal: grossTotal,
        deliveryFeeDeduction: delFee,
        codFeeDeduction: codFee,
        otherDeductions: otherDed,
        adjustmentAmount: adj,
        actualReceivedFunds: received,
        hasUnmatchedItems: items.some((i) => !i.shipmentId),
      });

      const settlementNumber = await allocateNextDocumentNumber(conn, 'cod_settlement');
      const status =
        recon.outcome === 'reconciled'
          ? 'reconciled'
          : recon.outcome === 'partial'
            ? 'partially_reconciled'
            : recon.outcome === 'unmatched'
              ? 'pending_review'
              : 'disputed';

      let journalEntryId: number | null = null;
      if (input.paymentAccountId && grossTotal > 0 && status === 'reconciled') {
        const firstShip = items.find((i) => i.shipmentId)?.shipmentId;
        const orderRow = firstShip
          ? await queryWithConnection<RowDataPacket[]>(conn, `SELECT order_id FROM shipments WHERE id = ? LIMIT 1`, [firstShip])
          : [];
        const orderId = orderRow[0] ? Number(orderRow[0].order_id) : 0;
        const custRow = orderId
          ? await queryWithConnection<RowDataPacket[]>(conn, `SELECT customer_id FROM orders WHERE id = ? LIMIT 1`, [orderId])
          : [];
        const hookRes = await accountingService.recordPhase13CodSettlementHook(conn, {
          settlementReference: settlementNumber,
          orderId: orderId || 1,
          customerId: custRow[0]?.customer_id ? Number(custRow[0].customer_id) : null,
          collectedAmount: grossTotal,
          courierFeeAmount: delFee + codFee + otherDed,
          settlementDate: String(input.remittanceDate),
          paymentAccountId: Number(input.paymentAccountId),
          actorUserId,
        });
        journalEntryId = hookRes.journalEntryId;
      }

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO cod_courier_settlements (
          settlement_number, courier_provider_id, external_settlement_ref, period_start, period_end,
          payment_account_id, remittance_date, gross_cod_amount, delivery_charge_deduction,
          cod_fee_deduction, other_deductions, adjustment_amount, net_remittance_amount,
          received_amount, variance_amount, reconciliation_status, notes, journal_entry_id,
          reconciled_by, reconciled_at, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          settlementNumber,
          Number(input.courierProviderId),
          input.externalSettlementRef ?? null,
          input.periodStart ?? null,
          input.periodEnd ?? null,
          input.paymentAccountId ?? null,
          String(input.remittanceDate),
          grossTotal,
          delFee,
          codFee,
          otherDed,
          adj,
          recon.expectedNetRemittance,
          received,
          recon.varianceAmount,
          status,
          input.notes ?? null,
          journalEntryId,
          status === 'reconciled' ? actorUserId : null,
          status === 'reconciled' ? new Date() : null,
          actorUserId,
        ],
      );
      const settlementId = Number(ins.insertId);

      for (const it of items) {
        const net = roundMoney(new Decimal(it.settledGrossCod).minus(it.deliveryFee).minus(it.codFee).minus(it.otherDeduction));
        await executeWithConnection(
          conn,
          `INSERT INTO cod_courier_settlement_items (
            settlement_id, shipment_id, cod_collection_id, external_tracking_ref,
            expected_cod, settled_gross_cod, delivery_fee, cod_fee, other_deduction, net_amount,
            match_status, discrepancy_note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            settlementId,
            it.shipmentId ?? null,
            it.codCollectionId ?? null,
            it.externalTrackingRef ?? null,
            roundMoney(it.expectedCod),
            roundMoney(it.settledGrossCod),
            roundMoney(it.deliveryFee),
            roundMoney(it.codFee),
            roundMoney(it.otherDeduction),
            net,
            !it.shipmentId ? 'unmatched' : Math.abs(it.expectedCod - it.settledGrossCod) < 0.01 ? 'matched' : 'partial',
            it.discrepancyNote ?? null,
          ],
        );
      }

      await executeWithConnection(
        conn,
        `INSERT INTO cod_reconciliation_records (
          settlement_id, expected_total, verified_collection_total, settled_gross_total,
          total_fees_and_deductions, net_remittance_expected, actual_received_funds,
          remaining_receivable, variance_amount, outcome, reconciled_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          settlementId,
          expectedTotal,
          grossTotal,
          grossTotal,
          recon.totalFeesAndDeductions,
          recon.expectedNetRemittance,
          received,
          recon.remainingReceivable,
          recon.varianceAmount,
          recon.outcome,
          actorUserId,
        ],
      );

      await writeDeliveryAuditTx(conn, {
        entityType: 'cod_courier_settlement',
        entityId: settlementId,
        actionType: 'courier_settlement_created',
        actorUserId,
        details: `Created settlement ${settlementNumber} (${recon.outcome}, net ৳${recon.expectedNetRemittance.toFixed(2)}).`,
      });
      return { id: settlementId, settlementNumber, reconciliationOutcome: recon.outcome, netRemittance: recon.expectedNetRemittance };
    });
  }

  // ---------------- Returns & Incidents ----------------
  async listReturns() {
    const rows = await query<RowDataPacket[]>(
      `SELECT r.*, s.shipment_number, o.order_number
       FROM shipment_returns r
       JOIN shipments s ON s.id = r.shipment_id
       JOIN orders o ON o.id = r.order_id
       ORDER BY r.id DESC LIMIT 100`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      returnNumber: String(r.return_number),
      shipmentId: Number(r.shipment_id),
      shipmentNumber: String(r.shipment_number),
      orderNumber: String(r.order_number),
      returnType: String(r.return_type),
      reasonDescription: String(r.reason_description),
      status: String(r.status),
      inspectionCondition: String(r.inspection_condition),
      inventoryDisposition: String(r.inventory_disposition),
      resolutionType: String(r.resolution_type),
      createdAt: String(r.created_at),
    }));
  }

  async createReturn(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const shipRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, order_id, shipment_number FROM shipments WHERE id = ? LIMIT 1`,
        [Number(input.shipmentId)],
      );
      if (shipRows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');

      const returnNumber = await allocateNextDocumentNumber(conn, 'delivery_return');
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO shipment_returns (
          return_number, shipment_id, order_id, return_type, reason_code, reason_description,
          courier_return_ref, return_shipping_cost, items_json, status, requested_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?)`,
        [
          returnNumber,
          Number(input.shipmentId),
          Number(shipRows[0].order_id),
          String(input.returnType ?? 'rto'),
          input.reasonCode ?? null,
          String(input.reasonDescription),
          input.courierReturnRef ?? null,
          input.returnShippingCost ?? null,
          JSON.stringify(input.items),
          actorUserId,
        ],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId: Number(input.shipmentId),
        entityType: 'shipment_return',
        entityId: Number(ins.insertId),
        actionType: 'return_requested',
        actorUserId,
        details: `Return ${returnNumber} requested on ${String(shipRows[0].shipment_number)}.`,
      });
      return { id: Number(ins.insertId), returnNumber, status: 'requested' };
    });
  }

  async inspectReturn(returnId: number, input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM shipment_returns WHERE id = ? FOR UPDATE`,
        [returnId],
      );
      if (rows.length === 0) throw new AppError('Return record not found.', 404, 'RETURN_NOT_FOUND');

      await executeWithConnection(
        conn,
        `UPDATE shipment_returns
         SET status = 'inspected', inspection_condition = ?, inventory_disposition = ?,
             resolution_type = ?, warehouse_id = ?, inspection_notes = ?,
             received_at = COALESCE(received_at, NOW()), inspected_at = NOW(), inspected_by = ?
         WHERE id = ?`,
        [
          String(input.inspectionCondition),
          String(input.inventoryDisposition),
          String(input.resolutionType ?? 'none'),
          input.warehouseId ?? null,
          input.inspectionNotes ?? null,
          actorUserId,
          returnId,
        ],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId: Number(rows[0].shipment_id),
        entityType: 'shipment_return',
        entityId: returnId,
        actionType: 'return_inspected',
        actorUserId,
        details: `Return ${String(rows[0].return_number)} inspected: ${String(input.inspectionCondition)} -> ${String(input.inventoryDisposition)}.`,
      });
      return { returnId, status: 'inspected' };
    });
  }

  async listIncidents() {
    const rows = await query<RowDataPacket[]>(
      `SELECT i.*, s.shipment_number, o.order_number
       FROM shipment_incidents i
       JOIN shipments s ON s.id = i.shipment_id
       JOIN orders o ON o.id = i.order_id
       ORDER BY i.id DESC LIMIT 100`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      incidentNumber: String(r.incident_number),
      shipmentId: Number(r.shipment_id),
      shipmentNumber: String(r.shipment_number),
      orderNumber: String(r.order_number),
      incidentType: String(r.incident_type),
      affectedQuantity: Number(r.affected_quantity),
      description: String(r.description),
      responsibleParty: String(r.responsible_party),
      investigationStatus: String(r.investigation_status),
      resolutionNotes: r.resolution_notes ? String(r.resolution_notes) : null,
      createdAt: String(r.created_at),
    }));
  }

  async createIncident(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const shipRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, order_id, shipment_number FROM shipments WHERE id = ? LIMIT 1`,
        [Number(input.shipmentId)],
      );
      if (shipRows.length === 0) throw new AppError('Shipment not found.', 404, 'SHIPMENT_NOT_FOUND');
      const incidentNumber = await allocateNextDocumentNumber(conn, 'delivery_incident');
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO shipment_incidents (
          incident_number, shipment_id, order_id, incident_type, affected_quantity,
          description, evidence_uuid, reported_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          incidentNumber,
          Number(input.shipmentId),
          Number(shipRows[0].order_id),
          String(input.incidentType),
          Number(input.affectedQuantity ?? 1),
          String(input.description),
          input.evidenceUuid ?? null,
          actorUserId,
        ],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId: Number(input.shipmentId),
        entityType: 'shipment_incident',
        entityId: Number(ins.insertId),
        actionType: 'incident_reported',
        actorUserId,
        details: `Incident ${incidentNumber} (${String(input.incidentType)}) reported.`,
      });
      return { id: Number(ins.insertId), incidentNumber };
    });
  }

  // ---------------- Manifests & Printable Documents ----------------
  async createManifest(input: Record<string, any>, actorUserId: number) {
    return withTransaction(async (conn) => {
      const shipmentIds = input.shipmentIds as number[];
      const placeholders = shipmentIds.map(() => '?').join(',');
      const ships = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, shipment_number, package_count, cod_amount FROM shipments WHERE id IN (${placeholders})`,
        shipmentIds,
      );
      if (ships.length === 0) throw new AppError('No valid shipments selected.', 422, 'NO_SHIPMENTS_SELECTED');
      const manifestNumber = await allocateNextDocumentNumber(conn, 'delivery_manifest');
      const totalPackages = ships.reduce((a, s) => a + Number(s.package_count ?? 1), 0);
      const totalCod = roundMoney(ships.reduce((a, s) => a + Number(s.cod_amount ?? 0), 0));

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO delivery_manifests (
          manifest_number, dispatch_date, group_type, courier_provider_id, assigned_staff_id,
          delivery_zone_id, shipment_count, total_package_count, total_cod_amount, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          manifestNumber,
          String(input.dispatchDate),
          String(input.groupType ?? 'batch'),
          input.courierProviderId ?? null,
          input.assignedStaffId ?? null,
          input.deliveryZoneId ?? null,
          ships.length,
          totalPackages,
          totalCod,
          input.notes ?? null,
          actorUserId,
        ],
      );
      const manifestId = Number(ins.insertId);
      for (const s of ships) {
        await executeWithConnection(
          conn,
          `INSERT IGNORE INTO delivery_manifest_items (manifest_id, shipment_id, package_count, cod_amount) VALUES (?, ?, ?, ?)`,
          [manifestId, Number(s.id), Number(s.package_count ?? 1), roundMoney(s.cod_amount ?? 0)],
        );
      }
      return { id: manifestId, manifestNumber, shipmentCount: ships.length };
    });
  }

  async getShippingLabelHtml(shipmentId: number, lang: 'en' | 'bn', format: 'a4' | 'thermal_100x150' | 'compact') {
    const detail = await this.getShipmentDetail(shipmentId, { canViewCosts: false });
    return renderShippingLabelHtml({
      lang,
      format,
      shipmentNumber: detail.shipmentNumber,
      orderNumber: detail.orderNumber,
      recipientName: detail.recipientName,
      recipientPhone: detail.recipientPhone,
      addressText: detail.formattedAddress,
      courierName: detail.courierName,
      trackingReference: detail.trackingReference,
      packageCount: detail.packageCount,
      weightKg: detail.totalWeightKg,
      codAmount: detail.codAmount,
      specialInstructions: detail.specialInstructions,
    });
  }

  async getChallanHtml(
    shipmentId: number,
    lang: 'en' | 'bn',
    kind: 'challan' | 'packing_slip' | 'pickup_receipt',
    opts?: { scopedCustomerId?: number },
  ) {
    const detail = await this.getShipmentDetail(shipmentId, {
      canViewCosts: false,
      scopedCustomerId: opts?.scopedCustomerId,
    });
    return renderDeliveryChallanHtml({
      lang,
      documentKind: kind,
      documentNumber: detail.challanNumber || detail.shipmentNumber,
      shipmentNumber: detail.shipmentNumber,
      orderNumber: detail.orderNumber,
      dateText: toIsoDate(),
      recipientName: detail.recipientName,
      recipientPhone: detail.recipientPhone,
      addressText: detail.formattedAddress,
      deliveryMethodName: lang === 'bn' ? detail.methodNameBn : detail.methodNameEn,
      courierName: detail.courierName,
      trackingReference: detail.trackingReference,
      packageCount: detail.packageCount,
      items: detail.items.map((i) => ({
        title: lang === 'bn' ? i.productNameBn : i.productNameEn,
        quantityShipped: i.quantityShipped,
        packagingType: i.packagingType,
      })),
      notes: detail.customerNotes || detail.specialInstructions,
    });
  }

  async getManifestHtml(manifestId: number, lang: 'en' | 'bn') {
    const rows = await query<RowDataPacket[]>(`SELECT * FROM delivery_manifests WHERE id = ? LIMIT 1`, [manifestId]);
    if (rows.length === 0) throw new AppError('Manifest not found.', 404, 'MANIFEST_NOT_FOUND');
    const m = rows[0];
    const items = await query<RowDataPacket[]>(
      `SELECT mi.*, s.shipment_number, s.recipient_name, s.tracking_reference,
              s.delivery_address_snapshot_json, o.order_number
       FROM delivery_manifest_items mi
       JOIN shipments s ON s.id = mi.shipment_id
       JOIN orders o ON o.id = s.order_id
       WHERE mi.manifest_id = ?`,
      [manifestId],
    );
    return renderDeliveryManifestHtml({
      lang,
      manifestNumber: String(m.manifest_number),
      dispatchDate: String(m.dispatch_date),
      groupLabel: String(m.group_type).toUpperCase(),
      totalShipments: Number(m.shipment_count),
      totalPackages: Number(m.total_package_count),
      totalCodAmount: roundMoney(m.total_cod_amount ?? 0),
      items: items.map((it) => {
        const snap = parseJsonSafe<Record<string, unknown>>(it.delivery_address_snapshot_json, {});
        return {
          shipmentNumber: String(it.shipment_number),
          orderNumber: String(it.order_number),
          recipientName: String(it.recipient_name),
          area: String(snap.district || snap.upazilaThana || '—'),
          trackingReference: it.tracking_reference ? String(it.tracking_reference) : null,
          packageCount: Number(it.package_count),
          codAmount: roundMoney(it.cod_amount ?? 0),
        };
      }),
    });
  }

  // ---------------- Public Tracking (Strict PII Redaction) ----------------
  async lookupPublicTracking(params: { token?: string; shipmentNumber?: string; phoneLast4?: string }) {
    let rows: RowDataPacket[] = [];
    if (params.token) {
      const hash = hashTrackingToken(params.token);
      rows = await query<RowDataPacket[]>(
        `SELECT s.*, o.order_number, dm.name_en AS method_name_en, dm.name_bn AS method_name_bn
         FROM shipments s
         JOIN orders o ON o.id = s.order_id
         JOIN delivery_methods dm ON dm.id = s.delivery_method_id
         WHERE s.tracking_token_hash = ? LIMIT 1`,
        [hash],
      );
    } else if (params.shipmentNumber && params.phoneLast4) {
      rows = await query<RowDataPacket[]>(
        `SELECT s.*, o.order_number, dm.name_en AS method_name_en, dm.name_bn AS method_name_bn
         FROM shipments s
         JOIN orders o ON o.id = s.order_id
         JOIN delivery_methods dm ON dm.id = s.delivery_method_id
         WHERE s.shipment_number = ? AND RIGHT(s.recipient_phone, 4) = ? LIMIT 1`,
        [params.shipmentNumber, params.phoneLast4],
      );
    } else {
      throw new AppError(
        'Provide either a secure tracking token or both shipment number and last 4 digits of recipient phone.',
        422,
        'TRACKING_LOOKUP_INCOMPLETE',
      );
    }

    if (rows.length === 0) {
      throw new AppError('No shipment matched the provided tracking credentials.', 404, 'TRACKING_NOT_FOUND');
    }
    const r = rows[0];
    const timelineRows = await query<RowDataPacket[]>(
      `SELECT to_status_key, reason, created_at FROM delivery_status_history
       WHERE shipment_id = ? AND is_customer_visible = 1 ORDER BY id ASC`,
      [Number(r.id)],
    );
    const snap = parseJsonSafe<Record<string, unknown>>(r.delivery_address_snapshot_json, {});
    return buildCustomerSafeTrackingView({
      shipmentNumber: String(r.shipment_number),
      orderNumber: String(r.order_number),
      statusKey: String(r.status_key) as DeliveryStatusKey,
      deliveryMethodNameEn: String(r.method_name_en),
      deliveryMethodNameBn: String(r.method_name_bn),
      courierName: r.courier_name ? String(r.courier_name) : null,
      trackingReference: r.tracking_reference ? String(r.tracking_reference) : null,
      district: snap.district ? String(snap.district) : null,
      packageCount: Number(r.package_count ?? 1),
      expectedDeliveryDate: r.expected_delivery_date ? String(r.expected_delivery_date) : null,
      expectedDeliveryEndDate: r.expected_delivery_end_date ? String(r.expected_delivery_end_date) : null,
      dispatchedAt: r.dispatched_at ? String(r.dispatched_at) : null,
      deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
      timeline: timelineRows.map((t) => ({
        toStatusKey: String(t.to_status_key),
        reason: t.reason ? String(t.reason) : null,
        createdAt: String(t.created_at),
      })),
    });
  }

  // ---------------- Customer & Delivery Staff Scoped Lists ----------------
  async listCustomerShipments(userId: number) {
    const custRows = await query<RowDataPacket[]>(`SELECT id FROM customers WHERE user_id = ? LIMIT 1`, [userId]);
    if (custRows.length === 0) return [];
    const custId = Number(custRows[0].id);
    const rows = await query<RowDataPacket[]>(
      `SELECT s.id, s.shipment_number, s.tracking_reference, s.status_key, s.package_count,
              s.courier_name, s.expected_delivery_date, s.expected_delivery_end_date,
              s.dispatched_at, s.delivered_at, s.pickup_location, s.pickup_instructions,
              s.cod_amount, s.cod_status, o.order_number,
              dm.name_en AS method_name_en, dm.name_bn AS method_name_bn, dm.method_type
       FROM shipments s
       JOIN orders o ON o.id = s.order_id
       JOIN delivery_methods dm ON dm.id = s.delivery_method_id
       WHERE o.customer_id = ? AND s.cancelled_at IS NULL
       ORDER BY s.id DESC`,
      [custId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      shipmentNumber: String(r.shipment_number),
      orderNumber: String(r.order_number),
      trackingReference: r.tracking_reference ? String(r.tracking_reference) : null,
      statusKey: String(r.status_key) as DeliveryStatusKey,
      methodNameEn: String(r.method_name_en),
      methodNameBn: String(r.method_name_bn),
      methodType: String(r.method_type),
      courierName: r.courier_name ? String(r.courier_name) : null,
      packageCount: Number(r.package_count ?? 1),
      codAmount: roundMoney(r.cod_amount ?? 0),
      codStatus: String(r.cod_status ?? 'not_applicable'),
      expectedDeliveryDate: r.expected_delivery_date ? String(r.expected_delivery_date) : null,
      expectedDeliveryEndDate: r.expected_delivery_end_date ? String(r.expected_delivery_end_date) : null,
      dispatchedAt: r.dispatched_at ? String(r.dispatched_at) : null,
      deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
      pickupLocation: r.pickup_location ? String(r.pickup_location) : null,
      pickupInstructions: r.pickup_instructions ? String(r.pickup_instructions) : null,
    }));
  }

  async listStaffAssignedShipments(staffUserId: number) {
    const res = await this.listShipments({ staffId: staffUserId, canViewCosts: false, pageSize: 100 });
    return res.items;
  }

  // ---------------- Operational & Financial Reports + Safe CSV Export ----------------
  async getDeliveryReports(canViewCosts: boolean) {
    const [perfRows, zoneRows, courierRows, revRows] = await Promise.all([
      query<RowDataPacket[]>(
        `SELECT
           COUNT(CASE WHEN status_key = 'delivered' THEN 1 END) AS delivered_cnt,
           COUNT(CASE WHEN status_key = 'delivered' AND (SELECT COUNT(*) FROM delivery_attempts a WHERE a.shipment_id = s.id) <= 1 THEN 1 END) AS first_attempt_cnt,
           COUNT(CASE WHEN status_key = 'delivered' AND expected_delivery_date IS NOT NULL THEN 1 END) AS with_due_cnt,
           COUNT(CASE WHEN status_key = 'delivered' AND expected_delivery_date IS NOT NULL AND DATE(delivered_at) <= expected_delivery_date THEN 1 END) AS on_time_cnt,
           COALESCE(SUM(CASE WHEN status_key = 'delivered' AND dispatched_at IS NOT NULL AND delivered_at IS NOT NULL THEN TIMESTAMPDIFF(HOUR, dispatched_at, delivered_at) ELSE 0 END), 0) AS hours_sum,
           COUNT(CASE WHEN status_key = 'delivered' AND dispatched_at IS NOT NULL AND delivered_at IS NOT NULL THEN 1 END) AS hours_cnt
         FROM shipments s WHERE cancelled_at IS NULL`,
      ),
      query<RowDataPacket[]>(
        `SELECT COALESCE(dz.name_en, 'Unassigned Zone') AS zone_name, COUNT(s.id) AS total_shipments,
                SUM(CASE WHEN s.status_key = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
                SUM(CASE WHEN s.status_key = 'failed_delivery' THEN 1 ELSE 0 END) AS failed_count
         FROM shipments s LEFT JOIN delivery_zones dz ON dz.id = s.delivery_zone_id
         WHERE s.cancelled_at IS NULL
         GROUP BY zone_name`,
      ),
      query<RowDataPacket[]>(
        `SELECT COALESCE(cp.name_en, 'In-House / Pickup') AS courier_name, COUNT(s.id) AS total_shipments,
                SUM(CASE WHEN s.status_key = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
                SUM(CASE WHEN s.status_key = 'returned' THEN 1 ELSE 0 END) AS returned_count,
                COALESCE(SUM(s.delivery_charge), 0) AS billed_delivery_charge,
                COALESCE(SUM(s.delivery_cost_actual), 0) AS actual_delivery_cost
         FROM shipments s LEFT JOIN courier_providers cp ON cp.id = s.courier_provider_id
         WHERE s.cancelled_at IS NULL
         GROUP BY courier_name`,
      ),
      query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(delivery_charge), 0) AS billed_total,
                COALESCE(SUM(delivery_cost_actual), 0) AS actual_cost_total,
                COUNT(CASE WHEN delivery_cost_actual IS NULL THEN 1 END) AS missing_cost_count
         FROM shipments WHERE cancelled_at IS NULL`,
      ),
    ]);

    const p = perfRows[0] ?? {};
    const metrics = calculateDeliveryPerformanceMetrics({
      deliveredCount: Number(p.delivered_cnt ?? 0),
      firstAttemptDeliveredCount: Number(p.first_attempt_cnt ?? 0),
      onTimeDeliveredCount: Number(p.on_time_cnt ?? 0),
      deliveredWithDueDateCount: Number(p.with_due_cnt ?? 0),
      avgDeliveryHoursSum: Number(p.hours_sum ?? 0),
      avgDeliveryHoursCount: Number(p.hours_cnt ?? 0),
    });

    const rev = revRows[0] ?? {};
    return {
      performance: metrics,
      byZone: zoneRows.map((r) => ({
        zoneName: String(r.zone_name),
        totalShipments: Number(r.total_shipments ?? 0),
        deliveredCount: Number(r.delivered_count ?? 0),
        failedCount: Number(r.failed_count ?? 0),
      })),
      byCourier: courierRows.map((r) => ({
        courierName: String(r.courier_name),
        totalShipments: Number(r.total_shipments ?? 0),
        deliveredCount: Number(r.delivered_count ?? 0),
        returnedCount: Number(r.returned_count ?? 0),
        billedDeliveryCharge: canViewCosts ? roundMoney(r.billed_delivery_charge ?? 0) : null,
        actualDeliveryCost: canViewCosts ? roundMoney(r.actual_delivery_cost ?? 0) : null,
      })),
      financialSummary: canViewCosts
        ? {
            billedDeliveryChargeTotal: roundMoney(rev.billed_total ?? 0),
            actualDeliveryCostTotal: roundMoney(rev.actual_cost_total ?? 0),
            variance: roundMoney(Number(rev.billed_total ?? 0) - Number(rev.actual_cost_total ?? 0)),
            shipmentsMissingActualCost: Number(rev.missing_cost_count ?? 0),
          }
        : null,
    };
  }

  async exportShipmentsCsv(canViewCosts: boolean): Promise<string> {
    const data = await this.listShipments({ canViewCosts, page: 1, pageSize: 500 });
    const header = [
      'Shipment Number',
      'Order Number',
      'Status',
      'Method',
      'Courier',
      'Tracking Reference',
      'Packages',
      'COD Amount (BDT)',
      'Delivery Charge (BDT)',
      ...(canViewCosts ? ['Actual Cost (BDT)'] : []),
      'Scheduled Date',
      'Delivered At',
    ];
    const lines = [header.map(sanitizeCsvCell).join(',')];
    for (const s of data.items) {
      lines.push(
        [
          s.shipmentNumber,
          s.orderNumber,
          s.statusKey,
          s.methodNameEn,
          s.courierName || '',
          s.trackingReference || '',
          s.packageCount,
          s.codAmount.toFixed(2),
          s.deliveryCharge.toFixed(2),
          ...(canViewCosts ? [s.deliveryCostActual !== null ? s.deliveryCostActual.toFixed(2) : ''] : []),
          s.scheduledDispatchDate || '',
          s.deliveredAt || '',
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }
    return lines.join('\r\n');
  }

  async listAuditLogs() {
    const rows = await query<RowDataPacket[]>(
      `SELECT l.*, u.full_name AS actor_name
       FROM delivery_audit_logs l LEFT JOIN users u ON u.id = l.actor_user_id
       ORDER BY l.id DESC LIMIT 200`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      shipmentId: r.shipment_id ? Number(r.shipment_id) : null,
      entityType: String(r.entity_type),
      actionType: String(r.action_type),
      source: String(r.source),
      details: String(r.details),
      actorName: r.actor_name ? String(r.actor_name) : null,
      createdAt: String(r.created_at),
    }));
  }

  async issueVerificationCode(shipmentId: number, purpose: 'pod_delivery' | 'customer_pickup', actorUserId: number) {
    const { code, codeHash } = generateDeliveryVerificationCode();
    await withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        `INSERT INTO delivery_verification_codes (shipment_id, purpose, code_hash, expires_at, created_by)
         VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR), ?)`,
        [shipmentId, purpose, codeHash, actorUserId],
      );
      await writeDeliveryAuditTx(conn, {
        shipmentId,
        entityType: 'delivery_verification_code',
        actionType: 'verification_code_issued',
        actorUserId,
        details: `Issued ${purpose} single-use code (SMS delivery not configured; manual handoff available).`,
      });
    });
    return { code, expiresInHours: 24, smsDelivered: false };
  }

  async hashLookupHelper() {
    return crypto.randomUUID();
  }
}

export const deliveryService = new DeliveryService();
