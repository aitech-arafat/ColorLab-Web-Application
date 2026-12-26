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
