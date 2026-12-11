# ColorLab Printers — Admin Dashboard & Operational Reports

## Centralized Dashboard (`/admin`)
- Powered by `GET /api/v1/admin/dashboard/overview`, `/order-activity`, `/customer-activity`, `/quotation-summary`, `/artwork-summary`, and `/action-center`.
- **Zero Synthetic Data**: Returns live MySQL counts and `NULL`/zero empty states when no transactional rows exist; never renders fabricated charts.
- **Asia/Dhaka Windowing (`dashboard.dateRange.ts`)**: Converts Dhaka calendar boundaries (`today`, `yesterday`, `last_7_days`, `last_30_days`, `this_week` starting Saturday, `this_month`, `previous_month`, `this_year`, `custom` up to 366 days) into UTC SQL `DATETIME` parameters.
- **Action Center**: Surfaces actionable queues (`awaiting confirmation`, `unassigned artwork`, `overdue follow-ups`, `open service issues`, `low-stock`/future hooks) with direct target routes.

## Operational Reports (`/admin/reports`)
- Endpoint: `GET /api/v1/admin/reports/operational` (`reports.view_operational` or `reports.view_financial`).
- Provides order funnel counts, quotation conversion summaries, artwork turnaround states, customer group distribution, and top categories/products without exposing restricted financial totals unless `reports.view_financial` is granted.
