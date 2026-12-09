# ColorLab Printers — Database Data Dictionary

This dictionary documents all **130 domain tables** defined in `backend/database/migrations/0001`–`0017` plus the **2 runner ledger tables** (`schema_migrations`, `schema_seeds`).

## Infrastructure Ledger Tables
| Table | Purpose | Key Columns & Constraints | Module |
|---|---|---|---|
| `schema_migrations` | Migration execution ledger | `id` PK, `version` UK, `filename`, `checksum` (SHA-256), `status`, `applied_at`, `error_message` | Core |
| `schema_seeds` | Baseline seeder ledger | `id` PK, `version` UK, `filename`, `checksum`, `status`, `applied_at`, `error_message` | Core |

## 0001_core_system.sql (Module 18)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `installation_metadata` | Tracks app installation status & version | `id` PK, `installation_uuid` UK, `app_version`, `is_installed`, `installed_at`, `installed_by_email` | 18 |
| `document_sequences` | Concurrency-safe document numbering counters | `id` PK, `sequence_key`, `prefix`, `current_year`, `last_number`, `padding_length`, UK `(sequence_key, current_year)` | 18 |
| `system_audit_logs` | Immutable system-wide audit trail | `id` PK, `actor_user_id`, `module_key`, `action_type`, `entity_type`, `entity_id`, `old_values_json`, `new_values_json`, indexes on `(module_key, created_at)`, `(actor_user_id, created_at)`, `(entity_type, entity_id)` | 18 |

## 0002_authentication_and_rbac.sql (Modules 01 & 02)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `users` | Core user credentials & account lock state | `id` PK, `uuid` UK, `email` UK, `phone` IDX, `password_hash`, `status` IDX, `preferred_language`, `failed_login_count`, `locked_until`, `deleted_at` | 01/02 |
| `roles` | 11 system RBAC roles | `id` PK, `role_key` UK, `name_en`, `name_bn`, `is_system_role` | 02 |
| `permissions` | Granular backend permissions | `id` PK, `permission_key` UK, `module_key` IDX, `name_en` | 02 |
| `role_user` | Many-to-many user-role assignments | Composite PK `(user_id, role_id)`, FKs `users(id)` CASCADE, `roles(id)` RESTRICT, `assigned_by -> users(id)` SET NULL | 02 |
| `permission_role` | Many-to-many role-permission assignments | Composite PK `(role_id, permission_id)`, FKs `roles(id)` CASCADE, `permissions(id)` CASCADE | 02 |
| `staff_profiles` | Staff HR/department details | `id` PK, `user_id` UK FK RESTRICT, `employee_code` UK, `department`, `designation`, `is_active` | 02 |
| `user_sessions` | MySQL-backed authentication sessions | `session_id` PK, `user_id` FK CASCADE IDX, `expires_at` IDX, `payload`, `revoked_at` | 01 |
| `email_verification_tokens` | Hashed verification tokens | `id` PK, `user_id` FK CASCADE IDX, `token_hash` UK, `expires_at`, `used_at`, `revoked_at` | 01 |
| `password_reset_tokens` | Hashed password reset tokens | `id` PK, `user_id` FK CASCADE IDX, `token_hash` UK, `expires_at`, `used_at`, `revoked_at` | 01 |
| `login_attempts` | Brute-force & login audit history | `id` PK, `email_attempted`, `user_id` FK SET NULL, `ip_address`, `was_successful`, indexes `(email_attempted, attempted_at)`, `(ip_address, attempted_at)` | 01 |
| `account_security_events` | Password/role/session security events | `id` PK, `user_id` FK CASCADE, `event_type`, `severity`, `metadata_json`, IDX `(user_id, created_at)` | 01 |
| `activity_logs` | User operational activity trail | `id` PK, `user_id` FK SET NULL, `module_key`, `action`, `description`, indexes `(user_id, created_at)`, `(module_key, created_at)` | 02 |

## 0003_customers.sql (Module 03)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `customer_groups` | Customer pricing/tier groups | `id` PK, `group_code` UK, `name_en`, `name_bn`, `default_discount_percent` `DECIMAL(5,2)` | 03 |
| `customers` | Individual & business customer records | `id` PK, `user_id` UK FK SET NULL, `customer_code` UK, `customer_type`, `customer_group_id` FK SET NULL, `phone` IDX, `credit_limit` `DECIMAL(12,2)`, `opening_balance` `DECIMAL(12,2)`, `status` IDX, `deleted_at` | 03 |
| `customer_addresses` | Billing & shipping addresses | `id` PK, `customer_id` FK CASCADE IDX, `address_type`, `recipient_name`, `recipient_phone`, `district`, `is_default` | 03 |
| `customer_notes` | Internal/account notes on customers | `id` PK, `customer_id` FK CASCADE IDX, `created_by` FK SET NULL, `note_text`, `is_internal` | 03 |

## 0004_products_and_categories.sql (Module 04)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `categories` | Hierarchical bilingual print categories | `id` PK, `parent_id` FK SET NULL IDX, `slug` UK, `name_en`, `name_bn`, `sort_order`, `is_active`, IDX `(is_active, sort_order)`, `deleted_at` | 04 |
| `products` | Printable products & quote modes | `id` PK, `category_id` FK RESTRICT, `sku` UK, `slug` UK, `pricing_mode`, `minimum_quantity`, `status`, `is_featured`, SEO fields, `deleted_at` | 04 |
| `product_translations` | English & বাংলা product copy | `id` PK, `product_id` FK CASCADE, `language_code`, UK `(product_id, language_code)` | 04 |
| `product_images` | Product gallery references | `id` PK, `product_id` FK CASCADE IDX, `image_path`, `is_primary`, `sort_order` | 04 |
| `product_options` | Configurable product options | `id` PK, `product_id` FK CASCADE, `option_code`, `input_type`, UK `(product_id, option_code)` | 04 |
| `option_values` | Option choices | `id` PK, `product_option_id` FK CASCADE, `value_code`, UK `(product_option_id, value_code)` | 04 |
| `product_variants` | Predefined SKU variants | `id` PK, `product_id` FK CASCADE IDX, `variant_sku` UK, `attributes_json` | 04 |
| `product_specifications` | Bilingual technical specs | `id` PK, `product_id` FK CASCADE IDX, `spec_key`, `spec_value_en`, `spec_value_bn` | 04 |

## 0005_pricing_engine.sql (Module 05)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `paper_types` | Paper stock catalog | `id` PK, `code` UK, `name_en`, `name_bn`, `is_active` | 05 |
| `paper_rates` | GSM & sheet pricing rates | `id` PK, `paper_type_id` FK RESTRICT, `gsm`, `sheet_width_inch` `DECIMAL(8,3)`, `sheet_height_inch` `DECIMAL(8,3)`, `cost_per_sheet` `DECIMAL(12,4)`, `wastage_percent` `DECIMAL(5,2)`, IDX `(paper_type_id, gsm, is_active)` | 05 |
| `printing_machines` | Press machines & plate setup costs | `id` PK, `machine_code` UK, `machine_type`, `plate_setup_cost` `DECIMAL(12,2)` | 05 |
| `printing_rates` | Color & side impression rates | `id` PK, `machine_id` FK RESTRICT, `color_mode`, `side_mode`, `rate_per_impression` `DECIMAL(12,4)`, `minimum_impression_charge` `DECIMAL(12,2)`, `labor_cost_per_batch` `DECIMAL(12,2)` | 05 |
| `finishing_options` | Lamination, binding, cutting, design, urgent options | `id` PK, `code` UK, `category`, `name_en`, `name_bn` | 05 |
| `finishing_rates` | Finishing pricing rules | `id` PK, `finishing_option_id` FK RESTRICT IDX, `charge_basis`, `rate_amount` `DECIMAL(12,4)`, `minimum_charge` `DECIMAL(12,2)` | 05 |
| `pricing_rules` | Product-level calculation formulas | `id` PK, `product_id` FK CASCADE IDX, `formula_type`, `default_machine_id` FK SET NULL, `minimum_order_charge` `DECIMAL(12,2)`, `profit_margin_percent` `DECIMAL(5,2)`, `active_version_number` | 05 |
| `pricing_rule_versions` | Immutable pricing rule snapshots | `id` PK, `pricing_rule_id` FK CASCADE, `version_number`, `rule_snapshot_json`, UK `(pricing_rule_id, version_number)` | 05 |
| `quantity_tiers` | Volume discount/unit price tiers | `id` PK, `pricing_rule_id` FK CASCADE IDX, `min_quantity`, `max_quantity`, `unit_price_override` `DECIMAL(12,4)`, `discount_percent` `DECIMAL(5,2)` | 05 |
| `tax_rates` | Optional configurable tax rates | `id` PK, `code` UK, `rate_percent` `DECIMAL(5,2)`, `is_inclusive`, `is_active` | 05 |
| `discounts` | Promotional product/category discounts | `id` PK, `discount_type`, `discount_value` `DECIMAL(12,2)`, `product_id` FK CASCADE, `category_id` FK CASCADE | 05 |

## 0006_shopping_cart.sql (Module 06)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `coupons` | Promotional coupon codes | `id` PK, `code` UK, `discount_type`, `discount_value` `DECIMAL(12,2)`, `min_order_amount` `DECIMAL(12,2)`, `usage_limit`, `usage_count` | 06 |
| `carts` | Guest & authenticated customer carts | `id` PK, `customer_id` FK CASCADE IDX, `guest_token` UK, `coupon_id` FK SET NULL, `subtotal_amount`..`total_amount` `DECIMAL(12,2)`, `expires_at` IDX | 06 |
| `cart_items` | Configured items & cart snapshots | `id` PK, `cart_id` FK CASCADE IDX, `product_id` FK RESTRICT, `product_variant_id` FK SET NULL, `spec_snapshot_json`, `pricing_snapshot_json`, `unit_price` `DECIMAL(12,4)`, `line_total` `DECIMAL(12,2)` | 06 |

## 0007_orders_and_quotations.sql (Module 07)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `order_statuses` | Controlled 19 order workflow states | `id` PK, `status_key` UK, `name_en`, `name_bn`, `phase_group`, `sort_order`, `is_terminal` | 07 |
| `custom_quotes` | Manual/custom quotation requests | `id` PK, `quote_number` UK, `customer_id` FK SET NULL IDX, `status` IDX, `total_amount` `DECIMAL(12,2)` | 07 |
| `custom_quote_items` | Quotation line specifications | `id` PK, `quote_id` FK CASCADE, `product_id` FK SET NULL, `spec_snapshot_json`, `line_total` `DECIMAL(12,2)` | 07 |
| `orders` | Authoritative customer orders & totals | `id` PK, `order_number` UK, `tracking_id` UK, `customer_id` FK RESTRICT, `status_key` FK RESTRICT, `total_amount`/`paid_amount`/`due_amount` `DECIMAL(12,2)`, address & customer snapshots | 07 |
| `order_items` | Order lines with immutable spec & pricing snapshots | `id` PK, `order_id` FK RESTRICT IDX, `product_id` FK SET NULL, `unit_price` `DECIMAL(12,4)`, `line_total` `DECIMAL(12,2)`, `pricing_snapshot_json`, `spec_snapshot_json` | 07 |
| `order_item_options` | Normalized selected option snapshots | `id` PK, `order_item_id` FK CASCADE, `option_code`, `value_code`, `price_impact` `DECIMAL(12,2)` | 07 |
| `order_status_history` | Immutable order status transition log | `id` PK, `order_id` FK RESTRICT, `from_status_key` FK RESTRICT, `to_status_key` FK RESTRICT, `changed_by` FK SET NULL, IDX `(order_id, created_at)` | 07 |
| `order_notes` | Internal & customer-visible order notes | `id` PK, `order_id` FK CASCADE IDX, `author_user_id` FK SET NULL, `note_type` | 07 |
| `order_adjustments` | Post-order surcharges/discounts | `id` PK, `order_id` FK RESTRICT, `adjustment_type`, `amount` `DECIMAL(12,2)`, `reason` | 07 |
| `order_cancellations` | Order cancellation record | `id` PK, `order_id` UK FK RESTRICT, `cancelled_by` FK SET NULL, `reason`, `refund_required` | 07 |

## 0008_artwork_management.sql (Module 08)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `artwork_stages` | 6 artwork approval workflow stages | `id` PK, `stage_key` UK, `name_en`, `name_bn`, `sort_order` | 08 |
| `design_requests` | Designer assignments & stage per order item | `id` PK, `order_id` FK RESTRICT IDX, `order_item_id` FK RESTRICT, `assigned_designer_id` FK SET NULL IDX, `current_stage_key` FK RESTRICT | 08 |
| `order_files` | Private artwork file metadata & versions | `id` PK, `order_id` FK RESTRICT IDX, `design_request_id` FK SET NULL, `storage_relative_path`, `sha256_hash`, `version_number`, `file_size_bytes` | 08 |
| `artwork_revision_requests` | Customer/staff revision feedback | `id` PK, `design_request_id` FK CASCADE, `order_file_id` FK SET NULL, `status` | 08 |
| `artwork_approvals` | Customer & production proof approvals | `id` PK, `design_request_id` FK RESTRICT IDX, `order_file_id` FK RESTRICT, `approval_scope`, `decision`, `decided_at` | 08 |
| `artwork_status_history` | Artwork stage audit trail | `id` PK, `design_request_id` FK CASCADE, `from_stage_key` FK RESTRICT, `to_stage_key` FK RESTRICT | 08 |

## 0009_payment_management.sql (Module 09)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `payment_methods` | Configurable payment channels (Cash, Bank, bKash, Nagad, Rocket) | `id` PK, `method_key` UK, `method_type`, `requires_manual_verification` | 09 |
| `payments` | Customer payment records (no card/CVV stored) | `id` PK, `payment_number` UK, `idempotency_key` UK, `order_id` FK RESTRICT IDX, `customer_id` FK RESTRICT IDX, `payment_method_id` FK RESTRICT, `amount` `DECIMAL(12,2)`, `status` IDX | 09 |
| `payment_allocations` | Allocates payments across orders | `id` PK, `payment_id` FK RESTRICT, `order_id` FK RESTRICT IDX, `allocated_amount` `DECIMAL(12,2)` | 09 |
| `payment_receipts` | Issued payment receipt references | `id` PK, `payment_id` UK FK RESTRICT, `receipt_number` UK | 09 |
| `payment_refunds` | Controlled customer refund records | `id` PK, `refund_number` UK, `payment_id` FK RESTRICT, `order_id` FK RESTRICT, `amount` `DECIMAL(12,2)`, `status` | 09 |
| `payment_status_history` | Payment verification & status history | `id` PK, `payment_id` FK RESTRICT, `from_status`, `to_status`, `changed_by` FK SET NULL | 09 |

## 0010_inventory_management.sql (Module 11)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `inventory_categories` | 8 material categories (Paper, Ink, Toner, etc.) | `id` PK, `code` UK, `name_en`, `name_bn` | 11 |
| `measurement_units` | Units (sheet, ream, pcs, sqft, kg, etc.) | `id` PK, `unit_code` UK, `symbol` | 11 |
| `warehouses` | Store & warehouse locations | `id` PK, `code` UK, `is_default` | 11 |
| `stock_movement_types` | 6 canonical stock movement types | `id` PK, `type_key` UK, `direction` | 11 |
| `inventory_items` | Paper, ink, plates & consumables master | `id` PK, `inventory_category_id` FK RESTRICT IDX, `unit_id` FK RESTRICT, `sku` UK, `reorder_level` `DECIMAL(14,4)`, `average_unit_cost` `DECIMAL(12,4)`, `deleted_at` | 11 |
| `stock_balances` | Transactional stock balance projection per warehouse | `id` PK, `inventory_item_id` FK RESTRICT, `warehouse_id` FK RESTRICT, UK `(inventory_item_id, warehouse_id)`, `quantity_on_hand` `DECIMAL(14,4)`, `quantity_reserved` `DECIMAL(14,4)`, `valuation_amount` `DECIMAL(14,2)` | 11 |
| `stock_movements` | Immutable stock ledger | `id` PK, `movement_number` UK, `idempotency_key` UK, `inventory_item_id` FK RESTRICT, `warehouse_id` FK RESTRICT, `movement_type_key` FK RESTRICT, `quantity_delta` `DECIMAL(14,4)`, `reference_type`, `reference_id`, IDX `(inventory_item_id, created_at)` | 11 |
| `stock_reservations` | Material reservations for production | `id` PK, `inventory_item_id` FK RESTRICT, `warehouse_id` FK RESTRICT, `quantity_reserved` `DECIMAL(14,4)`, `status` | 11 |
| `stock_adjustments` | Audited stock count adjustments | `id` PK, `adjustment_number` UK, `inventory_item_id` FK RESTRICT, `quantity_adjusted` `DECIMAL(14,4)` | 11 |

## 0011_production_management.sql (Module 10)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `production_stages` | 10 printing production stages | `id` PK, `stage_key` UK, `sort_order` | 10 |
| `production_jobs` | Order-level production batch | `id` PK, `order_id` FK RESTRICT IDX, `priority`, `status`, IDX `(status, due_date)` | 10 |
| `job_cards` | Item-level press job cards | `id` PK, `job_card_number` UK, `production_job_id` FK RESTRICT, `order_id` FK RESTRICT, `order_item_id` FK RESTRICT, `machine_id` FK SET NULL, `current_stage_key` FK RESTRICT IDX, `assigned_to` FK SET NULL IDX | 10 |
| `production_tasks` | Staff stage tasks & timestamps | `id` PK, `job_card_id` FK CASCADE IDX, `stage_key` FK RESTRICT, `assigned_staff_id` FK SET NULL IDX, `status` | 10 |
| `production_schedules` | Machine scheduling slots | `id` PK, `job_card_id` FK CASCADE, `machine_id` FK RESTRICT IDX, `scheduled_start`, `scheduled_end` | 10 |
| `production_material_requirements` | Planned vs consumed inventory per job card | `id` PK, `job_card_id` FK CASCADE, `inventory_item_id` FK RESTRICT, `planned_quantity` `DECIMAL(14,4)`, `consumed_quantity` `DECIMAL(14,4)` | 10 |
| `production_logs` | Press floor activity logs | `id` PK, `job_card_id` FK CASCADE IDX, `stage_key` FK RESTRICT, `event_type` | 10 |
| `quality_control_records` | QC pass/fail inspections | `id` PK, `job_card_id` FK RESTRICT, `inspector_id` FK SET NULL, `result` | 10 |
| `rework_records` | Failed QC rework tracking | `id` PK, `job_card_id` FK RESTRICT, `qc_record_id` FK SET NULL, `status` | 10 |
| `wastage_records` | Material & print wastage records | `id` PK, `job_card_id` FK RESTRICT, `inventory_item_id` FK SET NULL, `wastage_quantity` `DECIMAL(14,4)`, `estimated_cost` `DECIMAL(12,2)` | 10 |
| `production_status_history` | Job card stage transitions | `id` PK, `job_card_id` FK RESTRICT, `from_stage_key` FK RESTRICT, `to_stage_key` FK RESTRICT | 10 |

## 0012_suppliers_and_purchases.sql (Modules 12 & 13)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `suppliers` | Supplier profiles & balances | `id` PK, `supplier_code` UK, `phone` IDX, `opening_balance`/`current_balance` `DECIMAL(12,2)`, `deleted_at` | 12 |
| `supplier_addresses` | Supplier locations | `id` PK, `supplier_id` FK CASCADE | 12 |
| `supplier_notes` | Supplier communication notes | `id` PK, `supplier_id` FK CASCADE | 12 |
| `purchase_orders` | Material purchase orders | `id` PK, `po_number` UK, `supplier_id` FK RESTRICT IDX, `warehouse_id` FK RESTRICT, `status` IDX, `total_amount`/`paid_amount` `DECIMAL(12,2)` | 13 |
| `purchase_order_items` | Ordered vs received PO lines | `id` PK, `purchase_order_id` FK CASCADE, `inventory_item_id` FK RESTRICT, `ordered_quantity`/`received_quantity` `DECIMAL(14,4)` | 13 |
| `goods_receipts` | Partial/full stock receiving headers | `id` PK, `receipt_number` UK, `purchase_order_id` FK RESTRICT, `warehouse_id` FK RESTRICT | 13 |
| `goods_receipt_items` | Received item quantities & costs | `id` PK, `goods_receipt_id` FK CASCADE, `purchase_order_item_id` FK RESTRICT, `inventory_item_id` FK RESTRICT | 13 |
| `supplier_invoices` | Supplier bills | `id` PK, `purchase_order_id` FK RESTRICT, `supplier_id` FK RESTRICT, UK `(supplier_id, invoice_number)` | 13 |
| `purchase_payments` | Payments made to suppliers | `id` PK, `payment_number` UK, `purchase_order_id` FK RESTRICT, `supplier_id` FK RESTRICT, `payment_method_id` FK RESTRICT, `amount` `DECIMAL(12,2)` | 13 |
| `purchase_returns` | Purchase return headers | `id` PK, `return_number` UK, `purchase_order_id` FK RESTRICT, `supplier_id` FK RESTRICT | 13 |
| `purchase_return_items` | Returned material lines | `id` PK, `purchase_return_id` FK CASCADE, `inventory_item_id` FK RESTRICT | 13 |
| `purchase_adjustments` | PO price/freight adjustments | `id` PK, `purchase_order_id` FK RESTRICT, `adjustment_amount` `DECIMAL(12,2)` | 13 |
| `purchase_status_history` | PO status history | `id` PK, `purchase_order_id` FK RESTRICT, `from_status`, `to_status` | 13 |

## 0013_accounting.sql (Module 14)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `account_types` | Asset, Liability, Equity, Income, Expense | `id` PK, `type_key` UK, `normal_balance` | 14 |
| `account_groups` | Chart of accounts sub-groups | `id` PK, `account_type_id` FK RESTRICT, `group_code` UK | 14 |
| `accounts` | General ledger accounts | `id` PK, `account_group_id` FK RESTRICT IDX, `account_code` UK, `account_subtype`, `opening_balance`/`current_balance` `DECIMAL(14,2)` | 14 |
| `financial_periods` | Open/closed/locked fiscal periods | `id` PK, `period_name`, UK `(start_date, end_date)`, `status` | 14 |
| `journal_entries` | Immutable double-entry headers | `id` PK, `entry_number` UK, `idempotency_key` UK, `financial_period_id` FK RESTRICT, `source_type`/`source_id` IDX, `total_debit`/`total_credit` `DECIMAL(14,2)`, `reversed_entry_id` FK RESTRICT | 14 |
| `journal_entry_lines` | Balanced debit/credit lines | `id` PK, `journal_entry_id` FK RESTRICT IDX, `account_id` FK RESTRICT IDX, `debit_amount`/`credit_amount` `DECIMAL(14,2)`, `party_type`, `party_id` | 14 |
| `expense_categories` | Configurable expense heads | `id` PK, `code` UK, `default_account_id` FK SET NULL | 14 |
| `expenses` | Expense vouchers linked to journals | `id` PK, `expense_number` UK, `expense_category_id` FK RESTRICT, `paid_from_account_id` FK RESTRICT, `journal_entry_id` FK RESTRICT, `amount` `DECIMAL(12,2)` | 14 |
| `income_entries` | Non-order/other income records | `id` PK, `income_number` UK, `income_account_id` FK RESTRICT, `deposit_account_id` FK RESTRICT, `journal_entry_id` FK RESTRICT | 14 |
| `sales_invoices` | Customer sales invoices | `id` PK, `invoice_number` UK, `order_id` UK FK RESTRICT, `customer_id` FK RESTRICT, `journal_entry_id` FK RESTRICT | 14 |
| `credit_notes` | Sales credit notes / reversals | `id` PK, `credit_note_number` UK, `sales_invoice_id` FK RESTRICT, `journal_entry_id` FK RESTRICT | 14 |
| `debit_notes` | Supplier debit notes | `id` PK, `debit_note_number` UK, `supplier_invoice_id` FK RESTRICT, `supplier_id` FK RESTRICT, `journal_entry_id` FK RESTRICT | 14 |
| `customer_ledgers` | Customer sub-ledger entries | `id` PK, `customer_id` FK RESTRICT, `journal_entry_id` FK RESTRICT, IDX `(customer_id, entry_date)`, `running_balance` `DECIMAL(14,2)` | 14 |
| `supplier_ledgers` | Supplier sub-ledger entries | `id` PK, `supplier_id` FK RESTRICT, `journal_entry_id` FK RESTRICT, IDX `(supplier_id, entry_date)`, `running_balance` `DECIMAL(14,2)` | 14 |
| `accounting_audit_logs` | Financial posting & reversal audit trail | `id` PK, `journal_entry_id` FK RESTRICT, `action_type`, `actor_user_id` FK SET NULL | 14 |

## 0014_delivery_management.sql (Module 15)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `delivery_statuses` | 7 canonical delivery statuses | `id` PK, `status_key` UK, `sort_order` | 15 |
| `delivery_methods` | Pickup, rider, courier, transport methods | `id` PK, `code` UK, `method_type` | 15 |
| `delivery_zones` | Configurable zones & base charges | `id` PK, `zone_code` UK, `base_charge` `DECIMAL(12,2)` | 15 |
| `shipments` | Order dispatch & POD records | `id` PK, `shipment_number` UK, `order_id` FK RESTRICT IDX, `delivery_method_id` FK RESTRICT, `delivery_zone_id` FK SET NULL, `assigned_staff_id` FK SET NULL IDX, `status_key` FK RESTRICT | 15 |
| `shipment_items` | Items included in a shipment | `id` PK, `shipment_id` FK CASCADE, `order_item_id` FK RESTRICT | 15 |
| `delivery_attempts` | Rider/courier attempt log | `id` PK, `shipment_id` FK CASCADE, `attempt_number`, `outcome` | 15 |
| `delivery_status_history` | Shipment status transitions | `id` PK, `shipment_id` FK RESTRICT, `from_status_key` FK RESTRICT, `to_status_key` FK RESTRICT | 15 |

## 0015_notifications.sql (Module 16)
| Table | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| `notification_templates` | Bilingual notification templates | `id` PK, UK `(template_key, channel)` | 16 |
| `notifications` | In-app notifications per user | `id` PK, `recipient_user_id` FK CASCADE, IDX `(recipient_user_id, is_read, created_at)` | 16 |
| `notification_preferences` | Per-user channel opt-ins | `id` PK, `user_id` FK CASCADE, UK `(user_id, channel)` | 16 |
| `notification_queue` | DB-backed email/SMS/WhatsApp queue (cron-optional) | `id` PK, `recipient_user_id` FK SET NULL, `status`, IDX `(status, scheduled_for)` | 16 |
| `notification_delivery_logs` | Delivery attempt outcomes | `id` PK, `notification_queue_id` FK CASCADE, `provider_name`, `was_successful` | 16 |

## 0016_reporting_indexes.sql & 0017_system_settings.sql (Modules 17 & 18)
| Table / Indexes | Purpose | Key Columns, PK, FKs, Unique & Indexes | Module |
|---|---|---|---|
| 9 Composite Reporting Indexes | Fast sales, order, payment, production, stock, journal, PO & shipment analytics | `idx_rpt_orders_created_status`, `idx_rpt_orders_sales_exec`, `idx_rpt_order_items_prod`, `idx_rpt_payments_paid_status`, `idx_rpt_job_cards_deadline`, `idx_rpt_stock_move_type_time`, `idx_rpt_je_status_date`, `idx_rpt_po_order_date`, `idx_rpt_shipments_dispatch` | 17 |
| `report_exports` | Report export audit log | `id` PK, `report_key`, `export_format`, `generated_by` FK SET NULL, IDX `(generated_by, created_at)` | 17 |
| `settings` | Grouped system/website settings (non-secret) | `id` PK, `setting_group` IDX, `setting_key` UK, `is_public`, `updated_by` FK SET NULL | 18 |
| `localization_settings` | English & বাংলা language configuration | `id` PK, `language_code` UK, `is_default`, `is_active` | 18 |
| `currency_settings` | Primary BDT (`৳`) currency configuration | `id` PK, `currency_code` UK, `symbol`, `decimal_places` | 18 |
| `invoice_settings` | Invoice prefix & bilingual footer settings | `id` PK, `invoice_prefix`, `footer_note_en`, `footer_note_bn` | 18 |
| `feature_flags` | Admin-controlled feature toggles | `id` PK, `flag_key` UK, `is_enabled`, `updated_by` FK SET NULL | 18 |
| `system_info` | App version & schema metadata | `id` PK, `info_key` UK, `info_value` | 18 |
