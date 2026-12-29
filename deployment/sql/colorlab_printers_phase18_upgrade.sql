-- ============================================================================
-- ColorLab Printers — Version 2.0 Phase 18 Incremental Production Upgrade
-- File: deployment/sql/colorlab_printers_phase18_upgrade.sql
--
-- PURPOSE:
--   Safe, idempotent, additive upgrade adding the Phase 18 Module Engine
--   schema (migration 0030) and RBAC permissions/defaults (seeder 0017)
--   to an existing ColorLab Printers database (Phases 01–17).
--
-- SAFETY GUARANTEES:
--   - Does NOT drop, truncate, or recreate any existing table.
--   - Does NOT overwrite existing admin-customized role grants or settings.
--   - Does NOT insert fake external modules or fake business records.
--   - Records exact SHA-256 checksums in schema_migrations and schema_seeds.
--
-- PREREQUISITE:
--   ALWAYS take a full phpMyAdmin / mysqldump backup BEFORE executing this file.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Authoritative Module Registry
CREATE TABLE IF NOT EXISTS module_registry (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  module_id VARCHAR(64) NOT NULL,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  display_name_en VARCHAR(160) NOT NULL,
  display_name_bn VARCHAR(160) NOT NULL,
  description VARCHAR(500) NULL,
  author VARCHAR(120) NOT NULL,
  installed_version VARCHAR(64) NOT NULL,
  classification ENUM('protected_core', 'required_business', 'optional_business', 'external_extension') NOT NULL DEFAULT 'optional_business',
  install_source ENUM('builtin', 'filesystem', 'package_upload') NOT NULL DEFAULT 'builtin',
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
  desired_active TINYINT(1) NOT NULL DEFAULT 0,
  runtime_status ENUM('operational', 'disabled', 'degraded', 'unavailable', 'pending_restart', 'not_installed') NOT NULL DEFAULT 'disabled',
  compatibility_status ENUM('compatible', 'incompatible', 'warning') NOT NULL DEFAULT 'compatible',
  dependency_status ENUM('satisfied', 'missing', 'conflict', 'circular') NOT NULL DEFAULT 'satisfied',
  manifest_checksum CHAR(64) NOT NULL,
  manifest_json LONGTEXT NOT NULL,
  pending_restart TINYINT(1) NOT NULL DEFAULT 0,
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
  UNIQUE KEY uq_module_registry_id (module_id),
  UNIQUE KEY uq_module_registry_slug (slug),
  KEY idx_module_registry_state (lifecycle_state, classification),
  KEY idx_module_registry_runtime (runtime_status, desired_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Namespaced Module Settings
CREATE TABLE IF NOT EXISTS module_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  module_id VARCHAR(64) NOT NULL,
  setting_key VARCHAR(64) NOT NULL,
  setting_value LONGTEXT NULL,
  value_type ENUM('boolean', 'number', 'string', 'text', 'select', 'json', 'secret') NOT NULL DEFAULT 'string',
  is_secret TINYINT(1) NOT NULL DEFAULT 0,
  is_encrypted TINYINT(1) NOT NULL DEFAULT 0,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_module_settings_key (module_id, setting_key),
  KEY idx_module_settings_module (module_id),
  CONSTRAINT fk_module_settings_module FOREIGN KEY (module_id) REFERENCES module_registry (module_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_module_settings_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Namespaced Module Migration Ledger
CREATE TABLE IF NOT EXISTS module_migrations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  namespaced_key VARCHAR(160) NOT NULL,
  module_id VARCHAR(64) NOT NULL,
  version VARCHAR(64) NOT NULL,
  filename VARCHAR(200) NOT NULL,
  checksum CHAR(64) NOT NULL,
  status ENUM('applied', 'failed') NOT NULL DEFAULT 'applied',
  execution_ms INT UNSIGNED NULL,
  error_message VARCHAR(1000) NULL,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_module_migrations_key (namespaced_key),
  KEY idx_module_migrations_module (module_id, status),
  CONSTRAINT fk_module_migrations_module FOREIGN KEY (module_id) REFERENCES module_registry (module_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Namespaced Module Seeder Ledger
CREATE TABLE IF NOT EXISTS module_seeders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  namespaced_key VARCHAR(160) NOT NULL,
  module_id VARCHAR(64) NOT NULL,
  version VARCHAR(64) NOT NULL,
  filename VARCHAR(200) NOT NULL,
  category ENUM('required_system', 'optional_business', 'demo_dev') NOT NULL DEFAULT 'optional_business',
  checksum CHAR(64) NOT NULL,
  status ENUM('applied', 'failed', 'skipped') NOT NULL DEFAULT 'applied',
  error_message VARCHAR(1000) NULL,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_module_seeders_key (namespaced_key),
  KEY idx_module_seeders_module (module_id, status),
  CONSTRAINT fk_module_seeders_module FOREIGN KEY (module_id) REFERENCES module_registry (module_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Module Lifecycle Audit & Operation Recovery History
CREATE TABLE IF NOT EXISTS module_lifecycle_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  operation_id CHAR(36) NOT NULL,
  module_id VARCHAR(64) NOT NULL,
  operation ENUM('discover', 'install', 'activate', 'deactivate', 'update', 'uninstall', 'recover', 'health_check', 'settings_update') NOT NULL,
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
  UNIQUE KEY uq_module_lifecycle_op (operation_id),
  KEY idx_module_lifecycle_module (module_id, started_at),
  KEY idx_module_lifecycle_status (status, started_at),
  CONSTRAINT fk_module_lifecycle_actor FOREIGN KEY (initiated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. 10 Granular Module Engine RBAC Permissions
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

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.permission_key LIKE 'modules.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN ('modules.view', 'modules.health', 'modules.settings', 'modules.view_history');

-- 7. Safe Non-Secret Module Engine Configuration Defaults
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('modules', 'module_require_signed_packages', '1', 'string', 'Require Ed25519 signature verification against trusted keys for uploaded packages', 0, 0),
  ('modules', 'module_max_package_mb', '15', 'string', 'Maximum allowed module ZIP package size in MB', 0, 0),
  ('modules', 'module_data_retention_policy', 'retain_all', 'string', 'Default retention policy on deactivate/uninstall (never drop business data)', 0, 0),
  ('modules', 'module_engine_version', '1.0.0', 'string', 'ColorLab V2.0 Module Engine specification version', 0, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- 8. Record Migration 0030 and Seeder 0017 in Ledger Tables
INSERT INTO schema_migrations (version, filename, checksum, status)
VALUES ('0030', '0030_phase18_module_engine.sql', '019c77ba936cc03a939d5d6d405c593b8376b7e590138d237b0168532acb37b5', 'applied')
ON DUPLICATE KEY UPDATE
  checksum = VALUES(checksum),
  status = 'applied';

INSERT INTO schema_seeds (version, filename, checksum, status)
VALUES ('0017', '0017_phase18_module_engine_permissions_and_defaults.sql', '0324b5ff569a8ff240f784020d28c76ead71e71d2c2067c8e7a4d23d552b0d95', 'applied')
ON DUPLICATE KEY UPDATE
  checksum = VALUES(checksum),
  status = 'applied';
