# Inventory-to-Delivery Integration Contract (Phase 11 → Phase 13 Boundary)

This contract defines the data interface between **Phase 11 Inventory & Warehouse Management** (and Phase 10 Production) and **Phase 13 Courier, Dispatch & Delivery Shipments** for ColorLab Printers.

## 1. Scope Separation

- **Phase 11 Owns:**
  - Physical warehouse topology (`warehouses`, `warehouse_locations`, `warehouse_staff_assignments`)
  - Packaging material & finished-goods stock balances (`stock_balances`, `inventory_location_balances`, `finished_goods_receipts`, `stock_movements`)
  - Inter-warehouse transfers (`stock_transfers`, `stock_transfer_items`)
  - Outsourced printing service PO tracking (`purchase_orders.is_outsourced_printing`)
- **Deferred to Phase 13 (Not Implemented in Phase 11):**
  - Customer Delivery Challans, Courier Consignments, Rider Dispatch & Proof-of-Delivery (`shipments`, `shipment_items`, `delivery_attempts`)

## 2. Warehouse Dispatch Readiness Signals

Phase 13 Delivery modules will consume the following Phase 11 read endpoints/structures:

1. **Dispatch Warehouse Lookup:** Active dispatch locations from `warehouses` (filtered by `is_active = 1`, `is_archived = 0`, `warehouse_type`, address, contact phone, and assigned warehouse staff).
2. **Packaging & Consumable Deduction:** Outbound dispatch packing materials (cartons, shrink wrap, labels) can issue `stock_movements` (`movement_type = 'production_consumption'` or `'stock_adjustment'` with `reference_type = 'shipment'`) against `warehouse_id` and `location_id`.
3. **Finished Goods Stock Verification (Stock-Based Products):** For stock-held catalog items and `finished_goods_receipts`, Phase 13 verifies available dispatch stock via `stock_balances` (`on_hand_qty - reserved_qty`) at the fulfillment warehouse before shipment dispatch.
4. **Outsourced Print Receiving:** When vendor-printed jobs arrive at a warehouse via Phase 11 GRN (`goods_receipts`), `goods_receipt_items.accepted_qty` updates warehouse availability so Phase 10 QC and Phase 13 Dispatch can proceed without blind stock gaps.
