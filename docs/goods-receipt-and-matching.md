# ColorLab Printers — Goods Receipt QC, Landed Cost & 3-Way Matching (Phase 11)

## Goods Receipts & Incoming QC (`createAndPostGoodsReceipt`)
1. **Over-Receipt Tolerance Enforcement (`evaluateGrnReceiptAgainstPo`):**
   - Compares `alreadyReceived + attemptReceive` against `orderedQty * (1 + grn_over_receipt_tolerance_percent / 100)`.
   - Over-receipts are blocked (`GRN_OVER_RECEIPT_BLOCKED`) unless the operator holds `purchases.approve_over_receipt`.
2. **Incoming Quality Inspection (`incoming_quality_inspections`):**
   - Enforces `acceptedQty + rejectedQty + quarantinedQty === receivedQty`.
   - Tracks printing-specific inspections (`gsmVerified`, `dimensionVerified`, `moistureVisualOk`).
   - **Quarantine Isolation:** Only `acceptedQty` enters usable warehouse stock via the immutable stock ledger (`purchase_grn`). `quarantinedQty` increments `stock_balances.quantity_quarantined` and creates a `quarantine_records` workflow case — quarantined goods are never issued to production unless explicitly resolved (`release_to_usable`, `scrap_writeoff`, or `return_to_vendor`).
3. **Landed Cost Allocation (`landed_cost_records`):**
   - Allocates freight, customs, loading/unloading, transport, or packing charges across accepted GRN lines `by_value` or `by_quantity` (`allocateLandedCost()`), computing `landed_unit_cost` prior to updating `inventory_batches` and `weighted_average` costs.

## 3-Way Supplier Invoice Matching (`evaluateThreeWayMatch`)
- Compares PO ordered quantity & PO unit price vs. GRN cumulative accepted quantity vs. Supplier Invoice billed quantity & unit price.
- Sets explicit statuses (`matched`, `quantity_mismatch`, `price_mismatch`, `quantity_and_price_mismatch`, `manual_override`).
- Discrepancy invoices require explicit confirmation on approval (`INVOICE_MATCH_DISCREPANCY`) and flag `accounting_posting_status = 'pending_phase12'` for Phase 12 Accounts Payable journal posting.
