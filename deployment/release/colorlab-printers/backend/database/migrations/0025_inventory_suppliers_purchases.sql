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
