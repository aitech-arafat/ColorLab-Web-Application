# ColorLab Printers — Production Staff Workspace (`My Work`)

Implemented in `frontend/src/pages/admin/production/ProductionStaffTab.tsx` inside `/admin/production?tab=my_work`.

## Role-First Entry & Strict Assignment Scoping
- Users holding `production.execute_tasks` without `production.view_all` (such as `production_staff`) land directly on the **My Work** workspace by default and see **only** job cards and tasks assigned directly to them (`assigned_to = userId` or `assigned_staff_id = userId` on tasks/schedules/rework).
- Unassigned job cards and other operators' private queues return HTTP `403 FORBIDDEN` when queried directly via `GET /api/v1/admin/production/jobs/:id`.

## Press-Floor Operations
- **Live Task Controls:** One-click Start (`in_progress`), Pause (`paused`), Resume (`in_progress`), Log Progress, Complete, and Flag Exception backed by `POST /api/v1/admin/production/tasks/:taskId/action`.
- **Quantity & Wastage Entry:** Operators record `processedQuantity`, `acceptedQuantity`, and `rejectedQuantity` subject to `reconcileProductionQuantities()`, and submit wastage logs without ever seeing confidential financial costs, customer totals, or supplier rates.
- **Printable A4 Job Card:** Operators can open the zero-PII printable shop-floor A4 job card directly from their assigned tasks.
