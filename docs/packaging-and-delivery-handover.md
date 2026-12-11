# ColorLab Printers — Packaging Preparation & Delivery Handover

## Production Packages (`production_packages`)
Once a job card clears the Quality Release Gate (`qcGateCleared = true`):
- Packaging staff or managers (`production.complete` or `production.execute_tasks`) record parcel/carton manifests via `POST /api/v1/admin/production/job-cards/:jobCardId/packages` (`CLP-PKG-YYYY-NNNNNN`).
- Captures `packaging_type` (e.g., carton, bundle, roll tube, box), `units_per_package`, `package_count`, `total_packaged_quantity`, box dimensions (`length_cm`, `width_cm`, `height_cm`), `weight_kg`, and `packaging_material_notes`.
- Updates `job_cards.quantity_packaged` atomically inside `withTransaction()`.

## Quality & Completion Gate (`evaluateQualityAndCompletionGate`)
`POST /api/v1/admin/production/job-cards/:jobCardId/complete` (permission: `production.complete`) verifies all of the following before completing a batch:
1. Job card is not on hold (`is_on_hold = 0`).
2. Approved artwork contract remains valid when artwork is required.
3. At least one finalized passing QC record (`passed` or `conditional_pass`) exists (`FINAL_QC_PASS_REQUIRED`).
4. Zero open critical defects (`OPEN_CRITICAL_DEFECTS`) and zero open rework records (`OPEN_REWORK_TASKS`).
5. `quantity_completed > 0` and `quantity_packaged >= quantity_completed` (`PACKAGING_INCOMPLETE`).

Upon success:
- Transitions job card to `ready_for_dispatch`, sets `production_jobs.handover_ready = 1`, `handover_confirmed_at = UTC_TIMESTAMP()`, and `handover_confirmed_by`.
- Synchronizes `orders.production_status_contract = 'handover_ready'` and `orders.delivery_status_contract = 'ready_for_dispatch'` (plus order status `ready_for_delivery`) for Phase 13 Delivery Management pickup.
