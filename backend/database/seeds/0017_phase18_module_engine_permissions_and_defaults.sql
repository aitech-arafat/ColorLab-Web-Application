-- 0017_phase18_module_engine_permissions_and_defaults.sql
-- Phase 18 (V2.0) Structural Baseline Seeder: 10 Granular Module Engine Permissions,
-- Safe Role Grants (preserving customized role grants via INSERT IGNORE), and
-- Non-Secret Module Engine Configuration Defaults.
-- ZERO fake external modules, ZERO fake installation records, ZERO DDL.

-- ============================================================================
-- 1. 10 Granular Module Engine RBAC Permissions
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('modules.view', 'system_settings', 'View Module Manager', 'মডিউল ম্যানেজার দেখা', 'View installed modules, versions, classifications, and dependency graphs'),
  ('modules.manage', 'system_settings', 'Full Module Administration', 'সম্পূর্ণ মডিউল ব্যবস্থাপনা', 'Full administrative control over modules and lifecycle policies'),
  ('modules.install', 'system_settings', 'Validate & Install Module Packages', 'মডিউল প্যাকেজ যাচাই ও ইনস্টল', 'Upload, validate, and install signed module ZIP packages'),
  ('modules.activate', 'system_settings', 'Activate Modules', 'মডিউল সক্রিয় করা', 'Activate installed optional and extension modules'),
  ('modules.deactivate', 'system_settings', 'Deactivate Modules', 'মডিউল নিষ্ক্রিয় করা', 'Deactivate optional and extension modules without deleting business data'),
  ('modules.uninstall', 'system_settings', 'Uninstall External Modules', 'মডিউল আনইনস্টল করা', 'Safely uninstall eligible inactive modules while retaining business data'),
  ('modules.settings', 'system_settings', 'Manage Module Settings', 'মডিউল সেটিংস পরিচালনা', 'Configure typed module settings and encrypted credentials'),
  ('modules.health', 'system_settings', 'Inspect Module Health', 'মডিউল হেলথ পরীক্ষা', 'View module integrity, compatibility, and dependency diagnostics'),
  ('modules.update', 'system_settings', 'Module Update Readiness', 'মডিউল আপডেট প্রস্তুতি', 'Inspect module update metadata and future Update Center readiness'),
  ('modules.view_history', 'system_settings', 'View Module Lifecycle History', 'মডিউল কার্যক্রমের ইতিহাস দেখা', 'Inspect module installation, activation, deactivation, and recovery logs')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Role Grants: Super Admin receives full module management; Admin receives read/health/settings/history
-- Uses INSERT IGNORE to preserve any customized role grants on live deployments.
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.permission_key LIKE 'modules.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN (
    'modules.view',
    'modules.health',
    'modules.settings',
    'modules.view_history'
  );

-- ============================================================================
-- 2. Safe Non-Secret Module Engine Configuration Defaults
-- ============================================================================
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('modules', 'module_require_signed_packages', '1', 'string', 'Require Ed25519 signature verification against trusted keys for uploaded packages', 0, 0),
  ('modules', 'module_max_package_mb', '15', 'string', 'Maximum allowed module ZIP package size in MB', 0, 0),
  ('modules', 'module_data_retention_policy', 'retain_all', 'string', 'Default retention policy on deactivate/uninstall (never drop business data)', 0, 0),
  ('modules', 'module_engine_version', '1.0.0', 'string', 'ColorLab V2.0 Module Engine specification version', 0, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);
