-- 0018_phase19_theme_engine_permissions_and_defaults.sql
-- Phase 19 (V2.0) Structural Baseline Seeder: 11 Granular Theme Engine RBAC Permissions,
-- Safe Role Grants (preserving customized role grants via INSERT IGNORE), and
-- Non-Secret Theme Engine Configuration Defaults.
-- ZERO fake themes, ZERO fake installation records, ZERO DDL.

-- ============================================================================
-- 1. 11 Granular Theme Engine RBAC Permissions
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('themes.view', 'system_settings', 'View Appearance & Themes', 'অ্যাপিয়ারেন্স ও থিম দেখা', 'View installed themes, versions, inheritance chains, and active storefront theme'),
  ('themes.manage', 'system_settings', 'Full Theme Administration', 'সম্পূর্ণ থিম ব্যবস্থাপনা', 'Full administrative control over storefront themes and policies'),
  ('themes.install', 'system_settings', 'Validate & Install Theme Packages', 'থিম প্যাকেজ যাচাই ও ইনস্টল', 'Upload, validate, and install signed theme ZIP packages or discovered themes'),
  ('themes.activate', 'system_settings', 'Activate Themes', 'থিম সক্রিয় করা', 'Activate a compatible installed storefront theme'),
  ('themes.switch', 'system_settings', 'Switch Active Theme', 'সক্রিয় থিম পরিবর্তন', 'Atomically switch the active storefront theme with rollback protection'),
  ('themes.uninstall', 'system_settings', 'Uninstall Themes', 'থিম আনইনস্টল করা', 'Safely uninstall inactive non-protected themes while retaining customizations'),
  ('themes.customize', 'system_settings', 'Customize Theme Settings', 'থিম সেটিংস কাস্টমাইজেশন', 'Edit draft theme Customizer settings, tokens, and scoped custom CSS, and publish live'),
  ('themes.preview', 'system_settings', 'Create Theme Live Previews', 'থিম লাইভ প্রিভিউ তৈরি', 'Create and revoke short-lived preview sessions for inactive or draft themes'),
  ('themes.health', 'system_settings', 'Inspect Theme Health', 'থিম হেলথ পরীক্ষা', 'Inspect theme manifest integrity, compatibility, inheritance, and module dependencies'),
  ('themes.update', 'system_settings', 'Theme Update Readiness', 'থিম আপডেট প্রস্তুতি', 'Inspect theme update metadata and future Update Center readiness'),
  ('themes.view_history', 'system_settings', 'View Theme Activity History', 'থিম কার্যক্রমের ইতিহাস দেখা', 'Inspect theme installation, switch, fallback, and Customizer audit logs')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Role Grants: Super Admin receives all themes.* permissions; Admin receives read/customize/preview/health/history
-- Uses INSERT IGNORE to preserve customized role grants on live deployments.
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.permission_key LIKE 'themes.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN (
    'themes.view',
    'themes.customize',
    'themes.preview',
    'themes.health',
    'themes.view_history'
  );

-- ============================================================================
-- 2. Safe Non-Secret Theme Engine Configuration Defaults
-- ============================================================================
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('themes', 'theme_fallback_id', 'colorlab-classic', 'string', 'Protected fallback theme ID served when active theme is unavailable or incompatible', 0, 0),
  ('themes', 'theme_require_signed_packages', '1', 'string', 'Require Ed25519 signature verification against trusted keys for uploaded theme packages', 0, 0),
  ('themes', 'theme_max_package_mb', '15', 'string', 'Maximum allowed theme ZIP package size in MB', 0, 0),
  ('themes', 'theme_preview_ttl_minutes', '30', 'string', 'Default expiration window in minutes for secure theme preview tokens', 0, 0),
  ('themes', 'theme_engine_version', '1.0.0', 'string', 'ColorLab V2.0 Theme Engine specification version', 0, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);
