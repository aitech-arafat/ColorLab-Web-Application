-- 0005_granular_permissions.sql
-- Phase 03: Granular Action-Level RBAC Permissions across all 18 Modules & 11 Roles
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE)

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Module 01: Authentication
  ('auth.manage_sessions', 'authentication', 'Manage Own Sessions', 'নিজস্ব সেশন পরিচালনা', 'View and revoke personal active sessions'),
  ('auth.revoke_user_sessions', 'authentication', 'Revoke User Sessions', 'ব্যবহারকারীর সেশন বাতিল', 'Force logout sessions of other users'),

  -- Module 02: User Management
  ('users.view', 'user_management', 'View Users & Staff', 'ব্যবহারকারী ও স্টাফ দেখা', 'View user directory, staff profiles, and account statuses'),
  ('users.create', 'user_management', 'Create Staff Accounts', 'স্টাফ অ্যাকাউন্ট তৈরি', 'Create staff accounts and issue setup invitations'),
  ('users.update', 'user_management', 'Update User Profiles', 'ব্যবহারকারীর তথ্য হালনাগাদ', 'Edit staff details and profile information'),
  ('users.manage_status', 'user_management', 'Suspend & Activate Users', 'ব্যবহারকারী সক্রিয়/স্থগিত করা', 'Activate, suspend, or unlock user accounts'),
  ('users.assign_roles', 'user_management', 'Assign User Roles', 'রোল নির্ধারণ', 'Assign and remove roles on user accounts'),
  ('roles.view', 'user_management', 'View Roles & Permissions', 'রোল ও পারমিশন দেখা', 'Inspect RBAC roles and permission mappings'),
  ('roles.manage', 'user_management', 'Manage Role Permissions', 'রোল পারমিশন পরিচালনা', 'Update permission assignments for non-protected roles'),

  -- Module 03: Customer Management
  ('customers.view', 'customer_management', 'View Customers', 'কাস্টমার দেখা', 'View customer profiles, groups, and addresses'),
  ('customers.create', 'customer_management', 'Create Customers', 'কাস্টমার তৈরি', 'Create individual and business customer accounts'),
  ('customers.update', 'customer_management', 'Update Customers', 'কাস্টমার হালনাগাদ', 'Edit customer profiles, notes, and addresses'),
  ('customers.export', 'customer_management', 'Export Customers', 'কাস্টমার এক্সপোর্ট', 'Export customer records'),

  -- Module 04: Product Management
  ('products.view', 'product_management', 'View Catalog & Products', 'ক্যাটালগ ও পণ্য দেখা', 'View print categories, products, and specifications'),
  ('products.create', 'product_management', 'Create Products & Categories', 'পণ্য ও ক্যাটাগরি তৈরি', 'Create new categories and products'),
  ('products.update', 'product_management', 'Update Products & Categories', 'পণ্য ও ক্যাটাগরি হালনাগাদ', 'Modify existing categories and products'),
  ('products.delete', 'product_management', 'Archive/Delete Products', 'পণ্য আর্কাইভ/মুছুন', 'Archive or remove unused products'),

  -- Module 05: Pricing Engine
  ('pricing.view', 'pricing_engine', 'View Pricing Rules', 'প্রাইসিং নিয়ম দেখা', 'View paper, machine, finishing, and tier pricing rules'),
  ('pricing.manage', 'pricing_engine', 'Manage Pricing Rules', 'প্রাইসিং নিয়ম পরিচালনা', 'Create, update, and activate printing pricing formulas'),

  -- Module 06: Shopping Cart
  ('cart.use', 'shopping_cart', 'Use Shopping Cart', 'শপিং কার্ট ব্যবহার', 'Add, edit, and clear items in personal cart'),

  -- Module 07: E-Commerce Orders
  ('orders.view_own', 'ecommerce_orders', 'View Own Orders', 'নিজস্ব অর্ডার দেখা', 'View personal orders, status timeline, and invoices'),
  ('orders.view_all', 'ecommerce_orders', 'View All Orders & Quotes', 'সব অর্ডার ও কোটেশন দেখা', 'View all customer orders and quotations'),
  ('orders.create', 'ecommerce_orders', 'Create Orders & Quotes', 'অর্ডার ও কোটেশন তৈরি', 'Place new orders or create staff quotations'),
  ('orders.update', 'ecommerce_orders', 'Update Order Details', 'অর্ডার তথ্য হালনাগাদ', 'Update order items, specifications, and assignments'),
  ('orders.approve', 'ecommerce_orders', 'Approve Quotations & Orders', 'কোটেশন ও অর্ডার অনুমোদন', 'Approve quotations and confirm production readiness'),
  ('orders.cancel', 'ecommerce_orders', 'Cancel Orders', 'অর্ডার বাতিল', 'Cancel eligible orders with audit reason'),

  -- Module 08: Artwork Management
  ('artwork.upload_own', 'artwork_management', 'Upload & Approve Own Artwork', 'আর্টওয়ার্ক আপলোড ও অনুমোদন', 'Upload design files and approve proofs for own orders'),
  ('artwork.view_assigned', 'artwork_management', 'View Assigned Artwork', 'নির্ধারিত আর্টওয়ার্ক দেখা', 'Access artwork files for assigned orders'),
  ('artwork.review', 'artwork_management', 'Review & Revise Artwork', 'আর্টওয়ার্ক রিভিউ ও রিভিশন', 'Review artwork, request revisions, and submit proofs'),
  ('artwork.approve', 'artwork_management', 'Approve Production Artwork', 'প্রোডাকশন আর্টওয়ার্ক অনুমোদন', 'Mark customer artwork print-ready'),

  -- Module 09: Payment Management
  ('payments.view_own', 'payment_management', 'View Own Payments', 'নিজস্ব পেমেন্ট দেখা', 'View personal payment records and receipts'),
  ('payments.view_all', 'payment_management', 'View All Payments', 'সব পেমেন্ট দেখা', 'View customer payments and due balances'),
  ('payments.create', 'payment_management', 'Record Payments', 'পেমেন্ট এন্ট্রি', 'Record cash, bank, bKash, or Nagad payments'),
  ('payments.verify', 'payment_management', 'Verify Payments', 'পেমেন্ট যাচাই', 'Verify bank/mobile payment references'),
  ('payments.refund', 'payment_management', 'Process Refunds', 'রিফান্ড প্রক্রিয়া', 'Approve and record customer refunds'),

  -- Module 10: Production Management
  ('production.view', 'production_management', 'View Production Jobs', 'প্রোডাকশন জব দেখা', 'View job cards and production schedules'),
  ('production.create', 'production_management', 'Create Job Cards', 'জব কার্ড তৈরি', 'Generate job cards for confirmed orders'),
  ('production.assign', 'production_management', 'Assign Production Tasks', 'প্রোডাকশন কাজ বরাদ্দ', 'Assign tasks to production staff and machines'),
  ('production.update_task', 'production_management', 'Update Production Stages', 'প্রোডাকশন ধাপ হালনাগাদ', 'Update assigned task progress and wastage'),
  ('production.approve', 'production_management', 'Approve QC & Completion', 'মান নিয়ন্ত্রণ ও সমাপ্তি অনুমোদন', 'Approve final quality check and production completion'),

  -- Module 11: Inventory Management
  ('inventory.view', 'inventory_management', 'View Inventory Stock', 'ইনভেন্টরি স্টক দেখা', 'Inspect paper, ink, plate, and finishing stock levels'),
  ('inventory.manage', 'inventory_management', 'Manage Inventory & Adjustments', 'ইনভেন্টরি ও সমন্বয় পরিচালনা', 'Create inventory items and record stock adjustments'),
  ('inventory.export', 'inventory_management', 'Export Inventory Reports', 'ইনভেন্টরি এক্সপোর্ট', 'Export stock valuation and movement logs'),

  -- Module 12: Supplier Management
  ('suppliers.view', 'supplier_management', 'View Suppliers', 'সাপ্লায়ার দেখা', 'View supplier profiles and payables'),
  ('suppliers.manage', 'supplier_management', 'Manage Suppliers', 'সাপ্লায়ার পরিচালনা', 'Create and update supplier accounts'),

  -- Module 13: Purchase Management
  ('purchases.view', 'purchase_management', 'View Purchases', 'ক্রয় আদেশ দেখা', 'View purchase orders and supplier invoices'),
  ('purchases.create', 'purchase_management', 'Create Purchase Orders', 'ক্রয় আদেশ তৈরি', 'Create purchase orders and receive stock'),
  ('purchases.approve', 'purchase_management', 'Approve Purchase Orders', 'ক্রয় আদেশ অনুমোদন', 'Approve purchase orders and returns'),

  -- Module 14: Accounting
  ('accounting.view', 'accounting', 'View Accounts & Ledgers', 'হিসাব ও লেজার দেখা', 'Inspect chart of accounts, trial balance, and ledgers'),
  ('accounting.post', 'accounting', 'Post Journal & Expense Entries', 'জার্নাল ও খরচ পোস্টিং', 'Post income, expenses, and journal entries'),
  ('accounting.reverse', 'accounting', 'Reverse Posted Entries', 'পোস্ট করা এন্ট্রি রিভার্স', 'Post authorized accounting reversal entries'),

  -- Module 15: Delivery Management
  ('delivery.view_assigned', 'delivery_management', 'View Assigned Shipments', 'নির্ধারিত ডেলিভারি দেখা', 'View assigned deliveries and recipient details'),
  ('delivery.view_all', 'delivery_management', 'View All Shipments', 'সব ডেলিভারি দেখা', 'View all shipments and delivery zones'),
  ('delivery.assign', 'delivery_management', 'Assign Delivery Staff', 'ডেলিভারি কর্মী নির্ধারণ', 'Create shipments and assign delivery riders'),
  ('delivery.update_status', 'delivery_management', 'Update Delivery Status', 'ডেলিভারি অবস্থা হালনাগাদ', 'Update dispatch, transit, and proof of delivery'),

  -- Module 16: Notification Management
  ('notifications.view', 'notification_management', 'View Notifications', 'নোটিফিকেশন দেখা', 'Read personal notifications and mark as read'),
  ('notifications.manage', 'notification_management', 'Manage Notification Rules', 'নোটিফিকেশন নিয়ম পরিচালনা', 'Configure templates and resend notifications'),

  -- Module 17: Reports
  ('reports.view_operational', 'reports', 'View Operational Reports', 'অপারেশনাল রিপোর্ট দেখা', 'Access sales, order, production, and stock reports'),
  ('reports.view_financial', 'reports', 'View Financial Reports', 'আর্থিক রিপোর্ট দেখা', 'Access P&L, cash flow, receivables, and payables'),
  ('reports.export', 'reports', 'Export Reports', 'রিপোর্ট এক্সপোর্ট', 'Export reports in PDF, Excel, or CSV'),

  -- Module 18: System Settings
  ('settings.view', 'system_settings', 'View System Settings', 'সিস্টেম সেটিংস দেখা', 'View localization, company, and tax settings'),
  ('settings.manage', 'system_settings', 'Manage System Settings', 'সিস্টেম সেটিংস পরিচালনা', 'Modify company, currency, SMTP, and security settings'),
  ('audit.view', 'system_settings', 'View Security & Audit Logs', 'নিরাপত্তা ও অডিট লগ দেখা', 'Inspect system, user activity, and security event logs'),
  ('audit.export', 'system_settings', 'Export Audit Logs', 'অডিট লগ এক্সপোর্ট', 'Export audit logs for compliance')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Ensure legacy permissions from seed 0001 also have Bengali titles
UPDATE permissions SET name_bn = 'ব্যবহারকারী পরিচালনা' WHERE permission_key = 'users.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'কাস্টমার পরিচালনা' WHERE permission_key = 'customers.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'ক্যাটালগ পরিচালনা' WHERE permission_key = 'products.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'অর্ডার পরিচালনা' WHERE permission_key = 'orders.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'পেমেন্ট পরিচালনা' WHERE permission_key = 'payments.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'প্রোডাকশন পরিচালনা' WHERE permission_key = 'production.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'ক্রয় পরিচালনা' WHERE permission_key = 'purchases.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'হিসাব পরিচালনা' WHERE permission_key = 'accounting.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'ডেলিভারি পরিচালনা' WHERE permission_key = 'delivery.manage' AND name_bn IS NULL;

-- Super Admin receives every permission in the catalog
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin least-privilege operational leadership
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'auth.revoke_user_sessions',
  'users.view', 'users.create', 'users.update', 'users.manage_status', 'users.assign_roles', 'roles.view',
  'customers.view', 'customers.create', 'customers.update', 'customers.export',
  'products.view', 'products.create', 'products.update', 'products.delete',
  'pricing.view', 'pricing.manage',
  'orders.view_all', 'orders.create', 'orders.update', 'orders.approve', 'orders.cancel',
  'artwork.view_assigned', 'artwork.review', 'artwork.approve',
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.refund',
  'production.view', 'production.create', 'production.assign', 'production.approve',
  'inventory.view', 'inventory.manage', 'inventory.export',
  'suppliers.view', 'suppliers.manage',
  'purchases.view', 'purchases.create', 'purchases.approve',
  'accounting.view',
  'delivery.view_all', 'delivery.assign', 'delivery.update_status',
  'notifications.view', 'notifications.manage',
  'reports.view_operational', 'reports.export',
  'settings.view', 'audit.view'
) WHERE r.role_key = 'admin';

-- Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'users.view', 'roles.view',
  'customers.view', 'customers.update',
  'products.view', 'pricing.view',
  'orders.view_all', 'orders.update', 'orders.approve',
  'artwork.view_assigned',
  'payments.view_all',
  'production.view', 'production.assign', 'production.approve',
  'inventory.view', 'suppliers.view', 'purchases.view', 'purchases.approve',
  'delivery.view_all', 'delivery.assign',
  'notifications.view', 'reports.view_operational', 'reports.export'
) WHERE r.role_key = 'manager';

-- Sales Executive
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'customers.view', 'customers.create', 'customers.update',
  'products.view', 'pricing.view',
  'orders.view_all', 'orders.create', 'orders.update',
  'payments.view_all', 'payments.create',
  'delivery.view_all', 'notifications.view'
) WHERE r.role_key = 'sales_executive';

-- Designer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'artwork.view_assigned', 'artwork.review', 'artwork.approve',
  'notifications.view'
) WHERE r.role_key = 'designer';

-- Production Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'orders.view_all',
  'production.view', 'production.create', 'production.assign', 'production.update_task', 'production.approve',
  'inventory.view', 'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'production_manager';

-- Production Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'production.view', 'production.update_task', 'notifications.view'
) WHERE r.role_key = 'production_staff';

-- Inventory Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'inventory.view', 'inventory.manage', 'inventory.export',
  'suppliers.view', 'suppliers.manage',
  'purchases.view', 'purchases.create', 'purchases.approve',
  'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'inventory_manager';

-- Accountant
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'customers.view', 'orders.view_all',
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.refund',
  'suppliers.view', 'purchases.view',
  'accounting.view', 'accounting.post', 'accounting.reverse',
  'reports.view_financial', 'reports.export',
  'notifications.view', 'audit.view'
) WHERE r.role_key = 'accountant';

-- Delivery Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'delivery.view_assigned', 'delivery.update_status', 'notifications.view'
) WHERE r.role_key = 'delivery_staff';

-- Customer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'products.view', 'cart.use',
  'orders.view_own', 'orders.create', 'artwork.upload_own',
  'payments.view_own', 'notifications.view'
) WHERE r.role_key = 'customer';
