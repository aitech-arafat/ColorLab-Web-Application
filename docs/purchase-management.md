# ColorLab Printers — Purchase Management & Procurement Controls (Phase 11)

## Module 13 Implementation (`backend/src/modules/purchases/`)
Supports the full procure-to-receive & outsourced printing lifecycle under `/admin/purchases`:
1. **Purchase Requisitions (`purchase_requisitions`):**
   - Manual requisition entry linked optionally to a Production Job Card, plus **Low-Stock Auto-Replenishment Scanner** (`POST /api/v1/admin/purchases/requisitions/auto-low-stock`) scanning active SKUs below `MAX(reorder_level, min_stock_level)` per warehouse.
2. **Supplier Quotations & Normalized Comparison (`supplier_quotations`):**
   - Multi-supplier quotes stored with tax, freight, and lead time.
   - `GET /api/v1/admin/purchases/quotations/compare/:inventoryItemId` normalizes purchase units to the item's canonical base unit (including allocated freight per unit & VAT) so buyers compare effective landed cost fairly across reams/sheets/kg/rolls.
3. **Purchase Orders (`purchase_orders` & Dual-Control Approval):**
   - Supports three explicit line types: `inventory_item`, `non_stock_service`, and `outsourced_production` (linked optionally to `production_job_id` / `production_task_id` for external UV, die-cutting, or overflow print jobs).
   - **Dual-Control Separation:** `validatePoApprovalAuthority()` blocks self-approval by the PO creator unless explicitly overridden by `super_admin`.
   - Unapproved or pending POs cannot post Goods Receipts (`PO_NOT_RECEIVABLE`).
   - Printable bilingual A4 Purchase Order HTML served via `GET /api/v1/admin/purchases/orders/:id/print`.
4. **Purchase Returns & Claims:** `purchase_returns` reverses stock from usable or quarantine buckets back to supplier and awaits Phase 12 AP debit/credit note posting (`credited_pending_phase12`).
