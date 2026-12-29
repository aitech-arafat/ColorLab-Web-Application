-- 0032_phase20_update_engine.sql
-- Phase 20 (V2.0): Central Update & Release Management persistence schema.
-- Strictly additive InnoDB utf8mb4_unicode_ci migration.
-- Preserves all existing business, customer, order, module, and theme tables.

CREATE TABLE IF NOT EXISTS update_providers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider_id VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  provider_type ENUM('manual_zip', 'remote_repository') NOT NULL,
  base_url VARCHAR(500) NULL,
  allowed_target_types_json JSON NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  trusted_publisher_ids_json JSON NOT NULL,
  allow_prereleases TINYINT(1) NOT NULL DEFAULT 0,
  last_checked_at DATETIME NULL,
  last_check_status ENUM('never', 'ok', 'error', 'unconfigured') NOT NULL DEFAULT 'never',
  last_check_message VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_update_providers_type_enabled (provider_type, enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_trusted_publishers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  publisher_id VARCHAR(64) NOT NULL,
  display_name VARCHAR(160) NOT NULL,
  key_id VARCHAR(120) NOT NULL,
  public_key_pem TEXT NOT NULL,
  allowed_target_types_json JSON NOT NULL,
  allowed_target_ids_json JSON NOT NULL,
  status ENUM('active', 'rotated', 'revoked') NOT NULL DEFAULT 'active',
  valid_from DATETIME NOT NULL,
  valid_until DATETIME NULL,
  revoked_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_update_trusted_pub_key (publisher_id, key_id),
  INDEX idx_update_trusted_pub_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_releases (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  release_id VARCHAR(191) NOT NULL UNIQUE,
  provider_id VARCHAR(64) NOT NULL,
  target_type ENUM('core', 'module', 'theme') NOT NULL,
  target_id VARCHAR(100) NOT NULL,
  version VARCHAR(64) NOT NULL,
  release_channel ENUM('stable', 'beta', 'alpha', 'prerelease', 'development') NOT NULL DEFAULT 'stable',
  severity ENUM('patch', 'minor', 'major', 'security', 'hotfix') NOT NULL DEFAULT 'minor',
  artifact_status ENUM('available', 'downloaded', 'verified', 'staged', 'installed', 'failed') NOT NULL DEFAULT 'available',
  checksum_sha256 CHAR(64) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  publisher_id VARCHAR(64) NOT NULL,
  key_id VARCHAR(120) NOT NULL,
  signature_verified TINYINT(1) NOT NULL DEFAULT 0,
  manifest_json JSON NOT NULL,
  staged_path VARCHAR(500) NULL,
  discovered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verified_at DATETIME NULL,
  installed_at DATETIME NULL,
  INDEX idx_update_releases_target (target_type, target_id, version),
  INDEX idx_update_releases_provider (provider_id),
  INDEX idx_update_releases_status (artifact_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_plans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plan_id VARCHAR(64) NOT NULL UNIQUE,
  plan_hash CHAR(64) NOT NULL,
  requested_targets_json JSON NOT NULL,
  steps_json JSON NOT NULL,
  blockers_json JSON NOT NULL,
  warnings_json JSON NOT NULL,
  is_valid TINYINT(1) NOT NULL DEFAULT 0,
  requires_maintenance_mode TINYINT(1) NOT NULL DEFAULT 0,
  requires_backup TINYINT(1) NOT NULL DEFAULT 1,
  requires_restart TINYINT(1) NOT NULL DEFAULT 0,
  requires_rebuild TINYINT(1) NOT NULL DEFAULT 0,
  has_migrations TINYINT(1) NOT NULL DEFAULT 0,
  has_seeders TINYINT(1) NOT NULL DEFAULT 0,
  has_destructive_ddl TINYINT(1) NOT NULL DEFAULT 0,
  execution_mode ENUM('automatic', 'staged_restart', 'assisted_manual') NOT NULL DEFAULT 'automatic',
  status ENUM('draft', 'confirmed', 'stale', 'expired', 'executing', 'completed', 'cancelled') NOT NULL DEFAULT 'draft',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  INDEX idx_update_plans_status (status, expires_at),
  CONSTRAINT fk_update_plans_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_backup_references (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  backup_id VARCHAR(64) NOT NULL UNIQUE,
  target_type ENUM('core', 'module', 'theme', 'bulk') NOT NULL,
  target_id VARCHAR(120) NOT NULL,
  backup_type ENUM('full_database', 'target_files', 'settings_snapshot', 'manifest_snapshot', 'schema_ledger_snapshot', 'manual_verified') NOT NULL,
  storage_path VARCHAR(500) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  checksum_sha256 CHAR(64) NOT NULL,
  verified TINYINT(1) NOT NULL DEFAULT 0,
  full_database_backup_verified TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_update_backups_target (target_type, target_id),
  CONSTRAINT fk_update_backups_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_operations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  operation_id VARCHAR(64) NOT NULL UNIQUE,
  plan_id VARCHAR(64) NULL,
  target_type ENUM('core', 'module', 'theme', 'bulk') NOT NULL,
  target_id VARCHAR(120) NOT NULL,
  from_version VARCHAR(64) NULL,
  to_version VARCHAR(64) NULL,
  state ENUM(
    'discovered', 'checked', 'downloading', 'downloaded', 'validating', 'validated',
    'awaiting_confirmation', 'backing_up', 'backup_verified', 'maintenance_enabled',
    'staging', 'installing', 'migrating', 'seeding', 'restarting', 'verifying',
    'completed', 'failed', 'rolling_back', 'rolled_back', 'recovery_required'
  ) NOT NULL DEFAULT 'discovered',
  progress_pct TINYINT UNSIGNED NULL,
  progress_message VARCHAR(500) NOT NULL DEFAULT '',
  execution_mode ENUM('automatic', 'staged_restart', 'assisted_manual') NOT NULL DEFAULT 'automatic',
  backup_id VARCHAR(64) NULL,
  maintenance_enabled TINYINT(1) NOT NULL DEFAULT 0,
  restart_required TINYINT(1) NOT NULL DEFAULT 0,
  restart_detected TINYINT(1) NOT NULL DEFAULT 0,
  recovery_outcome ENUM('not_needed', 'auto_rolled_back', 'partial_rollback_db_manual', 'manual_recovery_required', 'recovered_manually') NOT NULL DEFAULT 'not_needed',
  initiated_by BIGINT UNSIGNED NULL,
  error_code VARCHAR(80) NULL,
  error_message VARCHAR(500) NULL,
  rollback_guidance_json JSON NOT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  INDEX idx_update_ops_state (state),
  INDEX idx_update_ops_target (target_type, target_id),
  INDEX idx_update_ops_started (started_at),
  CONSTRAINT fk_update_ops_initiated_by FOREIGN KEY (initiated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_operation_steps (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  step_id VARCHAR(64) NOT NULL UNIQUE,
  operation_id VARCHAR(64) NOT NULL,
  step_order INT UNSIGNED NOT NULL,
  target_type ENUM('core', 'module', 'theme') NOT NULL,
  target_id VARCHAR(120) NOT NULL,
  from_version VARCHAR(64) NULL,
  to_version VARCHAR(64) NULL,
  phase VARCHAR(80) NOT NULL,
  status ENUM('pending', 'in_progress', 'completed', 'skipped', 'failed', 'rolled_back') NOT NULL DEFAULT 'pending',
  message VARCHAR(500) NOT NULL DEFAULT '',
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  error_code VARCHAR(80) NULL,
  error_message VARCHAR(500) NULL,
  INDEX idx_update_op_steps_op (operation_id, step_order),
  CONSTRAINT fk_update_op_steps_operation FOREIGN KEY (operation_id) REFERENCES update_operations (operation_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_recovery_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  recovery_id VARCHAR(64) NOT NULL UNIQUE,
  operation_id VARCHAR(64) NOT NULL,
  target_type ENUM('core', 'module', 'theme', 'bulk') NOT NULL,
  target_id VARCHAR(120) NOT NULL,
  outcome ENUM('not_needed', 'auto_rolled_back', 'partial_rollback_db_manual', 'manual_recovery_required', 'recovered_manually') NOT NULL DEFAULT 'manual_recovery_required',
  file_rollback_succeeded TINYINT(1) NOT NULL DEFAULT 0,
  database_rollback_available TINYINT(1) NOT NULL DEFAULT 0,
  affected_migrations_json JSON NOT NULL,
  manual_steps_json JSON NOT NULL,
  resolved TINYINT(1) NOT NULL DEFAULT 0,
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  resolution_notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_update_recovery_resolved (resolved, created_at),
  CONSTRAINT fk_update_recovery_operation FOREIGN KEY (operation_id) REFERENCES update_operations (operation_id) ON DELETE CASCADE,
  CONSTRAINT fk_update_recovery_resolved_by FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
