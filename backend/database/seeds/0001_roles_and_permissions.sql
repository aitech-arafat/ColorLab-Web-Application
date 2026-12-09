-- 0001_roles_and_permissions.sql
-- Essential Baseline Seeder: 11 Predefined Roles, Permissions & Role-Permission Mappings
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE)

INSERT INTO roles (role_key, name_en, name_bn, description, is_system_role) VALUES
  ('super_admin', 'Super Admin', 'সুপার অ্যাডমিন', 'Full unrestricted system control across all 18 modules', 1),
  ('admin', 'Admin', 'অ্যাডমিন', 'Day-to-day business operations, orders, catalog, pricing, and staff', 1),
  ('manager', 'Manager', 'ম্যানেজার', 'Departmental monitoring, orders, production oversight, and reports', 1),
  ('sales_executive', 'Sales Executive', 'সেলস এক্সিকিউটিভ', 'Customer profiles, quotations, order creation, and sales follow-up', 1),
  ('designer', 'Designer', 'ডিজাইনার', 'Assigned artwork review, revisions, and customer proof submission', 1),
  ('production_manager', 'Production Manager', 'প্রোডাকশন ম্যানেজার', 'Job cards, task assignment, production stages, and schedules', 1),
  ('production_staff', 'Production Staff', 'প্রোডাকশন স্টাফ', 'Assigned production tasks, progress updates, and wastage reporting', 1),
  ('inventory_manager', 'Inventory Manager', 'ইনভেন্টরি ম্যানেজার', 'Materials, stock movements, suppliers, and purchase orders', 1),
  ('accountant', 'Accountant', 'অ্যাকাউন্ট্যান্ট', 'Payments, income, expenses, journal entries, and financial reports', 1),
  ('delivery_staff', 'Delivery Staff', 'ডেলিভারি স্টাফ', 'Assigned shipments, dispatch updates, and delivery confirmation', 1),
  ('customer', 'Customer', 'কাস্টমার', 'Customer portal, orders, artwork upload/approval, and invoices', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

INSERT INTO permissions (permission_key, module_key, name_en, description) VALUES
  ('auth.manage_sessions', 'authentication', 'Manage Sessions', 'View and revoke active authentication sessions'),
  ('users.view', 'user_management', 'View Users & Roles', 'View staff accounts and role assignments'),
  ('users.manage', 'user_management', 'Manage Users & Roles', 'Create, edit, suspend users and assign roles'),
  ('roles.manage', 'user_management', 'Manage Permissions', 'Configure role permission assignments'),
  ('customers.view', 'customer_management', 'View Customers', 'View customer profiles and addresses'),
  ('customers.manage', 'customer_management', 'Manage Customers', 'Create and update customer records and notes'),
  ('products.view', 'product_management', 'View Catalog', 'View products and categories'),
  ('products.manage', 'product_management', 'Manage Catalog', 'Create, edit, reorder, and archive categories and products'),
  ('pricing.view', 'pricing_engine', 'View Pricing Rules', 'View printing pricing configurations and tiers'),
  ('pricing.manage', 'pricing_engine', 'Manage Pricing Rules', 'Configure paper, machine, finishing, and margin rules'),
  ('cart.use', 'shopping_cart', 'Use Shopping Cart', 'Manage personal shopping cart items'),
  ('orders.view_own', 'ecommerce_orders', 'View Own Orders', 'View own orders and tracking timeline'),
  ('orders.view_all', 'ecommerce_orders', 'View All Orders', 'View all customer orders and quotations'),
  ('orders.create', 'ecommerce_orders', 'Create Orders', 'Place orders or create customer orders and quotations'),
  ('orders.manage', 'ecommerce_orders', 'Manage Orders', 'Transition order statuses and manage adjustments'),
  ('artwork.upload_own', 'artwork_management', 'Upload & Approve Own Artwork', 'Upload artwork and approve proofs for own orders'),
  ('artwork.review', 'artwork_management', 'Review & Revise Artwork', 'Download artwork, upload revisions, and submit proofs'),
  ('payments.view_own', 'payment_management', 'View Own Payments', 'View personal payment history and receipts'),
  ('payments.manage', 'payment_management', 'Manage Payments', 'Record, verify, and refund payments'),
  ('production.view', 'production_management', 'View Production', 'View job cards and production progress'),
  ('production.manage', 'production_management', 'Manage Production', 'Create job cards, assign tasks, and update stages'),
  ('production.update_task', 'production_management', 'Update Assigned Tasks', 'Update task progress and report wastage'),
  ('inventory.view', 'inventory_management', 'View Inventory', 'View inventory items and stock levels'),
  ('inventory.manage', 'inventory_management', 'Manage Inventory', 'Manage items and record stock movements/adjustments'),
  ('suppliers.manage', 'supplier_management', 'Manage Suppliers', 'Manage supplier profiles and balances'),
  ('purchases.manage', 'purchase_management', 'Manage Purchases', 'Create purchase orders, receive stock, and record returns'),
  ('accounting.view', 'accounting', 'View Accounting', 'View accounts, ledgers, and financial summaries'),
  ('accounting.manage', 'accounting', 'Manage Accounting', 'Post journal entries, expenses, income, and reversals'),
  ('delivery.view_assigned', 'delivery_management', 'View Assigned Deliveries', 'View assigned shipments and addresses'),
  ('delivery.manage', 'delivery_management', 'Manage Deliveries', 'Create shipments, assign drivers, and configure zones'),
  ('delivery.update_status', 'delivery_management', 'Update Delivery Status', 'Update dispatch and delivery confirmation'),
  ('notifications.view', 'notification_management', 'View Notifications', 'View and manage personal in-app notifications'),
  ('reports.view_operational', 'reports', 'View Operational Reports', 'View sales, order, inventory, and production reports'),
  ('reports.view_financial', 'reports', 'View Financial Reports', 'View profit & loss, cash flow, receivables, and payables'),
  ('settings.manage', 'system_settings', 'Manage System Settings', 'Update website, localization, tax, invoice, and system settings'),
  ('audit.view', 'system_settings', 'View Audit Logs', 'Inspect system and financial audit trails')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  description = VALUES(description);

-- Super Admin receives all permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives operational & business management permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'users.view', 'users.manage', 'customers.view', 'customers.manage',
  'products.view', 'products.manage', 'pricing.view', 'pricing.manage',
  'orders.view_all', 'orders.create', 'orders.manage', 'artwork.review',
  'payments.manage', 'production.view', 'production.manage',
  'inventory.view', 'inventory.manage', 'suppliers.manage', 'purchases.manage',
  'accounting.view', 'delivery.manage', 'notifications.view',
  'reports.view_operational', 'audit.view'
) WHERE r.role_key = 'admin';

-- Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'customers.view', 'products.view', 'pricing.view', 'orders.view_all',
  'orders.manage', 'production.view', 'inventory.view', 'delivery.manage',
  'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'manager';

-- Sales Executive
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'customers.view', 'customers.manage', 'products.view', 'pricing.view',
  'orders.view_all', 'orders.create', 'notifications.view'
) WHERE r.role_key = 'sales_executive';

-- Designer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.view_all', 'artwork.review', 'notifications.view'
) WHERE r.role_key = 'designer';

-- Production Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.view_all', 'production.view', 'production.manage', 'production.update_task',
  'inventory.view', 'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'production_manager';

-- Production Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view', 'production.update_task', 'notifications.view'
) WHERE r.role_key = 'production_staff';

-- Inventory Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view', 'inventory.manage', 'suppliers.manage', 'purchases.manage',
  'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'inventory_manager';

-- Accountant
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'customers.view', 'orders.view_all', 'payments.manage', 'accounting.view',
  'accounting.manage', 'suppliers.manage', 'reports.view_financial',
  'notifications.view', 'audit.view'
) WHERE r.role_key = 'accountant';

-- Delivery Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'delivery.view_assigned', 'delivery.update_status', 'notifications.view'
) WHERE r.role_key = 'delivery_staff';

-- Customer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'products.view', 'cart.use', 'orders.view_own', 'orders.create',
  'artwork.upload_own', 'payments.view_own', 'notifications.view'
) WHERE r.role_key = 'customer';
