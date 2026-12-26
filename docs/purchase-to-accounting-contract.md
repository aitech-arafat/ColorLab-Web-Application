# Purchase-to-Accounting Integration Contract (Phase 11 → Phase 12 Boundary)

This contract documents the handoff between **Phase 11 Supplier & Purchase Management** and **Phase 12 Accounting, Accounts Payable & Supplier Payments** for ColorLab Printers.

## 1. Scope Separation

- **Phase 11 Owns:**
  - Purchase Requisitions (`purchase_requisitions`, `purchase_requisition_items`)
  - Supplier Quotations & Landed Cost Comparison (`supplier_quotations`, `supplier_quotation_items`)
  - Purchase Orders (`purchase_orders`, `purchase_order_items`, `purchase_order_status_history`)
  - Goods Receipts & QC Receiving (`goods_receipts`, `goods_receipt_items`)
  - Supplier Invoices & 3-Way Matching (`supplier_invoices`, `supplier_invoice_items`)
  - Purchase Returns / Debit Requests (`purchase_returns`, `purchase_return_items`)
  - Supplier Master, Contacts, Addresses & Compliance Documents (`suppliers`, `supplier_contacts`, `supplier_addresses`, `supplier_documents`)
- **Deferred to Phase 12 (Not Implemented in Phase 11):**
  - General Ledger Journal Entries & Chart of Accounts (`account_ledgers`, `journal_entries`)
  - Accounts Payable Payment Vouchers, Bank/Cash Disbursements & Supplier Aging GL Reconciliation
  - Tax Withholding (AIT / VDS) GL Remittance Posting

## 2. 3-Way Matching Data Contract

Before a Supplier Invoice reaches `matched_approved` or `variance_approved`, `purchases.service.ts` validates and stores per-line matching metrics:

- **Ordered Quantity & Unit Price** (`purchase_order_items`)
- **Accepted Received Quantity** (`goods_receipt_items.accepted_qty`)
- **Invoiced Quantity & Unit Price** (`supplier_invoice_items`)
- **Variance Metrics:** `qty_variance`, `price_variance`, `tax_amount`, `other_charges`, `grand_total`, `match_status` (`pending`, `matched`, `variance_flagged`, `approved`, `rejected`)

Phase 12 Accounts Payable uses only invoices in `approved` status whose `match_status` is `matched` or explicitly variance-approved (`purchases.approve_over_receipt` / `purchases.approve_invoice`) as eligible payables.

## 3. Purchase Return & Debit Note Contract

- Each `purchase_returns` record links optionally to `purchase_order_id`, `goods_receipt_id`, and `supplier_invoice_id`.
- On dispatch/posting, inventory is decremented via `stock_movements` (`movement_type = 'return'`) and the return total (`total_return_amount`) is persisted for Phase 12 Debit Note / AP offset posting.

## 4. Dual-Control & Financial Security

- Self-approval on Purchase Orders (`created_by === approved_by`) is blocked server-side unless explicit bypass authority (`purchases.self_approve_po` / super-admin override) is configured.
- Monetary cost fields on POs, GRNs, supplier quotations, supplier invoices, and returns are masked to `null` when the caller lacks `purchases.view_costs` and `reports.view_financial`.
