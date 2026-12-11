# ColorLab Printers — 10-Stage Production Workflow & Hold Governance

## Canonical 10 Production Stages (`production_stages`)
Phase 10 preserves the 10-stage manufacturing pipeline (`0002_workflow_definitions.sql` + `production.workflow.ts`):
1. `pre_press` — Pre-Press Preparation
2. `design_approval` — Design Verification
3. `plate_setup` — Plate & Press Setup
4. `printing` — Printing In Progress
5. `cutting` — Cutting & Trimming
6. `lamination` — Lamination & Coating
7. `binding_finishing` — Binding & Finishing
8. `quality_check` — Quality Control Inspection
9. `packaging` — Packaging Preparation
10. `ready_for_dispatch` — Ready for Dispatch Handover

## Workflow Gates (`validateProductionStageTransition`)
- **Hold Freeze:** Any job card with `is_on_hold = 1` blocks forward or backward stage transitions (`JOB_CARD_ON_HOLD`).
- **Artwork Production Release Gate:** Advancing to `plate_setup` or later when `requiresArtwork` is true requires a verified approved artwork package (`ARTWORK_GATE_REQUIRED`).
- **Mandatory Task Completion:** Advancing forward requires `0` pending mandatory tasks in the outgoing stage unless an authorized user with `production.approve_corrections` supplies a documented override.
- **Quality Release Gate:** Entering `packaging` or `ready_for_dispatch` requires a finalized passing QC record (`QUALITY_GATE_REQUIRED`) and zero unresolved critical defects or open rework tasks (`OPEN_DEFECTS_OR_REWORK_BLOCKING`).
- **Controlled Regression:** Moving backward for rework requires a documented reason (`REGRESSION_REASON_REQUIRED`).
- **Order Status Synchronization:** `mapProductionStageToOrderStatus()` updates parent order statuses (`production_queued`, `printing`, `finishing`, `quality_check`, `ready_for_delivery`, `on_hold`) and writes audit history rows.
- **Production Holds & Resume:** `POST /job-cards/:jobCardId/hold` records hold reason codes (`machine_breakdown`, `material_shortage`, `power_interruption`, `artwork_correction`, `staff_unavailability`, `quality_issue`, `order_hold`); `POST /job-cards/:jobCardId/resume` validates resolution before resuming.
