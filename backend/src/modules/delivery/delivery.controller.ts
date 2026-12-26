import fs from 'node:fs';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { queryRows as query } from '../../config/database.js';
import type { RowDataPacket } from 'mysql2/promise';
import { resolveSafeDeliveryEvidencePath } from './delivery.storage.js';
import { deliveryService } from './delivery.service.js';
import {
  assignStaffSchema,
  cancelShipmentSchema,
  completeDeliverySchema,
  courierProviderSchema,
  createCourierSettlementSchema,
  createIncidentSchema,
  createManifestSchema,
  createReturnSchema,
  createShipmentSchema,
  createStaffHandoverSchema,
  deliveryMethodSchema,
  deliveryPricingRuleSchema,
  deliveryQuoteRequestSchema,
  deliveryZoneSchema,
  dispatchShipmentSchema,
  inspectReturnSchema,
  manualCourierBookingSchema,
  publicTrackingLookupSchema,
  recordAttemptSchema,
  recordCodCollectionSchema,
  scheduleShipmentSchema,
  verifyCodCollectionSchema,
} from './delivery.validator.js';
import type { DeliveryStatusKey } from './delivery.types.js';

function canViewCosts(req: Request): boolean {
  const perms = req.auth?.permissions ?? [];
  return (
    perms.includes('delivery.view_costs') ||
    perms.includes('delivery.manage') ||
    perms.includes('accounting.view')
  );
}

function parseId(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new AppError('Invalid numeric identifier.', 400, 'INVALID_ID');
  return n;
}

export const deliveryController = {
  // Public
  async listPublicMethods(_req: Request, res: Response, next: NextFunction) {
    try {
      const [methods, zones] = await Promise.all([
        deliveryService.listMethods(true),
        deliveryService.listZones(true),
      ]);
      res.json({ success: true, data: { methods, zones } });
    } catch (err) {
      next(err);
    }
  },

  async publicQuote(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = deliveryQuoteRequestSchema.parse(req.body);
      const quote = await deliveryService.quoteDeliveryCharge(parsed);
      res.json({ success: true, data: quote });
    } catch (err) {
      next(err);
    }
  },

  async publicTracking(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = publicTrackingLookupSchema.parse(req.body);
      const data = await deliveryService.lookupPublicTracking(parsed);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  // Webhook
  async courierWebhook(req: Request, res: Response, next: NextFunction) {
    try {
      const providerCode = String(req.params.providerCode || '').toLowerCase();
      const rawBody = (req as Request & { rawBody?: string }).rawBody || JSON.stringify(req.body ?? {});
      const signatureHeader = String(
        req.headers['x-courier-signature'] ||
          req.headers['x-signature'] ||
          req.headers['x-webhook-signature'] ||
          '',
      );
      const timestampHeader = req.headers['x-courier-timestamp']
        ? String(req.headers['x-courier-timestamp'])
        : null;
      const result = await deliveryService.processCourierWebhook({
        providerCode,
        rawBody,
        signatureHeader,
        timestampHeader,
        payload: (req.body ?? {}) as Record<string, unknown>,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  // Private evidence streaming
  async streamEvidence(req: Request, res: Response, next: NextFunction) {
    try {
      const uuid = String(req.params.uuid || '');
      const rec = await deliveryService.getEvidenceRecord(uuid);
      if (!rec) throw new AppError('Evidence file not found.', 404, 'EVIDENCE_NOT_FOUND');

      const perms = req.auth?.permissions ?? [];
      const userId = req.auth!.user.id;
      const isAuthorized =
        perms.includes('delivery.view_evidence') ||
        perms.includes('delivery.view_all') ||
        perms.includes('delivery.manage') ||
        Number(rec.assigned_staff_id) === userId;
      if (!isAuthorized) {
        throw new AppError('Access denied to delivery evidence.', 403, 'EVIDENCE_ACCESS_DENIED');
      }

      const absPath = resolveSafeDeliveryEvidencePath(String(rec.relative_path));
      if (!fs.existsSync(absPath)) {
        throw new AppError('Evidence file is missing from private storage.', 404, 'EVIDENCE_FILE_MISSING');
      }
      res.setHeader('Content-Type', String(rec.mime_type));
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(String(rec.original_name))}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      fs.createReadStream(absPath).pipe(res);
    } catch (err) {
      next(err);
    }
  },

  // Admin Overview & Shipments
  async overview(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await deliveryService.getOverview(canViewCosts(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async listReadyOrders(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listOrdersReadyForShipment();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },

  async listShipments(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await deliveryService.listShipments({
        status: req.query.status ? String(req.query.status) : undefined,
        courierId: req.query.courierId ? Number(req.query.courierId) : undefined,
        staffId: req.query.staffId ? Number(req.query.staffId) : undefined,
        zoneId: req.query.zoneId ? Number(req.query.zoneId) : undefined,
        codOnly: req.query.codOnly === 'true',
        q: req.query.q ? String(req.query.q) : undefined,
        dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
        dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 25,
        canViewCosts: canViewCosts(req),
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async getShipment(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await deliveryService.getShipmentDetail(parseId(req.params.id), {
        canViewCosts: canViewCosts(req),
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async createShipment(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createShipmentSchema.parse(req.body);
      const data = await deliveryService.createShipment(parsed, req.auth!.user.id, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async assignStaff(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = assignStaffSchema.parse(req.body);
      const data = await deliveryService.assignStaff(
        parseId(req.params.id),
        parsed.assignedStaffId,
        parsed.reason ?? null,
        req.auth!.user.id,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async scheduleShipment(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = scheduleShipmentSchema.parse(req.body);
      const data = await deliveryService.scheduleShipment(parseId(req.params.id), parsed, req.auth!.user.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async dispatchShipment(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = dispatchShipmentSchema.parse(req.body ?? {});
      const data = await deliveryService.dispatchShipment(parseId(req.params.id), parsed, req.auth!.user.id, 'admin');
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const statusKey = String(req.body?.statusKey ?? '') as DeliveryStatusKey;
      const data = await deliveryService.transitionShipmentStatus(
        parseId(req.params.id),
        statusKey,
        req.auth!.user.id,
        'admin',
        req.body?.reason ? String(req.body.reason) : null,
        req.body?.notes ? String(req.body.notes) : null,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async recordAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = recordAttemptSchema.parse(req.body);
      const data = await deliveryService.recordAttempt(parseId(req.params.id), parsed, req.auth!.user.id, 'admin');
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async completeDelivery(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = completeDeliverySchema.parse(req.body);
      const data = await deliveryService.completeDelivery(parseId(req.params.id), parsed, req.auth!.user.id, 'admin');
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async cancelShipment(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = cancelShipmentSchema.parse(req.body);
      const data = await deliveryService.cancelShipment(parseId(req.params.id), parsed.reason, req.auth!.user.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async uploadEvidence(req: Request, res: Response, next: NextFunction) {
    try {
      const file = req.file;
      if (!file) throw new AppError('No evidence file uploaded.', 400, 'FILE_REQUIRED');
      const data = await deliveryService.uploadEvidence({
        shipmentId: parseId(req.params.id),
        category: String(req.body?.category || 'pod_photo'),
        notes: req.body?.notes ? String(req.body.notes) : null,
        file: { originalname: file.originalname, buffer: file.buffer },
        actorUserId: req.auth!.user.id,
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async bookCourierManual(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = manualCourierBookingSchema.parse(req.body);
      const data = await deliveryService.bookCourierManual(parseId(req.params.id), parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async bookCourierAuto(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await deliveryService.bookCourierAuto(
        parseId(req.params.id),
        parseId(req.body?.courierProviderId),
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  // Printable docs
  async printLabel(req: Request, res: Response, next: NextFunction) {
    try {
      const lang = req.query.lang === 'bn' ? 'bn' : 'en';
      const fmtRaw = String(req.query.format || 'a4');
      const format = fmtRaw === 'thermal_100x150' || fmtRaw === 'compact' ? fmtRaw : 'a4';
      const html = await deliveryService.getShippingLabelHtml(parseId(req.params.id), lang, format);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (err) {
      next(err);
    }
  },

  async printChallan(req: Request, res: Response, next: NextFunction) {
    try {
      const lang = req.query.lang === 'bn' ? 'bn' : 'en';
      const k = String(req.query.kind || 'challan');
      const kind = k === 'packing_slip' || k === 'pickup_receipt' ? k : 'challan';
      const html = await deliveryService.getChallanHtml(parseId(req.params.id), lang, kind);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (err) {
      next(err);
    }
  },

  async createManifest(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createManifestSchema.parse(req.body);
      const data = await deliveryService.createManifest(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async printManifest(req: Request, res: Response, next: NextFunction) {
    try {
      const lang = req.query.lang === 'bn' ? 'bn' : 'en';
      const html = await deliveryService.getManifestHtml(parseId(req.params.id), lang);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (err) {
      next(err);
    }
  },

  // Config
  async listMethods(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listMethods(false);
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async upsertMethod(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = deliveryMethodSchema.parse(req.body);
      const data = await deliveryService.upsertMethod(parsed, req.auth!.user.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async listZones(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listZones(false);
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async upsertZone(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = deliveryZoneSchema.parse(req.body);
      const data = await deliveryService.upsertZone(parsed, req.auth!.user.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async listPricingRules(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listPricingRules();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async createPricingRule(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = deliveryPricingRuleSchema.parse(req.body);
      const data = await deliveryService.createPricingRule(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async listFailureReasons(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listFailureReasons();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async listCouriers(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listCourierProviders();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async upsertCourier(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = courierProviderSchema.parse(req.body);
      const data = await deliveryService.upsertCourierProvider(parsed, req.auth!.user.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async listStaff(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listDeliveryStaff();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },

  // COD & Settlements
  async listCodCollections(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listCodCollections();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async recordCodCollection(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = recordCodCollectionSchema.parse(req.body);
      const data = await deliveryService.recordCodCollection(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async verifyCodCollection(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = verifyCodCollectionSchema.parse(req.body);
      const data = await deliveryService.verifyCodCollection(
        parseId(req.params.id),
        parsed.approve,
        parsed.rejectionReason ?? null,
        req.auth!.user.id,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async listStaffHandovers(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listStaffHandovers();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async createStaffHandover(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createStaffHandoverSchema.parse(req.body);
      const data = await deliveryService.createStaffHandover(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async listCourierSettlements(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listCourierSettlements();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async createCourierSettlement(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createCourierSettlementSchema.parse(req.body);
      const data = await deliveryService.createCourierSettlement(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  // Returns & Incidents
  async listReturns(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listReturns();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async createReturn(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createReturnSchema.parse(req.body);
      const data = await deliveryService.createReturn(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async inspectReturn(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = inspectReturnSchema.parse(req.body);
      const data = await deliveryService.inspectReturn(parseId(req.params.id), parsed, req.auth!.user.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async listIncidents(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listIncidents();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async createIncident(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createIncidentSchema.parse(req.body);
      const data = await deliveryService.createIncident(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  // Reports & Audit
  async reports(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await deliveryService.getDeliveryReports(canViewCosts(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async exportCsv(req: Request, res: Response, next: NextFunction) {
    try {
      const csv = await deliveryService.exportShipmentsCsv(canViewCosts(req));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="colorlab-shipments.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  },
  async auditLogs(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listAuditLogs();
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },

  // Customer Portal
  async listCustomerShipments(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listCustomerShipments(req.auth!.user.id);
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async getCustomerShipment(req: Request, res: Response, next: NextFunction) {
    try {
      const custRows = await query<RowDataPacket[]>(`SELECT id FROM customers WHERE user_id = ? LIMIT 1`, [
        req.auth!.user.id,
      ]);
      if (custRows.length === 0) throw new AppError('Customer profile not found.', 404, 'CUSTOMER_NOT_FOUND');
      const data = await deliveryService.getShipmentDetail(parseId(req.params.id), {
        canViewCosts: false,
        scopedCustomerId: Number(custRows[0].id),
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async printCustomerChallan(req: Request, res: Response, next: NextFunction) {
    try {
      const custRows = await query<RowDataPacket[]>(`SELECT id FROM customers WHERE user_id = ? LIMIT 1`, [
        req.auth!.user.id,
      ]);
      if (custRows.length === 0) throw new AppError('Customer profile not found.', 404, 'CUSTOMER_NOT_FOUND');
      const lang = req.query.lang === 'bn' ? 'bn' : 'en';
      const html = await deliveryService.getChallanHtml(parseId(req.params.id), lang, 'challan', {
        scopedCustomerId: Number(custRows[0].id),
      });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (err) {
      next(err);
    }
  },
  async customerRequestReturn(req: Request, res: Response, next: NextFunction) {
    try {
      const shipmentId = parseId(req.params.id);
      const custRows = await query<RowDataPacket[]>(`SELECT id FROM customers WHERE user_id = ? LIMIT 1`, [
        req.auth!.user.id,
      ]);
      if (custRows.length === 0) throw new AppError('Customer profile not found.', 404, 'CUSTOMER_NOT_FOUND');
      // Verify ownership via detail call
      await deliveryService.getShipmentDetail(shipmentId, {
        canViewCosts: false,
        scopedCustomerId: Number(custRows[0].id),
      });
      const parsed = createReturnSchema.parse({ ...req.body, shipmentId, returnType: 'customer_return' });
      const data = await deliveryService.createReturn(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  // Delivery Staff Mobile Workspace
  async listMyAssigned(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await deliveryService.listStaffAssignedShipments(req.auth!.user.id);
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  },
  async getMyShipment(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await deliveryService.getShipmentDetail(parseId(req.params.id), {
        canViewCosts: false,
        scopedStaffUserId: req.auth!.user.id,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async staffPickup(req: Request, res: Response, next: NextFunction) {
    try {
      const shipmentId = parseId(req.params.id);
      await deliveryService.getShipmentDetail(shipmentId, {
        canViewCosts: false,
        scopedStaffUserId: req.auth!.user.id,
      });
      const data = await deliveryService.dispatchShipment(
        shipmentId,
        { notes: req.body?.notes ? String(req.body.notes) : 'Picked up by delivery staff' },
        req.auth!.user.id,
        'delivery_staff',
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async staffAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const shipmentId = parseId(req.params.id);
      await deliveryService.getShipmentDetail(shipmentId, {
        canViewCosts: false,
        scopedStaffUserId: req.auth!.user.id,
      });
      const parsed = recordAttemptSchema.parse(req.body);
      const data = await deliveryService.recordAttempt(shipmentId, parsed, req.auth!.user.id, 'staff');
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async staffComplete(req: Request, res: Response, next: NextFunction) {
    try {
      const shipmentId = parseId(req.params.id);
      await deliveryService.getShipmentDetail(shipmentId, {
        canViewCosts: false,
        scopedStaffUserId: req.auth!.user.id,
      });
      const parsed = completeDeliverySchema.parse(req.body);
      const data = await deliveryService.completeDelivery(shipmentId, parsed, req.auth!.user.id, 'delivery_staff');
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
  async staffCodCollection(req: Request, res: Response, next: NextFunction) {
    try {
      const shipmentId = parseId(req.params.id);
      await deliveryService.getShipmentDetail(shipmentId, {
        canViewCosts: false,
        scopedStaffUserId: req.auth!.user.id,
      });
      const parsed = recordCodCollectionSchema.parse({
        ...req.body,
        shipmentId,
        custodyType: 'delivery_staff',
      });
      const data = await deliveryService.recordCodCollection(parsed, req.auth!.user.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
};
