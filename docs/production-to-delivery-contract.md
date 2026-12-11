# ColorLab Printers — Production-to-Delivery Boundary Contract (Phase 10 -> Phase 13)

Phase 10 prepares verified finished goods for Phase 13 Delivery Management without prematurely implementing Phase 13 Shipment Dispatch, Couriers, or Rider POD.

## Handover Data Contract
When `POST /api/v1/admin/production/job-cards/:jobCardId/complete` passes the Quality & Completion Gate:
1. **Package Manifests (`production_packages`):** One or more numbered manifests (`CLP-PKG-YYYY-NNNNNN`) record `packaging_type`, `package_count`, `units_per_package`, `total_packaged_quantity`, carton `length_cm` / `width_cm` / `height_cm`, and `weight_kg` for courier/rider sizing.
2. **Job Handover Flags:** Sets `job_cards.current_stage_key = 'ready_for_dispatch'`, `job_cards.quantity_delivery_ready = quantity_completed`, `production_jobs.handover_ready = 1`, `handover_confirmed_at`, and `handover_notes`.
3. **Order Contract Synchronization:** Updates parent order row:
   - `orders.production_status_contract = 'handover_ready'`
   - `orders.delivery_status_contract = 'ready_for_dispatch'`
   - `orders.status_key = 'ready_for_delivery'` (recording `order_status_history`).
4. **Delivery Readiness Query:** Phase 13 Shipment creation queries orders where `delivery_status_contract = 'ready_for_dispatch'` and reads package counts/dimensions/weights directly from `production_packages`.
