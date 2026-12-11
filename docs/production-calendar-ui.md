# ColorLab Printers — Production Calendar UI

Implemented in `frontend/src/pages/admin/production/ProductionCalendarTab.tsx` inside `/admin/production?tab=calendar`.

## Features
- **Asia/Dhaka Date Range Selector:** Defaults to the current press day / 7-day horizon in `Asia/Dhaka` (UTC+6) backed by `GET /api/v1/admin/production/calendar`.
- **Machine & Staff Slot Timeline:** Groups scheduled `production_schedules` blocks by date, machine, assigned operator, job card number, priority badge, and active hold/conflict indicators.
- **Maintenance & Downtime Overlays:** Displays overlapping `machine_availability_windows` visibly so planners avoid scheduling broken or servicing equipment.
- **Interactive Scheduling & Rescheduling:** Staff with `production.manage_schedules` can assign new slots or update times via `POST /api/v1/admin/production/schedules` and `PATCH /api/v1/admin/production/schedules/:scheduleId`. Hard conflicts display immediate bilingual server feedback; authorized `production.approve_corrections` managers may override soft conflicts with a documented reason.
- **Zero Fake Slots:** Empty calendars show an honest zero-state prompt with no synthetic demo schedules.
