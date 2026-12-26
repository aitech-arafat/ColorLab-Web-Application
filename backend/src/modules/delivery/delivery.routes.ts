import { Router } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import { requireAnyPermission, requireAuth } from '../../middleware/auth.js';
import { csrfProtection as requireCsrf } from '../../middleware/csrf.js';
import { createRateLimiter } from '../../middleware/security.js';
import { deliveryController } from './delivery.controller.js';

const uploadEvidence = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.DELIVERY_EVIDENCE_MAX_BYTES, files: 1 },
});

const trackingRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  keyPrefix: 'public-tracking',
});

// 1. Public delivery methods/zones & rate-limited tracking
export const publicDeliveryRouter = Router();
publicDeliveryRouter.get('/methods', deliveryController.listPublicMethods);
publicDeliveryRouter.post('/quote', deliveryController.publicQuote);

export const publicTrackingRouter = Router();
publicTrackingRouter.post('/', trackingRateLimiter, deliveryController.publicTracking);

// 2. Courier webhook endpoint (HMAC/timestamp verified, no session cookie)
export const courierWebhooksRouter = Router();
courierWebhooksRouter.post('/:providerCode', deliveryController.courierWebhook);

// 3. Authenticated private delivery evidence streaming
export const privateDeliveryEvidenceRouter = Router();
privateDeliveryEvidenceRouter.get('/:uuid', requireAuth, deliveryController.streamEvidence);

// 4. Customer portal shipment tracking
export const customerShipmentsRouter = Router();
customerShipmentsRouter.use(requireAuth);
customerShipmentsRouter.get('/', deliveryController.listCustomerShipments);
customerShipmentsRouter.get('/:id', deliveryController.getCustomerShipment);
customerShipmentsRouter.get('/:id/challan/print', deliveryController.printCustomerChallan);
customerShipmentsRouter.post('/:id/return-request', requireCsrf, deliveryController.customerRequestReturn);

// 5. Delivery staff mobile workspace (assignment-scoped)
export const deliveryStaffRouter = Router();
deliveryStaffRouter.use(requireAuth);
deliveryStaffRouter.get(
  '/my-shipments',
  requireAnyPermission('delivery.view_assigned', 'delivery.view_all', 'delivery.manage'),
  deliveryController.listMyAssigned,
);
deliveryStaffRouter.get(
  '/my-shipments/:id',
  requireAnyPermission('delivery.view_assigned', 'delivery.view_all', 'delivery.manage'),
  deliveryController.getMyShipment,
);
deliveryStaffRouter.post(
  '/my-shipments/:id/pickup',
  requireCsrf,
  requireAnyPermission('delivery.update_status', 'delivery.dispatch', 'delivery.manage'),
  deliveryController.staffPickup,
);
deliveryStaffRouter.post(
  '/my-shipments/:id/attempt',
  requireCsrf,
  requireAnyPermission('delivery.record_attempt', 'delivery.update_status', 'delivery.manage'),
  deliveryController.staffAttempt,
);
deliveryStaffRouter.post(
  '/my-shipments/:id/complete',
  requireCsrf,
  requireAnyPermission('delivery.confirm_delivery', 'delivery.update_status', 'delivery.manage'),
  deliveryController.staffComplete,
);
deliveryStaffRouter.post(
  '/my-shipments/:id/cod-collection',
  requireCsrf,
  requireAnyPermission('delivery.record_cod', 'delivery.update_status', 'delivery.manage'),
  deliveryController.staffCodCollection,
);

// 6. Admin ERP Delivery Management Router
export const adminDeliveryRouter = Router();
adminDeliveryRouter.use(requireAuth);

adminDeliveryRouter.get(
  '/overview',
  requireAnyPermission('delivery.view_all', 'delivery.view_reports', 'delivery.manage'),
  deliveryController.overview,
);
adminDeliveryRouter.get(
  '/ready-orders',
  requireAnyPermission('delivery.view_all', 'delivery.create_shipment', 'delivery.manage'),
  deliveryController.listReadyOrders,
);
adminDeliveryRouter.get(
  '/shipments',
  requireAnyPermission('delivery.view_all', 'delivery.manage'),
  deliveryController.listShipments,
);
adminDeliveryRouter.post(
  '/shipments',
  requireCsrf,
  requireAnyPermission('delivery.create_shipment', 'delivery.assign', 'delivery.manage'),
  deliveryController.createShipment,
);
adminDeliveryRouter.get(
  '/shipments/:id',
  requireAnyPermission('delivery.view_all', 'delivery.view_assigned', 'delivery.manage'),
  deliveryController.getShipment,
);
adminDeliveryRouter.post(
  '/shipments/:id/assign',
  requireCsrf,
  requireAnyPermission('delivery.assign', 'delivery.manage'),
  deliveryController.assignStaff,
);
adminDeliveryRouter.post(
  '/shipments/:id/schedule',
  requireCsrf,
  requireAnyPermission('delivery.schedule', 'delivery.manage'),
  deliveryController.scheduleShipment,
);
adminDeliveryRouter.post(
  '/shipments/:id/dispatch',
  requireCsrf,
  requireAnyPermission('delivery.dispatch', 'delivery.update_status', 'delivery.manage'),
  deliveryController.dispatchShipment,
);
adminDeliveryRouter.post(
  '/shipments/:id/status',
  requireCsrf,
  requireAnyPermission('delivery.update_status', 'delivery.manage'),
  deliveryController.updateStatus,
);
adminDeliveryRouter.post(
  '/shipments/:id/attempt',
  requireCsrf,
  requireAnyPermission('delivery.record_attempt', 'delivery.update_status', 'delivery.manage'),
  deliveryController.recordAttempt,
);
adminDeliveryRouter.post(
  '/shipments/:id/complete',
  requireCsrf,
  requireAnyPermission('delivery.confirm_delivery', 'delivery.update_status', 'delivery.manage'),
  deliveryController.completeDelivery,
);
adminDeliveryRouter.post(
  '/shipments/:id/cancel',
  requireCsrf,
  requireAnyPermission('delivery.cancel', 'delivery.manage'),
  deliveryController.cancelShipment,
);
adminDeliveryRouter.post(
  '/shipments/:id/evidence',
  requireCsrf,
  requireAnyPermission('delivery.confirm_delivery', 'delivery.record_attempt', 'delivery.update_status', 'delivery.manage'),
  uploadEvidence.single('evidence'),
  deliveryController.uploadEvidence,
);
adminDeliveryRouter.post(
  '/shipments/:id/book-courier',
  requireCsrf,
  requireAnyPermission('delivery.dispatch', 'delivery.manage_couriers', 'delivery.manage'),
  deliveryController.bookCourierManual,
);
adminDeliveryRouter.post(
  '/shipments/:id/book-courier-auto',
  requireCsrf,
  requireAnyPermission('delivery.manage_courier_integrations', 'delivery.manage'),
  deliveryController.bookCourierAuto,
);
adminDeliveryRouter.get(
  '/shipments/:id/label/print',
  requireAnyPermission('delivery.view_all', 'delivery.dispatch', 'delivery.manage'),
  deliveryController.printLabel,
);
adminDeliveryRouter.get(
  '/shipments/:id/challan/print',
  requireAnyPermission('delivery.view_all', 'delivery.dispatch', 'delivery.manage'),
  deliveryController.printChallan,
);

// Manifests
adminDeliveryRouter.post(
  '/manifests',
  requireCsrf,
  requireAnyPermission('delivery.dispatch', 'delivery.manage'),
  deliveryController.createManifest,
);
adminDeliveryRouter.get(
  '/manifests/:id/print',
  requireAnyPermission('delivery.view_all', 'delivery.dispatch', 'delivery.manage'),
  deliveryController.printManifest,
);

// Configuration
adminDeliveryRouter.get(
  '/config/methods',
  requireAnyPermission('delivery.view_all', 'delivery.manage_methods', 'delivery.manage'),
  deliveryController.listMethods,
);
adminDeliveryRouter.post(
  '/config/methods',
  requireCsrf,
  requireAnyPermission('delivery.manage_methods', 'delivery.manage'),
  deliveryController.upsertMethod,
);
adminDeliveryRouter.get(
  '/config/zones',
  requireAnyPermission('delivery.view_all', 'delivery.manage_zones', 'delivery.manage'),
  deliveryController.listZones,
);
adminDeliveryRouter.post(
  '/config/zones',
  requireCsrf,
  requireAnyPermission('delivery.manage_zones', 'delivery.manage'),
  deliveryController.upsertZone,
);
adminDeliveryRouter.get(
  '/config/pricing-rules',
  requireAnyPermission('delivery.view_all', 'delivery.manage_pricing', 'delivery.manage'),
  deliveryController.listPricingRules,
);
adminDeliveryRouter.post(
  '/config/pricing-rules',
  requireCsrf,
  requireAnyPermission('delivery.manage_pricing', 'delivery.manage'),
  deliveryController.createPricingRule,
);
adminDeliveryRouter.get(
  '/config/failure-reasons',
  requireAnyPermission('delivery.view_all', 'delivery.view_assigned', 'delivery.manage'),
  deliveryController.listFailureReasons,
);
adminDeliveryRouter.get(
  '/couriers',
  requireAnyPermission('delivery.view_all', 'delivery.manage_couriers', 'delivery.manage'),
  deliveryController.listCouriers,
);
adminDeliveryRouter.post(
  '/couriers',
  requireCsrf,
  requireAnyPermission('delivery.manage_couriers', 'delivery.manage'),
  deliveryController.upsertCourier,
);
adminDeliveryRouter.get(
  '/staff',
  requireAnyPermission('delivery.view_all', 'delivery.assign', 'delivery.manage'),
  deliveryController.listStaff,
);

// COD & Settlements
adminDeliveryRouter.get(
  '/cod/collections',
  requireAnyPermission('delivery.view_all', 'delivery.verify_cod', 'delivery.manage'),
  deliveryController.listCodCollections,
);
adminDeliveryRouter.post(
  '/cod/collections',
  requireCsrf,
  requireAnyPermission('delivery.record_cod', 'delivery.verify_cod', 'delivery.manage'),
  deliveryController.recordCodCollection,
);
adminDeliveryRouter.post(
  '/cod/collections/:id/verify',
  requireCsrf,
  requireAnyPermission('delivery.verify_cod', 'delivery.reconcile_cod', 'delivery.manage'),
  deliveryController.verifyCodCollection,
);
adminDeliveryRouter.get(
  '/cod/handovers',
  requireAnyPermission('delivery.view_all', 'delivery.manage_handovers', 'delivery.manage'),
  deliveryController.listStaffHandovers,
);
adminDeliveryRouter.post(
  '/cod/handovers',
  requireCsrf,
  requireAnyPermission('delivery.manage_handovers', 'delivery.manage'),
  deliveryController.createStaffHandover,
);
adminDeliveryRouter.get(
  '/cod/settlements',
  requireAnyPermission('delivery.view_all', 'delivery.manage_settlements', 'delivery.reconcile_cod', 'delivery.manage'),
  deliveryController.listCourierSettlements,
);
adminDeliveryRouter.post(
  '/cod/settlements',
  requireCsrf,
  requireAnyPermission('delivery.manage_settlements', 'delivery.reconcile_cod', 'delivery.manage'),
  deliveryController.createCourierSettlement,
);

// Returns & Incidents
adminDeliveryRouter.get(
  '/returns',
  requireAnyPermission('delivery.view_all', 'delivery.manage_returns', 'delivery.manage'),
  deliveryController.listReturns,
);
adminDeliveryRouter.post(
  '/returns',
  requireCsrf,
  requireAnyPermission('delivery.manage_returns', 'delivery.manage'),
  deliveryController.createReturn,
);
adminDeliveryRouter.post(
  '/returns/:id/inspect',
  requireCsrf,
  requireAnyPermission('delivery.manage_returns', 'delivery.manage'),
  deliveryController.inspectReturn,
);
adminDeliveryRouter.get(
  '/incidents',
  requireAnyPermission('delivery.view_all', 'delivery.manage_incidents', 'delivery.manage'),
  deliveryController.listIncidents,
);
adminDeliveryRouter.post(
  '/incidents',
  requireCsrf,
  requireAnyPermission('delivery.manage_incidents', 'delivery.manage'),
  deliveryController.createIncident,
);

// Reports & Audit
adminDeliveryRouter.get(
  '/reports',
  requireAnyPermission('delivery.view_reports', 'delivery.view_all', 'delivery.manage'),
  deliveryController.reports,
);
adminDeliveryRouter.get(
  '/reports/export.csv',
  requireAnyPermission('delivery.export_reports', 'delivery.view_reports', 'delivery.manage'),
  deliveryController.exportCsv,
);
adminDeliveryRouter.get(
  '/audit-logs',
  requireAnyPermission('delivery.view_audit', 'delivery.manage'),
  deliveryController.auditLogs,
);
