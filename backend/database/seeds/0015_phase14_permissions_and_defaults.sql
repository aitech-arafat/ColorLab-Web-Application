-- 0015_phase14_permissions_and_defaults.sql
-- Phase 14 Structural Baseline Seeder: Granular Permissions, Role Grants,
-- Notification Event Registry across all 18 modules, Bilingual Default Templates,
-- Unconfigured Provider Profiles, Typed Settings Definitions, Integration Metadata & Feature Flags.
-- ZERO synthetic notifications, deliveries, queue items, reports, backups, or health check logs.

-- ============================================================================
-- 1. Granular Phase 14 Permissions (preserving existing 223 permissions)
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Notification Management
  ('notifications.manage_templates', 'notification_management', 'Manage Notification Templates', 'নোটিফিকেশন টেমপ্লেট পরিচালনা', 'Edit bilingual notification templates and view version history'),
  ('notifications.manage_events', 'notification_management', 'Configure Notification Events', 'নোটিফিকেশন ইভেন্ট কনফিগারেশন', 'Toggle event triggers, recipient roles, and channel routing'),
  ('notifications.manage_providers', 'notification_management', 'Manage Email/SMS/WhatsApp Providers', 'ইমেইল/এসএমএস/হোয়াটসঅ্যাপ প্রোভাইডার', 'Configure SMTP and messaging provider credentials and run tests'),
  ('notifications.process_queue', 'notification_management', 'Process & Retry Notification Queue', 'নোটিফিকেশন কিউ প্রসেস ও রিট্রাই', 'Manually trigger bounded queue processing and retry failed messages'),
  ('notifications.view_logs', 'notification_management', 'View Notification Delivery Logs', 'ডেলিভারি লগ দেখা', 'Inspect queue attempts, delivery logs, and provider error categories'),
  ('notifications.manage_preferences', 'notification_management', 'Manage Notification Preferences', 'নোটিফিকেশন পছন্দ পরিচালনা', 'Manage user/organization notification routing preferences'),
  -- Centralized Reporting
  ('reports.view_executive', 'reports', 'View Executive Overview Reports', 'এক্সিকিউটিভ ওভারভিউ রিপোর্ট', 'Access cross-module executive summaries and KPI trends'),
  ('reports.view_sales', 'reports', 'View Sales & Order Reports', 'বিক্রয় ও অর্ডার রিপোর্ট', 'View sales, orders, quotations, and coupon reports'),
  ('reports.view_customers', 'reports', 'View Customer & CRM Reports', 'কাস্টমার ও সিআরএম রিপোর্ট', 'View customer growth, groups, inquiries, and follow-up reports'),
  ('reports.view_production', 'reports', 'View Production & QC Reports', 'প্রোডাকশন ও কিউসি রিপোর্ট', 'View job cards, stage timing, QC defects, and wastage reports'),
  ('reports.view_inventory', 'reports', 'View Inventory & Purchase Reports', 'ইনভেন্টরি ও ক্রয় রিপোর্ট', 'View stock levels, movements, valuation, supplier, and PO reports'),
  ('reports.view_delivery', 'reports', 'View Delivery & COD Reports', 'ডেলিভারি ও সিওডি রিপোর্ট', 'View shipment, courier, return, and COD settlement reports'),
  ('reports.manage_saved', 'reports', 'Manage Saved Reports', 'সংরক্ষিত রিপোর্ট পরিচালনা', 'Create, update, share, and delete saved report configurations'),
  ('reports.view_exports', 'reports', 'View Report Export History', 'এক্সপোর্ট ইতিহাস দেখা', 'Inspect report export audit logs and metadata'),
  -- Business Settings & System Configuration
  ('settings.manage_business', 'system_settings', 'Manage Business Profile & Branding', 'ব্যবসায়িক প্রোফাইল ও ব্র্যান্ডিং', 'Edit business profile, contact details, logos, and brand theme'),
  ('settings.manage_content', 'system_settings', 'Manage Public Content & Policies', 'পাবলিক কনটেন্ট ও নীতিমালা', 'Edit bilingual storefront content, SEO, social links, and policy versions'),
  ('settings.manage_localization', 'system_settings', 'Manage Localization, Currency & Tax', 'ভাষা, মুদ্রা ও কর সেটিংস', 'Configure language, timezone, currency formatting, and tax settings'),
  ('settings.manage_documents', 'system_settings', 'Manage Invoice Templates & Numbering', 'ইনভয়েস টেমপ্লেট ও নাম্বারিং', 'Configure invoice/document settings and safe document number prefixes'),
  ('settings.manage_security', 'system_settings', 'Manage Security Policies', 'নিরাপত্তা নীতিমালা পরিচালনা', 'Update security policies within enforced minimum safeguards'),
  ('settings.manage_integrations', 'system_settings', 'Manage Integrations Center', 'ইন্টিগ্রেশন সেন্টার পরিচালনা', 'View and update external integration status and metadata'),
  ('settings.manage_features', 'system_settings', 'Manage Feature Flags', 'ফিচার ফ্ল্যাগ পরিচালনা', 'Enable or disable approved runtime feature flags'),
  ('settings.view_health', 'system_settings', 'View System Health & Info', 'সিস্টেম হেলথ ও তথ্য দেখা', 'Inspect live runtime, database readiness, and system diagnostics'),
  ('settings.manage_storage', 'system_settings', 'Manage Storage & Retention Cleanup', 'স্টোরেজ ও ক্লিনআপ পরিচালনা', 'Inspect storage metrics and run dry-run/approved temp file cleanup'),
  ('settings.manage_backups', 'system_settings', 'Manage Backup Guidance & History', 'ব্যাকআপ নির্দেশিকা ও ইতিহাস', 'Record manual backup notes and export sanitized configuration backups'),
  ('settings.manage_maintenance', 'system_settings', 'Control Maintenance Mode', 'রক্ষণাবেক্ষণ মোড নিয়ন্ত্রণ', 'Enable or disable controlled maintenance mode with safe staff recovery'),
  ('settings.view_history', 'system_settings', 'View Settings Change History', 'সেটিংস পরিবর্তনের ইতিহাস', 'Inspect masked settings change versions and audit trail')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Least-privilege Role Grants across existing 11 roles
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.module_key IN ('notification_management', 'reports', 'system_settings');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN (
    'notifications.view', 'notifications.manage', 'notifications.manage_templates',
    'notifications.manage_events', 'notifications.process_queue', 'notifications.view_logs',
    'notifications.manage_preferences',
    'reports.view_executive', 'reports.view_sales', 'reports.view_customers',
    'reports.view_production', 'reports.view_inventory', 'reports.view_delivery',
    'reports.manage_saved', 'reports.view_exports', 'reports.export',
    'reports.view_operational', 'reports.view_financial',
    'settings.view', 'settings.manage_business', 'settings.manage_content',
    'settings.manage_localization', 'settings.manage_documents', 'settings.manage_features',
    'settings.view_health', 'settings.manage_storage', 'settings.view_history',
    'settings.manage_backups', 'settings.manage_integrations'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'notifications.view', 'notifications.view_logs',
    'reports.view_executive', 'reports.view_sales', 'reports.view_customers',
    'reports.view_production', 'reports.view_inventory', 'reports.view_delivery',
    'reports.manage_saved', 'reports.view_exports', 'reports.export',
    'settings.view', 'settings.view_health'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'sales_executive'
  AND p.permission_key IN ('reports.view_sales', 'reports.view_customers', 'reports.manage_saved');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'production_manager'
  AND p.permission_key IN ('reports.view_production', 'reports.manage_saved');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'inventory_manager'
  AND p.permission_key IN ('reports.view_inventory', 'reports.manage_saved');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'accountant'
  AND p.permission_key IN ('reports.view_executive', 'reports.view_sales', 'reports.view_delivery', 'reports.view_exports', 'reports.manage_saved');

-- ============================================================================
-- 2. Notification Event Registry across all 18 approved modules
-- ============================================================================
INSERT INTO notification_events (
  event_key, module_key, category, name_en, name_bn, description_en,
  default_priority, security_mandatory, in_app_enabled, email_enabled, sms_enabled, whatsapp_enabled,
  recipient_roles_json, allowed_variables_json, is_active
) VALUES
  ('security.password_changed', 'authentication', 'security', 'Password Changed Alert', 'পাসওয়ার্ড পরিবর্তন সতর্কতা', 'Triggered whenever an account password is changed or reset.', 'critical', 1, 1, 1, 0, 0, '["super_admin","admin"]', '["userName","changedAt","ipAddress","appUrl"]', 1),
  ('security.login_locked', 'authentication', 'security', 'Account Lockout Warning', 'অ্যাকাউন্ট লক সতর্কতা', 'Triggered after repeated failed sign-in attempts lock an account.', 'critical', 1, 1, 1, 0, 0, '["super_admin","admin"]', '["userName","lockMinutes","appUrl"]', 1),
  ('user.staff_invited', 'user_management', 'account', 'Staff Account Invitation', 'স্টাফ অ্যাকাউন্ট আমন্ত্রণ', 'Sent when an administrator invites a new staff member.', 'high', 1, 1, 1, 0, 0, '["super_admin","admin"]', '["userName","roleName","setupUrl"]', 1),
  ('customer.created', 'customer_management', 'account', 'New Customer Registered', 'নতুন কাস্টমার নিবন্ধন', 'Notifies sales team when a new customer profile is created.', 'normal', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["customerName","customerCode","phone"]', 1),
  ('customer.issue_opened', 'customer_management', 'system', 'Service Issue Opened', 'সার্ভিস সমস্যা নথিভুক্ত', 'Alerts CRM staff when a customer service issue is raised.', 'high', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["ticketNumber","customerName","subject"]', 1),
  ('product.published', 'product_management', 'system', 'Product Published', 'পণ্য প্রকাশিত হয়েছে', 'Notifies catalog and sales teams when a product goes live.', 'low', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["productName","sku","categoryName"]', 1),
  ('pricing.rule_published', 'pricing_engine', 'system', 'Pricing Rule Published', 'প্রাইসিং নিয়ম প্রকাশিত', 'Alerts managers when a new pricing rule version is published.', 'normal', 0, 1, 0, 0, 0, '["super_admin","admin","manager"]', '["ruleName","versionNumber","actorName"]', 1),
  ('cart.quote_requested', 'shopping_cart', 'quotation', 'Cart Converted to Quote Request', 'কার্ট থেকে কোটেশন অনুরোধ', 'Triggered when a customer submits a quote request from cart.', 'normal', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["quoteNumber","customerName","itemCount"]', 1),
  ('order.placed', 'ecommerce_orders', 'order', 'Order Placed', 'নতুন অর্ডার সম্পন্ন', 'Confirms a newly placed printing order to customer and sales team.', 'high', 0, 1, 1, 0, 0, '["admin","manager","sales_executive"]', '["orderNumber","customerName","totalAmount","statusLabel","trackUrl"]', 1),
  ('order.status_changed', 'ecommerce_orders', 'order', 'Order Status Updated', 'অর্ডারের অবস্থা পরিবর্তিত', 'Updates customer when an order progresses through workflow stages.', 'normal', 0, 1, 1, 0, 0, '["sales_executive"]', '["orderNumber","customerName","previousStatus","statusLabel","trackUrl"]', 1),
  ('quotation.sent', 'ecommerce_orders', 'quotation', 'Quotation Sent to Customer', 'কোটেশন পাঠানো হয়েছে', 'Notifies customer when a formal quotation is ready for review.', 'high', 0, 1, 1, 0, 0, '["sales_executive"]', '["quoteNumber","customerName","totalAmount","validUntil","appUrl"]', 1),
  ('artwork.proof_ready', 'artwork_management', 'artwork', 'Artwork Proof Ready for Approval', 'আর্টওয়ার্ক প্রুফ অনুমোদনের জন্য প্রস্তুত', 'Alerts customer to review and approve uploaded print proof.', 'high', 0, 1, 1, 0, 0, '["designer"]', '["artworkNumber","orderNumber","customerName","versionNumber","appUrl"]', 1),
  ('artwork.revision_requested', 'artwork_management', 'artwork', 'Artwork Revision Requested', 'আর্টওয়ার্ক সংশোধনের অনুরোধ', 'Notifies assigned designer when customer requests changes.', 'high', 0, 1, 0, 0, 0, '["designer","admin"]', '["artworkNumber","orderNumber","customerName","notes"]', 1),
  ('payment.verified', 'payment_management', 'payment', 'Payment Verified', 'পেমেন্ট যাচাই সম্পন্ন', 'Confirms verified payment receipt to customer and accountant.', 'high', 0, 1, 1, 0, 0, '["accountant","admin"]', '["paymentNumber","orderNumber","amount","methodName","receiptUrl"]', 1),
  ('payment.failed', 'payment_management', 'payment', 'Payment Verification Rejected', 'পেমেন্ট যাচাই বাতিল', 'Notifies customer when a submitted payment requires attention.', 'high', 0, 1, 1, 0, 0, '["accountant","sales_executive"]', '["paymentNumber","orderNumber","reason","appUrl"]', 1),
  ('production.job_started', 'production_management', 'production', 'Production Job Started', 'প্রোডাকশন কাজ শুরু হয়েছে', 'Updates operations and customer when printing begins.', 'normal', 0, 1, 0, 0, 0, '["production_manager","sales_executive"]', '["jobNumber","orderNumber","stageLabel"]', 1),
  ('production.qc_failed', 'production_management', 'production', 'QC Inspection Hold / Rework', 'কিউসি হোল্ড / রিওয়ার্ক প্রয়োজন', 'Alerts production manager when a QC check fails.', 'high', 0, 1, 0, 0, 0, '["production_manager","admin"]', '["jobNumber","qcNumber","defectSummary"]', 1),
  ('inventory.low_stock', 'inventory_management', 'inventory', 'Low Stock Threshold Alert', 'কম স্টক সতর্কতা', 'Alerts inventory team when stock falls below reorder level.', 'high', 0, 1, 0, 0, 0, '["inventory_manager","manager","admin"]', '["itemCode","itemName","availableQty","reorderLevel","warehouseName"]', 1),
  ('supplier.registered', 'supplier_management', 'purchase', 'Supplier Added', 'নতুন সাপ্লায়ার যুক্ত হয়েছে', 'Notifies procurement team when a supplier profile is added.', 'low', 0, 1, 0, 0, 0, '["inventory_manager","manager"]', '["supplierCode","supplierName"]', 1),
  ('purchase.po_approved', 'purchase_management', 'purchase', 'Purchase Order Approved', 'ক্রয়াদেশ অনুমোদিত', 'Alerts procurement and warehouse team when PO is approved.', 'normal', 0, 1, 0, 0, 0, '["inventory_manager","accountant","manager"]', '["poNumber","supplierName","totalAmount"]', 1),
  ('accounting.period_locked', 'accounting', 'accounting', 'Accounting Period Closed', 'হিসাবকাল বন্ধ করা হয়েছে', 'Alerts finance admins when a fiscal period is closed.', 'high', 0, 1, 0, 0, 0, '["super_admin","admin","accountant"]', '["periodName","closedBy","closedAt"]', 1),
  ('delivery.dispatched', 'delivery_management', 'delivery', 'Shipment Dispatched', 'শিপমেন্ট পাঠানো হয়েছে', 'Notifies customer with tracking code when parcel is dispatched.', 'high', 0, 1, 1, 0, 0, '["delivery_staff","sales_executive"]', '["shipmentNumber","orderNumber","trackingCode","courierName","trackUrl"]', 1),
  ('delivery.delivered', 'delivery_management', 'delivery', 'Order Delivered', 'অর্ডার ডেলিভারি সম্পন্ন', 'Confirms delivery completion and proof of delivery recorded.', 'normal', 0, 1, 1, 0, 0, '["sales_executive","accountant"]', '["shipmentNumber","orderNumber","deliveredAt","trackUrl"]', 1),
  ('delivery.failed_attempt', 'delivery_management', 'delivery', 'Delivery Attempt Failed', 'ডেলিভারি চেষ্টা ব্যর্থ', 'Alerts customer and logistics team about an unsuccessful delivery attempt.', 'high', 0, 1, 1, 0, 0, '["manager","delivery_staff","sales_executive"]', '["shipmentNumber","orderNumber","reasonLabel","nextAction"]', 1),
  ('delivery.cod_discrepancy', 'delivery_management', 'delivery', 'COD Settlement Variance Alert', 'সিওডি সেটেলমেন্ট গরমিল সতর্কতা', 'Alerts accountant when courier/staff COD handover has a shortfall.', 'high', 0, 1, 0, 0, 0, '["accountant","manager","admin"]', '["referenceCode","expectedAmount","actualAmount","varianceAmount"]', 1),
  ('notification.queue_failure', 'notification_management', 'system', 'Notification Queue Delivery Failure', 'নোটিফিকেশন ডেলিভারি ব্যর্থ', 'Notifies admins when queued messages exceed retry attempts.', 'high', 0, 1, 0, 0, 0, '["super_admin","admin"]', '["channel","failedCount","lastError"]', 1),
  ('reports.export_completed', 'reports', 'system', 'Report Export Recorded', 'রিপোর্ট এক্সপোর্ট সম্পন্ন', 'Audits completion of a scheduled or large report export.', 'low', 0, 1, 0, 0, 0, '["admin"]', '["reportKey","exportFormat","rowCount"]', 1),
  ('system.maintenance_changed', 'system_settings', 'security', 'Maintenance Mode Changed', 'রক্ষণাবেক্ষণ মোড পরিবর্তিত', 'Mandatory alert when maintenance mode is toggled.', 'critical', 1, 1, 0, 0, 0, '["super_admin","admin"]', '["stateLabel","changedBy","message"]', 1)
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  category = VALUES(category),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  default_priority = VALUES(default_priority),
  security_mandatory = VALUES(security_mandatory),
  recipient_roles_json = VALUES(recipient_roles_json),
  allowed_variables_json = VALUES(allowed_variables_json);

-- ============================================================================
-- 3. Default Bilingual Notification Templates (Safe Mustache Placeholders)
-- ============================================================================
INSERT INTO notification_templates (
  template_key, channel, module_key, title_en, title_bn, subject_en, subject_bn,
  body_en, body_bn, variables_json, is_active, is_system_locked
) VALUES
  ('security.password_changed', 'email', 'authentication', 'Password Changed', 'পাসওয়ার্ড পরিবর্তিত হয়েছে', 'ColorLab Printers — Password Changed', 'কালারল্যাব প্রিন্টার্স — পাসওয়ার্ড পরিবর্তিত হয়েছে',
   'Hello {{userName}}, your account password was changed on {{changedAt}}. If you did not make this change, please contact ColorLab Printers immediately.',
   'প্রিয় {{userName}}, আপনার অ্যাকাউন্টের পাসওয়ার্ড {{changedAt}} সময়ে পরিবর্তন করা হয়েছে। আপনি এটি না করলে অবিলম্বে আমাদের সাথে যোগাযোগ করুন।',
   '["userName","changedAt","ipAddress","appUrl"]', 1, 1),
  ('order.placed', 'email', 'ecommerce_orders', 'Order Confirmation', 'অর্ডার নিশ্চিতকরণ', 'Order {{orderNumber}} Confirmed — ColorLab Printers', 'অর্ডার {{orderNumber}} নিশ্চিত — কালারল্যাব প্রিন্টার্স',
   'Hello {{customerName}}, thank you for ordering with ColorLab Printers. Your order {{orderNumber}} (Total: ৳{{totalAmount}}) has been received with status {{statusLabel}}.',
   'প্রিয় {{customerName}}, কালারল্যাব প্রিন্টার্সে অর্ডার করার জন্য ধন্যবাদ। আপনার অর্ডার {{orderNumber}} (মোট: ৳{{totalAmount}}) গৃহীত হয়েছে। বর্তমান অবস্থা: {{statusLabel}}।',
   '["orderNumber","customerName","totalAmount","statusLabel","trackUrl"]', 1, 0),
  ('order.placed', 'in_app', 'ecommerce_orders', 'New Order {{orderNumber}}', 'নতুন অর্ডার {{orderNumber}}', NULL, NULL,
   'Order {{orderNumber}} for {{customerName}} (৳{{totalAmount}}) is now {{statusLabel}}.',
   '{{customerName}}-এর অর্ডার {{orderNumber}} (৳{{totalAmount}}) বর্তমানে {{statusLabel}} অবস্থায় রয়েছে।',
   '["orderNumber","customerName","totalAmount","statusLabel","trackUrl"]', 1, 0),
  ('order.status_changed', 'email', 'ecommerce_orders', 'Order Status Update', 'অর্ডারের অবস্থা আপডেট', 'Order {{orderNumber}} is now {{statusLabel}}', 'অর্ডার {{orderNumber}} এখন {{statusLabel}}',
   'Hello {{customerName}}, your order {{orderNumber}} status has been updated to {{statusLabel}}. Track your order online anytime.',
   'প্রিয় {{customerName}}, আপনার অর্ডার {{orderNumber}}-এর অবস্থা পরিবর্তিত হয়ে {{statusLabel}} হয়েছে।',
   '["orderNumber","customerName","previousStatus","statusLabel","trackUrl"]', 1, 0),
  ('quotation.sent', 'email', 'ecommerce_orders', 'Quotation Ready', 'কোটেশন প্রস্তুত', 'Quotation {{quoteNumber}} — ColorLab Printers', 'কোটেশন {{quoteNumber}} — কালারল্যাব প্রিন্টার্স',
   'Hello {{customerName}}, your custom quotation {{quoteNumber}} totaling ৳{{totalAmount}} is ready for review. Valid until: {{validUntil}}.',
   'প্রিয় {{customerName}}, আপনার কাস্টম কোটেশন {{quoteNumber}} (মোট: ৳{{totalAmount}}) প্রস্তুত। মেয়াদ: {{validUntil}}।',
   '["quoteNumber","customerName","totalAmount","validUntil","appUrl"]', 1, 0),
  ('artwork.proof_ready', 'email', 'artwork_management', 'Artwork Proof Ready', 'আর্টওয়ার্ক প্রুফ প্রস্তুত', 'Proof Ready for Order {{orderNumber}}', 'অর্ডার {{orderNumber}}-এর প্রুফ প্রস্তুত',
   'Hello {{customerName}}, artwork proof {{artworkNumber}} (v{{versionNumber}}) for order {{orderNumber}} is ready for your approval.',
   'প্রিয় {{customerName}}, অর্ডার {{orderNumber}}-এর আর্টওয়ার্ক প্রুফ {{artworkNumber}} (ভার্সন {{versionNumber}}) আপনার অনুমোদনের জন্য প্রস্তুত।',
   '["artworkNumber","orderNumber","customerName","versionNumber","appUrl"]', 1, 0),
  ('payment.verified', 'email', 'payment_management', 'Payment Verified', 'পেমেন্ট যাচাইকৃত', 'Payment {{paymentNumber}} Verified — ColorLab Printers', 'পেমেন্ট {{paymentNumber}} যাচাই সম্পন্ন — কালারল্যাব প্রিন্টার্স',
   'Hello, payment {{paymentNumber}} of ৳{{amount}} via {{methodName}} for order {{orderNumber}} has been verified.',
   'অর্ডার {{orderNumber}}-এর জন্য {{methodName}} মাধ্যমে প্রাপ্ত ৳{{amount}} পেমেন্ট ({{paymentNumber}}) যাচাই সম্পন্ন হয়েছে।',
   '["paymentNumber","orderNumber","amount","methodName","receiptUrl"]', 1, 0),
  ('inventory.low_stock', 'in_app', 'inventory_management', 'Low Stock: {{itemName}}', 'কম স্টক: {{itemName}}', NULL, NULL,
   'Item {{itemCode}} ({{itemName}}) in {{warehouseName}} is at {{availableQty}}, below reorder level {{reorderLevel}}.',
   '{{warehouseName}}-এ {{itemCode}} ({{itemName}})-এর মজুত {{availableQty}}, যা রি-অর্ডার লেভেল {{reorderLevel}}-এর নিচে।',
   '["itemCode","itemName","availableQty","reorderLevel","warehouseName"]', 1, 0),
  ('delivery.dispatched', 'email', 'delivery_management', 'Shipment Dispatched', 'শিপমেন্ট পাঠানো হয়েছে', 'Order {{orderNumber}} Dispatched — Tracking {{trackingCode}}', 'অর্ডার {{orderNumber}} ডিসপ্যাচ হয়েছে — ট্র্যাকিং {{trackingCode}}',
   'Your shipment {{shipmentNumber}} for order {{orderNumber}} has been dispatched via {{courierName}}. Tracking code: {{trackingCode}}.',
   'অর্ডার {{orderNumber}}-এর শিপমেন্ট {{shipmentNumber}} {{courierName}}-এর মাধ্যমে পাঠানো হয়েছে। ট্র্যাকিং কোড: {{trackingCode}}।',
   '["shipmentNumber","orderNumber","trackingCode","courierName","trackUrl"]', 1, 0),
  ('delivery.delivered', 'email', 'delivery_management', 'Delivery Completed', 'ডেলিভারি সম্পন্ন', 'Order {{orderNumber}} Delivered — ColorLab Printers', 'অর্ডার {{orderNumber}} ডেলিভারি সম্পন্ন — কালারল্যাব প্রিন্টার্স',
   'Shipment {{shipmentNumber}} for order {{orderNumber}} has been delivered on {{deliveredAt}}. Thank you for printing with ColorLab Printers.',
   'অর্ডার {{orderNumber}}-এর শিপমেন্ট {{shipmentNumber}} {{deliveredAt}} তারিখে ডেলিভারি সম্পন্ন হয়েছে। কালারল্যাব প্রিন্টার্সের সাথে থাকার জন্য ধন্যবাদ।',
   '["shipmentNumber","orderNumber","deliveredAt","trackUrl"]', 1, 0),
  ('delivery.failed_attempt', 'in_app', 'delivery_management', 'Failed Delivery: {{shipmentNumber}}', 'ডেলিভারি ব্যর্থ: {{shipmentNumber}}', NULL, NULL,
   'Delivery attempt for {{shipmentNumber}} (Order {{orderNumber}}) failed: {{reasonLabel}}. Next action: {{nextAction}}.',
   'শিপমেন্ট {{shipmentNumber}} (অর্ডার {{orderNumber}})-এর ডেলিভারি চেষ্টা ব্যর্থ হয়েছে: {{reasonLabel}}। পরবর্তী পদক্ষেপ: {{nextAction}}।',
   '["shipmentNumber","orderNumber","reasonLabel","nextAction"]', 1, 0),
  ('system.maintenance_changed', 'in_app', 'system_settings', 'Maintenance Mode: {{stateLabel}}', 'রক্ষণাবেক্ষণ মোড: {{stateLabel}}', NULL, NULL,
   'System maintenance mode was set to {{stateLabel}} by {{changedBy}}. Note: {{message}}',
   '{{changedBy}} কর্তৃক রক্ষণাবেক্ষণ মোড {{stateLabel}} করা হয়েছে। বার্তা: {{message}}',
   '["stateLabel","changedBy","message"]', 1, 1)
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  title_en = VALUES(title_en),
  title_bn = VALUES(title_bn),
  variables_json = VALUES(variables_json);

-- ============================================================================
-- 4. Honest Unconfigured Provider Profiles (ZERO fake credentials)
-- ============================================================================
INSERT INTO notification_provider_configs (
  channel, provider_code, display_name, is_enabled, is_active, config_json, credentials_status, last_test_status
) VALUES
  ('email', 'smtp_custom', 'Custom SMTP (Nodemailer)', 0, 1, '{"port":465,"secure":true,"fromName":"ColorLab Printers","connectionTimeoutMs":8000}', 'unconfigured', 'untested'),
  ('sms', 'sms_bd_generic', 'SMS Gateway (Unconfigured)', 0, 0, '{"note":"Configure an official Bangladesh SMS provider API URL, sender ID, and key before enabling."}', 'unconfigured', 'untested'),
  ('whatsapp', 'whatsapp_cloud_api', 'WhatsApp Business Cloud API (Unconfigured)', 0, 0, '{"fallbackMode":"manual_link","contactNumber":"8801575820538"}', 'unconfigured', 'untested')
ON DUPLICATE KEY UPDATE
  display_name = VALUES(display_name);

-- ============================================================================
-- 5. Typed Settings Registry Definitions (Precedence: env > installer > db > default)
-- ============================================================================
INSERT INTO settings_definitions (
  setting_key, setting_group, value_type, default_value, validation_json,
  label_en, label_bn, description_en, description_bn,
  is_public, is_secret, is_env_overridable, env_var_name, requires_reauth, sort_order
) VALUES
  -- Business Profile
  ('business_name', 'business', 'string', 'ColorLab Printers', '{"min":2,"max":120}', 'Business Name (EN)', 'প্রতিষ্ঠানের নাম (ইংরেজি)', 'Official commercial display name.', 'অফিশিয়াল ব্যবসায়িক নাম।', 1, 0, 0, NULL, 0, 10),
  ('business_name_bn', 'business', 'string', 'কালারল্যাব প্রিন্টার্স', '{"min":2,"max":120}', 'Business Name (BN)', 'প্রতিষ্ঠানের নাম (বাংলা)', 'Official Bengali display name.', 'অফিশিয়াল বাংলা নাম।', 1, 0, 0, NULL, 0, 11),
  ('business_tagline_en', 'business', 'string', 'Commercial Offset, Digital & Packaging Printing', '{"max":200}', 'Tagline (EN)', 'ট্যাগলাইন (ইংরেজি)', 'Shown in storefront header/footer and documents.', 'ওয়েবসাইট ও ডকুমেন্টে প্রদর্শিত ট্যাগলাইন।', 1, 0, 0, NULL, 0, 12),
  ('business_tagline_bn', 'business', 'string', 'বাণিজ্যিক অফসেট, ডিজিটাল ও প্যাকেজিং প্রিন্টিং', '{"max":200}', 'Tagline (BN)', 'ট্যাগলাইন (বাংলা)', 'Bengali subtitle for storefront and documents.', 'ওয়েবসাইট ও ডকুমেন্টের বাংলা উপশিরোনাম।', 1, 0, 0, NULL, 0, 13),
  ('business_address', 'business', 'string', 'Laksam Bypass, Cumilla, Bangladesh', '{"min":4,"max":250}', 'Business Address (EN)', 'ঠিকানা (ইংরেজি)', 'Physical press house address.', 'প্রেস হাউসের ঠিকানা।', 1, 0, 0, NULL, 0, 14),
  ('business_address_bn', 'business', 'string', 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ', '{"min":4,"max":250}', 'Business Address (BN)', 'ঠিকানা (বাংলা)', 'Physical press house address in Bengali.', 'বাংলা ঠিকানা।', 1, 0, 0, NULL, 0, 15),
  ('business_phone', 'business', 'string', '01575820538', '{"min":6,"max":30}', 'Primary Phone', 'প্রাথমিক ফোন নম্বর', 'Public customer support telephone number.', 'কাস্টমার সাপোর্ট ফোন নম্বর।', 1, 0, 0, NULL, 0, 16),
  ('business_email', 'business', 'string', '', '{"max":191}', 'Public Contact Email', 'যোগাযোগের ইমেইল', 'Leave blank until an official mailbox is verified.', 'অফিশিয়াল ইমেইল যাচাই না হওয়া পর্যন্ত ফাঁকা রাখুন।', 1, 0, 0, NULL, 0, 17),
  ('business_website', 'business', 'string', 'https://colorlabprinters.com', '{"max":200}', 'Official Website URL', 'অফিশিয়াল ওয়েবসাইট', 'Public canonical website URL.', 'মূল ওয়েবসাইট ঠিকানা।', 1, 0, 0, 'APP_URL', 0, 18),
  ('business_hours_en', 'business', 'string', 'Saturday–Thursday, 9:00 AM–9:00 PM (Asia/Dhaka)', '{"max":200}', 'Opening Hours (EN)', 'কর্মঘণ্টা (ইংরেজি)', 'Displayed on contact page and footer.', 'যোগাযোগ পেজ ও ফুটারে প্রদর্শিত।', 1, 0, 0, NULL, 0, 19),
  ('business_hours_bn', 'business', 'string', 'শনিবার–বৃহস্পতিবার, সকাল ৯:০০ – রাত ৯:০০', '{"max":200}', 'Opening Hours (BN)', 'কর্মঘণ্টা (বাংলা)', 'Bengali opening hours summary.', 'বাংলায় কর্মঘণ্টা।', 1, 0, 0, NULL, 0, 20),
  -- Branding
  ('brand_primary_color', 'branding', 'string', '#142B4A', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Primary Brand Color', 'প্রাথমিক ব্র্যান্ড রঙ', 'Default Deep Navy #142B4A.', 'ডিফল্ট ডিপ নেভি #142B4A।', 1, 0, 0, NULL, 0, 30),
  ('brand_accent_color', 'branding', 'string', '#F28C28', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Accent Brand Color', 'অ্যাকসেন্ট ব্র্যান্ড রঙ', 'Default Print Orange #F28C28.', 'ডিফল্ট প্রিন্ট অরেঞ্জ #F28C28।', 1, 0, 0, NULL, 0, 31),
  ('brand_bg_color', 'branding', 'string', '#F7F8FA', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Background Color', 'ব্যাকগ্রাউন্ড রঙ', 'Default soft off-white #F7F8FA.', 'ডিফল্ট ব্যাকগ্রাউন্ড #F7F8FA।', 1, 0, 0, NULL, 0, 32),
  ('brand_surface_color', 'branding', 'string', '#FFFFFF', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Surface Color', 'সারফেস রঙ', 'Default card surface #FFFFFF.', 'ডিফল্ট কার্ড সারফেস #FFFFFF।', 1, 0, 0, NULL, 0, 33),
  ('brand_logo_url', 'branding', 'string', '', '{"max":300}', 'Primary Logo Path', 'প্রাথমিক লোগো পাথ', 'Uploaded logo image served from /api/v1/public/branding.', 'আপলোডকৃত লোগো পাথ।', 1, 0, 0, NULL, 0, 34),
  ('brand_favicon_url', 'branding', 'string', '', '{"max":300}', 'Favicon Path', 'ফেভিকন পাথ', 'Uploaded favicon image.', 'আপলোডকৃত ফেভিকন।', 1, 0, 0, NULL, 0, 35),
  -- Website & SEO & Social
  ('website_title', 'website', 'string', 'ColorLab Printers', '{"min":2,"max":120}', 'Website Title', 'ওয়েবসাইট শিরোনাম', 'Default browser tab title.', 'ব্রাউজার ট্যাব শিরোনাম।', 1, 0, 0, NULL, 0, 40),
  ('seo_meta_description_en', 'seo', 'string', 'Commercial offset, digital, wide-format, packaging, and publication printing in Cumilla, Bangladesh.', '{"max":320}', 'Meta Description (EN)', 'মেটা বিবরণ (ইংরেজি)', 'Default search engine description.', 'ডিফল্ট এসইও বিবরণ।', 1, 0, 0, NULL, 0, 50),
  ('seo_meta_description_bn', 'seo', 'string', 'কুমিল্লা, বাংলাদেশে বাণিজ্যিক অফসেট, ডিজিটাল, প্যাকেজিং ও পাবলিকেশন প্রিন্টিং।', '{"max":320}', 'Meta Description (BN)', 'মেটা বিবরণ (বাংলা)', 'Default Bengali SEO description.', 'ডিফল্ট বাংলা এসইও বিবরণ।', 1, 0, 0, NULL, 0, 51),
  ('social_facebook_url', 'seo', 'string', '', '{"max":250}', 'Facebook Page URL', 'ফেসবুক পেজ লিংক', 'Only https:// URLs allowed; hidden if blank.', 'কেবল https:// লিংক; ফাঁকা থাকলে লুকানো থাকে।', 1, 0, 0, NULL, 0, 52),
  ('social_whatsapp_number', 'seo', 'string', '8801575820538', '{"max":24}', 'WhatsApp Contact Number', 'হোয়াটসঅ্যাপ নম্বর', 'Used for direct manual WhatsApp contact links.', 'সরাসরি হোয়াটসঅ্যাপ যোগাযোগের নম্বর।', 1, 0, 1, 'WHATSAPP_DEFAULT_NUMBER', 0, 53),
  ('social_instagram_url', 'seo', 'string', '', '{"max":250}', 'Instagram URL', 'ইনস্টাগ্রাম লিংক', 'Hidden if blank.', 'ফাঁকা থাকলে লুকানো থাকে।', 1, 0, 0, NULL, 0, 54),
  ('social_youtube_url', 'seo', 'string', '', '{"max":250}', 'YouTube URL', 'ইউটিউব লিংক', 'Hidden if blank.', 'ফাঁকা থাকলে লুকানো থাকে।', 1, 0, 0, NULL, 0, 55),
  -- Localization, Currency & Tax
  ('default_language', 'localization', 'string', 'en', '{"enum":["en","bn"]}', 'Default Language', 'ডিফল্ট ভাষা', 'Initial storefront language.', 'ডিফল্ট ওয়েবসাইট ভাষা।', 1, 0, 0, NULL, 0, 60),
  ('default_timezone', 'localization', 'string', 'Asia/Dhaka', '{"max":64}', 'Display Timezone', 'প্রদর্শন টাইমজোন', 'Reporting and UI timezone.', 'রিপোর্ট ও ইউআই টাইমজোন।', 1, 0, 0, NULL, 0, 61),
  ('storage_timezone', 'localization', 'string', 'UTC', '{"enum":["UTC"]}', 'Storage Timezone', 'সংরক্ষণ টাইমজোন', 'Fixed to UTC for database integrity.', 'ডাটাবেজের জন্য UTC নির্ধারিত।', 0, 0, 0, NULL, 0, 62),
  ('default_currency', 'currency', 'string', 'BDT', '{"max":3}', 'Default Currency', 'ডিফল্ট মুদ্রা', 'Primary transactional currency code.', 'মূল লেনদেন মুদ্রা।', 1, 0, 0, NULL, 0, 65),
  ('currency_symbol', 'currency', 'string', '৳', '{"max":8}', 'Currency Symbol', 'মুদ্রা চিহ্ন', 'Symbol shown with monetary amounts.', 'অর্থমূল্যের পাশে প্রদর্শিত চিহ্ন।', 1, 0, 0, NULL, 0, 66),
  ('tax_enabled', 'tax', 'boolean', 'false', NULL, 'Enable Tax / VAT', 'ভ্যাট / কর সক্রিয় করুন', 'Apply configured tax rules on invoices and orders.', 'ইনভয়েস ও অর্ডারে ভ্যাট/কর প্রযোজ্য।', 1, 0, 0, NULL, 0, 68),
  ('tax_default_rate', 'tax', 'number', '0', '{"min":0,"max":100}', 'Default Tax Rate (%)', 'ডিফল্ট কর হার (%)', 'Percentage rate when tax is enabled.', 'কর সক্রিয় থাকলে প্রযোজ্য শতাংশ।', 0, 0, 0, NULL, 0, 69),
  -- Security (enforced minimums!)
  ('security_password_min_length', 'security', 'number', '8', '{"min":8,"max":64}', 'Minimum Password Length', 'ন্যূনতম পাসওয়ার্ড দৈর্ঘ্য', 'Cannot be set below 8 characters.', '৮ অক্ষরের কম করা যাবে না।', 0, 0, 1, 'PASSWORD_MIN_LENGTH', 1, 80),
  ('security_session_idle_minutes', 'security', 'number', '30', '{"min":5,"max":1440}', 'Session Idle Timeout (min)', 'সেশন নিষ্ক্রিয় সময়সীমা (মিনিট)', 'Minimum 5 minutes.', 'ন্যূনতম ৫ মিনিট।', 0, 0, 1, 'SESSION_IDLE_TTL_MINUTES', 1, 81),
  ('security_max_failed_logins', 'security', 'number', '5', '{"min":3,"max":20}', 'Max Failed Login Attempts', 'সর্বোচ্চ ব্যর্থ লগইন চেষ্টা', 'Locks account temporarily after threshold.', 'সীমা অতিক্রমে অ্যাকাউন্ট সাময়িক লক হয়।', 0, 0, 1, 'MAX_FAILED_LOGIN_ATTEMPTS', 1, 82),
  ('security_account_lock_minutes', 'security', 'number', '15', '{"min":1,"max":1440}', 'Account Lock Duration (min)', 'অ্যাকাউন্ট লক সময়কাল (মিনিট)', 'Lock duration after excessive failed logins.', 'ব্যর্থ লগইনের পর লক থাকার সময়।', 0, 0, 1, 'ACCOUNT_LOCK_MINUTES', 1, 83),
  -- Notifications & Queue
  ('notifications_queue_batch_size', 'notifications', 'number', '25', '{"min":1,"max":200}', 'Queue Batch Size', 'কিউ ব্যাচ সাইজ', 'Bounded messages processed per manual/cron run.', 'প্রতি রানে প্রসেস হওয়া সর্বোচ্চ বার্তা।', 0, 0, 1, 'NOTIFICATION_QUEUE_BATCH_SIZE', 0, 90),
  ('notifications_queue_max_attempts', 'notifications', 'number', '4', '{"min":1,"max":10}', 'Max Retry Attempts', 'সর্বোচ্চ রিট্রাই চেষ্টা', 'Retries allowed for temporary delivery errors.', 'সাময়িক ত্রুটির জন্য সর্বোচ্চ পুনরায় চেষ্টা।', 0, 0, 1, 'NOTIFICATION_QUEUE_MAX_ATTEMPTS', 0, 91),
  ('notifications_retention_days', 'notifications', 'number', '90', '{"min":7,"max":1825}', 'Notification Log Retention (days)', 'লগ সংরক্ষণ সময়কাল (দিন)', 'Used by dry-run cleanup reports.', 'ড্রাই-রান ক্লিনআপ রিপোর্টে ব্যবহৃত।', 0, 0, 0, NULL, 0, 92),
  -- Maintenance Mode
  ('maintenance_mode_enabled', 'maintenance', 'boolean', 'false', NULL, 'Maintenance Mode Enabled', 'রক্ষণাবেক্ষণ মোড চালু', 'Blocks non-privileged public traffic safely.', 'অনুমোদিত স্টাফ ব্যতীত পাবলিক অ্যাক্সেস বন্ধ করে।', 1, 0, 1, 'MAINTENANCE_MODE_OVERRIDE', 1, 95),
  ('maintenance_message_en', 'maintenance', 'string', 'ColorLab Printers is undergoing scheduled maintenance. Please check back shortly or call 01575820538.', '{"max":500}', 'Maintenance Message (EN)', 'রক্ষণাবেক্ষণ বার্তা (ইংরেজি)', 'Displayed during maintenance mode.', 'রক্ষণাবেক্ষণ চলাকালীন প্রদর্শিত বার্তা।', 1, 0, 0, NULL, 0, 96),
  ('maintenance_message_bn', 'maintenance', 'string', 'কালারল্যাব প্রিন্টার্সে নির্ধারিত রক্ষণাবেক্ষণ কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা 01575820538 নম্বরে কল করুন।', '{"max":500}', 'Maintenance Message (BN)', 'রক্ষণাবেক্ষণ বার্তা (বাংলা)', 'Bengali maintenance notice.', 'বাংলা রক্ষণাবেক্ষণ বার্তা।', 1, 0, 0, NULL, 0, 97)
ON DUPLICATE KEY UPDATE
  setting_group = VALUES(setting_group),
  label_en = VALUES(label_en),
  label_bn = VALUES(label_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  validation_json = VALUES(validation_json),
  is_public = VALUES(is_public),
  is_env_overridable = VALUES(is_env_overridable),
  env_var_name = VALUES(env_var_name),
  requires_reauth = VALUES(requires_reauth),
  sort_order = VALUES(sort_order);

-- Seed missing baseline settings values without overwriting customized values
INSERT IGNORE INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('business', 'business_name_bn', 'কালারল্যাব প্রিন্টার্স', 'string', 'Official Bengali business name', 1, 0),
  ('business', 'business_tagline_en', 'Commercial Offset, Digital & Packaging Printing', 'string', 'Storefront & document tagline (EN)', 1, 0),
  ('business', 'business_tagline_bn', 'বাণিজ্যিক অফসেট, ডিজিটাল ও প্যাকেজিং প্রিন্টিং', 'string', 'Storefront & document tagline (BN)', 1, 0),
  ('business', 'business_address_bn', 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ', 'string', 'Physical press house address (BN)', 1, 0),
  ('business', 'business_email', '', 'string', 'Public support email (blank until verified)', 1, 0),
  ('business', 'business_hours_en', 'Saturday–Thursday, 9:00 AM–9:00 PM (Asia/Dhaka)', 'string', 'Public opening hours (EN)', 1, 0),
  ('business', 'business_hours_bn', 'শনিবার–বৃহস্পতিবার, সকাল ৯:০০ – রাত ৯:০০', 'string', 'Public opening hours (BN)', 1, 0),
  ('branding', 'brand_primary_color', '#142B4A', 'string', 'Primary Deep Navy color', 1, 0),
  ('branding', 'brand_accent_color', '#F28C28', 'string', 'Accent Print Orange color', 1, 0),
  ('branding', 'brand_bg_color', '#F7F8FA', 'string', 'Default soft background', 1, 0),
  ('branding', 'brand_surface_color', '#FFFFFF', 'string', 'Default card surface', 1, 0),
  ('branding', 'brand_logo_url', '', 'string', 'Uploaded logo path', 1, 0),
  ('branding', 'brand_favicon_url', '', 'string', 'Uploaded favicon path', 1, 0),
  ('seo', 'seo_meta_description_en', 'Commercial offset, digital, wide-format, packaging, and publication printing in Cumilla, Bangladesh.', 'string', 'Default meta description (EN)', 1, 0),
  ('seo', 'seo_meta_description_bn', 'কুমিল্লা, বাংলাদেশে বাণিজ্যিক অফসেট, ডিজিটাল, প্যাকেজিং ও পাবলিকেশন প্রিন্টিং।', 'string', 'Default meta description (BN)', 1, 0),
  ('seo', 'social_facebook_url', '', 'string', 'Facebook page URL', 1, 0),
  ('seo', 'social_whatsapp_number', '8801575820538', 'string', 'Direct WhatsApp contact number', 1, 0),
  ('seo', 'social_instagram_url', '', 'string', 'Instagram URL', 1, 0),
  ('seo', 'social_youtube_url', '', 'string', 'YouTube URL', 1, 0),
  ('tax', 'tax_enabled', 'false', 'boolean', 'Enable tax/VAT calculations', 1, 0),
  ('tax', 'tax_default_rate', '0', 'number', 'Default tax percentage', 0, 0),
  ('notifications', 'notifications_queue_batch_size', '25', 'number', 'Bounded batch size for queue runs', 0, 0),
  ('notifications', 'notifications_queue_max_attempts', '4', 'number', 'Maximum delivery retry attempts', 0, 0),
  ('notifications', 'notifications_retention_days', '90', 'number', 'Notification log retention days', 0, 0),
  ('maintenance', 'maintenance_mode_enabled', 'false', 'boolean', 'Maintenance mode switch', 1, 0),
  ('maintenance', 'maintenance_message_en', 'ColorLab Printers is undergoing scheduled maintenance. Please check back shortly or call 01575820538.', 'string', 'Maintenance notice (EN)', 1, 0),
  ('maintenance', 'maintenance_message_bn', 'কালারল্যাব প্রিন্টার্সে নির্ধারিত রক্ষণাবেক্ষণ কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা 01575820538 নম্বরে কল করুন।', 'string', 'Maintenance notice (BN)', 1, 0);

-- ============================================================================
-- 6. Integration Management Center Metadata (honest unconfigured statuses)
-- ============================================================================
INSERT INTO integration_configs (
  integration_key, category, display_name_en, display_name_bn, provider_name,
  mode, status, is_enabled, env_keys_json, config_json
) VALUES
  ('smtp_email', 'email', 'SMTP Email Delivery', 'SMTP ইমেইল ডেলিভারি', 'Nodemailer / Custom SMTP', 'unconfigured', 'unconfigured', 0, '["SMTP_HOST","SMTP_PORT","SMTP_SECURE","SMTP_USER","SMTP_PASSWORD","SMTP_FROM_EMAIL"]', '{"note":"Configure SMTP credentials via server environment or encrypted settings before enabling."}'),
  ('sms_gateway', 'sms', 'SMS Gateway', 'এসএমএস গেটওয়ে', 'Generic BD SMS Adapter', 'unconfigured', 'unconfigured', 0, '["SMS_PROVIDER","SMS_API_URL","SMS_API_KEY","SMS_SENDER_ID"]', '{"note":"Official SMS API credentials required."}'),
  ('whatsapp_api', 'whatsapp', 'WhatsApp Business API', 'হোয়াটসঅ্যাপ বিজনেস এপিআই', 'WhatsApp Cloud API', 'manual', 'unconfigured', 0, '["WHATSAPP_PROVIDER","WHATSAPP_API_URL","WHATSAPP_ACCESS_TOKEN","WHATSAPP_PHONE_NUMBER_ID"]', '{"fallback":"Direct wa.me/8801575820538 manual contact link active."}'),
  ('sslcommerz', 'payment', 'SSLCommerz Gateway', 'SSLCommerz গেটওয়ে', 'SSLCommerz', 'unconfigured', 'unconfigured', 0, '["PAYMENT_WEBHOOK_SSLCOMMERZ_SECRET"]', '{"note":"Manual payment verification remains available."}'),
  ('bkash', 'payment', 'bKash Merchant API', 'বিকাশ মার্চেন্ট এপিআই', 'bKash', 'unconfigured', 'unconfigured', 0, '["PAYMENT_WEBHOOK_BKASH_SECRET"]', '{"note":"Manual bKash reference verification remains available."}'),
  ('nagad', 'payment', 'Nagad Merchant API', 'নগদ মার্চেন্ট এপিআই', 'Nagad', 'unconfigured', 'unconfigured', 0, '["PAYMENT_WEBHOOK_NAGAD_SECRET"]', '{"note":"Manual Nagad reference verification remains available."}'),
  ('pathao_courier', 'courier', 'Pathao Courier API', 'পাঠাও কুরিয়ার এপিআই', 'Pathao', 'manual', 'unconfigured', 0, '["COURIER_WEBHOOK_SECRET_PATHAO"]', '{"note":"Manual booking and tracking reference supported."}'),
  ('steadfast_courier', 'courier', 'Steadfast Courier API', 'স্টেডফাস্ট কুরিয়ার এপিআই', 'Steadfast', 'manual', 'unconfigured', 0, '["COURIER_WEBHOOK_SECRET_STEADFAST"]', '{"note":"Manual booking and tracking reference supported."}'),
  ('redx_courier', 'courier', 'REDX Courier API', 'রেডএক্স কুরিয়ার এপিআই', 'REDX', 'manual', 'unconfigured', 0, '["COURIER_WEBHOOK_SECRET_REDX"]', '{"note":"Manual booking and tracking reference supported."}'),
  ('local_storage', 'storage', 'Local Filesystem Storage', 'লোকাল ফাইল স্টোরেজ', 'Node.js / cPanel Disk', 'live', 'configured', 1, '["MEDIA_STORAGE_DIR","PRIVATE_UPLOAD_DIR","BRANDING_STORAGE_DIR","BACKUP_STORAGE_DIR"]', '{"note":"All private uploads stay outside public webroot."}')
ON DUPLICATE KEY UPDATE
  display_name_en = VALUES(display_name_en),
  display_name_bn = VALUES(display_name_bn),
  env_keys_json = VALUES(env_keys_json);

-- ============================================================================
-- 7. Approved Feature Flags (additive, safe defaults)
-- ============================================================================
INSERT INTO feature_flags (flag_key, is_enabled, description) VALUES
  ('public_order_tracking_enabled', 1, 'Allow customers to track shipments via /track-order using order/tracking codes'),
  ('email_notifications_enabled', 0, 'Enable outbound email queue delivery once SMTP is configured and verified'),
  ('sms_notifications_enabled', 0, 'Enable outbound SMS delivery once official SMS gateway is configured'),
  ('whatsapp_api_enabled', 0, 'Enable automated WhatsApp API messaging once official credentials are configured'),
  ('maintenance_mode_banner_enabled', 1, 'Display maintenance notice banner to privileged staff while maintenance mode is active'),
  ('report_exports_enabled', 1, 'Allow authorized staff to export CSV, XLSX, and printable HTML reports')
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- Update system_info version metadata without regressing newer upgrades
INSERT INTO system_info (info_key, info_value) VALUES
  ('schema_version', '0029'),
  ('blueprint_phase', 'Phase 16')
ON DUPLICATE KEY UPDATE
  info_value = VALUES(info_value);
