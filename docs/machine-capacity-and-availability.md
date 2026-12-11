# ColorLab Printers — Machine Capacity & Availability Management

## Extended Machine Master (`printing_machines`)
Phase 10 extends the Phase 06 `printing_machines` table in `0024_production_management_workflow.sql`:
- `machine_category`: `offset_press`, `digital_press`, `large_format_printer`, `cutting_machine`, `lamination_machine`, `binding_machine`, `die_cutting_machine`, `packaging_equipment`, `other`.
- `operating_status`: `available`, `scheduled`, `in_operation`, `temporarily_unavailable`, `under_maintenance`, `out_of_service`.
- **Capacity & Setup Metadata:** `capacity_per_hour`, `capacity_unit`, `setup_duration_minutes`, `max_width_inch`, `max_height_inch`, `min_gsm`, `max_gsm`, `operating_hours_json`, `operating_instructions`, and `maintenance_notes`.

## Availability & Downtime Windows (`machine_availability_windows`)
- Staff with `production.manage_machines` can:
  - Update machine status, hourly capacity, setup minutes, and instructions (`PATCH /api/v1/admin/production/machines/:machineId`).
  - Log maintenance, breakdown, power interruption, or temporary downtime intervals (`POST /api/v1/admin/production/machines/:machineId/windows`).
  - Resolve active windows with resolution notes (`PATCH /api/v1/admin/production/machine-windows/:windowId`).
- Active windows automatically prevent double-booking during schedule validation (`MACHINE_MAINTENANCE_OR_DOWNTIME`).
- Per Zero Synthetic Data Policy, `0011_phase10_production_permissions.sql` inserts **zero** dummy machines; real shop equipment is configured by ColorLab Printers management.
