# ColorLab Printers — Supplier Management & Vendor Scorecards (Phase 11)

## Module 12 Implementation (`backend/src/modules/suppliers/`)
- Preserves existing `suppliers`, `supplier_addresses`, `supplier_notes`, adding:
  - `supplier_classifications` (8 commercial-printing taxonomies seeded cleanly: Paper Mill & Importer, Local Paper Wholesaler, Ink/Chemical, CTP Plate/Prepress, Finishing/Lamination, Packaging, Outsourced Finishing Partner, Machinery & Spare Parts).
  - `supplier_contacts`, `supplier_items` (preferred vendor flags, supplier SKUs, minimum order quantity, lead time), `supplier_price_history` (automatic recording from Quotations & GRNs).
- **360° Supplier Detail View (`/admin/suppliers`):**
  - Performance metrics computed strictly from real PO & GRN tables (`totalPurchaseOrders`, `totalGoodsReceipts`, `onTimeDeliveryPercent`, `qcAcceptancePercent`).
  - Contacts CRUD, Addresses CRUD, Internal Notes, Supplied Item Catalog & Price History, Purchase Orders, GRNs, Supplier Invoices, Returns, and Private Document Attachments (Trade License, TIN/BIN, Rate Contracts stored securely outside `dist/`).
  - Financial fields (`creditLimit`, `openingBalance`, `currentBalance`, `totalSpend`, `priceHistory`) redact cleanly for roles lacking `purchases.view_costs` / `reports.view_financial`.
  - Archive & Restore supported cleanly without violating historical PO/GRN referential integrity.
