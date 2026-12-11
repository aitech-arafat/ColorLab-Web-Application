# ColorLab Printers — Production Execution, Task Lifecycle & Press Logging

## Production Task State Machine (`production_tasks`)
Managed via `validateTaskAction()` in `production.routing.ts` and `POST /api/v1/admin/production/tasks/:taskId/action`:
- **Allowed Statuses:** `pending`, `ready`, `in_progress`, `paused`, `completed`, `blocked`, `on_hold`, `exception`, `cancelled`.
- **Supported Actions:** `start`, `pause`, `resume`, `log_progress`, `complete`, `flag_exception`, `cancel`.
- **Elapsed Active Timing:** Tracks `started_at`, `paused_at`, `completed_at`, and accumulates elapsed runtime into `actual_duration_seconds` across pause/resume cycles.
- **Dependency Guard:** Sequential operations (`is_parallel_allowed = 0`) cannot start or complete while `depends_on_task_id` is incomplete (`TASK_DEPENDENCY_INCOMPLETE`).
- **Outsourced Operation Support:** Tasks support `is_outsourced`, `outsourced_supplier_name`, `outsourced_expected_return`, `outsourced_sent_qty`, and `outsourced_received_qty`.

## Quantity Reconciliation & Overproduction Control (`production.quantities.ts`)
`reconcileProductionQuantities()` enforces:
- Zero negative values (`NEGATIVE_QUANTITY_FORBIDDEN`).
- `accepted + rejected <= processed` per update (`ACCEPTED_REJECTED_EXCEEDS_PROCESSED`).
- Target output cap (`OVERPRODUCTION_EXCEEDS_TARGET`): output exceeding `quantity_target * (1 + max_overproduction_percent / 100)` is blocked unless governed by change control (`production_change_requests`).

## Append-Only Floor Logs (`production_logs` & `production_status_history`)
Every task action, stage transition, quantity log, and hold/resume writes an append-only row in `production_logs` and/or `production_status_history`. Corrections require a new compensating/referencing log row (`correction_of_log_id`, `correction_reason`)—existing logs are never overwritten or deleted.
