# ColorLab Printers — Admin ERP API Reference

All endpoints require an active authenticated staff session (`authenticateOptional`, `requireAuth`, `requireActiveAccount`), specific granular RBAC permissions, and `X-CSRF-Token` on all mutating routes.

## Dashboard, Search, Notifications, Audit & Reports
- `GET /api/v1/admin/dashboard/overview?preset=...&from=...&to=...` — Role-scoped KPIs & accounting guard (`dashboard.view` / `reports.view_operational` / `reports.view_financial`)
- `GET /api/v1/admin/dashboard/order-activity` — Daily order volume & status counts (`dashboard.view` / `orders.view_all` / `orders.view_own`)
- `GET /api/v1/admin/dashboard/customer-activity` — New registrations, order frequency & group performance
- `GET /api/v1/admin/dashboard/quotation-summary` — Status funnel & quote conversion trend
- `GET /api/v1/admin/dashboard/artwork-summary` — 6-stage queue & designer workload
- `GET /api/v1/admin/dashboard/action-center` — Prioritized actionable queues with direct `targetRoute`
- `GET /api/v1/admin/search?q=...` — Scoped global workspace search across 7 entity groups
- `GET /api/v1/admin/notifications`, `POST /api/v1/admin/notifications/:id/read`, `POST /api/v1/admin/notifications/read-all`
- `GET /api/v1/admin/audit-logs?source=all|system|activity|security&q=...&page=...` (`audit.view`)
- `GET /api/v1/admin/reports/operational?preset=...` (`reports.view_operational` / `reports.view_financial`)
