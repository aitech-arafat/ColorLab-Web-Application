-- 0030_phase18_module_engine.sql
-- Phase 18 (V2.0): Modular Architecture & Module Engine
-- Additive upgrade only; preserves all Phases 00-17 tables and production records.
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci | Timestamps stored in UTC

-- ============================================================================
-- 1. Authoritative Module Registry
-- ============================================================================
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

-- ============================================================================
-- 2. Namespaced Module Settings (encrypted support for sensitive values)
-- ============================================================================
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

-- ============================================================================
-- 3. Namespaced Module Migration Ledger (module_id:version)
-- ============================================================================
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

-- ============================================================================
-- 4. Namespaced Module Seeder Ledger (module_id:version)
-- ============================================================================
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

-- ============================================================================
-- 5. Module Lifecycle Audit & Operation Recovery History
-- ============================================================================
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
