-- ============================================================================
-- ColorLab Printers — Version 2.0 Phase 16 Non-Destructive Production Upgrade
-- File: deployment/sql/colorlab_printers_phase16_upgrade.sql
--
-- PURPOSE:
--   Safe, idempotent, forward-compatible corrective SQL for EXISTING live
--   production databases deployed from Phases 01–16.1.
--
-- SAFETY GUARANTEES:
--   - Does NOT drop, truncate, or recreate any table or database.
--   - Does NOT overwrite admin-customized settings, prefixes, or active flags.
--   - Does NOT insert fake products, orders, customers, or accounting entries.
--   - Repairs missing role-permission grants and Phase 13 accounting event
--     mappings that were skipped or failed due to the corrected seeder bugs
--     (role_permissions -> permission_role, accounting_event_mappings columns).
--
-- PREREQUISITE:
--   ALWAYS take a full phpMyAdmin / mysqldump backup BEFORE executing this file.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Ensure delivery_management role grants exist in permission_role
--    (Previously targeted non-existent table `role_permissions` in seeder 0014)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.module_key = 'delivery_management'
WHERE r.role_key IN ('super_admin', 'admin');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'delivery.view_all', 'delivery.create_shipment', 'delivery.allocate', 'delivery.assign',
    'delivery.schedule', 'delivery.dispatch', 'delivery.cancel', 'delivery.update_status',
    'delivery.record_attempt', 'delivery.confirm_delivery', 'delivery.manage_methods',
    'delivery.manage_zones', 'delivery.manage_pricing', 'delivery.manage_couriers',
    'delivery.manage_returns', 'delivery.manage_incidents', 'delivery.view_evidence',
    'delivery.verify_cod', 'delivery.manage_handovers', 'delivery.manage_settlements',
    'delivery.reconcile_cod', 'delivery.view_costs', 'delivery.view_reports',
    'delivery.export_reports', 'delivery.view_audit'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'sales_executive'
  AND p.permission_key IN ('delivery.view_all', 'delivery.schedule', 'delivery.record_attempt', 'delivery.manage_returns');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'production_manager'
  AND p.permission_key IN ('delivery.view_all', 'delivery.allocate', 'delivery.create_shipment', 'delivery.dispatch');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'inventory_manager'
  AND p.permission_key IN ('delivery.view_all', 'delivery.allocate', 'delivery.dispatch', 'delivery.manage_returns');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'accountant'
  AND p.permission_key IN (
    'delivery.view_all', 'delivery.verify_cod', 'delivery.manage_handovers',
    'delivery.manage_settlements', 'delivery.reconcile_cod', 'delivery.view_costs',
    'delivery.view_reports', 'delivery.export_reports', 'delivery.view_audit', 'delivery.view_evidence'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'delivery_staff'
  AND p.permission_key IN (
    'delivery.view_assigned', 'delivery.update_status', 'delivery.record_attempt',
    'delivery.confirm_delivery', 'delivery.record_cod', 'delivery.view_evidence'
  );

-- 2. Ensure notification_management, reports, and system_settings role grants exist
--    (Previously targeted non-existent table `role_permissions` in seeder 0015)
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

-- 3. Ensure SEO role grants exist in permission_role
--    (Previously targeted non-existent table `role_permissions` in seeder 0016)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key IN ('super_admin', 'admin')
  AND p.permission_key LIKE 'seo.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'seo.view',
    'seo.manage_metadata',
    'seo.manage_redirects',
    'seo.run_audit',
    'seo.view_history'
  );

-- 4. Ensure Phase 13 COD accounting event mappings exist with correct column names
INSERT IGNORE INTO accounting_event_mappings (
  event_key, module_key, name_en, name_bn,
  debit_account_id, credit_account_id, tax_account_id, clearing_account_id,
  is_auto_post_enabled, requires_policy_config, policy_setting_key, notes
)
SELECT 'cod_collected_courier', 'delivery_management', 'Verified COD Collected by Courier', 'কুরিয়ার কর্তৃক সিওডি সংগ্রহ যাচাই',
  cod.id, ar.id, NULL, fee.id, 1, 0, NULL, 'Dr 1060 COD Clearing / Cr 1100 Accounts Receivable'
FROM accounts cod JOIN accounts ar ON ar.account_code = '1100' JOIN accounts fee ON fee.account_code = '5140'
WHERE cod.account_code = '1060';

INSERT IGNORE INTO accounting_event_mappings (
  event_key, module_key, name_en, name_bn,
  debit_account_id, credit_account_id, tax_account_id, clearing_account_id,
  is_auto_post_enabled, requires_policy_config, policy_setting_key, notes
)
SELECT 'cod_collected_staff', 'delivery_management', 'Verified COD Collected by Delivery Staff', 'ডেলিভারি কর্মী কর্তৃক সিওডি সংগ্রহ যাচাই',
  cod.id, ar.id, NULL, cash.id, 1, 0, NULL, 'Dr 1060 Staff/COD Clearing / Cr 1100 Accounts Receivable'
FROM accounts cod JOIN accounts ar ON ar.account_code = '1100' JOIN accounts cash ON cash.account_code = '1010'
WHERE cod.account_code = '1060';

INSERT IGNORE INTO accounting_event_mappings (
  event_key, module_key, name_en, name_bn,
  debit_account_id, credit_account_id, tax_account_id, clearing_account_id,
  is_auto_post_enabled, requires_policy_config, policy_setting_key, notes
)
SELECT 'cod_staff_handover_posted', 'delivery_management', 'Delivery Staff COD Cash Handover', 'স্টাফ সিওডি ক্যাশ হ্যান্ডওভার',
  cash.id, cod.id, NULL, NULL, 1, 0, NULL, 'Dr Cash/Bank Payment Account / Cr 1060 COD Clearing'
FROM accounts cash JOIN accounts cod ON cod.account_code = '1060'
WHERE cash.account_code = '1010';

-- 5. Record current audit baseline version cleanly
INSERT INTO system_info (info_key, info_value) VALUES
  ('schema_version', '0029'),
  ('blueprint_phase', 'Phase 16')
ON DUPLICATE KEY UPDATE
  info_value = VALUES(info_value);
