# ColorLab Printers — Production Scheduling & Conflict Detection

## Timezone & Operating Hours Standard
All press floor scheduling dates and shop operating hours evaluate under **`Asia/Dhaka` (UTC+6)** via `getDhakaHourMinuteWeekday()` while storing UTC timestamps in MySQL `DATETIME`. Default shop window (`09:00`–`21:00`) is configurable via `settings` (`shop_operating_start_hour`, `shop_operating_end_hour`) or per machine (`printing_machines.operating_hours_json`).

## Conflict Detection (`detectScheduleConflicts`)
Executed on `POST /api/v1/admin/production/schedules` and `PATCH /api/v1/admin/production/schedules/:scheduleId`:
- **Hard Conflicts (Blocked with HTTP `409`):**
  - `END_BEFORE_START` or invalid datetime window.
  - `JOB_CARD_ON_HOLD` — Held job cards cannot be scheduled.
  - `MACHINE_INCOMPATIBLE_OR_DOWN` — Machine inactive, `under_maintenance`, `out_of_service`, wrong printing technology, or undersized maximum sheet capacity.
  - `MACHINE_MAINTENANCE_OR_DOWNTIME` — Overlap against `machine_availability_windows`.
  - `MACHINE_DOUBLE_BOOKED` — Overlap against active `production_schedules` on the same machine.
  - `STAFF_DOUBLE_BOOKED` — Overlap against active `production_schedules` for the same assigned operator.
- **Soft Conflicts (Overrideable with `production.approve_corrections` + documented `conflictOverrideReason`):**
  - `JOB_NOT_RELEASE_ELIGIBLE` (draft planning slot prior to artwork/advance clearance).
  - `DEPENDENCY_TASK_INCOMPLETE`.
  - `CLOSED_OPERATING_DAY` or `OUTSIDE_OPERATING_HOURS`.

## Capacity Duration Calculation (`estimateProductionDurationMinutes`)
- Uses `decimal.js`: `setupDurationMinutes + ceil(workloadUnits / capacityPerHour * 60)` (minimum `15` minutes when configured).
- When `capacityPerHour` is missing or `<= 0`, returns `status: 'unavailable'` honestly without synthetic runtime estimates.
