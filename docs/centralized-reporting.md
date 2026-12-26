# Centralized Reporting & Exports (Phase 14)

- **12 Unified Reports:** Executive Overview, Sales Orders, Quotations, Customers Overview, Catalog Products, Artwork Queue, Production Jobs, Inventory Stock, Purchase Orders, Payment Collections, Accounting Ledger Summary, and Delivery Shipments & COD.
- **Live MySQL Source:** Every report queries live normalized tables (`orders`, `custom_quotes`, `customers`, `order_items`, `design_requests`, `job_cards`, `inventory_items`, `stock_balances`, `purchase_orders`, `payments`, `accounts`, `journal_entry_lines`, `journal_entries`, `shipments`, `cod_collections`). Zero mock or synthetic rows.
- **Timezone:** `Asia/Dhaka` presets resolved via `resolveDhakaDateRange`.
- **RBAC Enforcement:** Each report declares explicit required permissions in `REPORT_REGISTRY`; unauthorized roles receive `403 FORBIDDEN`.
- **Exports:**
  - **CSV:** Formula-injection neutralized (`=`, `+`, `-`, `@`, tab, CR prefixed with `'`).
  - **XLSX:** Zero-dependency genuine OOXML `.xlsx` archive generated via `node:zlib`.
  - **Printable HTML:** Bilingual A4-ready HTML rendered in `PrintableDocumentModal` with full escaping.
- **Saved Reports & Audit History:** Persisted in `saved_reports` and `report_exports` with owner/super-admin deletion checks.
