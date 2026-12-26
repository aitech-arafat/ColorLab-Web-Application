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
