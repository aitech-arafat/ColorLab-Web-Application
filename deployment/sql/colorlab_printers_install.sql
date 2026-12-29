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

-- >>> MIGRATION: 0025_inventory_suppliers_purchases.sql (SHA-256: 1aa330724584ca2477f29cfcdf2453f420fda7614661a1ee09f2982687936bfe)
-- 0025_inventory_suppliers_purchases.sql
-- Phase 11: Complete Inventory Management, Warehouse Management, Supplier Management & Purchase Management
-- Preserves all 171 Phase 01-10 tables, 18 business modules, 11 roles, and all 6 canonical stock_movement_types.

-- 1. Inventory Categories & Measurement Units Extensions
ALTER TABLE inventory_categories
  ADD COLUMN parent_id BIGINT UNSIGNED NULL AFTER id,
  ADD COLUMN description_en VARCHAR(500) NULL AFTER name_bn,
  ADD COLUMN description_bn VARCHAR(500) NULL AFTER description_en,
  ADD COLUMN sort_order INT NOT NULL DEFAULT 0 AFTER description_bn,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD KEY idx_inv_cat_parent (parent_id),
  ADD CONSTRAINT fk_inv_cat_parent FOREIGN KEY (parent_id) REFERENCES inventory_categories (id) ON DELETE SET NULL;

ALTER TABLE measurement_units
  ADD COLUMN dimension_category ENUM('count', 'weight', 'volume', 'length', 'area', 'pack') NOT NULL DEFAULT 'count' AFTER symbol,
  ADD COLUMN base_reference_unit_code VARCHAR(24) NULL AFTER dimension_category,
  ADD COLUMN base_multiplier DECIMAL(16,6) NOT NULL DEFAULT 1.000000 AFTER base_reference_unit_code,
  ADD COLUMN is_system TINYINT(1) NOT NULL DEFAULT 0 AFTER base_multiplier;

CREATE TABLE IF NOT EXISTS inventory_unit_conversions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inventory_item_id BIGINT UNSIGNED NULL,
  from_unit_id BIGINT UNSIGNED NOT NULL,
  to_unit_id BIGINT UNSIGNED NOT NULL,
  conversion_factor DECIMAL(16,6) NOT NULL,
  is_bidirectional TINYINT(1) NOT NULL DEFAULT 1,
  notes VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_unit_conv (inventory_item_id, from_unit_id, to_unit_id),
  CONSTRAINT fk_inv_conv_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_conv_from FOREIGN KEY (from_unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_conv_to FOREIGN KEY (to_unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_conv_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Supplier Classifications & Suppliers Extensions (created before inventory_items FK)
CREATE TABLE IF NOT EXISTS supplier_classifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(48) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_supp_class_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE suppliers
  ADD COLUMN company_name VARCHAR(180) NULL AFTER name,
  ADD COLUMN classification_id BIGINT UNSIGNED NULL AFTER company_name,
  ADD COLUMN alt_phone VARCHAR(30) NULL AFTER phone,
  ADD COLUMN website VARCHAR(255) NULL AFTER email,
  ADD COLUMN tax_reg_no VARCHAR(80) NULL AFTER website,
  ADD COLUMN biz_reg_no VARCHAR(80) NULL AFTER tax_reg_no,
  ADD COLUMN payment_terms VARCHAR(120) NULL AFTER biz_reg_no,
  ADD COLUMN credit_limit DECIMAL(14,2) NULL AFTER payment_terms,
  ADD COLUMN lead_time_days INT UNSIGNED NULL AFTER credit_limit,
  ADD COLUMN preferred_currency VARCHAR(12) NOT NULL DEFAULT 'BDT' AFTER lead_time_days,
  ADD COLUMN supplied_categories_json JSON NULL AFTER preferred_currency,
  ADD COLUMN notes TEXT NULL AFTER status,
  ADD COLUMN archived_at DATETIME NULL AFTER deleted_at,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER archived_at,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD KEY idx_suppliers_status (status, archived_at),
  ADD CONSTRAINT fk_suppliers_class FOREIGN KEY (classification_id) REFERENCES supplier_classifications (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_suppliers_created FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_suppliers_updated FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS supplier_contacts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  contact_name VARCHAR(150) NOT NULL,
  designation VARCHAR(120) NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(191) NULL,
  whatsapp VARCHAR(30) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_supp_contacts_supp (supplier_id, is_primary),
  CONSTRAINT fk_supp_contacts_supp FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Warehouses, Locations & Staff Warehouse Access Scoping
ALTER TABLE warehouses
  ADD COLUMN warehouse_type ENUM(
    'main_store',
    'paper_store',
    'ink_chemical_store',
    'quarantine',
    'finished_goods',
    'external_subcontract',
    'other'
  ) NOT NULL DEFAULT 'main_store' AFTER name,
  ADD COLUMN responsible_user_id BIGINT UNSIGNED NULL AFTER warehouse_type,
  ADD COLUMN phone VARCHAR(30) NULL AFTER location,
  ADD COLUMN email VARCHAR(191) NULL AFTER phone,
  ADD COLUMN address VARCHAR(500) NULL AFTER email,
  ADD COLUMN storage_instructions TEXT NULL AFTER address,
  ADD COLUMN notes VARCHAR(500) NULL AFTER storage_instructions,
  ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD CONSTRAINT fk_warehouses_resp FOREIGN KEY (responsible_user_id) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS warehouse_locations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  location_code VARCHAR(48) NOT NULL,
  zone_name VARCHAR(100) NULL,
  rack_code VARCHAR(48) NULL,
  shelf_code VARCHAR(48) NULL,
  bin_code VARCHAR(48) NULL,
  storage_restriction VARCHAR(255) NULL,
  notes VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wh_location_code (warehouse_id, location_code),
  CONSTRAINT fk_wh_loc_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS warehouse_staff_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  can_view TINYINT(1) NOT NULL DEFAULT 1,
  can_transact TINYINT(1) NOT NULL DEFAULT 1,
  can_approve TINYINT(1) NOT NULL DEFAULT 0,
  assigned_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wh_staff_assign (user_id, warehouse_id),
  CONSTRAINT fk_wh_staff_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_wh_staff_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE CASCADE,
  CONSTRAINT fk_wh_staff_by FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Commercial Printing Inventory Items Extensions & Barcodes
ALTER TABLE inventory_items
  ADD COLUMN item_code VARCHAR(40) NULL AFTER id,
  ADD COLUMN item_classification ENUM(
    'raw_material',
    'consumable',
    'packaging_material',
    'spare_part',
    'wip',
    'finished_goods',
    'non_stock_service',
    'outsourced_service'
  ) NOT NULL DEFAULT 'raw_material' AFTER unit_id,
  ADD COLUMN material_subtype VARCHAR(64) NULL AFTER item_classification,
  ADD COLUMN description_en TEXT NULL AFTER name_bn,
  ADD COLUMN description_bn TEXT NULL AFTER description_en,
  ADD COLUMN brand VARCHAR(120) NULL AFTER description_bn,
  ADD COLUMN manufacturer VARCHAR(120) NULL AFTER brand,
  ADD COLUMN barcode VARCHAR(80) NULL AFTER manufacturer,
  ADD COLUMN qr_token VARCHAR(80) NULL AFTER barcode,
  ADD COLUMN purchase_unit_id BIGINT UNSIGNED NULL AFTER unit_id,
  ADD COLUMN issue_unit_id BIGINT UNSIGNED NULL AFTER purchase_unit_id,
  ADD COLUMN preferred_warehouse_id BIGINT UNSIGNED NULL AFTER issue_unit_id,
  ADD COLUMN preferred_supplier_id BIGINT UNSIGNED NULL AFTER preferred_warehouse_id,
  ADD COLUMN lead_time_days INT UNSIGNED NULL AFTER preferred_supplier_id,
  ADD COLUMN min_stock_level DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER reorder_level,
  ADD COLUMN max_stock_level DECIMAL(14,4) NULL AFTER min_stock_level,
  ADD COLUMN reorder_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER max_stock_level,
  ADD COLUMN safety_stock DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER reorder_quantity,
  ADD COLUMN track_batches TINYINT(1) NOT NULL DEFAULT 0 AFTER safety_stock,
  ADD COLUMN track_expiry TINYINT(1) NOT NULL DEFAULT 0 AFTER track_batches,
  ADD COLUMN requires_qc TINYINT(1) NOT NULL DEFAULT 0 AFTER track_expiry,
  ADD COLUMN valuation_method ENUM('inherit', 'weighted_average', 'fifo', 'unconfigured') NOT NULL DEFAULT 'inherit' AFTER average_unit_cost,
  ADD COLUMN last_purchase_cost DECIMAL(12,4) NULL AFTER average_unit_cost,
  ADD COLUMN paper_type_id BIGINT UNSIGNED NULL AFTER dimensions_text,
  ADD COLUMN sheet_width DECIMAL(10,3) NULL AFTER paper_type_id,
  ADD COLUMN sheet_height DECIMAL(10,3) NULL AFTER sheet_width,
  ADD COLUMN dimension_unit VARCHAR(16) NULL AFTER sheet_height,
  ADD COLUMN sheet_size_label VARCHAR(80) NULL AFTER dimension_unit,
  ADD COLUMN finish_type VARCHAR(80) NULL AFTER sheet_size_label,
  ADD COLUMN paper_color VARCHAR(64) NULL AFTER finish_type,
  ADD COLUMN grain_direction ENUM('long_grain', 'short_grain', 'not_applicable') NOT NULL DEFAULT 'not_applicable' AFTER paper_color,
  ADD COLUMN sheets_per_ream INT UNSIGNED NULL AFTER grain_direction,
  ADD COLUMN sheets_per_pack INT UNSIGNED NULL AFTER sheets_per_ream,
  ADD COLUMN roll_width DECIMAL(10,3) NULL AFTER sheets_per_pack,
  ADD COLUMN roll_length DECIMAL(10,3) NULL AFTER roll_width,
  ADD COLUMN compatible_technology VARCHAR(64) NULL AFTER roll_length,
  ADD COLUMN compatible_machine_id BIGINT UNSIGNED NULL AFTER compatible_technology,
  ADD COLUMN density_g_per_ml DECIMAL(10,4) NULL AFTER compatible_machine_id,
  ADD COLUMN package_size_text VARCHAR(80) NULL AFTER density_g_per_ml,
  ADD COLUMN image_path VARCHAR(500) NULL AFTER package_size_text,
  ADD COLUMN internal_notes TEXT NULL AFTER image_path,
  ADD COLUMN archived_at DATETIME NULL AFTER deleted_at,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER archived_at,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD UNIQUE KEY uq_inv_items_code (item_code),
  ADD UNIQUE KEY uq_inv_items_barcode (barcode),
  ADD KEY idx_inv_items_class (item_classification, is_active, archived_at),
  ADD CONSTRAINT fk_inv_items_pur_unit FOREIGN KEY (purchase_unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_inv_items_iss_unit FOREIGN KEY (issue_unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_inv_items_pref_wh FOREIGN KEY (preferred_warehouse_id) REFERENCES warehouses (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_items_pref_sup FOREIGN KEY (preferred_supplier_id) REFERENCES suppliers (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_items_paper_type FOREIGN KEY (paper_type_id) REFERENCES paper_types (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_items_machine FOREIGN KEY (compatible_machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_items_created FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_items_updated FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS inventory_item_barcodes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  barcode_value VARCHAR(120) NOT NULL,
  barcode_format ENUM('code128', 'ean13', 'upca', 'qr', 'supplier_sku') NOT NULL DEFAULT 'code128',
  label VARCHAR(120) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_barcode_val (barcode_value),
  KEY idx_inv_barcode_item (inventory_item_id),
  CONSTRAINT fk_inv_barcode_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Supplier Items, Price History & Unified Private Documents
CREATE TABLE IF NOT EXISTS supplier_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  supplier_sku VARCHAR(80) NULL,
  supplier_item_name VARCHAR(180) NULL,
  purchase_unit_id BIGINT UNSIGNED NULL,
  last_unit_price DECIMAL(12,4) NULL,
  min_order_qty DECIMAL(14,4) NULL,
  lead_time_days INT UNSIGNED NULL,
  is_preferred TINYINT(1) NOT NULL DEFAULT 0,
  last_quoted_at DATETIME NULL,
  notes VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_supp_item_pair (supplier_id, inventory_item_id),
  CONSTRAINT fk_supp_items_supp FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE,
  CONSTRAINT fk_supp_items_inv FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supp_items_unit FOREIGN KEY (purchase_unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_price_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  source_type ENUM('manual', 'quotation', 'purchase_order', 'goods_receipt', 'invoice') NOT NULL DEFAULT 'manual',
  source_id BIGINT UNSIGNED NULL,
  unit_price DECIMAL(12,4) NOT NULL,
  currency_code VARCHAR(12) NOT NULL DEFAULT 'BDT',
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  recorded_by BIGINT UNSIGNED NULL,
  KEY idx_supp_price_hist (supplier_id, inventory_item_id, recorded_at),
  CONSTRAINT fk_supp_ph_supp FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE,
  CONSTRAINT fk_supp_ph_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supp_ph_user FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  document_uuid CHAR(36) NOT NULL,
  entity_type ENUM('inventory_item', 'supplier', 'purchase_order', 'goods_receipt', 'supplier_invoice', 'purchase_return', 'stock_adjustment', 'quarantine') NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  document_type VARCHAR(80) NOT NULL DEFAULT 'supporting_document',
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
  UNIQUE KEY uq_inv_doc_uuid (document_uuid),
  KEY idx_inv_doc_entity (entity_type, entity_id, is_archived),
  CONSTRAINT fk_inv_doc_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Batches, Cost Layers, Stock Balances & Movement Ledger Extensions
CREATE TABLE IF NOT EXISTS inventory_batches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  batch_number VARCHAR(80) NOT NULL,
  supplier_batch_no VARCHAR(80) NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  goods_receipt_id BIGINT UNSIGNED NULL,
  supplier_id BIGINT UNSIGNED NULL,
  mfg_date DATE NULL,
  expiry_date DATE NULL,
  received_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  remaining_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  reserved_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  quarantined_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  damaged_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  quality_status ENUM('pending_qc', 'released', 'quarantined', 'rejected', 'expired') NOT NULL DEFAULT 'released',
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_batch_num (inventory_item_id, warehouse_id, batch_number),
  KEY idx_inv_batch_expiry (expiry_date, quality_status),
  CONSTRAINT fk_inv_batch_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_batch_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_batch_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_batch_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_batch_supp FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE stock_balances
  ADD COLUMN quantity_quarantined DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER quantity_reserved,
  ADD COLUMN quantity_damaged DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER quantity_quarantined,
  ADD COLUMN quantity_in_transit DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER quantity_damaged,
  ADD COLUMN valuation_method VARCHAR(32) NOT NULL DEFAULT 'unconfigured' AFTER valuation_amount,
  ADD COLUMN last_cost_snapshot DECIMAL(12,4) NULL AFTER valuation_method,
  ADD COLUMN last_movement_at DATETIME NULL AFTER last_cost_snapshot;

CREATE TABLE IF NOT EXISTS inventory_location_balances (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  quantity_on_hand DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  quantity_reserved DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_loc_bal (inventory_item_id, warehouse_id, location_id),
  CONSTRAINT fk_inv_loc_bal_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_loc_bal_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_loc_bal_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_cost_layers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NULL,
  source_type VARCHAR(64) NOT NULL,
  source_id BIGINT UNSIGNED NULL,
  received_qty DECIMAL(14,4) NOT NULL,
  remaining_qty DECIMAL(14,4) NOT NULL,
  unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  landed_unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cost_layers_fifo (inventory_item_id, warehouse_id, remaining_qty, received_at, id),
  CONSTRAINT fk_cost_layer_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cost_layer_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cost_layer_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE stock_movements
  ADD COLUMN location_id BIGINT UNSIGNED NULL AFTER warehouse_id,
  ADD COLUMN batch_id BIGINT UNSIGNED NULL AFTER location_id,
  ADD COLUMN transaction_reason VARCHAR(64) NOT NULL DEFAULT 'manual' AFTER movement_type_key,
  ADD COLUMN direction ENUM('in', 'out') NOT NULL DEFAULT 'in' AFTER transaction_reason,
  ADD COLUMN original_quantity DECIMAL(14,4) NULL AFTER quantity_delta,
  ADD COLUMN original_unit_id BIGINT UNSIGNED NULL AFTER original_quantity,
  ADD COLUMN conversion_factor DECIMAL(16,6) NULL AFTER original_unit_id,
  ADD COLUMN reversal_of_movement_id BIGINT UNSIGNED NULL AFTER reference_id,
  ADD UNIQUE KEY uq_stock_move_reversal (reversal_of_movement_id),
  ADD KEY idx_stock_move_wh_time (warehouse_id, created_at),
  ADD CONSTRAINT fk_stock_move_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_move_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_move_orig_unit FOREIGN KEY (original_unit_id) REFERENCES measurement_units (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_move_rev FOREIGN KEY (reversal_of_movement_id) REFERENCES stock_movements (id) ON DELETE RESTRICT;

ALTER TABLE stock_reservations
  ADD COLUMN batch_id BIGINT UNSIGNED NULL AFTER warehouse_id,
  ADD COLUMN location_id BIGINT UNSIGNED NULL AFTER batch_id,
  ADD COLUMN material_requirement_id BIGINT UNSIGNED NULL AFTER reference_id,
  ADD COLUMN job_card_id BIGINT UNSIGNED NULL AFTER material_requirement_id,
  ADD COLUMN released_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER quantity_reserved,
  ADD COLUMN consumed_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER released_qty,
  ADD COLUMN expires_at DATETIME NULL AFTER status,
  ADD COLUMN notes VARCHAR(500) NULL AFTER expires_at,
  ADD KEY idx_stock_res_job_card (job_card_id, status),
  ADD CONSTRAINT fk_stock_res_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_res_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_res_mat_req FOREIGN KEY (material_requirement_id) REFERENCES production_material_requirements (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_res_jc FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE SET NULL;

-- 7. Opening Stock, Production Material Issues/Returns, Transfers, Adjustments, Counts, Quarantine, Finished Goods
CREATE TABLE IF NOT EXISTS opening_stocks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  opening_number VARCHAR(40) NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  status ENUM('draft', 'pending_approval', 'approved', 'posted', 'rejected') NOT NULL DEFAULT 'draft',
  entry_date DATE NOT NULL,
  notes VARCHAR(500) NULL,
  submitted_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  posted_by BIGINT UNSIGNED NULL,
  posted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_opening_stock_num (opening_number),
  CONSTRAINT fk_opening_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_opening_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_opening_sub FOREIGN KEY (submitted_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_opening_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_opening_post FOREIGN KEY (posted_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS opening_stock_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  opening_stock_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  batch_number VARCHAR(80) NULL,
  expiry_date DATE NULL,
  quantity DECIMAL(14,4) NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  stock_movement_id BIGINT UNSIGNED NULL,
  notes VARCHAR(255) NULL,
  CONSTRAINT fk_opening_item_parent FOREIGN KEY (opening_stock_id) REFERENCES opening_stocks (id) ON DELETE CASCADE,
  CONSTRAINT fk_opening_item_inv FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_opening_item_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  CONSTRAINT fk_opening_item_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS material_issues (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  issue_number VARCHAR(40) NOT NULL,
  idempotency_key VARCHAR(128) NULL,
  production_job_id BIGINT UNSIGNED NOT NULL,
  job_card_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  status ENUM('draft', 'issued', 'partially_returned', 'returned', 'cancelled') NOT NULL DEFAULT 'issued',
  issued_to_user_id BIGINT UNSIGNED NULL,
  issued_by BIGINT UNSIGNED NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mat_issue_num (issue_number),
  UNIQUE KEY uq_mat_issue_idemp (idempotency_key),
  KEY idx_mat_issue_card (job_card_id, status),
  CONSTRAINT fk_mat_issue_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_issue_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_issue_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_issue_to FOREIGN KEY (issued_to_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_issue_by FOREIGN KEY (issued_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS material_issue_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  material_issue_id BIGINT UNSIGNED NOT NULL,
  material_requirement_id BIGINT UNSIGNED NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NULL,
  location_id BIGINT UNSIGNED NULL,
  reservation_id BIGINT UNSIGNED NULL,
  requested_qty DECIMAL(14,4) NOT NULL,
  issued_qty DECIMAL(14,4) NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  base_issued_qty DECIMAL(14,4) NOT NULL,
  unit_cost_snapshot DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  total_cost_snapshot DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  stock_movement_id BIGINT UNSIGNED NULL,
  CONSTRAINT fk_mat_iss_item_hdr FOREIGN KEY (material_issue_id) REFERENCES material_issues (id) ON DELETE CASCADE,
  CONSTRAINT fk_mat_iss_item_req FOREIGN KEY (material_requirement_id) REFERENCES production_material_requirements (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_iss_item_inv FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_iss_item_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_iss_item_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_iss_item_res FOREIGN KEY (reservation_id) REFERENCES stock_reservations (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_iss_item_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_iss_item_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS material_returns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  return_number VARCHAR(40) NOT NULL,
  material_issue_id BIGINT UNSIGNED NULL,
  production_job_id BIGINT UNSIGNED NOT NULL,
  job_card_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  condition_status ENUM('usable', 'damaged', 'quarantined') NOT NULL DEFAULT 'usable',
  status ENUM('draft', 'approved', 'posted', 'rejected') NOT NULL DEFAULT 'posted',
  returned_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mat_ret_num (return_number),
  KEY idx_mat_ret_card (job_card_id, status),
  CONSTRAINT fk_mat_ret_iss FOREIGN KEY (material_issue_id) REFERENCES material_issues (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_ret_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_ret_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_ret_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_ret_user FOREIGN KEY (returned_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_ret_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS material_return_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  material_return_id BIGINT UNSIGNED NOT NULL,
  material_issue_item_id BIGINT UNSIGNED NULL,
  material_requirement_id BIGINT UNSIGNED NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NULL,
  location_id BIGINT UNSIGNED NULL,
  returned_qty DECIMAL(14,4) NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  base_returned_qty DECIMAL(14,4) NOT NULL,
  unit_cost_snapshot DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  total_cost_snapshot DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  stock_movement_id BIGINT UNSIGNED NULL,
  CONSTRAINT fk_mat_ret_item_hdr FOREIGN KEY (material_return_id) REFERENCES material_returns (id) ON DELETE CASCADE,
  CONSTRAINT fk_mat_ret_item_iss FOREIGN KEY (material_issue_item_id) REFERENCES material_issue_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_ret_item_req FOREIGN KEY (material_requirement_id) REFERENCES production_material_requirements (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_ret_item_inv FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_ret_item_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_ret_item_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_mat_ret_item_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  CONSTRAINT fk_mat_ret_item_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_transfers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transfer_number VARCHAR(40) NOT NULL,
  source_warehouse_id BIGINT UNSIGNED NOT NULL,
  destination_warehouse_id BIGINT UNSIGNED NOT NULL,
  status ENUM('draft', 'pending_approval', 'approved', 'in_transit', 'received', 'cancelled') NOT NULL DEFAULT 'pending_approval',
  requested_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  dispatched_by BIGINT UNSIGNED NULL,
  dispatched_at DATETIME NULL,
  received_by BIGINT UNSIGNED NULL,
  received_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stock_trf_num (transfer_number),
  CONSTRAINT fk_stock_trf_src FOREIGN KEY (source_warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_trf_dst FOREIGN KEY (destination_warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_trf_req FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_trf_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_trf_disp FOREIGN KEY (dispatched_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_trf_rec FOREIGN KEY (received_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_transfer_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  stock_transfer_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  source_location_id BIGINT UNSIGNED NULL,
  destination_location_id BIGINT UNSIGNED NULL,
  batch_id BIGINT UNSIGNED NULL,
  requested_qty DECIMAL(14,4) NOT NULL,
  dispatched_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  received_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  variance_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  unit_id BIGINT UNSIGNED NOT NULL,
  unit_cost_snapshot DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  out_movement_id BIGINT UNSIGNED NULL,
  in_movement_id BIGINT UNSIGNED NULL,
  CONSTRAINT fk_stock_trfi_hdr FOREIGN KEY (stock_transfer_id) REFERENCES stock_transfers (id) ON DELETE CASCADE,
  CONSTRAINT fk_stock_trfi_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_trfi_sloc FOREIGN KEY (source_location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_trfi_dloc FOREIGN KEY (destination_location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_trfi_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_trfi_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_trfi_out FOREIGN KEY (out_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_trfi_in FOREIGN KEY (in_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE stock_adjustments
  ADD COLUMN adjustment_type ENUM('positive', 'negative', 'damage', 'expiry_writeoff', 'conversion_fix', 'stock_count_variance') NOT NULL DEFAULT 'negative' AFTER warehouse_id,
  ADD COLUMN location_id BIGINT UNSIGNED NULL AFTER adjustment_type,
  ADD COLUMN batch_id BIGINT UNSIGNED NULL AFTER location_id,
  ADD COLUMN status ENUM('draft', 'pending_approval', 'approved', 'posted', 'rejected') NOT NULL DEFAULT 'pending_approval' AFTER reason,
  ADD COLUMN unit_cost_snapshot DECIMAL(12,4) NULL AFTER status,
  ADD COLUMN total_cost_impact DECIMAL(14,2) NULL AFTER unit_cost_snapshot,
  ADD COLUMN stock_movement_id BIGINT UNSIGNED NULL AFTER total_cost_impact,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejected_by BIGINT UNSIGNED NULL AFTER approved_at,
  ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER rejected_by,
  ADD KEY idx_stock_adj_status (status, created_at),
  ADD CONSTRAINT fk_stock_adj_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_adj_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_adj_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_stock_adj_rej FOREIGN KEY (rejected_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS stock_counts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  count_number VARCHAR(40) NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  count_type ENUM('full', 'cycle', 'category', 'spot') NOT NULL DEFAULT 'cycle',
  status ENUM('planned', 'in_progress', 'pending_approval', 'approved', 'posted', 'cancelled') NOT NULL DEFAULT 'planned',
  blind_count TINYINT(1) NOT NULL DEFAULT 1,
  notes VARCHAR(500) NULL,
  counted_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  posted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stock_count_num (count_number),
  CONSTRAINT fk_stock_cnt_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_cnt_cnt_by FOREIGN KEY (counted_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_cnt_app_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_count_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  stock_count_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  batch_id BIGINT UNSIGNED NULL,
  system_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  counted_quantity DECIMAL(14,4) NULL,
  variance_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  unit_cost_snapshot DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  variance_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  recount_requested TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  stock_adjustment_id BIGINT UNSIGNED NULL,
  CONSTRAINT fk_stock_cnti_hdr FOREIGN KEY (stock_count_id) REFERENCES stock_counts (id) ON DELETE CASCADE,
  CONSTRAINT fk_stock_cnti_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_cnti_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_cnti_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  CONSTRAINT fk_stock_cnti_adj FOREIGN KEY (stock_adjustment_id) REFERENCES stock_adjustments (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quarantine_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quarantine_number VARCHAR(40) NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  batch_id BIGINT UNSIGNED NULL,
  goods_receipt_id BIGINT UNSIGNED NULL,
  source_type VARCHAR(64) NOT NULL DEFAULT 'goods_receipt',
  source_id BIGINT UNSIGNED NULL,
  quantity DECIMAL(14,4) NOT NULL,
  remaining_quarantined_qty DECIMAL(14,4) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status ENUM('quarantined', 'partially_resolved', 'released', 'returned_to_supplier', 'disposed') NOT NULL DEFAULT 'quarantined',
  disposition_notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quarantine_num (quarantine_number),
  KEY idx_quarantine_item (inventory_item_id, status),
  CONSTRAINT fk_quar_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_quar_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_quar_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_quar_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  CONSTRAINT fk_quar_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE SET NULL,
  CONSTRAINT fk_quar_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_quar_rby FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finished_goods_receipts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  receipt_number VARCHAR(40) NOT NULL,
  production_job_id BIGINT UNSIGNED NOT NULL,
  job_card_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  quantity_received DECIMAL(14,4) NOT NULL,
  unit_cost_snapshot DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  status ENUM('posted', 'reserved_for_dispatch') NOT NULL DEFAULT 'posted',
  stock_movement_id BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  received_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fgr_number (receipt_number),
  KEY idx_fgr_order (order_id, status),
  CONSTRAINT fk_fgr_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE RESTRICT,
  CONSTRAINT fk_fgr_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_fgr_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_fgr_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_fgr_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_fgr_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  CONSTRAINT fk_fgr_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL,
  CONSTRAINT fk_fgr_user FOREIGN KEY (received_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Purchase Requisitions, Supplier Quotations, Purchase Orders, GRNs, Incoming QC, Landed Costs, Supplier Invoices & Returns
CREATE TABLE IF NOT EXISTS purchase_requisitions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  requisition_number VARCHAR(40) NOT NULL,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  production_job_id BIGINT UNSIGNED NULL,
  priority ENUM('normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  needed_by_date DATE NULL,
  status ENUM('draft', 'submitted', 'approved', 'rejected', 'converted_to_po', 'cancelled') NOT NULL DEFAULT 'draft',
  notes VARCHAR(500) NULL,
  requested_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pur_req_num (requisition_number),
  KEY idx_pur_req_status (status, needed_by_date),
  CONSTRAINT fk_pur_req_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_req_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL,
  CONSTRAINT fk_pur_req_reqby FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_pur_req_appby FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_requisition_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_requisition_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  preferred_supplier_id BIGINT UNSIGNED NULL,
  requested_qty DECIMAL(14,4) NOT NULL,
  approved_qty DECIMAL(14,4) NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  estimated_unit_price DECIMAL(12,4) NULL,
  notes VARCHAR(255) NULL,
  CONSTRAINT fk_pur_reqi_hdr FOREIGN KEY (purchase_requisition_id) REFERENCES purchase_requisitions (id) ON DELETE CASCADE,
  CONSTRAINT fk_pur_reqi_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pur_reqi_supp FOREIGN KEY (preferred_supplier_id) REFERENCES suppliers (id) ON DELETE SET NULL,
  CONSTRAINT fk_pur_reqi_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_quotations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quotation_number VARCHAR(40) NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  purchase_requisition_id BIGINT UNSIGNED NULL,
  supplier_quote_ref VARCHAR(100) NULL,
  quote_date DATE NOT NULL,
  valid_until DATE NULL,
  currency_code VARCHAR(12) NOT NULL DEFAULT 'BDT',
  subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  freight_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  lead_time_days INT UNSIGNED NULL,
  payment_terms VARCHAR(120) NULL,
  status ENUM('received', 'evaluated', 'selected', 'rejected', 'expired') NOT NULL DEFAULT 'received',
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_supp_quot_num (quotation_number),
  KEY idx_supp_quot_supp (supplier_id, status),
  CONSTRAINT fk_supp_quot_supp FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supp_quot_req FOREIGN KEY (purchase_requisition_id) REFERENCES purchase_requisitions (id) ON DELETE SET NULL,
  CONSTRAINT fk_supp_quot_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_quotation_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_quotation_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(14,4) NOT NULL,
  unit_price DECIMAL(12,4) NOT NULL,
  tax_rate_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL,
  lead_time_days INT UNSIGNED NULL,
  notes VARCHAR(255) NULL,
  CONSTRAINT fk_supp_quoti_hdr FOREIGN KEY (supplier_quotation_id) REFERENCES supplier_quotations (id) ON DELETE CASCADE,
  CONSTRAINT fk_supp_quoti_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supp_quoti_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE purchase_orders
  ADD COLUMN requisition_id BIGINT UNSIGNED NULL AFTER warehouse_id,
  ADD COLUMN supplier_quotation_id BIGINT UNSIGNED NULL AFTER requisition_id,
  ADD COLUMN production_job_id BIGINT UNSIGNED NULL AFTER supplier_quotation_id,
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER production_job_id,
  ADD COLUMN is_outsourced_service TINYINT(1) NOT NULL DEFAULT 0 AFTER production_task_id,
  ADD COLUMN approval_status ENUM('not_required', 'pending_approval', 'approved', 'rejected') NOT NULL DEFAULT 'pending_approval' AFTER status,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER approval_status,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER approved_at,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER discount_amount,
  ADD COLUMN freight_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER tax_amount,
  ADD COLUMN payment_terms VARCHAR(120) NULL AFTER freight_amount,
  ADD COLUMN delivery_terms VARCHAR(255) NULL AFTER payment_terms,
  ADD COLUMN receiving_status ENUM('not_received', 'partially_received', 'fully_received', 'over_received') NOT NULL DEFAULT 'not_received' AFTER payment_status,
  ADD COLUMN invoice_matching_status ENUM('unbilled', 'partially_billed', 'matched', 'discrepancy') NOT NULL DEFAULT 'unbilled' AFTER receiving_status,
  ADD CONSTRAINT fk_po_req FOREIGN KEY (requisition_id) REFERENCES purchase_requisitions (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_po_quot FOREIGN KEY (supplier_quotation_id) REFERENCES supplier_quotations (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_po_prod_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_po_prod_task FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_po_app_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE purchase_order_items
  MODIFY COLUMN inventory_item_id BIGINT UNSIGNED NULL,
  ADD COLUMN item_type ENUM('inventory_item', 'non_stock_service', 'outsourced_production') NOT NULL DEFAULT 'inventory_item' AFTER purchase_order_id,
  ADD COLUMN description_snapshot VARCHAR(255) NULL AFTER inventory_item_id,
  ADD COLUMN purchase_unit_id BIGINT UNSIGNED NULL AFTER description_snapshot,
  ADD COLUMN conversion_factor DECIMAL(16,6) NOT NULL DEFAULT 1.000000 AFTER purchase_unit_id,
  ADD COLUMN base_ordered_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER ordered_quantity,
  ADD COLUMN base_received_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER received_quantity,
  ADD COLUMN accepted_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER base_received_quantity,
  ADD COLUMN rejected_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER accepted_quantity,
  ADD COLUMN tax_rate_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00 AFTER discount_amount,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER tax_rate_percent,
  ADD COLUMN production_job_id BIGINT UNSIGNED NULL AFTER line_total,
  ADD COLUMN production_task_id BIGINT UNSIGNED NULL AFTER production_job_id,
  ADD CONSTRAINT fk_po_items_unit FOREIGN KEY (purchase_unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_po_items_pjob FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_po_items_ptask FOREIGN KEY (production_task_id) REFERENCES production_tasks (id) ON DELETE SET NULL;

ALTER TABLE goods_receipts
  ADD COLUMN supplier_delivery_ref VARCHAR(120) NULL AFTER warehouse_id,
  ADD COLUMN status ENUM('draft', 'inspected', 'posted', 'cancelled') NOT NULL DEFAULT 'draft' AFTER supplier_delivery_ref,
  ADD COLUMN inspection_status ENUM('not_required', 'pending', 'passed', 'partial', 'failed') NOT NULL DEFAULT 'pending' AFTER status,
  ADD COLUMN over_receipt_approved_by BIGINT UNSIGNED NULL AFTER inspection_status,
  ADD COLUMN over_receipt_reason VARCHAR(500) NULL AFTER over_receipt_approved_by,
  ADD COLUMN posted_by BIGINT UNSIGNED NULL AFTER received_by,
  ADD COLUMN posted_at DATETIME NULL AFTER received_at,
  ADD CONSTRAINT fk_grn_over_app FOREIGN KEY (over_receipt_approved_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_grn_posted_by FOREIGN KEY (posted_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE goods_receipt_items
  MODIFY COLUMN inventory_item_id BIGINT UNSIGNED NULL,
  ADD COLUMN location_id BIGINT UNSIGNED NULL AFTER inventory_item_id,
  ADD COLUMN batch_id BIGINT UNSIGNED NULL AFTER location_id,
  ADD COLUMN batch_number VARCHAR(80) NULL AFTER batch_id,
  ADD COLUMN expiry_date DATE NULL AFTER batch_number,
  ADD COLUMN unit_id BIGINT UNSIGNED NULL AFTER expiry_date,
  ADD COLUMN conversion_factor DECIMAL(16,6) NOT NULL DEFAULT 1.000000 AFTER unit_id,
  ADD COLUMN accepted_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER quantity_received,
  ADD COLUMN rejected_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER accepted_qty,
  ADD COLUMN quarantined_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000 AFTER rejected_qty,
  ADD COLUMN landed_unit_cost DECIMAL(12,4) NULL AFTER unit_cost,
  ADD COLUMN inspection_notes VARCHAR(500) NULL AFTER landed_unit_cost,
  ADD COLUMN stock_movement_id BIGINT UNSIGNED NULL AFTER inspection_notes,
  ADD CONSTRAINT fk_grn_item_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_grn_item_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_grn_item_unit FOREIGN KEY (unit_id) REFERENCES measurement_units (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_grn_item_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS incoming_quality_inspections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  goods_receipt_id BIGINT UNSIGNED NOT NULL,
  goods_receipt_item_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  inspector_id BIGINT UNSIGNED NULL,
  inspected_qty DECIMAL(14,4) NOT NULL,
  accepted_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  rejected_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  quarantined_qty DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  gsm_verified TINYINT(1) NULL,
  dimension_verified TINYINT(1) NULL,
  moisture_visual_ok TINYINT(1) NULL,
  result ENUM('passed', 'conditional', 'failed') NOT NULL DEFAULT 'passed',
  notes VARCHAR(500) NULL,
  inspected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inc_qc_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE CASCADE,
  CONSTRAINT fk_inc_qc_grni FOREIGN KEY (goods_receipt_item_id) REFERENCES goods_receipt_items (id) ON DELETE CASCADE,
  CONSTRAINT fk_inc_qc_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_inc_qc_user FOREIGN KEY (inspector_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS landed_cost_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  goods_receipt_id BIGINT UNSIGNED NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  cost_type ENUM('freight', 'customs', 'loading_unloading', 'transport', 'packing', 'other') NOT NULL DEFAULT 'freight',
  allocation_method ENUM('by_value', 'by_quantity') NOT NULL DEFAULT 'by_value',
  amount DECIMAL(12,2) NOT NULL,
  notes VARCHAR(500) NULL,
  allocated_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_landed_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE CASCADE,
  CONSTRAINT fk_landed_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_landed_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE supplier_invoices
  ADD COLUMN goods_receipt_id BIGINT UNSIGNED NULL AFTER purchase_order_id,
  ADD COLUMN subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER due_date,
  ADD COLUMN discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER subtotal_amount,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER discount_amount,
  ADD COLUMN freight_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER tax_amount,
  ADD COLUMN matching_status ENUM('pending', 'matched', 'quantity_mismatch', 'price_mismatch', 'manual_override') NOT NULL DEFAULT 'pending' AFTER status,
  ADD COLUMN matching_notes VARCHAR(500) NULL AFTER matching_status,
  ADD COLUMN approval_status ENUM('pending_approval', 'approved', 'rejected') NOT NULL DEFAULT 'pending_approval' AFTER matching_notes,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER approval_status,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN accounting_posting_status ENUM('not_posted', 'pending_phase_12') NOT NULL DEFAULT 'pending_phase_12' AFTER approved_at,
  ADD COLUMN notes VARCHAR(500) NULL AFTER accounting_posting_status,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER notes,
  ADD CONSTRAINT fk_supp_inv_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_supp_inv_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_supp_inv_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS supplier_invoice_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_invoice_id BIGINT UNSIGNED NOT NULL,
  purchase_order_item_id BIGINT UNSIGNED NULL,
  goods_receipt_item_id BIGINT UNSIGNED NULL,
  inventory_item_id BIGINT UNSIGNED NULL,
  description VARCHAR(255) NOT NULL,
  billed_quantity DECIMAL(14,4) NOT NULL,
  unit_price DECIMAL(12,4) NOT NULL,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL,
  matched_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  po_unit_price_snapshot DECIMAL(12,4) NULL,
  discrepancy_flag ENUM('none', 'qty_mismatch', 'price_mismatch', 'both') NOT NULL DEFAULT 'none',
  CONSTRAINT fk_supp_invi_hdr FOREIGN KEY (supplier_invoice_id) REFERENCES supplier_invoices (id) ON DELETE CASCADE,
  CONSTRAINT fk_supp_invi_poi FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_supp_invi_grni FOREIGN KEY (goods_receipt_item_id) REFERENCES goods_receipt_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_supp_invi_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE purchase_returns
  ADD COLUMN goods_receipt_id BIGINT UNSIGNED NULL AFTER purchase_order_id,
  ADD COLUMN warehouse_id BIGINT UNSIGNED NULL AFTER goods_receipt_id,
  ADD COLUMN status ENUM('draft', 'approved', 'dispatched', 'credited_pending_phase12', 'cancelled') NOT NULL DEFAULT 'draft' AFTER reason,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN dispatched_at DATETIME NULL AFTER approved_at,
  ADD CONSTRAINT fk_pur_ret_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_pur_ret_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pur_ret_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE purchase_return_items
  ADD COLUMN goods_receipt_item_id BIGINT UNSIGNED NULL AFTER inventory_item_id,
  ADD COLUMN batch_id BIGINT UNSIGNED NULL AFTER goods_receipt_item_id,
  ADD COLUMN location_id BIGINT UNSIGNED NULL AFTER batch_id,
  ADD COLUMN disposition ENUM('return_from_usable', 'return_from_quarantine') NOT NULL DEFAULT 'return_from_usable' AFTER line_total,
  ADD COLUMN stock_movement_id BIGINT UNSIGNED NULL AFTER disposition,
  ADD CONSTRAINT fk_pur_reti_grni FOREIGN KEY (goods_receipt_item_id) REFERENCES goods_receipt_items (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_pur_reti_batch FOREIGN KEY (batch_id) REFERENCES inventory_batches (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_pur_reti_loc FOREIGN KEY (location_id) REFERENCES warehouse_locations (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_pur_reti_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL;

ALTER TABLE purchase_adjustments
  ADD COLUMN supplier_invoice_id BIGINT UNSIGNED NULL AFTER purchase_order_id,
  ADD COLUMN adjustment_type ENUM('credit_note_claim', 'price_correction', 'rebate', 'freight_claim', 'other') NOT NULL DEFAULT 'price_correction' AFTER supplier_invoice_id,
  ADD COLUMN status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending' AFTER reason,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD CONSTRAINT fk_pur_adj_inv FOREIGN KEY (supplier_invoice_id) REFERENCES supplier_invoices (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_pur_adj_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

-- 9. Phase 11 Operational Reporting Indexes
CREATE INDEX idx_inv_items_reorder ON inventory_items (is_active, archived_at, reorder_level, min_stock_level);
CREATE INDEX idx_stock_bal_wh_qty ON stock_balances (warehouse_id, quantity_on_hand, quantity_reserved);
CREATE INDEX idx_mat_req_status_item ON production_material_requests (status, material_requirement_id, created_at);
CREATE INDEX idx_grn_status_date ON goods_receipts (status, received_at);
CREATE INDEX idx_supp_inv_match_status ON supplier_invoices (matching_status, approval_status, due_date);
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0025', '0025_inventory_suppliers_purchases.sql', '1aa330724584ca2477f29cfcdf2453f420fda7614661a1ee09f2982687936bfe', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0026_phase12_payments_accounting.sql (SHA-256: f611eb969a2729c1c9dc9736b086fc2db0643b153bfd40973c8ede289910e237)
-- 0026_phase12_payments_accounting.sql
-- Phase 12: Complete Payment Management, Double-Entry Accounting, Customer & Supplier Ledgers, Invoicing & Financial Management
-- Preserves all 202 Phase 01-11 domain tables, 18 modules, 11 roles, and all canonical workflows.

-- 1. Chart of Accounts & Account Group Hierarchy Extensions
ALTER TABLE account_groups
  ADD COLUMN parent_group_id BIGINT UNSIGNED NULL AFTER account_type_id,
  ADD COLUMN sort_order INT NOT NULL DEFAULT 0 AFTER name_bn,
  ADD COLUMN description VARCHAR(255) NULL AFTER sort_order,
  ADD KEY idx_acc_groups_parent (parent_group_id),
  ADD CONSTRAINT fk_acc_groups_parent FOREIGN KEY (parent_group_id) REFERENCES account_groups (id) ON DELETE SET NULL;

ALTER TABLE accounts
  ADD COLUMN parent_account_id BIGINT UNSIGNED NULL AFTER account_group_id,
  ADD COLUMN normal_balance ENUM('debit', 'credit') NOT NULL DEFAULT 'debit' AFTER account_subtype,
  ADD COLUMN is_posting_allowed TINYINT(1) NOT NULL DEFAULT 1 AFTER normal_balance,
  ADD COLUMN is_control_account TINYINT(1) NOT NULL DEFAULT 0 AFTER is_posting_allowed,
  ADD COLUMN currency_code CHAR(3) NOT NULL DEFAULT 'BDT' AFTER is_control_account,
  ADD COLUMN description VARCHAR(500) NULL AFTER currency_code,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER is_active,
  ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD KEY idx_accounts_parent (parent_account_id),
  ADD KEY idx_accounts_subtype (account_subtype, is_active),
  ADD CONSTRAINT fk_accounts_parent FOREIGN KEY (parent_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_accounts_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_accounts_uby FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

-- 2. Payment Accounts (Cash Counter, Bank, MFS, Gateway & COD Clearing), Registers, Transfers & Cheques
CREATE TABLE IF NOT EXISTS payment_accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_code VARCHAR(40) NOT NULL,
  account_type ENUM('cash_counter', 'bank', 'mobile_wallet', 'gateway_clearing', 'cod_clearing') NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  provider_name VARCHAR(120) NULL,
  branch_name VARCHAR(120) NULL,
  account_number_masked VARCHAR(64) NULL,
  routing_number VARCHAR(40) NULL,
  payment_method_id BIGINT UNSIGNED NULL,
  gl_account_id BIGINT UNSIGNED NOT NULL,
  public_instructions_en VARCHAR(500) NULL,
  public_instructions_bn VARCHAR(500) NULL,
  opening_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  current_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_customer_visible TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pay_acc_code (account_code),
  KEY idx_pay_acc_type (account_type, is_active),
  CONSTRAINT fk_pay_acc_method FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id) ON DELETE SET NULL,
  CONSTRAINT fk_pay_acc_gl FOREIGN KEY (gl_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pay_acc_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_pay_acc_uby FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cash_register_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_number VARCHAR(40) NOT NULL,
  payment_account_id BIGINT UNSIGNED NOT NULL,
  opened_by BIGINT UNSIGNED NULL,
  opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  opening_cash DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  expected_cash DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  counted_cash DECIMAL(14,2) NULL,
  variance_amount DECIMAL(14,2) NULL,
  status ENUM('open', 'pending_verification', 'closed', 'discrepancy_flagged') NOT NULL DEFAULT 'open',
  closed_by BIGINT UNSIGNED NULL,
  closed_at DATETIME NULL,
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  UNIQUE KEY uq_cash_reg_num (session_number),
  KEY idx_cash_reg_acc (payment_account_id, status),
  CONSTRAINT fk_cash_reg_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cash_reg_open FOREIGN KEY (opened_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cash_reg_close FOREIGN KEY (closed_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cash_reg_ver FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Financial Periods, Journal Entries & Configurable Event Mapping Extensions
ALTER TABLE financial_periods
  ADD COLUMN fiscal_year_label VARCHAR(32) NULL AFTER period_name,
  ADD COLUMN is_year_end TINYINT(1) NOT NULL DEFAULT 0 AFTER end_date,
  ADD COLUMN reopened_by BIGINT UNSIGNED NULL AFTER closed_at,
  ADD COLUMN reopened_at DATETIME NULL AFTER reopened_by,
  ADD COLUMN reopen_reason VARCHAR(500) NULL AFTER reopened_at,
  ADD COLUMN closing_journal_entry_id BIGINT UNSIGNED NULL AFTER reopen_reason,
  ADD CONSTRAINT fk_fin_period_reopen FOREIGN KEY (reopened_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE journal_entries
  MODIFY COLUMN status ENUM('draft', 'pending_approval', 'approved', 'posted', 'rejected', 'reversed') NOT NULL DEFAULT 'posted',
  ADD COLUMN voucher_type ENUM('journal', 'receipt', 'payment', 'contra', 'sales', 'purchase', 'credit_note', 'debit_note', 'inventory', 'production', 'opening', 'closing') NOT NULL DEFAULT 'journal' AFTER entry_number,
  ADD COLUMN transaction_date DATE NULL AFTER entry_date,
  ADD COLUMN posting_date DATE NULL AFTER transaction_date,
  ADD COLUMN source_module VARCHAR(48) NULL AFTER source_type,
  ADD COLUMN reference_number VARCHAR(64) NULL AFTER source_id,
  ADD COLUMN production_job_id BIGINT UNSIGNED NULL AFTER reference_number,
  ADD COLUMN cost_center VARCHAR(64) NULL AFTER production_job_id,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER reversed_entry_id,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejected_by BIGINT UNSIGNED NULL AFTER approved_at,
  ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER rejected_by,
  ADD COLUMN is_auto_generated TINYINT(1) NOT NULL DEFAULT 0 AFTER rejection_reason,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD KEY idx_je_status_date (status, entry_date),
  ADD KEY idx_je_voucher_type (voucher_type, entry_date),
  ADD CONSTRAINT fk_je_prod_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_je_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_je_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_je_rej FOREIGN KEY (rejected_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE journal_entry_lines
  ADD COLUMN cost_center VARCHAR(64) NULL AFTER party_id,
  ADD COLUMN production_job_id BIGINT UNSIGNED NULL AFTER cost_center,
  ADD COLUMN order_id BIGINT UNSIGNED NULL AFTER production_job_id,
  ADD COLUMN reconciled_flag TINYINT(1) NOT NULL DEFAULT 0 AFTER order_id,
  ADD KEY idx_jel_party (party_type, party_id),
  ADD KEY idx_jel_order (order_id),
  ADD CONSTRAINT fk_jel_prod_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_jel_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS accounting_event_mappings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_key VARCHAR(80) NOT NULL,
  module_key VARCHAR(48) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  debit_account_id BIGINT UNSIGNED NULL,
  credit_account_id BIGINT UNSIGNED NULL,
  tax_account_id BIGINT UNSIGNED NULL,
  clearing_account_id BIGINT UNSIGNED NULL,
  is_auto_post_enabled TINYINT(1) NOT NULL DEFAULT 1,
  requires_policy_config TINYINT(1) NOT NULL DEFAULT 0,
  policy_setting_key VARCHAR(80) NULL,
  notes VARCHAR(500) NULL,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_acc_evt_map_key (event_key),
  CONSTRAINT fk_aem_debit FOREIGN KEY (debit_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_aem_credit FOREIGN KEY (credit_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_aem_tax FOREIGN KEY (tax_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_aem_clear FOREIGN KEY (clearing_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_aem_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_uuid CHAR(36) NOT NULL,
  event_key VARCHAR(80) NOT NULL,
  idempotency_key VARCHAR(160) NOT NULL,
  source_module VARCHAR(48) NOT NULL,
  source_type VARCHAR(64) NOT NULL,
  source_id BIGINT UNSIGNED NOT NULL,
  event_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  payload_json JSON NOT NULL,
  status ENUM('pending', 'posted', 'unmapped', 'failed', 'ignored') NOT NULL DEFAULT 'pending',
  journal_entry_id BIGINT UNSIGNED NULL,
  error_message VARCHAR(500) NULL,
  retry_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_by BIGINT UNSIGNED NULL,
  processed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_acc_events_uuid (event_uuid),
  UNIQUE KEY uq_acc_events_idemp (idempotency_key),
  KEY idx_acc_events_status (status, event_key, created_at),
  CONSTRAINT fk_ae_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
  CONSTRAINT fk_ae_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Sales Invoices (Proforma, Partial & Commercial Invoicing), Line Snapshots & Credit/Debit Notes
ALTER TABLE sales_invoices
  ADD KEY idx_sales_inv_order (order_id);

ALTER TABLE sales_invoices
  DROP INDEX uq_sales_inv_order,
  ADD COLUMN invoice_type ENUM('proforma', 'commercial') NOT NULL DEFAULT 'commercial' AFTER invoice_number,
  ADD COLUMN invoice_status ENUM('draft', 'approved', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled', 'credited') NOT NULL DEFAULT 'issued' AFTER total_amount,
  ADD COLUMN paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER total_amount,
  ADD COLUMN credit_note_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER paid_amount,
  ADD COLUMN due_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER credit_note_amount,
  ADD COLUMN tax_breakdown_json JSON NULL AFTER due_amount,
  ADD COLUMN billing_snapshot_json JSON NULL AFTER tax_breakdown_json,
  ADD COLUMN notes VARCHAR(500) NULL AFTER billing_snapshot_json,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN cancelled_by BIGINT UNSIGNED NULL AFTER approved_at,
  ADD COLUMN cancelled_at DATETIME NULL AFTER cancelled_by,
  ADD COLUMN cancellation_reason VARCHAR(500) NULL AFTER cancelled_at,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD KEY idx_sales_inv_status (invoice_status, due_date),
  ADD KEY idx_sales_inv_customer (customer_id, issue_date),
  ADD CONSTRAINT fk_sales_inv_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_sales_inv_can FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS sales_invoice_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sales_invoice_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NULL,
  description_en VARCHAR(255) NOT NULL,
  description_bn VARCHAR(255) NULL,
  quantity DECIMAL(12,2) NOT NULL,
  unit_price DECIMAL(12,4) NOT NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_rate_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_sii_invoice FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id) ON DELETE CASCADE,
  CONSTRAINT fk_sii_order_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE credit_notes
  MODIFY COLUMN sales_invoice_id BIGINT UNSIGNED NULL,
  ADD COLUMN order_id BIGINT UNSIGNED NULL AFTER sales_invoice_id,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER amount,
  ADD COLUMN total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER tax_amount,
  ADD COLUMN credit_type ENUM('invoice_adjustment', 'sales_return', 'overcharge', 'refund_credit') NOT NULL DEFAULT 'invoice_adjustment' AFTER total_amount,
  ADD COLUMN status ENUM('draft', 'approved', 'posted', 'voided') NOT NULL DEFAULT 'posted' AFTER reason,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD CONSTRAINT fk_cn_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_cn_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE debit_notes
  ADD COLUMN purchase_order_id BIGINT UNSIGNED NULL AFTER supplier_invoice_id,
  ADD COLUMN purchase_return_id BIGINT UNSIGNED NULL AFTER purchase_order_id,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER amount,
  ADD COLUMN total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER tax_amount,
  ADD COLUMN status ENUM('draft', 'approved', 'posted', 'voided') NOT NULL DEFAULT 'posted' AFTER reason,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD CONSTRAINT fk_dn_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_dn_pr FOREIGN KEY (purchase_return_id) REFERENCES purchase_returns (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_dn_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

-- 5. Payments, Allocations, Receipts, Refunds, Evidence & Gateways
ALTER TABLE payments
  ADD COLUMN sales_invoice_id BIGINT UNSIGNED NULL AFTER order_id,
  ADD COLUMN payment_account_id BIGINT UNSIGNED NULL AFTER payment_method_id,
  ADD COLUMN is_customer_deposit TINYINT(1) NOT NULL DEFAULT 0 AFTER payment_type,
  ADD COLUMN unallocated_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER amount,
  ADD COLUMN sender_phone_masked VARCHAR(32) NULL AFTER sender_account_masked,
  ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER verified_at,
  ADD COLUMN rejected_by BIGINT UNSIGNED NULL AFTER rejection_reason,
  ADD COLUMN rejected_at DATETIME NULL AFTER rejected_by,
  ADD COLUMN duplicate_warning_flag TINYINT(1) NOT NULL DEFAULT 0 AFTER rejected_at,
  ADD COLUMN journal_entry_id BIGINT UNSIGNED NULL AFTER duplicate_warning_flag,
  ADD COLUMN source_channel ENUM('customer_portal', 'admin_counter', 'pos_phone', 'gateway_webhook', 'cod_settlement') NOT NULL DEFAULT 'admin_counter' AFTER journal_entry_id,
  ADD COLUMN cash_register_session_id BIGINT UNSIGNED NULL AFTER source_channel,
  ADD KEY idx_payments_ext_ref (external_reference),
  ADD KEY idx_payments_invoice (sales_invoice_id),
  ADD CONSTRAINT fk_payments_invoice FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_payments_account FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_payments_rej_by FOREIGN KEY (rejected_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_payments_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_payments_cash_reg FOREIGN KEY (cash_register_session_id) REFERENCES cash_register_sessions (id) ON DELETE SET NULL;

ALTER TABLE payment_allocations
  ADD COLUMN sales_invoice_id BIGINT UNSIGNED NULL AFTER order_id,
  ADD COLUMN status ENUM('active', 'reversed') NOT NULL DEFAULT 'active' AFTER allocated_amount,
  ADD COLUMN reversed_at DATETIME NULL AFTER allocated_by,
  ADD COLUMN reversed_by BIGINT UNSIGNED NULL AFTER reversed_at,
  ADD KEY idx_pay_alloc_invoice (sales_invoice_id, status),
  ADD CONSTRAINT fk_pay_alloc_invoice FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pay_alloc_rev_by FOREIGN KEY (reversed_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE payment_receipts
  ADD COLUMN receipt_type ENUM('payment_receipt', 'refund_receipt', 'deposit_receipt') NOT NULL DEFAULT 'payment_receipt' AFTER receipt_number,
  ADD COLUMN customer_id BIGINT UNSIGNED NULL AFTER receipt_type,
  ADD COLUMN order_id BIGINT UNSIGNED NULL AFTER customer_id,
  ADD COLUMN sales_invoice_id BIGINT UNSIGNED NULL AFTER order_id,
  ADD COLUMN amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER sales_invoice_id,
  ADD COLUMN payload_snapshot_json JSON NULL AFTER amount,
  ADD COLUMN voided_at DATETIME NULL AFTER issued_by,
  ADD CONSTRAINT fk_receipt_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_receipt_ord FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_receipt_inv FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id) ON DELETE RESTRICT;

ALTER TABLE payment_refunds
  MODIFY COLUMN payment_id BIGINT UNSIGNED NULL,
  MODIFY COLUMN order_id BIGINT UNSIGNED NULL,
  ADD COLUMN customer_id BIGINT UNSIGNED NULL AFTER order_id,
  ADD COLUMN sales_invoice_id BIGINT UNSIGNED NULL AFTER customer_id,
  ADD COLUMN credit_note_id BIGINT UNSIGNED NULL AFTER sales_invoice_id,
  ADD COLUMN payment_account_id BIGINT UNSIGNED NULL AFTER credit_note_id,
  ADD COLUMN refund_method_key VARCHAR(48) NULL AFTER payment_account_id,
  ADD COLUMN refund_mode ENUM('cash_bank_payout', 'customer_credit_wallet', 'gateway_refund') NOT NULL DEFAULT 'cash_bank_payout' AFTER refund_method_key,
  ADD COLUMN external_reference VARCHAR(150) NULL AFTER reason,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejected_reason VARCHAR(500) NULL AFTER approved_at,
  ADD COLUMN journal_entry_id BIGINT UNSIGNED NULL AFTER processed_at,
  ADD CONSTRAINT fk_refund_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_refund_inv FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_refund_cn FOREIGN KEY (credit_note_id) REFERENCES credit_notes (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_refund_pay_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_refund_app_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_refund_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS payment_gateway_configs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider_key ENUM('sslcommerz', 'bkash', 'nagad') NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  environment ENUM('sandbox', 'production') NOT NULL DEFAULT 'sandbox',
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  settlement_account_id BIGINT UNSIGNED NULL,
  fee_expense_account_id BIGINT UNSIGNED NULL,
  callback_base_url VARCHAR(255) NULL,
  credentials_status ENUM('unconfigured', 'configured') NOT NULL DEFAULT 'unconfigured',
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pgw_provider (provider_key),
  CONSTRAINT fk_pgw_settle_acc FOREIGN KEY (settlement_account_id) REFERENCES payment_accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_pgw_fee_acc FOREIGN KEY (fee_expense_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_pgw_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_gateway_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider_key VARCHAR(40) NOT NULL,
  event_idempotency_key VARCHAR(160) NOT NULL,
  payment_id BIGINT UNSIGNED NULL,
  order_id BIGINT UNSIGNED NULL,
  gateway_txn_id VARCHAR(150) NULL,
  signature_valid TINYINT(1) NOT NULL DEFAULT 0,
  event_status ENUM('received', 'verified', 'rejected', 'duplicate', 'error') NOT NULL DEFAULT 'received',
  amount DECIMAL(14,2) NULL,
  raw_payload_json JSON NOT NULL,
  processed_at DATETIME NULL,
  error_message VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pgw_evt_idemp (event_idempotency_key),
  KEY idx_pgw_evt_txn (provider_key, gateway_txn_id),
  CONSTRAINT fk_pgw_evt_pay FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE SET NULL,
  CONSTRAINT fk_pgw_evt_ord FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Income, Expenses, Opening Balances, Transfers, Cheques, Bank Recon, Equity/Loans/Assets & Supplier Settlements
CREATE TABLE IF NOT EXISTS income_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(48) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_bn VARCHAR(120) NOT NULL,
  default_account_id BIGINT UNSIGNED NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_inc_cat_code (code),
  CONSTRAINT fk_inc_cat_acc FOREIGN KEY (default_account_id) REFERENCES accounts (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE income_entries
  ADD COLUMN income_category_id BIGINT UNSIGNED NULL AFTER income_number,
  ADD COLUMN payment_account_id BIGINT UNSIGNED NULL AFTER deposit_account_id,
  ADD COLUMN party_type ENUM('customer', 'supplier', 'other', 'none') NOT NULL DEFAULT 'none' AFTER source_description,
  ADD COLUMN party_id BIGINT UNSIGNED NULL AFTER party_type,
  ADD COLUMN status ENUM('draft', 'approved', 'posted', 'reversed') NOT NULL DEFAULT 'posted' AFTER reference_no,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER recorded_by,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN notes VARCHAR(500) NULL AFTER reference_no,
  ADD CONSTRAINT fk_inc_cat FOREIGN KEY (income_category_id) REFERENCES income_categories (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inc_pay_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_inc_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE expenses
  ADD COLUMN payment_account_id BIGINT UNSIGNED NULL AFTER paid_from_account_id,
  ADD COLUMN supplier_id BIGINT UNSIGNED NULL AFTER payee_name,
  ADD COLUMN production_job_id BIGINT UNSIGNED NULL AFTER supplier_id,
  ADD COLUMN order_id BIGINT UNSIGNED NULL AFTER production_job_id,
  ADD COLUMN tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER amount,
  ADD COLUMN total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER tax_amount,
  ADD COLUMN status ENUM('draft', 'pending_approval', 'approved', 'posted', 'rejected', 'reversed') NOT NULL DEFAULT 'posted' AFTER notes,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER recorded_by,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER approved_at,
  ADD CONSTRAINT fk_exp_pay_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_exp_supp FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_exp_prod FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_exp_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_exp_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE supplier_invoices
  ADD COLUMN paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER total_amount,
  ADD COLUMN credit_applied_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER paid_amount,
  ADD COLUMN journal_entry_id BIGINT UNSIGNED NULL AFTER accounting_posting_status,
  MODIFY COLUMN accounting_posting_status ENUM('not_posted', 'pending_phase_12', 'posted', 'reversed', 'failed') NOT NULL DEFAULT 'pending_phase_12',
  ADD CONSTRAINT fk_supp_inv_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT;

ALTER TABLE purchase_payments
  MODIFY COLUMN purchase_order_id BIGINT UNSIGNED NULL,
  ADD COLUMN idempotency_key VARCHAR(128) NULL AFTER payment_number,
  ADD COLUMN supplier_invoice_id BIGINT UNSIGNED NULL AFTER purchase_order_id,
  ADD COLUMN payment_account_id BIGINT UNSIGNED NULL AFTER payment_method_id,
  ADD COLUMN is_advance TINYINT(1) NOT NULL DEFAULT 0 AFTER payment_account_id,
  ADD COLUMN status ENUM('draft', 'approved', 'posted', 'reversed') NOT NULL DEFAULT 'posted' AFTER notes,
  ADD COLUMN journal_entry_id BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN approved_by BIGINT UNSIGNED NULL AFTER recorded_by,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER approved_at,
  ADD UNIQUE KEY uq_pur_pay_idemp (idempotency_key),
  ADD CONSTRAINT fk_pur_pay_inv FOREIGN KEY (supplier_invoice_id) REFERENCES supplier_invoices (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pur_pay_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pur_pay_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pur_pay_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS supplier_payment_allocations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_payment_id BIGINT UNSIGNED NOT NULL,
  supplier_invoice_id BIGINT UNSIGNED NOT NULL,
  allocated_amount DECIMAL(12,2) NOT NULL,
  status ENUM('active', 'reversed') NOT NULL DEFAULT 'active',
  allocated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  allocated_by BIGINT UNSIGNED NULL,
  KEY idx_sp_alloc_inv (supplier_invoice_id, status),
  CONSTRAINT fk_sp_alloc_pay FOREIGN KEY (purchase_payment_id) REFERENCES purchase_payments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sp_alloc_inv FOREIGN KEY (supplier_invoice_id) REFERENCES supplier_invoices (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sp_alloc_user FOREIGN KEY (allocated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE purchase_returns
  ADD COLUMN debit_note_id BIGINT UNSIGNED NULL AFTER supplier_id,
  MODIFY COLUMN status ENUM('draft', 'approved', 'dispatched', 'credited_pending_phase12', 'credited', 'cancelled') NOT NULL DEFAULT 'draft',
  ADD CONSTRAINT fk_pur_ret_dn FOREIGN KEY (debit_note_id) REFERENCES debit_notes (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS account_transfers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transfer_number VARCHAR(40) NOT NULL,
  from_payment_account_id BIGINT UNSIGNED NOT NULL,
  to_payment_account_id BIGINT UNSIGNED NOT NULL,
  transfer_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  fee_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  reference_no VARCHAR(120) NULL,
  status ENUM('draft', 'approved', 'posted', 'reversed') NOT NULL DEFAULT 'posted',
  journal_entry_id BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_acc_trf_num (transfer_number),
  CONSTRAINT fk_acc_trf_from FOREIGN KEY (from_payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_acc_trf_to FOREIGN KEY (to_payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_acc_trf_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_acc_trf_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_acc_trf_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cheques (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cheque_number VARCHAR(64) NOT NULL,
  direction ENUM('received', 'issued') NOT NULL,
  party_type ENUM('customer', 'supplier', 'other') NOT NULL,
  party_id BIGINT UNSIGNED NULL,
  payment_id BIGINT UNSIGNED NULL,
  purchase_payment_id BIGINT UNSIGNED NULL,
  payment_account_id BIGINT UNSIGNED NULL,
  bank_name VARCHAR(150) NOT NULL,
  branch_name VARCHAR(120) NULL,
  issue_date DATE NOT NULL,
  cheque_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  status ENUM('received', 'issued', 'deposited', 'presented', 'cleared', 'bounced', 'cancelled') NOT NULL DEFAULT 'received',
  cleared_at DATETIME NULL,
  bounced_at DATETIME NULL,
  bounce_reason VARCHAR(500) NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_cheques_status (status, cheque_date),
  CONSTRAINT fk_chq_pay FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE SET NULL,
  CONSTRAINT fk_chq_ppay FOREIGN KEY (purchase_payment_id) REFERENCES purchase_payments (id) ON DELETE SET NULL,
  CONSTRAINT fk_chq_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_chq_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
  CONSTRAINT fk_chq_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bank_reconciliation_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reconciliation_number VARCHAR(40) NOT NULL,
  payment_account_id BIGINT UNSIGNED NOT NULL,
  statement_start_date DATE NOT NULL,
  statement_end_date DATE NOT NULL,
  opening_statement_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  closing_statement_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  book_closing_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  difference_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status ENUM('draft', 'in_progress', 'reconciled', 'closed') NOT NULL DEFAULT 'in_progress',
  reconciled_by BIGINT UNSIGNED NULL,
  reconciled_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bank_recon_num (reconciliation_number),
  CONSTRAINT fk_brs_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_brs_user FOREIGN KEY (reconciled_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bank_statement_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reconciliation_session_id BIGINT UNSIGNED NOT NULL,
  transaction_date DATE NOT NULL,
  value_date DATE NULL,
  description VARCHAR(255) NOT NULL,
  bank_reference VARCHAR(120) NULL,
  debit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  credit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  running_balance DECIMAL(14,2) NULL,
  match_status ENUM('unmatched', 'matched', 'excluded', 'adjustment_posted') NOT NULL DEFAULT 'unmatched',
  matched_journal_line_id BIGINT UNSIGNED NULL,
  matched_payment_id BIGINT UNSIGNED NULL,
  matched_expense_id BIGINT UNSIGNED NULL,
  matched_transfer_id BIGINT UNSIGNED NULL,
  matched_by BIGINT UNSIGNED NULL,
  matched_at DATETIME NULL,
  CONSTRAINT fk_bsl_sess FOREIGN KEY (reconciliation_session_id) REFERENCES bank_reconciliation_sessions (id) ON DELETE CASCADE,
  CONSTRAINT fk_bsl_jel FOREIGN KEY (matched_journal_line_id) REFERENCES journal_entry_lines (id) ON DELETE SET NULL,
  CONSTRAINT fk_bsl_pay FOREIGN KEY (matched_payment_id) REFERENCES payments (id) ON DELETE SET NULL,
  CONSTRAINT fk_bsl_exp FOREIGN KEY (matched_expense_id) REFERENCES expenses (id) ON DELETE SET NULL,
  CONSTRAINT fk_bsl_trf FOREIGN KEY (matched_transfer_id) REFERENCES account_transfers (id) ON DELETE SET NULL,
  CONSTRAINT fk_bsl_user FOREIGN KEY (matched_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS opening_balance_batches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  batch_number VARCHAR(40) NOT NULL,
  effective_date DATE NOT NULL,
  financial_period_id BIGINT UNSIGNED NULL,
  status ENUM('draft', 'approved', 'posted', 'reversed') NOT NULL DEFAULT 'draft',
  total_debit DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total_credit DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  journal_entry_id BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  posted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ob_batch_num (batch_number),
  CONSTRAINT fk_ob_period FOREIGN KEY (financial_period_id) REFERENCES financial_periods (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ob_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ob_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_ob_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS opening_balance_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  opening_balance_batch_id BIGINT UNSIGNED NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  payment_account_id BIGINT UNSIGNED NULL,
  party_type ENUM('customer', 'supplier', 'none') NOT NULL DEFAULT 'none',
  party_id BIGINT UNSIGNED NULL,
  debit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  credit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  memo VARCHAR(255) NULL,
  CONSTRAINT fk_obl_batch FOREIGN KEY (opening_balance_batch_id) REFERENCES opening_balance_batches (id) ON DELETE CASCADE,
  CONSTRAINT fk_obl_acc FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_obl_pay_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS equity_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_number VARCHAR(40) NOT NULL,
  transaction_type ENUM('capital_injection', 'owner_drawing', 'dividend_distribution', 'retained_earnings_transfer') NOT NULL,
  transaction_date DATE NOT NULL,
  equity_account_id BIGINT UNSIGNED NOT NULL,
  payment_account_id BIGINT UNSIGNED NULL,
  amount DECIMAL(14,2) NOT NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_eq_tx_num (transaction_number),
  CONSTRAINT fk_eq_tx_acc FOREIGN KEY (equity_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_eq_tx_pay_acc FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_eq_tx_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_eq_tx_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_eq_tx_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS loan_accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  loan_code VARCHAR(40) NOT NULL,
  lender_name VARCHAR(150) NOT NULL,
  loan_account_id BIGINT UNSIGNED NOT NULL,
  interest_expense_account_id BIGINT UNSIGNED NULL,
  principal_amount DECIMAL(14,2) NOT NULL,
  outstanding_principal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  start_date DATE NOT NULL,
  maturity_date DATE NULL,
  status ENUM('active', 'settled', 'closed') NOT NULL DEFAULT 'active',
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_loan_code (loan_code),
  CONSTRAINT fk_loan_acc FOREIGN KEY (loan_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_int_acc FOREIGN KEY (interest_expense_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_loan_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fixed_assets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  asset_code VARCHAR(40) NOT NULL,
  asset_name_en VARCHAR(180) NOT NULL,
  asset_name_bn VARCHAR(180) NULL,
  asset_account_id BIGINT UNSIGNED NOT NULL,
  acquisition_date DATE NOT NULL,
  acquisition_cost DECIMAL(14,2) NOT NULL,
  salvage_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  useful_life_months INT UNSIGNED NULL,
  accumulated_depreciation DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status ENUM('active', 'disposed', 'written_off') NOT NULL DEFAULT 'active',
  journal_entry_id BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fixed_asset_code (asset_code),
  CONSTRAINT fk_fa_acc FOREIGN KEY (asset_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_fa_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_fa_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_evidence (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  evidence_uuid CHAR(36) NOT NULL,
  payment_id BIGINT UNSIGNED NULL,
  payment_refund_id BIGINT UNSIGNED NULL,
  expense_id BIGINT UNSIGNED NULL,
  purchase_payment_id BIGINT UNSIGNED NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(180) NOT NULL,
  relative_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pay_ev_uuid (evidence_uuid),
  KEY idx_pay_ev_pay (payment_id, is_archived),
  CONSTRAINT fk_pe_pay FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE CASCADE,
  CONSTRAINT fk_pe_ref FOREIGN KEY (payment_refund_id) REFERENCES payment_refunds (id) ON DELETE CASCADE,
  CONSTRAINT fk_pe_exp FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE CASCADE,
  CONSTRAINT fk_pe_ppay FOREIGN KEY (purchase_payment_id) REFERENCES purchase_payments (id) ON DELETE CASCADE,
  CONSTRAINT fk_pe_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Sub-ledger & Audit Extensions
ALTER TABLE customer_ledgers
  ADD COLUMN journal_entry_line_id BIGINT UNSIGNED NULL AFTER journal_entry_id,
  ADD COLUMN reference_number VARCHAR(64) NULL AFTER reference_id,
  ADD COLUMN order_id BIGINT UNSIGNED NULL AFTER reference_number,
  ADD COLUMN due_date DATE NULL AFTER order_id,
  ADD COLUMN is_reversed TINYINT(1) NOT NULL DEFAULT 0 AFTER description,
  ADD COLUMN reversed_ledger_id BIGINT UNSIGNED NULL AFTER is_reversed,
  ADD KEY idx_cust_ledger_order (order_id),
  ADD CONSTRAINT fk_cl_jel FOREIGN KEY (journal_entry_line_id) REFERENCES journal_entry_lines (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_cl_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_cl_rev FOREIGN KEY (reversed_ledger_id) REFERENCES customer_ledgers (id) ON DELETE SET NULL;

ALTER TABLE supplier_ledgers
  ADD COLUMN journal_entry_line_id BIGINT UNSIGNED NULL AFTER journal_entry_id,
  ADD COLUMN reference_number VARCHAR(64) NULL AFTER reference_id,
  ADD COLUMN purchase_order_id BIGINT UNSIGNED NULL AFTER reference_number,
  ADD COLUMN due_date DATE NULL AFTER purchase_order_id,
  ADD COLUMN is_reversed TINYINT(1) NOT NULL DEFAULT 0 AFTER description,
  ADD COLUMN reversed_ledger_id BIGINT UNSIGNED NULL AFTER is_reversed,
  ADD KEY idx_supp_ledger_po (purchase_order_id),
  ADD CONSTRAINT fk_sl_jel FOREIGN KEY (journal_entry_line_id) REFERENCES journal_entry_lines (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_sl_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_sl_rev FOREIGN KEY (reversed_ledger_id) REFERENCES supplier_ledgers (id) ON DELETE SET NULL;

ALTER TABLE accounting_audit_logs
  ADD COLUMN module_key VARCHAR(48) NULL AFTER journal_entry_id,
  ADD COLUMN entity_type VARCHAR(64) NULL AFTER action_type,
  ADD COLUMN entity_id BIGINT UNSIGNED NULL AFTER entity_type,
  ADD COLUMN ip_address VARCHAR(64) NULL AFTER details,
  ADD COLUMN user_agent VARCHAR(255) NULL AFTER ip_address,
  ADD KEY idx_acc_audit_entity (entity_type, entity_id, created_at);

-- 8. Phase 12 Financial Reporting Indexes
CREATE INDEX idx_payments_method_status_date ON payments (payment_method_id, status, paid_at);
CREATE INDEX idx_payment_refunds_status ON payment_refunds (status, created_at);
CREATE INDEX idx_expenses_status_date ON expenses (status, expense_date);
CREATE INDEX idx_income_status_date ON income_entries (status, income_date);
CREATE INDEX idx_supp_inv_status_due ON supplier_invoices (status, approval_status, due_date);
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0026', '0026_phase12_payments_accounting.sql', 'f611eb969a2729c1c9dc9736b086fc2db0643b153bfd40973c8ede289910e237', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0027_phase13_delivery_management.sql (SHA-256: 05b2e024331d2500adfb278fbfe2c7976670423b229ea75433affee0c7eb86ca)
-- 0027_phase13_delivery_management.sql
-- Phase 13: Complete Delivery Management, Shipment Tracking, Courier Management,
-- Delivery Staff Workspace, Returns/Incidents & COD Settlement
-- Additive migration only. Preserves all 7 canonical delivery statuses, 19 order statuses,
-- 6 stock movement types, and Phase 12 double-entry accounting tables.

-- 1. Extend existing delivery_methods
ALTER TABLE delivery_methods
  ADD COLUMN description_en VARCHAR(500) NULL AFTER name_bn,
  ADD COLUMN description_bn VARCHAR(500) NULL AFTER description_en,
  ADD COLUMN is_customer_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active,
  ADD COLUMN cod_allowed TINYINT(1) NOT NULL DEFAULT 1 AFTER is_customer_visible,
  ADD COLUMN tracking_enabled TINYINT(1) NOT NULL DEFAULT 1 AFTER cod_allowed,
  ADD COLUMN requires_address TINYINT(1) NOT NULL DEFAULT 1 AFTER tracking_enabled,
  ADD COLUMN pricing_mode ENUM('fixed', 'zone', 'weight', 'package', 'quantity', 'distance', 'order_value', 'free_above', 'manual_quote') NOT NULL DEFAULT 'zone' AFTER requires_address,
  ADD COLUMN fixed_charge DECIMAL(12,2) NULL AFTER pricing_mode,
  ADD COLUMN min_weight_kg DECIMAL(10,3) NULL AFTER fixed_charge,
  ADD COLUMN max_weight_kg DECIMAL(10,3) NULL AFTER min_weight_kg,
  ADD COLUMN max_length_cm DECIMAL(10,2) NULL AFTER max_weight_kg,
  ADD COLUMN max_width_cm DECIMAL(10,2) NULL AFTER max_length_cm,
  ADD COLUMN max_height_cm DECIMAL(10,2) NULL AFTER max_width_cm,
  ADD COLUMN estimated_min_days SMALLINT UNSIGNED NULL AFTER max_height_cm,
  ADD COLUMN estimated_max_days SMALLINT UNSIGNED NULL AFTER estimated_min_days,
  ADD COLUMN handling_notes VARCHAR(500) NULL AFTER estimated_max_days,
  ADD COLUMN allowed_zone_ids_json JSON NULL AFTER handling_notes,
  ADD COLUMN sort_order INT NOT NULL DEFAULT 0 AFTER allowed_zone_ids_json,
  ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at;

-- 2. Extend existing delivery_zones (Bangladesh geographic coverage & zone pricing)
ALTER TABLE delivery_zones
  ADD COLUMN division VARCHAR(80) NULL AFTER name_bn,
  ADD COLUMN district VARCHAR(100) NULL AFTER division,
  ADD COLUMN upazila_thana VARCHAR(120) NULL AFTER district,
  ADD COLUMN locality VARCHAR(150) NULL AFTER upazila_thana,
  ADD COLUMN postal_code_pattern VARCHAR(60) NULL AFTER locality,
  ADD COLUMN custom_service_area VARCHAR(255) NULL AFTER postal_code_pattern,
  ADD COLUMN zone_group VARCHAR(64) NOT NULL DEFAULT 'custom' AFTER custom_service_area,
  ADD COLUMN description_en VARCHAR(400) NULL AFTER zone_group,
  ADD COLUMN description_bn VARCHAR(400) NULL AFTER description_en,
  ADD COLUMN pricing_mode ENUM('fixed', 'zone', 'weight', 'package', 'quantity', 'manual_quote') NOT NULL DEFAULT 'zone' AFTER description_bn,
  ADD COLUMN per_kg_charge DECIMAL(12,2) NULL AFTER base_charge,
  ADD COLUMN per_package_charge DECIMAL(12,2) NULL AFTER per_kg_charge,
  ADD COLUMN per_unit_charge DECIMAL(12,4) NULL AFTER per_package_charge,
  ADD COLUMN handling_surcharge DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER per_unit_charge,
  ADD COLUMN free_above_amount DECIMAL(12,2) NULL AFTER handling_surcharge,
  ADD COLUMN cod_allowed TINYINT(1) NOT NULL DEFAULT 1 AFTER free_above_amount,
  ADD COLUMN cod_fee_type ENUM('none', 'fixed', 'percentage') NOT NULL DEFAULT 'none' AFTER cod_allowed,
  ADD COLUMN cod_fee_value DECIMAL(12,4) NOT NULL DEFAULT 0.0000 AFTER cod_fee_type,
  ADD COLUMN min_charge DECIMAL(12,2) NULL AFTER cod_fee_value,
  ADD COLUMN max_charge DECIMAL(12,2) NULL AFTER min_charge,
  ADD COLUMN is_serviceable_verified TINYINT(1) NOT NULL DEFAULT 0 AFTER max_charge,
  ADD COLUMN is_pricing_configured TINYINT(1) NOT NULL DEFAULT 0 AFTER is_serviceable_verified,
  ADD KEY idx_delivery_zones_geo (division, district, is_active);

-- 3. Courier Providers (manual & future official API adapters; never fabricated creds)
CREATE TABLE IF NOT EXISTS courier_providers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider_code VARCHAR(48) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  contact_person VARCHAR(120) NULL,
  contact_phone VARCHAR(40) NULL,
  contact_email VARCHAR(191) NULL,
  website_url VARCHAR(255) NULL,
  tracking_url_template VARCHAR(500) NULL,
  integration_mode ENUM('manual', 'api') NOT NULL DEFAULT 'manual',
  credentials_status ENUM('unconfigured', 'configured') NOT NULL DEFAULT 'unconfigured',
  auto_booking_enabled TINYINT(1) NOT NULL DEFAULT 0,
  webhook_enabled TINYINT(1) NOT NULL DEFAULT 0,
  webhook_secret_env_key VARCHAR(80) NULL,
  api_base_url VARCHAR(255) NULL,
  cod_supported TINYINT(1) NOT NULL DEFAULT 1,
  max_weight_kg DECIMAL(10,3) NULL,
  max_dimension_cm DECIMAL(10,2) NULL,
  volumetric_divisor INT UNSIGNED NULL,
  supported_zone_ids_json JSON NULL,
  settlement_terms VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  notes TEXT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_courier_providers_code (provider_code),
  KEY idx_courier_providers_active (is_active, integration_mode),
  CONSTRAINT fk_courier_prov_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Courier Services per Provider
CREATE TABLE IF NOT EXISTS courier_services (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  courier_provider_id BIGINT UNSIGNED NOT NULL,
  service_code VARCHAR(48) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  delivery_type ENUM('same_day', 'next_day', 'standard', 'express', 'heavy_cargo', 'custom') NOT NULL DEFAULT 'standard',
  estimated_min_days SMALLINT UNSIGNED NULL,
  estimated_max_days SMALLINT UNSIGNED NULL,
  min_weight_kg DECIMAL(10,3) NULL,
  max_weight_kg DECIMAL(10,3) NULL,
  max_length_cm DECIMAL(10,2) NULL,
  max_width_cm DECIMAL(10,2) NULL,
  max_height_cm DECIMAL(10,2) NULL,
  volumetric_divisor INT UNSIGNED NULL,
  base_rate DECIMAL(12,2) NULL,
  per_kg_rate DECIMAL(12,2) NULL,
  cod_fee_type ENUM('none', 'fixed', 'percentage') NOT NULL DEFAULT 'none',
  cod_fee_value DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  cod_supported TINYINT(1) NOT NULL DEFAULT 1,
  is_rate_configured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_courier_service_code (courier_provider_id, service_code),
  CONSTRAINT fk_courier_svc_prov FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Delivery Pricing Rules (server-authoritative charge engine)
CREATE TABLE IF NOT EXISTS delivery_pricing_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rule_code VARCHAR(48) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  delivery_method_id BIGINT UNSIGNED NULL,
  delivery_zone_id BIGINT UNSIGNED NULL,
  courier_provider_id BIGINT UNSIGNED NULL,
  pricing_type ENUM('fixed', 'zone', 'weight', 'package', 'quantity', 'distance', 'order_value', 'free_above', 'manual_quote', 'handling_surcharge') NOT NULL,
  min_weight_kg DECIMAL(10,3) NULL,
  max_weight_kg DECIMAL(10,3) NULL,
  min_order_value DECIMAL(12,2) NULL,
  max_order_value DECIMAL(12,2) NULL,
  min_quantity INT UNSIGNED NULL,
  max_quantity INT UNSIGNED NULL,
  base_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  rate_per_unit DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  min_charge DECIMAL(12,2) NULL,
  max_charge DECIMAL(12,2) NULL,
  priority INT NOT NULL DEFAULT 100,
  is_stackable TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  effective_from DATE NULL,
  effective_until DATE NULL,
  notes VARCHAR(400) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_del_pricing_rule_code (rule_code),
  KEY idx_del_pricing_match (is_active, delivery_method_id, delivery_zone_id, priority),
  CONSTRAINT fk_del_pr_method FOREIGN KEY (delivery_method_id) REFERENCES delivery_methods (id) ON DELETE SET NULL,
  CONSTRAINT fk_del_pr_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones (id) ON DELETE SET NULL,
  CONSTRAINT fk_del_pr_courier FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE SET NULL,
  CONSTRAINT fk_del_pr_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Delivery Failure Reasons (bilingual configurable reasons)
CREATE TABLE IF NOT EXISTS delivery_failure_reasons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reason_code VARCHAR(48) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  name_bn VARCHAR(150) NOT NULL,
  category ENUM('customer', 'address', 'payment', 'courier', 'package', 'service_area', 'transport', 'other') NOT NULL DEFAULT 'other',
  requires_reschedule TINYINT(1) NOT NULL DEFAULT 0,
  allows_return_initiation TINYINT(1) NOT NULL DEFAULT 1,
  is_customer_visible TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_del_fail_reason_code (reason_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Extend existing shipments table
ALTER TABLE shipments
  ADD COLUMN tracking_token_hash CHAR(64) NULL AFTER tracking_reference,
  ADD COLUMN delivery_type ENUM('standard', 'customer_pickup', 'local_delivery', 'courier', 'third_party_logistics', 'customer_transport', 'bulk_transport', 'replacement') NOT NULL DEFAULT 'standard' AFTER delivery_method_id,
  ADD COLUMN courier_provider_id BIGINT UNSIGNED NULL AFTER delivery_zone_id,
  ADD COLUMN courier_service_id BIGINT UNSIGNED NULL AFTER courier_provider_id,
  ADD COLUMN consignment_number VARCHAR(100) NULL AFTER tracking_reference,
  ADD COLUMN warehouse_id BIGINT UNSIGNED NULL AFTER assigned_staff_id,
  ADD COLUMN dispatch_number VARCHAR(40) NULL AFTER shipment_number,
  ADD COLUMN challan_number VARCHAR(40) NULL AFTER dispatch_number,
  ADD COLUMN pod_number VARCHAR(40) NULL AFTER challan_number,
  ADD COLUMN package_count INT UNSIGNED NOT NULL DEFAULT 1 AFTER courier_name,
  ADD COLUMN total_weight_kg DECIMAL(10,3) NULL AFTER package_count,
  ADD COLUMN volumetric_weight_kg DECIMAL(10,3) NULL AFTER total_weight_kg,
  ADD COLUMN weight_is_estimated TINYINT(1) NOT NULL DEFAULT 1 AFTER volumetric_weight_kg,
  ADD COLUMN cod_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER delivery_charge,
  ADD COLUMN cod_expected_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER cod_amount,
  ADD COLUMN cod_collected_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER cod_expected_amount,
  ADD COLUMN cod_status ENUM('not_applicable', 'pending', 'partially_collected', 'collected_unverified', 'verified', 'held_by_staff', 'held_by_courier', 'remitted', 'reconciled') NOT NULL DEFAULT 'not_applicable' AFTER cod_collected_amount,
  ADD COLUMN delivery_cost_estimated DECIMAL(12,2) NULL AFTER cod_status,
  ADD COLUMN delivery_cost_actual DECIMAL(12,2) NULL AFTER delivery_cost_estimated,
  ADD COLUMN scheduled_dispatch_date DATE NULL AFTER dispatched_at,
  ADD COLUMN requested_delivery_date DATE NULL AFTER scheduled_dispatch_date,
  ADD COLUMN delivery_time_window VARCHAR(60) NULL AFTER requested_delivery_date,
  ADD COLUMN expected_delivery_end_date DATE NULL AFTER expected_delivery_date,
  ADD COLUMN priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal' AFTER expected_delivery_end_date,
  ADD COLUMN is_partial_shipment TINYINT(1) NOT NULL DEFAULT 0 AFTER priority,
  ADD COLUMN pickup_location VARCHAR(255) NULL AFTER is_partial_shipment,
  ADD COLUMN pickup_ready_at DATETIME NULL AFTER pickup_location,
  ADD COLUMN pickup_instructions VARCHAR(500) NULL AFTER pickup_ready_at,
  ADD COLUMN authorized_recipient_name VARCHAR(150) NULL AFTER recipient_phone,
  ADD COLUMN special_instructions VARCHAR(500) NULL AFTER delivery_address_snapshot_json,
  ADD COLUMN customer_notes VARCHAR(500) NULL AFTER special_instructions,
  ADD COLUMN internal_notes VARCHAR(500) NULL AFTER customer_notes,
  ADD COLUMN handover_at DATETIME NULL AFTER dispatched_at,
  ADD COLUMN handover_by BIGINT UNSIGNED NULL AFTER handover_at,
  ADD COLUMN handover_received_by VARCHAR(150) NULL AFTER handover_by,
  ADD COLUMN cancelled_at DATETIME NULL AFTER delivered_at,
  ADD COLUMN cancellation_reason VARCHAR(500) NULL AFTER cancelled_at,
  ADD COLUMN replacement_for_shipment_id BIGINT UNSIGNED NULL AFTER cancellation_reason,
  ADD COLUMN revenue_event_status ENUM('not_triggered', 'posted', 'unmapped', 'failed', 'ignored') NOT NULL DEFAULT 'not_triggered' AFTER proof_signature_name,
  ADD COLUMN cogs_event_status ENUM('not_triggered', 'posted', 'unmapped', 'failed', 'ignored') NOT NULL DEFAULT 'not_triggered' AFTER revenue_event_status,
  ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER cogs_event_status,
  ADD COLUMN dispatched_by BIGINT UNSIGNED NULL AFTER created_by,
  ADD COLUMN completed_by BIGINT UNSIGNED NULL AFTER dispatched_by,
  ADD UNIQUE KEY uq_shipments_tracking_token (tracking_token_hash),
  ADD UNIQUE KEY uq_shipments_courier_tracking (courier_provider_id, tracking_reference),
  ADD KEY idx_shipments_status_date (status_key, scheduled_dispatch_date),
  ADD KEY idx_shipments_cod (cod_status, created_at),
  ADD KEY idx_shipments_tracking_ref (tracking_reference),
  ADD CONSTRAINT fk_shipments_courier_prov FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_shipments_courier_svc FOREIGN KEY (courier_service_id) REFERENCES courier_services (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_shipments_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_shipments_replacement FOREIGN KEY (replacement_for_shipment_id) REFERENCES shipments (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_shipments_handover_by FOREIGN KEY (handover_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_shipments_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_shipments_dispatched_by FOREIGN KEY (dispatched_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_shipments_completed_by FOREIGN KEY (completed_by) REFERENCES users (id) ON DELETE SET NULL;

-- 8. Extend existing shipment_items
ALTER TABLE shipment_items
  ADD COLUMN production_package_id BIGINT UNSIGNED NULL AFTER order_item_id,
  ADD COLUMN finished_goods_receipt_id BIGINT UNSIGNED NULL AFTER production_package_id,
  ADD COLUMN inventory_item_id BIGINT UNSIGNED NULL AFTER finished_goods_receipt_id,
  ADD COLUMN quantity_delivered INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_shipped,
  ADD COLUMN quantity_returned INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_delivered,
  ADD COLUMN quantity_damaged INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_returned,
  ADD COLUMN unit_cost_snapshot DECIMAL(12,4) NULL AFTER quantity_damaged,
  ADD COLUMN line_weight_kg DECIMAL(10,3) NULL AFTER unit_cost_snapshot,
  ADD COLUMN packaging_type VARCHAR(80) NULL AFTER line_weight_kg,
  ADD KEY idx_ship_items_prod_pkg (production_package_id),
  ADD KEY idx_ship_items_order_item (order_item_id),
  ADD CONSTRAINT fk_ship_items_prod_pkg FOREIGN KEY (production_package_id) REFERENCES production_packages (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_ship_items_fgr FOREIGN KEY (finished_goods_receipt_id) REFERENCES finished_goods_receipts (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_ship_items_inv_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE SET NULL;

-- 9. Extend existing delivery_attempts
ALTER TABLE delivery_attempts
  ADD COLUMN failure_reason_code VARCHAR(48) NULL AFTER outcome,
  ADD COLUMN customer_contact_outcome ENUM('reached', 'no_answer', 'switched_off', 'wrong_number', 'callback_requested', 'not_attempted') NOT NULL DEFAULT 'not_attempted' AFTER failure_reason_code,
  ADD COLUMN rescheduled_to DATE NULL AFTER customer_contact_outcome,
  ADD COLUMN next_time_window VARCHAR(60) NULL AFTER rescheduled_to,
  ADD COLUMN courier_provider_id BIGINT UNSIGNED NULL AFTER next_time_window,
  ADD COLUMN external_event_id VARCHAR(120) NULL AFTER courier_provider_id,
  ADD COLUMN source ENUM('staff', 'admin', 'courier_manual', 'courier_webhook') NOT NULL DEFAULT 'admin' AFTER external_event_id,
  ADD COLUMN evidence_uuid VARCHAR(64) NULL AFTER source,
  ADD KEY idx_del_attempts_ship_num (shipment_id, attempt_number),
  ADD CONSTRAINT fk_del_attempts_courier FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE SET NULL;

-- 10. Extend existing delivery_status_history (append-only timeline)
ALTER TABLE delivery_status_history
  ADD COLUMN source ENUM('admin', 'delivery_staff', 'courier_manual', 'courier_webhook', 'system') NOT NULL DEFAULT 'admin' AFTER changed_by,
  ADD COLUMN reason VARCHAR(255) NULL AFTER source,
  ADD COLUMN courier_provider_id BIGINT UNSIGNED NULL AFTER reason,
  ADD COLUMN external_event_id VARCHAR(120) NULL AFTER courier_provider_id,
  ADD COLUMN evidence_uuid VARCHAR(64) NULL AFTER external_event_id,
  ADD COLUMN is_customer_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER evidence_uuid,
  ADD COLUMN metadata_json JSON NULL AFTER is_customer_visible,
  ADD KEY idx_del_hist_ship_time (shipment_id, created_at),
  ADD CONSTRAINT fk_del_hist_courier FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE SET NULL;

-- 11. Shipment Packages (printing-specific packaging integrated with production_packages)
CREATE TABLE IF NOT EXISTS shipment_packages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  production_package_id BIGINT UNSIGNED NULL,
  package_code VARCHAR(40) NOT NULL,
  package_number INT UNSIGNED NOT NULL DEFAULT 1,
  packaging_type ENUM('carton', 'bundle', 'paper_wrap', 'document_envelope', 'protective_box', 'poster_tube', 'roll_packaging', 'pallet', 'custom') NOT NULL DEFAULT 'carton',
  contents_description VARCHAR(400) NULL,
  item_quantity INT UNSIGNED NOT NULL DEFAULT 1,
  actual_weight_kg DECIMAL(10,3) NULL,
  estimated_weight_kg DECIMAL(10,3) NULL,
  length_cm DECIMAL(8,2) NULL,
  width_cm DECIMAL(8,2) NULL,
  height_cm DECIMAL(8,2) NULL,
  volumetric_divisor INT UNSIGNED NULL,
  volumetric_weight_kg DECIMAL(10,3) NULL,
  is_fragile TINYINT(1) NOT NULL DEFAULT 0,
  handling_instructions VARCHAR(400) NULL,
  external_tracking_ref VARCHAR(100) NULL,
  barcode_value VARCHAR(80) NOT NULL,
  qc_release_ref VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ship_pkg_code (package_code),
  KEY idx_ship_pkg_ship (shipment_id),
  CONSTRAINT fk_ship_pkg_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE CASCADE,
  CONSTRAINT fk_ship_pkg_prod_pkg FOREIGN KEY (production_package_id) REFERENCES production_packages (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Shipment Assignments (delivery_staff assignment & reassignment history)
CREATE TABLE IF NOT EXISTS shipment_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  previous_staff_id BIGINT UNSIGNED NULL,
  assigned_staff_id BIGINT UNSIGNED NULL,
  action_type ENUM('assigned', 'reassigned', 'unassigned', 'accepted', 'rejected') NOT NULL DEFAULT 'assigned',
  reason VARCHAR(400) NULL,
  assigned_by BIGINT UNSIGNED NULL,
  accepted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ship_assign_ship (shipment_id, created_at),
  KEY idx_ship_assign_staff (assigned_staff_id, created_at),
  CONSTRAINT fk_ship_assign_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE CASCADE,
  CONSTRAINT fk_ship_assign_prev FOREIGN KEY (previous_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_ship_assign_new FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_ship_assign_by FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Delivery Schedules (append-only scheduling & rescheduling history)
CREATE TABLE IF NOT EXISTS delivery_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  schedule_type ENUM('dispatch', 'delivery', 'courier_pickup', 'customer_pickup') NOT NULL DEFAULT 'delivery',
  scheduled_date DATE NOT NULL,
  time_window VARCHAR(60) NULL,
  is_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  previous_date DATE NULL,
  previous_time_window VARCHAR(60) NULL,
  reason VARCHAR(400) NULL,
  requested_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  notification_sent TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_del_sched_ship (shipment_id, created_at),
  KEY idx_del_sched_date (scheduled_date, schedule_type),
  CONSTRAINT fk_del_sched_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE CASCADE,
  CONSTRAINT fk_del_sched_req FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_del_sched_app FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Courier Bookings (manual & idempotent API booking ledger)
CREATE TABLE IF NOT EXISTS courier_bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  courier_provider_id BIGINT UNSIGNED NOT NULL,
  courier_service_id BIGINT UNSIGNED NULL,
  booking_mode ENUM('manual', 'api') NOT NULL DEFAULT 'manual',
  idempotency_key VARCHAR(120) NOT NULL,
  booking_status ENUM('pending', 'booked', 'uncertain_timeout', 'failed', 'cancelled') NOT NULL DEFAULT 'booked',
  external_booking_id VARCHAR(120) NULL,
  consignment_number VARCHAR(120) NULL,
  tracking_number VARCHAR(120) NULL,
  receipt_reference VARCHAR(120) NULL,
  booked_delivery_charge DECIMAL(12,2) NULL,
  booked_cod_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  booking_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expected_delivery_min DATE NULL,
  expected_delivery_max DATE NULL,
  request_payload_json JSON NULL,
  response_payload_json JSON NULL,
  error_message VARCHAR(500) NULL,
  cancelled_at DATETIME NULL,
  cancellation_reason VARCHAR(400) NULL,
  booked_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_courier_booking_idem (idempotency_key),
  KEY idx_courier_booking_ship (shipment_id, booking_status),
  KEY idx_courier_booking_tracking (courier_provider_id, tracking_number),
  CONSTRAINT fk_cb_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cb_prov FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cb_svc FOREIGN KEY (courier_service_id) REFERENCES courier_services (id) ON DELETE SET NULL,
  CONSTRAINT fk_cb_user FOREIGN KEY (booked_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Courier Webhook Events (replay-protected external courier events)
CREATE TABLE IF NOT EXISTS courier_webhook_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  courier_provider_id BIGINT UNSIGNED NOT NULL,
  external_event_id VARCHAR(150) NOT NULL,
  tracking_number VARCHAR(120) NULL,
  event_type VARCHAR(80) NOT NULL,
  event_timestamp DATETIME NULL,
  signature_valid TINYINT(1) NOT NULL DEFAULT 0,
  processing_status ENUM('received', 'processed', 'ignored_duplicate', 'ignored_out_of_order', 'rejected', 'failed') NOT NULL DEFAULT 'received',
  shipment_id BIGINT UNSIGNED NULL,
  payload_json JSON NOT NULL,
  error_message VARCHAR(500) NULL,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at DATETIME NULL,
  UNIQUE KEY uq_courier_webhook_evt (courier_provider_id, external_event_id),
  KEY idx_courier_webhook_ship (shipment_id, received_at),
  CONSTRAINT fk_cwe_prov FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cwe_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Private Delivery Evidence Storage
CREATE TABLE IF NOT EXISTS delivery_evidence (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  evidence_uuid VARCHAR(64) NOT NULL,
  shipment_id BIGINT UNSIGNED NOT NULL,
  category ENUM('pod_photo', 'signature', 'handover', 'booking_receipt', 'attempt', 'return', 'incident', 'cod_receipt', 'other') NOT NULL DEFAULT 'pod_photo',
  original_name VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(120) NOT NULL,
  relative_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  notes VARCHAR(400) NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_del_evidence_uuid (evidence_uuid),
  KEY idx_del_evidence_ship (shipment_id, category),
  CONSTRAINT fk_del_ev_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE CASCADE,
  CONSTRAINT fk_del_ev_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Delivery Manifests & Items
CREATE TABLE IF NOT EXISTS delivery_manifests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  manifest_number VARCHAR(40) NOT NULL,
  dispatch_date DATE NOT NULL,
  group_type ENUM('courier', 'staff', 'zone', 'batch') NOT NULL DEFAULT 'batch',
  courier_provider_id BIGINT UNSIGNED NULL,
  assigned_staff_id BIGINT UNSIGNED NULL,
  delivery_zone_id BIGINT UNSIGNED NULL,
  shipment_count INT UNSIGNED NOT NULL DEFAULT 0,
  total_package_count INT UNSIGNED NOT NULL DEFAULT 0,
  total_cod_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  handover_status ENUM('draft', 'handed_over', 'cancelled') NOT NULL DEFAULT 'draft',
  handed_over_at DATETIME NULL,
  handed_over_by BIGINT UNSIGNED NULL,
  received_by_name VARCHAR(150) NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_del_manifest_num (manifest_number),
  KEY idx_del_manifest_date (dispatch_date, handover_status),
  CONSTRAINT fk_dm_courier FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE SET NULL,
  CONSTRAINT fk_dm_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_dm_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones (id) ON DELETE SET NULL,
  CONSTRAINT fk_dm_hby FOREIGN KEY (handed_over_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_dm_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_manifest_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  manifest_id BIGINT UNSIGNED NOT NULL,
  shipment_id BIGINT UNSIGNED NOT NULL,
  package_count INT UNSIGNED NOT NULL DEFAULT 1,
  cod_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  package_condition ENUM('good', 'minor_wear', 'damaged') NOT NULL DEFAULT 'good',
  handover_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(300) NULL,
  UNIQUE KEY uq_dm_item (manifest_id, shipment_id),
  CONSTRAINT fk_dmi_manifest FOREIGN KEY (manifest_id) REFERENCES delivery_manifests (id) ON DELETE CASCADE,
  CONSTRAINT fk_dmi_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Optional Single-Use Delivery/Pickup Verification Codes (hashed, separate from auth OTPs)
CREATE TABLE IF NOT EXISTS delivery_verification_codes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  purpose ENUM('pod_delivery', 'customer_pickup') NOT NULL DEFAULT 'pod_delivery',
  code_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  attempts_used TINYINT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 5,
  verified_at DATETIME NULL,
  verified_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dvc_ship (shipment_id, purpose, expires_at),
  CONSTRAINT fk_dvc_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE CASCADE,
  CONSTRAINT fk_dvc_vby FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_dvc_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. Shipment Returns (RTO & Customer Returns)
CREATE TABLE IF NOT EXISTS shipment_returns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  return_number VARCHAR(40) NOT NULL,
  shipment_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  return_type ENUM('rto', 'customer_return') NOT NULL DEFAULT 'rto',
  reason_code VARCHAR(48) NULL,
  reason_description VARCHAR(500) NOT NULL,
  courier_return_ref VARCHAR(120) NULL,
  return_shipping_cost DECIMAL(12,2) NULL,
  items_json JSON NOT NULL,
  status ENUM('requested', 'approved', 'rejected', 'in_transit_return', 'received', 'inspected', 'resolved', 'cancelled') NOT NULL DEFAULT 'requested',
  inspection_condition ENUM('pending', 'reusable', 'customer_specific', 'damaged', 'quarantined', 'rework_required', 'scrap') NOT NULL DEFAULT 'pending',
  inventory_disposition ENUM('none', 'restocked_sellable', 'quarantined', 'rework', 'scrapped') NOT NULL DEFAULT 'none',
  warehouse_id BIGINT UNSIGNED NULL,
  stock_movement_id BIGINT UNSIGNED NULL,
  resolution_type ENUM('none', 'replacement', 'refund_review', 'credit_note_review', 'cancel_remaining', 'customer_pickup') NOT NULL DEFAULT 'none',
  inspection_notes VARCHAR(500) NULL,
  received_at DATETIME NULL,
  inspected_at DATETIME NULL,
  requested_by BIGINT UNSIGNED NULL,
  approved_by BIGINT UNSIGNED NULL,
  inspected_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ship_ret_num (return_number),
  KEY idx_ship_ret_ship (shipment_id, status),
  KEY idx_ship_ret_order (order_id, status),
  CONSTRAINT fk_sr_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sr_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sr_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE SET NULL,
  CONSTRAINT fk_sr_move FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE SET NULL,
  CONSTRAINT fk_sr_rby FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_sr_aby FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_sr_iby FOREIGN KEY (inspected_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. Delivery Incidents (damaged, missing, lost, incorrect delivery, complaints)
CREATE TABLE IF NOT EXISTS shipment_incidents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  incident_number VARCHAR(40) NOT NULL,
  shipment_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  incident_type ENUM('damaged_package', 'missing_package', 'partial_loss', 'lost_shipment', 'incorrect_delivery', 'courier_incident', 'customer_complaint') NOT NULL,
  affected_quantity INT UNSIGNED NOT NULL DEFAULT 1,
  description VARCHAR(1000) NOT NULL,
  responsible_party ENUM('undetermined', 'courier', 'in_house_staff', 'packaging', 'customer', 'other') NOT NULL DEFAULT 'undetermined',
  investigation_status ENUM('open', 'investigating', 'resolved', 'closed') NOT NULL DEFAULT 'open',
  resolution_notes VARCHAR(1000) NULL,
  financial_adjustment_amount DECIMAL(12,2) NULL,
  evidence_uuid VARCHAR(64) NULL,
  replacement_shipment_id BIGINT UNSIGNED NULL,
  reported_by BIGINT UNSIGNED NULL,
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ship_inc_num (incident_number),
  KEY idx_ship_inc_ship (shipment_id, investigation_status),
  CONSTRAINT fk_si_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_si_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_si_rep_ship FOREIGN KEY (replacement_shipment_id) REFERENCES shipments (id) ON DELETE SET NULL,
  CONSTRAINT fk_si_rby FOREIGN KEY (reported_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_si_resby FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. COD Collections (expected vs reported vs verified; staff or courier custody)
CREATE TABLE IF NOT EXISTS cod_collections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  collection_number VARCHAR(40) NOT NULL,
  shipment_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  custody_type ENUM('delivery_staff', 'courier', 'store_counter') NOT NULL,
  collected_by_user_id BIGINT UNSIGNED NULL,
  courier_provider_id BIGINT UNSIGNED NULL,
  expected_amount DECIMAL(12,2) NOT NULL,
  collected_amount DECIMAL(12,2) NOT NULL,
  shortfall_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_partial TINYINT(1) NOT NULL DEFAULT 0,
  shortfall_reason VARCHAR(400) NULL,
  collection_method ENUM('cash', 'bkash', 'nagad', 'rocket', 'upay', 'bank_transfer', 'other') NOT NULL DEFAULT 'cash',
  external_reference VARCHAR(120) NULL,
  evidence_uuid VARCHAR(64) NULL,
  collected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verification_status ENUM('reported', 'verified', 'rejected', 'remitted', 'reconciled') NOT NULL DEFAULT 'reported',
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  rejection_reason VARCHAR(400) NULL,
  payment_id BIGINT UNSIGNED NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  accounting_event_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cod_coll_num (collection_number),
  KEY idx_cod_coll_ship (shipment_id, verification_status),
  KEY idx_cod_coll_staff (collected_by_user_id, verification_status),
  KEY idx_cod_coll_courier (courier_provider_id, verification_status),
  CONSTRAINT fk_cc_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cc_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cc_cust FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  CONSTRAINT fk_cc_staff FOREIGN KEY (collected_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cc_courier FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE SET NULL,
  CONSTRAINT fk_cc_vby FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cc_pay FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE SET NULL,
  CONSTRAINT fk_cc_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 22. Delivery Staff COD Cash Handovers
CREATE TABLE IF NOT EXISTS cod_staff_handovers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  handover_number VARCHAR(40) NOT NULL,
  staff_user_id BIGINT UNSIGNED NOT NULL,
  receiving_user_id BIGINT UNSIGNED NULL,
  payment_account_id BIGINT UNSIGNED NOT NULL,
  handover_date DATE NOT NULL,
  expected_amount DECIMAL(12,2) NOT NULL,
  actual_amount DECIMAL(12,2) NOT NULL,
  variance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  variance_notes VARCHAR(400) NULL,
  verification_status ENUM('submitted', 'verified', 'rejected') NOT NULL DEFAULT 'submitted',
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cod_hnd_num (handover_number),
  KEY idx_cod_hnd_staff (staff_user_id, verification_status),
  CONSTRAINT fk_csh_staff FOREIGN KEY (staff_user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_csh_recv FOREIGN KEY (receiving_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_csh_pa FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_csh_vby FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_csh_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
  CONSTRAINT fk_csh_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cod_staff_handover_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  handover_id BIGINT UNSIGNED NOT NULL,
  cod_collection_id BIGINT UNSIGNED NOT NULL,
  shipment_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  UNIQUE KEY uq_cod_hnd_item_coll (cod_collection_id),
  CONSTRAINT fk_cshi_hnd FOREIGN KEY (handover_id) REFERENCES cod_staff_handovers (id) ON DELETE CASCADE,
  CONSTRAINT fk_cshi_coll FOREIGN KEY (cod_collection_id) REFERENCES cod_collections (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cshi_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 23. Courier COD Settlements / Remittances
CREATE TABLE IF NOT EXISTS cod_courier_settlements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  settlement_number VARCHAR(40) NOT NULL,
  courier_provider_id BIGINT UNSIGNED NOT NULL,
  external_settlement_ref VARCHAR(120) NULL,
  period_start DATE NULL,
  period_end DATE NULL,
  payment_account_id BIGINT UNSIGNED NULL,
  remittance_date DATE NOT NULL,
  gross_cod_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  delivery_charge_deduction DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cod_fee_deduction DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  other_deductions DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  adjustment_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  net_remittance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  received_amount DECIMAL(12,2) NULL,
  variance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  reconciliation_status ENUM('draft', 'pending_review', 'partially_reconciled', 'reconciled', 'disputed', 'cancelled') NOT NULL DEFAULT 'draft',
  source_type ENUM('manual', 'csv_import', 'api') NOT NULL DEFAULT 'manual',
  notes VARCHAR(500) NULL,
  journal_entry_id BIGINT UNSIGNED NULL,
  reconciled_by BIGINT UNSIGNED NULL,
  reconciled_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cod_set_num (settlement_number),
  UNIQUE KEY uq_cod_set_ext_ref (courier_provider_id, external_settlement_ref),
  KEY idx_cod_set_status (reconciliation_status, remittance_date),
  CONSTRAINT fk_ccs_prov FOREIGN KEY (courier_provider_id) REFERENCES courier_providers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ccs_pa FOREIGN KEY (payment_account_id) REFERENCES payment_accounts (id) ON DELETE SET NULL,
  CONSTRAINT fk_ccs_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
  CONSTRAINT fk_ccs_rby FOREIGN KEY (reconciled_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_ccs_cby FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cod_courier_settlement_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  settlement_id BIGINT UNSIGNED NOT NULL,
  shipment_id BIGINT UNSIGNED NULL,
  cod_collection_id BIGINT UNSIGNED NULL,
  external_tracking_ref VARCHAR(120) NULL,
  expected_cod DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  settled_gross_cod DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  delivery_fee DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cod_fee DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  other_deduction DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  net_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  match_status ENUM('matched', 'unmatched', 'partial', 'over_remitted', 'under_remitted', 'duplicate', 'disputed') NOT NULL DEFAULT 'matched',
  discrepancy_note VARCHAR(400) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ccsi_set (settlement_id, match_status),
  KEY idx_ccsi_ship (shipment_id),
  CONSTRAINT fk_ccsi_set FOREIGN KEY (settlement_id) REFERENCES cod_courier_settlements (id) ON DELETE CASCADE,
  CONSTRAINT fk_ccsi_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE SET NULL,
  CONSTRAINT fk_ccsi_coll FOREIGN KEY (cod_collection_id) REFERENCES cod_collections (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 24. COD Reconciliation Records
CREATE TABLE IF NOT EXISTS cod_reconciliation_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  settlement_id BIGINT UNSIGNED NOT NULL,
  expected_total DECIMAL(12,2) NOT NULL,
  verified_collection_total DECIMAL(12,2) NOT NULL,
  settled_gross_total DECIMAL(12,2) NOT NULL,
  total_fees_and_deductions DECIMAL(12,2) NOT NULL,
  net_remittance_expected DECIMAL(12,2) NOT NULL,
  actual_received_funds DECIMAL(12,2) NOT NULL,
  remaining_receivable DECIMAL(12,2) NOT NULL,
  variance_amount DECIMAL(12,2) NOT NULL,
  outcome ENUM('reconciled', 'partial', 'missing', 'over_remittance', 'under_remittance', 'unmatched', 'duplicate', 'disputed') NOT NULL,
  notes VARCHAR(500) NULL,
  reconciled_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cod_recon_set (settlement_id, created_at),
  CONSTRAINT fk_crr_set FOREIGN KEY (settlement_id) REFERENCES cod_courier_settlements (id) ON DELETE CASCADE,
  CONSTRAINT fk_crr_user FOREIGN KEY (reconciled_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 25. Append-Only Delivery Audit Log
CREATE TABLE IF NOT EXISTS delivery_audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  action_type VARCHAR(80) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  source ENUM('admin', 'delivery_staff', 'customer', 'courier_webhook', 'system') NOT NULL DEFAULT 'admin',
  details VARCHAR(500) NOT NULL,
  metadata_json JSON NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_del_audit_ship (shipment_id, created_at),
  KEY idx_del_audit_entity (entity_type, entity_id),
  CONSTRAINT fk_dal_ship FOREIGN KEY (shipment_id) REFERENCES shipments (id) ON DELETE SET NULL,
  CONSTRAINT fk_dal_user FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0027', '0027_phase13_delivery_management.sql', '05b2e024331d2500adfb278fbfe2c7976670423b229ea75433affee0c7eb86ca', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0028_phase14_notifications_reports_settings.sql (SHA-256: 7934fb3161ccfefa126c6ba8cbd36d67166c1d6cfd62d791601608403d4bd839)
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
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0028', '0028_phase14_notifications_reports_settings.sql', '7934fb3161ccfefa126c6ba8cbd36d67166c1d6cfd62d791601608403d4bd839', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0029_phase16_1_seo_management.sql (SHA-256: b5d9fa534dd75e28499b220a49d10306e4fd98a3f6e80123d2d4c5f5867ca0c8)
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
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0029', '0029_phase16_1_seo_management.sql', 'b5d9fa534dd75e28499b220a49d10306e4fd98a3f6e80123d2d4c5f5867ca0c8', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0030_phase18_module_engine.sql (SHA-256: 019c77ba936cc03a939d5d6d405c593b8376b7e590138d237b0168532acb37b5)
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
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0030', '0030_phase18_module_engine.sql', '019c77ba936cc03a939d5d6d405c593b8376b7e590138d237b0168532acb37b5', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0031_phase19_theme_engine.sql (SHA-256: d60cb89df2761f4a3deb8bfb1c68699129628c7b24d89e04042308683c33450a)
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
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0031', '0031_phase19_theme_engine.sql', 'd60cb89df2761f4a3deb8bfb1c68699129628c7b24d89e04042308683c33450a', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> MIGRATION: 0032_phase20_update_engine.sql (SHA-256: e383e130e30601c8e50dc31247b8bd416c24f55d6bce0f95cfdad5f1bbee0396)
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
INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('0032', '0032_phase20_update_engine.sql', 'e383e130e30601c8e50dc31247b8bd416c24f55d6bce0f95cfdad5f1bbee0396', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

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

-- >>> ESSENTIAL SEED: 0004_chart_of_accounts_and_settings.sql (SHA-256: 88ebf1f12961d9985ebaf06aae2395c8f4b6c708f2fb5733adaa837727a39e11)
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

INSERT IGNORE INTO invoice_settings (id, invoice_prefix, footer_note_en, footer_note_bn, show_business_logo, default_due_days) VALUES
  (1, 'INV-', 'Thank you for printing with ColorLab Printers.', 'ColorLab Printers-এর সাথে থাকার জন্য ধন্যবাদ।', 1, 0);

INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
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
  ('income', 'INC-', 2026, 0, 6);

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
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);

INSERT IGNORE INTO system_info (info_key, info_value) VALUES
  ('app_name', 'ColorLab Printers'),
  ('schema_version', '0029'),
  ('blueprint_phase', 'Phase 16');
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0004', '0004_chart_of_accounts_and_settings.sql', '88ebf1f12961d9985ebaf06aae2395c8f4b6c708f2fb5733adaa837727a39e11', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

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

-- >>> ESSENTIAL SEED: 0006_catalog_permissions_and_materials.sql (SHA-256: 0c89586f2c95e206f07d332284902510a2b6bd206ce942a101518ee7dcf3be68)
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
  sort_order = VALUES(sort_order);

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
  description = VALUES(description);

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
  name_bn = VALUES(name_bn);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0006', '0006_catalog_permissions_and_materials.sql', '0c89586f2c95e206f07d332284902510a2b6bd206ce942a101518ee7dcf3be68', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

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

-- >>> ESSENTIAL SEED: 0008_phase07_permissions.sql (SHA-256: ed8eab00b5be30554a63146324e0e965f763694a43aa1f571080f44ceab36f36)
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

-- Seed configurable sequence prefixes to ColorLab standard (CLP-ORD- / CLP-QTN-) without overwriting custom prefixes
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('order', 'CLP-ORD-', 2026, 0, 6),
  ('quote', 'CLP-QTN-', 2026, 0, 6);

INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('orders', 'order_number_prefix', 'CLP-ORD-', 'string', 0),
  ('orders', 'quote_number_prefix', 'CLP-QTN-', 'string', 0),
  ('orders', 'guest_cart_ttl_days', '14', 'number', 0),
  ('orders', 'quote_default_validity_days', '15', 'number', 0),
  ('orders', 'default_advance_payment_type', 'none', 'string', 1),
  ('orders', 'default_advance_payment_value', '0.00', 'number', 1)
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0008', '0008_phase07_permissions.sql', 'ed8eab00b5be30554a63146324e0e965f763694a43aa1f571080f44ceab36f36', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0009_phase08_artwork_permissions.sql (SHA-256: 100eb668957960edb34b3db0bb1197181450aafe0525189bea7ce8fe97d8e455)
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
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('artwork', 'CLP-ART-', 2026, 0, 6);

-- Configurable Phase 08 artwork settings (preserves customized values)
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('artwork', 'artwork_number_prefix', 'CLP-ART-', 'string', 0),
  ('artwork', 'artwork_max_file_bytes', '26214400', 'number', 1),
  ('artwork', 'artwork_max_files_per_upload', '5', 'number', 1),
  ('artwork', 'artwork_max_files_per_request', '25', 'number', 0),
  ('artwork', 'artwork_max_storage_per_order_bytes', '104857600', 'number', 0),
  ('artwork', 'artwork_default_included_revisions', '2', 'number', 1),
  ('artwork', 'artwork_temp_upload_ttl_hours', '24', 'number', 0),
  ('artwork', 'artwork_approval_statement_version', 'v1.0', 'string', 1)
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0009', '0009_phase08_artwork_permissions.sql', '100eb668957960edb34b3db0bb1197181450aafe0525189bea7ce8fe97d8e455', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0010_phase09_erp_crm_permissions.sql (SHA-256: e88704e68fe7df5138e9353da7bc9983498f554039915b789b595d0d35de78e7)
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
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('customer', 'CLP-CUS-', 2026, 0, 6),
  ('inquiry', 'CLP-INQ-', 2026, 0, 6),
  ('service_issue', 'CLP-TKT-', 2026, 0, 6);

-- Configurable Phase 09 ERP & Customer Management settings (preserves customized values)
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('customers', 'customer_code_prefix', 'CLP-CUS-', 'string', 0),
  ('customers', 'inquiry_number_prefix', 'CLP-INQ-', 'string', 0),
  ('customers', 'service_issue_prefix', 'CLP-TKT-', 'string', 0),
  ('customers', 'customer_document_max_bytes', '10485760', 'number', 0),
  ('customers', 'customer_import_max_rows', '500', 'number', 0)
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0010', '0010_phase09_erp_crm_permissions.sql', 'e88704e68fe7df5138e9353da7bc9983498f554039915b789b595d0d35de78e7', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0011_phase10_production_permissions.sql (SHA-256: 2eb8231e725cab48a955509d897e8db989a17d49b57b06a860a4de760f3ca574)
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
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('production_job', 'CLP-JOB-', 2026, 0, 6),
  ('job_card', 'CLP-JC-', 2026, 0, 6),
  ('qc_inspection', 'CLP-QC-', 2026, 0, 6),
  ('rework', 'CLP-RWK-', 2026, 0, 6),
  ('reprint', 'CLP-RPR-', 2026, 0, 6),
  ('production_package', 'CLP-PKG-', 2026, 0, 6);

-- Configurable Phase 10 Production & Quality Control Settings (preserves customized values)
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
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);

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
  qc_checklist_json = VALUES(qc_checklist_json);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0011', '0011_phase10_production_permissions.sql', '2eb8231e725cab48a955509d897e8db989a17d49b57b06a860a4de760f3ca574', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0012_phase11_inventory_purchase_permissions.sql (SHA-256: aa18203b72e4dbc1d30901e97cc709dd6b48e290cec8d8abf10d9343e231a608)
-- 0012_phase11_inventory_purchase_permissions.sql
-- Phase 11: Inventory, Warehouse, Supplier & Purchase Granular Permissions, Units, Taxonomies & Document Sequences
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake inventory items, opening stock, suppliers, or POs.

-- 1. Granular Phase 11 Permissions across approved modules (inventory_management, supplier_management, purchase_management)
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Inventory & Warehouse Management
  ('inventory.view_costs', 'inventory_management', 'View Inventory Costs & Valuation', 'ইনভেন্টরি খরচ ও মূল্যায়ন দেখা', 'Inspect item purchase costs, FIFO/Weighted Average valuation, and ledger financial amounts'),
  ('inventory.manage_categories', 'inventory_management', 'Manage Inventory Categories & Units', 'ইনভেন্টরি ক্যাটাগরি ও একক পরিচালনা', 'Create and update inventory categories, measurement units, and unit conversions'),
  ('inventory.opening_stock', 'inventory_management', 'Enter & Approve Opening Stock', 'প্রারম্ভিক স্টক এন্ট্রি ও অনুমোদন', 'Submit and approve opening stock balances into warehouses'),
  ('inventory.reserve_materials', 'inventory_management', 'Reserve & Release Stock for Production', 'প্রোডাকশনের জন্য স্টক রিজার্ভ', 'Reserve available warehouse stock for confirmed job cards and release unused holds'),
  ('inventory.issue_materials', 'inventory_management', 'Issue Materials to Production', 'প্রোডাকশনে কাঁচামাল ইস্যু', 'Issue warehouse stock to production job cards and record material returns'),
  ('inventory.approve_adjustments', 'inventory_management', 'Approve Stock Adjustments & Counts', 'স্টক সমন্বয় ও গণনা অনুমোদন', 'Approve positive/negative stock adjustments, damage write-offs, and physical count reconciliations'),
  ('inventory.manage_transfers', 'inventory_management', 'Create & Receive Stock Transfers', 'স্টক ট্রান্সফার পরিচালনা', 'Create, approve, dispatch, and receive inter-warehouse stock transfers'),
  ('inventory.manage_warehouses', 'inventory_management', 'Manage Warehouses & Storage Bins', 'গুদাম ও লোকেশন পরিচালনা', 'Create and manage warehouses, racks, shelves, bins, and staff scope'),
  ('inventory.manage_quarantine', 'inventory_management', 'Manage Quarantine & Batch Releases', 'কোয়ারেন্টাইন ও ব্যাচ পরিচালনা', 'Release, dispose, or return quarantined inventory batches'),
  ('inventory.import', 'inventory_management', 'Import Inventory & Suppliers CSV/XLSX', 'ইনভেন্টরি ও সাপ্লায়ার ইমপোর্ট', 'Bulk import inventory catalog and supplier definitions via validated CSV/XLSX'),
  ('inventory.view_reports', 'inventory_management', 'View Inventory & Movement Reports', 'ইনভেন্টরি রিপোর্ট দেখা', 'Inspect stock summary, low-stock alerts, ageing, dead stock, and movement ledger reports'),

  -- Supplier Management
  ('suppliers.view_documents', 'supplier_management', 'View Confidential Supplier Documents', 'সাপ্লায়ার নথি দেখা', 'Download and inspect confidential supplier contracts, TIN/BIN documents, and attachments'),
  ('suppliers.manage_catalogue', 'supplier_management', 'Manage Supplier Item Catalogue & Prices', 'সাপ্লায়ার পণ্য ও দর পরিচালনা', 'Manage supplier-specific item codes, minimum order quantities, and price history'),
  ('suppliers.view_performance', 'supplier_management', 'View Supplier Performance & Lead Times', 'সাপ্লায়ার পারফরম্যান্স দেখা', 'Inspect supplier on-time delivery, rejection rates, and lead-time scorecards'),

  -- Purchase Management
  ('purchases.view_costs', 'purchase_management', 'View Purchase Costs & Invoice Amounts', 'ক্রয় খরচ ও ইনভয়েস মূল্য দেখা', 'Inspect PO unit prices, landed costs, invoice discrepancies, and supplier price comparisons'),
  ('purchases.manage_requisitions', 'purchase_management', 'Manage Purchase Requisitions', 'ক্রয় চাহিদাপত্র পরিচালনা', 'Create, submit, and approve purchase requisitions and convert to POs'),
  ('purchases.manage_quotations', 'purchase_management', 'Manage Supplier Quotations', 'সাপ্লায়ার কোটেশন পরিচালনা', 'Record and compare multi-supplier quotations'),
  ('purchases.receive_goods', 'purchase_management', 'Create & Post Goods Receipts (GRN)', 'পণ্য গ্রহণ ও জিআরএন পোস্টিং', 'Record incoming goods receipts, incoming QC inspections, and post usable stock'),
  ('purchases.approve_over_receipt', 'purchase_management', 'Approve GRN Over-Receipt Tolerance', 'অতিরিক্ত পণ্য গ্রহণ অনুমোদন', 'Authorize goods receipts exceeding ordered purchase quantities'),
  ('purchases.manage_invoices', 'purchase_management', 'Record & Match Supplier Invoices', 'সাপ্লায়ার ইনভয়েস ম্যাচিং', 'Record supplier invoices and run 3-way PO vs GRN vs Invoice matching'),
  ('purchases.approve_returns', 'purchase_management', 'Approve Purchase Returns & Claims', 'ক্রয় ফেরত ও সমন্বয় অনুমোদন', 'Approve purchase returns to suppliers and debit/price adjustments'),
  ('purchases.view_reports', 'purchase_management', 'View Purchase & Procurement Reports', 'ক্রয় ও প্রকিউরমেন্ট রিপোর্ট', 'Inspect PO fulfillment, pending GRN, landed cost, and supplier spending reports')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Ensure Super Admin holds every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin governance permissions (full inventory, warehouse, supplier, purchase oversight + costs)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view_costs', 'inventory.manage_categories', 'inventory.opening_stock',
  'inventory.reserve_materials', 'inventory.issue_materials', 'inventory.approve_adjustments',
  'inventory.manage_transfers', 'inventory.manage_warehouses', 'inventory.manage_quarantine',
  'inventory.import', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.manage_catalogue', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_requisitions', 'purchases.manage_quotations',
  'purchases.receive_goods', 'purchases.approve_over_receipt', 'purchases.manage_invoices',
  'purchases.approve_returns', 'purchases.view_reports', 'pricing.view_costs'
) WHERE r.role_key = 'admin';

-- Manager oversight (operational visibility + approvals; respects cost/financial separation via explicit cost perms when needed)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view_costs', 'inventory.opening_stock', 'inventory.reserve_materials',
  'inventory.issue_materials', 'inventory.approve_adjustments', 'inventory.manage_transfers',
  'inventory.manage_quarantine', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.manage_catalogue', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_requisitions', 'purchases.manage_quotations',
  'purchases.approve_over_receipt', 'purchases.manage_invoices', 'purchases.approve_returns',
  'purchases.view_reports'
) WHERE r.role_key = 'manager';

-- Inventory Manager (complete store, warehouse, GRN, issue/return, transfer, supplier catalogue, requisition creation; no financial GL posting)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view_costs', 'inventory.manage_categories', 'inventory.opening_stock',
  'inventory.reserve_materials', 'inventory.issue_materials', 'inventory.approve_adjustments',
  'inventory.manage_transfers', 'inventory.manage_warehouses', 'inventory.manage_quarantine',
  'inventory.import', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.manage_catalogue', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_requisitions', 'purchases.manage_quotations',
  'purchases.receive_goods', 'purchases.approve_returns', 'purchases.view_reports'
) WHERE r.role_key = 'inventory_manager';

-- Production Manager (material planning, reservations, receiving issued materials, returns; NO confidential purchase unit costs or supplier edit)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.reserve_materials', 'inventory.issue_materials', 'inventory.view_reports',
  'purchases.manage_requisitions'
) WHERE r.role_key = 'production_manager';

-- Accountant (cost & invoice matching visibility, stock valuation, reports; does NOT receive physical stock or dispatch transfers)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view', 'inventory.view_costs', 'inventory.export', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_invoices', 'purchases.approve_returns',
  'purchases.view_reports', 'pricing.view_costs'
) WHERE r.role_key = 'accountant';

-- 2. Extend & Categorize Measurement Units (all standard commercial printing units)
UPDATE measurement_units SET dimension_category = 'count', base_reference_unit_code = 'pcs', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'pcs';
UPDATE measurement_units SET dimension_category = 'count', base_reference_unit_code = 'sheet', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'sheet';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'sheet', base_multiplier = 500.000000, is_system = 1 WHERE unit_code = 'ream';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'pcs', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'pkt';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'pcs', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'box';
UPDATE measurement_units SET dimension_category = 'weight', base_reference_unit_code = 'g', base_multiplier = 1000.000000, is_system = 1 WHERE unit_code = 'kg';
UPDATE measurement_units SET dimension_category = 'weight', base_reference_unit_code = 'g', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'g';
UPDATE measurement_units SET dimension_category = 'volume', base_reference_unit_code = 'ml', base_multiplier = 1000.000000, is_system = 1 WHERE unit_code = 'ltr';
UPDATE measurement_units SET dimension_category = 'area', base_reference_unit_code = 'sqft', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'sqft';
UPDATE measurement_units SET dimension_category = 'area', base_reference_unit_code = 'sqft', base_multiplier = 0.006944, is_system = 1 WHERE unit_code = 'sqin';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'roll', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'roll';
UPDATE measurement_units SET dimension_category = 'count', base_reference_unit_code = 'set', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'set';

INSERT INTO measurement_units (unit_code, name_en, name_bn, symbol, dimension_category, base_reference_unit_code, base_multiplier, is_system) VALUES
  ('ml', 'Milliliter', 'মিলিলিটার', 'ml', 'volume', 'ml', 1.000000, 1),
  ('m', 'Meter', 'মিটার', 'm', 'length', 'm', 1.000000, 1),
  ('cm', 'Centimeter', 'সেন্টিমিটার', 'cm', 'length', 'm', 0.010000, 1),
  ('mm', 'Millimeter', 'মিলিমিটার', 'mm', 'length', 'm', 0.001000, 1),
  ('ft', 'Foot', 'ফুট', 'ft', 'length', 'm', 0.304800, 1),
  ('in', 'Inch', 'ইঞ্চি', 'in', 'length', 'm', 0.025400, 1),
  ('sqm', 'Square Meter', 'বর্গমিটার', 'sq.m', 'area', 'sqft', 10.763910, 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  symbol = VALUES(symbol),
  dimension_category = VALUES(dimension_category),
  base_reference_unit_code = VALUES(base_reference_unit_code),
  base_multiplier = VALUES(base_multiplier),
  is_system = VALUES(is_system);

-- Update existing baseline inventory_categories with bilingual descriptions & order (no fake data)
UPDATE inventory_categories SET sort_order = 1, description_en = 'Art card, art paper, offset paper, board, sticker sheets, NCR paper', description_bn = 'আর্ট কার্ড, আর্ট পেপার, অফসেট পেপার, বোর্ড ও স্টিকার শিট' WHERE code = 'paper';
UPDATE inventory_categories SET sort_order = 2, description_en = 'Offset CMYK & spot Pantone inks, digital inks, solvent/eco-solvent inks', description_bn = 'অফসেট সিএমওয়াইকে, প্যানটোন, ডিজিটাল ও সলভেন্ট কালি' WHERE code = 'ink';
UPDATE inventory_categories SET sort_order = 3, description_en = 'Digital press & laser printer toner cartridges and developer units', description_bn = 'ডিজিটাল প্রেস ও লেজার টোনার কার্টিজ' WHERE code = 'toner';
UPDATE inventory_categories SET sort_order = 4, description_en = 'CTP offset plates, conventional plates, plate developer & gum chemicals', description_bn = 'সিটিপি অফসেট প্লেট ও প্লেট কেমিক্যাল' WHERE code = 'plates';
UPDATE inventory_categories SET sort_order = 5, description_en = 'Thermal matte/gloss/velvet BOPP lamination rolls, UV varnish, foil stamping rolls', description_bn = 'থার্মাল ম্যাট/গ্লসি ল্যামিনেশন ফিল্ম, ইউভি ও ফয়েল রোল' WHERE code = 'lamination_materials';
UPDATE inventory_categories SET sort_order = 6, description_en = 'Spiral/wiro coils, perfect-binding EVA hot-melt glue, stitching wire, book cloth', description_bn = 'স্পাইরাল/ওয়্যারো কয়েল, পারফেক্ট বাইন্ডিং গ্লু ও স্টিচিং তার' WHERE code = 'binding_materials';
UPDATE inventory_categories SET sort_order = 7, description_en = 'Master cartons, inner boxes, kraft wrapping paper, shrink film, BOPP tape', description_bn = 'কার্টন, ইনার বক্স, র‍্যাপিং পেপার ও প্যাকেজিং টেপ' WHERE code = 'packaging_materials';
UPDATE inventory_categories SET sort_order = 8, description_en = 'Blankets, fountain solution, blanket wash, cutting sticks, spare press parts', description_bn = 'ব্ল্যাঙ্কেট, ফাউন্টেন সলিউশন, কাটিং স্টিক ও মেশিনের যন্ত্রাংশ' WHERE code = 'other_consumables';

-- 3. Reference Supplier Classifications (pure taxonomy, zero fake suppliers)
INSERT INTO supplier_classifications (code, name_en, name_bn, description, is_active) VALUES
  ('paper_mill_importer', 'Paper Mill & Importer', 'পেপার মিল ও আমদানিকারক', 'Direct paper mills and bulk sheet/board importers', 1),
  ('paper_wholesaler', 'Local Paper Wholesaler', 'স্থানীয় কাগজ পাইকারি বিক্রেতা', 'Regional paper merchants and cutting houses', 1),
  ('ink_chemical_vendor', 'Ink, Toner & Chemical Vendor', 'কালি, টোনার ও কেমিক্যাল সরবরাহকারী', 'Offset/digital inks, toners, fountain solutions, and solvents', 1),
  ('plate_prepress_vendor', 'CTP Plate & Prepress Supplier', 'সিটিপি প্লেট ও প্রি-প্রেস সরবরাহকারী', 'CTP plates, blanket, and prepress consumables', 1),
  ('finishing_lamination_vendor', 'Lamination, Foil & Binding Supplier', 'ল্যামিনেশন, ফয়েল ও বাঁধাই উপকরণ', 'BOPP thermal film, UV coatings, binding glue, wires, and dies', 1),
  ('packaging_vendor', 'Carton & Packaging Supplier', 'কার্টন ও প্যাকেজিং সরবরাহকারী', 'Corrugated cartons, boxes, tapes, and wrapping materials', 1),
  ('outsourced_print_finishing', 'Outsourced Finishing / Press Partner', 'আউটসোর্সড ফিনিশিং/প্রিন্টিং পার্টনার', 'External UV, die-cutting, embossing, or overflow print partners', 1),
  ('machinery_spare_parts', 'Machinery & Spare Parts Vendor', 'মেশিন ও যন্ত্রাংশ সরবরাহকারী', 'Press spare parts, knives, rollers, and maintenance items', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- 4. Phase 11 Document Sequences
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('inventory_item', 'CLP-ITEM-', 2026, 0, 6),
  ('supplier', 'CLP-SUP-', 2026, 0, 6),
  ('purchase_requisition', 'CLP-PRQ-', 2026, 0, 6),
  ('supplier_quotation', 'CLP-SQT-', 2026, 0, 6),
  ('purchase_order', 'CLP-PO-', 2026, 0, 6),
  ('goods_receipt', 'CLP-GRN-', 2026, 0, 6),
  ('stock_movement', 'CLP-MOV-', 2026, 0, 6),
  ('stock_count', 'CLP-CNT-', 2026, 0, 6),
  ('stock_transfer', 'CLP-TRF-', 2026, 0, 6),
  ('stock_adjustment', 'CLP-ADJ-', 2026, 0, 6),
  ('material_issue', 'CLP-MIS-', 2026, 0, 6),
  ('material_return', 'CLP-MRT-', 2026, 0, 6),
  ('purchase_return', 'CLP-PRT-', 2026, 0, 6),
  ('opening_stock', 'CLP-OPN-', 2026, 0, 6),
  ('finished_goods_receipt', 'CLP-FGR-', 2026, 0, 6),
  ('quarantine', 'CLP-QRN-', 2026, 0, 6);

-- 5. Configurable Inventory & Purchase Policy Settings (preserves customized values)
-- Note: inventory_valuation_method explicitly defaults to 'unconfigured' so reports distinguish unconfigured policy vs active weighted_average / fifo
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('inventory', 'inventory_valuation_method', 'unconfigured', 'string', 0),
  ('inventory', 'allow_negative_stock', '0', 'boolean', 0),
  ('inventory', 'grn_over_receipt_tolerance_percent', '0', 'number', 0),
  ('inventory', 'po_approval_threshold_bdt', '0', 'number', 0),
  ('inventory', 'inventory_item_code_prefix', 'CLP-ITEM-', 'string', 0),
  ('inventory', 'inv_movement_prefix', 'CLP-MOV-', 'string', 0),
  ('inventory', 'stock_count_prefix', 'CLP-CNT-', 'string', 0),
  ('inventory', 'transfer_number_prefix', 'CLP-TRF-', 'string', 0),
  ('inventory', 'stock_adjustment_prefix', 'CLP-ADJ-', 'string', 0),
  ('inventory', 'material_issue_prefix', 'CLP-MIS-', 'string', 0),
  ('inventory', 'material_return_prefix', 'CLP-MRT-', 'string', 0),
  ('inventory', 'opening_stock_prefix', 'CLP-OPN-', 'string', 0),
  ('inventory', 'finished_goods_receipt_prefix', 'CLP-FGR-', 'string', 0),
  ('inventory', 'quarantine_number_prefix', 'CLP-QRN-', 'string', 0),
  ('purchases', 'supplier_code_prefix', 'CLP-SUP-', 'string', 0),
  ('purchases', 'purchase_req_prefix', 'CLP-PRQ-', 'string', 0),
  ('purchases', 'supplier_quotation_prefix', 'CLP-SQT-', 'string', 0),
  ('purchases', 'po_number_prefix', 'CLP-PO-', 'string', 0),
  ('purchases', 'grn_number_prefix', 'CLP-GRN-', 'string', 0),
  ('purchases', 'supplier_return_prefix', 'CLP-PRT-', 'string', 0)
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0012', '0012_phase11_inventory_purchase_permissions.sql', 'aa18203b72e4dbc1d30901e97cc709dd6b48e290cec8d8abf10d9343e231a608', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0013_phase12_accounting_permissions.sql (SHA-256: 293fdd7398cf9935b4eafb60bc3db5ec8cbd0c21218cb6a3d447642e3a18f83a)
-- 0013_phase12_accounting_permissions.sql
-- Phase 12: Payment Management, Double-Entry Accounting, Financial Reports, Configurable COA, Event Mappings & Sequences
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE).
-- STRICT ZERO SYNTHETIC FINANCIAL DATA: 0.00 balances, no fake transactions, no fake invoices, no fake payments.

-- 1. Phase 12 Granular Permissions across approved modules (payment_management, accounting, reports, customer_management, supplier_management)
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Payment Management
  ('payments.view_own_invoices', 'payment_management', 'View Own Invoices & Receipts', 'নিজস্ব ইনভয়েস ও রসিদ দেখা', 'View and print personal proforma/commercial invoices, receipts, and account statements'),
  ('payments.submit_own', 'payment_management', 'Submit Payment Proof & Requests', 'পেমেন্ট প্রমাণ জমা', 'Submit payment references and evidence files for own orders or invoices'),
  ('payments.allocate', 'payment_management', 'Allocate Customer Payments & Advances', 'পেমেন্ট বণ্টন', 'Allocate verified payments and advances across orders and sales invoices'),
  ('payments.approve_refund', 'payment_management', 'Approve Customer Refunds', 'রিফান্ড অনুমোদন', 'Approve or reject refund requests with maker-checker separation'),
  ('payments.execute_refund', 'payment_management', 'Execute Customer Refunds', 'রিফান্ড প্রদান', 'Complete approved refunds via payout or customer credit'),
  ('payments.manage_accounts', 'payment_management', 'Manage Cash, Bank & MFS Accounts', 'ক্যাশ, ব্যাংক ও এমএফএস অ্যাকাউন্ট পরিচালনা', 'Configure payment accounts, cash registers, and payment gateway settings'),
  ('payments.manage_registers', 'payment_management', 'Operate Cash Counter Registers', 'ক্যাশ রেজিস্টার পরিচালনা', 'Open, count, close, and verify daily cash counter registers'),
  ('payments.manage_cheques', 'payment_management', 'Manage Cheques & Clearing', 'চেক ও ক্লিয়ারিং পরিচালনা', 'Record, deposit, clear, or bounce customer and supplier cheques'),

  -- Accounting & Financial Management
  ('accounting.manage_coa', 'accounting', 'Manage Chart of Accounts', 'চার্ট অব অ্যাকাউন্টস পরিচালনা', 'Create and edit configurable Chart of Accounts groups and GL accounts'),
  ('accounting.create_journal', 'accounting', 'Create Draft Journal Entries', 'খসড়া জার্নাল তৈরি', 'Create and edit draft manual journal, receipt, payment, and contra vouchers'),
  ('accounting.approve_journal', 'accounting', 'Approve Journal Entries', 'জার্নাল অনুমোদন', 'Approve pending journal entries with maker-checker validation'),
  ('accounting.manage_periods', 'accounting', 'Manage Financial Periods & Closing', 'আর্থিক সময়কাল ও ক্লোজিং পরিচালনা', 'Create, close, lock, and reopen fiscal accounting periods'),
  ('accounting.reconcile_bank', 'accounting', 'Reconcile Bank & MFS Statements', 'ব্যাংক ও এমএফএস রিকনসিলিয়েশন', 'Import statements and reconcile cash, bank, and MFS clearing accounts'),
  ('accounting.manage_invoices', 'accounting', 'Create, Approve & Issue Sales Invoices', 'সেলস ইনভয়েস পরিচালনা', 'Generate, approve, issue, and manage proforma and commercial invoices'),
  ('accounting.manage_notes', 'accounting', 'Issue Credit Notes & Debit Notes', 'ক্রেডিট ও ডেবিট নোট পরিচালনা', 'Create and post customer credit notes and supplier debit notes'),
  ('accounting.manage_expenses', 'accounting', 'Record & Approve Expenses', 'খরচ এন্ট্রি ও অনুমোদন', 'Record operating expenses, utility bills, salaries, and expense categories'),
  ('accounting.manage_income', 'accounting', 'Record Other Income Entries', 'অন্যান্য আয় এন্ট্রি', 'Record miscellaneous and non-order business income entries'),
  ('accounting.manage_supplier_payments', 'accounting', 'Record Supplier Payments & Advances', 'সাপ্লায়ার পেমেন্ট ও অগ্রিম', 'Pay supplier invoices, record supplier advances, and allocate settlements'),
  ('accounting.manage_opening_balances', 'accounting', 'Manage Opening Balances', 'প্রারম্ভিক ব্যালেন্স পরিচালনা', 'Enter, approve, and post balanced GL, customer, and supplier opening balances'),
  ('accounting.manage_mappings', 'accounting', 'Configure Accounting Event Mappings', 'অ্যাকাউন্টিং ইভেন্ট ম্যাপিং', 'Configure automatic GL posting mappings, approval policies, and valuation triggers'),
  ('accounting.view_ledgers', 'accounting', 'View Customer & Supplier Sub-Ledgers', 'কাস্টমার ও সাপ্লায়ার লেজার দেখা', 'Inspect customer, supplier, and general ledger account statements'),
  ('accounting.view_profitability', 'accounting', 'View Order & Job Profitability Reports', 'অর্ডার ও জব লাভ-ক্ষতি রিপোর্ট', 'Inspect order margins, WIP valuation, and job profitability analytics')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin holds every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Accountant holds complete operational finance, payments, invoicing, ledgers, reconciliation, periods & financial reporting
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.allocate',
  'payments.refund', 'payments.approve_refund', 'payments.execute_refund',
  'payments.manage_accounts', 'payments.manage_registers', 'payments.manage_cheques',
  'accounting.view', 'accounting.post', 'accounting.reverse',
  'accounting.manage_coa', 'accounting.create_journal', 'accounting.approve_journal',
  'accounting.manage_periods', 'accounting.reconcile_bank',
  'accounting.manage_invoices', 'accounting.manage_notes',
  'accounting.manage_expenses', 'accounting.manage_income',
  'accounting.manage_supplier_payments', 'accounting.manage_opening_balances',
  'accounting.manage_mappings', 'accounting.view_ledgers', 'accounting.view_profitability',
  'reports.view_financial', 'reports.export',
  'customers.view_financial', 'suppliers.view', 'purchases.view_costs'
) WHERE r.role_key = 'accountant';

-- Admin governance permissions (full finance oversight + approvals; super_admin & accountant also share controls)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.allocate',
  'payments.refund', 'payments.approve_refund', 'payments.execute_refund',
  'payments.manage_accounts', 'payments.manage_registers', 'payments.manage_cheques',
  'accounting.view', 'accounting.post', 'accounting.reverse',
  'accounting.manage_coa', 'accounting.create_journal', 'accounting.approve_journal',
  'accounting.manage_periods', 'accounting.reconcile_bank',
  'accounting.manage_invoices', 'accounting.manage_notes',
  'accounting.manage_expenses', 'accounting.manage_income',
  'accounting.manage_supplier_payments', 'accounting.manage_opening_balances',
  'accounting.manage_mappings', 'accounting.view_ledgers', 'accounting.view_profitability',
  'reports.view_financial', 'reports.export'
) WHERE r.role_key = 'admin';

-- Manager oversight (view payments, invoices, ledgers, profitability, financial reports, approve refunds/expenses; no period unlock or COA deletion)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.approve_refund', 'payments.manage_cheques',
  'accounting.view', 'accounting.view_ledgers', 'accounting.view_profitability',
  'accounting.manage_invoices', 'accounting.approve_journal',
  'reports.view_financial', 'reports.export'
) WHERE r.role_key = 'manager';

-- Sales Executive (record/submit counter payments & generate proforma/order invoices; NO payment verification, NO GL editing, NO supplier cost/margin exposure)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.create', 'accounting.manage_invoices'
) WHERE r.role_key = 'sales_executive';

-- Customer (view own payments, receipts, invoices, submit payment proofs)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_own', 'payments.view_own_invoices', 'payments.submit_own'
) WHERE r.role_key = 'customer';

-- 2. Expanded Configurable Chart of Accounts Structure (Zero synthetic balances — all 0.00)
INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn, sort_order, description)
SELECT id, 'AST_FIXED', 'Fixed Assets', 'স্থায়ী সম্পদ', 20, 'Printing machinery, CTP equipment, computers, and press fixtures' FROM account_types WHERE type_key = 'asset'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), sort_order = VALUES(sort_order);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn, sort_order, description)
SELECT id, 'LIA_LONG', 'Long-Term Liabilities', 'দীর্ঘমেয়াদী দায়', 40, 'Bank loans, equipment financing, and long-term obligations' FROM account_types WHERE type_key = 'liability'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), sort_order = VALUES(sort_order);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn, sort_order, description)
SELECT id, 'EXP_DIRECT', 'Direct Production Costs & COGS', 'প্রত্যক্ষ উৎপাদন ব্যয় ও বিক্রীত পণ্যের ব্যয়', 60, 'Paper, ink, plates, production labor, outsourced finishing, and direct manufacturing overhead' FROM account_types WHERE type_key = 'expense'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), sort_order = VALUES(sort_order);

-- Update existing 10 system accounts with normal_balance & control-account flags
UPDATE accounts SET normal_balance = 'debit', is_control_account = 0 WHERE account_code IN ('1010', '1020');
UPDATE accounts SET normal_balance = 'debit', is_control_account = 1 WHERE account_code IN ('1100', '1200');
UPDATE accounts SET normal_balance = 'credit', is_control_account = 1 WHERE account_code IN ('2010', '2020');
UPDATE accounts SET normal_balance = 'credit', is_control_account = 0 WHERE account_code IN ('3010', '4010');
UPDATE accounts SET normal_balance = 'debit', is_control_account = 0 WHERE account_code IN ('5010', '5100');

-- Add comprehensive Commercial Printing GL Accounts (all 0.00 balances, strictly additive, preserving existing 10 codes)
INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1030', 'bKash Merchant Wallet', 'বিকাশ মার্চেন্ট ওয়ালেট', 'bank', 'debit', 1, 0, 1, 'bKash merchant collection & settlement balance' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1040', 'Nagad Merchant Wallet', 'নগদ মার্চেন্ট ওয়ালেট', 'bank', 'debit', 1, 0, 1, 'Nagad merchant collection & settlement balance' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1050', 'Rocket / MFS Wallet', 'রকেট / এমএফএস ওয়ালেট', 'bank', 'debit', 1, 0, 1, 'Rocket and secondary mobile financial wallet collections' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1060', 'Online Gateway & COD Clearing', 'অনলাইন গেটওয়ে ও সিওডি ক্লিয়ারিং', 'bank', 'debit', 1, 1, 1, 'Pending gateway and courier COD settlements prior to bank deposit' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1070', 'Cheques in Hand / Undeposited Funds', 'হাতে চেক / আনডিপোজিটেড তহবিল', 'bank', 'debit', 1, 0, 1, 'Customer cheques received pending bank presentation and clearing' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1210', 'Paper, Ink & Plate Raw Materials', 'কাগজ, কালি ও প্লেট কাঁচামাল', 'inventory', 'debit', 1, 1, 1, 'Raw material press inventory sub-control account' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1220', 'Packaging & Binding Inventory', 'প্যাকেজিং ও বাঁধাই উপকরণ', 'inventory', 'debit', 1, 1, 1, 'Cartons, thermal films, binding glue, and consumables inventory' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1230', 'Work-In-Progress (WIP) Printing Jobs', 'চলমান উৎপাদন (WIP)', 'inventory', 'debit', 1, 1, 1, 'Materials, press labor, and direct overhead absorbed into active jobs' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1240', 'Finished Printed Goods Inventory', 'তৈরি প্রিন্টেড পণ্য মজুত', 'inventory', 'debit', 1, 1, 1, 'Completed job outputs transferred to finished goods store pending dispatch' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1310', 'Supplier Advances & Prepayments', 'সাপ্লায়ার অগ্রিম প্রদান', 'general', 'debit', 1, 1, 1, 'Prepayments issued to paper mills, ink vendors, and print partners' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1320', 'Input VAT / Tax Recoverable', 'ইনপুট ভ্যাট / অগ্রিম কর', 'tax', 'debit', 1, 0, 1, 'Recoverable VAT/tax recorded on eligible supplier invoices' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1510', 'Printing Machinery & Press Equipment', 'প্রিন্টিং মেশিনারি ও যন্ত্রপাতি', 'general', 'debit', 1, 0, 1, 'Offset presses, digital printers, CTP units, cutting & binding machines' FROM account_groups WHERE group_code = 'AST_FIXED'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1520', 'Office Furniture & IT Equipment', 'অফিস ফার্নিচার ও আইটি সরঞ্জাম', 'general', 'debit', 1, 0, 1, 'Computers, workstations, servers, and office fixtures' FROM account_groups WHERE group_code = 'AST_FIXED'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2030', 'GRNI / Accrued Purchases', 'জিআরএনআই / বকেয়া ক্রয়', 'payable', 'credit', 1, 1, 1, 'Goods Received Not Invoiced clearing account awaiting supplier invoice 3-way match' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2040', 'VAT & Output Tax Payable', 'ভ্যাট ও প্রদেয় কর', 'tax', 'credit', 1, 0, 1, 'Output VAT and statutory tax collected on sales invoices' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2050', 'Accrued Salaries & Expenses Payable', 'বকেয়া বেতন ও খরচ', 'general', 'credit', 1, 0, 1, 'Accrued wages, utility bills, and unpaid operating liabilities' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2060', 'Customer Refund Payable', 'কাস্টমার রিফান্ড প্রদেয়', 'general', 'credit', 1, 0, 1, 'Approved customer refund liability awaiting payout' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2210', 'Bank & Equipment Loans', 'ব্যাংক ও যন্ত্রপাতি ঋণ', 'general', 'credit', 1, 0, 1, 'Term loans and press financing liabilities' FROM account_groups WHERE group_code = 'LIA_LONG'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '3020', 'Owner Drawings', 'মালিকের উত্তোলন', 'equity', 'debit', 1, 0, 1, 'Contra-equity account for owner cash/bank withdrawals' FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '3030', 'Retained Earnings', 'সংরক্ষিত আয়', 'equity', 'credit', 1, 0, 1, 'Accumulated net profits closed from prior fiscal periods' FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '3090', 'Opening Balance Equity', 'প্রারম্ভিক ব্যালেন্স সমতা হিসাব', 'equity', 'credit', 1, 0, 1, 'System offset account for approved opening balance batches' FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4020', 'Design & Artwork Service Income', 'ডিজাইন ও আর্টওয়ার্ক সেবা আয়', 'revenue', 'credit', 1, 0, 1, 'Graphic design, layout, prepress, and custom artwork charges' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4030', 'Finishing & Binding Income', 'ফিনিশিং ও বাঁধাই আয়', 'revenue', 'credit', 1, 0, 1, 'Lamination, die-cutting, foil stamping, and binding charges' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4040', 'Delivery Charge Recovery Income', 'ডেলিভারি চার্জ আয়', 'revenue', 'credit', 1, 0, 1, 'Billed shipping, courier, and rider delivery charges' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4050', 'Sales Discounts & Allowances', 'বিক্রয় বাট্টা ও ছাড়', 'revenue', 'debit', 1, 0, 1, 'Contra-revenue account for invoice discounts, coupons, and credit allowances' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4060', 'Sales Returns & Credit Allowances', 'বিক্রয় ফেরত ও ক্রেডিট নোট', 'revenue', 'debit', 1, 0, 1, 'Contra-revenue account for customer credit notes and sales reversals' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4090', 'Scrap & Other Operating Income', 'স্ক্র্যাপ ও অন্যান্য আয়', 'revenue', 'credit', 1, 0, 1, 'Waste paper/plate scrap sales and miscellaneous operating income' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5020', 'Production Labor & Press Operator Cost', 'প্রোডাকশন শ্রম ও অপারেটর ব্যয়', 'cogs', 'debit', 1, 0, 1, 'Direct press operator and finishing labor allocated to production jobs' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5030', 'Outsourced Printing & Finishing Cost', 'আউটসোর্সড প্রিন্টিং ও ফিনিশিং ব্যয়', 'cogs', 'debit', 1, 0, 1, 'Subcontracted UV, lamination, die-cutting, or third-party press charges' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5040', 'Production Overhead Applied', 'প্রোডাকশন ওভারহেড', 'cogs', 'debit', 1, 0, 1, 'Allocated press power, plates, and indirect manufacturing overhead' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5050', 'Abnormal Wastage & Spoilage Expense', 'অতিরিক্ত অপচয় ও নষ্ট ব্যয়', 'cogs', 'debit', 1, 0, 1, 'Unplanned paper spoilage, reprint defects, and inventory wastage' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5060', 'Inventory Adjustment & Shrinkage', 'ইনভেন্টরি সমন্বয় ও ঘাটতি', 'cogs', 'debit', 1, 0, 1, 'Cycle count variance, damage write-off, and stock shrinkage net impact' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5110', 'Staff Salaries & Wages', 'কর্মচারী বেতন ও ভাতা', 'expense', 'debit', 1, 0, 1, 'Administrative, sales, and support payroll expense' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5120', 'Press Rent & Utilities', 'ভাড়া ও ইউটিলিটি বিল', 'expense', 'debit', 1, 0, 1, 'Press floor rent, electricity, water, and internet expenses' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5130', 'Machine Maintenance & Repairs', 'মেশিন মেরামত ও রক্ষণাবেক্ষণ', 'expense', 'debit', 1, 0, 1, 'Press servicing, rollers, knives, and preventive maintenance' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5140', 'Delivery, Courier & Transport Expense', 'ডেলিভারি, কুরিয়ার ও পরিবহন ব্যয়', 'expense', 'debit', 1, 0, 1, 'Outbound courier fees, local transport, and fuel' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5150', 'Bank, MFS & Gateway Fees', 'ব্যাংক, এমএফএস ও গেটওয়ে চার্জ', 'expense', 'debit', 1, 0, 1, 'Payment gateway MDR, bKash/Nagad cash-out fees, and bank charges' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5160', 'Marketing & Administrative Expenses', 'মার্কেটিং ও প্রশাসনিক ব্যয়', 'expense', 'debit', 1, 0, 1, 'Advertising, stationery, communication, and office expenses' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5170', 'Loan Interest & Finance Charges', 'ঋণের সুদ ও ফিন্যান্স চার্জ', 'expense', 'debit', 1, 0, 1, 'Interest expense on business and equipment loans' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

-- Link expense categories cleanly to specific GL accounts
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5120' SET ec.default_account_id = a.id WHERE ec.code IN ('electricity', 'rent');
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5110' SET ec.default_account_id = a.id WHERE ec.code = 'employee_salary';
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5130' SET ec.default_account_id = a.id WHERE ec.code = 'machine_maintenance';
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5140' SET ec.default_account_id = a.id WHERE ec.code = 'transportation';

-- 3. Income Categories (Taxonomy only)
INSERT INTO income_categories (code, name_en, name_bn, default_account_id, is_active)
SELECT 'design_fee', 'Design & Prepress Service Fee', 'ডিজাইন ও প্রিপ্রেস চার্জ', id, 1 FROM accounts WHERE account_code = '4020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO income_categories (code, name_en, name_bn, default_account_id, is_active)
SELECT 'scrap_sale', 'Paper & Plate Scrap Sale', 'কাগজ ও প্লেট স্ক্র্যাপ বিক্রয়', id, 1 FROM accounts WHERE account_code = '4090'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO income_categories (code, name_en, name_bn, default_account_id, is_active)
SELECT 'other_income', 'Other Operating Income', 'অন্যান্য পরিচালন আয়', id, 1 FROM accounts WHERE account_code = '4090'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

-- 4. Default Payment Accounts linked to GL (all 0.00 balances, masked placeholders only, NO fake credentials)
INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-CASH-MAIN', 'cash_counter', 'Main Press Cash Counter', 'প্রধান প্রেস ক্যাশ কাউন্টার', 'Cash Counter', 'COUNTER-01', pm.id, a.id,
  'Pay cash directly at ColorLab Printers counter, Laksam Bypass, Cumilla.',
  'কালারল্যাব প্রিন্টার্স কাউন্টার, লাকসাম বাইপাস, কুমিল্লায় সরাসরি নগদ পরিশোধ করুন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'cash' WHERE a.account_code = '1010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-BANK-MAIN', 'bank', 'Primary Business Bank Account', 'প্রাথমিক ব্যবসায়িক ব্যাংক হিসাব', 'Configure Bank Name in Accounting Settings', 'Configure Bank Account', pm.id, a.id,
  'Bank account details appear once configured by finance administrator. Submit deposit slip or NPSB/BEFTN reference after transfer.',
  'ফিন্যান্স অ্যাডমিন কনফিগার করলে ব্যাংক তথ্য প্রদর্শিত হবে। ট্রান্সফারের পর ডিপোজিট স্লিপ বা রেফারেন্স জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'bank_transfer' WHERE a.account_code = '1020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-BKASH-MAIN', 'mobile_wallet', 'bKash Merchant Account', 'বিকাশ মার্চেন্ট অ্যাকাউন্ট', 'bKash', 'Configure bKash Number', pm.id, a.id,
  'Use bKash Payment / Send Money as instructed by ColorLab Printers and enter your TrxID.',
  'নির্দেশনা অনুযায়ী বিকাশ পেমেন্ট করে আপনার TrxID নম্বর জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'bkash' WHERE a.account_code = '1030'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-NAGAD-MAIN', 'mobile_wallet', 'Nagad Merchant Account', 'নগদ মার্চেন্ট অ্যাকাউন্ট', 'Nagad', 'Configure Nagad Number', pm.id, a.id,
  'Use Nagad Payment as instructed by ColorLab Printers and submit your transaction reference.',
  'নির্দেশনা অনুযায়ী নগদ পেমেন্ট করে ট্রানজেকশন রেফারেন্স জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'nagad' WHERE a.account_code = '1040'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-ROCKET-MAIN', 'mobile_wallet', 'Rocket Merchant Account', 'রকেট অ্যাকাউন্ট', 'Rocket', 'Configure Rocket Number', pm.id, a.id,
  'Use Rocket Payment as instructed by ColorLab Printers and submit your transaction ID.',
  'নির্দেশনা অনুযায়ী রকেট পেমেন্ট করে ট্রানজেকশন আইডি জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'rocket' WHERE a.account_code = '1050'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, gl_account_id, is_default, is_customer_visible, is_active)
SELECT 'PA-GW-COD', 'cod_clearing', 'Gateway & COD Clearing Account', 'গেটওয়ে ও সিওডি ক্লিয়ারিং অ্যাকাউন্ট', 'Clearing', 'CLEARING-01', id, 1, 0, 1
FROM accounts WHERE account_code = '1060'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

-- 5. Unconfigured Payment Gateway Foundations (credentials stay in server env)
INSERT INTO payment_gateway_configs (provider_key, display_name, environment, is_enabled, settlement_account_id, fee_expense_account_id, credentials_status)
SELECT 'sslcommerz', 'SSLCommerz Bangladesh Gateway', 'sandbox', 0, pa.id, fee.id, 'unconfigured'
FROM payment_accounts pa JOIN accounts fee ON fee.account_code = '5150' WHERE pa.account_code = 'PA-GW-COD'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

INSERT INTO payment_gateway_configs (provider_key, display_name, environment, is_enabled, settlement_account_id, fee_expense_account_id, credentials_status)
SELECT 'bkash', 'bKash Tokenized Checkout API', 'sandbox', 0, pa.id, fee.id, 'unconfigured'
FROM payment_accounts pa JOIN accounts fee ON fee.account_code = '5150' WHERE pa.account_code = 'PA-BKASH-MAIN'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

INSERT INTO payment_gateway_configs (provider_key, display_name, environment, is_enabled, settlement_account_id, fee_expense_account_id, credentials_status)
SELECT 'nagad', 'Nagad Online Payment API', 'sandbox', 0, pa.id, fee.id, 'unconfigured'
FROM payment_accounts pa JOIN accounts fee ON fee.account_code = '5150' WHERE pa.account_code = 'PA-NAGAD-MAIN'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

-- 6. Configurable Accounting Event Mappings (Zero hardcoded business magic; editable via Admin ERP)
INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_advance_received', 'payment_management', 'Customer Advance / Deposit Received', 'কাস্টমার অগ্রিম গ্রহণ', c.id, adv.id, NULL, NULL, 1, 0, NULL, 'Dr Payment Account / Cr Customer Advances Liability'
FROM accounts c JOIN accounts adv ON adv.account_code = '2020' WHERE c.account_code = '1010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'sales_invoice_issued', 'accounting', 'Sales Invoice Issued (Revenue & AR)', 'বিক্রয় ইনভয়েস ইস্যু', ar.id, rev.id, tax.id, del.id, 1, 1, 'revenue_recognition_trigger', 'Dr AR / Cr Sales Revenue, Output Tax & Delivery Recovery'
FROM accounts ar JOIN accounts rev ON rev.account_code = '4010' JOIN accounts tax ON tax.account_code = '2040' JOIN accounts del ON del.account_code = '4040' WHERE ar.account_code = '1100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_invoice_payment', 'payment_management', 'Customer Payment Against Receivable / Invoice', 'ইনভয়েসের বিপরীতে পেমেন্ট', c.id, ar.id, NULL, adv.id, 1, 0, NULL, 'Dr Payment Account (or Advance) / Cr Accounts Receivable'
FROM accounts c JOIN accounts ar ON ar.account_code = '1100' JOIN accounts adv ON adv.account_code = '2020' WHERE c.account_code = '1010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_credit_note_posted', 'accounting', 'Customer Credit Note Issued', 'কাস্টমার ক্রেডিট নোট পোস্টিং', ret.id, ar.id, tax.id, NULL, 1, 0, NULL, 'Dr Sales Returns & Allowances (+ Output Tax) / Cr Accounts Receivable'
FROM accounts ret JOIN accounts ar ON ar.account_code = '1100' JOIN accounts tax ON tax.account_code = '2040' WHERE ret.account_code = '4060'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_refund_completed', 'payment_management', 'Customer Refund Completed', 'কাস্টমার রিফান্ড সম্পন্ন', adv.id, c.id, NULL, refp.id, 1, 0, NULL, 'Dr Customer Advance / AR or Refund Payable / Cr Cash or Bank Account'
FROM accounts adv JOIN accounts c ON c.account_code = '1010' JOIN accounts refp ON refp.account_code = '2060' WHERE adv.account_code = '2020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'goods_receipt_posted', 'purchase_management', 'Goods Receipt Posted (Inventory / GRNI)', 'পণ্য গ্রহণ (জিআরএন) পোস্টিং', inv.id, grni.id, NULL, NULL, 1, 1, 'inventory_valuation_method', 'Dr Inventory Asset / Cr GRNI Accrued Purchases at landed cost'
FROM accounts inv JOIN accounts grni ON grni.account_code = '2030' WHERE inv.account_code = '1200'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'supplier_invoice_approved', 'purchase_management', 'Supplier Invoice Matched & Approved', 'সাপ্লায়ার ইনভয়েস অনুমোদন', grni.id, ap.id, itax.id, cogs.id, 1, 0, NULL, 'Dr GRNI (+ Input Tax / Direct Cost for services) / Cr Accounts Payable'
FROM accounts grni JOIN accounts ap ON ap.account_code = '2010' JOIN accounts itax ON itax.account_code = '1320' JOIN accounts cogs ON cogs.account_code = '5010' WHERE grni.account_code = '2030'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'supplier_payment_posted', 'accounting', 'Supplier Payment / Advance Disbursed', 'সাপ্লায়ার পেমেন্ট প্রদান', ap.id, c.id, NULL, sadv.id, 1, 0, NULL, 'Dr Accounts Payable (or Supplier Advances) / Cr Cash or Bank Account'
FROM accounts ap JOIN accounts c ON c.account_code = '1020' JOIN accounts sadv ON sadv.account_code = '1310' WHERE ap.account_code = '2010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'purchase_return_debit_note', 'purchase_management', 'Purchase Return & Supplier Debit Note', 'ক্রয় ফেরত ও ডেবিট নোট', ap.id, inv.id, NULL, NULL, 1, 0, NULL, 'Dr Accounts Payable / Cr Inventory Asset at returned cost'
FROM accounts ap JOIN accounts inv ON inv.account_code = '1200' WHERE ap.account_code = '2010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_material_issued', 'production_management', 'Production Material Issued to WIP', 'প্রোডাকশনে ম্যাটেরিয়াল ইস্যু (WIP)', wip.id, inv.id, NULL, NULL, 1, 1, 'inventory_valuation_method', 'Dr Work-In-Progress (WIP) / Cr Inventory Asset'
FROM accounts wip JOIN accounts inv ON inv.account_code = '1200' WHERE wip.account_code = '1230'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_material_returned', 'production_management', 'Production Material Returned to Store', 'প্রোডাকশন থেকে ম্যাটেরিয়াল ফেরত', inv.id, wip.id, NULL, NULL, 1, 0, NULL, 'Dr Inventory Asset / Cr Work-In-Progress (WIP)'
FROM accounts inv JOIN accounts wip ON wip.account_code = '1230' WHERE inv.account_code = '1200'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_wastage_posted', 'production_management', 'Production Spoilage & Wastage Recorded', 'প্রোডাকশন অপচয় ও নষ্ট পোস্টিং', wst.id, inv.id, NULL, wip.id, 1, 0, NULL, 'Dr Abnormal Wastage Expense / Cr Inventory Asset or WIP'
FROM accounts wst JOIN accounts inv ON inv.account_code = '1200' JOIN accounts wip ON wip.account_code = '1230' WHERE wst.account_code = '5050'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_finished_goods_completed', 'production_management', 'Finished Goods Completed from WIP', 'উৎপাদন সমাপ্ত (Finished Goods)', fg.id, wip.id, NULL, NULL, 1, 0, NULL, 'Dr Finished Printed Goods / Cr Work-In-Progress (WIP)'
FROM accounts fg JOIN accounts wip ON wip.account_code = '1230' WHERE fg.account_code = '1240'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'cogs_recognized', 'accounting', 'Cost of Goods Sold (COGS) Recognition', 'বিক্রীত পণ্যের ব্যয় (COGS)', cogs.id, fg.id, NULL, wip.id, 1, 1, 'cogs_recognition_trigger', 'Dr Direct Cost (COGS) / Cr Finished Goods or WIP'
FROM accounts cogs JOIN accounts fg ON fg.account_code = '1240' JOIN accounts wip ON wip.account_code = '1230' WHERE cogs.account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'inventory_adjustment_posted', 'inventory_management', 'Approved Inventory Adjustment & Variance', 'ইনভেন্টরি সমন্বয় ও ঘাটতি', adj.id, inv.id, NULL, NULL, 1, 0, NULL, 'Dr/Cr Inventory Adjustment Variance vs Inventory Asset'
FROM accounts adj JOIN accounts inv ON inv.account_code = '1200' WHERE adj.account_code = '5060'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'cod_settlement_received', 'delivery_management', 'COD Collection & Courier Settlement (Phase 13 Hook)', 'সিওডি ও কুরিয়ার সেটেলমেন্ট', c.id, cod.id, NULL, fee.id, 1, 0, NULL, 'Dr Bank/Cash (+ Gateway/Courier Fee) / Cr COD Clearing or Accounts Receivable'
FROM accounts c JOIN accounts cod ON cod.account_code = '1060' JOIN accounts fee ON fee.account_code = '5140' WHERE c.account_code = '1020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

-- 7. Phase 12 Document Sequences (CLP-* standard, preserves customized prefixes)
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('invoice', 'CLP-INV-', 2026, 0, 6),
  ('proforma_invoice', 'CLP-PI-', 2026, 0, 6),
  ('payment_receipt', 'CLP-RCP-', 2026, 0, 6),
  ('payment', 'CLP-PAY-', 2026, 0, 6),
  ('journal_entry', 'CLP-JV-', 2026, 0, 6),
  ('receipt_voucher', 'CLP-RV-', 2026, 0, 6),
  ('payment_voucher', 'CLP-PV-', 2026, 0, 6),
  ('contra_voucher', 'CLP-CV-', 2026, 0, 6),
  ('credit_note', 'CLP-CN-', 2026, 0, 6),
  ('debit_note', 'CLP-DN-', 2026, 0, 6),
  ('expense', 'CLP-EXP-', 2026, 0, 6),
  ('income', 'CLP-INC-', 2026, 0, 6),
  ('payment_refund', 'CLP-REF-', 2026, 0, 6),
  ('purchase_payment', 'CLP-PPY-', 2026, 0, 6),
  ('opening_balance', 'CLP-OB-', 2026, 0, 6),
  ('cash_register', 'CLP-REG-', 2026, 0, 6),
  ('bank_reconciliation', 'CLP-REC-', 2026, 0, 6);

-- 8. Honest Configurable Accounting & Financial Policies (no fabricated rates or tax IDs; preserves customized values)
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('accounting', 'fiscal_year_start_month', '7', 'number', 0),
  ('accounting', 'revenue_recognition_trigger', 'on_invoice_issue', 'string', 0),
  ('accounting', 'cogs_recognition_trigger', 'on_production_completion', 'string', 0),
  ('accounting', 'require_journal_approval', '0', 'boolean', 0),
  ('accounting', 'journal_approval_threshold_bdt', '50000', 'number', 0),
  ('accounting', 'expense_approval_threshold_bdt', '10000', 'number', 0),
  ('accounting', 'refund_requires_dual_approval', '1', 'boolean', 0),
  ('accounting', 'backdated_posting_days_limit', '30', 'number', 0),
  ('accounting', 'vat_bin_number', '', 'string', 1),
  ('accounting', 'tin_number', '', 'string', 1),
  ('accounting', 'invoice_number_prefix', 'CLP-INV-', 'string', 0),
  ('accounting', 'proforma_invoice_prefix', 'CLP-PI-', 'string', 0),
  ('accounting', 'receipt_number_prefix', 'CLP-RCP-', 'string', 0),
  ('accounting', 'payment_number_prefix', 'CLP-PAY-', 'string', 0),
  ('accounting', 'journal_entry_prefix', 'CLP-JV-', 'string', 0),
  ('accounting', 'receipt_voucher_prefix', 'CLP-RV-', 'string', 0),
  ('accounting', 'payment_voucher_prefix', 'CLP-PV-', 'string', 0),
  ('accounting', 'contra_voucher_prefix', 'CLP-CV-', 'string', 0),
  ('accounting', 'credit_note_prefix', 'CLP-CN-', 'string', 0),
  ('accounting', 'debit_note_prefix', 'CLP-DN-', 'string', 0),
  ('accounting', 'expense_number_prefix', 'CLP-EXP-', 'string', 0),
  ('accounting', 'income_number_prefix', 'CLP-INC-', 'string', 0),
  ('accounting', 'refund_number_prefix', 'CLP-REF-', 'string', 0),
  ('accounting', 'purchase_payment_prefix', 'CLP-PPY-', 'string', 0),
  ('accounting', 'opening_balance_prefix', 'CLP-OB-', 'string', 0),
  ('accounting', 'cash_register_prefix', 'CLP-REG-', 'string', 0),
  ('accounting', 'bank_reconciliation_prefix', 'CLP-REC-', 'string', 0)
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0013', '0013_phase12_accounting_permissions.sql', '293fdd7398cf9935b4eafb60bc3db5ec8cbd0c21218cb6a3d447642e3a18f83a', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0014_phase13_delivery_permissions.sql (SHA-256: 6c5c9c4e4b73eb9fae84c1e1e442248407e9be0b5bfec303db46f91636473869)
-- 0014_phase13_delivery_permissions.sql
-- Phase 13 Structural Baseline Seeder: Delivery Granular Permissions, Role Grants,
-- Bilingual Delivery Methods, Failure Reasons, Unconfigured BD Courier Provider Options,
-- Document Sequences, Accounting Event Mappings & Policy Settings.
-- ZERO synthetic shipments, tracking numbers, courier rates, COD collections, or settlements.

-- 1. 24 New Granular Delivery Permissions (existing 5 preserved: view_assigned, view_all, assign, update_status, manage)
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('delivery.create_shipment', 'delivery_management', 'Create Shipments', 'শিপমেন্ট তৈরি', 'Create shipments and allocate order items'),
  ('delivery.allocate', 'delivery_management', 'Allocate Shipment Items', 'শিপমেন্ট আইটেম বরাদ্দ', 'Allocate production packages and finished goods to shipments'),
  ('delivery.schedule', 'delivery_management', 'Schedule Deliveries', 'ডেলিভারি সময়সূচি', 'Schedule and reschedule dispatch, courier pickup, and customer pickup'),
  ('delivery.dispatch', 'delivery_management', 'Dispatch Shipments', 'শিপমেন্ট ডিসপ্যাচ', 'Confirm dispatch gate and hand over packages to rider or courier'),
  ('delivery.cancel', 'delivery_management', 'Cancel Shipments', 'শিপমেন্ট বাতিল', 'Cancel shipments prior to dispatch and release allocations'),
  ('delivery.record_attempt', 'delivery_management', 'Record Delivery Attempts', 'ডেলিভারি চেষ্টা লিপিবদ্ধ', 'Log failed or rescheduled delivery attempts'),
  ('delivery.confirm_delivery', 'delivery_management', 'Confirm Delivery (POD)', 'ডেলিভারি নিশ্চিতকরণ', 'Confirm delivery completion with proof of delivery'),
  ('delivery.manage_methods', 'delivery_management', 'Manage Delivery Methods', 'ডেলিভারি পদ্ধতি পরিচালনা', 'Configure pickup, rider, local, courier, and transport methods'),
  ('delivery.manage_zones', 'delivery_management', 'Manage Delivery Zones', 'ডেলিভারি জোন পরিচালনা', 'Configure Bangladesh delivery zones and serviceability'),
  ('delivery.manage_pricing', 'delivery_management', 'Manage Delivery Pricing', 'ডেলিভারি চার্জ পরিচালনা', 'Configure server-side delivery charge pricing rules'),
  ('delivery.manage_couriers', 'delivery_management', 'Manage Courier Providers', 'কুরিয়ার প্রোভাইডার পরিচালনা', 'Configure courier directory, services, and manual tracking templates'),
  ('delivery.manage_courier_integrations', 'delivery_management', 'Manage Courier API Integrations', 'কুরিয়ার এপিআই ইন্টিগ্রেশন', 'Manage courier API status and webhook configuration'),
  ('delivery.manage_returns', 'delivery_management', 'Manage Shipment Returns', 'রিটার্ন ও আরটিও পরিচালনা', 'Process RTO and customer returns and inventory dispositions'),
  ('delivery.manage_incidents', 'delivery_management', 'Manage Delivery Incidents', 'ডেলিভারি দুর্ঘটনা পরিচালনা', 'Investigate damaged, missing, or lost shipment incidents'),
  ('delivery.view_evidence', 'delivery_management', 'View Delivery Evidence', 'ডেলিভারি প্রমাণ দেখা', 'Access private proof-of-delivery and handover files'),
  ('delivery.record_cod', 'delivery_management', 'Record COD Collection', 'সিওডি সংগ্রহ লিপিবদ্ধ', 'Record reported cash-on-delivery collections'),
  ('delivery.verify_cod', 'delivery_management', 'Verify COD Collection', 'সিওডি সংগ্রহ যাচাই', 'Verify reported COD collections and partial shortfalls'),
  ('delivery.manage_handovers', 'delivery_management', 'Manage Staff COD Handovers', 'স্টাফ ক্যাশ হ্যান্ডওভার', 'Receive and verify delivery staff COD cash handovers'),
  ('delivery.manage_settlements', 'delivery_management', 'Manage Courier Settlements', 'কুরিয়ার সেটেলমেন্ট', 'Record and import courier COD remittances'),
  ('delivery.reconcile_cod', 'delivery_management', 'Reconcile COD Settlements', 'সিওডি রিকনসিলিয়েশন', 'Reconcile courier settlements and post to accounting'),
  ('delivery.view_costs', 'delivery_management', 'View Delivery Costs', 'ডেলিভারি খরচ দেখা', 'View actual courier costs and delivery cost variances'),
  ('delivery.view_reports', 'delivery_management', 'View Delivery Reports', 'ডেলিভারি রিপোর্ট দেখা', 'Access operational and financial delivery reports'),
  ('delivery.export_reports', 'delivery_management', 'Export Delivery Reports', 'ডেলিভারি রিপোর্ট এক্সপোর্ট', 'Export delivery reports to CSV and printable formats'),
  ('delivery.view_audit', 'delivery_management', 'View Delivery Audit Logs', 'ডেলিভারি অডিট লগ দেখা', 'Inspect append-only delivery audit history')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- 2. Least-privilege Role Grants across existing 11 roles
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.module_key = 'delivery_management'
WHERE r.role_key IN ('super_admin', 'admin');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'delivery.view_all', 'delivery.create_shipment', 'delivery.allocate', 'delivery.assign',
    'delivery.schedule', 'delivery.dispatch', 'delivery.cancel', 'delivery.update_status',
    'delivery.record_attempt', 'delivery.confirm_delivery', 'delivery.manage_methods',
    'delivery.manage_zones', 'delivery.manage_pricing', 'delivery.manage_couriers',
    'delivery.manage_returns', 'delivery.manage_incidents', 'delivery.view_evidence',
    'delivery.verify_cod', 'delivery.manage_handovers', 'delivery.manage_settlements',
    'delivery.reconcile_cod', 'delivery.view_costs', 'delivery.view_reports',
    'delivery.export_reports', 'delivery.view_audit'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'sales_executive'
  AND p.permission_key IN ('delivery.view_all', 'delivery.schedule', 'delivery.record_attempt', 'delivery.manage_returns');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'production_manager'
  AND p.permission_key IN ('delivery.view_all', 'delivery.allocate', 'delivery.create_shipment', 'delivery.dispatch');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'inventory_manager'
  AND p.permission_key IN ('delivery.view_all', 'delivery.allocate', 'delivery.dispatch', 'delivery.manage_returns');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'accountant'
  AND p.permission_key IN (
    'delivery.view_all', 'delivery.verify_cod', 'delivery.manage_handovers',
    'delivery.manage_settlements', 'delivery.reconcile_cod', 'delivery.view_costs',
    'delivery.view_reports', 'delivery.export_reports', 'delivery.view_audit', 'delivery.view_evidence'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'delivery_staff'
  AND p.permission_key IN (
    'delivery.view_assigned', 'delivery.update_status', 'delivery.record_attempt',
    'delivery.confirm_delivery', 'delivery.record_cod', 'delivery.view_evidence'
  );

-- 3. Structural Delivery Methods (no invented prices or guaranteed timelines)
INSERT INTO delivery_methods (code, name_en, name_bn, method_type, description_en, description_bn, is_active, is_customer_visible, cod_allowed, tracking_enabled, requires_address, pricing_mode, fixed_charge, sort_order) VALUES
  ('store_pickup', 'Customer Pickup (Press Counter)', 'অফিস থেকে সংগ্রহ (প্রেস কাউন্টার)', 'store_pickup', 'Collect completed orders directly from Laksam Bypass, Cumilla press counter.', 'লাকসাম বাইপাস, কুমিল্লা প্রেস কাউন্টার থেকে সরাসরি অর্ডার সংগ্রহ করুন।', 1, 1, 1, 1, 0, 'fixed', 0.00, 1),
  ('in_house_rider', 'Own Delivery Staff', 'নিজস্ব ডেলিভারি কর্মী', 'in_house_rider', 'Delivered directly by authorized ColorLab Printers delivery staff.', 'কালারল্যাব প্রিন্টার্সের নিজস্ব ডেলিভারি কর্মীর মাধ্যমে সরাসরি ডেলিভারি।', 1, 1, 1, 1, 1, 'zone', NULL, 2),
  ('local_delivery', 'Local Delivery (Area-Based)', 'স্থানীয় ডেলিভারি', 'in_house_rider', 'Local dispatch for nearby commercial printing areas once configured.', 'নির্ধারিত নিকটবর্তী এলাকার জন্য স্থানীয় ডেলিভারি সেবা।', 1, 1, 1, 1, 1, 'manual_quote', NULL, 3),
  ('courier', 'Nationwide Courier Delivery', 'দেশব্যাপী কুরিয়ার সার্ভিস', 'courier', 'Dispatched via owner-configured Bangladesh courier providers.', 'মালিক-নির্ধারিত বাংলাদেশের কুরিয়ার সার্ভিসের মাধ্যমে দেশব্যাপী ডেলিভারি।', 1, 1, 1, 1, 1, 'manual_quote', NULL, 4),
  ('third_party_logistics', 'Third-Party Logistics (3PL)', 'থার্ড-পার্টি লজিস্টিকস', 'courier', 'Contracted third-party logistics dispatch (requires rate quote).', 'চুক্তিবদ্ধ থার্ড-পার্টি লজিস্টিকস সেবা (দর যাচাই প্রয়োজন)।', 1, 0, 0, 1, 1, 'manual_quote', NULL, 5),
  ('customer_transport', 'Customer-Arranged Transportation', 'কাস্টমার নির্ধারিত পরিবহন', 'transport', 'Customer arranges pickup via preferred bus, truck, or courier representative.', 'কাস্টমারের নিজস্ব বাস, ট্রাক বা প্রতিনিধি মাধ্যমে সংগ্রহ।', 1, 1, 0, 1, 0, 'fixed', 0.00, 6),
  ('bulk_transport', 'Bulk Commercial Transportation', 'বাল্ক বাণিজ্যিক পরিবহন', 'transport', 'Freight or truck transport for heavy offset/packaging orders (quoted per shipment).', 'ভারী অফসেট ও প্যাকেজিং অর্ডারের জন্য ট্রাক বা বাণিজ্যিক পরিবহন (কোটেশন ভিত্তিক)।', 1, 1, 0, 1, 1, 'manual_quote', NULL, 7)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  sort_order = VALUES(sort_order);

-- 4. 11 Bilingual Delivery Failure / Exception Reasons
INSERT INTO delivery_failure_reasons (reason_code, name_en, name_bn, category, requires_reschedule, allows_return_initiation, is_customer_visible, is_active, sort_order) VALUES
  ('customer_unavailable', 'Customer Unavailable', 'গ্রাহক অনুপস্থিত', 'customer', 1, 1, 1, 1, 1),
  ('incorrect_address', 'Incorrect or Incomplete Address', 'ভুল বা অসম্পূর্ণ ঠিকানা', 'address', 1, 1, 1, 1, 2),
  ('customer_unreachable', 'Customer Unreachable (Phone)', 'গ্রাহকের সাথে ফোনে যোগাযোগ সম্ভব হয়নি', 'customer', 1, 1, 1, 1, 3),
  ('customer_refused', 'Customer Refused Delivery', 'গ্রাহক ডেলিভারি গ্রহণ করতে অস্বীকৃতি জানিয়েছেন', 'customer', 0, 1, 1, 1, 4),
  ('payment_issue', 'COD Payment Collection Issue', 'সিওডি পেমেন্ট সংগ্রহে সমস্যা', 'payment', 1, 1, 1, 1, 5),
  ('courier_delay', 'Courier Transit Delay', 'কুরিয়ার ট্রানজিটে বিলম্ব', 'courier', 1, 0, 1, 1, 6),
  ('package_damage', 'Package Damaged in Transit', 'পথে প্যাকেজ ক্ষতিগ্রস্ত', 'package', 0, 1, 1, 1, 7),
  ('missing_package', 'Missing Package / Parcel', 'প্যাকেজ নিখোঁজ', 'package', 0, 1, 1, 1, 8),
  ('service_area_unavailable', 'Service Area Unavailable', 'এলাকায় সেবা পাওয়া যায়নি', 'service_area', 0, 1, 1, 1, 9),
  ('transportation_issue', 'Transportation / Weather Disruption', 'পরিবহন বা আবহাওয়াজনিত সমস্যা', 'transport', 1, 0, 1, 1, 10),
  ('other', 'Other Approved Reason', 'অন্যান্য অনুমোদিত কারণ', 'other', 0, 1, 1, 1, 11)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  category = VALUES(category),
  sort_order = VALUES(sort_order);

-- 5. Illustrative Bangladesh Courier Provider Profiles (UNCONFIGURED, manual-only, NO fake credentials/rates/partnerships)
INSERT INTO courier_providers (
  provider_code, name_en, name_bn, integration_mode, credentials_status, auto_booking_enabled,
  webhook_enabled, webhook_secret_env_key, cod_supported, is_active, notes
) VALUES
  ('pathao', 'Pathao Courier', 'পাঠাও কুরিয়ার', 'manual', 'unconfigured', 0, 0, 'COURIER_WEBHOOK_SECRET_PATHAO', 1, 1, 'Manual booking ready. Official merchant API requires owner credentials before enabling automatic booking.'),
  ('steadfast', 'Steadfast Courier', 'স্টেডফাস্ট কুরিয়ার', 'manual', 'unconfigured', 0, 0, 'COURIER_WEBHOOK_SECRET_STEADFAST', 1, 1, 'Manual booking ready. Official merchant API requires owner credentials before enabling automatic booking.'),
  ('redx', 'REDX', 'রেডএক্স', 'manual', 'unconfigured', 0, 0, 'COURIER_WEBHOOK_SECRET_REDX', 1, 1, 'Manual booking ready. Official merchant API requires owner credentials before enabling automatic booking.'),
  ('paperfly', 'Paperfly', 'পেপারফ্লাই', 'manual', 'unconfigured', 0, 0, NULL, 1, 1, 'Manual booking ready. Configure actual rates and contract terms before checkout use.'),
  ('sundarban', 'Sundarban Courier Service', 'সুন্দরবন কুরিয়ার সার্ভিস', 'manual', 'unconfigured', 0, 0, NULL, 1, 1, 'Manual booking and branch receipt reference supported.'),
  ('sa_paribahan', 'SA Paribahan', 'এসএ পরিবহন', 'manual', 'unconfigured', 0, 0, NULL, 1, 1, 'Manual booking and parcel receipt reference supported.')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  notes = VALUES(notes);

-- 6. Phase 13 Accounting Event Mappings (reusing Phase 12 COA codes 1010, 1020, 1060, 1100, 5140)
INSERT IGNORE INTO accounting_event_mappings (
  event_key, module_key, name_en, name_bn,
  debit_account_id, credit_account_id, tax_account_id, clearing_account_id,
  is_auto_post_enabled, requires_policy_config, policy_setting_key, notes
)
SELECT 'cod_collected_courier', 'delivery_management', 'Verified COD Collected by Courier', 'কুরিয়ার কর্তৃক সিওডি সংগ্রহ যাচাই',
  cod.id, ar.id, NULL, fee.id, 1, 0, NULL, 'Dr 1060 COD Clearing / Cr 1100 Accounts Receivable'
FROM accounts cod JOIN accounts ar ON ar.account_code = '1100' JOIN accounts fee ON fee.account_code = '5140'
WHERE cod.account_code = '1060';

INSERT IGNORE INTO accounting_event_mappings (
  event_key, module_key, name_en, name_bn,
  debit_account_id, credit_account_id, tax_account_id, clearing_account_id,
  is_auto_post_enabled, requires_policy_config, policy_setting_key, notes
)
SELECT 'cod_collected_staff', 'delivery_management', 'Verified COD Collected by Delivery Staff', 'ডেলিভারি কর্মী কর্তৃক সিওডি সংগ্রহ যাচাই',
  cod.id, ar.id, NULL, cash.id, 1, 0, NULL, 'Dr 1060 Staff/COD Clearing / Cr 1100 Accounts Receivable'
FROM accounts cod JOIN accounts ar ON ar.account_code = '1100' JOIN accounts cash ON cash.account_code = '1010'
WHERE cod.account_code = '1060';

INSERT IGNORE INTO accounting_event_mappings (
  event_key, module_key, name_en, name_bn,
  debit_account_id, credit_account_id, tax_account_id, clearing_account_id,
  is_auto_post_enabled, requires_policy_config, policy_setting_key, notes
)
SELECT 'cod_staff_handover_posted', 'delivery_management', 'Delivery Staff COD Cash Handover', 'স্টাফ সিওডি ক্যাশ হ্যান্ডওভার',
  cash.id, cod.id, NULL, NULL, 1, 0, NULL, 'Dr Cash/Bank Payment Account / Cr 1060 COD Clearing'
FROM accounts cash JOIN accounts cod ON cod.account_code = '1060'
WHERE cash.account_code = '1010';

-- 7. Structural Document Sequences for Phase 13 (Asia/Dhaka year; CLP-PKG- reused from Phase 10, preserves custom prefixes)
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('shipment', 'CLP-SHP-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('dispatch', 'CLP-DSP-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_challan', 'CLP-DCH-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_manifest', 'CLP-MNF-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('proof_of_delivery', 'CLP-POD-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('cod_collection', 'CLP-COD-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('cod_handover', 'CLP-HND-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('cod_settlement', 'CLP-SET-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_return', 'CLP-RTN-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_incident', 'CLP-DIN-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6);

-- 8. Structural Delivery Policy Settings (honest unconfigured triggers for Phase 14 readiness)
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public) VALUES
  ('delivery', 'shipment_number_prefix', 'CLP-SHP-', 'string', 'Shipment document sequence prefix', 0),
  ('delivery', 'dispatch_number_prefix', 'CLP-DSP-', 'string', 'Dispatch note sequence prefix', 0),
  ('delivery', 'challan_number_prefix', 'CLP-DCH-', 'string', 'Delivery challan sequence prefix', 0),
  ('delivery', 'manifest_number_prefix', 'CLP-MNF-', 'string', 'Delivery manifest sequence prefix', 0),
  ('delivery', 'pod_number_prefix', 'CLP-POD-', 'string', 'Proof of delivery sequence prefix', 0),
  ('delivery', 'cod_collection_prefix', 'CLP-COD-', 'string', 'COD collection record prefix', 0),
  ('delivery', 'cod_handover_prefix', 'CLP-HND-', 'string', 'Staff COD handover prefix', 0),
  ('delivery', 'cod_settlement_prefix', 'CLP-SET-', 'string', 'Courier COD settlement prefix', 0),
  ('delivery', 'delivery_return_prefix', 'CLP-RTN-', 'string', 'Shipment return / RTO prefix', 0),
  ('delivery', 'delivery_incident_prefix', 'CLP-DIN-', 'string', 'Delivery incident prefix', 0),
  ('delivery', 'delivery_revenue_trigger', 'unconfigured', 'string', 'Revenue recognition trigger on fulfillment (unconfigured/dispatch/delivered/customer_pickup)', 0),
  ('delivery', 'delivery_cogs_trigger', 'unconfigured', 'string', 'COGS recognition trigger on fulfillment (unconfigured/dispatch/delivered)', 0),
  ('delivery', 'delivery_cod_enabled', 'true', 'boolean', 'Whether Cash on Delivery is enabled globally', 1),
  ('delivery', 'delivery_verification_code_enabled', 'false', 'boolean', 'Optional single-use delivery/pickup verification code (manual fallback always available)', 0),
  ('delivery', 'delivery_volumetric_divisor', '', 'string', 'Optional global volumetric weight divisor (cm3/kg). Blank means courier-specific only.', 0),
  ('delivery', 'delivery_pickup_location', 'Laksam Bypass, Cumilla, Bangladesh (Phone: 01575820538)', 'string', 'Official customer pickup location', 1)
ON DUPLICATE KEY UPDATE
  setting_group = VALUES(setting_group),
  description = VALUES(description);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0014', '0014_phase13_delivery_permissions.sql', '6c5c9c4e4b73eb9fae84c1e1e442248407e9be0b5bfec303db46f91636473869', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0015_phase14_permissions_and_defaults.sql (SHA-256: 8f4f1377a0e771d49c9f42e4ddb45ce193486015e1514f96146bc43fad02978e)
-- 0015_phase14_permissions_and_defaults.sql
-- Phase 14 Structural Baseline Seeder: Granular Permissions, Role Grants,
-- Notification Event Registry across all 18 modules, Bilingual Default Templates,
-- Unconfigured Provider Profiles, Typed Settings Definitions, Integration Metadata & Feature Flags.
-- ZERO synthetic notifications, deliveries, queue items, reports, backups, or health check logs.

-- ============================================================================
-- 1. Granular Phase 14 Permissions (preserving existing 223 permissions)
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Notification Management
  ('notifications.manage_templates', 'notification_management', 'Manage Notification Templates', 'নোটিফিকেশন টেমপ্লেট পরিচালনা', 'Edit bilingual notification templates and view version history'),
  ('notifications.manage_events', 'notification_management', 'Configure Notification Events', 'নোটিফিকেশন ইভেন্ট কনফিগারেশন', 'Toggle event triggers, recipient roles, and channel routing'),
  ('notifications.manage_providers', 'notification_management', 'Manage Email/SMS/WhatsApp Providers', 'ইমেইল/এসএমএস/হোয়াটসঅ্যাপ প্রোভাইডার', 'Configure SMTP and messaging provider credentials and run tests'),
  ('notifications.process_queue', 'notification_management', 'Process & Retry Notification Queue', 'নোটিফিকেশন কিউ প্রসেস ও রিট্রাই', 'Manually trigger bounded queue processing and retry failed messages'),
  ('notifications.view_logs', 'notification_management', 'View Notification Delivery Logs', 'ডেলিভারি লগ দেখা', 'Inspect queue attempts, delivery logs, and provider error categories'),
  ('notifications.manage_preferences', 'notification_management', 'Manage Notification Preferences', 'নোটিফিকেশন পছন্দ পরিচালনা', 'Manage user/organization notification routing preferences'),
  -- Centralized Reporting
  ('reports.view_executive', 'reports', 'View Executive Overview Reports', 'এক্সিকিউটিভ ওভারভিউ রিপোর্ট', 'Access cross-module executive summaries and KPI trends'),
  ('reports.view_sales', 'reports', 'View Sales & Order Reports', 'বিক্রয় ও অর্ডার রিপোর্ট', 'View sales, orders, quotations, and coupon reports'),
  ('reports.view_customers', 'reports', 'View Customer & CRM Reports', 'কাস্টমার ও সিআরএম রিপোর্ট', 'View customer growth, groups, inquiries, and follow-up reports'),
  ('reports.view_production', 'reports', 'View Production & QC Reports', 'প্রোডাকশন ও কিউসি রিপোর্ট', 'View job cards, stage timing, QC defects, and wastage reports'),
  ('reports.view_inventory', 'reports', 'View Inventory & Purchase Reports', 'ইনভেন্টরি ও ক্রয় রিপোর্ট', 'View stock levels, movements, valuation, supplier, and PO reports'),
  ('reports.view_delivery', 'reports', 'View Delivery & COD Reports', 'ডেলিভারি ও সিওডি রিপোর্ট', 'View shipment, courier, return, and COD settlement reports'),
  ('reports.manage_saved', 'reports', 'Manage Saved Reports', 'সংরক্ষিত রিপোর্ট পরিচালনা', 'Create, update, share, and delete saved report configurations'),
  ('reports.view_exports', 'reports', 'View Report Export History', 'এক্সপোর্ট ইতিহাস দেখা', 'Inspect report export audit logs and metadata'),
  -- Business Settings & System Configuration
  ('settings.manage_business', 'system_settings', 'Manage Business Profile & Branding', 'ব্যবসায়িক প্রোফাইল ও ব্র্যান্ডিং', 'Edit business profile, contact details, logos, and brand theme'),
  ('settings.manage_content', 'system_settings', 'Manage Public Content & Policies', 'পাবলিক কনটেন্ট ও নীতিমালা', 'Edit bilingual storefront content, SEO, social links, and policy versions'),
  ('settings.manage_localization', 'system_settings', 'Manage Localization, Currency & Tax', 'ভাষা, মুদ্রা ও কর সেটিংস', 'Configure language, timezone, currency formatting, and tax settings'),
  ('settings.manage_documents', 'system_settings', 'Manage Invoice Templates & Numbering', 'ইনভয়েস টেমপ্লেট ও নাম্বারিং', 'Configure invoice/document settings and safe document number prefixes'),
  ('settings.manage_security', 'system_settings', 'Manage Security Policies', 'নিরাপত্তা নীতিমালা পরিচালনা', 'Update security policies within enforced minimum safeguards'),
  ('settings.manage_integrations', 'system_settings', 'Manage Integrations Center', 'ইন্টিগ্রেশন সেন্টার পরিচালনা', 'View and update external integration status and metadata'),
  ('settings.manage_features', 'system_settings', 'Manage Feature Flags', 'ফিচার ফ্ল্যাগ পরিচালনা', 'Enable or disable approved runtime feature flags'),
  ('settings.view_health', 'system_settings', 'View System Health & Info', 'সিস্টেম হেলথ ও তথ্য দেখা', 'Inspect live runtime, database readiness, and system diagnostics'),
  ('settings.manage_storage', 'system_settings', 'Manage Storage & Retention Cleanup', 'স্টোরেজ ও ক্লিনআপ পরিচালনা', 'Inspect storage metrics and run dry-run/approved temp file cleanup'),
  ('settings.manage_backups', 'system_settings', 'Manage Backup Guidance & History', 'ব্যাকআপ নির্দেশিকা ও ইতিহাস', 'Record manual backup notes and export sanitized configuration backups'),
  ('settings.manage_maintenance', 'system_settings', 'Control Maintenance Mode', 'রক্ষণাবেক্ষণ মোড নিয়ন্ত্রণ', 'Enable or disable controlled maintenance mode with safe staff recovery'),
  ('settings.view_history', 'system_settings', 'View Settings Change History', 'সেটিংস পরিবর্তনের ইতিহাস', 'Inspect masked settings change versions and audit trail')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Least-privilege Role Grants across existing 11 roles
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.module_key IN ('notification_management', 'reports', 'system_settings');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN (
    'notifications.view', 'notifications.manage', 'notifications.manage_templates',
    'notifications.manage_events', 'notifications.process_queue', 'notifications.view_logs',
    'notifications.manage_preferences',
    'reports.view_executive', 'reports.view_sales', 'reports.view_customers',
    'reports.view_production', 'reports.view_inventory', 'reports.view_delivery',
    'reports.manage_saved', 'reports.view_exports', 'reports.export',
    'reports.view_operational', 'reports.view_financial',
    'settings.view', 'settings.manage_business', 'settings.manage_content',
    'settings.manage_localization', 'settings.manage_documents', 'settings.manage_features',
    'settings.view_health', 'settings.manage_storage', 'settings.view_history',
    'settings.manage_backups', 'settings.manage_integrations'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'notifications.view', 'notifications.view_logs',
    'reports.view_executive', 'reports.view_sales', 'reports.view_customers',
    'reports.view_production', 'reports.view_inventory', 'reports.view_delivery',
    'reports.manage_saved', 'reports.view_exports', 'reports.export',
    'settings.view', 'settings.view_health'
  );

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'sales_executive'
  AND p.permission_key IN ('reports.view_sales', 'reports.view_customers', 'reports.manage_saved');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'production_manager'
  AND p.permission_key IN ('reports.view_production', 'reports.manage_saved');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'inventory_manager'
  AND p.permission_key IN ('reports.view_inventory', 'reports.manage_saved');

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'accountant'
  AND p.permission_key IN ('reports.view_executive', 'reports.view_sales', 'reports.view_delivery', 'reports.view_exports', 'reports.manage_saved');

-- ============================================================================
-- 2. Notification Event Registry across all 18 approved modules
-- ============================================================================
INSERT INTO notification_events (
  event_key, module_key, category, name_en, name_bn, description_en,
  default_priority, security_mandatory, in_app_enabled, email_enabled, sms_enabled, whatsapp_enabled,
  recipient_roles_json, allowed_variables_json, is_active
) VALUES
  ('security.password_changed', 'authentication', 'security', 'Password Changed Alert', 'পাসওয়ার্ড পরিবর্তন সতর্কতা', 'Triggered whenever an account password is changed or reset.', 'critical', 1, 1, 1, 0, 0, '["super_admin","admin"]', '["userName","changedAt","ipAddress","appUrl"]', 1),
  ('security.login_locked', 'authentication', 'security', 'Account Lockout Warning', 'অ্যাকাউন্ট লক সতর্কতা', 'Triggered after repeated failed sign-in attempts lock an account.', 'critical', 1, 1, 1, 0, 0, '["super_admin","admin"]', '["userName","lockMinutes","appUrl"]', 1),
  ('user.staff_invited', 'user_management', 'account', 'Staff Account Invitation', 'স্টাফ অ্যাকাউন্ট আমন্ত্রণ', 'Sent when an administrator invites a new staff member.', 'high', 1, 1, 1, 0, 0, '["super_admin","admin"]', '["userName","roleName","setupUrl"]', 1),
  ('customer.created', 'customer_management', 'account', 'New Customer Registered', 'নতুন কাস্টমার নিবন্ধন', 'Notifies sales team when a new customer profile is created.', 'normal', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["customerName","customerCode","phone"]', 1),
  ('customer.issue_opened', 'customer_management', 'system', 'Service Issue Opened', 'সার্ভিস সমস্যা নথিভুক্ত', 'Alerts CRM staff when a customer service issue is raised.', 'high', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["ticketNumber","customerName","subject"]', 1),
  ('product.published', 'product_management', 'system', 'Product Published', 'পণ্য প্রকাশিত হয়েছে', 'Notifies catalog and sales teams when a product goes live.', 'low', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["productName","sku","categoryName"]', 1),
  ('pricing.rule_published', 'pricing_engine', 'system', 'Pricing Rule Published', 'প্রাইসিং নিয়ম প্রকাশিত', 'Alerts managers when a new pricing rule version is published.', 'normal', 0, 1, 0, 0, 0, '["super_admin","admin","manager"]', '["ruleName","versionNumber","actorName"]', 1),
  ('cart.quote_requested', 'shopping_cart', 'quotation', 'Cart Converted to Quote Request', 'কার্ট থেকে কোটেশন অনুরোধ', 'Triggered when a customer submits a quote request from cart.', 'normal', 0, 1, 0, 0, 0, '["admin","manager","sales_executive"]', '["quoteNumber","customerName","itemCount"]', 1),
  ('order.placed', 'ecommerce_orders', 'order', 'Order Placed', 'নতুন অর্ডার সম্পন্ন', 'Confirms a newly placed printing order to customer and sales team.', 'high', 0, 1, 1, 0, 0, '["admin","manager","sales_executive"]', '["orderNumber","customerName","totalAmount","statusLabel","trackUrl"]', 1),
  ('order.status_changed', 'ecommerce_orders', 'order', 'Order Status Updated', 'অর্ডারের অবস্থা পরিবর্তিত', 'Updates customer when an order progresses through workflow stages.', 'normal', 0, 1, 1, 0, 0, '["sales_executive"]', '["orderNumber","customerName","previousStatus","statusLabel","trackUrl"]', 1),
  ('quotation.sent', 'ecommerce_orders', 'quotation', 'Quotation Sent to Customer', 'কোটেশন পাঠানো হয়েছে', 'Notifies customer when a formal quotation is ready for review.', 'high', 0, 1, 1, 0, 0, '["sales_executive"]', '["quoteNumber","customerName","totalAmount","validUntil","appUrl"]', 1),
  ('artwork.proof_ready', 'artwork_management', 'artwork', 'Artwork Proof Ready for Approval', 'আর্টওয়ার্ক প্রুফ অনুমোদনের জন্য প্রস্তুত', 'Alerts customer to review and approve uploaded print proof.', 'high', 0, 1, 1, 0, 0, '["designer"]', '["artworkNumber","orderNumber","customerName","versionNumber","appUrl"]', 1),
  ('artwork.revision_requested', 'artwork_management', 'artwork', 'Artwork Revision Requested', 'আর্টওয়ার্ক সংশোধনের অনুরোধ', 'Notifies assigned designer when customer requests changes.', 'high', 0, 1, 0, 0, 0, '["designer","admin"]', '["artworkNumber","orderNumber","customerName","notes"]', 1),
  ('payment.verified', 'payment_management', 'payment', 'Payment Verified', 'পেমেন্ট যাচাই সম্পন্ন', 'Confirms verified payment receipt to customer and accountant.', 'high', 0, 1, 1, 0, 0, '["accountant","admin"]', '["paymentNumber","orderNumber","amount","methodName","receiptUrl"]', 1),
  ('payment.failed', 'payment_management', 'payment', 'Payment Verification Rejected', 'পেমেন্ট যাচাই বাতিল', 'Notifies customer when a submitted payment requires attention.', 'high', 0, 1, 1, 0, 0, '["accountant","sales_executive"]', '["paymentNumber","orderNumber","reason","appUrl"]', 1),
  ('production.job_started', 'production_management', 'production', 'Production Job Started', 'প্রোডাকশন কাজ শুরু হয়েছে', 'Updates operations and customer when printing begins.', 'normal', 0, 1, 0, 0, 0, '["production_manager","sales_executive"]', '["jobNumber","orderNumber","stageLabel"]', 1),
  ('production.qc_failed', 'production_management', 'production', 'QC Inspection Hold / Rework', 'কিউসি হোল্ড / রিওয়ার্ক প্রয়োজন', 'Alerts production manager when a QC check fails.', 'high', 0, 1, 0, 0, 0, '["production_manager","admin"]', '["jobNumber","qcNumber","defectSummary"]', 1),
  ('inventory.low_stock', 'inventory_management', 'inventory', 'Low Stock Threshold Alert', 'কম স্টক সতর্কতা', 'Alerts inventory team when stock falls below reorder level.', 'high', 0, 1, 0, 0, 0, '["inventory_manager","manager","admin"]', '["itemCode","itemName","availableQty","reorderLevel","warehouseName"]', 1),
  ('supplier.registered', 'supplier_management', 'purchase', 'Supplier Added', 'নতুন সাপ্লায়ার যুক্ত হয়েছে', 'Notifies procurement team when a supplier profile is added.', 'low', 0, 1, 0, 0, 0, '["inventory_manager","manager"]', '["supplierCode","supplierName"]', 1),
  ('purchase.po_approved', 'purchase_management', 'purchase', 'Purchase Order Approved', 'ক্রয়াদেশ অনুমোদিত', 'Alerts procurement and warehouse team when PO is approved.', 'normal', 0, 1, 0, 0, 0, '["inventory_manager","accountant","manager"]', '["poNumber","supplierName","totalAmount"]', 1),
  ('accounting.period_locked', 'accounting', 'accounting', 'Accounting Period Closed', 'হিসাবকাল বন্ধ করা হয়েছে', 'Alerts finance admins when a fiscal period is closed.', 'high', 0, 1, 0, 0, 0, '["super_admin","admin","accountant"]', '["periodName","closedBy","closedAt"]', 1),
  ('delivery.dispatched', 'delivery_management', 'delivery', 'Shipment Dispatched', 'শিপমেন্ট পাঠানো হয়েছে', 'Notifies customer with tracking code when parcel is dispatched.', 'high', 0, 1, 1, 0, 0, '["delivery_staff","sales_executive"]', '["shipmentNumber","orderNumber","trackingCode","courierName","trackUrl"]', 1),
  ('delivery.delivered', 'delivery_management', 'delivery', 'Order Delivered', 'অর্ডার ডেলিভারি সম্পন্ন', 'Confirms delivery completion and proof of delivery recorded.', 'normal', 0, 1, 1, 0, 0, '["sales_executive","accountant"]', '["shipmentNumber","orderNumber","deliveredAt","trackUrl"]', 1),
  ('delivery.failed_attempt', 'delivery_management', 'delivery', 'Delivery Attempt Failed', 'ডেলিভারি চেষ্টা ব্যর্থ', 'Alerts customer and logistics team about an unsuccessful delivery attempt.', 'high', 0, 1, 1, 0, 0, '["manager","delivery_staff","sales_executive"]', '["shipmentNumber","orderNumber","reasonLabel","nextAction"]', 1),
  ('delivery.cod_discrepancy', 'delivery_management', 'delivery', 'COD Settlement Variance Alert', 'সিওডি সেটেলমেন্ট গরমিল সতর্কতা', 'Alerts accountant when courier/staff COD handover has a shortfall.', 'high', 0, 1, 0, 0, 0, '["accountant","manager","admin"]', '["referenceCode","expectedAmount","actualAmount","varianceAmount"]', 1),
  ('notification.queue_failure', 'notification_management', 'system', 'Notification Queue Delivery Failure', 'নোটিফিকেশন ডেলিভারি ব্যর্থ', 'Notifies admins when queued messages exceed retry attempts.', 'high', 0, 1, 0, 0, 0, '["super_admin","admin"]', '["channel","failedCount","lastError"]', 1),
  ('reports.export_completed', 'reports', 'system', 'Report Export Recorded', 'রিপোর্ট এক্সপোর্ট সম্পন্ন', 'Audits completion of a scheduled or large report export.', 'low', 0, 1, 0, 0, 0, '["admin"]', '["reportKey","exportFormat","rowCount"]', 1),
  ('system.maintenance_changed', 'system_settings', 'security', 'Maintenance Mode Changed', 'রক্ষণাবেক্ষণ মোড পরিবর্তিত', 'Mandatory alert when maintenance mode is toggled.', 'critical', 1, 1, 0, 0, 0, '["super_admin","admin"]', '["stateLabel","changedBy","message"]', 1)
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  category = VALUES(category),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  default_priority = VALUES(default_priority),
  security_mandatory = VALUES(security_mandatory),
  recipient_roles_json = VALUES(recipient_roles_json),
  allowed_variables_json = VALUES(allowed_variables_json);

-- ============================================================================
-- 3. Default Bilingual Notification Templates (Safe Mustache Placeholders)
-- ============================================================================
INSERT INTO notification_templates (
  template_key, channel, module_key, title_en, title_bn, subject_en, subject_bn,
  body_en, body_bn, variables_json, is_active, is_system_locked
) VALUES
  ('security.password_changed', 'email', 'authentication', 'Password Changed', 'পাসওয়ার্ড পরিবর্তিত হয়েছে', 'ColorLab Printers — Password Changed', 'কালারল্যাব প্রিন্টার্স — পাসওয়ার্ড পরিবর্তিত হয়েছে',
   'Hello {{userName}}, your account password was changed on {{changedAt}}. If you did not make this change, please contact ColorLab Printers immediately.',
   'প্রিয় {{userName}}, আপনার অ্যাকাউন্টের পাসওয়ার্ড {{changedAt}} সময়ে পরিবর্তন করা হয়েছে। আপনি এটি না করলে অবিলম্বে আমাদের সাথে যোগাযোগ করুন।',
   '["userName","changedAt","ipAddress","appUrl"]', 1, 1),
  ('order.placed', 'email', 'ecommerce_orders', 'Order Confirmation', 'অর্ডার নিশ্চিতকরণ', 'Order {{orderNumber}} Confirmed — ColorLab Printers', 'অর্ডার {{orderNumber}} নিশ্চিত — কালারল্যাব প্রিন্টার্স',
   'Hello {{customerName}}, thank you for ordering with ColorLab Printers. Your order {{orderNumber}} (Total: ৳{{totalAmount}}) has been received with status {{statusLabel}}.',
   'প্রিয় {{customerName}}, কালারল্যাব প্রিন্টার্সে অর্ডার করার জন্য ধন্যবাদ। আপনার অর্ডার {{orderNumber}} (মোট: ৳{{totalAmount}}) গৃহীত হয়েছে। বর্তমান অবস্থা: {{statusLabel}}।',
   '["orderNumber","customerName","totalAmount","statusLabel","trackUrl"]', 1, 0),
  ('order.placed', 'in_app', 'ecommerce_orders', 'New Order {{orderNumber}}', 'নতুন অর্ডার {{orderNumber}}', NULL, NULL,
   'Order {{orderNumber}} for {{customerName}} (৳{{totalAmount}}) is now {{statusLabel}}.',
   '{{customerName}}-এর অর্ডার {{orderNumber}} (৳{{totalAmount}}) বর্তমানে {{statusLabel}} অবস্থায় রয়েছে।',
   '["orderNumber","customerName","totalAmount","statusLabel","trackUrl"]', 1, 0),
  ('order.status_changed', 'email', 'ecommerce_orders', 'Order Status Update', 'অর্ডারের অবস্থা আপডেট', 'Order {{orderNumber}} is now {{statusLabel}}', 'অর্ডার {{orderNumber}} এখন {{statusLabel}}',
   'Hello {{customerName}}, your order {{orderNumber}} status has been updated to {{statusLabel}}. Track your order online anytime.',
   'প্রিয় {{customerName}}, আপনার অর্ডার {{orderNumber}}-এর অবস্থা পরিবর্তিত হয়ে {{statusLabel}} হয়েছে।',
   '["orderNumber","customerName","previousStatus","statusLabel","trackUrl"]', 1, 0),
  ('quotation.sent', 'email', 'ecommerce_orders', 'Quotation Ready', 'কোটেশন প্রস্তুত', 'Quotation {{quoteNumber}} — ColorLab Printers', 'কোটেশন {{quoteNumber}} — কালারল্যাব প্রিন্টার্স',
   'Hello {{customerName}}, your custom quotation {{quoteNumber}} totaling ৳{{totalAmount}} is ready for review. Valid until: {{validUntil}}.',
   'প্রিয় {{customerName}}, আপনার কাস্টম কোটেশন {{quoteNumber}} (মোট: ৳{{totalAmount}}) প্রস্তুত। মেয়াদ: {{validUntil}}।',
   '["quoteNumber","customerName","totalAmount","validUntil","appUrl"]', 1, 0),
  ('artwork.proof_ready', 'email', 'artwork_management', 'Artwork Proof Ready', 'আর্টওয়ার্ক প্রুফ প্রস্তুত', 'Proof Ready for Order {{orderNumber}}', 'অর্ডার {{orderNumber}}-এর প্রুফ প্রস্তুত',
   'Hello {{customerName}}, artwork proof {{artworkNumber}} (v{{versionNumber}}) for order {{orderNumber}} is ready for your approval.',
   'প্রিয় {{customerName}}, অর্ডার {{orderNumber}}-এর আর্টওয়ার্ক প্রুফ {{artworkNumber}} (ভার্সন {{versionNumber}}) আপনার অনুমোদনের জন্য প্রস্তুত।',
   '["artworkNumber","orderNumber","customerName","versionNumber","appUrl"]', 1, 0),
  ('payment.verified', 'email', 'payment_management', 'Payment Verified', 'পেমেন্ট যাচাইকৃত', 'Payment {{paymentNumber}} Verified — ColorLab Printers', 'পেমেন্ট {{paymentNumber}} যাচাই সম্পন্ন — কালারল্যাব প্রিন্টার্স',
   'Hello, payment {{paymentNumber}} of ৳{{amount}} via {{methodName}} for order {{orderNumber}} has been verified.',
   'অর্ডার {{orderNumber}}-এর জন্য {{methodName}} মাধ্যমে প্রাপ্ত ৳{{amount}} পেমেন্ট ({{paymentNumber}}) যাচাই সম্পন্ন হয়েছে।',
   '["paymentNumber","orderNumber","amount","methodName","receiptUrl"]', 1, 0),
  ('inventory.low_stock', 'in_app', 'inventory_management', 'Low Stock: {{itemName}}', 'কম স্টক: {{itemName}}', NULL, NULL,
   'Item {{itemCode}} ({{itemName}}) in {{warehouseName}} is at {{availableQty}}, below reorder level {{reorderLevel}}.',
   '{{warehouseName}}-এ {{itemCode}} ({{itemName}})-এর মজুত {{availableQty}}, যা রি-অর্ডার লেভেল {{reorderLevel}}-এর নিচে।',
   '["itemCode","itemName","availableQty","reorderLevel","warehouseName"]', 1, 0),
  ('delivery.dispatched', 'email', 'delivery_management', 'Shipment Dispatched', 'শিপমেন্ট পাঠানো হয়েছে', 'Order {{orderNumber}} Dispatched — Tracking {{trackingCode}}', 'অর্ডার {{orderNumber}} ডিসপ্যাচ হয়েছে — ট্র্যাকিং {{trackingCode}}',
   'Your shipment {{shipmentNumber}} for order {{orderNumber}} has been dispatched via {{courierName}}. Tracking code: {{trackingCode}}.',
   'অর্ডার {{orderNumber}}-এর শিপমেন্ট {{shipmentNumber}} {{courierName}}-এর মাধ্যমে পাঠানো হয়েছে। ট্র্যাকিং কোড: {{trackingCode}}।',
   '["shipmentNumber","orderNumber","trackingCode","courierName","trackUrl"]', 1, 0),
  ('delivery.delivered', 'email', 'delivery_management', 'Delivery Completed', 'ডেলিভারি সম্পন্ন', 'Order {{orderNumber}} Delivered — ColorLab Printers', 'অর্ডার {{orderNumber}} ডেলিভারি সম্পন্ন — কালারল্যাব প্রিন্টার্স',
   'Shipment {{shipmentNumber}} for order {{orderNumber}} has been delivered on {{deliveredAt}}. Thank you for printing with ColorLab Printers.',
   'অর্ডার {{orderNumber}}-এর শিপমেন্ট {{shipmentNumber}} {{deliveredAt}} তারিখে ডেলিভারি সম্পন্ন হয়েছে। কালারল্যাব প্রিন্টার্সের সাথে থাকার জন্য ধন্যবাদ।',
   '["shipmentNumber","orderNumber","deliveredAt","trackUrl"]', 1, 0),
  ('delivery.failed_attempt', 'in_app', 'delivery_management', 'Failed Delivery: {{shipmentNumber}}', 'ডেলিভারি ব্যর্থ: {{shipmentNumber}}', NULL, NULL,
   'Delivery attempt for {{shipmentNumber}} (Order {{orderNumber}}) failed: {{reasonLabel}}. Next action: {{nextAction}}.',
   'শিপমেন্ট {{shipmentNumber}} (অর্ডার {{orderNumber}})-এর ডেলিভারি চেষ্টা ব্যর্থ হয়েছে: {{reasonLabel}}। পরবর্তী পদক্ষেপ: {{nextAction}}।',
   '["shipmentNumber","orderNumber","reasonLabel","nextAction"]', 1, 0),
  ('system.maintenance_changed', 'in_app', 'system_settings', 'Maintenance Mode: {{stateLabel}}', 'রক্ষণাবেক্ষণ মোড: {{stateLabel}}', NULL, NULL,
   'System maintenance mode was set to {{stateLabel}} by {{changedBy}}. Note: {{message}}',
   '{{changedBy}} কর্তৃক রক্ষণাবেক্ষণ মোড {{stateLabel}} করা হয়েছে। বার্তা: {{message}}',
   '["stateLabel","changedBy","message"]', 1, 1)
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  title_en = VALUES(title_en),
  title_bn = VALUES(title_bn),
  variables_json = VALUES(variables_json);

-- ============================================================================
-- 4. Honest Unconfigured Provider Profiles (ZERO fake credentials)
-- ============================================================================
INSERT INTO notification_provider_configs (
  channel, provider_code, display_name, is_enabled, is_active, config_json, credentials_status, last_test_status
) VALUES
  ('email', 'smtp_custom', 'Custom SMTP (Nodemailer)', 0, 1, '{"port":465,"secure":true,"fromName":"ColorLab Printers","connectionTimeoutMs":8000}', 'unconfigured', 'untested'),
  ('sms', 'sms_bd_generic', 'SMS Gateway (Unconfigured)', 0, 0, '{"note":"Configure an official Bangladesh SMS provider API URL, sender ID, and key before enabling."}', 'unconfigured', 'untested'),
  ('whatsapp', 'whatsapp_cloud_api', 'WhatsApp Business Cloud API (Unconfigured)', 0, 0, '{"fallbackMode":"manual_link","contactNumber":"8801575820538"}', 'unconfigured', 'untested')
ON DUPLICATE KEY UPDATE
  display_name = VALUES(display_name);

-- ============================================================================
-- 5. Typed Settings Registry Definitions (Precedence: env > installer > db > default)
-- ============================================================================
INSERT INTO settings_definitions (
  setting_key, setting_group, value_type, default_value, validation_json,
  label_en, label_bn, description_en, description_bn,
  is_public, is_secret, is_env_overridable, env_var_name, requires_reauth, sort_order
) VALUES
  -- Business Profile
  ('business_name', 'business', 'string', 'ColorLab Printers', '{"min":2,"max":120}', 'Business Name (EN)', 'প্রতিষ্ঠানের নাম (ইংরেজি)', 'Official commercial display name.', 'অফিশিয়াল ব্যবসায়িক নাম।', 1, 0, 0, NULL, 0, 10),
  ('business_name_bn', 'business', 'string', 'কালারল্যাব প্রিন্টার্স', '{"min":2,"max":120}', 'Business Name (BN)', 'প্রতিষ্ঠানের নাম (বাংলা)', 'Official Bengali display name.', 'অফিশিয়াল বাংলা নাম।', 1, 0, 0, NULL, 0, 11),
  ('business_tagline_en', 'business', 'string', 'Commercial Offset, Digital & Packaging Printing', '{"max":200}', 'Tagline (EN)', 'ট্যাগলাইন (ইংরেজি)', 'Shown in storefront header/footer and documents.', 'ওয়েবসাইট ও ডকুমেন্টে প্রদর্শিত ট্যাগলাইন।', 1, 0, 0, NULL, 0, 12),
  ('business_tagline_bn', 'business', 'string', 'বাণিজ্যিক অফসেট, ডিজিটাল ও প্যাকেজিং প্রিন্টিং', '{"max":200}', 'Tagline (BN)', 'ট্যাগলাইন (বাংলা)', 'Bengali subtitle for storefront and documents.', 'ওয়েবসাইট ও ডকুমেন্টের বাংলা উপশিরোনাম।', 1, 0, 0, NULL, 0, 13),
  ('business_address', 'business', 'string', 'Laksam Bypass, Cumilla, Bangladesh', '{"min":4,"max":250}', 'Business Address (EN)', 'ঠিকানা (ইংরেজি)', 'Physical press house address.', 'প্রেস হাউসের ঠিকানা।', 1, 0, 0, NULL, 0, 14),
  ('business_address_bn', 'business', 'string', 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ', '{"min":4,"max":250}', 'Business Address (BN)', 'ঠিকানা (বাংলা)', 'Physical press house address in Bengali.', 'বাংলা ঠিকানা।', 1, 0, 0, NULL, 0, 15),
  ('business_phone', 'business', 'string', '01575820538', '{"min":6,"max":30}', 'Primary Phone', 'প্রাথমিক ফোন নম্বর', 'Public customer support telephone number.', 'কাস্টমার সাপোর্ট ফোন নম্বর।', 1, 0, 0, NULL, 0, 16),
  ('business_email', 'business', 'string', '', '{"max":191}', 'Public Contact Email', 'যোগাযোগের ইমেইল', 'Leave blank until an official mailbox is verified.', 'অফিশিয়াল ইমেইল যাচাই না হওয়া পর্যন্ত ফাঁকা রাখুন।', 1, 0, 0, NULL, 0, 17),
  ('business_website', 'business', 'string', 'https://colorlabprinters.com', '{"max":200}', 'Official Website URL', 'অফিশিয়াল ওয়েবসাইট', 'Public canonical website URL.', 'মূল ওয়েবসাইট ঠিকানা।', 1, 0, 0, 'APP_URL', 0, 18),
  ('business_hours_en', 'business', 'string', 'Saturday–Thursday, 9:00 AM–9:00 PM (Asia/Dhaka)', '{"max":200}', 'Opening Hours (EN)', 'কর্মঘণ্টা (ইংরেজি)', 'Displayed on contact page and footer.', 'যোগাযোগ পেজ ও ফুটারে প্রদর্শিত।', 1, 0, 0, NULL, 0, 19),
  ('business_hours_bn', 'business', 'string', 'শনিবার–বৃহস্পতিবার, সকাল ৯:০০ – রাত ৯:০০', '{"max":200}', 'Opening Hours (BN)', 'কর্মঘণ্টা (বাংলা)', 'Bengali opening hours summary.', 'বাংলায় কর্মঘণ্টা।', 1, 0, 0, NULL, 0, 20),
  -- Branding
  ('brand_primary_color', 'branding', 'string', '#142B4A', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Primary Brand Color', 'প্রাথমিক ব্র্যান্ড রঙ', 'Default Deep Navy #142B4A.', 'ডিফল্ট ডিপ নেভি #142B4A।', 1, 0, 0, NULL, 0, 30),
  ('brand_accent_color', 'branding', 'string', '#F28C28', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Accent Brand Color', 'অ্যাকসেন্ট ব্র্যান্ড রঙ', 'Default Print Orange #F28C28.', 'ডিফল্ট প্রিন্ট অরেঞ্জ #F28C28।', 1, 0, 0, NULL, 0, 31),
  ('brand_bg_color', 'branding', 'string', '#F7F8FA', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Background Color', 'ব্যাকগ্রাউন্ড রঙ', 'Default soft off-white #F7F8FA.', 'ডিফল্ট ব্যাকগ্রাউন্ড #F7F8FA।', 1, 0, 0, NULL, 0, 32),
  ('brand_surface_color', 'branding', 'string', '#FFFFFF', '{"pattern":"^#[0-9A-Fa-f]{6}$"}', 'Surface Color', 'সারফেস রঙ', 'Default card surface #FFFFFF.', 'ডিফল্ট কার্ড সারফেস #FFFFFF।', 1, 0, 0, NULL, 0, 33),
  ('brand_logo_url', 'branding', 'string', '', '{"max":300}', 'Primary Logo Path', 'প্রাথমিক লোগো পাথ', 'Uploaded logo image served from /api/v1/public/branding.', 'আপলোডকৃত লোগো পাথ।', 1, 0, 0, NULL, 0, 34),
  ('brand_favicon_url', 'branding', 'string', '', '{"max":300}', 'Favicon Path', 'ফেভিকন পাথ', 'Uploaded favicon image.', 'আপলোডকৃত ফেভিকন।', 1, 0, 0, NULL, 0, 35),
  -- Website & SEO & Social
  ('website_title', 'website', 'string', 'ColorLab Printers', '{"min":2,"max":120}', 'Website Title', 'ওয়েবসাইট শিরোনাম', 'Default browser tab title.', 'ব্রাউজার ট্যাব শিরোনাম।', 1, 0, 0, NULL, 0, 40),
  ('seo_meta_description_en', 'seo', 'string', 'Commercial offset, digital, wide-format, packaging, and publication printing in Cumilla, Bangladesh.', '{"max":320}', 'Meta Description (EN)', 'মেটা বিবরণ (ইংরেজি)', 'Default search engine description.', 'ডিফল্ট এসইও বিবরণ।', 1, 0, 0, NULL, 0, 50),
  ('seo_meta_description_bn', 'seo', 'string', 'কুমিল্লা, বাংলাদেশে বাণিজ্যিক অফসেট, ডিজিটাল, প্যাকেজিং ও পাবলিকেশন প্রিন্টিং।', '{"max":320}', 'Meta Description (BN)', 'মেটা বিবরণ (বাংলা)', 'Default Bengali SEO description.', 'ডিফল্ট বাংলা এসইও বিবরণ।', 1, 0, 0, NULL, 0, 51),
  ('social_facebook_url', 'seo', 'string', '', '{"max":250}', 'Facebook Page URL', 'ফেসবুক পেজ লিংক', 'Only https:// URLs allowed; hidden if blank.', 'কেবল https:// লিংক; ফাঁকা থাকলে লুকানো থাকে।', 1, 0, 0, NULL, 0, 52),
  ('social_whatsapp_number', 'seo', 'string', '8801575820538', '{"max":24}', 'WhatsApp Contact Number', 'হোয়াটসঅ্যাপ নম্বর', 'Used for direct manual WhatsApp contact links.', 'সরাসরি হোয়াটসঅ্যাপ যোগাযোগের নম্বর।', 1, 0, 1, 'WHATSAPP_DEFAULT_NUMBER', 0, 53),
  ('social_instagram_url', 'seo', 'string', '', '{"max":250}', 'Instagram URL', 'ইনস্টাগ্রাম লিংক', 'Hidden if blank.', 'ফাঁকা থাকলে লুকানো থাকে।', 1, 0, 0, NULL, 0, 54),
  ('social_youtube_url', 'seo', 'string', '', '{"max":250}', 'YouTube URL', 'ইউটিউব লিংক', 'Hidden if blank.', 'ফাঁকা থাকলে লুকানো থাকে।', 1, 0, 0, NULL, 0, 55),
  -- Localization, Currency & Tax
  ('default_language', 'localization', 'string', 'en', '{"enum":["en","bn"]}', 'Default Language', 'ডিফল্ট ভাষা', 'Initial storefront language.', 'ডিফল্ট ওয়েবসাইট ভাষা।', 1, 0, 0, NULL, 0, 60),
  ('default_timezone', 'localization', 'string', 'Asia/Dhaka', '{"max":64}', 'Display Timezone', 'প্রদর্শন টাইমজোন', 'Reporting and UI timezone.', 'রিপোর্ট ও ইউআই টাইমজোন।', 1, 0, 0, NULL, 0, 61),
  ('storage_timezone', 'localization', 'string', 'UTC', '{"enum":["UTC"]}', 'Storage Timezone', 'সংরক্ষণ টাইমজোন', 'Fixed to UTC for database integrity.', 'ডাটাবেজের জন্য UTC নির্ধারিত।', 0, 0, 0, NULL, 0, 62),
  ('default_currency', 'currency', 'string', 'BDT', '{"max":3}', 'Default Currency', 'ডিফল্ট মুদ্রা', 'Primary transactional currency code.', 'মূল লেনদেন মুদ্রা।', 1, 0, 0, NULL, 0, 65),
  ('currency_symbol', 'currency', 'string', '৳', '{"max":8}', 'Currency Symbol', 'মুদ্রা চিহ্ন', 'Symbol shown with monetary amounts.', 'অর্থমূল্যের পাশে প্রদর্শিত চিহ্ন।', 1, 0, 0, NULL, 0, 66),
  ('tax_enabled', 'tax', 'boolean', 'false', NULL, 'Enable Tax / VAT', 'ভ্যাট / কর সক্রিয় করুন', 'Apply configured tax rules on invoices and orders.', 'ইনভয়েস ও অর্ডারে ভ্যাট/কর প্রযোজ্য।', 1, 0, 0, NULL, 0, 68),
  ('tax_default_rate', 'tax', 'number', '0', '{"min":0,"max":100}', 'Default Tax Rate (%)', 'ডিফল্ট কর হার (%)', 'Percentage rate when tax is enabled.', 'কর সক্রিয় থাকলে প্রযোজ্য শতাংশ।', 0, 0, 0, NULL, 0, 69),
  -- Security (enforced minimums!)
  ('security_password_min_length', 'security', 'number', '8', '{"min":8,"max":64}', 'Minimum Password Length', 'ন্যূনতম পাসওয়ার্ড দৈর্ঘ্য', 'Cannot be set below 8 characters.', '৮ অক্ষরের কম করা যাবে না।', 0, 0, 1, 'PASSWORD_MIN_LENGTH', 1, 80),
  ('security_session_idle_minutes', 'security', 'number', '30', '{"min":5,"max":1440}', 'Session Idle Timeout (min)', 'সেশন নিষ্ক্রিয় সময়সীমা (মিনিট)', 'Minimum 5 minutes.', 'ন্যূনতম ৫ মিনিট।', 0, 0, 1, 'SESSION_IDLE_TTL_MINUTES', 1, 81),
  ('security_max_failed_logins', 'security', 'number', '5', '{"min":3,"max":20}', 'Max Failed Login Attempts', 'সর্বোচ্চ ব্যর্থ লগইন চেষ্টা', 'Locks account temporarily after threshold.', 'সীমা অতিক্রমে অ্যাকাউন্ট সাময়িক লক হয়।', 0, 0, 1, 'MAX_FAILED_LOGIN_ATTEMPTS', 1, 82),
  ('security_account_lock_minutes', 'security', 'number', '15', '{"min":1,"max":1440}', 'Account Lock Duration (min)', 'অ্যাকাউন্ট লক সময়কাল (মিনিট)', 'Lock duration after excessive failed logins.', 'ব্যর্থ লগইনের পর লক থাকার সময়।', 0, 0, 1, 'ACCOUNT_LOCK_MINUTES', 1, 83),
  -- Notifications & Queue
  ('notifications_queue_batch_size', 'notifications', 'number', '25', '{"min":1,"max":200}', 'Queue Batch Size', 'কিউ ব্যাচ সাইজ', 'Bounded messages processed per manual/cron run.', 'প্রতি রানে প্রসেস হওয়া সর্বোচ্চ বার্তা।', 0, 0, 1, 'NOTIFICATION_QUEUE_BATCH_SIZE', 0, 90),
  ('notifications_queue_max_attempts', 'notifications', 'number', '4', '{"min":1,"max":10}', 'Max Retry Attempts', 'সর্বোচ্চ রিট্রাই চেষ্টা', 'Retries allowed for temporary delivery errors.', 'সাময়িক ত্রুটির জন্য সর্বোচ্চ পুনরায় চেষ্টা।', 0, 0, 1, 'NOTIFICATION_QUEUE_MAX_ATTEMPTS', 0, 91),
  ('notifications_retention_days', 'notifications', 'number', '90', '{"min":7,"max":1825}', 'Notification Log Retention (days)', 'লগ সংরক্ষণ সময়কাল (দিন)', 'Used by dry-run cleanup reports.', 'ড্রাই-রান ক্লিনআপ রিপোর্টে ব্যবহৃত।', 0, 0, 0, NULL, 0, 92),
  -- Maintenance Mode
  ('maintenance_mode_enabled', 'maintenance', 'boolean', 'false', NULL, 'Maintenance Mode Enabled', 'রক্ষণাবেক্ষণ মোড চালু', 'Blocks non-privileged public traffic safely.', 'অনুমোদিত স্টাফ ব্যতীত পাবলিক অ্যাক্সেস বন্ধ করে।', 1, 0, 1, 'MAINTENANCE_MODE_OVERRIDE', 1, 95),
  ('maintenance_message_en', 'maintenance', 'string', 'ColorLab Printers is undergoing scheduled maintenance. Please check back shortly or call 01575820538.', '{"max":500}', 'Maintenance Message (EN)', 'রক্ষণাবেক্ষণ বার্তা (ইংরেজি)', 'Displayed during maintenance mode.', 'রক্ষণাবেক্ষণ চলাকালীন প্রদর্শিত বার্তা।', 1, 0, 0, NULL, 0, 96),
  ('maintenance_message_bn', 'maintenance', 'string', 'কালারল্যাব প্রিন্টার্সে নির্ধারিত রক্ষণাবেক্ষণ কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা 01575820538 নম্বরে কল করুন।', '{"max":500}', 'Maintenance Message (BN)', 'রক্ষণাবেক্ষণ বার্তা (বাংলা)', 'Bengali maintenance notice.', 'বাংলা রক্ষণাবেক্ষণ বার্তা।', 1, 0, 0, NULL, 0, 97)
ON DUPLICATE KEY UPDATE
  setting_group = VALUES(setting_group),
  label_en = VALUES(label_en),
  label_bn = VALUES(label_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  validation_json = VALUES(validation_json),
  is_public = VALUES(is_public),
  is_env_overridable = VALUES(is_env_overridable),
  env_var_name = VALUES(env_var_name),
  requires_reauth = VALUES(requires_reauth),
  sort_order = VALUES(sort_order);

-- Seed missing baseline settings values without overwriting customized values
INSERT IGNORE INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('business', 'business_name_bn', 'কালারল্যাব প্রিন্টার্স', 'string', 'Official Bengali business name', 1, 0),
  ('business', 'business_tagline_en', 'Commercial Offset, Digital & Packaging Printing', 'string', 'Storefront & document tagline (EN)', 1, 0),
  ('business', 'business_tagline_bn', 'বাণিজ্যিক অফসেট, ডিজিটাল ও প্যাকেজিং প্রিন্টিং', 'string', 'Storefront & document tagline (BN)', 1, 0),
  ('business', 'business_address_bn', 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ', 'string', 'Physical press house address (BN)', 1, 0),
  ('business', 'business_email', '', 'string', 'Public support email (blank until verified)', 1, 0),
  ('business', 'business_hours_en', 'Saturday–Thursday, 9:00 AM–9:00 PM (Asia/Dhaka)', 'string', 'Public opening hours (EN)', 1, 0),
  ('business', 'business_hours_bn', 'শনিবার–বৃহস্পতিবার, সকাল ৯:০০ – রাত ৯:০০', 'string', 'Public opening hours (BN)', 1, 0),
  ('branding', 'brand_primary_color', '#142B4A', 'string', 'Primary Deep Navy color', 1, 0),
  ('branding', 'brand_accent_color', '#F28C28', 'string', 'Accent Print Orange color', 1, 0),
  ('branding', 'brand_bg_color', '#F7F8FA', 'string', 'Default soft background', 1, 0),
  ('branding', 'brand_surface_color', '#FFFFFF', 'string', 'Default card surface', 1, 0),
  ('branding', 'brand_logo_url', '', 'string', 'Uploaded logo path', 1, 0),
  ('branding', 'brand_favicon_url', '', 'string', 'Uploaded favicon path', 1, 0),
  ('seo', 'seo_meta_description_en', 'Commercial offset, digital, wide-format, packaging, and publication printing in Cumilla, Bangladesh.', 'string', 'Default meta description (EN)', 1, 0),
  ('seo', 'seo_meta_description_bn', 'কুমিল্লা, বাংলাদেশে বাণিজ্যিক অফসেট, ডিজিটাল, প্যাকেজিং ও পাবলিকেশন প্রিন্টিং।', 'string', 'Default meta description (BN)', 1, 0),
  ('seo', 'social_facebook_url', '', 'string', 'Facebook page URL', 1, 0),
  ('seo', 'social_whatsapp_number', '8801575820538', 'string', 'Direct WhatsApp contact number', 1, 0),
  ('seo', 'social_instagram_url', '', 'string', 'Instagram URL', 1, 0),
  ('seo', 'social_youtube_url', '', 'string', 'YouTube URL', 1, 0),
  ('tax', 'tax_enabled', 'false', 'boolean', 'Enable tax/VAT calculations', 1, 0),
  ('tax', 'tax_default_rate', '0', 'number', 'Default tax percentage', 0, 0),
  ('notifications', 'notifications_queue_batch_size', '25', 'number', 'Bounded batch size for queue runs', 0, 0),
  ('notifications', 'notifications_queue_max_attempts', '4', 'number', 'Maximum delivery retry attempts', 0, 0),
  ('notifications', 'notifications_retention_days', '90', 'number', 'Notification log retention days', 0, 0),
  ('maintenance', 'maintenance_mode_enabled', 'false', 'boolean', 'Maintenance mode switch', 1, 0),
  ('maintenance', 'maintenance_message_en', 'ColorLab Printers is undergoing scheduled maintenance. Please check back shortly or call 01575820538.', 'string', 'Maintenance notice (EN)', 1, 0),
  ('maintenance', 'maintenance_message_bn', 'কালারল্যাব প্রিন্টার্সে নির্ধারিত রক্ষণাবেক্ষণ কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা 01575820538 নম্বরে কল করুন।', 'string', 'Maintenance notice (BN)', 1, 0);

-- ============================================================================
-- 6. Integration Management Center Metadata (honest unconfigured statuses)
-- ============================================================================
INSERT INTO integration_configs (
  integration_key, category, display_name_en, display_name_bn, provider_name,
  mode, status, is_enabled, env_keys_json, config_json
) VALUES
  ('smtp_email', 'email', 'SMTP Email Delivery', 'SMTP ইমেইল ডেলিভারি', 'Nodemailer / Custom SMTP', 'unconfigured', 'unconfigured', 0, '["SMTP_HOST","SMTP_PORT","SMTP_SECURE","SMTP_USER","SMTP_PASSWORD","SMTP_FROM_EMAIL"]', '{"note":"Configure SMTP credentials via server environment or encrypted settings before enabling."}'),
  ('sms_gateway', 'sms', 'SMS Gateway', 'এসএমএস গেটওয়ে', 'Generic BD SMS Adapter', 'unconfigured', 'unconfigured', 0, '["SMS_PROVIDER","SMS_API_URL","SMS_API_KEY","SMS_SENDER_ID"]', '{"note":"Official SMS API credentials required."}'),
  ('whatsapp_api', 'whatsapp', 'WhatsApp Business API', 'হোয়াটসঅ্যাপ বিজনেস এপিআই', 'WhatsApp Cloud API', 'manual', 'unconfigured', 0, '["WHATSAPP_PROVIDER","WHATSAPP_API_URL","WHATSAPP_ACCESS_TOKEN","WHATSAPP_PHONE_NUMBER_ID"]', '{"fallback":"Direct wa.me/8801575820538 manual contact link active."}'),
  ('sslcommerz', 'payment', 'SSLCommerz Gateway', 'SSLCommerz গেটওয়ে', 'SSLCommerz', 'unconfigured', 'unconfigured', 0, '["PAYMENT_WEBHOOK_SSLCOMMERZ_SECRET"]', '{"note":"Manual payment verification remains available."}'),
  ('bkash', 'payment', 'bKash Merchant API', 'বিকাশ মার্চেন্ট এপিআই', 'bKash', 'unconfigured', 'unconfigured', 0, '["PAYMENT_WEBHOOK_BKASH_SECRET"]', '{"note":"Manual bKash reference verification remains available."}'),
  ('nagad', 'payment', 'Nagad Merchant API', 'নগদ মার্চেন্ট এপিআই', 'Nagad', 'unconfigured', 'unconfigured', 0, '["PAYMENT_WEBHOOK_NAGAD_SECRET"]', '{"note":"Manual Nagad reference verification remains available."}'),
  ('pathao_courier', 'courier', 'Pathao Courier API', 'পাঠাও কুরিয়ার এপিআই', 'Pathao', 'manual', 'unconfigured', 0, '["COURIER_WEBHOOK_SECRET_PATHAO"]', '{"note":"Manual booking and tracking reference supported."}'),
  ('steadfast_courier', 'courier', 'Steadfast Courier API', 'স্টেডফাস্ট কুরিয়ার এপিআই', 'Steadfast', 'manual', 'unconfigured', 0, '["COURIER_WEBHOOK_SECRET_STEADFAST"]', '{"note":"Manual booking and tracking reference supported."}'),
  ('redx_courier', 'courier', 'REDX Courier API', 'রেডএক্স কুরিয়ার এপিআই', 'REDX', 'manual', 'unconfigured', 0, '["COURIER_WEBHOOK_SECRET_REDX"]', '{"note":"Manual booking and tracking reference supported."}'),
  ('local_storage', 'storage', 'Local Filesystem Storage', 'লোকাল ফাইল স্টোরেজ', 'Node.js / cPanel Disk', 'live', 'configured', 1, '["MEDIA_STORAGE_DIR","PRIVATE_UPLOAD_DIR","BRANDING_STORAGE_DIR","BACKUP_STORAGE_DIR"]', '{"note":"All private uploads stay outside public webroot."}')
ON DUPLICATE KEY UPDATE
  display_name_en = VALUES(display_name_en),
  display_name_bn = VALUES(display_name_bn),
  env_keys_json = VALUES(env_keys_json);

-- ============================================================================
-- 7. Approved Feature Flags (additive, safe defaults)
-- ============================================================================
INSERT INTO feature_flags (flag_key, is_enabled, description) VALUES
  ('public_order_tracking_enabled', 1, 'Allow customers to track shipments via /track-order using order/tracking codes'),
  ('email_notifications_enabled', 0, 'Enable outbound email queue delivery once SMTP is configured and verified'),
  ('sms_notifications_enabled', 0, 'Enable outbound SMS delivery once official SMS gateway is configured'),
  ('whatsapp_api_enabled', 0, 'Enable automated WhatsApp API messaging once official credentials are configured'),
  ('maintenance_mode_banner_enabled', 1, 'Display maintenance notice banner to privileged staff while maintenance mode is active'),
  ('report_exports_enabled', 1, 'Allow authorized staff to export CSV, XLSX, and printable HTML reports')
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- Update system_info version metadata without regressing newer upgrades
INSERT INTO system_info (info_key, info_value) VALUES
  ('schema_version', '0029'),
  ('blueprint_phase', 'Phase 16')
ON DUPLICATE KEY UPDATE
  info_value = VALUES(info_value);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0015', '0015_phase14_permissions_and_defaults.sql', '8f4f1377a0e771d49c9f42e4ddb45ce193486015e1514f96146bc43fad02978e', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0016_phase16_1_seo_permissions_and_defaults.sql (SHA-256: 5ccb7734ce821f902f195d2ce0c80bb1621fe145330c7fdcb0527745fa85c1a3)
-- 0016_phase16_1_seo_permissions_and_defaults.sql
-- Phase 16.1 Structural Baseline Seeder: 13 Granular SEO Permissions, Role Grants,
-- Safe Global SEO Settings Defaults, Initial Bilingual Public Page SEO Records,
-- and Unconfigured Webmaster/Analytics Integration Profiles.
-- ZERO fake audit runs, ZERO fake traffic metrics, ZERO fake rankings or credentials.

-- ============================================================================
-- 1. 13 Granular SEO Permissions
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('seo.view', 'system_settings', 'View SEO Manager Dashboard', 'এসইও ড্যাশবোর্ড দেখা', 'View SEO overview, metadata status, and public diagnostics'),
  ('seo.manage_settings', 'system_settings', 'Manage Global & Local SEO Settings', 'গ্লোবাল ও লোকাল এসইও সেটিংস', 'Configure global SEO defaults, title templates, social, and LocalBusiness settings'),
  ('seo.manage_metadata', 'system_settings', 'Manage Page, Product & Category SEO', 'পেজ, পণ্য ও ক্যাটাগরি এসইও', 'Edit bilingual SEO titles, descriptions, keywords, canonicals, and image alt text'),
  ('seo.manage_redirects', 'system_settings', 'Manage URL Redirects & 404 Monitor', 'রিডাইরেক্ট ও ৪০৪ মনিটর পরিচালনা', 'Create, update, delete 301/302 redirects and resolve public 404 entries'),
  ('seo.manage_sitemaps', 'system_settings', 'Manage XML Sitemaps', 'এক্সএমএল সাইটম্যাপ পরিচালনা', 'Configure sitemap content types, invalidate cache, and validate output'),
  ('seo.manage_robots', 'system_settings', 'Manage Robots.txt Directives', 'রোবটস.টিএক্সটি পরিচালনা', 'Edit approved robots.txt directives and restore safe defaults'),
  ('seo.manage_schema', 'system_settings', 'Manage Structured Data (JSON-LD)', 'স্ট্রাকচার্ড ডেটা (JSON-LD) পরিচালনা', 'Configure Organization, LocalBusiness, Product, and FAQ schema options'),
  ('seo.run_audit', 'system_settings', 'Run Technical SEO Audits', 'টেকনিক্যাল এসইও অডিট চালানো', 'Trigger bounded internal technical SEO analysis and view findings'),
  ('seo.manage_integrations', 'system_settings', 'Manage Webmaster & Analytics Integrations', 'ওয়েবমাস্টার ও অ্যানালিটিক্স ইন্টিগ্রেশন', 'Manage Search Console verification, Bing verification, and GA4 measurement ID'),
  ('seo.bulk_edit', 'system_settings', 'Bulk Edit SEO Metadata', 'বাল্ক এসইও সম্পাদনা', 'Apply validated bulk SEO metadata updates with mass-noindex confirmation'),
  ('seo.import', 'system_settings', 'Import SEO Configuration', 'এসইও কনফিগারেশন ইম্পোর্ট', 'Dry-run and import validated SEO JSON/CSV metadata and redirect rules'),
  ('seo.export', 'system_settings', 'Export SEO Configuration', 'এসইও কনফিগারেশন এক্সপোর্ট', 'Export sanitized SEO configuration, metadata, and redirects to JSON/CSV/XLSX'),
  ('seo.view_history', 'system_settings', 'View & Restore SEO Change History', 'এসইও পরিবর্তনের ইতিহাস দেখা', 'Inspect SEO audit history and perform controlled metadata rollbacks')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Role Grants: Super Admin & Admin get full SEO control; Manager gets read/metadata/audit/redirects
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key IN ('super_admin', 'admin')
  AND p.permission_key LIKE 'seo.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'seo.view',
    'seo.manage_metadata',
    'seo.manage_redirects',
    'seo.run_audit',
    'seo.view_history'
  );

-- ============================================================================
-- 2. Safe Global SEO & Local SEO Settings Defaults (zero fake ratings/hours/coords)
-- ============================================================================
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('seo', 'seo_site_name_en', 'ColorLab Printers', 'string', 'Primary website name used in titles and OpenGraph', 1, 0),
  ('seo', 'seo_site_name_bn', 'কালারল্যাব প্রিন্টার্স', 'string', 'Primary Bengali website name', 1, 0),
  ('seo', 'seo_alt_site_name', 'ColorLab', 'string', 'Alternate website brand name', 1, 0),
  ('seo', 'seo_title_separator', '|', 'string', 'Separator character used in title templates', 1, 0),
  ('seo', 'seo_canonical_origin', 'https://colorlabprinters.com', 'string', 'Preferred canonical HTTPS origin', 1, 0),
  ('seo', 'seo_default_robots_index', 'index', 'string', 'Default robots index directive for public pages', 1, 0),
  ('seo', 'seo_default_robots_follow', 'follow', 'string', 'Default robots follow directive for public pages', 1, 0),
  ('seo', 'seo_default_og_image', '', 'string', 'Default OpenGraph / X sharing image URL', 1, 0),
  ('seo', 'seo_default_twitter_card', 'summary_large_image', 'string', 'Default X Card type', 1, 0),
  ('seo', 'seo_tpl_home_en', '{site_name} {separator} Commercial Printing, Packaging & Publications', 'string', 'Homepage title template (EN)', 1, 0),
  ('seo', 'seo_tpl_home_bn', '{site_name} {separator} বাণিজ্যিক প্রিন্টিং, প্যাকেজিং ও পাবলিকেশন', 'string', 'Homepage title template (BN)', 1, 0),
  ('seo', 'seo_tpl_page_en', '{page_title} {separator} {site_name}', 'string', 'Static page title template (EN)', 1, 0),
  ('seo', 'seo_tpl_page_bn', '{page_title} {separator} {site_name}', 'string', 'Static page title template (BN)', 1, 0),
  ('seo', 'seo_tpl_product_en', '{product_name} {separator} {category_name} {separator} {site_name}', 'string', 'Product title template (EN)', 1, 0),
  ('seo', 'seo_tpl_product_bn', '{product_name} {separator} {category_name} {separator} {site_name}', 'string', 'Product title template (BN)', 1, 0),
  ('seo', 'seo_tpl_category_en', '{category_name} {separator} {site_name}', 'string', 'Category title template (EN)', 1, 0),
  ('seo', 'seo_tpl_category_bn', '{category_name} {separator} {site_name}', 'string', 'Category title template (BN)', 1, 0),
  ('seo', 'seo_tpl_service_en', '{page_title} in {location} {separator} {site_name}', 'string', 'Service page title template (EN)', 1, 0),
  ('seo', 'seo_tpl_service_bn', '{page_title} — {location} {separator} {site_name}', 'string', 'Service page title template (BN)', 1, 0),
  ('seo', 'seo_local_category', 'LocalBusiness', 'string', 'Schema.org LocalBusiness type (valid types: LocalBusiness, Store, ProfessionalService)', 1, 0),
  ('seo', 'seo_local_area_served', 'Cumilla, Bangladesh', 'string', 'Primary service area for Local SEO', 1, 0),
  ('seo', 'seo_local_lat', '', 'string', 'Optional verified latitude (leave blank if unverified)', 1, 0),
  ('seo', 'seo_local_lng', '', 'string', 'Optional verified longitude (leave blank if unverified)', 1, 0),
  ('seo', 'seo_local_opening_hours', '', 'string', 'Optional verified opening hours (leave blank if unverified)', 1, 0),
  ('seo', 'seo_gbp_url', '', 'string', 'Google Business Profile HTTPS URL (optional)', 1, 0),
  ('seo', 'seo_sitemap_enabled', '1', 'string', 'Enable dynamic /sitemap.xml generation', 0, 0),
  ('seo', 'seo_sitemap_include_pages', '1', 'string', 'Include public pages in sitemap', 0, 0),
  ('seo', 'seo_sitemap_include_products', '1', 'string', 'Include published products in sitemap', 0, 0),
  ('seo', 'seo_sitemap_include_categories', '1', 'string', 'Include published categories in sitemap', 0, 0),
  ('seo', 'seo_sitemap_include_services', '1', 'string', 'Include service pages in sitemap', 0, 0),
  ('seo', 'seo_robots_custom', '', 'string', 'Approved custom robots.txt directives appended after safe defaults', 0, 0),
  ('seo', 'seo_schema_org_enabled', '1', 'string', 'Enable Organization & LocalBusiness JSON-LD', 1, 0),
  ('seo', 'seo_schema_website_enabled', '1', 'string', 'Enable WebSite JSON-LD', 1, 0),
  ('seo', 'seo_schema_product_enabled', '1', 'string', 'Enable Product JSON-LD on published product pages', 1, 0),
  ('seo', 'seo_schema_breadcrumb_enabled', '1', 'string', 'Enable BreadcrumbList JSON-LD', 1, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- ============================================================================
-- 3. Unconfigured External SEO Integration Profiles (Honest Not Connected state)
-- ============================================================================
INSERT INTO seo_integration_configs (provider_key, is_enabled, connection_status, public_identifier, verification_method) VALUES
  ('google_search_console', 0, 'not_connected', NULL, 'meta_tag'),
  ('bing_webmaster', 0, 'not_connected', NULL, 'meta_tag'),
  ('google_analytics_4', 0, 'not_connected', NULL, 'gtag_id')
ON DUPLICATE KEY UPDATE
  provider_key = VALUES(provider_key);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0016', '0016_phase16_1_seo_permissions_and_defaults.sql', '5ccb7734ce821f902f195d2ce0c80bb1621fe145330c7fdcb0527745fa85c1a3', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0017_phase18_module_engine_permissions_and_defaults.sql (SHA-256: 0324b5ff569a8ff240f784020d28c76ead71e71d2c2067c8e7a4d23d552b0d95)
-- 0017_phase18_module_engine_permissions_and_defaults.sql
-- Phase 18 (V2.0) Structural Baseline Seeder: 10 Granular Module Engine Permissions,
-- Safe Role Grants (preserving customized role grants via INSERT IGNORE), and
-- Non-Secret Module Engine Configuration Defaults.
-- ZERO fake external modules, ZERO fake installation records, ZERO DDL.

-- ============================================================================
-- 1. 10 Granular Module Engine RBAC Permissions
-- ============================================================================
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

-- Role Grants: Super Admin receives full module management; Admin receives read/health/settings/history
-- Uses INSERT IGNORE to preserve any customized role grants on live deployments.
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.permission_key LIKE 'modules.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN (
    'modules.view',
    'modules.health',
    'modules.settings',
    'modules.view_history'
  );

-- ============================================================================
-- 2. Safe Non-Secret Module Engine Configuration Defaults
-- ============================================================================
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('modules', 'module_require_signed_packages', '1', 'string', 'Require Ed25519 signature verification against trusted keys for uploaded packages', 0, 0),
  ('modules', 'module_max_package_mb', '15', 'string', 'Maximum allowed module ZIP package size in MB', 0, 0),
  ('modules', 'module_data_retention_policy', 'retain_all', 'string', 'Default retention policy on deactivate/uninstall (never drop business data)', 0, 0),
  ('modules', 'module_engine_version', '1.0.0', 'string', 'ColorLab V2.0 Module Engine specification version', 0, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0017', '0017_phase18_module_engine_permissions_and_defaults.sql', '0324b5ff569a8ff240f784020d28c76ead71e71d2c2067c8e7a4d23d552b0d95', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0018_phase19_theme_engine_permissions_and_defaults.sql (SHA-256: 85889c88443b9a7bea5e0d6aacc6b723e6e5a7cf56b76fd51f7917940d948a0e)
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
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0018', '0018_phase19_theme_engine_permissions_and_defaults.sql', '85889c88443b9a7bea5e0d6aacc6b723e6e5a7cf56b76fd51f7917940d948a0e', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';

-- >>> ESSENTIAL SEED: 0019_phase20_update_engine_permissions_and_defaults.sql (SHA-256: 0dfd7675ab0c0ce6de729b8f6241c9851dcfdcd5d2879d5f3c591fd198bfe190)
-- 0019_phase20_update_engine_permissions_and_defaults.sql
-- Phase 20 (V2.0) Structural Baseline Seeder: Granular Central Update Engine RBAC Permissions,
-- Safe Role Grants (preserving customized role grants via INSERT IGNORE), and
-- Non-Secret Update Engine Configuration Defaults.
-- REUSES existing `modules.update` and `themes.update` permissions (no duplicates).
-- ZERO fake releases, ZERO fake remote repository URLs, ZERO DDL.

-- ============================================================================
-- 1. 11 Granular Update Engine RBAC Permissions
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('updates.view', 'system_settings', 'View Update Center', 'আপডেট সেন্টার দেখা', 'View version status, available updates, and update readiness across core, modules, and themes'),
  ('updates.check', 'system_settings', 'Check for Updates', 'আপডেট অনুসন্ধান', 'Query configured trusted remote repositories for new eligible releases'),
  ('updates.upload', 'system_settings', 'Upload Update ZIP Packages', 'আপডেট জিপ প্যাকেজ আপলোড', 'Upload, validate, and stage signed core, module, or theme update ZIP packages'),
  ('updates.plan', 'system_settings', 'Create Update Plans', 'আপডেট প্ল্যান তৈরি', 'Generate dependency-aware update plans and compatibility impact reports'),
  ('updates.core', 'system_settings', 'Apply Core Updates', 'কোর আপডেট প্রয়োগ', 'Stage and execute ColorLab Printers core releases and database upgrades'),
  ('updates.bulk', 'system_settings', 'Execute Bulk Updates', 'বাল্ক আপডেট পরিচালনা', 'Orchestrate ordered multi-target updates across core, modules, and themes'),
  ('updates.manage_providers', 'system_settings', 'Manage Update Providers', 'আপডেট প্রোভাইডার ব্যবস্থাপনা', 'Configure trusted HTTPS remote update repository providers'),
  ('updates.manage_publishers', 'system_settings', 'Manage Trusted Publishers', 'বিশ্বস্ত পাবলিশার ব্যবস্থাপনা', 'Add, rotate, and revoke Ed25519 signing keys for trusted update publishers'),
  ('updates.view_history', 'system_settings', 'View Update History', 'আপডেট ইতিহাস দেখা', 'Inspect update operation history, step timelines, and backup references'),
  ('updates.recover', 'system_settings', 'Update Recovery Actions', 'আপডেট রিকভারি কার্যক্রম', 'Resolve recovery records, run post-update health checks, and clear stale locks or maintenance mode'),
  ('updates.manage_settings', 'system_settings', 'Manage Update Settings', 'আপডেট সেটিংস ব্যবস্থাপনা', 'Configure release channel, check frequency, and package/backup retention policies')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Role Grants: Super Admin receives all updates.* permissions; Admin receives read-only overview/history
-- Uses INSERT IGNORE to preserve customized role grants on live deployments.
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'super_admin'
  AND p.permission_key LIKE 'updates.%';

INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'admin'
  AND p.permission_key IN (
    'updates.view',
    'updates.view_history'
  );

-- ============================================================================
-- 2. Safe Non-Secret Update Engine Configuration Defaults (NO fake remote URLs)
-- ============================================================================
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('updates', 'update_release_channel', 'stable', 'string', 'Default release channel policy (stable excludes prereleases unless opted in)', 0, 0),
  ('updates', 'update_auto_install', '0', 'string', 'Automatic update installation (locked disabled by default for production safety)', 0, 0),
  ('updates', 'update_check_frequency', 'manual', 'string', 'Update check schedule (manual, daily, weekly)', 0, 0),
  ('updates', 'update_require_signed_packages', '1', 'string', 'Require Ed25519 signature verification against trusted publisher keys', 0, 0),
  ('updates', 'update_max_package_mb', '25', 'string', 'Maximum allowed update ZIP package upload size in MB', 0, 0),
  ('updates', 'update_backup_retention_count', '10', 'string', 'Number of recent update backup snapshots to retain', 0, 0),
  ('updates', 'update_package_retention_days', '30', 'string', 'Number of days to retain staged update ZIP archives', 0, 0),
  ('updates', 'update_maintenance_enabled_on_core', '1', 'string', 'Enable update-aware maintenance mode during core or migration updates', 0, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);
INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('0019', '0019_phase20_update_engine_permissions_and_defaults.sql', '0dfd7675ab0c0ce6de729b8f6241c9851dcfdcd5d2879d5f3c591fd198bfe190', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';
