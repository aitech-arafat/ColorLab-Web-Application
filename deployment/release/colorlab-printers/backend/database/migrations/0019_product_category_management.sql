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
