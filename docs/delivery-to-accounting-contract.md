# ColorLab Printers — Phase 13 Delivery-to-Accounting Integration Contract

## 1. Scope Boundary
Phase 12 intentionally does **NOT** implement Delivery Shipments, Courier Dispatch, Rider App, or Delivery Tracking UI (`delivery` remains a Phase 13 module). This contract specifies the exact transactional accounting hooks ready for Phase 13 to invoke inside MySQL transactions.

## 2. COD Collection & Rider Settlement Hook
Phase 12 exposes `accountingService.recordPhase13CodSettlementHook(conn, params)` and the `cod_settlement_posted` event mapping (`accounting_event_mappings`):
- **Trigger**: When Phase 13 Delivery reconciles a rider/courier COD handover batch to Cash Counter (`1010`) or Bank (`1020`).
- **Expected Accounting Entry**:
  - `Dr Cash / Bank Payment Account` (amount handed over by rider/courier)
  - `Cr Accounts Receivable Control (1100)` (attributed to `party_type = 'customer'`, `party_id = customerId`)
- **Idempotency Key Format**: `delivery-cod:<shipmentId>:<settlementBatchId>`

## 3. Finished Goods Dispatch & COGS Recognition Hook
Phase 12 seeds the `delivery_cogs_recognized` event mapping (`Dr 5010 Direct Material COGS` / `Cr 1240 Finished Goods Inventory`) gated by `inventory_valuation_method`:
- **Trigger**: When Phase 13 marks a shipment as `delivered` (or `dispatched` per `cogs_recognition_trigger` setting).
- **Bridge Function**: Call `postAccountingEventTx(conn, { eventKey: 'delivery_cogs_recognized', idempotencyKey: 'delivery-cogs:<shipmentId>', ... })`.
- **Policy Guard**: If `inventory_valuation_method` is `'unconfigured'`, `postAccountingEventTx` records `accounting_events.status = 'unmapped'` cleanly without blocking physical delivery or fabricating unit costs.

## 4. Delivery Charge Revenue Alignment
- Commercial Sales Invoices (`sales_invoices.delivery_charge`) credit `4020 Delivery Charge Income` upon invoice issuance.
- Any post-invoice courier fee paid to third-party logistics providers is recorded via Operating Expenses (`6040 Marketing & Delivery Expenses`).
