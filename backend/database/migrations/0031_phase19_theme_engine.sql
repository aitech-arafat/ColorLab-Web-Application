-- 0031_phase19_theme_engine.sql
-- Phase 19 (V2.0): WordPress-Inspired Theme Engine & Theme Management
-- Additive upgrade only; preserves all Phases 00-18 tables and production records.
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci | Timestamps stored in UTC

-- ============================================================================
-- 1. Authoritative Theme Registry
-- ============================================================================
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

-- ============================================================================
-- 2. Theme Settings (Strict Separation of Published vs Draft Customizer State)
-- ============================================================================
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

-- ============================================================================
-- 3. Short-Lived Secure Theme Preview Sessions (Stores SHA-256 Token Hash Only)
-- ============================================================================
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

-- ============================================================================
-- 4. Theme Lifecycle Audit & Recovery History
-- ============================================================================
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
