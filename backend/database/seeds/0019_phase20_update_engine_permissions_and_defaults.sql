-- 0019_phase20_update_engine_permissions_and_defaults.sql
-- Phase 20 (V2.0) Structural Baseline Seeder: Granular Central Update Engine RBAC Permissions,
-- Safe Role Grants (preserving customized role grants via INSERT IGNORE), and
-- Non-Secret Update Engine Configuration Defaults.
-- REUSES existing `modules.update` and `themes.update` permissions (no duplicates).
-- ZERO fake releases, ZERO fake remote repository URLs, ZERO DDL.

-- ============================================================================
-- 1. 11 Granular Update Engine RBAC Permissions
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('updates.view', 'system_settings', 'View Update Center', 'আপডেট সেন্টার দেখা', 'View version status, available updates, and update readiness across core, modules, and themes'),
  ('updates.check', 'system_settings', 'Check for Updates', 'আপডেট অনুসন্ধান', 'Query configured trusted remote repositories for new eligible releases'),
  ('updates.upload', 'system_settings', 'Upload Update ZIP Packages', 'আপডেট জিপ প্যাকেজ আপলোড', 'Upload, validate, and stage signed core, module, or theme update ZIP packages'),
  ('updates.plan', 'system_settings', 'Create Update Plans', 'আপডেট প্ল্যান তৈরি', 'Generate dependency-aware update plans and compatibility impact reports'),
  ('updates.core', 'system_settings', 'Apply Core Updates', 'কোর আপডেট প্রয়োগ', 'Stage and execute ColorLab Printers core releases and database upgrades'),
  ('updates.bulk', 'system_settings', 'Execute Bulk Updates', 'বাল্ক আপডেট পরিচালনা', 'Orchestrate ordered multi-target updates across core, modules, and themes'),
  ('updates.manage_providers', 'system_settings', 'Manage Update Providers', 'আপডেট প্রোভাইডার ব্যবস্থাপনা', 'Configure trusted HTTPS remote update repository providers'),
  ('updates.manage_publishers', 'system_settings', 'Manage Trusted Publishers', 'বিশ্বস্ত পাবলিশার ব্যবস্থাপনা', 'Add, rotate, and revoke Ed25519 signing keys for trusted update publishers'),
  ('updates.view_history', 'system_settings', 'View Update History', 'আপডেট ইতিহাস দেখা', 'Inspect update operation history, step timelines, and backup references'),
  ('updates.recover', 'system_settings', 'Update Recovery Actions', 'আপডেট রিকভারি কার্যক্রম', 'Resolve recovery records, run post-update health checks, and clear stale locks or maintenance mode'),
  ('updates.manage_settings', 'system_settings', 'Manage Update Settings', 'আপডেট সেটিংস ব্যবস্থাপনা', 'Configure release channel, check frequency, and package/backup retention policies')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Role Grants: Super Admin receives all updates.* permissions; Admin receives read-only overview/history
-- Uses INSERT IGNORE to preserve customized role grants on live deployments.
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.permission_key LIKE 'updates.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN (
    'updates.view',
    'updates.view_history'
  );

-- ============================================================================
-- 2. Safe Non-Secret Update Engine Configuration Defaults (NO fake remote URLs)
-- ============================================================================
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('updates', 'update_release_channel', 'stable', 'string', 'Default release channel policy (stable excludes prereleases unless opted in)', 0, 0),
  ('updates', 'update_auto_install', '0', 'string', 'Automatic update installation (locked disabled by default for production safety)', 0, 0),
  ('updates', 'update_check_frequency', 'manual', 'string', 'Update check schedule (manual, daily, weekly)', 0, 0),
  ('updates', 'update_require_signed_packages', '1', 'string', 'Require Ed25519 signature verification against trusted publisher keys', 0, 0),
  ('updates', 'update_max_package_mb', '25', 'string', 'Maximum allowed update ZIP package upload size in MB', 0, 0),
  ('updates', 'update_backup_retention_count', '10', 'string', 'Number of recent update backup snapshots to retain', 0, 0),
  ('updates', 'update_package_retention_days', '30', 'string', 'Number of days to retain staged update ZIP archives', 0, 0),
  ('updates', 'update_maintenance_enabled_on_core', '1', 'string', 'Enable update-aware maintenance mode during core or migration updates', 0, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);
