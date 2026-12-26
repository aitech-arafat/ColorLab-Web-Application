import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { authRouter } from '../../modules/auth/auth.routes.js';
import { usersRouter } from '../../modules/users/users.routes.js';
import { permissionsRouter, rolesRouter } from '../../modules/roles/roles.routes.js';
import { publicRouter } from '../../modules/public/public.routes.js';
import { mediaAdminRouter, mediaPublicRouter } from '../../modules/media/media.routes.js';
import { adminCategoriesRouter } from '../../modules/categories/categories.routes.js';
import {
  adminCatalogRefsRouter,
  adminCatalogRouter,
} from '../../modules/catalog/catalog.routes.js';
import { adminPricingRouter, publicPricingRouter } from '../../modules/pricing/pricing.routes.js';
import { cartRouter } from '../../modules/cart/cart.routes.js';
import { checkoutRouter, customerAddressesRouter } from '../../modules/checkout/checkout.routes.js';
import { adminCouponsRouter } from '../../modules/coupons/coupons.routes.js';
import { adminOrdersRouter, customerOrdersRouter } from '../../modules/orders/orders.routes.js';
import {
  adminQuotationsRouter,
  customerQuotationsRouter,
  publicQuotationsRouter,
} from '../../modules/quotations/quotations.routes.js';
import {
  adminArtworkRouter,
  artworkTempRouter,
  customerArtworkRouter,
  privateArtworkFilesRouter,
} from '../../modules/artwork/artwork.routes.js';
import {
  adminAuditRouter,
  adminDashboardRouter,
  adminReportsRouter,
  adminSearchRouter,
  notificationsRouter,
} from '../../modules/dashboard/dashboard.routes.js';
import {
  adminCustomerClassificationsRouter,
  adminCustomersRouter,
} from '../../modules/customers/customers.routes.js';
import { adminCustomerGroupsRouter } from '../../modules/customer-groups/customer-groups.routes.js';
import {
  adminCrmRouter,
  adminCustomerCrmRouter,
  customerPortalRouter,
} from '../../modules/crm/crm.routes.js';
import {
  adminProductionRouter,
  customerProductionRouter,
  privateQcEvidenceRouter,
} from '../../modules/production/production.routes.js';
import { adminInventoryRouter } from '../../modules/inventory/inventory.routes.js';
import { adminWarehousesRouter } from '../../modules/warehouses/warehouses.routes.js';
import { adminSuppliersRouter } from '../../modules/suppliers/suppliers.routes.js';
import { adminPurchasesRouter } from '../../modules/purchases/purchases.routes.js';
import {
  adminAccountingRouter,
  customerInvoicesRouter,
} from '../../modules/accounting/accounting.routes.js';
import {
  adminPaymentsRouter,
  customerPaymentsRouter,
  privatePaymentEvidenceRouter,
  publicPaymentsRouter,
} from '../../modules/payments/payments.routes.js';
import {
  adminDeliveryRouter,
  courierWebhooksRouter,
  customerShipmentsRouter,
  deliveryStaffRouter,
  privateDeliveryEvidenceRouter,
  publicDeliveryRouter,
  publicTrackingRouter,
} from '../../modules/delivery/delivery.routes.js';
import {
  adminNotificationsMgmtRouter,
  userNotificationPreferencesRouter,
} from '../../modules/notifications/notifications.routes.js';
import { centralizedReportsRouter } from '../../modules/reports/reports.routes.js';
import {
  adminSettingsRouter,
  publicBrandingRouter,
  publicSettingsRouter,
} from '../../modules/settings/settings.routes.js';
import { installerRouter } from '../../modules/installer/installer.routes.js';
import { adminSeoRouter, publicSeoRouter } from '../../modules/seo/seo.routes.js';

export const v1Router = Router();

v1Router.use('/', healthRouter);
v1Router.use('/install', installerRouter);
v1Router.use('/public/settings', publicSettingsRouter);
v1Router.use('/public/branding', publicBrandingRouter);
v1Router.use('/public/pricing', publicPricingRouter);
v1Router.use('/public/delivery', publicDeliveryRouter);
v1Router.use('/public/tracking', publicTrackingRouter);
v1Router.use('/public/seo', publicSeoRouter);
v1Router.use('/public', publicRouter);
v1Router.use('/webhooks/couriers', courierWebhooksRouter);
v1Router.use('/payments/evidence', privatePaymentEvidenceRouter);
v1Router.use('/payments', publicPaymentsRouter);
v1Router.use('/delivery/evidence', privateDeliveryEvidenceRouter);
v1Router.use('/media', mediaPublicRouter);
v1Router.use('/artwork/temp', artworkTempRouter);
v1Router.use('/artwork/files', privateArtworkFilesRouter);
v1Router.use('/production/qc-evidence', privateQcEvidenceRouter);
v1Router.use('/cart', cartRouter);
v1Router.use('/checkout', checkoutRouter);
v1Router.use('/quotations', publicQuotationsRouter);
v1Router.use('/customer/addresses', customerAddressesRouter);
v1Router.use('/customer/orders', customerOrdersRouter);
v1Router.use('/customer/quotations', customerQuotationsRouter);
v1Router.use('/customer/artwork', customerArtworkRouter);
v1Router.use('/customer/production', customerProductionRouter);
v1Router.use('/customer/payments', customerPaymentsRouter);
v1Router.use('/customer/invoices', customerInvoicesRouter);
v1Router.use('/customer/shipments', customerShipmentsRouter);
v1Router.use('/customer/notifications', notificationsRouter, userNotificationPreferencesRouter);
v1Router.use('/customer', customerPortalRouter);
v1Router.use('/delivery-staff', deliveryStaffRouter);
v1Router.use('/auth', authRouter);
v1Router.use('/users', usersRouter);
v1Router.use('/roles', rolesRouter);
v1Router.use('/permissions', permissionsRouter);
v1Router.use('/admin/dashboard', adminDashboardRouter);
v1Router.use('/admin/search', adminSearchRouter);
v1Router.use(
  '/admin/notifications',
  notificationsRouter,
  userNotificationPreferencesRouter,
  adminNotificationsMgmtRouter,
);
v1Router.use('/admin/audit-logs', adminAuditRouter);
v1Router.use('/admin/reports', adminReportsRouter, centralizedReportsRouter);
v1Router.use('/admin/settings', adminSettingsRouter);
v1Router.use('/admin/seo', adminSeoRouter);
v1Router.use('/admin/customer-classifications', adminCustomerClassificationsRouter);
v1Router.use('/admin/customer-groups', adminCustomerGroupsRouter);
v1Router.use('/admin/customers', adminCustomersRouter, adminCustomerCrmRouter);
v1Router.use('/admin/crm', adminCrmRouter);
v1Router.use('/admin/categories', adminCategoriesRouter);
v1Router.use('/admin/products', adminCatalogRouter);
v1Router.use('/admin/catalog', adminCatalogRefsRouter);
v1Router.use('/admin/pricing', adminPricingRouter);
v1Router.use('/admin/orders', adminOrdersRouter);
v1Router.use('/admin/quotations', adminQuotationsRouter);
v1Router.use('/admin/artwork', adminArtworkRouter);
v1Router.use('/admin/production', adminProductionRouter);
v1Router.use('/admin/inventory', adminInventoryRouter);
v1Router.use('/admin/warehouses', adminWarehousesRouter);
v1Router.use('/admin/suppliers', adminSuppliersRouter);
v1Router.use('/admin/purchases', adminPurchasesRouter);
v1Router.use('/admin/payments', adminPaymentsRouter);
v1Router.use('/admin/accounting', adminAccountingRouter);
v1Router.use('/admin/delivery', adminDeliveryRouter);
v1Router.use('/admin/coupons', adminCouponsRouter);
v1Router.use('/admin/media', mediaAdminRouter);
