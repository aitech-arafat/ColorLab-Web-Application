-- ============================================================================
-- ColorLab Printers — Clean-Install phpMyAdmin SQL Export
-- Generated directly from authoritative migrations and essential baseline seeds.
-- Optional manual installation / recovery export. Primary method: /install wizard.
-- Compatible with MySQL 8.0+ and MariaDB 10.4+ (InnoDB / utf8mb4_unicode_ci).
-- Excludes database/user creation statements, destructive drop statements, demo business data,
-- and administrator passwords.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET foreign_key_checks = 1;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  version VARCHAR(32) NOT NULL UNIQUE,
  filename VARCHAR(255) NOT NULL,
  checksum VARCHAR(64) NOT NULL,
  status ENUM('applied', 'failed') NOT NULL DEFAULT 'applied',
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  error_message VARCHAR(500) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schema_seeds (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  version VARCHAR(32) NOT NULL UNIQUE,
  filename VARCHAR(255) NOT NULL,
  checksum VARCHAR(64) NOT NULL,
  status ENUM('applied', 'failed') NOT NULL DEFAULT 'applied',
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  error_message VARCHAR(500) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- >>> MIGRATION: 0001_core_system.sql (SHA-256: ef2f7e01b4e872c51afef532bd2fe02ff18cc328ff771084cf35fd0f6cb2ac57)
-- 0001_core_system.sql
-- Module 18 (System Settings) & Core Infrastructure Tables
-- Engine: InnoDB | Charset: utf8mb4 | Timestamps stored in UTC

CREATE TABLE IF NOT EXISTS installation_metadata (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  installation_uuid CHAR(36) NOT NULL,
  app_version VARCHAR(32) NOT NULL,
  is_installed TINYINT(1) NOT NULL DEFAULT 0,
  installed_at DATETIME NULL,
  installed_by_email VARCHAR(191) NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_installation_uuid (installation_uuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_sequences (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sequence_key VARCHAR(64) NOT NULL,
  prefix VARCHAR(24) NOT NULL,
  current_year SMALLINT UNSIGNED NOT NULL,
  last_number BIGINT UNSIGNED NOT NULL DEFAULT 0,
  padding_length TINYINT UNSIGNED NOT NULL DEFAULT 6,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doc_seq_key_year (sequence_key, current_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_user_id BIGINT UNSIGNED NULL,
  module_key VARCHAR(64) NOT NULL,
  action_type VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NULL,
  summary VARCHAR(500) NOT NULL,
  old_values_json JSON NULL,
  new_values_json JSON NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(512) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_module_created (module_key, created_at),
  KEY idx_audit_actor_created (actor_user_id, created_at),
  KEY idx_audit_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0001', '0001_core_system.sql', 'ef2f7e01b4e872c51afef532bd2fe02ff18cc328ff771084cf35fd0f6cb2ac57', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0002_authentication_and_rbac.sql (SHA-256: 6978098eb8f435c6a128534e731b3969d10a1dec636dd3425eb1b0c82d45fc63)
-- 0002_authentication_and_rbac.sql
-- Modules 01 (Authentication) & 02 (User Management & 11 RBAC Roles)

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  uuid CHAR(36) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL,
  phone VARCHAR(30) NULL,
  password_hash VARCHAR(255) NOT NULL,
  status ENUM('pending_verification', 'active', 'suspended', 'locked') NOT NULL DEFAULT 'pending_verification',
  preferred_language ENUM('en', 'bn') NOT NULL DEFAULT 'en',
  email_verified_at DATETIME NULL,
  last_login_at DATETIME NULL,
  last_login_ip VARCHAR(45) NULL,
  failed_login_count INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_users_uuid (uuid),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_phone (phone),
  KEY idx_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  role_key VARCHAR(64) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  is_system_role TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_roles_key (role_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  permission_key VARCHAR(120) NOT NULL,
  module_key VARCHAR(64) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_permissions_key (permission_key),
  KEY idx_permissions_module (module_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_user (
  user_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  assigned_by BIGINT UNSIGNED NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, role_id),
  CONSTRAINT fk_role_user_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_role_user_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
  CONSTRAINT fk_role_user_assigned_by FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permission_role (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_perm_role_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_perm_role_perm FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_profiles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  employee_code VARCHAR(40) NOT NULL,
  department VARCHAR(100) NULL,
  designation VARCHAR(100) NULL,
  joining_date DATE NULL,
  emergency_contact VARCHAR(100) NULL,
  address VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_user (user_id),
  UNIQUE KEY uq_staff_code (employee_code),
  CONSTRAINT fk_staff_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  session_id VARCHAR(128) NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  expires_at DATETIME NOT NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(512) NULL,
  payload MEDIUMTEXT NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sessions_user (user_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email_verify_token (token_hash),
  KEY idx_email_verify_user (user_id),
  CONSTRAINT fk_email_verify_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  revoked_at DATETIME NULL,
  requested_ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pwd_reset_token (token_hash),
  KEY idx_pwd_reset_user (user_id),
  CONSTRAINT fk_pwd_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email_attempted VARCHAR(191) NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  ip_address VARCHAR(45) NOT NULL,
  user_agent VARCHAR(512) NULL,
  was_successful TINYINT(1) NOT NULL DEFAULT 0,
  failure_reason VARCHAR(120) NULL,
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_login_email_time (email_attempted, attempted_at),
  KEY idx_login_ip_time (ip_address, attempted_at),
  CONSTRAINT fk_login_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS account_security_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
  ip_address VARCHAR(45) NULL,
  metadata_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sec_events_user (user_id, created_at),
  CONSTRAINT fk_sec_events_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  module_key VARCHAR(64) NOT NULL,
  action VARCHAR(100) NOT NULL,
  description VARCHAR(500) NOT NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activity_user_time (user_id, created_at),
  KEY idx_activity_module_time (module_key, created_at),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0002', '0002_authentication_and_rbac.sql', '6978098eb8f435c6a128534e731b3969d10a1dec636dd3425eb1b0c82d45fc63', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0003_customers.sql (SHA-256: da99040edee0077a6f489da644b4076480c238f9bbad1c52787aecbc15e801cd)
-- 0003_customers.sql
-- Module 03: Customer Management

CREATE TABLE IF NOT EXISTS customer_groups (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  group_code VARCHAR(50) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  default_discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customer_groups_code (group_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  customer_code VARCHAR(40) NOT NULL,
  customer_type ENUM('individual', 'business') NOT NULL DEFAULT 'individual',
  customer_group_id BIGINT UNSIGNED NULL,
  display_name VARCHAR(160) NOT NULL,
  company_name VARCHAR(191) NULL,
  tax_bin_tin VARCHAR(64) NULL,
  email VARCHAR(191) NULL,
  phone VARCHAR(30) NOT NULL,
  alternate_phone VARCHAR(30) NULL,
  whatsapp_number VARCHAR(30) NULL,
  credit_limit DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  opening_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('active', 'inactive', 'blocked') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_customers_code (customer_code),
  UNIQUE KEY uq_customers_user (user_id),
  KEY idx_customers_phone (phone),
  KEY idx_customers_status (status),
  CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_customers_group FOREIGN KEY (customer_group_id) REFERENCES customer_groups (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_addresses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  address_type ENUM('billing', 'shipping', 'both') NOT NULL DEFAULT 'both',
  label VARCHAR(80) NOT NULL,
  recipient_name VARCHAR(150) NOT NULL,
  recipient_phone VARCHAR(30) NOT NULL,
  address_line_1 VARCHAR(255) NOT NULL,
  address_line_2 VARCHAR(255) NULL,
  area_thana VARCHAR(120) NULL,
  district VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20) NULL,
  country VARCHAR(80) NOT NULL DEFAULT 'Bangladesh',
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_cust_addr_customer (customer_id),
  CONSTRAINT fk_cust_addr_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  note_text TEXT NOT NULL,
  is_internal TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cust_notes_customer (customer_id),
  CONSTRAINT fk_cust_notes_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_notes_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0003', '0003_customers.sql', 'da99040edee0077a6f489da644b4076480c238f9bbad1c52787aecbc15e801cd', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0004_products_and_categories.sql (SHA-256: 5b8e368ef60f567d4776c94caab3cae327975a10408972351f0fe0df93df0f0e)
-- 0004_products_and_categories.sql
-- Module 04: Product Management (8 Initial Categories + Bilingual Catalog)

CREATE TABLE IF NOT EXISTS categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  parent_id BIGINT UNSIGNED NULL,
  slug VARCHAR(120) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  description_en TEXT NULL,
  description_bn TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_categories_slug (slug),
  KEY idx_categories_parent (parent_id),
  KEY idx_categories_active_sort (is_active, sort_order),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  sku VARCHAR(64) NOT NULL,
  slug VARCHAR(160) NOT NULL,
  pricing_mode ENUM('calculated', 'manual_quote', 'hybrid') NOT NULL DEFAULT 'calculated',
  minimum_quantity INT UNSIGNED NOT NULL DEFAULT 1,
  allow_custom_quantity TINYINT(1) NOT NULL DEFAULT 1,
  supports_single_side TINYINT(1) NOT NULL DEFAULT 1,
  supports_double_side TINYINT(1) NOT NULL DEFAULT 1,
  requires_artwork TINYINT(1) NOT NULL DEFAULT 1,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('draft', 'active', 'inactive', 'archived') NOT NULL DEFAULT 'draft',
  seo_title VARCHAR(180) NULL,
  seo_description VARCHAR(320) NULL,
  seo_keywords VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_products_sku (sku),
  UNIQUE KEY uq_products_slug (slug),
  KEY idx_products_category_status (category_id, status),
  KEY idx_products_featured (is_featured, status),
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_translations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  language_code ENUM('en', 'bn') NOT NULL,
  name VARCHAR(180) NOT NULL,
  short_description VARCHAR(500) NULL,
  description TEXT NULL,
  printing_guidelines TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prod_trans_lang (product_id, language_code),
  CONSTRAINT fk_prod_trans_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_images (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  image_path VARCHAR(500) NOT NULL,
  alt_text_en VARCHAR(200) NULL,
  alt_text_bn VARCHAR(200) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_images_product (product_id, sort_order),
  CONSTRAINT fk_prod_images_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  option_code VARCHAR(64) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  input_type ENUM('select', 'radio', 'checkbox', 'dimension', 'number') NOT NULL DEFAULT 'select',
  is_required TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prod_opt_code (product_id, option_code),
  CONSTRAINT fk_prod_opt_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS option_values (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_option_id BIGINT UNSIGNED NOT NULL,
  value_code VARCHAR(64) NOT NULL,
  label_en VARCHAR(120) NOT NULL,
  label_bn VARCHAR(120) NOT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_opt_val_code (product_option_id, value_code),
  CONSTRAINT fk_opt_val_option FOREIGN KEY (product_option_id) REFERENCES product_options (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_variants (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  variant_sku VARCHAR(80) NOT NULL,
  title_en VARCHAR(180) NOT NULL,
  title_bn VARCHAR(180) NOT NULL,
  attributes_json JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prod_variant_sku (variant_sku),
  KEY idx_prod_variant_prod (product_id),
  CONSTRAINT fk_prod_variant_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_specifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  spec_key VARCHAR(64) NOT NULL,
  spec_label_en VARCHAR(120) NOT NULL,
  spec_label_bn VARCHAR(120) NOT NULL,
  spec_value_en VARCHAR(255) NOT NULL,
  spec_value_bn VARCHAR(255) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  KEY idx_prod_specs_product (product_id),
  CONSTRAINT fk_prod_specs_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0004', '0004_products_and_categories.sql', '5b8e368ef60f567d4776c94caab3cae327975a10408972351f0fe0df93df0f0e', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0005_pricing_engine.sql (SHA-256: bbf67052e0b0e9c5ff357f4314931a951624f382a2a24c28d8c61547b42dfff3)
-- 0005_pricing_engine.sql
-- Module 05: Dynamic Database-Driven Printing Price Calculator

CREATE TABLE IF NOT EXISTS paper_types (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_paper_types_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS paper_rates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  paper_type_id BIGINT UNSIGNED NOT NULL,
  gsm SMALLINT UNSIGNED NOT NULL,
  sheet_width_inch DECIMAL(8,3) NOT NULL,
  sheet_height_inch DECIMAL(8,3) NOT NULL,
  cost_per_sheet DECIMAL(12,4) NOT NULL,
  wastage_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  effective_from DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_paper_rates_lookup (paper_type_id, gsm, is_active),
  CONSTRAINT fk_paper_rates_type FOREIGN KEY (paper_type_id) REFERENCES paper_types (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS printing_machines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  machine_code VARCHAR(64) NOT NULL,
  name VARCHAR(150) NOT NULL,
  machine_type ENUM('offset', 'digital', 'large_format', 'sublimation', 'other') NOT NULL,
  max_width_inch DECIMAL(8,3) NULL,
  max_height_inch DECIMAL(8,3) NULL,
  plate_setup_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_machines_code (machine_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS printing_rates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  machine_id BIGINT UNSIGNED NOT NULL,
  color_mode ENUM('black_white', 'single_color', 'two_color', 'full_color_cmyk') NOT NULL,
  side_mode ENUM('single_side', 'double_side') NOT NULL,
  rate_per_impression DECIMAL(12,4) NOT NULL,
  minimum_impression_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  labor_cost_per_batch DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_print_rates_lookup (machine_id, color_mode, side_mode, is_active),
  CONSTRAINT fk_print_rates_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finishing_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  category ENUM('lamination', 'binding', 'cutting', 'packaging', 'design', 'urgent', 'other') NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_finishing_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finishing_rates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  finishing_option_id BIGINT UNSIGNED NOT NULL,
  charge_basis ENUM('per_unit', 'per_sqft', 'flat_batch') NOT NULL DEFAULT 'per_unit',
  rate_amount DECIMAL(12,4) NOT NULL,
  minimum_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_finishing_rates_opt (finishing_option_id, is_active),
  CONSTRAINT fk_finishing_rates_opt FOREIGN KEY (finishing_option_id) REFERENCES finishing_options (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pricing_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  rule_name VARCHAR(150) NOT NULL,
  formula_type ENUM('sheet_offset', 'digital_click', 'area_sqft', 'unit_tier', 'manual_quote') NOT NULL,
  default_machine_id BIGINT UNSIGNED NULL,
  minimum_order_quantity INT UNSIGNED NOT NULL DEFAULT 1,
  minimum_order_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  base_setup_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  design_cost_default DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  packaging_cost_default DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  wastage_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  profit_margin_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  urgent_surcharge_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  active_version_number INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_pricing_rules_prod (product_id, is_active),
  CONSTRAINT fk_pricing_rules_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_pricing_rules_machine FOREIGN KEY (default_machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pricing_rule_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pricing_rule_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  rule_snapshot_json JSON NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rule_version (pricing_rule_id, version_number),
  CONSTRAINT fk_rule_ver_rule FOREIGN KEY (pricing_rule_id) REFERENCES pricing_rules (id) ON DELETE CASCADE,
  CONSTRAINT fk_rule_ver_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quantity_tiers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pricing_rule_id BIGINT UNSIGNED NOT NULL,
  min_quantity INT UNSIGNED NOT NULL,
  max_quantity INT UNSIGNED NULL,
  unit_price_override DECIMAL(12,4) NULL,
  discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qty_tiers_rule (pricing_rule_id, min_quantity),
  CONSTRAINT fk_qty_tiers_rule FOREIGN KEY (pricing_rule_id) REFERENCES pricing_rules (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tax_rates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  rate_percent DECIMAL(5,2) NOT NULL,
  is_inclusive TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tax_rates_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS discounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  discount_type ENUM('percentage', 'fixed_amount') NOT NULL,
  discount_value DECIMAL(12,2) NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  category_id BIGINT UNSIGNED NULL,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_discounts_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_discounts_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0005', '0005_pricing_engine.sql', 'bbf67052e0b0e9c5ff357f4314931a951624f382a2a24c28d8c61547b42dfff3', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0006_shopping_cart.sql (SHA-256: 0466e55d0cbcb105490b06a243323f19d65a5d3a595f6131a6b58c92ec909384)
-- 0006_shopping_cart.sql
-- Module 06: Shopping Cart & Coupons

CREATE TABLE IF NOT EXISTS coupons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  description VARCHAR(255) NULL,
  discount_type ENUM('percentage', 'fixed_amount') NOT NULL,
  discount_value DECIMAL(12,2) NOT NULL,
  min_order_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  max_discount_amount DECIMAL(12,2) NULL,
  usage_limit INT UNSIGNED NULL,
  usage_count INT UNSIGNED NOT NULL DEFAULT 0,
  starts_at DATETIME NULL,
  expires_at DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_coupons_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS carts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NULL,
  guest_token CHAR(64) NULL,
  coupon_id BIGINT UNSIGNED NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'BDT',
  subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  delivery_estimate_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  expires_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_carts_guest_token (guest_token),
  KEY idx_carts_customer (customer_id),
  KEY idx_carts_expires (expires_at),
  CONSTRAINT fk_carts_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_carts_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cart_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  product_variant_id BIGINT UNSIGNED NULL,
  quantity INT UNSIGNED NOT NULL,
  width_inch DECIMAL(8,3) NULL,
  height_inch DECIMAL(8,3) NULL,
  spec_snapshot_json JSON NOT NULL,
  pricing_snapshot_json JSON NOT NULL,
  unit_price DECIMAL(12,4) NOT NULL,
  line_total DECIMAL(12,2) NOT NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_cart_items_cart (cart_id),
  CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cart_items_variant FOREIGN KEY (product_variant_id) REFERENCES product_variants (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0006', '0006_shopping_cart.sql', '0466e55d0cbcb105490b06a243323f19d65a5d3a595f6131a6b58c92ec909384', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0007_orders_and_quotations.sql (SHA-256: ef72cec8b9ace4fb1b162af1d9c67045084c18cace4277b988731d4831fbe945)
-- 0007_orders_and_quotations.sql
-- Module 07: E-Commerce Orders, Custom Quotations & Controlled Status Transitions

CREATE TABLE IF NOT EXISTS order_statuses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  status_key VARCHAR(48) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  phase_group ENUM('intake', 'artwork', 'payment', 'production', 'delivery', 'terminal') NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_customer_visible TINYINT(1) NOT NULL DEFAULT 1,
  is_terminal TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_order_statuses_key (status_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS custom_quotes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quote_number VARCHAR(40) NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  contact_name VARCHAR(150) NOT NULL,
  contact_phone VARCHAR(30) NOT NULL,
  contact_email VARCHAR(191) NULL,
  status ENUM('requested', 'in_review', 'quoted', 'accepted', 'rejected', 'expired', 'converted') NOT NULL DEFAULT 'requested',
  valid_until DATE NULL,
  subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  assigned_to BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quotes_number (quote_number),
  KEY idx_quotes_customer (customer_id),
  KEY idx_quotes_status (status),
  CONSTRAINT fk_quotes_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  CONSTRAINT fk_quotes_assigned FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_quotes_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS custom_quote_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quote_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  item_title VARCHAR(180) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  spec_snapshot_json JSON NOT NULL,
  pricing_snapshot_json JSON NULL,
  unit_price DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_quote_items_quote FOREIGN KEY (quote_id) REFERENCES custom_quotes (id) ON DELETE CASCADE,
  CONSTRAINT fk_quote_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL,
  tracking_id VARCHAR(40) NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  sales_executive_id BIGINT UNSIGNED NULL,
  source_quote_id BIGINT UNSIGNED NULL,
  coupon_id BIGINT UNSIGNED NULL,
  order_source ENUM('web_storefront', 'admin_manual', 'quotation_converted') NOT NULL DEFAULT 'web_storefront',
  is_guest_order TINYINT(1) NOT NULL DEFAULT 0,
  status_key VARCHAR(48) NOT NULL DEFAULT 'pending',
  payment_status ENUM('unpaid', 'partial', 'paid', 'refunded') NOT NULL DEFAULT 'unpaid',
  currency_code CHAR(3) NOT NULL DEFAULT 'BDT',
  subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  delivery_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  adjustment_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  due_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  customer_name_snapshot VARCHAR(160) NOT NULL,
  customer_phone_snapshot VARCHAR(30) NOT NULL,
  customer_email_snapshot VARCHAR(191) NULL,
  billing_address_snapshot_json JSON NOT NULL,
  shipping_address_snapshot_json JSON NOT NULL,
  customer_notes TEXT NULL,
  expected_delivery_date DATE NULL,
  confirmed_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_orders_number (order_number),
  UNIQUE KEY uq_orders_tracking (tracking_id),
  KEY idx_orders_customer_created (customer_id, created_at),
  KEY idx_orders_status (status_key),
  KEY idx_orders_payment_status (payment_status),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_orders_sales_exec FOREIGN KEY (sales_executive_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_quote FOREIGN KEY (source_quote_id) REFERENCES custom_quotes (id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_status FOREIGN KEY (status_key) REFERENCES order_statuses (status_key) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  product_variant_id BIGINT UNSIGNED NULL,
  product_name_en_snapshot VARCHAR(180) NOT NULL,
  product_name_bn_snapshot VARCHAR(180) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  width_inch DECIMAL(8,3) NULL,
  height_inch DECIMAL(8,3) NULL,
  unit_price DECIMAL(12,4) NOT NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL,
  pricing_snapshot_json JSON NOT NULL,
  spec_snapshot_json JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_order_items_order (order_id),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
  CONSTRAINT fk_order_items_variant FOREIGN KEY (product_variant_id) REFERENCES product_variants (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_item_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_item_id BIGINT UNSIGNED NOT NULL,
  option_code VARCHAR(64) NOT NULL,
  option_name_en VARCHAR(120) NOT NULL,
  option_name_bn VARCHAR(120) NOT NULL,
  value_code VARCHAR(64) NOT NULL,
  value_label_en VARCHAR(150) NOT NULL,
  value_label_bn VARCHAR(150) NOT NULL,
  price_impact DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  CONSTRAINT fk_order_item_opts_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  from_status_key VARCHAR(48) NULL,
  to_status_key VARCHAR(48) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  is_customer_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_order_hist_order_time (order_id, created_at),
  CONSTRAINT fk_order_hist_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_order_hist_from FOREIGN KEY (from_status_key) REFERENCES order_statuses (status_key) ON DELETE RESTRICT,
  CONSTRAINT fk_order_hist_to FOREIGN KEY (to_status_key) REFERENCES order_statuses (status_key) ON DELETE RESTRICT,
  CONSTRAINT fk_order_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  author_user_id BIGINT UNSIGNED NULL,
  note_type ENUM('internal', 'customer_visible') NOT NULL DEFAULT 'internal',
  note_text TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_order_notes_order (order_id),
  CONSTRAINT fk_order_notes_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_order_notes_user FOREIGN KEY (author_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_adjustments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  adjustment_type ENUM('surcharge', 'discount', 'correction') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_adj_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_order_adj_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_cancellations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  cancelled_by BIGINT UNSIGNED NULL,
  reason VARCHAR(500) NOT NULL,
  refund_required TINYINT(1) NOT NULL DEFAULT 0,
  cancelled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_order_cancel_order (order_id),
  CONSTRAINT fk_order_cancel_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_order_cancel_user FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0007', '0007_orders_and_quotations.sql', 'ef72cec8b9ace4fb1b162af1d9c67045084c18cace4277b988731d4831fbe945', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0008_artwork_management.sql (SHA-256: f90eb5f7910374608a15291b8c968e23349fd6f4d8580e3e762c969a6d2b4c5f)
-- 0008_artwork_management.sql
-- Module 08: Artwork Files, Versioning & Approval Workflow

CREATE TABLE IF NOT EXISTS artwork_stages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  stage_key VARCHAR(48) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_artwork_stages_key (stage_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS design_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  assigned_designer_id BIGINT UNSIGNED NULL,
  current_stage_key VARCHAR(48) NOT NULL DEFAULT 'customer_upload',
  instructions TEXT NULL,
  due_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_design_req_order (order_id),
  KEY idx_design_req_designer (assigned_designer_id),
  CONSTRAINT fk_design_req_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_design_req_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_design_req_designer FOREIGN KEY (assigned_designer_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_design_req_stage FOREIGN KEY (current_stage_key) REFERENCES artwork_stages (stage_key) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_files (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NULL,
  design_request_id BIGINT UNSIGNED NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  file_role ENUM('customer_original', 'designer_revision', 'print_ready_master', 'proof_preview') NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  storage_disk VARCHAR(40) NOT NULL DEFAULT 'private_local',
  storage_relative_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  version_number INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_order_files_order (order_id),
  KEY idx_order_files_item (order_item_id),
  CONSTRAINT fk_order_files_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_order_files_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_order_files_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE SET NULL,
  CONSTRAINT fk_order_files_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_revision_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  order_file_id BIGINT UNSIGNED NULL,
  requested_by BIGINT UNSIGNED NULL,
  feedback_text TEXT NOT NULL,
  status ENUM('open', 'addressed', 'closed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  CONSTRAINT fk_art_rev_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_rev_file FOREIGN KEY (order_file_id) REFERENCES order_files (id) ON DELETE SET NULL,
  CONSTRAINT fk_art_rev_user FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_approvals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  order_file_id BIGINT UNSIGNED NOT NULL,
  approval_scope ENUM('customer_approval', 'production_approval') NOT NULL,
  decision ENUM('approved', 'changes_requested', 'rejected') NOT NULL,
  decided_by BIGINT UNSIGNED NULL,
  comments VARCHAR(500) NULL,
  decided_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_art_appr_req (design_request_id),
  CONSTRAINT fk_art_appr_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_appr_file FOREIGN KEY (order_file_id) REFERENCES order_files (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_appr_user FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  from_stage_key VARCHAR(48) NULL,
  to_stage_key VARCHAR(48) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_art_hist_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_hist_from FOREIGN KEY (from_stage_key) REFERENCES artwork_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_art_hist_to FOREIGN KEY (to_stage_key) REFERENCES artwork_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_art_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0008', '0008_artwork_management.sql', 'f90eb5f7910374608a15291b8c968e23349fd6f4d8580e3e762c969a6d2b4c5f', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0009_payment_management.sql (SHA-256: 2c6fe3930b6870a27c22ca3f83edef66b9cb9def9866d7a0aa32971ec64bd868)
-- 0009_payment_management.sql
-- Module 09: Payment Methods, Manual/Verified Payments, Allocations & Refunds
-- Never stores raw card numbers or CVV.

CREATE TABLE IF NOT EXISTS payment_methods (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  method_key VARCHAR(48) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  method_type ENUM('cash', 'bank_transfer', 'mobile_wallet', 'gateway', 'other') NOT NULL,
  instructions_en VARCHAR(500) NULL,
  instructions_bn VARCHAR(500) NULL,
  requires_manual_verification TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pay_methods_key (method_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_number VARCHAR(40) NOT NULL,
  idempotency_key VARCHAR(128) NULL,
  order_id BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NULL,
  payment_method_id BIGINT UNSIGNED NOT NULL,
  payment_type ENUM('advance', 'partial', 'full', 'balance_settlement') NOT NULL DEFAULT 'full',
  amount DECIMAL(12,2) NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'BDT',
  status ENUM('pending', 'submitted', 'verified', 'rejected', 'refunded', 'partially_refunded') NOT NULL DEFAULT 'pending',
  external_reference VARCHAR(150) NULL,
  sender_account_masked VARCHAR(64) NULL,
  paid_at DATETIME NULL,
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payments_number (payment_number),
  UNIQUE KEY uq_payments_idempotency (idempotency_key),
  KEY idx_payments_order (order_id),
  KEY idx_payments_customer (customer_id),
  KEY idx_payments_status (status),
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_payments_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_payments_method FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id) ON DELETE RESTRICT,
  CONSTRAINT fk_payments_verified_by FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_allocations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  allocated_amount DECIMAL(12,2) NOT NULL,
  allocated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  allocated_by BIGINT UNSIGNED NULL,
  KEY idx_pay_alloc_order (order_id),
  CONSTRAINT fk_pay_alloc_payment FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pay_alloc_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pay_alloc_user FOREIGN KEY (allocated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_receipts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  receipt_number VARCHAR(40) NOT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  issued_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_receipt_number (receipt_number),
  UNIQUE KEY uq_receipt_payment (payment_id),
  CONSTRAINT fk_receipt_payment FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_receipt_user FOREIGN KEY (issued_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_refunds (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  refund_number VARCHAR(40) NOT NULL,
  payment_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status ENUM('pending', 'approved', 'completed', 'rejected') NOT NULL DEFAULT 'pending',
  processed_by BIGINT UNSIGNED NULL,
  processed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refund_number (refund_number),
  CONSTRAINT fk_refund_payment FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_refund_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_refund_user FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(32) NULL,
  to_status VARCHAR(32) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_hist_payment FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pay_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0009', '0009_payment_management.sql', '2c6fe3930b6870a27c22ca3f83edef66b9cb9def9866d7a0aa32971ec64bd868', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0010_inventory_management.sql (SHA-256: 1c4985f28697b8333d4c2b4050df730b8a884313cbc998a5f49124cbb79d8cde)
-- 0010_inventory_management.sql
-- Module 11: Inventory, Stock Balances & Immutable Stock Movement Ledger
-- Ordered before Production Management so production tables can reference inventory_items.

CREATE TABLE IF NOT EXISTS inventory_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(48) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_cat_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS measurement_units (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  unit_code VARCHAR(24) NOT NULL,
  name_en VARCHAR(64) NOT NULL,
  name_bn VARCHAR(64) NOT NULL,
  symbol VARCHAR(16) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_units_code (unit_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS warehouses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(120) NOT NULL,
  location VARCHAR(255) NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_warehouses_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_movement_types (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  type_key VARCHAR(40) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  direction ENUM('in', 'out', 'neutral') NOT NULL,
  UNIQUE KEY uq_stock_move_type (type_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inventory_category_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  sku VARCHAR(64) NOT NULL,
  name_en VARCHAR(180) NOT NULL,
  name_bn VARCHAR(180) NOT NULL,
  gsm SMALLINT UNSIGNED NULL,
  dimensions_text VARCHAR(80) NULL,
  reorder_level DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  average_unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_inv_items_sku (sku),
  KEY idx_inv_items_cat (inventory_category_id),
  CONSTRAINT fk_inv_items_cat FOREIGN KEY (inventory_category_id) REFERENCES inventory_categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_items_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_balances (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  quantity_on_hand DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  quantity_reserved DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  valuation_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stock_bal_item_wh (inventory_item_id, warehouse_id),
  CONSTRAINT fk_stock_bal_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_bal_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_movements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  movement_number VARCHAR(40) NOT NULL,
  idempotency_key VARCHAR(128) NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  movement_type_key VARCHAR(40) NOT NULL,
  quantity_delta DECIMAL(14,4) NOT NULL,
  unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  total_cost DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  balance_after DECIMAL(14,4) NOT NULL,
  reference_type VARCHAR(64) NOT NULL,
  reference_id BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stock_move_number (movement_number),
  UNIQUE KEY uq_stock_move_idemp (idempotency_key),
  KEY idx_stock_move_item_time (inventory_item_id, created_at),
  KEY idx_stock_move_ref (reference_type, reference_id),
  CONSTRAINT fk_stock_move_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_move_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_move_type FOREIGN KEY (movement_type_key) REFERENCES stock_movement_types (type_key) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_move_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  reference_type VARCHAR(64) NOT NULL,
  reference_id BIGINT UNSIGNED NOT NULL,
  quantity_reserved DECIMAL(14,4) NOT NULL,
  status ENUM('active', 'consumed', 'released') NOT NULL DEFAULT 'active',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_stock_res_item (inventory_item_id, status),
  CONSTRAINT fk_stock_res_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_res_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_res_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  adjustment_number VARCHAR(40) NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  quantity_adjusted DECIMAL(14,4) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  approved_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stock_adj_num (adjustment_number),
  CONSTRAINT fk_stock_adj_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_adj_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_adj_appr FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_adj_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0010', '0010_inventory_management.sql', '1c4985f28697b8333d4c2b4050df730b8a884313cbc998a5f49124cbb79d8cde', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0011_production_management.sql (SHA-256: 99559100bcfd29475e4324419781b2f412163e4cbc33fec82dceb277cfbc3596)
-- 0011_production_management.sql
-- Module 10: Printing Production, Job Cards, 10 Stages, QC, Rework & Wastage

CREATE TABLE IF NOT EXISTS production_stages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  stage_key VARCHAR(48) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_prod_stages_key (stage_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_jobs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  priority ENUM('normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  status ENUM('queued', 'in_progress', 'on_hold', 'completed', 'cancelled') NOT NULL DEFAULT 'queued',
  due_date DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_prod_jobs_order (order_id),
  KEY idx_prod_jobs_status_due (status, due_date),
  CONSTRAINT fk_prod_jobs_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_jobs_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS job_cards (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_number VARCHAR(40) NOT NULL,
  production_job_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  machine_id BIGINT UNSIGNED NULL,
  current_stage_key VARCHAR(48) NOT NULL DEFAULT 'pre_press',
  assigned_to BIGINT UNSIGNED NULL,
  paper_spec_summary VARCHAR(255) NULL,
  printing_spec_summary VARCHAR(255) NULL,
  artwork_reference VARCHAR(255) NULL,
  quantity_target INT UNSIGNED NOT NULL,
  quantity_completed INT UNSIGNED NOT NULL DEFAULT 0,
  production_deadline DATETIME NULL,
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  internal_notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_job_cards_number (job_card_number),
  KEY idx_job_cards_stage (current_stage_key),
  KEY idx_job_cards_assigned (assigned_to),
  CONSTRAINT fk_job_cards_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL,
  CONSTRAINT fk_job_cards_stage FOREIGN KEY (current_stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_assigned FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  stage_key VARCHAR(48) NOT NULL,
  assigned_staff_id BIGINT UNSIGNED NULL,
  status ENUM('pending', 'in_progress', 'completed', 'blocked') NOT NULL DEFAULT 'pending',
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_prod_tasks_card (job_card_id),
  KEY idx_prod_tasks_staff (assigned_staff_id, status),
  CONSTRAINT fk_prod_tasks_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_tasks_stage FOREIGN KEY (stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_tasks_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  machine_id BIGINT UNSIGNED NOT NULL,
  scheduled_start DATETIME NOT NULL,
  scheduled_end DATETIME NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_sched_machine (machine_id, scheduled_start),
  CONSTRAINT fk_prod_sched_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_sched_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_sched_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_material_requirements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  planned_quantity DECIMAL(14,4) NOT NULL,
  consumed_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prod_mat_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_mat_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  stage_key VARCHAR(48) NOT NULL,
  logged_by BIGINT UNSIGNED NULL,
  event_type VARCHAR(64) NOT NULL,
  message VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_logs_card (job_card_id, created_at),
  CONSTRAINT fk_prod_logs_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_logs_stage FOREIGN KEY (stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_logs_user FOREIGN KEY (logged_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quality_control_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  inspector_id BIGINT UNSIGNED NULL,
  result ENUM('passed', 'failed', 'conditional') NOT NULL,
  defect_notes VARCHAR(500) NULL,
  inspected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_qc_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_qc_user FOREIGN KEY (inspector_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rework_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  qc_record_id BIGINT UNSIGNED NULL,
  reason VARCHAR(500) NOT NULL,
  status ENUM('open', 'in_progress', 'resolved') NOT NULL DEFAULT 'open',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  CONSTRAINT fk_rework_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_rework_qc FOREIGN KEY (qc_record_id) REFERENCES quality_control_records (id) ON DELETE SET NULL,
  CONSTRAINT fk_rework_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wastage_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NULL,
  wastage_quantity DECIMAL(14,4) NOT NULL,
  estimated_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  reason VARCHAR(500) NOT NULL,
  reported_by BIGINT UNSIGNED NULL,
  reported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wastage_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_wastage_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_wastage_user FOREIGN KEY (reported_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  from_stage_key VARCHAR(48) NULL,
  to_stage_key VARCHAR(48) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prod_hist_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_hist_from FOREIGN KEY (from_stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_hist_to FOREIGN KEY (to_stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0011', '0011_production_management.sql', '99559100bcfd29475e4324419781b2f412163e4cbc33fec82dceb277cfbc3596', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0012_suppliers_and_purchases.sql (SHA-256: fe491996d1fc08ea8648613783c40532f533be8810f6ad3e04d35e20afcf7c7c)
-- 0012_suppliers_and_purchases.sql
-- Modules 12 (Supplier Management) & 13 (Purchase Management)

CREATE TABLE IF NOT EXISTS suppliers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_code VARCHAR(40) NOT NULL,
  name VARCHAR(180) NOT NULL,
  contact_person VARCHAR(150) NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(191) NULL,
  opening_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  current_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('active', 'inactive', 'blocked') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_suppliers_code (supplier_code),
  KEY idx_suppliers_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_addresses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  address_line_1 VARCHAR(255) NOT NULL,
  address_line_2 VARCHAR(255) NULL,
  city_district VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20) NULL,
  country VARCHAR(80) NOT NULL DEFAULT 'Bangladesh',
  is_primary TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_supp_addr_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  note_text TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_supp_notes_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE,
  CONSTRAINT fk_supp_notes_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  po_number VARCHAR(40) NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  status ENUM('draft', 'ordered', 'partially_received', 'received', 'cancelled', 'closed') NOT NULL DEFAULT 'draft',
  payment_status ENUM('unpaid', 'partial', 'paid') NOT NULL DEFAULT 'unpaid',
  order_date DATE NOT NULL,
  expected_date DATE NULL,
  subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  other_expenses DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_po_number (po_number),
  KEY idx_po_supplier (supplier_id),
  KEY idx_po_status (status),
  CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_po_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_po_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  ordered_quantity DECIMAL(14,4) NOT NULL,
  received_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  unit_price DECIMAL(12,4) NOT NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_po_items_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_po_items_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS goods_receipts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  receipt_number VARCHAR(40) NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  received_by BIGINT UNSIGNED NULL,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notes VARCHAR(500) NULL,
  UNIQUE KEY uq_grn_number (receipt_number),
  CONSTRAINT fk_grn_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grn_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grn_user FOREIGN KEY (received_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS goods_receipt_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  goods_receipt_id BIGINT UNSIGNED NOT NULL,
  purchase_order_item_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  quantity_received DECIMAL(14,4) NOT NULL,
  unit_cost DECIMAL(12,4) NOT NULL,
  CONSTRAINT fk_grn_items_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE CASCADE,
  CONSTRAINT fk_grn_items_po_item FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grn_items_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_invoices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(64) NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  invoice_date DATE NOT NULL,
  due_date DATE NULL,
  total_amount DECIMAL(12,2) NOT NULL,
  status ENUM('unpaid', 'partial', 'paid', 'cancelled') NOT NULL DEFAULT 'unpaid',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_supp_inv_num (supplier_id, invoice_number),
  CONSTRAINT fk_supp_inv_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supp_inv_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_number VARCHAR(40) NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  payment_method_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reference_no VARCHAR(120) NULL,
  notes VARCHAR(500) NULL,
  recorded_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_pur_pay_number (payment_number),
  CONSTRAINT fk_pur_pay_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_pay_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_pay_method FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_pay_user FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_returns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  return_number VARCHAR(40) NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  total_return_amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pur_ret_number (return_number),
  CONSTRAINT fk_pur_ret_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_ret_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_ret_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_return_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_return_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  quantity_returned DECIMAL(14,4) NOT NULL,
  unit_cost DECIMAL(12,4) NOT NULL,
  line_total DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_pur_ret_items_ret FOREIGN KEY (purchase_return_id) REFERENCES purchase_returns (id) ON DELETE CASCADE,
  CONSTRAINT fk_pur_ret_items_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_adjustments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  adjustment_amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pur_adj_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_adj_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(32) NULL,
  to_status VARCHAR(32) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pur_hist_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0012', '0012_suppliers_and_purchases.sql', 'fe491996d1fc08ea8648613783c40532f533be8810f6ad3e04d35e20afcf7c7c', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0013_accounting.sql (SHA-256: 9b86791fb4b0cdc273222164fff5721b86c61e65314a383663bb65735c37af2a)
-- 0013_accounting.sql
-- Module 14: Double-Entry Accounting, Invoices, Ledgers, Credit/Debit Notes & Financial Audit Trail

CREATE TABLE IF NOT EXISTS account_types (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  type_key ENUM('asset', 'liability', 'equity', 'income', 'expense') NOT NULL,
  name_en VARCHAR(80) NOT NULL,
  name_bn VARCHAR(80) NOT NULL,
  normal_balance ENUM('debit', 'credit') NOT NULL,
  UNIQUE KEY uq_acc_types_key (type_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS account_groups (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_type_id BIGINT UNSIGNED NOT NULL,
  group_code VARCHAR(32) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  UNIQUE KEY uq_acc_groups_code (group_code),
  CONSTRAINT fk_acc_groups_type FOREIGN KEY (account_type_id) REFERENCES account_types (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_group_id BIGINT UNSIGNED NOT NULL,
  account_code VARCHAR(32) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  account_subtype ENUM('general', 'cash', 'bank', 'receivable', 'payable', 'inventory', 'revenue', 'cogs', 'expense', 'tax', 'equity') NOT NULL DEFAULT 'general',
  opening_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  current_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  is_system_account TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_accounts_code (account_code),
  KEY idx_accounts_group (account_group_id),
  CONSTRAINT fk_accounts_group FOREIGN KEY (account_group_id) REFERENCES account_groups (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS financial_periods (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  period_name VARCHAR(80) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status ENUM('open', 'closed', 'locked') NOT NULL DEFAULT 'open',
  closed_by BIGINT UNSIGNED NULL,
  closed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fin_period_dates (start_date, end_date),
  CONSTRAINT fk_fin_period_user FOREIGN KEY (closed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS journal_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entry_number VARCHAR(40) NOT NULL,
  idempotency_key VARCHAR(128) NULL,
  financial_period_id BIGINT UNSIGNED NULL,
  entry_date DATE NOT NULL,
  source_type VARCHAR(64) NOT NULL,
  source_id BIGINT UNSIGNED NULL,
  description VARCHAR(500) NOT NULL,
  total_debit DECIMAL(14,2) NOT NULL,
  total_credit DECIMAL(14,2) NOT NULL,
  status ENUM('draft', 'posted', 'reversed') NOT NULL DEFAULT 'posted',
  reversed_entry_id BIGINT UNSIGNED NULL,
  posted_by BIGINT UNSIGNED NULL,
  posted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_je_number (entry_number),
  UNIQUE KEY uq_je_idempotency (idempotency_key),
  KEY idx_je_source (source_type, source_id),
  KEY idx_je_date (entry_date),
  CONSTRAINT fk_je_period FOREIGN KEY (financial_period_id) REFERENCES financial_periods (id) ON DELETE RESTRICT,
  CONSTRAINT fk_je_reversed FOREIGN KEY (reversed_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_je_user FOREIGN KEY (posted_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS journal_entry_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  journal_entry_id BIGINT UNSIGNED NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  line_order SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  debit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  credit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  memo VARCHAR(255) NULL,
  party_type ENUM('customer', 'supplier', 'staff', 'none') NOT NULL DEFAULT 'none',
  party_id BIGINT UNSIGNED NULL,
  KEY idx_jel_entry (journal_entry_id),
  KEY idx_jel_account (account_id),
  CONSTRAINT fk_jel_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_jel_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expense_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(48) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  default_account_id BIGINT UNSIGNED NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_exp_cat_code (code),
  CONSTRAINT fk_exp_cat_acc FOREIGN KEY (default_account_id) REFERENCES accounts (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  expense_number VARCHAR(40) NOT NULL,
  expense_category_id BIGINT UNSIGNED NOT NULL,
  paid_from_account_id BIGINT UNSIGNED NOT NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  expense_date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  payee_name VARCHAR(150) NULL,
  reference_no VARCHAR(120) NULL,
  notes VARCHAR(500) NULL,
  recorded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_expenses_number (expense_number),
  KEY idx_expenses_date (expense_date),
  CONSTRAINT fk_exp_cat FOREIGN KEY (expense_category_id) REFERENCES expense_categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_exp_account FOREIGN KEY (paid_from_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_exp_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_exp_user FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS income_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  income_number VARCHAR(40) NOT NULL,
  income_account_id BIGINT UNSIGNED NOT NULL,
  deposit_account_id BIGINT UNSIGNED NOT NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  income_date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  source_description VARCHAR(255) NOT NULL,
  reference_no VARCHAR(120) NULL,
  recorded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_income_number (income_number),
  CONSTRAINT fk_inc_acc FOREIGN KEY (income_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inc_dep_acc FOREIGN KEY (deposit_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inc_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inc_user FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sales_invoices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(40) NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  issue_date DATE NOT NULL,
  due_date DATE NULL,
  subtotal_amount DECIMAL(12,2) NOT NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  delivery_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL,
  status ENUM('issued', 'partially_paid', 'paid', 'voided') NOT NULL DEFAULT 'issued',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sales_inv_number (invoice_number),
  UNIQUE KEY uq_sales_inv_order (order_id),
  CONSTRAINT fk_sales_inv_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sales_inv_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sales_inv_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sales_inv_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS credit_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  credit_note_number VARCHAR(40) NOT NULL,
  sales_invoice_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  issue_date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_credit_note_num (credit_note_number),
  CONSTRAINT fk_cn_invoice FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cn_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cn_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cn_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS debit_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  debit_note_number VARCHAR(40) NOT NULL,
  supplier_invoice_id BIGINT UNSIGNED NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  issue_date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_debit_note_num (debit_note_number),
  CONSTRAINT fk_dn_supp_inv FOREIGN KEY (supplier_invoice_id) REFERENCES supplier_invoices (id) ON DELETE RESTRICT,
  CONSTRAINT fk_dn_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_dn_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_dn_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_ledgers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  journal_entry_id BIGINT UNSIGNED NOT NULL,
  entry_date DATE NOT NULL,
  reference_type VARCHAR(64) NOT NULL,
  reference_id BIGINT UNSIGNED NULL,
  debit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  running_balance DECIMAL(14,2) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cust_ledger_cust_date (customer_id, entry_date),
  CONSTRAINT fk_cust_ledger_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cust_ledger_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_ledgers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  journal_entry_id BIGINT UNSIGNED NOT NULL,
  entry_date DATE NOT NULL,
  reference_type VARCHAR(64) NOT NULL,
  reference_id BIGINT UNSIGNED NULL,
  debit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  running_balance DECIMAL(14,2) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_supp_ledger_supp_date (supplier_id, entry_date),
  CONSTRAINT fk_supp_ledger_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supp_ledger_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  journal_entry_id BIGINT UNSIGNED NULL,
  action_type VARCHAR(64) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  details VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_acc_audit_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_acc_audit_user FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0013', '0013_accounting.sql', '9b86791fb4b0cdc273222164fff5721b86c61e65314a383663bb65735c37af2a', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0014_delivery_management.sql (SHA-256: fdf6f5e1cca4d9c20d0676b90043339e7c9a310ac00063c746e7dde67b4f3249)
-- 0014_delivery_management.sql
-- Module 15: Delivery Methods, Zones, Shipments & 7 Delivery Statuses

CREATE TABLE IF NOT EXISTS delivery_statuses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  status_key VARCHAR(40) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_delivery_statuses_key (status_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_methods (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(48) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  method_type ENUM('in_house_rider', 'courier', 'store_pickup', 'transport') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_delivery_methods_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_zones (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zone_code VARCHAR(48) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  base_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  estimated_days VARCHAR(60) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_delivery_zones_code (zone_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_number VARCHAR(40) NOT NULL,
  tracking_reference VARCHAR(100) NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  delivery_method_id BIGINT UNSIGNED NOT NULL,
  delivery_zone_id BIGINT UNSIGNED NULL,
  assigned_staff_id BIGINT UNSIGNED NULL,
  courier_name VARCHAR(120) NULL,
  status_key VARCHAR(40) NOT NULL DEFAULT 'pending',
  delivery_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  recipient_name VARCHAR(150) NOT NULL,
  recipient_phone VARCHAR(30) NOT NULL,
  delivery_address_snapshot_json JSON NOT NULL,
  dispatched_at DATETIME NULL,
  expected_delivery_date DATE NULL,
  delivered_at DATETIME NULL,
  proof_note VARCHAR(500) NULL,
  proof_signature_name VARCHAR(150) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shipments_number (shipment_number),
  KEY idx_shipments_order (order_id),
  KEY idx_shipments_staff (assigned_staff_id, status_key),
  CONSTRAINT fk_shipments_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_shipments_method FOREIGN KEY (delivery_method_id) REFERENCES delivery_methods (id) ON DELETE RESTRICT,
  CONSTRAINT fk_shipments_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones (id) ON DELETE SET NULL,
  CONSTRAINT fk_shipments_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_shipments_status FOREIGN KEY (status_key) REFERENCES delivery_statuses (status_key) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipment_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  quantity_shipped INT UNSIGNED NOT NULL,
  CONSTRAINT fk_ship_items_shipment FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE CASCADE,
  CONSTRAINT fk_ship_items_order_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  attempt_number TINYINT UNSIGNED NOT NULL,
  outcome ENUM('delivered', 'customer_unavailable', 'address_issue', 'rescheduled', 'returned') NOT NULL,
  notes VARCHAR(500) NULL,
  recorded_by BIGINT UNSIGNED NULL,
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_del_attempts_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE CASCADE,
  CONSTRAINT fk_del_attempts_user FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  from_status_key VARCHAR(40) NULL,
  to_status_key VARCHAR(40) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_del_hist_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_del_hist_from FOREIGN KEY (from_status_key) REFERENCES delivery_statuses (status_key) ON DELETE RESTRICT,
  CONSTRAINT fk_del_hist_to FOREIGN KEY (to_status_key) REFERENCES delivery_statuses (status_key) ON DELETE RESTRICT,
  CONSTRAINT fk_del_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0014', '0014_delivery_management.sql', 'fdf6f5e1cca4d9c20d0676b90043339e7c9a310ac00063c746e7dde67b4f3249', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0015_notifications.sql (SHA-256: b469ef93fa112492381e584d54ba983324725632b46dc683b937a02d16b57f9a)
-- 0015_notifications.sql
-- Module 16: Bilingual In-App Notifications & Optional Email/SMS Queue Logs

CREATE TABLE IF NOT EXISTS notification_templates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_key VARCHAR(80) NOT NULL,
  channel ENUM('in_app', 'email', 'sms', 'whatsapp') NOT NULL DEFAULT 'in_app',
  title_en VARCHAR(200) NOT NULL,
  title_bn VARCHAR(200) NOT NULL,
  body_en TEXT NOT NULL,
  body_bn TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_tpl_key_chan (template_key, channel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  recipient_user_id BIGINT UNSIGNED NOT NULL,
  event_key VARCHAR(80) NOT NULL,
  title_en VARCHAR(200) NOT NULL,
  title_bn VARCHAR(200) NOT NULL,
  body_en VARCHAR(1000) NOT NULL,
  body_bn VARCHAR(1000) NOT NULL,
  reference_type VARCHAR(64) NULL,
  reference_id BIGINT UNSIGNED NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user_read (recipient_user_id, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (recipient_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preferences (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('in_app', 'email', 'sms', 'whatsapp') NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_pref_user_chan (user_id, channel),
  CONSTRAINT fk_notif_pref_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_queue (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  recipient_user_id BIGINT UNSIGNED NULL,
  channel ENUM('email', 'sms', 'whatsapp') NOT NULL,
  destination VARCHAR(191) NOT NULL,
  subject VARCHAR(200) NULL,
  message_body TEXT NOT NULL,
  status ENUM('pending', 'sent', 'failed', 'cancelled') NOT NULL DEFAULT 'pending',
  attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  scheduled_for DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_queue_status (status, scheduled_for),
  CONSTRAINT fk_notif_queue_user FOREIGN KEY (recipient_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_delivery_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  notification_queue_id BIGINT UNSIGNED NOT NULL,
  attempt_number TINYINT UNSIGNED NOT NULL,
  provider_name VARCHAR(80) NOT NULL,
  provider_response VARCHAR(500) NULL,
  was_successful TINYINT(1) NOT NULL DEFAULT 0,
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_logs_queue FOREIGN KEY (notification_queue_id) REFERENCES notification_queue (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0015', '0015_notifications.sql', 'b469ef93fa112492381e584d54ba983324725632b46dc683b937a02d16b57f9a', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0016_reporting_indexes.sql (SHA-256: b1032b1198ecaac66d432eeb2d779b3c2e9ce17687eacfd0e4083a543fd2d14e)
-- 0016_reporting_indexes.sql
-- Module 17: Composite Reporting Indexes & Report Export Audit Metadata

CREATE INDEX idx_rpt_orders_created_status ON orders (created_at, status_key, payment_status);
CREATE INDEX idx_rpt_orders_sales_exec ON orders (sales_executive_id, created_at);
CREATE INDEX idx_rpt_order_items_prod ON order_items (product_id, created_at);
CREATE INDEX idx_rpt_payments_paid_status ON payments (status, paid_at);
CREATE INDEX idx_rpt_job_cards_deadline ON job_cards (current_stage_key, production_deadline);
CREATE INDEX idx_rpt_stock_move_type_time ON stock_movements (movement_type_key, created_at);
CREATE INDEX idx_rpt_je_status_date ON journal_entries (status, entry_date);
CREATE INDEX idx_rpt_po_order_date ON purchase_orders (order_date, status);
CREATE INDEX idx_rpt_shipments_dispatch ON shipments (status_key, dispatched_at);

CREATE TABLE IF NOT EXISTS report_exports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  report_key VARCHAR(80) NOT NULL,
  export_format ENUM('pdf', 'csv', 'xlsx', 'print') NOT NULL,
  filters_json JSON NULL,
  generated_by BIGINT UNSIGNED NULL,
  row_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rpt_exports_user (generated_by, created_at),
  CONSTRAINT fk_rpt_exports_user FOREIGN KEY (generated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0016', '0016_reporting_indexes.sql', 'b1032b1198ecaac66d432eeb2d779b3c2e9ce17687eacfd0e4083a543fd2d14e', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0017_system_settings.sql (SHA-256: ded95142d68715e1d11297fc051d5f1da0c5df8e0af15372cd76bfea9b942960)
-- 0017_system_settings.sql
-- Module 18: System Settings, Localization, Currency, Invoice & Feature Flags
-- Never store sensitive secrets (DB passwords, API keys, SMTP passwords) in public settings.

CREATE TABLE IF NOT EXISTS settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  setting_group VARCHAR(64) NOT NULL,
  setting_key VARCHAR(120) NOT NULL,
  setting_value TEXT NULL,
  value_type ENUM('string', 'number', 'boolean', 'json') NOT NULL DEFAULT 'string',
  is_public TINYINT(1) NOT NULL DEFAULT 0,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_settings_key (setting_key),
  KEY idx_settings_group (setting_group),
  CONSTRAINT fk_settings_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS localization_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  language_code ENUM('en', 'bn') NOT NULL,
  language_name VARCHAR(64) NOT NULL,
  native_name VARCHAR(64) NOT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_loc_lang_code (language_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS currency_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  currency_code CHAR(3) NOT NULL,
  currency_name VARCHAR(64) NOT NULL,
  symbol VARCHAR(12) NOT NULL,
  decimal_places TINYINT UNSIGNED NOT NULL DEFAULT 2,
  is_default TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_curr_code (currency_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoice_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV-',
  footer_note_en VARCHAR(500) NULL,
  footer_note_bn VARCHAR(500) NULL,
  show_business_logo TINYINT(1) NOT NULL DEFAULT 1,
  default_due_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feature_flags (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  flag_key VARCHAR(80) NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  description VARCHAR(255) NULL,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_feature_flags_key (flag_key),
  CONSTRAINT fk_feature_flags_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_info (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  info_key VARCHAR(64) NOT NULL,
  info_value VARCHAR(255) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_system_info_key (info_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0017', '0017_system_settings.sql', 'ded95142d68715e1d11297fc051d5f1da0c5df8e0af15372cd76bfea9b942960', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0018_auth_rbac_enhancements.sql (SHA-256: 4f127dd3688108e3f691921a8737ad739ac566b58b3982dd84c3c4a478fa3d64)
-- 0018_auth_rbac_enhancements.sql
-- Phase 03: Authentication, Session Tracking, Bilingual Permissions & Staff Invitations

ALTER TABLE users
  ADD COLUMN avatar_path VARCHAR(255) NULL AFTER preferred_language,
  ADD COLUMN terms_accepted_at DATETIME NULL AFTER email_verified_at,
  ADD COLUMN privacy_accepted_at DATETIME NULL AFTER terms_accepted_at;

ALTER TABLE permissions
  ADD COLUMN name_bn VARCHAR(150) NULL AFTER name_en;

ALTER TABLE user_sessions
  ADD COLUMN idle_expires_at DATETIME NULL AFTER expires_at,
  ADD COLUMN last_activity_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER idle_expires_at,
  ADD COLUMN last_reauth_at DATETIME NULL AFTER last_activity_at,
  ADD COLUMN csrf_token_hash CHAR(64) NULL AFTER payload,
  ADD COLUMN revoke_reason VARCHAR(120) NULL AFTER revoked_at,
  ADD KEY idx_sessions_idle (idle_expires_at);

CREATE TABLE IF NOT EXISTS email_change_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  new_email VARCHAR(191) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  revoked_at DATETIME NULL,
  requested_ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email_change_token (token_hash),
  KEY idx_email_change_user (user_id),
  CONSTRAINT fk_email_change_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_invitation_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  invited_by BIGINT UNSIGNED NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_invite_token (token_hash),
  KEY idx_staff_invite_user (user_id),
  CONSTRAINT fk_staff_invite_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_staff_invite_by FOREIGN KEY (invited_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0018', '0018_auth_rbac_enhancements.sql', '4f127dd3688108e3f691921a8737ad739ac566b58b3982dd84c3c4a478fa3d64', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0001_roles_and_permissions.sql (SHA-256: 35733b2a20554c855732cb010eaa3e6b80882157e7ff34b2c47f8784d2444831)
-- 0001_roles_and_permissions.sql
-- Essential Baseline Seeder: 11 Predefined Roles, Permissions & Role-Permission Mappings
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE)

INSERT INTO roles (role_key, name_en, name_bn, description, is_system_role) VALUES
  ('super_admin', 'Super Admin', 'সুপার অ্যাডমিন', 'Full unrestricted system control across all 18 modules', 1),
  ('admin', 'Admin', 'অ্যাডমিন', 'Day-to-day business operations, orders, catalog, pricing, and staff', 1),
  ('manager', 'Manager', 'ম্যানেজার', 'Departmental monitoring, orders, production oversight, and reports', 1),
  ('sales_executive', 'Sales Executive', 'সেলস এক্সিকিউটিভ', 'Customer profiles, quotations, order creation, and sales follow-up', 1),
  ('designer', 'Designer', 'ডিজাইনার', 'Assigned artwork review, revisions, and customer proof submission', 1),
  ('production_manager', 'Production Manager', 'প্রোডাকশন ম্যানেজার', 'Job cards, task assignment, production stages, and schedules', 1),
  ('production_staff', 'Production Staff', 'প্রোডাকশন স্টাফ', 'Assigned production tasks, progress updates, and wastage reporting', 1),
  ('inventory_manager', 'Inventory Manager', 'ইনভেন্টরি ম্যানেজার', 'Materials, stock movements, suppliers, and purchase orders', 1),
  ('accountant', 'Accountant', 'অ্যাকাউন্ট্যান্ট', 'Payments, income, expenses, journal entries, and financial reports', 1),
  ('delivery_staff', 'Delivery Staff', 'ডেলিভারি স্টাফ', 'Assigned shipments, dispatch updates, and delivery confirmation', 1),
  ('customer', 'Customer', 'কাস্টমার', 'Customer portal, orders, artwork upload/approval, and invoices', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

INSERT INTO permissions (permission_key, module_key, name_en, description) VALUES
  ('auth.manage_sessions', 'authentication', 'Manage Sessions', 'View and revoke active authentication sessions'),
  ('users.view', 'user_management', 'View Users & Roles', 'View staff accounts and role assignments'),
  ('users.manage', 'user_management', 'Manage Users & Roles', 'Create, edit, suspend users and assign roles'),
  ('roles.manage', 'user_management', 'Manage Permissions', 'Configure role permission assignments'),
  ('customers.view', 'customer_management', 'View Customers', 'View customer profiles and addresses'),
  ('customers.manage', 'customer_management', 'Manage Customers', 'Create and update customer records and notes'),
  ('products.view', 'product_management', 'View Catalog', 'View products and categories'),
  ('products.manage', 'product_management', 'Manage Catalog', 'Create, edit, reorder, and archive categories and products'),
  ('pricing.view', 'pricing_engine', 'View Pricing Rules', 'View printing pricing configurations and tiers'),
  ('pricing.manage', 'pricing_engine', 'Manage Pricing Rules', 'Configure paper, machine, finishing, and margin rules'),
  ('cart.use', 'shopping_cart', 'Use Shopping Cart', 'Manage personal shopping cart items'),
  ('orders.view_own', 'ecommerce_orders', 'View Own Orders', 'View own orders and tracking timeline'),
  ('orders.view_all', 'ecommerce_orders', 'View All Orders', 'View all customer orders and quotations'),
  ('orders.create', 'ecommerce_orders', 'Create Orders', 'Place orders or create customer orders and quotations'),
  ('orders.manage', 'ecommerce_orders', 'Manage Orders', 'Transition order statuses and manage adjustments'),
  ('artwork.upload_own', 'artwork_management', 'Upload & Approve Own Artwork', 'Upload artwork and approve proofs for own orders'),
  ('artwork.review', 'artwork_management', 'Review & Revise Artwork', 'Download artwork, upload revisions, and submit proofs'),
  ('payments.view_own', 'payment_management', 'View Own Payments', 'View personal payment history and receipts'),
  ('payments.manage', 'payment_management', 'Manage Payments', 'Record, verify, and refund payments'),
  ('production.view', 'production_management', 'View Production', 'View job cards and production progress'),
  ('production.manage', 'production_management', 'Manage Production', 'Create job cards, assign tasks, and update stages'),
  ('production.update_task', 'production_management', 'Update Assigned Tasks', 'Update task progress and report wastage'),
  ('inventory.view', 'inventory_management', 'View Inventory', 'View inventory items and stock levels'),
  ('inventory.manage', 'inventory_management', 'Manage Inventory', 'Manage items and record stock movements/adjustments'),
  ('suppliers.manage', 'supplier_management', 'Manage Suppliers', 'Manage supplier profiles and balances'),
  ('purchases.manage', 'purchase_management', 'Manage Purchases', 'Create purchase orders, receive stock, and record returns'),
  ('accounting.view', 'accounting', 'View Accounting', 'View accounts, ledgers, and financial summaries'),
  ('accounting.manage', 'accounting', 'Manage Accounting', 'Post journal entries, expenses, income, and reversals'),
  ('delivery.view_assigned', 'delivery_management', 'View Assigned Deliveries', 'View assigned shipments and addresses'),
  ('delivery.manage', 'delivery_management', 'Manage Deliveries', 'Create shipments, assign drivers, and configure zones'),
  ('delivery.update_status', 'delivery_management', 'Update Delivery Status', 'Update dispatch and delivery confirmation'),
  ('notifications.view', 'notification_management', 'View Notifications', 'View and manage personal in-app notifications'),
  ('reports.view_operational', 'reports', 'View Operational Reports', 'View sales, order, inventory, and production reports'),
  ('reports.view_financial', 'reports', 'View Financial Reports', 'View profit & loss, cash flow, receivables, and payables'),
  ('settings.manage', 'system_settings', 'Manage System Settings', 'Update website, localization, tax, invoice, and system settings'),
  ('audit.view', 'system_settings', 'View Audit Logs', 'Inspect system and financial audit trails')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  description = VALUES(description);

-- Super Admin receives all permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives operational & business management permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'users.view', 'users.manage', 'customers.view', 'customers.manage',
  'products.view', 'products.manage', 'pricing.view', 'pricing.manage',
  'orders.view_all', 'orders.create', 'orders.manage', 'artwork.review',
  'payments.manage', 'production.view', 'production.manage',
  'inventory.view', 'inventory.manage', 'suppliers.manage', 'purchases.manage',
  'accounting.view', 'delivery.manage', 'notifications.view',
  'reports.view_operational', 'audit.view'
) WHERE r.role_key = 'admin';

-- Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'customers.view', 'products.view', 'pricing.view', 'orders.view_all',
  'orders.manage', 'production.view', 'inventory.view', 'delivery.manage',
  'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'manager';

-- Sales Executive
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'customers.view', 'customers.manage', 'products.view', 'pricing.view',
  'orders.view_all', 'orders.create', 'notifications.view'
) WHERE r.role_key = 'sales_executive';

-- Designer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.view_all', 'artwork.review', 'notifications.view'
) WHERE r.role_key = 'designer';

-- Production Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.view_all', 'production.view', 'production.manage', 'production.update_task',
  'inventory.view', 'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'production_manager';

-- Production Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view', 'production.update_task', 'notifications.view'
) WHERE r.role_key = 'production_staff';

-- Inventory Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view', 'inventory.manage', 'suppliers.manage', 'purchases.manage',
  'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'inventory_manager';

-- Accountant
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'customers.view', 'orders.view_all', 'payments.manage', 'accounting.view',
  'accounting.manage', 'suppliers.manage', 'reports.view_financial',
  'notifications.view', 'audit.view'
) WHERE r.role_key = 'accountant';

-- Delivery Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'delivery.view_assigned', 'delivery.update_status', 'notifications.view'
) WHERE r.role_key = 'delivery_staff';

-- Customer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'products.view', 'cart.use', 'orders.view_own', 'orders.create',
  'artwork.upload_own', 'payments.view_own', 'notifications.view'
) WHERE r.role_key = 'customer';
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0001', '0001_roles_and_permissions.sql', '35733b2a20554c855732cb010eaa3e6b80882157e7ff34b2c47f8784d2444831', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0002_workflow_definitions.sql (SHA-256: f9fbba72b57ffcc71335b132869c1a06a34e9959af1039c785bb1886f97febd0)
-- 0002_workflow_definitions.sql
-- Essential Baseline Seeder: Order Statuses, Artwork Stages, Production Stages, Stock Movement Types, Delivery Statuses

INSERT INTO order_statuses (status_key, name_en, name_bn, phase_group, sort_order, is_customer_visible, is_terminal) VALUES
  ('pending', 'Pending', 'অপেক্ষমাণ', 'intake', 1, 1, 0),
  ('confirmed', 'Confirmed', 'নিশ্চিতকৃত', 'intake', 2, 1, 0),
  ('awaiting_artwork', 'Awaiting Artwork', 'আর্টওয়ার্কের অপেক্ষায়', 'artwork', 3, 1, 0),
  ('artwork_review', 'Artwork Review', 'আর্টওয়ার্ক পর্যালোচনা', 'artwork', 4, 1, 0),
  ('artwork_approved', 'Artwork Approved', 'আর্টওয়ার্ক অনুমোদিত', 'artwork', 5, 1, 0),
  ('payment_pending', 'Payment Pending', 'পেমেন্ট বাকি', 'payment', 6, 1, 0),
  ('paid_verified', 'Paid / Verified', 'পরিশোধিত ও যাচাইকৃত', 'payment', 7, 1, 0),
  ('production_queued', 'Production Queued', 'প্রোডাকশন সারিতে', 'production', 8, 1, 0),
  ('printing', 'Printing', 'প্রিন্টিং চলছে', 'production', 9, 1, 0),
  ('finishing', 'Finishing', 'ফিনিশিং চলছে', 'production', 10, 1, 0),
  ('quality_check', 'Quality Check', 'মান যাচাই', 'production', 11, 1, 0),
  ('ready_for_delivery', 'Ready for Delivery', 'ডেলিভারির জন্য প্রস্তুত', 'delivery', 12, 1, 0),
  ('dispatched', 'Dispatched', 'পাঠানো হয়েছে', 'delivery', 13, 1, 0),
  ('delivered', 'Delivered', 'ডেলিভারি সম্পন্ন', 'delivery', 14, 1, 0),
  ('completed', 'Completed', 'সম্পূর্ণ', 'terminal', 15, 1, 1),
  ('cancelled', 'Cancelled', 'বাতিলকৃত', 'terminal', 16, 1, 1),
  ('rejected', 'Rejected', 'প্রত্যাখ্যাত', 'terminal', 17, 1, 1),
  ('on_hold', 'On Hold', 'স্থগিত', 'intake', 18, 1, 0),
  ('refunded', 'Refunded', 'ফেরতকৃত', 'terminal', 19, 1, 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  phase_group = VALUES(phase_group),
  sort_order = VALUES(sort_order),
  is_customer_visible = VALUES(is_customer_visible),
  is_terminal = VALUES(is_terminal);

INSERT INTO artwork_stages (stage_key, name_en, name_bn, sort_order) VALUES
  ('customer_upload', 'Customer Upload', 'কাস্টমার আপলোড', 1),
  ('designer_review', 'Designer Review', 'ডিজাইনার পর্যালোচনা', 2),
  ('design_revision', 'Design Revision', 'ডিজাইন সংশোধন', 3),
  ('customer_preview', 'Customer Preview', 'কাস্টমার প্রিভিউ', 4),
  ('customer_approval', 'Customer Approval', 'কাস্টমার অনুমোদন', 5),
  ('production_approval', 'Production Approval', 'প্রোডাকশন অনুমোদন', 6)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  sort_order = VALUES(sort_order);

INSERT INTO production_stages (stage_key, name_en, name_bn, sort_order) VALUES
  ('pre_press', 'Pre-Press', 'প্রি-প্রেস', 1),
  ('design_approval', 'Design Approval', 'ডিজাইন অনুমোদন', 2),
  ('plate_setup', 'Plate / Setup', 'প্লেট ও সেটআপ', 3),
  ('printing', 'Printing', 'প্রিন্টিং', 4),
  ('cutting', 'Cutting', 'কাটিং', 5),
  ('lamination', 'Lamination', 'ল্যামিনেশন', 6),
  ('binding_finishing', 'Binding / Finishing', 'বাঁধাই ও ফিনিশিং', 7),
  ('quality_check', 'Quality Check', 'মান যাচাই', 8),
  ('packaging', 'Packaging', 'প্যাকেজিং', 9),
  ('ready_for_dispatch', 'Ready for Dispatch', 'ডেলিভারির জন্য প্রস্তুত', 10)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  sort_order = VALUES(sort_order);

INSERT INTO stock_movement_types (type_key, name_en, name_bn, direction) VALUES
  ('purchase_in', 'Purchase In', 'ক্রয় স্টক ইন', 'in'),
  ('production_consumption', 'Production Consumption', 'প্রোডাকশন ব্যবহার', 'out'),
  ('wastage', 'Wastage', 'অপচয়', 'out'),
  ('stock_adjustment', 'Stock Adjustment', 'স্টক সমন্বয়', 'neutral'),
  ('return', 'Return', 'ফেরত', 'neutral'),
  ('transfer', 'Transfer', 'স্থানান্তর', 'neutral')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  direction = VALUES(direction);

INSERT INTO delivery_statuses (status_key, name_en, name_bn, sort_order) VALUES
  ('pending', 'Pending', 'অপেক্ষমাণ', 1),
  ('ready_for_dispatch', 'Ready for Dispatch', 'পাঠানোর জন্য প্রস্তুত', 2),
  ('dispatched', 'Dispatched', 'পাঠানো হয়েছে', 3),
  ('in_transit', 'In Transit', 'পথে আছে', 4),
  ('delivered', 'Delivered', 'ডেলিভারি সম্পন্ন', 5),
  ('failed_delivery', 'Failed Delivery', 'ডেলিভারি ব্যর্থ', 6),
  ('returned', 'Returned', 'ফেরত এসেছে', 7)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  sort_order = VALUES(sort_order);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0002', '0002_workflow_definitions.sql', 'f9fbba72b57ffcc71335b132869c1a06a34e9959af1039c785bb1886f97febd0', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0003_catalog_units_and_payments.sql (SHA-256: e9a89a63dfd7bd7cb093005430ad35f46509c3a75945c3b5a19058da26407934)
-- 0003_catalog_units_and_payments.sql
-- Essential Baseline Seeder: 8 Initial Product Categories, Inventory Categories, Measurement Units, Default Warehouse, Payment & Delivery Methods

INSERT INTO categories (slug, name_en, name_bn, description_en, description_bn, sort_order, is_active) VALUES
  ('business-corporate-printing', 'Business & Corporate Printing', 'ব্যবসা ও কর্পোরেট প্রিন্টিং', 'Business Card, Letterhead, Envelope, Corporate Stationery, Office Documents', 'বিজনেস কার্ড, লেটারহেড, এনভেলপ, কর্পোরেট স্টেশনারি ও অফিস ডকুমেন্টস', 1, 1),
  ('marketing-promotional-printing', 'Marketing & Promotional Printing', 'মার্কেটিং ও প্রোমোশনাল প্রিন্টিং', 'Flyer, Leaflet, Poster, Brochure, Promotional Materials', 'ফ্লায়ার, লিফলেট, পোস্টার, ব্রোশিউর ও প্রোমোশনাল সামগ্রী', 2, 1),
  ('election-printing', 'Election Printing', 'নির্বাচনী প্রিন্টিং', 'Election Poster, Election Handbill, Voter Slip, Campaign Materials', 'নির্বাচনী পোস্টার, হ্যান্ডবিল, ভোটার স্লিপ ও প্রচারণা সামগ্রী', 3, 1),
  ('publication-printing', 'Publication Printing', 'প্রকাশনা প্রিন্টিং', 'Book, Magazine, Calendar, Notebook, Diary', 'বই, ম্যাগাজিন, ক্যালেন্ডার, নোটবুক ও ডায়েরি', 4, 1),
  ('packaging-printing', 'Packaging Printing', 'প্যাকেজিং প্রিন্টিং', 'Shopping Bag, Product Box, Label, Sticker, Packaging Materials', 'শপিং ব্যাগ, প্রোডাক্ট বক্স, লেবেল, স্টিকার ও প্যাকেজিং উপকরণ', 5, 1),
  ('customized-gifts', 'Customized Gifts', 'কাস্টমাইজড গিফট', 'Mug, T-Shirt, Photo Frame, Customized Gift Items', 'মগ, টি-শার্ট, ফটো ফ্রেম ও কাস্টমাইজড গিফট আইটেম', 6, 1),
  ('outdoor-printing', 'Outdoor Printing', 'আউটডোর প্রিন্টিং', 'Banner, Signboard, Large Format Printing, Outdoor Sticker', 'ব্যানার, সাইনবোর্ড, লার্জ ফরম্যাট প্রিন্টিং ও আউটডোর স্টিকার', 7, 1),
  ('general-printing', 'General Printing', 'সাধারণ প্রিন্টিং', 'Color Document Printing, Black & White Printing, Document Photocopy, Custom Printing', 'রঙিন ডকুমেন্ট প্রিন্টিং, সাদা-কালো প্রিন্টিং, ফটোকপি ও অন্যান্য কাস্টম প্রিন্ট', 8, 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  sort_order = VALUES(sort_order);

INSERT INTO inventory_categories (code, name_en, name_bn) VALUES
  ('paper', 'Paper', 'কাগজ'),
  ('ink', 'Ink', 'কালি'),
  ('toner', 'Toner', 'টোনার'),
  ('plates', 'Plates', 'প্লেট'),
  ('lamination_materials', 'Lamination Materials', 'ল্যামিনেশন উপকরণ'),
  ('binding_materials', 'Binding Materials', 'বাঁধাই উপকরণ'),
  ('packaging_materials', 'Packaging Materials', 'প্যাকেজিং উপকরণ'),
  ('other_consumables', 'Other Consumables', 'অন্যান্য উপকরণ')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn);

INSERT INTO measurement_units (unit_code, name_en, name_bn, symbol) VALUES
  ('pcs', 'Piece', 'পিস', 'pcs'),
  ('sheet', 'Sheet', 'শিট', 'sheet'),
  ('ream', 'Ream', 'রিম', 'ream'),
  ('pkt', 'Packet', 'প্যাকেট', 'pkt'),
  ('box', 'Box', 'বক্স', 'box'),
  ('kg', 'Kilogram', 'কেজি', 'kg'),
  ('g', 'Gram', 'গ্রাম', 'g'),
  ('ltr', 'Liter', 'লিটার', 'L'),
  ('sqft', 'Square Foot', 'বর্গফুট', 'sq.ft'),
  ('sqin', 'Square Inch', 'বর্গইঞ্চি', 'sq.in'),
  ('roll', 'Roll', 'রোল', 'roll'),
  ('set', 'Set', 'সেট', 'set')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  symbol = VALUES(symbol);

INSERT INTO warehouses (code, name, location, is_default, is_active) VALUES
  ('MAIN', 'Main Press Store', 'Laksam Bypass, Cumilla, Bangladesh', 1, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  location = VALUES(location);

INSERT INTO payment_methods (method_key, name_en, name_bn, method_type, requires_manual_verification, is_active, sort_order) VALUES
  ('cash', 'Cash', 'নগদ', 'cash', 1, 1, 1),
  ('bank_transfer', 'Bank Transfer', 'ব্যাংক ট্রান্সফার', 'bank_transfer', 1, 1, 2),
  ('bkash', 'bKash', 'বিকাশ', 'mobile_wallet', 1, 1, 3),
  ('nagad', 'Nagad', 'নগদ (মোবাইল)', 'mobile_wallet', 1, 1, 4),
  ('rocket', 'Rocket', 'রকেট', 'mobile_wallet', 1, 1, 5)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  method_type = VALUES(method_type),
  sort_order = VALUES(sort_order);

INSERT INTO delivery_methods (code, name_en, name_bn, method_type, is_active) VALUES
  ('store_pickup', 'Press Counter Pickup', 'অফিস থেকে সংগ্রহ', 'store_pickup', 1),
  ('in_house_rider', 'In-House Delivery', 'নিজস্ব ডেলিভারি', 'in_house_rider', 1),
  ('courier', 'Courier Service', 'কুরিয়ার সার্ভিস', 'courier', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  method_type = VALUES(method_type);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0003', '0003_catalog_units_and_payments.sql', 'e9a89a63dfd7bd7cb093005430ad35f46509c3a75945c3b5a19058da26407934', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0004_chart_of_accounts_and_settings.sql (SHA-256: f22760dab7a6b7d38288ed77ec1062e4085813bfe73319a95b3e74ecbef93ec5)
-- 0004_chart_of_accounts_and_settings.sql
-- Essential Baseline Seeder: Proposed Configurable Chart of Accounts, Expense Categories, Localization, Currency, Sequences & Settings
-- Note: Account codes and expense categories are configurable proposed baseline defaults with 0.00 balances.

INSERT INTO account_types (type_key, name_en, name_bn, normal_balance) VALUES
  ('asset', 'Asset', 'সম্পদ', 'debit'),
  ('liability', 'Liability', 'দায়', 'credit'),
  ('equity', 'Equity', 'মূলধন', 'credit'),
  ('income', 'Income', 'আয়', 'credit'),
  ('expense', 'Expense', 'ব্যয়', 'debit')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  normal_balance = VALUES(normal_balance);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'AST_CURR', 'Current Assets', 'চলতি সম্পদ' FROM account_types WHERE type_key = 'asset'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'LIA_CURR', 'Current Liabilities', 'চলতি দায়' FROM account_types WHERE type_key = 'liability'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'EQT_OWN', 'Owner Equity', 'মালিকানা মূলধন' FROM account_types WHERE type_key = 'equity'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'INC_OP', 'Operating Revenue', 'পরিচালন আয়' FROM account_types WHERE type_key = 'income'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'EXP_OP', 'Operating & Direct Expenses', 'পরিচালন ও প্রত্যক্ষ ব্যয়' FROM account_types WHERE type_key = 'expense'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1010', 'Cash in Hand', 'হাতে নগদ', 'cash', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1020', 'Bank Account', 'ব্যাংক হিসাব', 'bank', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1100', 'Accounts Receivable (Customers)', 'কাস্টমার প্রাপ্য হিসাব', 'receivable', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1200', 'Inventory Asset', 'ইনভেন্টরি সম্পদ', 'inventory', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '2010', 'Accounts Payable (Suppliers)', 'সাপ্লায়ার প্রদেয় হিসাব', 'payable', 1 FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '2020', 'Customer Advances & Deposits', 'কাস্টমার অগ্রিম জমা', 'general', 1 FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '3010', 'Owner Capital', 'মালিকের মূলধন', 'equity', 1 FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '4010', 'Printing Sales Revenue', 'প্রিন্টিং বিক্রয় আয়', 'revenue', 1 FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '5010', 'Direct Paper & Print Cost', 'প্রত্যক্ষ কাগজ ও প্রিন্ট ব্যয়', 'cogs', 1 FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '5100', 'General Operating Expenses', 'সাধারণ পরিচালন ব্যয়', 'expense', 1 FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'paper_purchase', 'Paper Purchase', 'কাগজ ক্রয়', id FROM accounts WHERE account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'ink_purchase', 'Ink Purchase', 'কালি ক্রয়', id FROM accounts WHERE account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'electricity', 'Electricity', 'বিদ্যুৎ বিল', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'employee_salary', 'Employee Salary', 'কর্মচারী বেতন', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'rent', 'Rent', 'ভাড়া', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'machine_maintenance', 'Machine Maintenance', 'মেশিন মেরামত ও রক্ষণাবেক্ষণ', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'transportation', 'Transportation', 'পরিবহন খরচ', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'packaging', 'Packaging', 'প্যাকেজিং খরচ', id FROM accounts WHERE account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'other_expenses', 'Other Expenses', 'অন্যান্য ব্যয়', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO localization_settings (language_code, language_name, native_name, is_default, is_active) VALUES
  ('en', 'English', 'English', 1, 1),
  ('bn', 'Bengali', 'বাংলা', 0, 1)
ON DUPLICATE KEY UPDATE language_name = VALUES(language_name), native_name = VALUES(native_name);

INSERT INTO currency_settings (currency_code, currency_name, symbol, decimal_places, is_default) VALUES
  ('BDT', 'Bangladeshi Taka', '৳', 2, 1)
ON DUPLICATE KEY UPDATE currency_name = VALUES(currency_name), symbol = VALUES(symbol);

INSERT INTO invoice_settings (id, invoice_prefix, footer_note_en, footer_note_bn, show_business_logo, default_due_days) VALUES
  (1, 'INV-', 'Thank you for printing with ColorLab Printers.', 'ColorLab Printers-এর সাথে থাকার জন্য ধন্যবাদ।', 1, 0)
ON DUPLICATE KEY UPDATE invoice_prefix = VALUES(invoice_prefix);

INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('order', 'ORD-', 2026, 0, 6),
  ('quote', 'QT-', 2026, 0, 6),
  ('invoice', 'INV-', 2026, 0, 6),
  ('job_card', 'JOB-', 2026, 0, 6),
  ('purchase_order', 'PO-', 2026, 0, 6),
  ('goods_receipt', 'GRN-', 2026, 0, 6),
  ('journal_entry', 'JE-', 2026, 0, 6),
  ('payment', 'PAY-', 2026, 0, 6),
  ('shipment', 'SHP-', 2026, 0, 6),
  ('stock_movement', 'STK-', 2026, 0, 6),
  ('expense', 'EXP-', 2026, 0, 6),
  ('income', 'INC-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

INSERT INTO feature_flags (flag_key, is_enabled, description) VALUES
  ('guest_checkout_enabled', 0, 'Allow guest checkout when explicitly enabled by administrator'),
  ('public_registration_enabled', 1, 'Allow customer self-registration on public storefront'),
  ('manual_quote_requests_enabled', 1, 'Allow customers to submit custom quotation requests')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('business', 'business_name', 'ColorLab Printers', 'string', 1),
  ('business', 'website_title', 'ColorLab Printers', 'string', 1),
  ('business', 'business_address', 'Laksam Bypass, Cumilla, Bangladesh', 'string', 1),
  ('business', 'business_phone', '01575820538', 'string', 1),
  ('business', 'business_website', 'https://colorlabprinters.com', 'string', 1),
  ('localization', 'default_language', 'en', 'string', 1),
  ('localization', 'default_currency', 'BDT', 'string', 1),
  ('localization', 'currency_symbol', '৳', 'string', 1),
  ('localization', 'default_timezone', 'Asia/Dhaka', 'string', 1),
  ('localization', 'storage_timezone', 'UTC', 'string', 0)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

INSERT INTO system_info (info_key, info_value) VALUES
  ('app_name', 'ColorLab Printers'),
  ('schema_version', '0017'),
  ('blueprint_phase', 'Phase 02')
ON DUPLICATE KEY UPDATE info_value = VALUES(info_value);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0004', '0004_chart_of_accounts_and_settings.sql', 'f22760dab7a6b7d38288ed77ec1062e4085813bfe73319a95b3e74ecbef93ec5', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0005_granular_permissions.sql (SHA-256: d3d5bf035a2b4f592255bebfe09944b9d1b1a05b4c83125b0870b4860689783f)
-- 0005_granular_permissions.sql
-- Phase 03: Granular Action-Level RBAC Permissions across all 18 Modules & 11 Roles
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE)

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Module 01: Authentication
  ('auth.manage_sessions', 'authentication', 'Manage Own Sessions', 'নিজস্ব সেশন পরিচালনা', 'View and revoke personal active sessions'),
  ('auth.revoke_user_sessions', 'authentication', 'Revoke User Sessions', 'ব্যবহারকারীর সেশন বাতিল', 'Force logout sessions of other users'),

  -- Module 02: User Management
  ('users.view', 'user_management', 'View Users & Staff', 'ব্যবহারকারী ও স্টাফ দেখা', 'View user directory, staff profiles, and account statuses'),
  ('users.create', 'user_management', 'Create Staff Accounts', 'স্টাফ অ্যাকাউন্ট তৈরি', 'Create staff accounts and issue setup invitations'),
  ('users.update', 'user_management', 'Update User Profiles', 'ব্যবহারকারীর তথ্য হালনাগাদ', 'Edit staff details and profile information'),
  ('users.manage_status', 'user_management', 'Suspend & Activate Users', 'ব্যবহারকারী সক্রিয়/স্থগিত করা', 'Activate, suspend, or unlock user accounts'),
  ('users.assign_roles', 'user_management', 'Assign User Roles', 'রোল নির্ধারণ', 'Assign and remove roles on user accounts'),
  ('roles.view', 'user_management', 'View Roles & Permissions', 'রোল ও পারমিশন দেখা', 'Inspect RBAC roles and permission mappings'),
  ('roles.manage', 'user_management', 'Manage Role Permissions', 'রোল পারমিশন পরিচালনা', 'Update permission assignments for non-protected roles'),

  -- Module 03: Customer Management
  ('customers.view', 'customer_management', 'View Customers', 'কাস্টমার দেখা', 'View customer profiles, groups, and addresses'),
  ('customers.create', 'customer_management', 'Create Customers', 'কাস্টমার তৈরি', 'Create individual and business customer accounts'),
  ('customers.update', 'customer_management', 'Update Customers', 'কাস্টমার হালনাগাদ', 'Edit customer profiles, notes, and addresses'),
  ('customers.export', 'customer_management', 'Export Customers', 'কাস্টমার এক্সপোর্ট', 'Export customer records'),

  -- Module 04: Product Management
  ('products.view', 'product_management', 'View Catalog & Products', 'ক্যাটালগ ও পণ্য দেখা', 'View print categories, products, and specifications'),
  ('products.create', 'product_management', 'Create Products & Categories', 'পণ্য ও ক্যাটাগরি তৈরি', 'Create new categories and products'),
  ('products.update', 'product_management', 'Update Products & Categories', 'পণ্য ও ক্যাটাগরি হালনাগাদ', 'Modify existing categories and products'),
  ('products.delete', 'product_management', 'Archive/Delete Products', 'পণ্য আর্কাইভ/মুছুন', 'Archive or remove unused products'),

  -- Module 05: Pricing Engine
  ('pricing.view', 'pricing_engine', 'View Pricing Rules', 'প্রাইসিং নিয়ম দেখা', 'View paper, machine, finishing, and tier pricing rules'),
  ('pricing.manage', 'pricing_engine', 'Manage Pricing Rules', 'প্রাইসিং নিয়ম পরিচালনা', 'Create, update, and activate printing pricing formulas'),

  -- Module 06: Shopping Cart
  ('cart.use', 'shopping_cart', 'Use Shopping Cart', 'শপিং কার্ট ব্যবহার', 'Add, edit, and clear items in personal cart'),

  -- Module 07: E-Commerce Orders
  ('orders.view_own', 'ecommerce_orders', 'View Own Orders', 'নিজস্ব অর্ডার দেখা', 'View personal orders, status timeline, and invoices'),
  ('orders.view_all', 'ecommerce_orders', 'View All Orders & Quotes', 'সব অর্ডার ও কোটেশন দেখা', 'View all customer orders and quotations'),
  ('orders.create', 'ecommerce_orders', 'Create Orders & Quotes', 'অর্ডার ও কোটেশন তৈরি', 'Place new orders or create staff quotations'),
  ('orders.update', 'ecommerce_orders', 'Update Order Details', 'অর্ডার তথ্য হালনাগাদ', 'Update order items, specifications, and assignments'),
  ('orders.approve', 'ecommerce_orders', 'Approve Quotations & Orders', 'কোটেশন ও অর্ডার অনুমোদন', 'Approve quotations and confirm production readiness'),
  ('orders.cancel', 'ecommerce_orders', 'Cancel Orders', 'অর্ডার বাতিল', 'Cancel eligible orders with audit reason'),

  -- Module 08: Artwork Management
  ('artwork.upload_own', 'artwork_management', 'Upload & Approve Own Artwork', 'আর্টওয়ার্ক আপলোড ও অনুমোদন', 'Upload design files and approve proofs for own orders'),
  ('artwork.view_assigned', 'artwork_management', 'View Assigned Artwork', 'নির্ধারিত আর্টওয়ার্ক দেখা', 'Access artwork files for assigned orders'),
  ('artwork.review', 'artwork_management', 'Review & Revise Artwork', 'আর্টওয়ার্ক রিভিউ ও রিভিশন', 'Review artwork, request revisions, and submit proofs'),
  ('artwork.approve', 'artwork_management', 'Approve Production Artwork', 'প্রোডাকশন আর্টওয়ার্ক অনুমোদন', 'Mark customer artwork print-ready'),

  -- Module 09: Payment Management
  ('payments.view_own', 'payment_management', 'View Own Payments', 'নিজস্ব পেমেন্ট দেখা', 'View personal payment records and receipts'),
  ('payments.view_all', 'payment_management', 'View All Payments', 'সব পেমেন্ট দেখা', 'View customer payments and due balances'),
  ('payments.create', 'payment_management', 'Record Payments', 'পেমেন্ট এন্ট্রি', 'Record cash, bank, bKash, or Nagad payments'),
  ('payments.verify', 'payment_management', 'Verify Payments', 'পেমেন্ট যাচাই', 'Verify bank/mobile payment references'),
  ('payments.refund', 'payment_management', 'Process Refunds', 'রিফান্ড প্রক্রিয়া', 'Approve and record customer refunds'),

  -- Module 10: Production Management
  ('production.view', 'production_management', 'View Production Jobs', 'প্রোডাকশন জব দেখা', 'View job cards and production schedules'),
  ('production.create', 'production_management', 'Create Job Cards', 'জব কার্ড তৈরি', 'Generate job cards for confirmed orders'),
  ('production.assign', 'production_management', 'Assign Production Tasks', 'প্রোডাকশন কাজ বরাদ্দ', 'Assign tasks to production staff and machines'),
  ('production.update_task', 'production_management', 'Update Production Stages', 'প্রোডাকশন ধাপ হালনাগাদ', 'Update assigned task progress and wastage'),
  ('production.approve', 'production_management', 'Approve QC & Completion', 'মান নিয়ন্ত্রণ ও সমাপ্তি অনুমোদন', 'Approve final quality check and production completion'),

  -- Module 11: Inventory Management
  ('inventory.view', 'inventory_management', 'View Inventory Stock', 'ইনভেন্টরি স্টক দেখা', 'Inspect paper, ink, plate, and finishing stock levels'),
  ('inventory.manage', 'inventory_management', 'Manage Inventory & Adjustments', 'ইনভেন্টরি ও সমন্বয় পরিচালনা', 'Create inventory items and record stock adjustments'),
  ('inventory.export', 'inventory_management', 'Export Inventory Reports', 'ইনভেন্টরি এক্সপোর্ট', 'Export stock valuation and movement logs'),

  -- Module 12: Supplier Management
  ('suppliers.view', 'supplier_management', 'View Suppliers', 'সাপ্লায়ার দেখা', 'View supplier profiles and payables'),
  ('suppliers.manage', 'supplier_management', 'Manage Suppliers', 'সাপ্লায়ার পরিচালনা', 'Create and update supplier accounts'),

  -- Module 13: Purchase Management
  ('purchases.view', 'purchase_management', 'View Purchases', 'ক্রয় আদেশ দেখা', 'View purchase orders and supplier invoices'),
  ('purchases.create', 'purchase_management', 'Create Purchase Orders', 'ক্রয় আদেশ তৈরি', 'Create purchase orders and receive stock'),
  ('purchases.approve', 'purchase_management', 'Approve Purchase Orders', 'ক্রয় আদেশ অনুমোদন', 'Approve purchase orders and returns'),

  -- Module 14: Accounting
  ('accounting.view', 'accounting', 'View Accounts & Ledgers', 'হিসাব ও লেজার দেখা', 'Inspect chart of accounts, trial balance, and ledgers'),
  ('accounting.post', 'accounting', 'Post Journal & Expense Entries', 'জার্নাল ও খরচ পোস্টিং', 'Post income, expenses, and journal entries'),
  ('accounting.reverse', 'accounting', 'Reverse Posted Entries', 'পোস্ট করা এন্ট্রি রিভার্স', 'Post authorized accounting reversal entries'),

  -- Module 15: Delivery Management
  ('delivery.view_assigned', 'delivery_management', 'View Assigned Shipments', 'নির্ধারিত ডেলিভারি দেখা', 'View assigned deliveries and recipient details'),
  ('delivery.view_all', 'delivery_management', 'View All Shipments', 'সব ডেলিভারি দেখা', 'View all shipments and delivery zones'),
  ('delivery.assign', 'delivery_management', 'Assign Delivery Staff', 'ডেলিভারি কর্মী নির্ধারণ', 'Create shipments and assign delivery riders'),
  ('delivery.update_status', 'delivery_management', 'Update Delivery Status', 'ডেলিভারি অবস্থা হালনাগাদ', 'Update dispatch, transit, and proof of delivery'),

  -- Module 16: Notification Management
  ('notifications.view', 'notification_management', 'View Notifications', 'নোটিফিকেশন দেখা', 'Read personal notifications and mark as read'),
  ('notifications.manage', 'notification_management', 'Manage Notification Rules', 'নোটিফিকেশন নিয়ম পরিচালনা', 'Configure templates and resend notifications'),

  -- Module 17: Reports
  ('reports.view_operational', 'reports', 'View Operational Reports', 'অপারেশনাল রিপোর্ট দেখা', 'Access sales, order, production, and stock reports'),
  ('reports.view_financial', 'reports', 'View Financial Reports', 'আর্থিক রিপোর্ট দেখা', 'Access P&L, cash flow, receivables, and payables'),
  ('reports.export', 'reports', 'Export Reports', 'রিপোর্ট এক্সপোর্ট', 'Export reports in PDF, Excel, or CSV'),

  -- Module 18: System Settings
  ('settings.view', 'system_settings', 'View System Settings', 'সিস্টেম সেটিংস দেখা', 'View localization, company, and tax settings'),
  ('settings.manage', 'system_settings', 'Manage System Settings', 'সিস্টেম সেটিংস পরিচালনা', 'Modify company, currency, SMTP, and security settings'),
  ('audit.view', 'system_settings', 'View Security & Audit Logs', 'নিরাপত্তা ও অডিট লগ দেখা', 'Inspect system, user activity, and security event logs'),
  ('audit.export', 'system_settings', 'Export Audit Logs', 'অডিট লগ এক্সপোর্ট', 'Export audit logs for compliance')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Ensure legacy permissions from seed 0001 also have Bengali titles
UPDATE permissions SET name_bn = 'ব্যবহারকারী পরিচালনা' WHERE permission_key = 'users.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'কাস্টমার পরিচালনা' WHERE permission_key = 'customers.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'ক্যাটালগ পরিচালনা' WHERE permission_key = 'products.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'অর্ডার পরিচালনা' WHERE permission_key = 'orders.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'পেমেন্ট পরিচালনা' WHERE permission_key = 'payments.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'প্রোডাকশন পরিচালনা' WHERE permission_key = 'production.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'ক্রয় পরিচালনা' WHERE permission_key = 'purchases.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'হিসাব পরিচালনা' WHERE permission_key = 'accounting.manage' AND name_bn IS NULL;
UPDATE permissions SET name_bn = 'ডেলিভারি পরিচালনা' WHERE permission_key = 'delivery.manage' AND name_bn IS NULL;

-- Super Admin receives every permission in the catalog
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin least-privilege operational leadership
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'auth.revoke_user_sessions',
  'users.view', 'users.create', 'users.update', 'users.manage_status', 'users.assign_roles', 'roles.view',
  'customers.view', 'customers.create', 'customers.update', 'customers.export',
  'products.view', 'products.create', 'products.update', 'products.delete',
  'pricing.view', 'pricing.manage',
  'orders.view_all', 'orders.create', 'orders.update', 'orders.approve', 'orders.cancel',
  'artwork.view_assigned', 'artwork.review', 'artwork.approve',
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.refund',
  'production.view', 'production.create', 'production.assign', 'production.approve',
  'inventory.view', 'inventory.manage', 'inventory.export',
  'suppliers.view', 'suppliers.manage',
  'purchases.view', 'purchases.create', 'purchases.approve',
  'accounting.view',
  'delivery.view_all', 'delivery.assign', 'delivery.update_status',
  'notifications.view', 'notifications.manage',
  'reports.view_operational', 'reports.export',
  'settings.view', 'audit.view'
) WHERE r.role_key = 'admin';

-- Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'users.view', 'roles.view',
  'customers.view', 'customers.update',
  'products.view', 'pricing.view',
  'orders.view_all', 'orders.update', 'orders.approve',
  'artwork.view_assigned',
  'payments.view_all',
  'production.view', 'production.assign', 'production.approve',
  'inventory.view', 'suppliers.view', 'purchases.view', 'purchases.approve',
  'delivery.view_all', 'delivery.assign',
  'notifications.view', 'reports.view_operational', 'reports.export'
) WHERE r.role_key = 'manager';

-- Sales Executive
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'customers.view', 'customers.create', 'customers.update',
  'products.view', 'pricing.view',
  'orders.view_all', 'orders.create', 'orders.update',
  'payments.view_all', 'payments.create',
  'delivery.view_all', 'notifications.view'
) WHERE r.role_key = 'sales_executive';

-- Designer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'artwork.view_assigned', 'artwork.review', 'artwork.approve',
  'notifications.view'
) WHERE r.role_key = 'designer';

-- Production Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'orders.view_all',
  'production.view', 'production.create', 'production.assign', 'production.update_task', 'production.approve',
  'inventory.view', 'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'production_manager';

-- Production Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'production.view', 'production.update_task', 'notifications.view'
) WHERE r.role_key = 'production_staff';

-- Inventory Manager
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'inventory.view', 'inventory.manage', 'inventory.export',
  'suppliers.view', 'suppliers.manage',
  'purchases.view', 'purchases.create', 'purchases.approve',
  'notifications.view', 'reports.view_operational'
) WHERE r.role_key = 'inventory_manager';

-- Accountant
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions',
  'customers.view', 'orders.view_all',
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.refund',
  'suppliers.view', 'purchases.view',
  'accounting.view', 'accounting.post', 'accounting.reverse',
  'reports.view_financial', 'reports.export',
  'notifications.view', 'audit.view'
) WHERE r.role_key = 'accountant';

-- Delivery Staff
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'delivery.view_assigned', 'delivery.update_status', 'notifications.view'
) WHERE r.role_key = 'delivery_staff';

-- Customer
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'auth.manage_sessions', 'products.view', 'cart.use',
  'orders.view_own', 'orders.create', 'artwork.upload_own',
  'payments.view_own', 'notifications.view'
) WHERE r.role_key = 'customer';
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0005', '0005_granular_permissions.sql', 'd3d5bf035a2b4f592255bebfe09944b9d1b1a05b4c83125b0870b4860689783f', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';
