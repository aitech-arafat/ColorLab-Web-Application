-- 0028_phase14_notifications_reports_settings.sql
-- Phase 14: Centralized Notification Management, Reporting Engine, Business Settings & System Configuration
-- Additive upgrade only; preserves all Phases 00-13 tables and records.
-- Engine: InnoDB | Charset: utf8mb4 | Timestamps stored in UTC

-- ============================================================================
-- 1. Existing Table Upgrades (safe additive columns)
-- ============================================================================

-- Fixes missing `description` column expected by Phase 13 seed 0014 and adds versioning/secret flags
ALTER TABLE settings
  ADD COLUMN description VARCHAR(500) NULL AFTER value_type,
  ADD COLUMN is_secret TINYINT(1) NOT NULL DEFAULT 0 AFTER is_public,
  ADD COLUMN version_number INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_secret,
  ADD COLUMN source_precedence VARCHAR(32) NOT NULL DEFAULT 'database' AFTER version_number;

ALTER TABLE notification_templates
  ADD COLUMN module_key VARCHAR(64) NULL AFTER channel,
  ADD COLUMN subject_en VARCHAR(200) NULL AFTER title_bn,
  ADD COLUMN subject_bn VARCHAR(200) NULL AFTER subject_en,
  ADD COLUMN variables_json JSON NULL AFTER body_bn,
  ADD COLUMN version_number INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_active,
  ADD COLUMN is_system_locked TINYINT(1) NOT NULL DEFAULT 0 AFTER version_number,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER is_system_locked,
  ADD KEY idx_notif_tpl_module (module_key, is_active),
  ADD CONSTRAINT fk_notif_tpl_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE notifications
  ADD COLUMN module_key VARCHAR(64) NULL AFTER event_key,
  ADD COLUMN category ENUM('security','account','order','quotation','artwork','production','inventory','purchase','payment','accounting','delivery','system','marketing') NOT NULL DEFAULT 'system' AFTER module_key,
  ADD COLUMN priority ENUM('low','normal','high','critical') NOT NULL DEFAULT 'normal' AFTER category,
  ADD COLUMN action_url VARCHAR(500) NULL AFTER body_bn,
  ADD COLUMN reference_code VARCHAR(80) NULL AFTER reference_id,
  ADD COLUMN dedupe_key VARCHAR(160) NULL AFTER reference_code,
  ADD COLUMN expires_at DATETIME NULL AFTER read_at,
  ADD UNIQUE KEY uq_notif_user_dedupe (recipient_user_id, dedupe_key),
  ADD KEY idx_notif_cat_priority (category, priority, created_at);

ALTER TABLE notification_queue
  MODIFY COLUMN status ENUM('pending','processing','sent','failed','cancelled') NOT NULL DEFAULT 'pending',
  ADD COLUMN event_key VARCHAR(80) NULL AFTER recipient_user_id,
  ADD COLUMN template_key VARCHAR(80) NULL AFTER event_key,
  ADD COLUMN priority ENUM('low','normal','high','critical') NOT NULL DEFAULT 'normal' AFTER channel,
  ADD COLUMN language_code ENUM('en','bn') NOT NULL DEFAULT 'en' AFTER priority,
  ADD COLUMN idempotency_key VARCHAR(160) NULL AFTER destination,
  ADD COLUMN payload_json JSON NULL AFTER message_body,
  ADD COLUMN max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 4 AFTER attempt_count,
  ADD COLUMN next_retry_at DATETIME NULL AFTER scheduled_for,
  ADD COLUMN locked_by VARCHAR(100) NULL AFTER next_retry_at,
  ADD COLUMN locked_until DATETIME NULL AFTER locked_by,
  ADD COLUMN last_error VARCHAR(500) NULL AFTER locked_until,
  ADD COLUMN reference_type VARCHAR(64) NULL AFTER last_error,
  ADD COLUMN reference_id BIGINT UNSIGNED NULL AFTER reference_type,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD UNIQUE KEY uq_notif_queue_idempotency (idempotency_key),
  ADD KEY idx_notif_queue_lease (status, locked_until, next_retry_at, scheduled_for),
  ADD KEY idx_notif_queue_priority (priority, status, created_at);

ALTER TABLE notification_delivery_logs
  ADD COLUMN channel ENUM('in_app','email','sms','whatsapp') NULL AFTER notification_queue_id,
  ADD COLUMN error_code VARCHAR(80) NULL AFTER provider_response,
  ADD COLUMN error_category ENUM('temporary','permanent','configuration','validation','recipient') NULL AFTER error_code,
  ADD COLUMN latency_ms INT UNSIGNED NULL AFTER was_successful,
  ADD COLUMN provider_message_id VARCHAR(191) NULL AFTER latency_ms,
  ADD KEY idx_notif_logs_queue_time (notification_queue_id, attempted_at);

ALTER TABLE report_exports
  ADD COLUMN report_category VARCHAR(64) NULL AFTER report_key,
  ADD COLUMN timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka' AFTER filters_json,
  ADD COLUMN status ENUM('completed','failed') NOT NULL DEFAULT 'completed' AFTER row_count,
  ADD COLUMN file_size_bytes INT UNSIGNED NULL AFTER status,
  ADD COLUMN error_message VARCHAR(300) NULL AFTER file_size_bytes,
  ADD KEY idx_rpt_exports_key_time (report_key, created_at);

ALTER TABLE invoice_settings
  ADD COLUMN business_legal_name VARCHAR(200) NULL AFTER invoice_prefix,
  ADD COLUMN tax_label VARCHAR(40) NOT NULL DEFAULT 'VAT' AFTER business_legal_name,
  ADD COLUMN tax_registration_number VARCHAR(80) NULL AFTER tax_label,
  ADD COLUMN default_tax_rate DECIMAL(7,4) NOT NULL DEFAULT 0.0000 AFTER tax_registration_number,
  ADD COLUMN tax_inclusive TINYINT(1) NOT NULL DEFAULT 0 AFTER default_tax_rate,
  ADD COLUMN payment_terms_en VARCHAR(500) NULL AFTER footer_note_bn,
  ADD COLUMN payment_terms_bn VARCHAR(500) NULL AFTER payment_terms_en,
  ADD COLUMN show_bank_details TINYINT(1) NOT NULL DEFAULT 0 AFTER show_business_logo,
  ADD COLUMN bank_details_text VARCHAR(500) NULL AFTER show_bank_details,
  ADD COLUMN show_signature_line TINYINT(1) NOT NULL DEFAULT 1 AFTER bank_details_text,
  ADD COLUMN paper_size ENUM('A4','Letter','A5') NOT NULL DEFAULT 'A4' AFTER default_due_days;

-- ============================================================================
-- 2. New Notification Management Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS notification_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_key VARCHAR(80) NOT NULL,
  module_key VARCHAR(64) NOT NULL,
  category ENUM('security','account','order','quotation','artwork','production','inventory','purchase','payment','accounting','delivery','system','marketing') NOT NULL,
  name_en VARCHAR(160) NOT NULL,
  name_bn VARCHAR(160) NOT NULL,
  description_en VARCHAR(500) NULL,
  default_priority ENUM('low','normal','high','critical') NOT NULL DEFAULT 'normal',
  security_mandatory TINYINT(1) NOT NULL DEFAULT 0,
  in_app_enabled TINYINT(1) NOT NULL DEFAULT 1,
  email_enabled TINYINT(1) NOT NULL DEFAULT 0,
  sms_enabled TINYINT(1) NOT NULL DEFAULT 0,
  whatsapp_enabled TINYINT(1) NOT NULL DEFAULT 0,
  recipient_roles_json JSON NULL,
  allowed_variables_json JSON NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_events_key (event_key),
  KEY idx_notif_events_module (module_key, category),
  CONSTRAINT fk_notif_events_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_template_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  title_en VARCHAR(200) NOT NULL,
  title_bn VARCHAR(200) NOT NULL,
  subject_en VARCHAR(200) NULL,
  subject_bn VARCHAR(200) NULL,
  body_en TEXT NOT NULL,
  body_bn TEXT NOT NULL,
  change_note VARCHAR(300) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_tpl_ver (template_id, version_number),
  CONSTRAINT fk_notif_tpl_ver_tpl FOREIGN KEY (template_id) REFERENCES notification_templates (id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_tpl_ver_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preference_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  category ENUM('security','account','order','quotation','artwork','production','inventory','purchase','payment','accounting','delivery','system','marketing') NOT NULL,
  channel ENUM('in_app','email','sms','whatsapp') NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  language_override ENUM('en','bn') NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_pref_rule (user_id, category, channel),
  CONSTRAINT fk_notif_pref_rule_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_provider_configs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  channel ENUM('email','sms','whatsapp') NOT NULL,
  provider_code VARCHAR(64) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  config_json JSON NULL,
  secrets_encrypted_json JSON NULL,
  secret_key_version SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  credentials_status ENUM('unconfigured','configured','invalid') NOT NULL DEFAULT 'unconfigured',
  last_tested_at DATETIME NULL,
  last_test_status ENUM('passed','failed','untested') NOT NULL DEFAULT 'untested',
  last_test_message VARCHAR(400) NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_provider_chan_code (channel, provider_code),
  CONSTRAINT fk_notif_provider_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_consents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('email','sms','whatsapp') NOT NULL,
  consent_type ENUM('transactional','marketing','order_updates') NOT NULL,
  is_granted TINYINT(1) NOT NULL DEFAULT 0,
  source VARCHAR(64) NOT NULL DEFAULT 'user_preferences',
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at DATETIME NULL,
  UNIQUE KEY uq_notif_consent (user_id, channel, consent_type),
  CONSTRAINT fk_notif_consent_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_queue_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  run_uuid CHAR(36) NOT NULL,
  triggered_by_mode ENUM('manual','cron','worker') NOT NULL DEFAULT 'manual',
  triggered_by_user_id BIGINT UNSIGNED NULL,
  batch_size INT UNSIGNED NOT NULL DEFAULT 25,
  claimed_count INT UNSIGNED NOT NULL DEFAULT 0,
  sent_count INT UNSIGNED NOT NULL DEFAULT 0,
  failed_count INT UNSIGNED NOT NULL DEFAULT 0,
  retried_count INT UNSIGNED NOT NULL DEFAULT 0,
  skipped_count INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('running','completed','partial_failure','failed') NOT NULL DEFAULT 'running',
  notes VARCHAR(400) NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  UNIQUE KEY uq_notif_run_uuid (run_uuid),
  KEY idx_notif_run_started (started_at),
  CONSTRAINT fk_notif_run_user FOREIGN KEY (triggered_by_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. New Centralized Reporting Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS saved_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  report_key VARCHAR(80) NOT NULL,
  title_en VARCHAR(160) NOT NULL,
  title_bn VARCHAR(160) NOT NULL,
  description VARCHAR(400) NULL,
  filters_json JSON NULL,
  columns_json JSON NULL,
  default_format ENUM('csv','xlsx','print') NOT NULL DEFAULT 'csv',
  required_permission VARCHAR(100) NULL,
  is_shared TINYINT(1) NOT NULL DEFAULT 0,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_saved_rpt_key (report_key),
  KEY idx_saved_rpt_owner (created_by, is_shared),
  CONSTRAINT fk_saved_rpt_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. New Business Settings, Integrations, Public Content & System Ops Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS settings_definitions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(120) NOT NULL,
  setting_group VARCHAR(64) NOT NULL,
  value_type ENUM('string','number','boolean','json') NOT NULL DEFAULT 'string',
  default_value TEXT NULL,
  validation_json JSON NULL,
  label_en VARCHAR(160) NOT NULL,
  label_bn VARCHAR(160) NOT NULL,
  description_en VARCHAR(400) NULL,
  description_bn VARCHAR(400) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 0,
  is_secret TINYINT(1) NOT NULL DEFAULT 0,
  is_env_overridable TINYINT(1) NOT NULL DEFAULT 0,
  env_var_name VARCHAR(80) NULL,
  requires_reauth TINYINT(1) NOT NULL DEFAULT 0,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_settings_def_key (setting_key),
  KEY idx_settings_def_group (setting_group, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(120) NOT NULL,
  setting_group VARCHAR(64) NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  old_value_masked VARCHAR(1000) NULL,
  new_value_masked VARCHAR(1000) NULL,
  value_type ENUM('string','number','boolean','json') NOT NULL DEFAULT 'string',
  change_source ENUM('admin_ui','api','seed','installer','env_sync') NOT NULL DEFAULT 'admin_ui',
  change_reason VARCHAR(300) NULL,
  changed_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_settings_ver_key (setting_key, created_at),
  KEY idx_settings_ver_group (setting_group, created_at),
  CONSTRAINT fk_settings_ver_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_configs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  integration_key VARCHAR(64) NOT NULL,
  category ENUM('email','sms','whatsapp','payment','courier','analytics','storage') NOT NULL,
  display_name_en VARCHAR(120) NOT NULL,
  display_name_bn VARCHAR(120) NOT NULL,
  provider_name VARCHAR(100) NOT NULL,
  mode ENUM('manual','sandbox','live','unconfigured') NOT NULL DEFAULT 'unconfigured',
  status ENUM('unconfigured','configured','disabled','error') NOT NULL DEFAULT 'unconfigured',
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  config_json JSON NULL,
  env_keys_json JSON NULL,
  last_checked_at DATETIME NULL,
  last_check_summary VARCHAR(400) NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_integration_key (integration_key),
  KEY idx_integration_cat (category, status),
  CONSTRAINT fk_integration_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS public_content_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  content_key VARCHAR(80) NOT NULL,
  language_code ENUM('en','bn') NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  body_sanitized MEDIUMTEXT NOT NULL,
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pub_content_ver (content_key, language_code, version_number),
  KEY idx_pub_content_status (content_key, language_code, status),
  CONSTRAINT fk_pub_content_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS maintenance_mode_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  message_en VARCHAR(500) NULL,
  message_bn VARCHAR(500) NULL,
  allowed_roles_json JSON NULL,
  estimated_return_at DATETIME NULL,
  action_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_maint_created (created_at),
  CONSTRAINT fk_maint_user FOREIGN KEY (action_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS backup_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  backup_type ENUM('manual_sql_note','settings_export','external_cpanel_recorded') NOT NULL,
  label VARCHAR(160) NOT NULL,
  file_reference VARCHAR(300) NULL,
  checksum_sha256 CHAR(64) NULL,
  size_bytes BIGINT UNSIGNED NULL,
  status ENUM('recorded','verified','failed') NOT NULL DEFAULT 'recorded',
  notes VARCHAR(500) NULL,
  recorded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_backup_type_created (backup_type, created_at),
  CONSTRAINT fk_backup_user FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
