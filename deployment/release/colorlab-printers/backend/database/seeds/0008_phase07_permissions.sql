-- 0008_phase07_permissions.sql
-- Phase 07: Granular Order Management, Quotation & Coupon Permissions + Configurable Sequence Prefixes
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake orders, quotes, coupons, or customers.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('orders.change_status', 'ecommerce_orders', 'Update Order Workflow Status', 'অর্ডারের অবস্থা পরিবর্তন', 'Advance orders through validated operational workflow stages'),
  ('orders.assign', 'ecommerce_orders', 'Assign Orders to Staff', 'অর্ডার স্টাফ বরাদ্দ', 'Assign sales, designer, or coordinator ownership to orders'),
  ('orders.manage_notes', 'ecommerce_orders', 'Manage Order Notes', 'অর্ডার নোট পরিচালনা', 'Add internal staff notes and customer-visible status notes'),
  ('orders.adjust', 'ecommerce_orders', 'Apply Order Adjustments', 'অর্ডার সমন্বয় প্রয়োগ', 'Add controlled surcharge, discount, or correction lines with audit reason'),
  ('orders.cancel_request', 'ecommerce_orders', 'Request Order Cancellation', 'অর্ডার বাতিলের অনুরোধ', 'Submit cancellation requests for eligible customer orders'),
  ('orders.cancel_approve', 'ecommerce_orders', 'Approve or Reject Cancellations', 'বাতিল অনুরোধ অনুমোদন/প্রত্যাখ্যান', 'Review, approve, or reject customer cancellation requests'),
  ('quotations.view_own', 'ecommerce_orders', 'View Own Quotations', 'নিজস্ব কোটেশন দেখা', 'Inspect personal custom quote requests, versions, and terms'),
  ('quotations.view_all', 'ecommerce_orders', 'View All Quotations', 'সব কোটেশন দেখা', 'Inspect all customer quotation requests and version history'),
  ('quotations.create', 'ecommerce_orders', 'Create Custom Quotations', 'কোটেশন তৈরি', 'Create custom quotation records on behalf of customers'),
  ('quotations.edit', 'ecommerce_orders', 'Edit Quotation Specifications & Pricing', 'কোটেশন ও মূল্য সম্পাদনা', 'Build and edit quotation line items, terms, and validity'),
  ('quotations.publish', 'ecommerce_orders', 'Send Quotations & Revisions', 'কোটেশন ও রিভিশন পাঠানো', 'Publish official versioned quotations to customers'),
  ('quotations.convert', 'ecommerce_orders', 'Convert Approved Quotations to Orders', 'কোটেশন থেকে অর্ডার রূপান্তর', 'Convert accepted quotations into confirmed orders once'),
  ('coupons.view', 'shopping_cart', 'View Discount Coupons', 'কুপন তালিকা দেখা', 'Inspect promotional coupon rules and redemption logs'),
  ('coupons.manage', 'shopping_cart', 'Manage Discount Coupons', 'কুপন পরিচালনা', 'Create, update, pause, and archive discount coupons')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full Phase 07 order, quotation & coupon administration permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.assign', 'orders.manage_notes', 'orders.adjust',
  'orders.cancel_approve',
  'quotations.view_all', 'quotations.create', 'quotations.edit', 'quotations.publish', 'quotations.convert',
  'coupons.view', 'coupons.manage'
) WHERE r.role_key = 'admin';

-- Manager receives order coordination, cancellation approval, quotation approval/conversion & coupon view
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.assign', 'orders.manage_notes', 'orders.cancel_approve',
  'quotations.view_all', 'quotations.edit', 'quotations.publish', 'quotations.convert',
  'coupons.view'
) WHERE r.role_key = 'manager';

-- Sales Executive receives order creation/notes/status intake & quotation building/sending (without unauthorized price overrides unless separately granted)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.manage_notes',
  'quotations.view_all', 'quotations.create', 'quotations.edit', 'quotations.publish', 'quotations.convert',
  'coupons.view'
) WHERE r.role_key = 'sales_executive';

-- Production Manager receives order status progression visibility and production stage transitions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.manage_notes'
) WHERE r.role_key = 'production_manager';

-- Accountant receives read visibility for coupons & quotations alongside payment/financial workflows
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'quotations.view_all', 'coupons.view', 'orders.manage_notes'
) WHERE r.role_key = 'accountant';

-- Customer receives self-service order cancellation requests & own quotation access
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.cancel_request', 'quotations.view_own', 'quotations.create', 'quotations.convert'
) WHERE r.role_key = 'customer';

-- Update configurable sequence prefixes to ColorLab standard (CLP-ORD- / CLP-QTN-)
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('order', 'CLP-ORD-', 2026, 0, 6),
  ('quote', 'CLP-QTN-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('orders', 'order_number_prefix', 'CLP-ORD-', 'string', 0),
  ('orders', 'quote_number_prefix', 'CLP-QTN-', 'string', 0),
  ('orders', 'guest_cart_ttl_days', '14', 'number', 0),
  ('orders', 'quote_default_validity_days', '15', 'number', 0),
  ('orders', 'default_advance_payment_type', 'none', 'string', 1),
  ('orders', 'default_advance_payment_value', '0.00', 'number', 1)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
