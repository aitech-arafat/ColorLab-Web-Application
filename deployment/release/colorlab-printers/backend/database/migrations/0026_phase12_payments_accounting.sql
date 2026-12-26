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
