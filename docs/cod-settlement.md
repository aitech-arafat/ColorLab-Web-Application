# COD Collection, Custody & Settlement Workflow

1. **Eligible COD Calculation:** `calculateEligibleCodAmount()` prevents duplicate collection across multiple shipments by subtracting verified advances, allocated payments, credit notes, previously collected COD, and other active shipment COD commitments.
2. **Custody Separation:** Every collection explicitly tracks `custody_type` (`delivery_staff`, `courier`, `store_counter`) and starts as `pending_verification` until verified by authorized finance/operations staff.
3. **Accounting Handoff:** Reuses Phase 12 `postAccountingEventTx()` and `accountingService.recordPhase13CodSettlementHook()` with event mappings `cod_collected_courier`, `cod_collected_staff`, and `cod_staff_handover_posted`.
4. **Honest Reconciliation:** `reconcileCodSettlement()` reports `reconciled`, `partial`, `missing`, `over_remittance`, `under_remittance`, `unmatched`, `duplicate`, or `disputed` without inserting artificial balancing entries.
