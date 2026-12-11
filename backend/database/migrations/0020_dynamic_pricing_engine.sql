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
