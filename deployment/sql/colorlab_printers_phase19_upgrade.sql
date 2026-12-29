-- ============================================================================
-- ColorLab Printers — Version 2.0 Phase 19 Incremental Production Upgrade
-- File: deployment/sql/colorlab_printers_phase19_upgrade.sql
--
-- PURPOSE:
--   Safe, idempotent, additive upgrade adding the Phase 19 Theme Engine
--   schema (migration 0031) and RBAC permissions/defaults (seeder 0018)
--   to an existing ColorLab Printers database (Phases 01–18).
--
-- SAFETY GUARANTEES:
--   - Does NOT drop, truncate, or recreate any existing table.
--   - Does NOT overwrite existing admin-customized role grants or settings.
--   - Does NOT insert fake themes or fake business records.
--   - Records exact SHA-256 checksums in schema_migrations and schema_seeds.
--
-- PREREQUISITE:
--   ALWAYS take a full phpMyAdmin / mysqldump backup BEFORE executing this file.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Authoritative Theme Registry
CREATE TABLE IF NOT EXISTS theme_registry (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  theme_id VARCHAR(64) NOT NULL,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  display_name_en VARCHAR(160) NOT NULL,
  display_name_bn VARCHAR(160) NOT NULL,
  description VARCHAR(500) NULL,
  author VARCHAR(120) NOT NULL,
  installed_version VARCHAR(64) NOT NULL,
  classification ENUM('protected_fallback', 'standard', 'parent', 'child', 'external_package') NOT NULL DEFAULT 'standard',
  install_source ENUM('bundled', 'filesystem', 'package_upload') NOT NULL DEFAULT 'bundled',
  lifecycle_state ENUM(
    'discovered',
    'installing',
    'installed',
    'inactive',
    'activating',
    'active',
    'deactivating',
    'updating',
    'uninstalling',
    'incompatible',
    'failed',
    'recovery_required'
  ) NOT NULL DEFAULT 'inactive',
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  runtime_status ENUM(
    'serving',
    'fallback_serving',
    'standby',
    'disabled',
    'degraded',
    'unavailable',
    'pending_restart',
    'pending_rebuild',
    'not_installed'
  ) NOT NULL DEFAULT 'standby',
  compatibility_status ENUM('compatible', 'incompatible', 'warning') NOT NULL DEFAULT 'compatible',
  parent_theme_id VARCHAR(64) NULL,
  manifest_checksum CHAR(64) NOT NULL,
  manifest_json LONGTEXT NOT NULL,
  pending_restart TINYINT(1) NOT NULL DEFAULT 0,
  pending_rebuild TINYINT(1) NOT NULL DEFAULT 0,
  installed_at DATETIME NULL,
  activated_at DATETIME NULL,
  deactivated_at DATETIME NULL,
  last_updated_at DATETIME NULL,
  last_health_check_at DATETIME NULL,
  last_health_status ENUM('healthy', 'warning', 'unhealthy', 'unknown') NOT NULL DEFAULT 'unknown',
  last_error_code VARCHAR(64) NULL,
  last_error_message VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_theme_registry_id (theme_id),
  UNIQUE KEY uq_theme_registry_slug (slug),
  KEY idx_theme_registry_active (is_active, lifecycle_state),
  KEY idx_theme_registry_parent (parent_theme_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Theme Settings (Published vs Draft Separation)
CREATE TABLE IF NOT EXISTS theme_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  theme_id VARCHAR(64) NOT NULL,
  published_json LONGTEXT NOT NULL,
  draft_json LONGTEXT NULL,
  settings_version INT UNSIGNED NOT NULL DEFAULT 1,
  published_at DATETIME NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_theme_settings_theme (theme_id),
  CONSTRAINT fk_theme_settings_theme FOREIGN KEY (theme_id) REFERENCES theme_registry (theme_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_theme_settings_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Short-Lived Secure Theme Preview Sessions
CREATE TABLE IF NOT EXISTS theme_preview_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  preview_id CHAR(36) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  theme_id VARCHAR(64) NOT NULL,
  use_draft_settings TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_theme_preview_id (preview_id),
  UNIQUE KEY uq_theme_preview_hash (token_hash),
  KEY idx_theme_preview_expiry (expires_at, revoked_at),
  CONSTRAINT fk_theme_preview_theme FOREIGN KEY (theme_id) REFERENCES theme_registry (theme_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_theme_preview_actor FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Theme Lifecycle Audit & Recovery History
CREATE TABLE IF NOT EXISTS theme_lifecycle_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  operation_id CHAR(36) NOT NULL,
  theme_id VARCHAR(64) NOT NULL,
  operation ENUM(
    'discover',
    'install',
    'activate',
    'deactivate',
    'switch',
    'fallback',
    'update',
    'uninstall',
    'recover',
    'health_check',
    'settings_draft',
    'settings_publish',
    'settings_reset',
    'preview_create',
    'preview_end'
  ) NOT NULL,
  from_state VARCHAR(32) NULL,
  to_state VARCHAR(32) NOT NULL,
  status ENUM('started', 'completed', 'failed', 'rolled_back', 'pending_restart') NOT NULL DEFAULT 'started',
  progress_pct TINYINT UNSIGNED NOT NULL DEFAULT 0,
  initiated_by BIGINT UNSIGNED NULL,
  summary VARCHAR(500) NOT NULL,
  error_code VARCHAR(64) NULL,
  error_message VARCHAR(1000) NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_theme_lifecycle_op (operation_id),
  KEY idx_theme_lifecycle_theme (theme_id, started_at),
  KEY idx_theme_lifecycle_status (status, started_at),
  CONSTRAINT fk_theme_lifecycle_actor FOREIGN KEY (initiated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. 11 Granular Theme Engine RBAC Permissions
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

-- 6. Safe Role Grants (INSERT IGNORE preserves customized grants)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.permission_key LIKE 'themes.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN ('themes.view', 'themes.customize', 'themes.preview', 'themes.health', 'themes.view_history');

-- 7. Safe Non-Secret Theme Engine Configuration Defaults
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('themes', 'theme_fallback_id', 'colorlab-classic', 'string', 'Protected fallback theme ID served when active theme is unavailable or incompatible', 0, 0),
  ('themes', 'theme_require_signed_packages', '1', 'string', 'Require Ed25519 signature verification against trusted keys for uploaded theme packages', 0, 0),
  ('themes', 'theme_max_package_mb', '15', 'string', 'Maximum allowed theme ZIP package size in MB', 0, 0),
  ('themes', 'theme_preview_ttl_minutes', '30', 'string', 'Default expiration window in minutes for secure theme preview tokens', 0, 0),
  ('themes', 'theme_engine_version', '1.0.0', 'string', 'ColorLab V2.0 Theme Engine specification version', 0, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- 8. Record Migration 0031 and Seeder 0018 in Ledger Tables
INSERT INTO schema_migrations (version, filename, checksum, status)
VALUES ('0031', '0031_phase19_theme_engine.sql', 'd60cb89df2761f4a3deb8bfb1c68699129628c7b24d89e04042308683c33450a', 'applied')
ON DUPLICATE KEY UPDATE
  checksum = VALUES(checksum),
  status = 'applied';

INSERT INTO schema_seeds (version, filename, checksum, status)
VALUES ('0018', '0018_phase19_theme_engine_permissions_and_defaults.sql', '85889c88443b9a7bea5e0d6aacc6b723e6e5a7cf56b76fd51f7917940d948a0e', 'applied')
ON DUPLICATE KEY UPDATE
  checksum = VALUES(checksum),
  status = 'applied';
