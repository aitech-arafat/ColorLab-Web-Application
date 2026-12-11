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

-- >>> MIGRATION: 0019_product_category_management.sql (SHA-256: b5fde5393f136206a0c9b30b63c36bae997d137485953cad62137e1de27d982d)
-- 0019_product_category_management.sql
-- Phase 05: Complete Printing Product & Category Management Extensions
-- Preserves all Phase 02-04 tables and introduces hierarchical category metadata,
-- printing commercial/operational/SEO fields, conditional option rules, reusable spec definitions,
-- quantity presets, material links, and persistent cPanel media asset registry.

ALTER TABLE categories
  ADD COLUMN image_path VARCHAR(500) NULL AFTER description_bn,
  ADD COLUMN icon_name VARCHAR(64) NULL AFTER image_path,
  ADD COLUMN is_featured TINYINT(1) NOT NULL DEFAULT 0 AFTER sort_order,
  ADD COLUMN show_in_nav TINYINT(1) NOT NULL DEFAULT 1 AFTER is_featured,
  ADD COLUMN show_in_home TINYINT(1) NOT NULL DEFAULT 1 AFTER show_in_nav,
  ADD COLUMN seo_title VARCHAR(180) NULL AFTER is_active,
  ADD COLUMN seo_description VARCHAR(320) NULL AFTER seo_title,
  ADD KEY idx_categories_home_nav (is_active, show_in_home, show_in_nav, sort_order);

ALTER TABLE products
  ADD COLUMN subcategory_id BIGINT UNSIGNED NULL AFTER category_id,
  ADD COLUMN product_type ENUM('standard_print', 'custom_print', 'packaging', 'publication', 'large_format', 'merchandise', 'document') NOT NULL DEFAULT 'standard_print' AFTER slug,
  ADD COLUMN tags_json JSON NULL AFTER product_type,
  ADD COLUMN display_order INT NOT NULL DEFAULT 0 AFTER is_featured,
  ADD COLUMN maximum_quantity INT UNSIGNED NULL AFTER minimum_quantity,
  ADD COLUMN quantity_increment INT UNSIGNED NOT NULL DEFAULT 1 AFTER maximum_quantity,
  ADD COLUMN unit_id BIGINT UNSIGNED NULL AFTER quantity_increment,
  ADD COLUMN base_price DECIMAL(12,2) NULL AFTER pricing_mode,
  ADD COLUMN tax_rate_id BIGINT UNSIGNED NULL AFTER base_price,
  ADD COLUMN is_discount_eligible TINYINT(1) NOT NULL DEFAULT 1 AFTER tax_rate_id,
  ADD COLUMN design_service_available TINYINT(1) NOT NULL DEFAULT 1 AFTER requires_artwork,
  ADD COLUMN is_urgent_eligible TINYINT(1) NOT NULL DEFAULT 0 AFTER design_service_available,
  ADD COLUMN estimated_production_hours SMALLINT UNSIGNED NULL AFTER is_urgent_eligible,
  ADD COLUMN estimated_delivery_text_en VARCHAR(180) NULL AFTER estimated_production_hours,
  ADD COLUMN estimated_delivery_text_bn VARCHAR(180) NULL AFTER estimated_delivery_text_en,
  ADD COLUMN default_machine_id BIGINT UNSIGNED NULL AFTER estimated_delivery_text_bn,
  ADD COLUMN production_workflow_code VARCHAR(64) NULL AFTER default_machine_id,
  ADD COLUMN material_spec_notes VARCHAR(500) NULL AFTER production_workflow_code,
  ADD COLUMN artwork_spec_notes VARCHAR(500) NULL AFTER material_spec_notes,
  ADD COLUMN production_notes TEXT NULL AFTER artwork_spec_notes,
  ADD COLUMN internal_admin_notes TEXT NULL AFTER production_notes,
  ADD COLUMN canonical_url VARCHAR(300) NULL AFTER seo_keywords,
  ADD COLUMN social_image_path VARCHAR(500) NULL AFTER canonical_url,
  ADD COLUMN is_search_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER social_image_path,
  ADD COLUMN version INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_search_visible,
  ADD COLUMN published_at DATETIME NULL AFTER version,
  ADD KEY idx_products_subcategory (subcategory_id),
  ADD KEY idx_products_type_status (product_type, status),
  ADD KEY idx_products_display_order (status, display_order),
  ADD CONSTRAINT fk_products_subcategory FOREIGN KEY (subcategory_id) REFERENCES categories (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_products_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_products_tax_rate FOREIGN KEY (tax_rate_id) REFERENCES tax_rates (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_products_default_machine FOREIGN KEY (default_machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL;

ALTER TABLE product_images
  ADD COLUMN thumbnail_path VARCHAR(500) NULL AFTER image_path,
  ADD COLUMN mime_type VARCHAR(64) NULL AFTER thumbnail_path,
  ADD COLUMN file_size_bytes INT UNSIGNED NULL AFTER mime_type,
  ADD COLUMN width_px INT UNSIGNED NULL AFTER file_size_bytes,
  ADD COLUMN height_px INT UNSIGNED NULL AFTER width_px,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at;

ALTER TABLE product_options
  MODIFY COLUMN input_type ENUM('select', 'radio', 'checkbox', 'dimension', 'number', 'text', 'quantity', 'color') NOT NULL DEFAULT 'select',
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER is_required,
  ADD COLUMN is_customer_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active,
  ADD COLUMN is_internal_only TINYINT(1) NOT NULL DEFAULT 0 AFTER is_customer_visible,
  ADD COLUMN default_value VARCHAR(120) NULL AFTER is_internal_only,
  ADD COLUMN min_value DECIMAL(12,3) NULL AFTER default_value,
  ADD COLUMN max_value DECIMAL(12,3) NULL AFTER min_value,
  ADD COLUMN help_text_en VARCHAR(300) NULL AFTER max_value,
  ADD COLUMN help_text_bn VARCHAR(300) NULL AFTER help_text_en,
  ADD COLUMN validation_rules_json JSON NULL AFTER help_text_bn;

ALTER TABLE option_values
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER is_default,
  ADD COLUMN pricing_factor_code VARCHAR(64) NULL AFTER is_active,
  ADD COLUMN paper_type_id BIGINT UNSIGNED NULL AFTER pricing_factor_code,
  ADD COLUMN finishing_option_id BIGINT UNSIGNED NULL AFTER paper_type_id,
  ADD COLUMN metadata_json JSON NULL AFTER finishing_option_id,
  ADD CONSTRAINT fk_opt_val_paper_type FOREIGN KEY (paper_type_id) REFERENCES paper_types (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_opt_val_finishing FOREIGN KEY (finishing_option_id) REFERENCES finishing_options (id) ON DELETE SET NULL;

ALTER TABLE product_variants
  ADD COLUMN combination_hash CHAR(64) NULL AFTER attributes_json,
  ADD COLUMN image_id BIGINT UNSIGNED NULL AFTER combination_hash,
  ADD COLUMN minimum_quantity INT UNSIGNED NULL AFTER image_id,
  ADD COLUMN config_json JSON NULL AFTER minimum_quantity,
  ADD COLUMN pricing_reference_code VARCHAR(64) NULL AFTER config_json,
  ADD COLUMN inventory_item_id BIGINT UNSIGNED NULL AFTER pricing_reference_code,
  ADD COLUMN status ENUM('active', 'inactive', 'archived') NOT NULL DEFAULT 'active' AFTER is_active,
  ADD UNIQUE KEY uq_prod_variant_combo (product_id, combination_hash),
  ADD CONSTRAINT fk_prod_variant_image FOREIGN KEY (image_id) REFERENCES product_images (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_variant_inv FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE SET NULL;

ALTER TABLE product_specifications
  ADD COLUMN spec_group ENUM('dimensions', 'paper_material', 'printing', 'finishing', 'artwork', 'packaging', 'general') NOT NULL DEFAULT 'general' AFTER product_id,
  ADD COLUMN unit_id BIGINT UNSIGNED NULL AFTER spec_value_bn,
  ADD COLUMN is_customer_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER unit_id,
  ADD UNIQUE KEY uq_prod_spec_key (product_id, spec_key),
  ADD CONSTRAINT fk_prod_spec_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS product_specification_templates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  spec_key VARCHAR(64) NOT NULL,
  spec_group ENUM('dimensions', 'paper_material', 'printing', 'finishing', 'artwork', 'packaging', 'general') NOT NULL DEFAULT 'general',
  label_en VARCHAR(120) NOT NULL,
  label_bn VARCHAR(120) NOT NULL,
  placeholder_en VARCHAR(180) NULL,
  placeholder_bn VARCHAR(180) NULL,
  unit_id BIGINT UNSIGNED NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_spec_tpl_key (spec_key),
  CONSTRAINT fk_spec_tpl_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_option_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  source_option_code VARCHAR(64) NOT NULL,
  operator ENUM('equals', 'not_equals', 'in') NOT NULL DEFAULT 'equals',
  trigger_values_json JSON NOT NULL,
  target_option_code VARCHAR(64) NOT NULL,
  rule_action ENUM('show', 'hide', 'require', 'restrict_values', 'exclude_values') NOT NULL,
  allowed_values_json JSON NULL,
  error_message_en VARCHAR(255) NULL,
  error_message_bn VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_opt_rules_product (product_id, is_active, sort_order),
  CONSTRAINT fk_opt_rules_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_material_links (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  paper_type_id BIGINT UNSIGNED NULL,
  finishing_option_id BIGINT UNSIGNED NULL,
  machine_id BIGINT UNSIGNED NULL,
  supported_gsm_json JSON NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_mat_links_prod (product_id),
  CONSTRAINT fk_prod_mat_link_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_mat_link_paper FOREIGN KEY (paper_type_id) REFERENCES paper_types (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_mat_link_finish FOREIGN KEY (finishing_option_id) REFERENCES finishing_options (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_mat_link_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_quantity_presets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  quantity_value INT UNSIGNED NOT NULL,
  label_en VARCHAR(100) NULL,
  label_bn VARCHAR(100) NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prod_qty_preset (product_id, quantity_value),
  KEY idx_prod_qty_sort (product_id, is_active, sort_order),
  CONSTRAINT fk_prod_qty_preset_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_assets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  storage_scope ENUM('products', 'categories', 'thumbnails') NOT NULL,
  file_name VARCHAR(160) NOT NULL,
  relative_path VARCHAR(500) NOT NULL,
  thumbnail_relative_path VARCHAR(500) NULL,
  mime_type VARCHAR(64) NOT NULL,
  file_size_bytes INT UNSIGNED NOT NULL,
  width_px INT UNSIGNED NOT NULL,
  height_px INT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  entity_type VARCHAR(48) NULL,
  entity_id BIGINT UNSIGNED NULL,
  is_orphaned TINYINT(1) NOT NULL DEFAULT 0,
  uploaded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_media_relative_path (relative_path),
  KEY idx_media_entity (entity_type, entity_id),
  KEY idx_media_orphan (is_orphaned, deleted_at),
  CONSTRAINT fk_media_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0019', '0019_product_category_management.sql', 'b5fde5393f136206a0c9b30b63c36bae997d137485953cad62137e1de27d982d', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0020_dynamic_pricing_engine.sql (SHA-256: b802c564e29536a4f5968d676bdeaa0fda4b6fbe6966120994ff3533862215de)
-- 0020_dynamic_pricing_engine.sql
-- Phase 06: Dynamic Printing Pricing Engine Schema Extensions, Cost Rules & Pricing Snapshots
-- Preserves all Phase 01-05 tables and cleanly extends pricing, imposition, rate versioning, and snapshots.

ALTER TABLE paper_rates
  ADD COLUMN sheet_unit ENUM('inch', 'cm', 'mm') NOT NULL DEFAULT 'inch' AFTER sheet_height_inch,
  ADD COLUMN purchase_unit ENUM('sheet', 'ream', 'kg', 'pack') NOT NULL DEFAULT 'sheet' AFTER sheet_unit,
  ADD COLUMN sheets_per_ream SMALLINT UNSIGNED NULL AFTER purchase_unit,
  ADD COLUMN conversion_factor DECIMAL(12,4) NOT NULL DEFAULT 1.0000 AFTER sheets_per_ream,
  ADD COLUMN purchase_rate DECIMAL(12,4) NULL AFTER conversion_factor,
  ADD COLUMN supplier_id BIGINT UNSIGNED NULL AFTER wastage_percent,
  ADD COLUMN effective_to DATETIME NULL AFTER effective_from,
  ADD COLUMN notes VARCHAR(500) NULL AFTER effective_to,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER notes,
  ADD KEY idx_paper_rates_effective (is_active, effective_from, effective_to),
  ADD CONSTRAINT fk_paper_rates_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_paper_rates_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE printing_machines
  ADD COLUMN printing_technology ENUM('offset', 'digital', 'large_format', 'screen', 'uv', 'sublimation', 'other') NOT NULL DEFAULT 'offset' AFTER machine_type,
  ADD COLUMN min_width_inch DECIMAL(8,3) NULL AFTER printing_technology,
  ADD COLUMN min_height_inch DECIMAL(8,3) NULL AFTER min_width_inch,
  ADD COLUMN supported_materials_json JSON NULL AFTER max_height_inch,
  ADD COLUMN min_gsm SMALLINT UNSIGNED NULL AFTER supported_materials_json,
  ADD COLUMN max_gsm SMALLINT UNSIGNED NULL AFTER min_gsm,
  ADD COLUMN supported_colors_json JSON NULL AFTER max_gsm,
  ADD COLUMN supported_sides_json JSON NULL AFTER supported_colors_json,
  ADD COLUMN minimum_run_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER plate_setup_cost,
  ADD COLUMN hourly_rate DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER minimum_run_charge,
  ADD COLUMN capacity_per_hour INT UNSIGNED NULL AFTER hourly_rate,
  ADD COLUMN wastage_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER capacity_per_hour,
  ADD COLUMN notes VARCHAR(500) NULL AFTER wastage_percent;

ALTER TABLE printing_rates
  ADD COLUMN printing_technology ENUM('offset', 'digital', 'large_format', 'screen', 'uv', 'sublimation', 'other') NOT NULL DEFAULT 'offset' AFTER machine_id,
  ADD COLUMN rate_basis ENUM('per_sheet', 'per_impression', 'per_side', 'per_color', 'per_page', 'per_unit', 'per_sqft', 'per_sqm', 'per_run', 'per_hour', 'flat_setup') NOT NULL DEFAULT 'per_impression' AFTER side_mode,
  ADD COLUMN material_type VARCHAR(80) NULL AFTER rate_basis,
  ADD COLUMN paper_type_id BIGINT UNSIGNED NULL AFTER material_type,
  ADD COLUMN min_gsm SMALLINT UNSIGNED NULL AFTER paper_type_id,
  ADD COLUMN max_gsm SMALLINT UNSIGNED NULL AFTER min_gsm,
  ADD COLUMN min_quantity INT UNSIGNED NOT NULL DEFAULT 1 AFTER max_gsm,
  ADD COLUMN max_quantity INT UNSIGNED NULL AFTER min_quantity,
  ADD COLUMN category_id BIGINT UNSIGNED NULL AFTER max_quantity,
  ADD COLUMN product_id BIGINT UNSIGNED NULL AFTER category_id,
  ADD COLUMN rate_amount DECIMAL(12,4) NOT NULL DEFAULT 0.0000 AFTER rate_per_impression,
  ADD COLUMN setup_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER labor_cost_per_batch,
  ADD COLUMN effective_from DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER setup_charge,
  ADD COLUMN effective_to DATETIME NULL AFTER effective_from,
  ADD COLUMN priority INT NOT NULL DEFAULT 100 AFTER effective_to,
  ADD COLUMN notes VARCHAR(500) NULL AFTER priority,
  ADD KEY idx_print_rates_scope (is_active, printing_technology, product_id, category_id, min_quantity),
  ADD CONSTRAINT fk_print_rates_paper_type FOREIGN KEY (paper_type_id) REFERENCES paper_types (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_print_rates_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_print_rates_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL;

ALTER TABLE finishing_rates
  MODIFY COLUMN charge_basis ENUM('per_unit', 'per_sheet', 'per_page', 'per_side', 'per_sqft', 'per_sqm', 'flat_batch', 'fixed_setup') NOT NULL DEFAULT 'per_unit',
  ADD COLUMN setup_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER minimum_charge,
  ADD COLUMN wastage_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER setup_charge,
  ADD COLUMN effective_from DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER is_active,
  ADD COLUMN effective_to DATETIME NULL AFTER effective_from,
  ADD COLUMN notes VARCHAR(500) NULL AFTER effective_to,
  ADD KEY idx_finishing_rates_effective (finishing_option_id, is_active, effective_from, effective_to);

ALTER TABLE pricing_rules
  MODIFY COLUMN product_id BIGINT UNSIGNED NULL,
  ADD COLUMN category_id BIGINT UNSIGNED NULL AFTER product_id,
  ADD COLUMN description TEXT NULL AFTER rule_name,
  ADD COLUMN pricing_method ENUM(
    'fixed',
    'per_unit',
    'quantity_based',
    'quantity_tier',
    'per_sheet',
    'per_page',
    'dimension_based',
    'area_based',
    'material_based',
    'paper_consumption',
    'printing_side_based',
    'color_based',
    'production_setup',
    'finishing_based',
    'manual_quote',
    'hybrid'
  ) NOT NULL DEFAULT 'hybrid' AFTER formula_type,
  ADD COLUMN selling_strategy ENUM('fixed_profit', 'markup_percent', 'gross_margin_percent') NOT NULL DEFAULT 'markup_percent' AFTER wastage_percent,
  ADD COLUMN fixed_profit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER profit_margin_percent,
  ADD COLUMN minimum_selling_price DECIMAL(12,2) NULL AFTER fixed_profit_amount,
  ADD COLUMN below_cost_protection TINYINT(1) NOT NULL DEFAULT 1 AFTER minimum_selling_price,
  ADD COLUMN rounding_mode ENUM('none', 'nearest_1', 'nearest_5', 'nearest_10', 'ceil_1', 'decimal_2') NOT NULL DEFAULT 'nearest_1' AFTER urgent_surcharge_percent,
  ADD COLUMN tax_rate_id BIGINT UNSIGNED NULL AFTER rounding_mode,
  ADD COLUMN is_tax_exempt TINYINT(1) NOT NULL DEFAULT 0 AFTER tax_rate_id,
  ADD COLUMN imposition_config_json JSON NULL AFTER is_tax_exempt,
  ADD COLUMN conditions_json JSON NULL AFTER imposition_config_json,
  ADD COLUMN components_json JSON NULL AFTER conditions_json,
  ADD COLUMN priority INT NOT NULL DEFAULT 100 AFTER components_json,
  ADD COLUMN version_status ENUM('draft', 'published', 'scheduled', 'retired') NOT NULL DEFAULT 'draft' AFTER active_version_number,
  ADD COLUMN effective_from DATETIME NULL AFTER version_status,
  ADD COLUMN effective_to DATETIME NULL AFTER effective_from,
  ADD KEY idx_pricing_rules_category_status (category_id, version_status, is_active),
  ADD CONSTRAINT fk_pricing_rules_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_pricing_rules_tax_rate FOREIGN KEY (tax_rate_id) REFERENCES tax_rates (id) ON DELETE SET NULL;

ALTER TABLE pricing_rule_versions
  ADD COLUMN version_status ENUM('draft', 'published', 'scheduled', 'retired') NOT NULL DEFAULT 'published' AFTER rule_snapshot_json,
  ADD COLUMN effective_from DATETIME NULL AFTER version_status,
  ADD COLUMN effective_to DATETIME NULL AFTER effective_from,
  ADD COLUMN change_notes VARCHAR(500) NULL AFTER effective_to;

ALTER TABLE quantity_tiers
  MODIFY COLUMN pricing_rule_id BIGINT UNSIGNED NULL,
  ADD COLUMN product_id BIGINT UNSIGNED NULL AFTER pricing_rule_id,
  ADD COLUMN category_id BIGINT UNSIGNED NULL AFTER product_id,
  ADD COLUMN calculation_mode ENUM('single_tier', 'graduated', 'rate_replacement') NOT NULL DEFAULT 'single_tier' AFTER max_quantity,
  ADD COLUMN fixed_discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER discount_percent,
  ADD COLUMN effective_from DATETIME NULL AFTER fixed_discount_amount,
  ADD COLUMN effective_to DATETIME NULL AFTER effective_from,
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER effective_to,
  ADD KEY idx_qty_tiers_scope (is_active, product_id, category_id, min_quantity),
  ADD CONSTRAINT fk_qty_tiers_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_qty_tiers_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE;

ALTER TABLE tax_rates
  ADD COLUMN effective_from DATETIME NULL AFTER is_active,
  ADD COLUMN effective_to DATETIME NULL AFTER effective_from,
  ADD COLUMN calculation_order SMALLINT UNSIGNED NOT NULL DEFAULT 10 AFTER effective_to,
  ADD KEY idx_tax_rates_active_order (is_active, calculation_order);

ALTER TABLE discounts
  ADD COLUMN scope ENUM('quantity', 'product', 'category', 'customer_group', 'promotional') NOT NULL DEFAULT 'product' AFTER discount_value,
  ADD COLUMN customer_group_id BIGINT UNSIGNED NULL AFTER category_id,
  ADD COLUMN min_purchase_amount DECIMAL(12,2) NULL AFTER customer_group_id,
  ADD COLUMN max_discount_amount DECIMAL(12,2) NULL AFTER min_purchase_amount,
  ADD COLUMN stack_mode ENUM('stackable', 'exclusive') NOT NULL DEFAULT 'exclusive' AFTER max_discount_amount,
  ADD COLUMN priority INT NOT NULL DEFAULT 100 AFTER stack_mode,
  ADD KEY idx_discounts_scope (is_active, scope, starts_at, ends_at),
  ADD CONSTRAINT fk_discounts_cust_group FOREIGN KEY (customer_group_id) REFERENCES customer_groups (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS additional_production_costs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cost_code VARCHAR(64) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  cost_category ENUM('design', 'artwork_prep', 'plate_prep', 'machine_setup', 'labor', 'packaging', 'outsourced', 'handling', 'urgent', 'other') NOT NULL DEFAULT 'other',
  calculation_basis ENUM('fixed', 'per_unit', 'per_sheet', 'percentage_of_cost') NOT NULL DEFAULT 'fixed',
  applicability ENUM('always', 'conditional', 'optional') NOT NULL DEFAULT 'optional',
  amount_or_rate DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  product_id BIGINT UNSIGNED NULL,
  category_id BIGINT UNSIGNED NULL,
  is_customer_visible TINYINT(1) NOT NULL DEFAULT 0,
  is_internal_cost TINYINT(1) NOT NULL DEFAULT 1,
  effective_from DATETIME NULL,
  effective_to DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_add_prod_cost_code (cost_code),
  KEY idx_add_prod_cost_scope (is_active, cost_category, product_id, category_id),
  CONSTRAINT fk_add_prod_cost_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_add_prod_cost_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pricing_snapshots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  snapshot_uuid CHAR(36) NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  product_version INT UNSIGNED NOT NULL DEFAULT 1,
  pricing_rule_id BIGINT UNSIGNED NULL,
  rule_version_number INT UNSIGNED NULL,
  pricing_method VARCHAR(48) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  dimensions_json JSON NULL,
  selected_options_json JSON NOT NULL,
  rate_versions_json JSON NULL,
  public_breakdown_json JSON NOT NULL,
  internal_cost_breakdown_json JSON NULL,
  unit_price DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  charges_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  currency_code CHAR(3) NOT NULL DEFAULT 'BDT',
  is_internal_calculation TINYINT(1) NOT NULL DEFAULT 0,
  created_by BIGINT UNSIGNED NULL,
  calculated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  integrity_hash CHAR(64) NOT NULL,
  UNIQUE KEY uq_pricing_snapshot_uuid (snapshot_uuid),
  KEY idx_pricing_snapshot_prod_time (product_id, calculated_at),
  KEY idx_pricing_snapshot_expires (expires_at),
  CONSTRAINT fk_pricing_snapshot_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pricing_snapshot_rule FOREIGN KEY (pricing_rule_id) REFERENCES pricing_rules (id) ON DELETE SET NULL,
  CONSTRAINT fk_pricing_snapshot_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0020', '0020_dynamic_pricing_engine.sql', 'b802c564e29536a4f5968d676bdeaa0fda4b6fbe6966120994ff3533862215de', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0021_cart_checkout_orders_quotations.sql (SHA-256: 85da82b12603fba1a2fa7029239daf666bd94ad4d2ed7712a3d3306a8ab0c843)
-- 0021_cart_checkout_orders_quotations.sql
-- Phase 07: Shopping Cart, Checkout, Bangladesh Addresses, Custom Quotations, Order Management & Advance Policies
-- Preserves all Phase 01-06 tables and cleanly extends schema for transactional ordering and quotations.

ALTER TABLE carts
  ADD COLUMN cart_uuid CHAR(36) NULL AFTER id,
  ADD COLUMN delivery_method_id BIGINT UNSIGNED NULL AFTER coupon_id,
  ADD COLUMN delivery_zone_id BIGINT UNSIGNED NULL AFTER delivery_method_id,
  ADD COLUMN discount_details_json JSON NULL AFTER discount_amount,
  ADD COLUMN last_calculated_at DATETIME NULL AFTER expires_at,
  ADD UNIQUE KEY uq_carts_uuid (cart_uuid),
  ADD CONSTRAINT fk_carts_del_method FOREIGN KEY (delivery_method_id) REFERENCES delivery_methods (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_carts_del_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones (id) ON DELETE SET NULL;

ALTER TABLE cart_items
  ADD COLUMN spec_hash CHAR(64) NOT NULL DEFAULT '' AFTER height_inch,
  ADD COLUMN pricing_method VARCHAR(48) NOT NULL DEFAULT 'hybrid' AFTER spec_hash,
  ADD COLUMN pricing_rule_version INT UNSIGNED NULL AFTER pricing_method,
  ADD COLUMN discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER unit_price,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER discount_amount,
  ADD COLUMN is_manual_quote TINYINT(1) NOT NULL DEFAULT 0 AFTER line_total,
  ADD COLUMN pricing_status VARCHAR(32) NOT NULL DEFAULT 'calculated' AFTER is_manual_quote,
  ADD COLUMN price_valid_until DATETIME NULL AFTER pricing_status,
  ADD COLUMN currency_code CHAR(3) NOT NULL DEFAULT 'BDT' AFTER price_valid_until,
  ADD COLUMN is_urgent TINYINT(1) NOT NULL DEFAULT 0 AFTER currency_code,
  ADD COLUMN include_design_service TINYINT(1) NOT NULL DEFAULT 0 AFTER is_urgent,
  ADD COLUMN side_mode VARCHAR(24) NOT NULL DEFAULT 'double_side' AFTER include_design_service,
  ADD COLUMN pricing_snapshot_uuid CHAR(36) NULL AFTER side_mode,
  ADD KEY idx_cart_items_hash (cart_id, product_id, spec_hash);

ALTER TABLE coupons
  ADD COLUMN scope ENUM('all_orders', 'product', 'category', 'customer_group') NOT NULL DEFAULT 'all_orders' AFTER description,
  ADD COLUMN applicable_product_ids_json JSON NULL AFTER scope,
  ADD COLUMN applicable_category_ids_json JSON NULL AFTER applicable_product_ids_json,
  ADD COLUMN applicable_group_ids_json JSON NULL AFTER applicable_category_ids_json,
  ADD COLUMN per_customer_limit INT UNSIGNED NULL AFTER usage_limit,
  ADD COLUMN stack_mode ENUM('stackable', 'exclusive') NOT NULL DEFAULT 'exclusive' AFTER per_customer_limit,
  ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER is_archived,
  ADD KEY idx_coupons_active_dates (is_active, is_archived, starts_at, expires_at),
  ADD CONSTRAINT fk_coupons_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE customer_addresses
  ADD COLUMN company_name VARCHAR(191) NULL AFTER recipient_phone,
  ADD COLUMN alternative_phone VARCHAR(30) NULL AFTER company_name,
  ADD COLUMN division VARCHAR(80) NULL AFTER address_line_2,
  ADD COLUMN upazila_thana VARCHAR(120) NULL AFTER district,
  ADD COLUMN delivery_instructions VARCHAR(500) NULL AFTER postal_code,
  ADD COLUMN is_default_billing TINYINT(1) NOT NULL DEFAULT 0 AFTER is_default,
  ADD COLUMN is_default_delivery TINYINT(1) NOT NULL DEFAULT 0 AFTER is_default_billing;

ALTER TABLE custom_quotes
  ADD COLUMN company_name VARCHAR(191) NULL AFTER contact_email,
  ADD COLUMN category_id BIGINT UNSIGNED NULL AFTER company_name,
  ADD COLUMN product_id BIGINT UNSIGNED NULL AFTER category_id,
  ADD COLUMN active_version_number INT UNSIGNED NOT NULL DEFAULT 1 AFTER status,
  ADD COLUMN delivery_method_id BIGINT UNSIGNED NULL AFTER tax_amount,
  ADD COLUMN delivery_zone_id BIGINT UNSIGNED NULL AFTER delivery_method_id,
  ADD COLUMN delivery_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER delivery_zone_id,
  ADD COLUMN required_advance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER total_amount,
  ADD COLUMN payment_terms VARCHAR(500) NULL AFTER required_advance_amount,
  ADD COLUMN terms_text TEXT NULL AFTER payment_terms,
  ADD COLUMN revision_notes TEXT NULL AFTER notes,
  ADD COLUMN customer_decision_note VARCHAR(500) NULL AFTER revision_notes,
  ADD COLUMN accepted_at DATETIME NULL AFTER customer_decision_note,
  ADD COLUMN accepted_version INT UNSIGNED NULL AFTER accepted_at,
  ADD COLUMN converted_order_id BIGINT UNSIGNED NULL AFTER accepted_version,
  ADD KEY idx_quotes_assigned (assigned_to, status),
  ADD KEY idx_quotes_converted_order (converted_order_id),
  ADD CONSTRAINT fk_quotes_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_quotes_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_quotes_del_method FOREIGN KEY (delivery_method_id) REFERENCES delivery_methods (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_quotes_del_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_quotes_converted_order FOREIGN KEY (converted_order_id) REFERENCES orders (id) ON DELETE SET NULL;

ALTER TABLE custom_quote_items
  ADD COLUMN sku_snapshot VARCHAR(64) NULL AFTER product_id,
  ADD COLUMN product_variant_id BIGINT UNSIGNED NULL AFTER sku_snapshot,
  ADD COLUMN width_inch DECIMAL(8,3) NULL AFTER quantity,
  ADD COLUMN height_inch DECIMAL(8,3) NULL AFTER width_inch,
  ADD COLUMN pricing_method VARCHAR(48) NOT NULL DEFAULT 'manual_quote' AFTER height_inch,
  ADD COLUMN internal_cost_snapshot_json JSON NULL AFTER pricing_snapshot_json,
  ADD COLUMN discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER unit_price,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER discount_amount,
  ADD COLUMN is_manual_override TINYINT(1) NOT NULL DEFAULT 0 AFTER line_total,
  ADD CONSTRAINT fk_quote_items_variant FOREIGN KEY (product_variant_id) REFERENCES product_variants (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS custom_quote_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quote_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  status_at_version ENUM('requested', 'in_review', 'quoted', 'accepted', 'rejected', 'expired', 'converted') NOT NULL,
  quote_snapshot_json JSON NOT NULL,
  items_snapshot_json JSON NOT NULL,
  subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  delivery_charge DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  required_advance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  valid_until DATE NULL,
  terms_text TEXT NULL,
  change_summary VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quote_ver_num (quote_id, version_number),
  CONSTRAINT fk_quote_ver_quote FOREIGN KEY (quote_id) REFERENCES custom_quotes (id) ON DELETE CASCADE,
  CONSTRAINT fk_quote_ver_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS custom_quote_attachments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quote_id BIGINT UNSIGNED NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(180) NOT NULL,
  relative_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_quote_att_quote (quote_id),
  CONSTRAINT fk_quote_att_quote FOREIGN KEY (quote_id) REFERENCES custom_quotes (id) ON DELETE CASCADE,
  CONSTRAINT fk_quote_att_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE orders
  ADD COLUMN idempotency_key VARCHAR(128) NULL AFTER tracking_id,
  ADD COLUMN order_channel ENUM('website', 'walk_in', 'telephone', 'whatsapp', 'corporate', 'institutional') NOT NULL DEFAULT 'website' AFTER order_source,
  ADD COLUMN coupon_code_snapshot VARCHAR(64) NULL AFTER coupon_id,
  ADD COLUMN delivery_method_id BIGINT UNSIGNED NULL AFTER coupon_code_snapshot,
  ADD COLUMN delivery_zone_id BIGINT UNSIGNED NULL AFTER delivery_method_id,
  ADD COLUMN payment_method_id BIGINT UNSIGNED NULL AFTER delivery_zone_id,
  ADD COLUMN tax_rate_snapshot_json JSON NULL AFTER tax_amount,
  ADD COLUMN required_advance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER due_amount,
  ADD COLUMN advance_policy_snapshot_json JSON NULL AFTER required_advance_amount,
  ADD COLUMN is_guest_order_confirmed TINYINT(1) NOT NULL DEFAULT 0 AFTER is_guest_order,
  ADD COLUMN requires_artwork TINYINT(1) NOT NULL DEFAULT 0 AFTER is_guest_order_confirmed,
  ADD COLUMN artwork_status_contract VARCHAR(32) NOT NULL DEFAULT 'not_required' AFTER requires_artwork,
  ADD COLUMN production_status_contract VARCHAR(32) NOT NULL DEFAULT 'not_started' AFTER artwork_status_contract,
  ADD COLUMN delivery_status_contract VARCHAR(32) NOT NULL DEFAULT 'pending' AFTER production_status_contract,
  ADD COLUMN terms_accepted_at DATETIME NULL AFTER expected_delivery_date,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER completed_at,
  ADD UNIQUE KEY uq_orders_idempotency (customer_id, idempotency_key),
  ADD KEY idx_orders_channel (order_channel, created_at),
  ADD CONSTRAINT fk_orders_del_method FOREIGN KEY (delivery_method_id) REFERENCES delivery_methods (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_orders_del_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_orders_pay_method FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_orders_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE order_items
  ADD COLUMN sku_snapshot VARCHAR(64) NULL AFTER product_variant_id,
  ADD COLUMN pricing_method VARCHAR(48) NOT NULL DEFAULT 'hybrid' AFTER sku_snapshot,
  ADD COLUMN pricing_rule_version INT UNSIGNED NULL AFTER pricing_method,
  ADD COLUMN spec_hash CHAR(64) NOT NULL DEFAULT '' AFTER height_inch,
  ADD COLUMN subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER unit_price,
  ADD COLUMN artwork_requirements_json JSON NULL AFTER spec_snapshot_json,
  ADD COLUMN internal_cost_snapshot_json JSON NULL AFTER pricing_snapshot_json;

ALTER TABLE order_cancellations
  ADD COLUMN requested_by BIGINT UNSIGNED NULL AFTER order_id,
  ADD COLUMN requested_by_role ENUM('customer', 'staff') NOT NULL DEFAULT 'staff' AFTER requested_by,
  ADD COLUMN status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved' AFTER refund_required,
  ADD COLUMN reviewed_by BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN reviewed_at DATETIME NULL AFTER reviewed_by,
  ADD COLUMN decision_note VARCHAR(500) NULL AFTER reviewed_at,
  ADD CONSTRAINT fk_order_cancel_req_by FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_order_cancel_rev_by FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  coupon_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  discount_applied DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('reserved', 'redeemed', 'released') NOT NULL DEFAULT 'redeemed',
  redeemed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_coupon_redemp_order (coupon_id, order_id),
  KEY idx_coupon_redemp_cust (coupon_id, customer_id, status),
  CONSTRAINT fk_coupon_redemp_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE RESTRICT,
  CONSTRAINT fk_coupon_redemp_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_coupon_redemp_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  CONSTRAINT fk_coupon_redemp_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS checkout_idempotency_keys (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  status ENUM('in_progress', 'completed', 'failed') NOT NULL DEFAULT 'in_progress',
  order_id BIGINT UNSIGNED NULL,
  response_json JSON NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_chk_idem_cust_key (customer_id, idempotency_key),
  KEY idx_chk_idem_expires (expires_at),
  CONSTRAINT fk_chk_idem_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_chk_idem_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS advance_payment_policies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  policy_name VARCHAR(150) NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  category_id BIGINT UNSIGNED NULL,
  customer_group_id BIGINT UNSIGNED NULL,
  advance_type ENUM('none', 'fixed', 'percentage', 'full') NOT NULL DEFAULT 'none',
  advance_value DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  min_order_amount DECIMAL(12,2) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  priority INT NOT NULL DEFAULT 100,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_adv_policy_scope (is_active, priority, product_id, category_id, customer_group_id),
  CONSTRAINT fk_adv_policy_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_adv_policy_cat FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE,
  CONSTRAINT fk_adv_policy_grp FOREIGN KEY (customer_group_id) REFERENCES customer_groups (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0021', '0021_cart_checkout_orders_quotations.sql', '85da82b12603fba1a2fa7029239daf666bd94ad4d2ed7712a3d3306a8ab0c843', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0022_artwork_management_workflow.sql (SHA-256: 117688b1440628061a367b254175e0268978c5a9e7cd2430d4b53c4ce2cbbb9a)
-- 0022_artwork_management_workflow.sql
-- Phase 08: Complete Artwork Management, Design Requests, Prepress Review, Versioning & Customer Approval Workflow
-- Preserves all Phase 01-07 tables, preserves the exact 6 artwork_stages, and adds structured artwork lifecycle tables.

ALTER TABLE design_requests
  ADD COLUMN request_number VARCHAR(40) NULL AFTER id,
  ADD COLUMN customer_id BIGINT UNSIGNED NULL AFTER order_item_id,
  ADD COLUMN product_id BIGINT UNSIGNED NULL AFTER customer_id,
  ADD COLUMN workflow_type ENUM('customer_upload', 'design_service', 'artwork_reuse', 'artwork_modification') NOT NULL DEFAULT 'customer_upload' AFTER assigned_designer_id,
  ADD COLUMN priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal' AFTER current_stage_key,
  ADD COLUMN title VARCHAR(180) NULL AFTER priority,
  ADD COLUMN design_category VARCHAR(120) NULL AFTER title,
  ADD COLUMN design_brief_json JSON NULL AFTER instructions,
  ADD COLUMN artwork_requirements_snapshot_json JSON NULL AFTER design_brief_json,
  ADD COLUMN reused_from_order_file_id BIGINT UNSIGNED NULL AFTER artwork_requirements_snapshot_json,
  ADD COLUMN current_version_number INT UNSIGNED NOT NULL DEFAULT 0 AFTER reused_from_order_file_id,
  ADD COLUMN active_proof_version_id BIGINT UNSIGNED NULL AFTER current_version_number,
  ADD COLUMN approved_version_id BIGINT UNSIGNED NULL AFTER active_proof_version_id,
  ADD COLUMN production_file_version_id BIGINT UNSIGNED NULL AFTER approved_version_id,
  ADD COLUMN prepress_status ENUM('pending', 'in_review', 'passed', 'passed_with_warnings', 'failed', 'correction_required') NOT NULL DEFAULT 'pending' AFTER production_file_version_id,
  ADD COLUMN is_production_ready TINYINT(1) NOT NULL DEFAULT 0 AFTER prepress_status,
  ADD COLUMN production_released_at DATETIME NULL AFTER is_production_ready,
  ADD COLUMN production_released_by BIGINT UNSIGNED NULL AFTER production_released_at,
  ADD COLUMN assigned_by BIGINT UNSIGNED NULL AFTER assigned_designer_id,
  ADD COLUMN assigned_at DATETIME NULL AFTER assigned_by,
  ADD COLUMN designer_accepted_at DATETIME NULL AFTER assigned_at,
  ADD COLUMN requested_completion_date DATE NULL AFTER due_at,
  ADD COLUMN revision_due_at DATETIME NULL AFTER requested_completion_date,
  ADD COLUMN actual_completed_at DATETIME NULL AFTER revision_due_at,
  ADD COLUMN revision_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER actual_completed_at,
  ADD COLUMN included_revision_limit INT UNSIGNED NOT NULL DEFAULT 2 AFTER revision_count,
  ADD COLUMN is_on_hold TINYINT(1) NOT NULL DEFAULT 0 AFTER included_revision_limit,
  ADD COLUMN hold_reason VARCHAR(500) NULL AFTER is_on_hold,
  ADD COLUMN internal_notes TEXT NULL AFTER hold_reason,
  ADD UNIQUE KEY uq_design_req_number (request_number),
  ADD UNIQUE KEY uq_design_req_order_item (order_id, order_item_id),
  ADD KEY idx_design_req_stage_prio (current_stage_key, priority, due_at),
  ADD KEY idx_design_req_customer (customer_id),
  ADD KEY idx_design_req_prepress (prepress_status, is_production_ready),
  ADD CONSTRAINT fk_design_req_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_design_req_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_design_req_assigned_by FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_design_req_released_by FOREIGN KEY (production_released_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS artwork_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  version_type ENUM('customer_upload', 'designer_source', 'proof_submission', 'revised_proof', 'production_master') NOT NULL,
  status ENUM('draft', 'submitted', 'under_review', 'awaiting_customer_approval', 'revision_requested', 'approved', 'superseded', 'withdrawn', 'production_ready') NOT NULL DEFAULT 'submitted',
  is_immutable TINYINT(1) NOT NULL DEFAULT 1,
  is_superseded TINYINT(1) NOT NULL DEFAULT 0,
  is_withdrawn TINYINT(1) NOT NULL DEFAULT 0,
  withdrawn_reason VARCHAR(500) NULL,
  withdrawn_by BIGINT UNSIGNED NULL,
  withdrawn_at DATETIME NULL,
  author_user_id BIGINT UNSIGNED NULL,
  comments TEXT NULL,
  approval_instructions TEXT NULL,
  is_customer_visible TINYINT(1) NOT NULL DEFAULT 1,
  primary_file_id BIGINT UNSIGNED NULL,
  primary_file_checksum CHAR(64) NULL,
  prepress_review_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_art_ver_req_num (design_request_id, version_number),
  KEY idx_art_ver_order (order_id, order_item_id),
  KEY idx_art_ver_status (design_request_id, status),
  CONSTRAINT fk_art_ver_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_ver_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_ver_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_ver_author FOREIGN KEY (author_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_art_ver_withdrawn_by FOREIGN KEY (withdrawn_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE order_files
  ADD COLUMN file_uuid CHAR(36) NULL AFTER id,
  ADD COLUMN artwork_version_id BIGINT UNSIGNED NULL AFTER design_request_id,
  ADD COLUMN stored_filename VARCHAR(255) NULL AFTER original_filename,
  ADD COLUMN file_extension VARCHAR(16) NULL AFTER stored_filename,
  ADD COLUMN file_category ENUM('print_ready', 'editable_source', 'reference_image', 'supporting_doc', 'proof_file', 'production_file') NOT NULL DEFAULT 'print_ready' AFTER file_role,
  ADD COLUMN artwork_component ENUM('front_side', 'back_side', 'book_cover', 'inner_pages', 'packaging_dieline', 'reference_image', 'logo_asset', 'print_ready_file', 'mockup', 'separation_ref', 'other') NOT NULL DEFAULT 'print_ready_file' AFTER file_category,
  ADD COLUMN description VARCHAR(500) NULL AFTER artwork_component,
  ADD COLUMN validation_status ENUM('pending', 'valid_signature', 'warning', 'invalid') NOT NULL DEFAULT 'valid_signature' AFTER sha256_hash,
  ADD COLUMN security_status ENUM('pending_review', 'verified_safe', 'quarantined', 'rejected') NOT NULL DEFAULT 'verified_safe' AFTER validation_status,
  ADD COLUMN malware_scan_status ENUM('not_scanned', 'quarantined') NOT NULL DEFAULT 'not_scanned' AFTER security_status,
  ADD COLUMN metadata_json JSON NULL AFTER malware_scan_status,
  ADD COLUMN is_customer_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER version_number,
  ADD COLUMN lifecycle_status ENUM('active', 'historical', 'archived', 'quarantined', 'temp_pending') NOT NULL DEFAULT 'active' AFTER is_active,
  ADD COLUMN quarantined_reason VARCHAR(500) NULL AFTER lifecycle_status,
  ADD COLUMN archived_at DATETIME NULL AFTER quarantined_reason,
  ADD UNIQUE KEY uq_order_files_uuid (file_uuid),
  ADD KEY idx_order_files_req_ver (design_request_id, artwork_version_id),
  ADD KEY idx_order_files_lifecycle (lifecycle_status, security_status),
  ADD CONSTRAINT fk_order_files_ver FOREIGN KEY (artwork_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS artwork_prepress_reviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  artwork_version_id BIGINT UNSIGNED NOT NULL,
  reviewer_user_id BIGINT UNSIGNED NULL,
  review_decision ENUM('passed', 'passed_with_warnings', 'correction_required', 'failed') NOT NULL,
  measured_width VARCHAR(64) NULL,
  measured_height VARCHAR(64) NULL,
  verified_resolution_dpi INT UNSIGNED NULL,
  verified_color_mode VARCHAR(64) NULL,
  verified_page_count INT UNSIGNED NULL,
  bleed_verified ENUM('passed', 'failed', 'warning', 'not_applicable', 'unverified') NOT NULL DEFAULT 'unverified',
  safe_area_verified ENUM('passed', 'failed', 'warning', 'not_applicable', 'unverified') NOT NULL DEFAULT 'unverified',
  fonts_verified ENUM('passed', 'failed', 'warning', 'not_applicable', 'unverified') NOT NULL DEFAULT 'unverified',
  checklist_items_json JSON NOT NULL,
  rejection_reasons TEXT NULL,
  warnings_summary TEXT NULL,
  notes TEXT NULL,
  reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prepress_req_ver (design_request_id, artwork_version_id, reviewed_at),
  CONSTRAINT fk_prepress_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_prepress_ver FOREIGN KEY (artwork_version_id) REFERENCES artwork_versions (id) ON DELETE CASCADE,
  CONSTRAINT fk_prepress_reviewer FOREIGN KEY (reviewer_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_feedback (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  artwork_version_id BIGINT UNSIGNED NOT NULL,
  author_user_id BIGINT UNSIGNED NULL,
  author_role ENUM('customer', 'designer', 'staff') NOT NULL DEFAULT 'customer',
  feedback_category ENUM('general', 'text_correction', 'color_correction', 'layout_correction', 'image_replacement', 'logo_correction', 'size_correction', 'content_update', 'other') NOT NULL DEFAULT 'general',
  artwork_component VARCHAR(64) NULL,
  page_number INT UNSIGNED NULL,
  annotation_x_pct DECIMAL(5,2) NULL,
  annotation_y_pct DECIMAL(5,2) NULL,
  comment_text TEXT NOT NULL,
  is_internal TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_art_feedback_req_ver (design_request_id, artwork_version_id, created_at),
  CONSTRAINT fk_art_feedback_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_feedback_ver FOREIGN KEY (artwork_version_id) REFERENCES artwork_versions (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_feedback_author FOREIGN KEY (author_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE artwork_revision_requests
  ADD COLUMN artwork_version_id BIGINT UNSIGNED NULL AFTER design_request_id,
  ADD COLUMN revision_category VARCHAR(64) NULL AFTER order_file_id,
  ADD COLUMN assigned_designer_id BIGINT UNSIGNED NULL AFTER requested_by,
  MODIFY COLUMN status ENUM('open', 'in_review', 'accepted', 'in_progress', 'proof_submitted', 'addressed', 'closed') NOT NULL DEFAULT 'open',
  ADD COLUMN accepted_at DATETIME NULL AFTER status,
  ADD COLUMN resolution_notes TEXT NULL AFTER resolved_at,
  ADD COLUMN resolved_version_id BIGINT UNSIGNED NULL AFTER resolution_notes,
  ADD COLUMN is_chargeable TINYINT(1) NOT NULL DEFAULT 0 AFTER resolved_version_id,
  ADD COLUMN additional_charge_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER is_chargeable,
  ADD COLUMN order_adjustment_id BIGINT UNSIGNED NULL AFTER additional_charge_amount,
  ADD KEY idx_art_rev_req_status (design_request_id, status),
  ADD CONSTRAINT fk_art_rev_ver FOREIGN KEY (artwork_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_art_rev_designer FOREIGN KEY (assigned_designer_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_art_rev_res_ver FOREIGN KEY (resolved_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_art_rev_adj FOREIGN KEY (order_adjustment_id) REFERENCES order_adjustments (id) ON DELETE SET NULL;

ALTER TABLE artwork_approvals
  ADD COLUMN artwork_version_id BIGINT UNSIGNED NULL AFTER design_request_id,
  ADD COLUMN approved_file_checksum CHAR(64) NULL AFTER order_file_id,
  ADD COLUMN approval_channel ENUM('customer_portal', 'staff_in_person', 'staff_telephone', 'staff_email', 'staff_whatsapp', 'internal_technical') NOT NULL DEFAULT 'customer_portal' AFTER approval_scope,
  ADD COLUMN approval_statement_version VARCHAR(32) NOT NULL DEFAULT 'v1.0' AFTER decision,
  ADD COLUMN approval_statement_text TEXT NULL AFTER approval_statement_version,
  ADD COLUMN evidence_reference VARCHAR(500) NULL AFTER comments,
  ADD COLUMN recorded_by_staff_id BIGINT UNSIGNED NULL AFTER decided_by,
  ADD COLUMN is_valid TINYINT(1) NOT NULL DEFAULT 1 AFTER decided_at,
  ADD COLUMN invalidated_at DATETIME NULL AFTER is_valid,
  ADD COLUMN invalidated_reason VARCHAR(500) NULL AFTER invalidated_at,
  ADD COLUMN invalidated_by BIGINT UNSIGNED NULL AFTER invalidated_reason,
  ADD KEY idx_art_appr_ver_valid (design_request_id, artwork_version_id, is_valid),
  ADD CONSTRAINT fk_art_appr_ver FOREIGN KEY (artwork_version_id) REFERENCES artwork_versions (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_art_appr_staff FOREIGN KEY (recorded_by_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_art_appr_inv_by FOREIGN KEY (invalidated_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE artwork_status_history
  ADD COLUMN order_item_id BIGINT UNSIGNED NULL AFTER design_request_id,
  ADD COLUMN artwork_version_id BIGINT UNSIGNED NULL AFTER to_stage_key,
  ADD COLUMN is_customer_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER notes,
  ADD COLUMN metadata_json JSON NULL AFTER is_customer_visible,
  ADD KEY idx_art_hist_req_time (design_request_id, created_at),
  ADD CONSTRAINT fk_art_hist_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_art_hist_ver FOREIGN KEY (artwork_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS artwork_designer_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  designer_user_id BIGINT UNSIGNED NULL,
  assigned_by_user_id BIGINT UNSIGNED NULL,
  action_type ENUM('assigned', 'reassigned', 'accepted', 'unassigned') NOT NULL,
  priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  due_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_art_assign_req (design_request_id, created_at),
  KEY idx_art_assign_designer (designer_user_id, created_at),
  CONSTRAINT fk_art_assign_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_assign_designer FOREIGN KEY (designer_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_art_assign_by FOREIGN KEY (assigned_by_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_temp_uploads (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  upload_uuid CHAR(36) NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  guest_cart_token CHAR(64) NULL,
  cart_item_id BIGINT UNSIGNED NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(255) NOT NULL,
  storage_relative_path VARCHAR(500) NOT NULL,
  file_extension VARCHAR(16) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  artwork_component VARCHAR(64) NOT NULL DEFAULT 'print_ready_file',
  description VARCHAR(500) NULL,
  metadata_json JSON NULL,
  expires_at DATETIME NOT NULL,
  finalized_order_file_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_art_temp_uuid (upload_uuid),
  KEY idx_art_temp_cart (cart_item_id, guest_cart_token),
  KEY idx_art_temp_exp (expires_at, finalized_order_file_id),
  CONSTRAINT fk_art_temp_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_temp_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_temp_cart_item FOREIGN KEY (cart_item_id) REFERENCES cart_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_art_temp_final_file FOREIGN KEY (finalized_order_file_id) REFERENCES order_files (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_production_packages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  approved_artwork_version_id BIGINT UNSIGNED NOT NULL,
  approval_id BIGINT UNSIGNED NOT NULL,
  prepress_review_id BIGINT UNSIGNED NOT NULL,
  production_version_id BIGINT UNSIGNED NULL,
  package_status ENUM('preparing', 'ready', 'superseded', 'on_hold') NOT NULL DEFAULT 'ready',
  primary_production_file_id BIGINT UNSIGNED NOT NULL,
  production_file_checksum CHAR(64) NOT NULL,
  file_ids_json JSON NOT NULL,
  prepress_notes TEXT NULL,
  material_spec_summary TEXT NULL,
  finishing_summary TEXT NULL,
  prepared_by BIGINT UNSIGNED NOT NULL,
  prepared_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_by BIGINT UNSIGNED NULL,
  released_at DATETIME NULL,
  KEY idx_art_prod_pkg_req (design_request_id, package_status),
  KEY idx_art_prod_pkg_order (order_id, order_item_id),
  CONSTRAINT fk_art_prod_pkg_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_app_ver FOREIGN KEY (approved_artwork_version_id) REFERENCES artwork_versions (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_approval FOREIGN KEY (approval_id) REFERENCES artwork_approvals (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_prepress FOREIGN KEY (prepress_review_id) REFERENCES artwork_prepress_reviews (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_prod_ver FOREIGN KEY (production_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL,
  CONSTRAINT fk_art_prod_pkg_file FOREIGN KEY (primary_production_file_id) REFERENCES order_files (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_prep_by FOREIGN KEY (prepared_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_prod_pkg_rel_by FOREIGN KEY (released_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0022', '0022_artwork_management_workflow.sql', '117688b1440628061a367b254175e0268978c5a9e7cd2430d4b53c4ce2cbbb9a', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0023_erp_dashboard_customers_crm.sql (SHA-256: 49e30dabb7b9575f51ddbfab63961619bce66a3cceab75d0a7842ae0bb3845c9)
-- 0023_erp_dashboard_customers_crm.sql
-- Phase 09: Admin ERP Dashboard, Customer Management, Corporate Contacts, CRM Inquiries,
-- Follow-ups, Communications, Service Issues, Private Customer Documents & Credit Control Foundation.
-- Zero duplicate identity systems: extends existing customers, customer_groups, customer_addresses, customer_notes.

CREATE TABLE IF NOT EXISTS customer_classifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  classification_key VARCHAR(64) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  description_en VARCHAR(300) NULL,
  description_bn VARCHAR(300) NULL,
  base_type ENUM('individual', 'business') NOT NULL DEFAULT 'business',
  is_system TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cust_class_key (classification_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE customer_groups
  ADD COLUMN description VARCHAR(500) NULL AFTER name_bn,
  ADD COLUMN pricing_eligibility TINYINT(1) NOT NULL DEFAULT 1 AFTER default_discount_percent,
  ADD COLUMN discount_eligibility TINYINT(1) NOT NULL DEFAULT 1 AFTER pricing_eligibility,
  ADD COLUMN payment_term_type ENUM('advance_required', 'full_payment_required', 'partial_advance', 'payment_on_delivery', 'approved_credit') NOT NULL DEFAULT 'advance_required' AFTER discount_eligibility,
  ADD COLUMN payment_due_days SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER payment_term_type,
  ADD COLUMN notes VARCHAR(500) NULL AFTER payment_due_days,
  ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER is_archived,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD KEY idx_cust_groups_active (is_active, is_archived),
  ADD CONSTRAINT fk_cust_groups_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_cust_groups_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE customers
  MODIFY COLUMN status ENUM('active', 'inactive', 'restricted', 'blocked', 'archived') NOT NULL DEFAULT 'active',
  ADD COLUMN classification_id BIGINT UNSIGNED NULL AFTER customer_type,
  ADD COLUMN contact_person VARCHAR(150) NULL AFTER company_name,
  ADD COLUMN department VARCHAR(120) NULL AFTER contact_person,
  ADD COLUMN designation VARCHAR(120) NULL AFTER department,
  ADD COLUMN customer_source ENUM('website', 'walk_in', 'telephone', 'whatsapp', 'email', 'referral', 'corporate', 'institutional', 'admin_manual') NOT NULL DEFAULT 'website' AFTER customer_group_id,
  ADD COLUMN assigned_sales_executive_id BIGINT UNSIGNED NULL AFTER customer_source,
  ADD COLUMN preferred_language ENUM('en', 'bn') NOT NULL DEFAULT 'en' AFTER whatsapp_number,
  ADD COLUMN preferred_channel ENUM('phone', 'whatsapp', 'email', 'in_person', 'portal') NOT NULL DEFAULT 'phone' AFTER preferred_language,
  ADD COLUMN business_registration_no VARCHAR(100) NULL AFTER tax_bin_tin,
  ADD COLUMN requires_po_reference TINYINT(1) NOT NULL DEFAULT 0 AFTER business_registration_no,
  ADD COLUMN payment_term_type ENUM('advance_required', 'full_payment_required', 'partial_advance', 'payment_on_delivery', 'approved_credit') NOT NULL DEFAULT 'advance_required' AFTER requires_po_reference,
  ADD COLUMN payment_due_days SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER payment_term_type,
  ADD COLUMN payment_conditions VARCHAR(500) NULL AFTER payment_due_days,
  ADD COLUMN credit_eligible TINYINT(1) NOT NULL DEFAULT 0 AFTER payment_conditions,
  ADD COLUMN credit_status ENUM('not_applicable', 'pending_review', 'approved', 'restricted', 'suspended') NOT NULL DEFAULT 'not_applicable' AFTER credit_limit,
  ADD COLUMN credit_approval_reference VARCHAR(120) NULL AFTER credit_status,
  ADD COLUMN credit_approved_by BIGINT UNSIGNED NULL AFTER credit_approval_reference,
  ADD COLUMN credit_approved_at DATETIME NULL AFTER credit_approved_by,
  ADD COLUMN credit_restriction_reason VARCHAR(500) NULL AFTER credit_approved_at,
  ADD COLUMN printing_preferences_json JSON NULL AFTER opening_balance,
  ADD COLUMN internal_notes_summary VARCHAR(500) NULL AFTER printing_preferences_json,
  ADD COLUMN status_reason VARCHAR(500) NULL AFTER status,
  ADD COLUMN archived_at DATETIME NULL AFTER deleted_at,
  ADD COLUMN archived_by BIGINT UNSIGNED NULL AFTER archived_at,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER archived_by,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD KEY idx_customers_sales_exec (assigned_sales_executive_id, status),
  ADD KEY idx_customers_email (email),
  ADD KEY idx_customers_created (created_at),
  ADD KEY idx_customers_class (classification_id),
  ADD CONSTRAINT fk_customers_classification FOREIGN KEY (classification_id) REFERENCES customer_classifications (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_customers_sales_exec FOREIGN KEY (assigned_sales_executive_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_customers_credit_by FOREIGN KEY (credit_approved_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_customers_archived_by FOREIGN KEY (archived_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_customers_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_customers_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE customer_addresses
  ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER is_default_delivery,
  ADD KEY idx_cust_addr_active (customer_id, is_archived);

ALTER TABLE customer_notes
  ADD COLUMN note_category ENUM('general', 'sales', 'communication', 'printing_preference', 'internal_service', 'follow_up') NOT NULL DEFAULT 'general' AFTER created_by,
  ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER is_internal,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER is_archived,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD KEY idx_cust_notes_cat (customer_id, note_category, is_archived),
  ADD CONSTRAINT fk_cust_notes_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS customer_contacts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  contact_role ENUM('primary', 'billing', 'delivery', 'procurement', 'executive', 'other') NOT NULL DEFAULT 'other',
  full_name VARCHAR(150) NOT NULL,
  department VARCHAR(120) NULL,
  designation VARCHAR(120) NULL,
  phone VARCHAR(30) NOT NULL,
  alternate_phone VARCHAR(30) NULL,
  email VARCHAR(191) NULL,
  whatsapp_number VARCHAR(30) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_cust_contacts_customer (customer_id, is_active),
  CONSTRAINT fk_cust_contacts_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_contacts_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_assignment_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  previous_sales_executive_id BIGINT UNSIGNED NULL,
  new_sales_executive_id BIGINT UNSIGNED NULL,
  assigned_by BIGINT UNSIGNED NULL,
  assignment_reason VARCHAR(500) NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cust_assign_cust (customer_id, assigned_at),
  KEY idx_cust_assign_exec (new_sales_executive_id, assigned_at),
  CONSTRAINT fk_cust_assign_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_assign_prev FOREIGN KEY (previous_sales_executive_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_assign_new FOREIGN KEY (new_sales_executive_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_assign_by FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_special_pricing (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NULL,
  customer_group_id BIGINT UNSIGNED NULL,
  product_id BIGINT UNSIGNED NULL,
  category_id BIGINT UNSIGNED NULL,
  arrangement_type ENUM('contract_discount', 'special_quote_terms', 'group_pricing', 'rate_eligibility') NOT NULL DEFAULT 'contract_discount',
  title VARCHAR(180) NOT NULL,
  discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  special_terms VARCHAR(500) NULL,
  effective_from DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  effective_to DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  approved_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_cust_sp_price_scope (is_active, customer_id, customer_group_id, effective_from, effective_to),
  CONSTRAINT fk_cust_sp_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_sp_group FOREIGN KEY (customer_group_id) REFERENCES customer_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_sp_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_sp_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_sp_approved_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_sp_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_inquiries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inquiry_number VARCHAR(40) NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  prospect_name VARCHAR(160) NOT NULL,
  prospect_phone VARCHAR(30) NOT NULL,
  prospect_email VARCHAR(191) NULL,
  company_name VARCHAR(191) NULL,
  inquiry_source ENUM('website_contact', 'telephone', 'whatsapp', 'walk_in', 'email', 'referral', 'existing_customer') NOT NULL DEFAULT 'telephone',
  subject VARCHAR(200) NOT NULL,
  printing_requirements TEXT NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  estimated_quantity INT UNSIGNED NULL,
  expected_completion_date DATE NULL,
  assigned_sales_executive_id BIGINT UNSIGNED NULL,
  status ENUM('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'closed') NOT NULL DEFAULT 'new',
  follow_up_date DATE NULL,
  converted_quote_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cust_inquiry_num (inquiry_number),
  KEY idx_cust_inq_status (status, follow_up_date),
  KEY idx_cust_inq_exec (assigned_sales_executive_id, status),
  KEY idx_cust_inq_cust (customer_id),
  CONSTRAINT fk_cust_inq_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_inq_cat FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_inq_exec FOREIGN KEY (assigned_sales_executive_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_inq_quote FOREIGN KEY (converted_quote_id) REFERENCES custom_quotes (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_inq_created FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_communications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  inquiry_id BIGINT UNSIGNED NULL,
  quote_id BIGINT UNSIGNED NULL,
  order_id BIGINT UNSIGNED NULL,
  channel ENUM('telephone', 'in_person', 'email', 'whatsapp', 'website_inquiry', 'quotation_discussion', 'order_update', 'artwork_discussion', 'follow_up') NOT NULL DEFAULT 'telephone',
  direction ENUM('inbound', 'outbound', 'internal_summary') NOT NULL DEFAULT 'outbound',
  subject VARCHAR(200) NOT NULL,
  summary TEXT NOT NULL,
  communication_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  follow_up_required TINYINT(1) NOT NULL DEFAULT 0,
  next_follow_up_at DATETIME NULL,
  staff_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cust_comm_cust (customer_id, communication_at),
  KEY idx_cust_comm_staff (staff_user_id, communication_at),
  CONSTRAINT fk_cust_comm_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_comm_inq FOREIGN KEY (inquiry_id) REFERENCES customer_inquiries (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_comm_quote FOREIGN KEY (quote_id) REFERENCES custom_quotes (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_comm_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_comm_staff FOREIGN KEY (staff_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_follow_ups (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  inquiry_id BIGINT UNSIGNED NULL,
  quote_id BIGINT UNSIGNED NULL,
  order_id BIGINT UNSIGNED NULL,
  assigned_staff_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  follow_up_date DATE NOT NULL,
  follow_up_time TIME NULL,
  due_at DATETIME NOT NULL,
  priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  instructions TEXT NULL,
  status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  completion_notes TEXT NULL,
  completed_by BIGINT UNSIGNED NULL,
  completed_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_cust_fu_status_due (status, due_at),
  KEY idx_cust_fu_staff (assigned_staff_id, status, due_at),
  KEY idx_cust_fu_cust (customer_id, status),
  CONSTRAINT fk_cust_fu_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_fu_inq FOREIGN KEY (inquiry_id) REFERENCES customer_inquiries (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_fu_quote FOREIGN KEY (quote_id) REFERENCES custom_quotes (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_fu_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_fu_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cust_fu_completed_by FOREIGN KEY (completed_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_fu_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  document_uuid CHAR(36) NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  document_category ENUM('purchase_order', 'business_registration', 'customer_agreement', 'pricing_agreement', 'tax_registration', 'printing_requirement', 'other') NOT NULL DEFAULT 'other',
  title VARCHAR(180) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(180) NOT NULL,
  relative_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  notes VARCHAR(500) NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  uploaded_by BIGINT UNSIGNED NULL,
  archived_by BIGINT UNSIGNED NULL,
  archived_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cust_doc_uuid (document_uuid),
  KEY idx_cust_doc_cust (customer_id, is_archived, created_at),
  CONSTRAINT fk_cust_doc_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_doc_uploaded FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_doc_archived FOREIGN KEY (archived_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_service_issues (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  issue_number VARCHAR(40) NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NULL,
  category ENUM('order_inquiry', 'printing_quality', 'artwork_concern', 'delivery_concern', 'payment_inquiry', 'quotation_inquiry', 'product_specification', 'other') NOT NULL DEFAULT 'order_inquiry',
  subject VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  assigned_staff_id BIGINT UNSIGNED NULL,
  status ENUM('open', 'in_progress', 'awaiting_customer', 'resolved', 'closed') NOT NULL DEFAULT 'open',
  resolution_notes TEXT NULL,
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cust_issue_num (issue_number),
  KEY idx_cust_issue_status (status, priority, created_at),
  KEY idx_cust_issue_cust (customer_id),
  CONSTRAINT fk_cust_issue_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_issue_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_issue_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_issue_resolved_by FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_issue_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_account_link_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  previous_user_id BIGINT UNSIGNED NULL,
  new_user_id BIGINT UNSIGNED NULL,
  link_action ENUM('linked', 'unlinked', 'invitation_sent') NOT NULL,
  verification_method VARCHAR(80) NOT NULL,
  notes VARCHAR(500) NULL,
  performed_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cust_link_cust (customer_id, created_at),
  CONSTRAINT fk_cust_link_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cust_link_prev FOREIGN KEY (previous_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_link_new FOREIGN KEY (new_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cust_link_by FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0023', '0023_erp_dashboard_customers_crm.sql', '49e30dabb7b9575f51ddbfab63961619bce66a3cceab75d0a7842ae0bb3845c9', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0024_production_management_workflow.sql (SHA-256: c3b7152ff7cf832564f53361c3f644ee2d6059a27c5f36f35f082fe141adff8a)
-- 0024_production_management_workflow.sql
-- Phase 10: Complete Commercial Printing Production Management, Job Cards, Routing,
-- Machine Scheduling, Material Planning, Quality Control, Rework, Wastage, Packaging & Delivery Handover.
-- Preserves all Phase 01-09 tables, all 10 production_stages, and extends printing_machines & production tables.

ALTER TABLE printing_machines
  ADD COLUMN machine_category ENUM(
    'offset_press',
    'digital_press',
    'large_format_printer',
    'cutting_machine',
    'lamination_machine',
    'binding_machine',
    'die_cutting_machine',
    'packaging_equipment',
    'other'
  ) NOT NULL DEFAULT 'offset_press' AFTER machine_type,
  ADD COLUMN capacity_unit VARCHAR(40) NOT NULL DEFAULT 'impressions_per_hour' AFTER capacity_per_hour,
  ADD COLUMN setup_duration_minutes INT UNSIGNED NOT NULL DEFAULT 15 AFTER capacity_unit,
  ADD COLUMN operating_status ENUM(
    'available',
    'scheduled',
    'in_operation',
    'temporarily_unavailable',
    'under_maintenance',
    'out_of_service'
  ) NOT NULL DEFAULT 'available' AFTER is_active,
  ADD COLUMN operating_hours_json JSON NULL AFTER operating_status,
  ADD COLUMN operating_instructions TEXT NULL AFTER notes,
  ADD COLUMN maintenance_notes VARCHAR(500) NULL AFTER operating_instructions,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER maintenance_notes,
  ADD KEY idx_machines_status_cat (operating_status, machine_category, is_active),
  ADD CONSTRAINT fk_machines_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS machine_availability_windows (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  machine_id BIGINT UNSIGNED NOT NULL,
  window_type ENUM('maintenance', 'downtime', 'unavailable', 'available_override') NOT NULL DEFAULT 'downtime',
  reason_code ENUM(
    'machine_breakdown',
    'material_shortage',
    'power_interruption',
    'artwork_correction',
    'staff_unavailability',
    'maintenance',
    'quality_issue',
    'order_hold',
    'other'
  ) NOT NULL DEFAULT 'maintenance',
  job_card_id BIGINT UNSIGNED NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NULL,
  duration_minutes INT UNSIGNED NULL,
  notes VARCHAR(500) NOT NULL,
  resolution_notes VARCHAR(500) NULL,
  status ENUM('scheduled', 'active', 'resolved', 'cancelled') NOT NULL DEFAULT 'active',
  reported_by BIGINT UNSIGNED NULL,
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_mach_avail_window (machine_id, status, starts_at, ends_at),
  CONSTRAINT fk_mach_avail_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE CASCADE,
  CONSTRAINT fk_mach_avail_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE SET NULL,
  CONSTRAINT fk_mach_avail_rep FOREIGN KEY (reported_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_mach_avail_res FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE production_jobs
  MODIFY COLUMN priority ENUM('normal', 'high', 'urgent', 'scheduled', 'on_hold') NOT NULL DEFAULT 'normal',
  MODIFY COLUMN status ENUM(
    'draft_plan',
    'queued',
    'released',
    'in_progress',
    'on_hold',
    'awaiting_qc',
    'rework_required',
    'completed',
    'cancelled'
  ) NOT NULL DEFAULT 'queued',
  ADD COLUMN job_number VARCHAR(40) NULL AFTER id,
  ADD COLUMN idempotency_key VARCHAR(128) NULL AFTER job_number,
  ADD COLUMN order_item_id BIGINT UNSIGNED NULL AFTER order_id,
  ADD COLUMN customer_id BIGINT UNSIGNED NULL AFTER order_item_id,
  ADD COLUMN product_id BIGINT UNSIGNED NULL AFTER customer_id,
  ADD COLUMN job_type ENUM('standard', 'partial_batch', 'rework', 'reprint', 'outsourced') NOT NULL DEFAULT 'standard' AFTER product_id,
  ADD COLUMN parent_production_job_id BIGINT UNSIGNED NULL AFTER job_type,
  ADD COLUMN batch_label VARCHAR(80) NULL AFTER parent_production_job_id,
  ADD COLUMN required_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER batch_label,
  ADD COLUMN planned_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER required_quantity,
  ADD COLUMN printing_method VARCHAR(64) NULL AFTER planned_quantity,
  ADD COLUMN assigned_manager_id BIGINT UNSIGNED NULL AFTER printing_method,
  ADD COLUMN production_release_eligible TINYINT(1) NOT NULL DEFAULT 0 AFTER status,
  ADD COLUMN eligibility_snapshot_json JSON NULL AFTER production_release_eligible,
  ADD COLUMN blocking_reason VARCHAR(500) NULL AFTER eligibility_snapshot_json,
  ADD COLUMN priority_reason VARCHAR(500) NULL AFTER priority,
  ADD COLUMN hold_reason_code VARCHAR(64) NULL AFTER blocking_reason,
  ADD COLUMN hold_reason VARCHAR(500) NULL AFTER hold_reason_code,
  ADD COLUMN held_by BIGINT UNSIGNED NULL AFTER hold_reason,
  ADD COLUMN held_at DATETIME NULL AFTER held_by,
  ADD COLUMN resumed_by BIGINT UNSIGNED NULL AFTER held_at,
  ADD COLUMN resumed_at DATETIME NULL AFTER resumed_by,
  ADD COLUMN released_by BIGINT UNSIGNED NULL AFTER resumed_at,
  ADD COLUMN released_at DATETIME NULL AFTER released_by,
  ADD COLUMN completed_by BIGINT UNSIGNED NULL AFTER released_at,
  ADD COLUMN completed_at DATETIME NULL AFTER completed_by,
  ADD COLUMN handover_ready TINYINT(1) NOT NULL DEFAULT 0 AFTER completed_at,
  ADD COLUMN handover_confirmed_at DATETIME NULL AFTER handover_ready,
  ADD COLUMN handover_confirmed_by BIGINT UNSIGNED NULL AFTER handover_confirmed_at,
  ADD COLUMN handover_notes VARCHAR(500) NULL AFTER handover_confirmed_by,
  ADD UNIQUE KEY uq_prod_jobs_number (job_number),
  ADD UNIQUE KEY uq_prod_jobs_idemp (order_id, idempotency_key),
  ADD KEY idx_prod_jobs_item (order_item_id),
  ADD KEY idx_prod_jobs_manager (assigned_manager_id, status),
  ADD CONSTRAINT fk_prod_jobs_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_parent FOREIGN KEY (parent_production_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_mgr FOREIGN KEY (assigned_manager_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_held_by FOREIGN KEY (held_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_resumed_by FOREIGN KEY (resumed_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_rel_by FOREIGN KEY (released_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_comp_by FOREIGN KEY (completed_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_jobs_hand_by FOREIGN KEY (handover_confirmed_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE job_cards
  ADD COLUMN active_version_number INT UNSIGNED NOT NULL DEFAULT 1 AFTER job_card_number,
  ADD COLUMN customer_id BIGINT UNSIGNED NULL AFTER order_item_id,
  ADD COLUMN product_id BIGINT UNSIGNED NULL AFTER customer_id,
  ADD COLUMN sku_snapshot VARCHAR(64) NULL AFTER product_id,
  ADD COLUMN product_name_en_snapshot VARCHAR(180) NULL AFTER sku_snapshot,
  ADD COLUMN product_name_bn_snapshot VARCHAR(180) NULL AFTER product_name_en_snapshot,
  ADD COLUMN finished_dimensions VARCHAR(80) NULL AFTER product_name_bn_snapshot,
  ADD COLUMN paper_type_name VARCHAR(120) NULL AFTER paper_spec_summary,
  ADD COLUMN paper_gsm SMALLINT UNSIGNED NULL AFTER paper_type_name,
  ADD COLUMN parent_sheet_dimensions VARCHAR(80) NULL AFTER paper_gsm,
  ADD COLUMN printing_technology VARCHAR(64) NULL AFTER printing_spec_summary,
  ADD COLUMN printing_colors VARCHAR(64) NULL AFTER printing_technology,
  ADD COLUMN printing_sides VARCHAR(40) NULL AFTER printing_colors,
  ADD COLUMN page_count INT UNSIGNED NULL AFTER printing_sides,
  ADD COLUMN bleed_mm DECIMAL(6,2) NULL AFTER page_count,
  ADD COLUMN imposition_summary_json JSON NULL AFTER bleed_mm,
  ADD COLUMN plate_count_required INT UNSIGNED NULL AFTER imposition_summary_json,
  ADD COLUMN finishing_instructions TEXT NULL AFTER plate_count_required,
  ADD COLUMN packaging_instructions TEXT NULL AFTER finishing_instructions,
  ADD COLUMN qc_requirements TEXT NULL AFTER packaging_instructions,
  ADD COLUMN special_instructions TEXT NULL AFTER qc_requirements,
  ADD COLUMN approved_artwork_version_id BIGINT UNSIGNED NULL AFTER artwork_reference,
  ADD COLUMN production_package_id BIGINT UNSIGNED NULL AFTER approved_artwork_version_id,
  ADD COLUMN production_file_ids_json JSON NULL AFTER production_package_id,
  ADD COLUMN priority ENUM('normal', 'high', 'urgent', 'scheduled', 'on_hold') NOT NULL DEFAULT 'normal' AFTER current_stage_key,
  ADD COLUMN quantity_processed INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_target,
  ADD COLUMN quantity_accepted INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_processed,
  ADD COLUMN quantity_rejected INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_accepted,
  ADD COLUMN quantity_rework INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_rejected,
  ADD COLUMN quantity_wasted INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_rework,
  ADD COLUMN quantity_packaged INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_completed,
  ADD COLUMN quantity_delivery_ready INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_packaged,
  ADD COLUMN is_on_hold TINYINT(1) NOT NULL DEFAULT 0 AFTER quantity_delivery_ready,
  ADD COLUMN hold_reason_code VARCHAR(64) NULL AFTER is_on_hold,
  ADD COLUMN hold_reason VARCHAR(500) NULL AFTER hold_reason_code,
  ADD COLUMN qr_token VARCHAR(64) NULL AFTER hold_reason,
  ADD COLUMN assigned_qc_staff_id BIGINT UNSIGNED NULL AFTER assigned_to,
  ADD COLUMN assigned_packaging_staff_id BIGINT UNSIGNED NULL AFTER assigned_qc_staff_id,
  ADD COLUMN spec_snapshot_json JSON NULL AFTER internal_notes,
  ADD COLUMN planned_cost_json JSON NULL AFTER spec_snapshot_json,
  ADD COLUMN recorded_cost_json JSON NULL AFTER planned_cost_json,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER recorded_cost_json,
  ADD KEY idx_job_cards_job_stage (production_job_id, current_stage_key),
  ADD KEY idx_job_cards_hold (is_on_hold, current_stage_key),
  ADD CONSTRAINT fk_job_cards_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_job_cards_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_job_cards_art_ver FOREIGN KEY (approved_artwork_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_job_cards_prod_pkg FOREIGN KEY (production_package_id) REFERENCES artwork_production_packages (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_job_cards_qc_staff FOREIGN KEY (assigned_qc_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_job_cards_pkg_staff FOREIGN KEY (assigned_packaging_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_job_cards_upd_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS job_card_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  change_type ENUM('initial', 'instruction_update', 'material_override', 'change_control', 'rework_update') NOT NULL DEFAULT 'initial',
  change_reason VARCHAR(500) NULL,
  snapshot_json JSON NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_jc_ver_num (job_card_id, version_number),
  CONSTRAINT fk_jc_ver_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_jc_ver_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_routing_templates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_code VARCHAR(64) NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  product_id BIGINT UNSIGNED NULL,
  printing_technology VARCHAR(48) NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  operations_json JSON NOT NULL,
  qc_checklist_json JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prod_route_tpl_code (template_code),
  KEY idx_prod_route_tpl_scope (is_active, product_id, category_id, printing_technology),
  CONSTRAINT fk_prod_route_cat FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  CONSTRAINT fk_prod_route_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_route_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE production_tasks
  MODIFY COLUMN status ENUM(
    'pending',
    'ready',
    'in_progress',
    'paused',
    'completed',
    'blocked',
    'on_hold',
    'exception',
    'cancelled'
  ) NOT NULL DEFAULT 'pending',
  ADD COLUMN operation_type VARCHAR(64) NOT NULL DEFAULT 'general' AFTER stage_key,
  ADD COLUMN task_name_en VARCHAR(180) NOT NULL DEFAULT '' AFTER operation_type,
  ADD COLUMN task_name_bn VARCHAR(180) NULL AFTER task_name_en,
  ADD COLUMN sequence_order INT UNSIGNED NOT NULL DEFAULT 1 AFTER task_name_bn,
  ADD COLUMN depends_on_task_id BIGINT UNSIGNED NULL AFTER sequence_order,
  ADD COLUMN is_parallel_allowed TINYINT(1) NOT NULL DEFAULT 0 AFTER depends_on_task_id,
  ADD COLUMN is_mandatory TINYINT(1) NOT NULL DEFAULT 1 AFTER is_parallel_allowed,
  ADD COLUMN machine_id BIGINT UNSIGNED NULL AFTER assigned_staff_id,
  ADD COLUMN planned_start DATETIME NULL AFTER status,
  ADD COLUMN planned_end DATETIME NULL AFTER planned_start,
  ADD COLUMN paused_at DATETIME NULL AFTER started_at,
  ADD COLUMN actual_duration_seconds INT UNSIGNED NOT NULL DEFAULT 0 AFTER completed_at,
  ADD COLUMN planned_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER actual_duration_seconds,
  ADD COLUMN processed_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER planned_quantity,
  ADD COLUMN accepted_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER processed_quantity,
  ADD COLUMN rejected_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER accepted_quantity,
  ADD COLUMN operation_details_json JSON NULL AFTER rejected_quantity,
  ADD COLUMN completion_requirements VARCHAR(500) NULL AFTER notes,
  ADD COLUMN exception_reason VARCHAR(500) NULL AFTER completion_requirements,
  ADD COLUMN is_outsourced TINYINT(1) NOT NULL DEFAULT 0 AFTER exception_reason,
  ADD COLUMN outsourced_supplier_name VARCHAR(180) NULL AFTER is_outsourced,
  ADD COLUMN outsourced_expected_return DATE NULL AFTER outsourced_supplier_name,
  ADD COLUMN outsourced_sent_qty INT UNSIGNED NULL AFTER outsourced_expected_return,
  ADD COLUMN outsourced_received_qty INT UNSIGNED NULL AFTER outsourced_sent_qty,
  ADD COLUMN outsourced_cost_estimate DECIMAL(12,2) NULL AFTER outsourced_received_qty,
  ADD KEY idx_prod_tasks_seq (job_card_id, sequence_order),
  ADD KEY idx_prod_tasks_machine (machine_id, status),
  ADD CONSTRAINT fk_prod_tasks_dep FOREIGN KEY (depends_on_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_tasks_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL;

ALTER TABLE production_schedules
  MODIFY COLUMN machine_id BIGINT UNSIGNED NULL,
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER job_card_id,
  ADD COLUMN assigned_staff_id BIGINT UNSIGNED NULL AFTER machine_id,
  ADD COLUMN estimated_duration_minutes INT UNSIGNED NULL AFTER scheduled_end,
  ADD COLUMN priority ENUM('normal', 'high', 'urgent', 'scheduled', 'on_hold') NOT NULL DEFAULT 'normal' AFTER estimated_duration_minutes,
  ADD COLUMN schedule_status ENUM('scheduled', 'in_progress', 'completed', 'rescheduled', 'cancelled') NOT NULL DEFAULT 'scheduled' AFTER priority,
  ADD COLUMN conflict_override_reason VARCHAR(500) NULL AFTER schedule_status,
  ADD COLUMN conflict_override_by BIGINT UNSIGNED NULL AFTER conflict_override_reason,
  ADD COLUMN notes VARCHAR(500) NULL AFTER conflict_override_by,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD KEY idx_prod_sched_staff (assigned_staff_id, scheduled_start, scheduled_end),
  ADD KEY idx_prod_sched_status (schedule_status, scheduled_start),
  ADD CONSTRAINT fk_prod_sched_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_prod_sched_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_sched_ovr_by FOREIGN KEY (conflict_override_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE production_material_requirements
  MODIFY COLUMN inventory_item_id BIGINT UNSIGNED NULL,
  ADD COLUMN material_code VARCHAR(64) NULL AFTER inventory_item_id,
  ADD COLUMN material_name VARCHAR(180) NOT NULL DEFAULT '' AFTER material_code,
  ADD COLUMN material_category ENUM(
    'paper',
    'cardstock',
    'printing_material',
    'ink',
    'plate',
    'lamination_film',
    'binding_material',
    'adhesive',
    'packaging_material',
    'other'
  ) NOT NULL DEFAULT 'paper' AFTER material_name,
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER material_category,
  ADD COLUMN measurement_unit_code VARCHAR(24) NOT NULL DEFAULT 'sheet' AFTER production_task_id,
  ADD COLUMN net_required_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER measurement_unit_code,
  ADD COLUMN planned_wastage_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER net_required_quantity,
  ADD COLUMN setup_wastage_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER planned_wastage_quantity,
  ADD COLUMN reserved_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER planned_quantity,
  ADD COLUMN issued_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER reserved_quantity,
  ADD COLUMN returned_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER consumed_quantity,
  ADD COLUMN wasted_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER returned_quantity,
  ADD COLUMN availability_status ENUM('verified_available', 'partially_available', 'unavailable', 'unverified') NOT NULL DEFAULT 'unverified' AFTER wasted_quantity,
  ADD COLUMN source_calculation_ref VARCHAR(120) NULL AFTER availability_status,
  ADD COLUMN imposition_override_json JSON NULL AFTER source_calculation_ref,
  ADD COLUMN override_reason VARCHAR(500) NULL AFTER imposition_override_json,
  ADD COLUMN overridden_by BIGINT UNSIGNED NULL AFTER override_reason,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD KEY idx_prod_mat_card_cat (job_card_id, material_category),
  ADD CONSTRAINT fk_prod_mat_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_mat_ovr_by FOREIGN KEY (overridden_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS production_material_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  material_requirement_id BIGINT UNSIGNED NOT NULL,
  request_type ENUM(
    'reserve',
    'release_reservation',
    'issue',
    'additional_issue',
    'return',
    'consumption_confirm',
    'wastage'
  ) NOT NULL,
  stock_movement_type_key VARCHAR(40) NOT NULL,
  requested_quantity DECIMAL(14,4) NOT NULL,
  measurement_unit_code VARCHAR(24) NOT NULL DEFAULT 'sheet',
  status ENUM('requested', 'pending_phase_11_inventory', 'approved', 'rejected', 'cancelled') NOT NULL DEFAULT 'pending_phase_11_inventory',
  notes VARCHAR(500) NULL,
  requested_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_mat_req_card (job_card_id, status),
  CONSTRAINT fk_prod_mat_req_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_mat_req_item FOREIGN KEY (material_requirement_id) REFERENCES production_material_requirements (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_mat_req_type FOREIGN KEY (stock_movement_type_key) REFERENCES stock_movement_types (type_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_mat_req_user FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE production_logs
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER job_card_id,
  ADD COLUMN machine_id BIGINT UNSIGNED NULL AFTER stage_key,
  ADD COLUMN processed_quantity INT UNSIGNED NULL AFTER message,
  ADD COLUMN accepted_quantity INT UNSIGNED NULL AFTER processed_quantity,
  ADD COLUMN rejected_quantity INT UNSIGNED NULL AFTER accepted_quantity,
  ADD COLUMN duration_seconds INT UNSIGNED NULL AFTER rejected_quantity,
  ADD COLUMN metadata_json JSON NULL AFTER duration_seconds,
  ADD COLUMN correction_of_log_id BIGINT UNSIGNED NULL AFTER metadata_json,
  ADD COLUMN correction_reason VARCHAR(500) NULL AFTER correction_of_log_id,
  ADD KEY idx_prod_logs_task (production_task_id, created_at),
  ADD CONSTRAINT fk_prod_logs_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_logs_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_prod_logs_corr FOREIGN KEY (correction_of_log_id) REFERENCES production_logs (id) ON DELETE SET NULL;

ALTER TABLE quality_control_records
  ADD COLUMN inspection_number VARCHAR(40) NULL AFTER id,
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER job_card_id,
  ADD COLUMN batch_label VARCHAR(80) NULL AFTER production_task_id,
  ADD COLUMN approved_artwork_version_id BIGINT UNSIGNED NULL AFTER inspector_id,
  ADD COLUMN inspection_type ENUM('in_process', 'post_printing', 'post_finishing', 'final_quality', 'batch', 'rework') NOT NULL DEFAULT 'final_quality' AFTER approved_artwork_version_id,
  ADD COLUMN inspected_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER result,
  ADD COLUMN accepted_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER inspected_quantity,
  ADD COLUMN rejected_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER accepted_quantity,
  ADD COLUMN checklist_results_json JSON NULL AFTER defect_notes,
  ADD COLUMN corrective_action TEXT NULL AFTER checklist_results_json,
  ADD COLUMN status ENUM('draft', 'finalized') NOT NULL DEFAULT 'draft' AFTER corrective_action,
  ADD COLUMN finalized_by BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN finalized_at DATETIME NULL AFTER finalized_by,
  ADD COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER inspected_at,
  ADD UNIQUE KEY uq_qc_number (inspection_number),
  ADD KEY idx_qc_card_status (job_card_id, status, inspection_type),
  ADD CONSTRAINT fk_qc_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_qc_art_ver FOREIGN KEY (approved_artwork_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_qc_final_by FOREIGN KEY (finalized_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS quality_defects (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  qc_record_id BIGINT UNSIGNED NOT NULL,
  job_card_id BIGINT UNSIGNED NOT NULL,
  production_task_id BIGINT UNSIGNED NULL,
  defect_category VARCHAR(80) NOT NULL,
  severity ENUM('minor', 'major', 'critical') NOT NULL DEFAULT 'major',
  affected_quantity INT UNSIGNED NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  recommended_action VARCHAR(500) NULL,
  status ENUM('open', 'in_rework', 'resolved', 'accepted_with_concession') NOT NULL DEFAULT 'open',
  reviewed_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qc_defects_card (job_card_id, status, severity),
  CONSTRAINT fk_qc_defects_qc FOREIGN KEY (qc_record_id) REFERENCES quality_control_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_qc_defects_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_qc_defects_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  CONSTRAINT fk_qc_defects_rev FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quality_inspection_evidence (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  evidence_uuid CHAR(36) NOT NULL,
  qc_record_id BIGINT UNSIGNED NOT NULL,
  job_card_id BIGINT UNSIGNED NOT NULL,
  defect_id BIGINT UNSIGNED NULL,
  evidence_type ENUM('inspection_photo', 'defect_photo', 'measurement_record', 'sample_ref', 'supporting_doc') NOT NULL DEFAULT 'inspection_photo',
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(180) NOT NULL,
  relative_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  notes VARCHAR(500) NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_qc_evid_uuid (evidence_uuid),
  KEY idx_qc_evid_qc (qc_record_id, is_archived),
  CONSTRAINT fk_qc_evid_qc FOREIGN KEY (qc_record_id) REFERENCES quality_control_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_qc_evid_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_qc_evid_defect FOREIGN KEY (defect_id) REFERENCES quality_defects (id) ON DELETE SET NULL,
  CONSTRAINT fk_qc_evid_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE rework_records
  ADD COLUMN rework_number VARCHAR(40) NULL AFTER id,
  ADD COLUMN defect_id BIGINT UNSIGNED NULL AFTER qc_record_id,
  ADD COLUMN affected_quantity INT UNSIGNED NOT NULL DEFAULT 0 AFTER reason,
  ADD COLUMN corrective_operations_json JSON NULL AFTER affected_quantity,
  ADD COLUMN assigned_staff_id BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN scheduled_start DATETIME NULL AFTER assigned_staff_id,
  ADD COLUMN scheduled_end DATETIME NULL AFTER scheduled_start,
  ADD COLUMN material_requirements_json JSON NULL AFTER scheduled_end,
  ADD COLUMN rework_qc_record_id BIGINT UNSIGNED NULL AFTER material_requirements_json,
  ADD COLUMN requires_artwork_reapproval TINYINT(1) NOT NULL DEFAULT 0 AFTER rework_qc_record_id,
  ADD COLUMN rework_cost_estimate DECIMAL(12,2) NULL AFTER requires_artwork_reapproval,
  ADD COLUMN resolution_notes TEXT NULL AFTER rework_cost_estimate,
  ADD COLUMN resolved_by BIGINT UNSIGNED NULL AFTER resolved_at,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER resolved_by,
  ADD UNIQUE KEY uq_rework_number (rework_number),
  ADD KEY idx_rework_card_status (job_card_id, status),
  ADD CONSTRAINT fk_rework_defect FOREIGN KEY (defect_id) REFERENCES quality_defects (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_rework_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_rework_qc_after FOREIGN KEY (rework_qc_record_id) REFERENCES quality_control_records (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_rework_res_by FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS reprint_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reprint_number VARCHAR(40) NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  production_job_id BIGINT UNSIGNED NOT NULL,
  job_card_id BIGINT UNSIGNED NOT NULL,
  reprint_category ENUM('internal_correction', 'quality_reprint', 'customer_additional', 'customer_spec_change') NOT NULL DEFAULT 'quality_reprint',
  reason VARCHAR(500) NOT NULL,
  reprint_quantity INT UNSIGNED NOT NULL,
  approved_artwork_version_id BIGINT UNSIGNED NULL,
  material_requirements_json JSON NULL,
  estimated_cost DECIMAL(12,2) NULL,
  customer_chargeable TINYINT(1) NOT NULL DEFAULT 0,
  order_adjustment_id BIGINT UNSIGNED NULL,
  status ENUM('requested', 'approved', 'rejected', 'job_created', 'completed') NOT NULL DEFAULT 'requested',
  requested_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_job_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reprint_num (reprint_number),
  KEY idx_reprint_order_status (order_id, status),
  CONSTRAINT fk_reprint_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_reprint_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE RESTRICT,
  CONSTRAINT fk_reprint_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_reprint_art_ver FOREIGN KEY (approved_artwork_version_id) REFERENCES artwork_versions (id) ON DELETE SET NULL,
  CONSTRAINT fk_reprint_adj FOREIGN KEY (order_adjustment_id) REFERENCES order_adjustments (id) ON DELETE SET NULL,
  CONSTRAINT fk_reprint_req_by FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_reprint_app_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_reprint_new_job FOREIGN KEY (created_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE wastage_records
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER job_card_id,
  ADD COLUMN material_requirement_id BIGINT UNSIGNED NULL AFTER production_task_id,
  ADD COLUMN wastage_type ENUM('setup', 'printing', 'material_defect', 'cutting', 'finishing', 'rejected_production', 'rework', 'other') NOT NULL DEFAULT 'printing' AFTER material_requirement_id,
  ADD COLUMN is_planned TINYINT(1) NOT NULL DEFAULT 0 AFTER wastage_type,
  ADD COLUMN measurement_unit_code VARCHAR(24) NOT NULL DEFAULT 'sheet' AFTER wastage_quantity,
  ADD COLUMN reviewed_by BIGINT UNSIGNED NULL AFTER reported_by,
  ADD COLUMN reviewed_at DATETIME NULL AFTER reviewed_by,
  ADD COLUMN supporting_notes TEXT NULL AFTER reason,
  ADD KEY idx_wastage_card_type (job_card_id, wastage_type, reported_at),
  ADD CONSTRAINT fk_wastage_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_wastage_mat_req FOREIGN KEY (material_requirement_id) REFERENCES production_material_requirements (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_wastage_rev_by FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE production_status_history
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER job_card_id,
  ADD COLUMN transition_reason VARCHAR(500) NULL AFTER changed_by,
  ADD COLUMN quantity_snapshot_json JSON NULL AFTER notes,
  ADD COLUMN is_customer_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER quantity_snapshot_json,
  ADD COLUMN metadata_json JSON NULL AFTER is_customer_visible,
  ADD KEY idx_prod_hist_card_time (job_card_id, created_at),
  ADD CONSTRAINT fk_prod_hist_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS production_packages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  package_code VARCHAR(40) NOT NULL,
  packaging_type VARCHAR(80) NOT NULL DEFAULT 'carton',
  packaging_instructions TEXT NULL,
  units_per_package INT UNSIGNED NOT NULL DEFAULT 1,
  package_count INT UNSIGNED NOT NULL DEFAULT 1,
  total_packaged_quantity INT UNSIGNED NOT NULL DEFAULT 0,
  length_cm DECIMAL(8,2) NULL,
  width_cm DECIMAL(8,2) NULL,
  height_cm DECIMAL(8,2) NULL,
  weight_kg DECIMAL(8,3) NULL,
  packaging_material_notes VARCHAR(500) NULL,
  status ENUM('preparing', 'packaged', 'handover_ready') NOT NULL DEFAULT 'preparing',
  packaged_by BIGINT UNSIGNED NULL,
  packaged_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prod_pkg_code (package_code),
  KEY idx_prod_pkg_card (job_card_id, status),
  CONSTRAINT fk_prod_pkg_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_pkg_user FOREIGN KEY (packaged_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_staff_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  production_task_id BIGINT UNSIGNED NULL,
  assignment_role ENUM('production_manager', 'machine_operator', 'printing_staff', 'finishing_staff', 'quality_control', 'packaging_staff') NOT NULL,
  previous_staff_id BIGINT UNSIGNED NULL,
  assigned_staff_id BIGINT UNSIGNED NULL,
  assigned_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_assign_card (job_card_id, created_at),
  KEY idx_prod_assign_staff (assigned_staff_id, created_at),
  CONSTRAINT fk_prod_assign_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_assign_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  CONSTRAINT fk_prod_assign_prev FOREIGN KEY (previous_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_prod_assign_new FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_prod_assign_by FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_cost_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  cost_stage ENUM('quoted_estimated', 'planned', 'recorded_operational') NOT NULL DEFAULT 'planned',
  cost_category ENUM('material', 'printing', 'machine_setup', 'machine_operating', 'labor', 'finishing', 'outsourced', 'packaging', 'wastage', 'rework') NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(12,2) NULL,
  valuation_status ENUM('calculated', 'manual_estimate', 'unavailable_pending_phase11', 'verified') NOT NULL DEFAULT 'calculated',
  source_ref VARCHAR(120) NULL,
  recorded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_prod_cost_card (job_card_id, cost_stage, cost_category),
  CONSTRAINT fk_prod_cost_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_cost_user FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_change_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  change_type ENUM(
    'machine_reassignment',
    'staff_reassignment',
    'schedule_change',
    'material_substitution',
    'quantity_adjustment',
    'finishing_adjustment',
    'file_replacement'
  ) NOT NULL,
  previous_value_json JSON NULL,
  requested_value_json JSON NOT NULL,
  reason VARCHAR(500) NOT NULL,
  requires_customer_reapproval TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('applied', 'pending_approval', 'approved', 'rejected') NOT NULL DEFAULT 'applied',
  requested_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_chg_card (job_card_id, created_at),
  CONSTRAINT fk_prod_chg_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_chg_req_by FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_prod_chg_app_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0024', '0024_production_management_workflow.sql', 'c3b7152ff7cf832564f53361c3f644ee2d6059a27c5f36f35f082fe141adff8a', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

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

-- >>> ESSENTIAL SEED: 0006_catalog_permissions_and_materials.sql (SHA-256: fda84f7f7b96c5789897eb03ef9e7c363860956c25b1d187cea69de4aa0afabb)
-- 0006_catalog_permissions_and_materials.sql
-- Phase 05: Granular Product & Category Permissions + Reusable Printing Configuration Definitions
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake products or prices.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('products.publish', 'product_management', 'Publish & Unpublish Products', 'পণ্য প্রকাশ ও অপ্রকাশ', 'Publish validated products to storefront or unpublish'),
  ('products.restore', 'product_management', 'Restore Archived Products', 'আর্কাইভকৃত পণ্য পুনরুদ্ধার', 'Restore archived products back to draft or inactive state'),
  ('products.manage_images', 'product_management', 'Manage Product Images', 'পণ্যের ছবি পরিচালনা', 'Upload, reorder, set primary, and remove product gallery images'),
  ('products.manage_specifications', 'product_management', 'Manage Printing Specifications', 'প্রিন্টিং স্পেসিফিকেশন পরিচালনা', 'Configure product printing dimensions, materials, and guidelines'),
  ('products.manage_options', 'product_management', 'Manage Product Options & Rules', 'পণ্যের অপশন ও শর্ত পরিচালনা', 'Configure dynamic options, option values, and conditional visibility rules'),
  ('products.manage_variants', 'product_management', 'Manage Product Variants', 'পণ্যের ভ্যারিয়েন্ট পরিচালনা', 'Create and maintain SKU variants and attribute combinations'),
  ('categories.view', 'product_management', 'View Categories', 'ক্যাটাগরি দেখা', 'View hierarchical product categories and subcategories'),
  ('categories.create', 'product_management', 'Create Categories', 'ক্যাটাগরি তৈরি', 'Create new categories and nested subcategories'),
  ('categories.update', 'product_management', 'Edit Categories & Hierarchy', 'ক্যাটাগরি ও ক্রম সম্পাদনা', 'Edit category metadata, display order, visibility, and parent assignment'),
  ('categories.archive', 'product_management', 'Archive & Restore Categories', 'ক্যাটাগরি আর্কাইভ ও পুনরুদ্ধার', 'Safely archive unused categories and restore archived categories'),
  ('categories.manage_images', 'product_management', 'Manage Category Images', 'ক্যাটাগরির ছবি পরিচালনা', 'Upload and update category showcase images')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full catalog & category management permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'products.publish', 'products.restore', 'products.manage_images',
  'products.manage_specifications', 'products.manage_options', 'products.manage_variants',
  'categories.view', 'categories.create', 'categories.update',
  'categories.archive', 'categories.manage_images'
) WHERE r.role_key = 'admin';

-- Manager & Sales Executive receive read-only category view
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN ('categories.view')
WHERE r.role_key IN ('manager', 'sales_executive', 'production_manager', 'customer');

-- Designer can inspect product specs & upload/manage product images when authorized
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'products.view', 'categories.view', 'products.manage_images', 'products.manage_specifications'
) WHERE r.role_key = 'designer';

-- Reusable Printing Specification Definitions (No Fake Products)
INSERT INTO product_specification_templates (spec_key, spec_group, label_en, label_bn, placeholder_en, placeholder_bn, sort_order, is_active) VALUES
  ('finished_width', 'dimensions', 'Finished Width', 'প্রস্তুত প্রস্থ', 'e.g. 3.5 in / 8.5 in', 'যেমন ৩.৫ ইঞ্চি / ৮.৫ ইঞ্চি', 1, 1),
  ('finished_height', 'dimensions', 'Finished Height', 'প্রস্তুত উচ্চতা', 'e.g. 2.0 in / 11.0 in', 'যেমন ২.০ ইঞ্চি / ১১.০ ইঞ্চি', 2, 1),
  ('standard_paper_size', 'dimensions', 'Standard Paper Size', 'স্ট্যান্ডার্ড কাগজের মাপ', 'e.g. A4, A5, Royal, Demy', 'যেমন A4, A5, রয়্যাল, ডিমাই', 3, 1),
  ('paper_type', 'paper_material', 'Paper / Material Type', 'কাগজ বা উপকরণের ধরন', 'e.g. Art Card, Art Paper, Kraft', 'যেমন আর্ট কার্ড, আর্ট পেপার, ক্রাফট', 4, 1),
  ('paper_gsm', 'paper_material', 'Paper GSM Weight', 'কাগজের জিএসএম', 'e.g. 80 / 120 / 300 / 350 GSM', 'যেমন ৮০ / ১২০ / ৩০০ / ৩৫০ GSM', 5, 1),
  ('printing_technology', 'printing', 'Printing Process', 'প্রিন্টিং প্রযুক্তি', 'e.g. CMYK Offset / Digital Press', 'যেমন CMYK অফসেট / ডিজিটাল প্রেস', 6, 1),
  ('printing_sides', 'printing', 'Printing Sides', 'প্রিন্টের পাশ', 'e.g. Single-Sided or Double-Sided', 'যেমন একপাশ বা দুইপাশ', 7, 1),
  ('color_mode', 'printing', 'Color Mode', 'কালার মোড', 'e.g. CMYK 4-Color / Monochrome', 'যেমন CMYK ৪-রং / সাদা-কালো', 8, 1),
  ('bleed_requirements', 'artwork', 'Bleed Allowance', 'ব্লিড মাপ', 'e.g. 3 mm on all four edges', 'যেমন চারপাশে ৩ মিমি অতিরিক্ত', 9, 1),
  ('safe_area_margin', 'artwork', 'Safe Area Margin', 'নিরাপদ মার্জিন', 'e.g. Keep text 4-5 mm inside trim', 'যেমন লেখা কাটিং লাইনের ৪-৫ মিমি ভেতরে', 10, 1),
  ('resolution_dpi', 'artwork', 'Minimum Resolution', 'ন্যূনতম রেজোলিউশন', 'e.g. 300 DPI CMYK Print-Ready PDF', 'যেমন ৩০০ DPI CMYK প্রিন্ট-রেডি PDF', 11, 1),
  ('page_count', 'dimensions', 'Page Count', 'পৃষ্ঠা সংখ্যা', 'e.g. 16 / 32 / Multiples of 4', 'যেমন ১৬ / ৩২ / ৪-এর গুণিতক', 12, 1),
  ('binding_type', 'finishing', 'Binding Type', 'বাঁধাই ধরন', 'e.g. Saddle Stitch / Perfect Binding', 'যেমন স্যাডল স্টিচ / পারফেক্ট বাইন্ডিং', 13, 1),
  ('folding_type', 'finishing', 'Folding Style', 'ভাঁজের ধরন', 'e.g. Bi-Fold / Tri-Fold / Z-Fold', 'যেমন বাই-ফোল্ড / ট্রাই-ফোল্ড', 14, 1),
  ('lamination_type', 'finishing', 'Lamination / Coating', 'ল্যামিনেশন ও কোটিং', 'e.g. Matte / Gloss / Spot UV', 'যেমন ম্যাট / গ্লসি / স্পট ইউভি', 15, 1),
  ('packaging_requirements', 'packaging', 'Packaging Standard', 'প্যাকেজিং মান', 'e.g. Shrink-wrapped in 100-piece bundles', 'যেমন প্রতি ১০০ পিসে শ্রিঙ্ক-র‍্যাপ', 16, 1)
ON DUPLICATE KEY UPDATE
  spec_group = VALUES(spec_group),
  label_en = VALUES(label_en),
  label_bn = VALUES(label_bn),
  placeholder_en = VALUES(placeholder_en),
  placeholder_bn = VALUES(placeholder_bn),
  sort_order = VALUES(sort_order),
  is_active = VALUES(is_active);

-- Reusable Printing Paper Types (Configuration Definitions Only — Zero Fake Rates)
INSERT INTO paper_types (code, name_en, name_bn, description, is_active) VALUES
  ('art_paper', 'Art Paper', 'আর্ট পেপার', 'Coated gloss/matte paper for flyers, brochures, and magazines', 1),
  ('art_card', 'Art Card', 'আর্ট কার্ড', 'Heavyweight coated card stock for business cards, covers, and boxes', 1),
  ('offset_paper', 'Offset Paper', 'অফসেট কাগজ', 'Uncoated bright white sheet for letterheads, books, and pads', 1),
  ('duplex_board', 'Duplex Board', 'ডুপ্লেক্স বোর্ড', 'Rigid packaging board for retail cartons and product boxes', 1),
  ('kraft_paper', 'Kraft Paper', 'ক্রাফট পেপার', 'Eco-friendly brown kraft stock for bags, tags, and sleeves', 1),
  ('ivory_card', 'Ivory Card', 'আইভরি কার্ড', 'Smooth uncoated premium card stock for invitations and stationery', 1),
  ('adhesive_vinyl', 'Adhesive Vinyl / Sticker', 'আঠালো ভিনাইল ও স্টিকার', 'Self-adhesive indoor/outdoor sheet and label stock', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description),
  is_active = VALUES(is_active);

-- Reusable Printing Finishing Options (Configuration Definitions Only — Zero Fake Rates)
INSERT INTO finishing_options (code, category, name_en, name_bn, is_active) VALUES
  ('no_lamination', 'lamination', 'No Lamination', 'ল্যামিনেশন ছাড়া', 1),
  ('matte_lamination', 'lamination', 'Matte Lamination', 'ম্যাট ল্যামিনেশন', 1),
  ('gloss_lamination', 'lamination', 'Gloss Lamination', 'গ্লসি ল্যামিনেশন', 1),
  ('spot_uv', 'lamination', 'Spot UV Coating', 'স্পট ইউভি কোটিং', 1),
  ('die_cutting', 'cutting', 'Custom Die-Cutting', 'কাস্টম ডাই-কাটিং', 1),
  ('creasing_scoring', 'cutting', 'Creasing & Scoring', 'ক্রিজিং ও স্কোরিং', 1),
  ('saddle_stitch', 'binding', 'Saddle Stitch Binding', 'স্যাডল স্টিচ বাইন্ডিং', 1),
  ('perfect_binding', 'binding', 'Perfect Binding (Glue)', 'পারফেক্ট বাইন্ডিং', 1),
  ('spiral_wire_o', 'binding', 'Spiral / Wire-O Binding', 'স্পাইরাল ওয়্যার-ও বাইন্ডিং', 1),
  ('hardcover_binding', 'binding', 'Hardcover Case Binding', 'হার্ডকভার বাঁধাই', 1),
  ('custom_design_assist', 'design', 'Design Layout Assistance', 'ডিজাইন লেআউট সহায়তা', 1),
  ('urgent_production', 'urgent', 'Urgent Priority Production', 'জরুরি প্রোডাকশন সুবিধা', 1)
ON DUPLICATE KEY UPDATE
  category = VALUES(category),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  is_active = VALUES(is_active);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0006', '0006_catalog_permissions_and_materials.sql', 'fda84f7f7b96c5789897eb03ef9e7c363860956c25b1d187cea69de4aa0afabb', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0007_pricing_permissions.sql (SHA-256: ead74c07a4a08cbf0956d56ba6289ab5cebda0497ec84fce6186d633cefc5200)
-- 0007_pricing_permissions.sql
-- Phase 06: Granular Dynamic Pricing Engine Permissions (Zero Fake Rates / Zero Fake Rules)
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE).

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('pricing.manage_paper_rates', 'pricing_engine', 'Manage Paper & Material Rates', 'কাগজ ও উপকরণের দর পরিচালনা', 'Create, update, and retire historical paper/material sheet and ream rates'),
  ('pricing.manage_machines', 'pricing_engine', 'Manage Printing Machines', 'প্রিন্টিং মেশিন পরিচালনা', 'Configure press machine bounds, capacities, setup charges, and technologies'),
  ('pricing.manage_printing_rates', 'pricing_engine', 'Manage Printing Rates', 'প্রিন্টিং দর পরিচালনা', 'Configure color, side, impression, and technology printing rates'),
  ('pricing.manage_finishing_rates', 'pricing_engine', 'Manage Finishing Rates', 'ফিনিশিং দর পরিচালনা', 'Configure lamination, cutting, binding, and post-press rate rules'),
  ('pricing.manage_rules', 'pricing_engine', 'Configure Pricing Rules & Tiers', 'প্রাইসিং নিয়ম ও টায়ার পরিচালনা', 'Build declarative pricing rules, quantity tiers, imposition settings, and production cost items'),
  ('pricing.publish_rules', 'pricing_engine', 'Publish & Retire Pricing Rules', 'প্রাইসিং নিয়ম প্রকাশ ও অবসর', 'Publish, schedule, restore, and retire immutable pricing rule versions'),
  ('pricing.manage_discounts', 'pricing_engine', 'Manage Pricing Discounts', 'মূল্যছাড় নিয়ম পরিচালনা', 'Configure product, category, quantity, and customer-group discount precedence'),
  ('pricing.manage_tax_rates', 'pricing_engine', 'Manage Tax & VAT Rules', 'কর ও ভ্যাট নিয়ম পরিচালনা', 'Configure inclusive or exclusive tax rates and tax-exempt product settings'),
  ('pricing.view_costs', 'pricing_engine', 'View Internal Production Costs', 'অভ্যন্তরীণ উৎপাদন খরচ দেখা', 'View confidential raw paper purchase rates, spoilage, labor, and machine cost breakdowns'),
  ('pricing.view_margins', 'pricing_engine', 'View Profit Margins & Markups', 'লাভের মার্জিন ও মার্কআপ দেখা', 'View confidential profit markup percentages, gross margins, and net margin totals'),
  ('pricing.calculate_internal', 'pricing_engine', 'Run Internal Cost Calculator', 'অভ্যন্তরীণ মূল্য ক্যালকুলেটর ব্যবহার', 'Run internal quotation simulations inspecting production costs, imposition, and selling prices'),
  ('pricing.override_price', 'pricing_engine', 'Apply Authorized Price Overrides', 'অনুমোদিত মূল্য সমন্বয় প্রয়োগ', 'Simulate or apply authorized custom selling price adjustments with below-cost warnings'),
  ('pricing.view_audit', 'pricing_engine', 'View Pricing Audit & Version History', 'প্রাইসিং অডিট ও সংস্করণ ইতিহাস দেখা', 'Inspect rate change history, rule version snapshots, and audit logs')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full operational pricing control
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.manage', 'pricing.manage_paper_rates', 'pricing.manage_machines',
  'pricing.manage_printing_rates', 'pricing.manage_finishing_rates', 'pricing.manage_rules',
  'pricing.publish_rules', 'pricing.manage_discounts', 'pricing.manage_tax_rates',
  'pricing.view_costs', 'pricing.view_margins', 'pricing.calculate_internal',
  'pricing.override_price', 'pricing.view_audit'
) WHERE r.role_key = 'admin';

-- Manager receives full visibility, rule setup, and internal cost simulation without manual below-cost override by default
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.manage_rules', 'pricing.manage_discounts',
  'pricing.view_costs', 'pricing.view_margins', 'pricing.calculate_internal', 'pricing.view_audit'
) WHERE r.role_key = 'manager';

-- Sales Executive can inspect public pricing & run internal quotation simulations without viewing raw supplier purchase costs or modifying master rates
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.calculate_internal'
) WHERE r.role_key = 'sales_executive';

-- Accountant can inspect internal costs, margins, tax rules, and pricing audit history without modifying press/rule definitions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.manage_tax_rates', 'pricing.view_costs', 'pricing.view_margins', 'pricing.view_audit'
) WHERE r.role_key = 'accountant';

-- Production Manager can inspect pricing views and costs for planning without changing selling markups or tax rules
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.view_costs'
) WHERE r.role_key = 'production_manager';
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0007', '0007_pricing_permissions.sql', 'ead74c07a4a08cbf0956d56ba6289ab5cebda0497ec84fce6186d633cefc5200', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0008_phase07_permissions.sql (SHA-256: 34785dcca395ed09e05b4f657baba6a70a7c46aac2d320d4b048c8c7e5f39fa1)
-- 0008_phase07_permissions.sql
-- Phase 07: Granular Order Management, Quotation & Coupon Permissions + Configurable Sequence Prefixes
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake orders, quotes, coupons, or customers.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('orders.change_status', 'ecommerce_orders', 'Update Order Workflow Status', 'অর্ডারের অবস্থা পরিবর্তন', 'Advance orders through validated operational workflow stages'),
  ('orders.assign', 'ecommerce_orders', 'Assign Orders to Staff', 'অর্ডার স্টাফ বরাদ্দ', 'Assign sales, designer, or coordinator ownership to orders'),
  ('orders.manage_notes', 'ecommerce_orders', 'Manage Order Notes', 'অর্ডার নোট পরিচালনা', 'Add internal staff notes and customer-visible status notes'),
  ('orders.adjust', 'ecommerce_orders', 'Apply Order Adjustments', 'অর্ডার সমন্বয় প্রয়োগ', 'Add controlled surcharge, discount, or correction lines with audit reason'),
  ('orders.cancel_request', 'ecommerce_orders', 'Request Order Cancellation', 'অর্ডার বাতিলের অনুরোধ', 'Submit cancellation requests for eligible customer orders'),
  ('orders.cancel_approve', 'ecommerce_orders', 'Approve or Reject Cancellations', 'বাতিল অনুরোধ অনুমোদন/প্রত্যাখ্যান', 'Review, approve, or reject customer cancellation requests'),
  ('quotations.view_own', 'ecommerce_orders', 'View Own Quotations', 'নিজস্ব কোটেশন দেখা', 'Inspect personal custom quote requests, versions, and terms'),
  ('quotations.view_all', 'ecommerce_orders', 'View All Quotations', 'সব কোটেশন দেখা', 'Inspect all customer quotation requests and version history'),
  ('quotations.create', 'ecommerce_orders', 'Create Custom Quotations', 'কোটেশন তৈরি', 'Create custom quotation records on behalf of customers'),
  ('quotations.edit', 'ecommerce_orders', 'Edit Quotation Specifications & Pricing', 'কোটেশন ও মূল্য সম্পাদনা', 'Build and edit quotation line items, terms, and validity'),
  ('quotations.publish', 'ecommerce_orders', 'Send Quotations & Revisions', 'কোটেশন ও রিভিশন পাঠানো', 'Publish official versioned quotations to customers'),
  ('quotations.convert', 'ecommerce_orders', 'Convert Approved Quotations to Orders', 'কোটেশন থেকে অর্ডার রূপান্তর', 'Convert accepted quotations into confirmed orders once'),
  ('coupons.view', 'shopping_cart', 'View Discount Coupons', 'কুপন তালিকা দেখা', 'Inspect promotional coupon rules and redemption logs'),
  ('coupons.manage', 'shopping_cart', 'Manage Discount Coupons', 'কুপন পরিচালনা', 'Create, update, pause, and archive discount coupons')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full Phase 07 order, quotation & coupon administration permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.assign', 'orders.manage_notes', 'orders.adjust',
  'orders.cancel_approve',
  'quotations.view_all', 'quotations.create', 'quotations.edit', 'quotations.publish', 'quotations.convert',
  'coupons.view', 'coupons.manage'
) WHERE r.role_key = 'admin';

-- Manager receives order coordination, cancellation approval, quotation approval/conversion & coupon view
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.assign', 'orders.manage_notes', 'orders.cancel_approve',
  'quotations.view_all', 'quotations.edit', 'quotations.publish', 'quotations.convert',
  'coupons.view'
) WHERE r.role_key = 'manager';

-- Sales Executive receives order creation/notes/status intake & quotation building/sending (without unauthorized price overrides unless separately granted)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.manage_notes',
  'quotations.view_all', 'quotations.create', 'quotations.edit', 'quotations.publish', 'quotations.convert',
  'coupons.view'
) WHERE r.role_key = 'sales_executive';

-- Production Manager receives order status progression visibility and production stage transitions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.change_status', 'orders.manage_notes'
) WHERE r.role_key = 'production_manager';

-- Accountant receives read visibility for coupons & quotations alongside payment/financial workflows
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'quotations.view_all', 'coupons.view', 'orders.manage_notes'
) WHERE r.role_key = 'accountant';

-- Customer receives self-service order cancellation requests & own quotation access
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'orders.cancel_request', 'quotations.view_own', 'quotations.create', 'quotations.convert'
) WHERE r.role_key = 'customer';

-- Update configurable sequence prefixes to ColorLab standard (CLP-ORD- / CLP-QTN-)
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('order', 'CLP-ORD-', 2026, 0, 6),
  ('quote', 'CLP-QTN-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('orders', 'order_number_prefix', 'CLP-ORD-', 'string', 0),
  ('orders', 'quote_number_prefix', 'CLP-QTN-', 'string', 0),
  ('orders', 'guest_cart_ttl_days', '14', 'number', 0),
  ('orders', 'quote_default_validity_days', '15', 'number', 0),
  ('orders', 'default_advance_payment_type', 'none', 'string', 1),
  ('orders', 'default_advance_payment_value', '0.00', 'number', 1)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0008', '0008_phase07_permissions.sql', '34785dcca395ed09e05b4f657baba6a70a7c46aac2d320d4b048c8c7e5f39fa1', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0009_phase08_artwork_permissions.sql (SHA-256: a7ae8c8844eff2e76793ba87282181b6870a1666e24e873d196709dc0db57fc9)
-- 0009_phase08_artwork_permissions.sql
-- Phase 08: Granular Artwork Management, Design Request, Prepress & Production Release Permissions
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake artwork requests, files, designers, or approvals.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('artwork.view_all', 'artwork_management', 'View All Artwork & Design Requests', 'সব আর্টওয়ার্ক ও ডিজাইন দেখা', 'Inspect all customer artwork requests, versions, and briefs across orders'),
  ('artwork.assign', 'artwork_management', 'Assign & Reassign Designers', 'ডিজাইনার বরাদ্দ ও পরিবর্তন', 'Assign designers, set priorities, and update artwork deadlines'),
  ('artwork.design_requests_manage', 'artwork_management', 'Manage Design Requests', 'ডিজাইন অনুরোধ পরিচালনা', 'Review, triage, and coordinate professional design service requests'),
  ('artwork.prepress_review', 'artwork_management', 'Perform Prepress Reviews', 'প্রি-প্রেস চেকলিস্ট পর্যালোচনা', 'Record technical prepress dimensions, bleed, resolution, and correction checks'),
  ('artwork.submit_proof', 'artwork_management', 'Submit & Withdraw Artwork Proofs', 'প্রুফ জমা ও প্রত্যাহার', 'Upload customer-facing artwork proofs and manage version visibility'),
  ('artwork.manage_revisions', 'artwork_management', 'Manage Artwork Revisions', 'আর্টওয়ার্ক রিভিশন পরিচালনা', 'Review, accept, and resolve customer revision requests'),
  ('artwork.record_customer_approval', 'artwork_management', 'Record Staff-Assisted Customer Approval', 'গ্রাহকের অনুমোদন রেকর্ড করা', 'Record verifiable external customer artwork approval via authorized channels'),
  ('artwork.manage_production', 'artwork_management', 'Prepare & Release Production Artwork', 'প্রোডাকশন ফাইল ও রিলিজ পরিচালনা', 'Prepare final production-ready files and evaluate/release artwork for production'),
  ('artwork.view_history', 'artwork_management', 'View Artwork Audit History', 'আর্টওয়ার্ক ইতিহাস দেখা', 'Inspect append-only artwork stage transitions and security access history'),
  ('artwork.manage_storage', 'artwork_management', 'Manage Private Artwork Storage', 'আর্টওয়ার্ক স্টোরেজ পরিচালনা', 'Quarantine, archive, and clean up orphaned or expired temporary artwork uploads')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full artwork operational and governance permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.assign', 'artwork.design_requests_manage',
  'artwork.prepress_review', 'artwork.submit_proof', 'artwork.manage_revisions',
  'artwork.record_customer_approval', 'artwork.manage_production',
  'artwork.view_history', 'artwork.manage_storage'
) WHERE r.role_key = 'admin';

-- Manager receives full oversight, assignment, revision, and external approval recording
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.assign', 'artwork.design_requests_manage',
  'artwork.manage_revisions', 'artwork.record_customer_approval', 'artwork.view_history'
) WHERE r.role_key = 'manager';

-- Designer receives scoped assignment access (never view_all or manage_storage)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.prepress_review', 'artwork.submit_proof', 'artwork.manage_revisions',
  'artwork.manage_production', 'artwork.view_history'
) WHERE r.role_key = 'designer';

-- Sales Executive can inspect artwork & record verified phone/WhatsApp/in-person customer confirmations
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.design_requests_manage', 'artwork.record_customer_approval', 'artwork.view_history'
) WHERE r.role_key = 'sales_executive';

-- Production Manager inspects readiness, prepress checks & releases approved production packages
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.prepress_review', 'artwork.manage_production', 'artwork.view_history'
) WHERE r.role_key = 'production_manager';

-- Artwork sequence key (CLP-ART-)
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('artwork', 'CLP-ART-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

-- Configurable Phase 08 artwork settings
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('artwork', 'artwork_number_prefix', 'CLP-ART-', 'string', 0),
  ('artwork', 'artwork_max_file_bytes', '26214400', 'number', 1),
  ('artwork', 'artwork_max_files_per_upload', '5', 'number', 1),
  ('artwork', 'artwork_max_files_per_request', '25', 'number', 0),
  ('artwork', 'artwork_max_storage_per_order_bytes', '104857600', 'number', 0),
  ('artwork', 'artwork_default_included_revisions', '2', 'number', 1),
  ('artwork', 'artwork_temp_upload_ttl_hours', '24', 'number', 0),
  ('artwork', 'artwork_approval_statement_version', 'v1.0', 'string', 1)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0009', '0009_phase08_artwork_permissions.sql', 'a7ae8c8844eff2e76793ba87282181b6870a1666e24e873d196709dc0db57fc9', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0010_phase09_erp_crm_permissions.sql (SHA-256: ec422872017f01c9ef4b5fb157782363962b33c3a4b143b6cd1ef4556ee79b89)
-- 0010_phase09_erp_crm_permissions.sql
-- Phase 09: Admin ERP Dashboard, Customer Management, CRM Permissions & Configurable Classifications
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake customers, orders, inquiries, or follow-ups.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('dashboard.view', 'reports', 'View Admin ERP Dashboard', 'অ্যাডমিন ইআরপি ড্যাশবোর্ড দেখা', 'Access the centralized Admin ERP overview, action center, and role-appropriate operational workspace'),
  ('customers.view_all', 'customer_management', 'View All Customers', 'সব কাস্টমার দেখা', 'View all customer directory records across the organization rather than only assigned customers'),
  ('customers.archive', 'customer_management', 'Archive & Restore Customers', 'কাস্টমার আর্কাইভ ও পুনরুদ্ধার', 'Archive inactive customers or restore archived customer profiles safely'),
  ('customers.assign', 'customer_management', 'Assign & Reassign Customers', 'কাস্টমার বরাদ্দ ও পরিবর্তন', 'Assign or reassign customers to eligible sales executives and staff'),
  ('customers.manage_groups', 'customer_management', 'Manage Customer Groups & Pricing Eligibility', 'কাস্টমার গ্রুপ ও প্রাইসিং পরিচালনা', 'Create, update, and archive customer groups and pricing eligibility rules'),
  ('customers.manage_payment_terms', 'customer_management', 'Manage Customer Payment Terms', 'পেমেন্ট শর্তাবলী পরিচালনা', 'Configure advance, full payment, COD, or credit payment terms on customer records'),
  ('customers.approve_credit', 'customer_management', 'Approve & Restrict Customer Credit', 'ক্রেডিট লিমিট অনুমোদন ও সীমাবদ্ধতা', 'Approve, suspend, or restrict customer credit eligibility and limits'),
  ('customers.view_financial', 'customer_management', 'View Customer Financial Summaries', 'কাস্টমার আর্থিক সারসংক্ষেপ দেখা', 'Inspect order balances, verified payments, and operational exposure summaries'),
  ('customers.manage_notes', 'customer_management', 'Manage Customer Notes', 'কাস্টমার নোট পরিচালনা', 'Create, update, and archive categorized internal and service notes on customers'),
  ('customers.manage_communications', 'customer_management', 'Manage Customer Communication History', 'যোগাযোগের ইতিহাস পরিচালনা', 'Log and inspect telephone, WhatsApp, email, and in-person customer communications'),
  ('customers.manage_inquiries', 'customer_management', 'Manage Customer Inquiries & Leads', 'কাস্টমার অনুসন্ধান ও লিড পরিচালনা', 'Record, qualify, assign, and convert customer inquiries into quotations'),
  ('customers.manage_follow_ups', 'customer_management', 'Manage Customer Follow-ups', 'ফলো-আপ পরিচালনা', 'Schedule, complete, and cancel customer follow-up tasks'),
  ('customers.manage_service_issues', 'customer_management', 'Manage Customer Service Issues', 'সার্ভিস সমস্যা ও অভিযোগ পরিচালনা', 'Track and resolve printing quality, delivery, artwork, and order complaints'),
  ('customers.import', 'customer_management', 'Import Customers (CSV/XLSX)', 'কাস্টমার ইমপোর্ট', 'Preview and confirm validated CSV/XLSX customer imports'),
  ('customers.view_documents', 'customer_management', 'View Private Customer Documents', 'কাস্টমার প্রাইভেট ডকুমেন্ট দেখা', 'Inspect and download private customer POs, agreements, and tax documents'),
  ('customers.manage_documents', 'customer_management', 'Upload & Archive Customer Documents', 'কাস্টমার ডকুমেন্ট আপলোড ও আর্কাইভ', 'Upload, categorize, and archive private customer documents'),
  ('customers.link_account', 'customer_management', 'Link Customer Online Accounts', 'অনলাইন অ্যাকাউন্ট লিংক করা', 'Verify and link business customer records to online portal user accounts')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full Phase 09 ERP dashboard, customer, group, CRM, credit, document & audit access
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.view_all', 'customers.archive', 'customers.assign',
  'customers.manage_groups', 'customers.manage_payment_terms', 'customers.approve_credit',
  'customers.view_financial', 'customers.manage_notes', 'customers.manage_communications',
  'customers.manage_inquiries', 'customers.manage_follow_ups', 'customers.manage_service_issues',
  'customers.import', 'customers.view_documents', 'customers.manage_documents',
  'customers.link_account', 'reports.view_financial'
) WHERE r.role_key = 'admin';

-- Manager receives operational oversight, customer management, assignment, follow-ups & service resolution
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.view_all', 'customers.create', 'customers.assign',
  'customers.manage_groups', 'customers.view_financial', 'customers.manage_notes',
  'customers.manage_communications', 'customers.manage_inquiries', 'customers.manage_follow_ups',
  'customers.manage_service_issues', 'customers.view_documents', 'customers.manage_documents',
  'customers.link_account', 'audit.view'
) WHERE r.role_key = 'manager';

-- Sales Executive receives scoped customer CRUD, notes, communications, inquiries & follow-ups (no view_all, no credit approval)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.manage_notes', 'customers.manage_communications',
  'customers.manage_inquiries', 'customers.manage_follow_ups', 'customers.manage_service_issues',
  'customers.view_documents', 'customers.manage_documents', 'customers.view_financial'
) WHERE r.role_key = 'sales_executive';

-- Designer receives dashboard overview for assigned artwork queue
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view'
) WHERE r.role_key = 'designer';

-- Production Manager receives dashboard & service issue coordination
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.manage_service_issues'
) WHERE r.role_key = 'production_manager';

-- Production Staff, Inventory Manager, Delivery Staff receive role dashboard overview
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN ('dashboard.view')
WHERE r.role_key IN ('production_staff', 'inventory_manager', 'delivery_staff');

-- Accountant receives dashboard, customer view_all, financial summary, payment terms, credit approval & documents
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.view_all', 'customers.view_financial',
  'customers.manage_payment_terms', 'customers.approve_credit', 'customers.view_documents'
) WHERE r.role_key = 'accountant';

-- Configurable printing-business customer classifications (pure reference catalog, no fake customers)
INSERT INTO customer_classifications (
  classification_key, name_en, name_bn, description_en, description_bn, base_type, is_system, is_active, sort_order
) VALUES
  ('individual', 'Individual Customer', 'ব্যক্তিগত কাস্টমার', 'Personal print orders and walk-in individual buyers', 'ব্যক্তিগত ও ওয়াক-ইন প্রিন্ট ক্রেতা', 'individual', 1, 1, 1),
  ('retail', 'Retail Customer', 'রিটেইল কাস্টমার', 'Small business or shopfront retail printing customers', 'ছোট ব্যবসা বা দোকানভিত্তিক রিটেইল প্রিন্ট ক্রেতা', 'individual', 1, 1, 2),
  ('wholesale', 'Wholesale Customer', 'হোলসেল কাস্টমার', 'High-volume recurring wholesale print buyers', 'বড় পরিমাণের নিয়মিত পাইকারি প্রিন্ট ক্রেতা', 'business', 1, 1, 3),
  ('corporate', 'Corporate Customer', 'কর্পোরেট প্রতিষ্ঠান', 'Corporate offices, banks, and private enterprises', 'কর্পোরেট অফিস, ব্যাংক ও বেসরকারি প্রতিষ্ঠান', 'business', 1, 1, 4),
  ('educational_institution', 'Educational Institution', 'শিক্ষা প্রতিষ্ঠান', 'Schools, colleges, universities, and coaching centers', 'স্কুল, কলেজ, বিশ্ববিদ্যালয় ও শিক্ষা কেন্দ্র', 'business', 1, 1, 5),
  ('madrasa', 'Madrasa', 'মাদ্রাসা', 'Madrasas and religious educational institutions', 'মাদ্রাসা ও ধর্মীয় শিক্ষা প্রতিষ্ঠান', 'business', 1, 1, 6),
  ('government_org', 'Government Organization', 'সরকারি সংস্থা', 'Public-sector offices, ministries, and municipalities', 'সরকারি দপ্তর, অধিদপ্তর ও স্থানীয় প্রশাসন', 'business', 1, 1, 7),
  ('ngo', 'Non-Government Organization (NGO)', 'এনজিও / উন্নয়ন সংস্থা', 'NGOs, foundations, and development projects', 'এনজিও, ফাউন্ডেশন ও উন্নয়ন প্রকল্প', 'business', 1, 1, 8),
  ('printing_reseller', 'Printing Reseller', 'প্রিন্টিং রিসেলার', 'Trade print brokers and third-party print resellers', 'ট্রেড প্রিন্ট ব্রোকার ও রিসেলার', 'business', 1, 1, 9),
  ('advertising_agency', 'Advertising Agency', 'বিজ্ঞাপনী সংস্থা', 'Creative, branding, and marketing agencies', 'ক্রিয়েটিভ, ব্র্যান্ডিং ও মার্কেটিং এজেন্সি', 'business', 1, 1, 10),
  ('election_campaign', 'Election Campaign Customer', 'নির্বাচনী প্রচারণা', 'Candidate campaigns, committees, and civic drives', 'নির্বাচনী প্রার্থী, কমিটি ও প্রচারণা কার্যক্রম', 'business', 1, 1, 11),
  ('other_business', 'Other Business Customer', 'অন্যান্য ব্যবসায়িক কাস্টমার', 'Other commercial organizations and associations', 'অন্যান্য বাণিজ্যিক প্রতিষ্ঠান ও সমিতি', 'business', 1, 1, 12)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  base_type = VALUES(base_type);

-- Document sequence keys for customer codes, inquiries & service issues
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('customer', 'CLP-CUS-', 2026, 0, 6),
  ('inquiry', 'CLP-INQ-', 2026, 0, 6),
  ('service_issue', 'CLP-TKT-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

-- Configurable Phase 09 ERP & Customer Management settings
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('customers', 'customer_code_prefix', 'CLP-CUS-', 'string', 0),
  ('customers', 'inquiry_number_prefix', 'CLP-INQ-', 'string', 0),
  ('customers', 'service_issue_prefix', 'CLP-TKT-', 'string', 0),
  ('customers', 'customer_document_max_bytes', '10485760', 'number', 0),
  ('customers', 'customer_import_max_rows', '500', 'number', 0)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0010', '0010_phase09_erp_crm_permissions.sql', 'ec422872017f01c9ef4b5fb157782363962b33c3a4b143b6cd1ef4556ee79b89', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0011_phase10_production_permissions.sql (SHA-256: 09e399ad2b611f3ccad737021edcb5d044f1383fe9f8125cd3122bfc2a6606be)
-- 0011_phase10_production_permissions.sql
-- Phase 10: Commercial Printing Production Management, Job Cards, Scheduling & Quality Control Permissions & Reference Templates
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake production jobs, machines, orders, or inspections.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('production.view_all', 'production_management', 'View All Production Jobs & KPIs', 'সব প্রোডাকশন জব দেখা', 'Inspect all production jobs, job cards, schedules, and manufacturing dashboard metrics'),
  ('production.release', 'production_management', 'Verify Eligibility & Release Production Jobs', 'প্রোডাকশন জব রিলিজ করা', 'Verify production eligibility and release confirmed jobs into active manufacturing'),
  ('production.manage_job_cards', 'production_management', 'Manage Job Cards & Revisions', 'জব কার্ড পরিচালনা', 'Generate, update, version, and print production job cards'),
  ('production.manage_schedules', 'production_management', 'Manage Production Schedules', 'প্রোডাকশন সময়সূচি পরিচালনা', 'Schedule machines and staff on the production calendar with conflict control'),
  ('production.manage_machines', 'production_management', 'Manage Machines & Availability', 'মেশিন ও প্রাপ্যতা পরিচালনা', 'Update printing/finishing machine availability, maintenance windows, and downtime'),
  ('production.execute_tasks', 'production_management', 'Execute Assigned Production Tasks', 'নির্ধারিত প্রোডাকশন কাজ সম্পাদন', 'Start, pause, resume, log output quantities, and complete assigned production operations'),
  ('production.manage_materials', 'production_management', 'Manage Production Material Requirements', 'কাঁচামাল চাহিদা পরিচালনা', 'Manage planned material requirements and Phase 11 reservation/issue requests'),
  ('production.manage_holds', 'production_management', 'Place & Resume Production Holds', 'প্রোডাকশন স্থগিত ও পুনরায় চালু', 'Place production jobs on hold and validate blocking condition resolution before resume'),
  ('production.inspect_qc', 'production_management', 'Perform Quality Control Inspections', 'মান যাচাই ও ত্রুটি নথিভুক্তি', 'Record printing quality checklists, inspection evidence, and structured defect logs'),
  ('production.approve_qc', 'production_management', 'Finalize QC & Quality Release Gate', 'চূড়ান্ত মান অনুমোদন', 'Finalize quality inspections and clear the Quality Release Gate'),
  ('production.manage_rework', 'production_management', 'Manage Rework & Reprint Requests', 'রিওয়ার্ক ও রিপ্রিন্ট পরিচালনা', 'Create, assign, and resolve production rework tasks and authorized reprint requests'),
  ('production.record_wastage', 'production_management', 'Record Production Wastage', 'প্রোডাকশন অপচয় লিপিবদ্ধ করা', 'Record setup, printing, cutting, and finishing wastage observations'),
  ('production.approve_corrections', 'production_management', 'Approve Production Overrides & Change Control', 'প্রোডাকশন সংশোধন অনুমোদন', 'Approve imposition overrides, schedule exception overrides, and controlled changes'),
  ('production.view_costs', 'production_management', 'View Confidential Production Costs', 'গোপনীয় উৎপাদন খরচ দেখা', 'Inspect quoted, planned, and recorded operational production costs and variances'),
  ('production.complete', 'production_management', 'Complete Production & Handover Readiness', 'প্রোডাকশন সমাপ্তি ও হ্যান্ডওভার', 'Complete packaging, finalize production completion, and confirm delivery handover readiness'),
  ('production.view_reports', 'production_management', 'View Production Operational Reports', 'প্রোডাকশন রিপোর্ট দেখা', 'Inspect machine workload, defect, rework, wastage, and on-time production reports'),
  ('production.view_audit', 'production_management', 'View Production Audit History', 'প্রোডাকশন অডিট ইতিহাস দেখা', 'Inspect append-only stage transitions, change logs, and production audit trails')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives complete production governance permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.release', 'production.manage_job_cards',
  'production.manage_schedules', 'production.manage_machines', 'production.manage_materials',
  'production.manage_holds', 'production.inspect_qc', 'production.approve_qc',
  'production.manage_rework', 'production.record_wastage', 'production.approve_corrections',
  'production.view_costs', 'production.complete', 'production.view_reports', 'production.view_audit'
) WHERE r.role_key = 'admin';

-- Manager receives production oversight, scheduling, holds, rework, reports, and audit
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.release', 'production.manage_job_cards',
  'production.manage_schedules', 'production.manage_machines', 'production.manage_holds',
  'production.inspect_qc', 'production.manage_rework', 'production.approve_corrections',
  'production.view_reports', 'production.view_audit'
) WHERE r.role_key = 'manager';

-- Production Manager receives complete manufacturing leadership permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.release', 'production.manage_job_cards',
  'production.manage_schedules', 'production.manage_machines', 'production.execute_tasks',
  'production.manage_materials', 'production.manage_holds', 'production.inspect_qc',
  'production.approve_qc', 'production.manage_rework', 'production.record_wastage',
  'production.approve_corrections', 'production.view_costs', 'production.complete',
  'production.view_reports', 'production.view_audit'
) WHERE r.role_key = 'production_manager';

-- Production Staff receives task execution, wastage reporting, and scoped job card access (no confidential costs, no completion release)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.execute_tasks', 'production.record_wastage'
) WHERE r.role_key = 'production_staff';

-- Inventory Manager coordinates material availability & wastage summaries
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.manage_materials', 'production.record_wastage', 'production.view_reports'
) WHERE r.role_key = 'inventory_manager';

-- Accountant inspects production cost tracking & variances
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_costs', 'production.view_reports'
) WHERE r.role_key = 'accountant';

-- Document sequence keys for Phase 10 Production documents
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('production_job', 'CLP-JOB-', 2026, 0, 6),
  ('job_card', 'CLP-JC-', 2026, 0, 6),
  ('qc_inspection', 'CLP-QC-', 2026, 0, 6),
  ('rework', 'CLP-RWK-', 2026, 0, 6),
  ('reprint', 'CLP-RPR-', 2026, 0, 6),
  ('production_package', 'CLP-PKG-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

-- Configurable Phase 10 Production & Quality Control Settings
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('production', 'production_job_prefix', 'CLP-JOB-', 'string', 0),
  ('production', 'job_card_prefix', 'CLP-JC-', 'string', 0),
  ('production', 'qc_inspection_prefix', 'CLP-QC-', 'string', 0),
  ('production', 'rework_number_prefix', 'CLP-RWK-', 'string', 0),
  ('production', 'reprint_number_prefix', 'CLP-RPR-', 'string', 0),
  ('production', 'production_package_prefix', 'CLP-PKG-', 'string', 0),
  ('production', 'shop_operating_start_hour', '09:00', 'string', 0),
  ('production', 'shop_operating_end_hour', '21:00', 'string', 0),
  ('production', 'qc_evidence_max_bytes', '10485760', 'number', 0),
  ('production', 'max_overproduction_percent', '0', 'number', 0)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

-- Reference Product-Specific Routing & QC Checklist Templates (pure blueprint templates, zero fake jobs)
INSERT INTO production_routing_templates (
  template_code, printing_technology, name_en, name_bn, operations_json, qc_checklist_json, is_active
) VALUES
  (
    'TPL-BUSINESS-CARD',
    'offset',
    'Business Card & Corporate Stationery Routing',
    'বিজনেস কার্ড ও কর্পোরেট স্টেশনারি রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'paper_preparation', 'stageKey', 'pre_press', 'nameEn', 'Material & Sheet Preparation', 'nameBn', 'কাগজ ও শিট প্রস্তুতি', 'mandatory', true),
      JSON_OBJECT('operationType', 'plate_preparation', 'stageKey', 'plate_setup', 'nameEn', 'CTP Plate & Press Setup', 'nameBn', 'প্লেট ও প্রেস সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'offset_printing', 'stageKey', 'printing', 'nameEn', 'Card Printing', 'nameBn', 'কার্ড প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Matte / Gloss Lamination', 'nameBn', 'ম্যাট/গ্লসি ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', 'Precision Card Trimming', 'nameBn', 'কার্ড কাটিং ও ট্রিমিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Quality Inspection', 'nameBn', 'মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Box & Carton Packaging', 'nameBn', 'বক্স ও প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'color_consistency', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-PUBLICATION-BOOK',
    'offset',
    'Book, Magazine & Publication Routing',
    'বই, ম্যাগাজিন ও প্রকাশনা রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'prepress_preparation', 'stageKey', 'pre_press', 'nameEn', 'Cover & Inner Signature Imposition', 'nameBn', 'কভার ও ভেতরের ফর্মা সেটিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'plate_preparation', 'stageKey', 'plate_setup', 'nameEn', 'Cover & Inner Plate Preparation', 'nameBn', 'কভার ও ভেতরের প্লেট প্রস্তুতি', 'mandatory', true),
      JSON_OBJECT('operationType', 'offset_printing', 'stageKey', 'printing', 'nameEn', 'Cover & Inner Page Printing', 'nameBn', 'কভার ও ভেতরের পাতা প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Cover Lamination / Coating', 'nameBn', 'কভার ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'folding', 'stageKey', 'binding_finishing', 'nameEn', 'Signature Folding & Gathering', 'nameBn', 'ফর্মা ভাঁজ ও গ্যাদারিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'binding', 'stageKey', 'binding_finishing', 'nameEn', 'Book Binding & Spine Finishing', 'nameBn', 'বই বাঁধাই ও স্পাইন ফিনিশিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', '3-Side Publication Trimming', 'nameBn', 'তিন পাশ ট্রিমিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Page Sequence & Binding QC', 'nameBn', 'পৃষ্ঠা ক্রম ও বাঁধাই মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Bundle & Carton Packaging', 'nameBn', 'বান্ডিল ও প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'print_clarity', 'page_sequence', 'page_count', 'binding_quality', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-PACKAGING-BOX',
    'offset',
    'Packaging Box, Bag & Label Routing',
    'প্যাকেজিং বক্স, শপিং ব্যাগ ও লেবেল রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'paper_preparation', 'stageKey', 'pre_press', 'nameEn', 'Board & Dieline Preparation', 'nameBn', 'বোর্ড ও ডাইলাইন প্রস্তুতি', 'mandatory', true),
      JSON_OBJECT('operationType', 'plate_preparation', 'stageKey', 'plate_setup', 'nameEn', 'Plate & Die Form Setup', 'nameBn', 'প্লেট ও ডাই-কাট সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'offset_printing', 'stageKey', 'printing', 'nameEn', 'Packaging Sheet Printing', 'nameBn', 'প্যাকেজিং শিট প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Protective Coating / Lamination', 'nameBn', 'প্রোটেক্টিভ ল্যামিনেশন ও কোটিং', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'die_cutting', 'stageKey', 'cutting', 'nameEn', 'Die Cutting & Creasing', 'nameBn', 'ডাই-কাটিং ও ক্রিজিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'gluing', 'stageKey', 'binding_finishing', 'nameEn', 'Folding, Gluing & Assembly', 'nameBn', 'ভাঁজ, গ্লুইং ও অ্যাসেম্বলি', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Dieline & Structural QC', 'nameBn', 'ডাইলাইন ও স্ট্রাকচারাল মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Master Carton Packaging', 'nameBn', 'মাস্টার কার্টন প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'dieline_accuracy', 'color_consistency', 'folding_accuracy', 'lamination_quality', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-LARGE-FORMAT',
    'large_format',
    'Large-Format Banner & Signboard Routing',
    'লার্জ-ফরম্যাট ব্যানার ও সাইনবোর্ড রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'paper_preparation', 'stageKey', 'pre_press', 'nameEn', 'Roll & Rip Prepress Setup', 'nameBn', 'রোল ও রিপ প্রি-প্রেস সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'large_format_printing', 'stageKey', 'printing', 'nameEn', 'Wide-Format Printing', 'nameBn', 'ওয়াইড-ফরম্যাট প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Protective Vinyl Lamination', 'nameBn', 'ভিনাইল ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', 'Edge Trimming, Hemming & Eyelets', 'nameBn', 'ট্রিমিং, হেমিং ও আইলেট', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Dimension & Print Quality Check', 'nameBn', 'মাপ ও প্রিন্ট মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Roll / Protective Wrapping', 'nameBn', 'রোল বা সুরক্ষা প্যাকিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_artwork_version', 'print_clarity', 'color_consistency', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-DIGITAL-PRINT',
    'digital',
    'On-Demand Digital Printing Routing',
    'অন-ডিমান্ড ডিজিটাল প্রিন্টিং রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'prepress_preparation', 'stageKey', 'pre_press', 'nameEn', 'Digital Prepress & Stock Setup', 'nameBn', 'ডিজিটাল প্রি-প্রেস ও কাগজ সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'digital_printing', 'stageKey', 'printing', 'nameEn', 'Digital Press Printing', 'nameBn', 'ডিজিটাল প্রেস প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Optional Lamination', 'nameBn', 'ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', 'Trimming & Finishing', 'nameBn', 'ট্রিমিং ও ফিনিশিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Quality Inspection', 'nameBn', 'মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Packaging', 'nameBn', 'প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'print_clarity', 'color_consistency', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  )
ON DUPLICATE KEY UPDATE
  printing_technology = VALUES(printing_technology),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  operations_json = VALUES(operations_json),
  qc_checklist_json = VALUES(qc_checklist_json),
  is_active = VALUES(is_active);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0011', '0011_phase10_production_permissions.sql', '09e399ad2b611f3ccad737021edcb5d044f1383fe9f8125cd3122bfc2a6606be', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';
