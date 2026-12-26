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
