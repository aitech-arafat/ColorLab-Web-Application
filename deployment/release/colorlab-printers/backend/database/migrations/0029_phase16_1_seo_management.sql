-- 0029_phase16_1_seo_management.sql
-- Phase 16.1: Complete Professional SEO Management System, Technical SEO & Local SEO
-- Additive upgrade only; preserves all Phases 00-16 tables and records.
-- Engine: InnoDB | Charset: utf8mb4 | Timestamps stored in UTC

-- ============================================================================
-- 1. Bilingual SEO Metadata Overrides (Pages, Products, Categories, Services)
-- ============================================================================
CREATE TABLE IF NOT EXISTS seo_metadata (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_type ENUM('page', 'product', 'category', 'service') NOT NULL,
  entity_key VARCHAR(180) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  locale ENUM('en', 'bn') NOT NULL DEFAULT 'en',
  seo_title VARCHAR(200) NULL,
  meta_description VARCHAR(360) NULL,
  focus_keyword VARCHAR(140) NULL,
  secondary_keywords VARCHAR(500) NULL,
  canonical_url VARCHAR(500) NULL,
  robots_index ENUM('index', 'noindex') NOT NULL DEFAULT 'index',
  robots_follow ENUM('follow', 'nofollow') NOT NULL DEFAULT 'follow',
  og_title VARCHAR(200) NULL,
  og_description VARCHAR(360) NULL,
  og_image_url VARCHAR(500) NULL,
  og_image_alt VARCHAR(240) NULL,
  twitter_card ENUM('summary', 'summary_large_image') NOT NULL DEFAULT 'summary_large_image',
  twitter_title VARCHAR(200) NULL,
  twitter_description VARCHAR(360) NULL,
  twitter_image_url VARCHAR(500) NULL,
  schema_type VARCHAR(64) NULL,
  breadcrumb_label VARCHAR(160) NULL,
  include_in_sitemap TINYINT(1) NOT NULL DEFAULT 1,
  version_number INT UNSIGNED NOT NULL DEFAULT 1,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_seo_meta_entity_locale (entity_type, entity_key, locale),
  KEY idx_seo_meta_entity_id (entity_type, entity_id),
  KEY idx_seo_meta_indexable (entity_type, robots_index, include_in_sitemap),
  CONSTRAINT fk_seo_meta_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. Persistent URL Redirect Manager (301 / 302)
-- ============================================================================
CREATE TABLE IF NOT EXISTS seo_redirects (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source_path VARCHAR(500) NOT NULL,
  destination_path VARCHAR(500) NOT NULL,
  status_code SMALLINT UNSIGNED NOT NULL DEFAULT 301,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  reason VARCHAR(240) NULL,
  source_origin ENUM('manual', 'auto_slug_change', '404_resolution', 'import') NOT NULL DEFAULT 'manual',
  hit_count BIGINT UNSIGNED NOT NULL DEFAULT 0,
  last_hit_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_seo_redirect_source (source_path(255)),
  KEY idx_seo_redirect_active (is_active, status_code),
  CONSTRAINT fk_seo_redirect_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_seo_redirect_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. Privacy-Conscious Aggregated Public 404 Monitor
-- ============================================================================
CREATE TABLE IF NOT EXISTS seo_404_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_path VARCHAR(500) NOT NULL,
  hit_count BIGINT UNSIGNED NOT NULL DEFAULT 1,
  safe_referrer VARCHAR(300) NULL,
  status ENUM('open', 'redirected', 'ignored', 'resolved') NOT NULL DEFAULT 'open',
  linked_redirect_id BIGINT UNSIGNED NULL,
  first_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_seo_404_path (request_path(255)),
  KEY idx_seo_404_status_hits (status, hit_count),
  CONSTRAINT fk_seo_404_redirect FOREIGN KEY (linked_redirect_id) REFERENCES seo_redirects (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. Technical SEO Audit Runs (Real persisted runs only; zero synthetic rows)
-- ============================================================================
CREATE TABLE IF NOT EXISTS seo_audit_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  run_uuid CHAR(36) NOT NULL,
  overall_score SMALLINT UNSIGNED NOT NULL,
  content_score SMALLINT UNSIGNED NOT NULL,
  metadata_score SMALLINT UNSIGNED NOT NULL,
  technical_score SMALLINT UNSIGNED NOT NULL,
  image_score SMALLINT UNSIGNED NOT NULL,
  schema_score SMALLINT UNSIGNED NOT NULL,
  pages_checked INT UNSIGNED NOT NULL DEFAULT 0,
  critical_count INT UNSIGNED NOT NULL DEFAULT 0,
  warning_count INT UNSIGNED NOT NULL DEFAULT 0,
  passed_count INT UNSIGNED NOT NULL DEFAULT 0,
  summary_json JSON NULL,
  triggered_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_seo_audit_uuid (run_uuid),
  KEY idx_seo_audit_created (created_at),
  CONSTRAINT fk_seo_audit_triggered_by FOREIGN KEY (triggered_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. Technical SEO Audit Findings
-- ============================================================================
CREATE TABLE IF NOT EXISTS seo_audit_findings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  audit_run_id BIGINT UNSIGNED NOT NULL,
  severity ENUM('critical', 'warning', 'recommendation', 'passed') NOT NULL,
  category ENUM('content', 'metadata', 'technical', 'image', 'schema', 'redirect', 'hreflang') NOT NULL,
  check_key VARCHAR(80) NOT NULL,
  url_path VARCHAR(500) NULL,
  message_en VARCHAR(400) NOT NULL,
  message_bn VARCHAR(400) NOT NULL,
  recommendation_en VARCHAR(500) NULL,
  recommendation_bn VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_seo_findings_run_sev (audit_run_id, severity),
  CONSTRAINT fk_seo_findings_run FOREIGN KEY (audit_run_id) REFERENCES seo_audit_runs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. Persistent SEO Change History
-- ============================================================================
CREATE TABLE IF NOT EXISTS seo_change_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_type VARCHAR(64) NOT NULL,
  entity_key VARCHAR(180) NOT NULL,
  field_name VARCHAR(80) NOT NULL,
  previous_value TEXT NULL,
  new_value TEXT NULL,
  change_source ENUM('admin_ui', 'bulk_editor', 'import', 'auto_redirect', 'restore', 'api') NOT NULL DEFAULT 'admin_ui',
  actor_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_seo_history_entity (entity_type, entity_key, created_at),
  KEY idx_seo_history_actor (actor_user_id, created_at),
  CONSTRAINT fk_seo_history_actor FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. External SEO Integration Metadata (Non-secret status & configuration)
-- ============================================================================
CREATE TABLE IF NOT EXISTS seo_integration_configs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  provider_key ENUM('google_search_console', 'bing_webmaster', 'google_analytics_4') NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  connection_status ENUM('not_connected', 'configured_unverified', 'connected', 'error') NOT NULL DEFAULT 'not_connected',
  public_identifier VARCHAR(200) NULL,
  verification_method VARCHAR(64) NULL,
  metadata_json JSON NULL,
  last_checked_at DATETIME NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_seo_integration_provider (provider_key),
  CONSTRAINT fk_seo_integration_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
