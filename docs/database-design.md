# ColorLab Printers — Complete MySQL Database Design (Phase 02)

## 1. Engine, Encoding & Precision Standards
- **RDBMS:** MySQL 8.0+ or compatible MariaDB 10.4+ (administered via phpMyAdmin)
- **Storage Engine:** `InnoDB` on all tables
- **Character Set / Collation:** `utf8mb4` / `utf8mb4_unicode_ci` (full English and বাংলা Unicode support)
- **Primary Keys:** `BIGINT UNSIGNED NOT NULL AUTO_INCREMENT` (except string-keyed `user_sessions.session_id`)
- **Timestamps:** Stored in UTC (`DATETIME DEFAULT CURRENT_TIMESTAMP`, `timezone: 'Z'` in `mysql2`); displayed in `Asia/Dhaka` at the presentation layer.
- **Monetary Precision:** `DECIMAL(12,2)` for line/order/payment totals, `DECIMAL(12,4)` for unit/paper/finishing rates, `DECIMAL(14,2)` for accounting balances/journal totals, and `DECIMAL(14,4)` for inventory stock quantities.
- **Scale Summary:** **25 versioned SQL migrations** defining **202 domain tables**, plus **2 ledger tables** (`schema_migrations`, `schema_seeds`) = **204 tables** total (`0019` catalog extensions; `0020` pricing snapshots; `0021` checkout idempotency & quote versioning; `0022` artwork versions/prepress/feedback/production packages; `0023` customer classifications/contacts/CRM/dashboard; `0024` production routing, availability, material requests, defects, QC evidence & costing; `0025_inventory_suppliers_purchases.sql` adds **31 tables** for unit conversions, supplier classifications/contacts/items/price history, warehouse locations/staff assignments, barcodes, batches, location balances, cost layers, opening stocks, material issues/returns, stock transfers/counts, quarantine, finished goods receipts, purchase requisitions, supplier quotations, incoming QC, landed cost allocations, supplier invoice matching, and private inventory/supplier documents).

## 2. Deletion & Integrity Policies
- **No unsafe cascading deletes** on orders, payments, accounting journals, stock movements, or audit logs (`ON DELETE RESTRICT`).
- **Soft deletes (`deleted_at`)** applied only to mutable master records (`users`, `customers`, `categories`, `products`, `inventory_items`, `suppliers`). Never applied to `journal_entries`, `journal_entry_lines`, `stock_movements`, or `system_audit_logs`.
- **Order & Pricing Snapshots:** `pricing_snapshots` stores immutable Phase 06 quotation estimates with SHA-256 `integrity_hash`, while `orders` and `order_items` store billing/shipping JSON snapshots, product name snapshots, specification snapshots, and pricing snapshots so future admin rate changes never mutate historical quotes or orders.

## 3. Documented Blueprint Ambiguities & Configurable Defaults
Where the Master Blueprint leaves specific business choices configurable by the owner:
1. **Chart of Accounts Codes (`0004_chart_of_accounts_and_settings.sql`):** Standard accounts (`1010` Cash, `1020` Bank, `1100` Receivables, `1200` Inventory, `2010` Payables, `2020` Advances, `3010` Capital, `4010` Sales Revenue, `5010` Direct Cost, `5100` Operating Expenses) are seeded as **configurable proposed defaults** with `0.00` balances.
2. **Tax Rates & Printing Prices:** No tax rates, paper rates, printing rates, or finishing prices are hardcoded; admins configure all actual rates in the Admin ERP (Phases 05–06).
3. **Guest Checkout & Registration:** Seeded as feature flags (`guest_checkout_enabled = 0`, `public_registration_enabled = 1`) controlled by admins.
4. **cPanel Trigger Privileges:** Shared hosting MySQL accounts may lack `TRIGGER` / `SUPER` privileges. Balanced double-entry enforcement (`total_debit = total_credit`) and ledger consistency are therefore enforced atomically inside `withTransaction()` in the Express backend rather than via MySQL `CREATE TRIGGER`.
