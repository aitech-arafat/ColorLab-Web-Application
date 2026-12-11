# ColorLab Printers — CRM & Private Documents API Reference

## CRM Endpoints (`/api/v1/admin/crm`)
- `GET /api/v1/admin/crm/workspace` — KPI summary & recent communications scoped by `customers.view_all`
- `GET /api/v1/admin/crm/inquiries`, `POST /inquiries`, `PATCH /inquiries/:id` (`customers.manage_inquiries`)
- `POST /api/v1/admin/crm/inquiries/:id/create-quotation` — 1-click inquiry -> `custom_quotes` conversion
- `GET /api/v1/admin/crm/follow-ups`, `POST /follow-ups`, `POST /follow-ups/:id/complete`, `POST /follow-ups/:id/cancel` (`customers.manage_follow_ups`)
- `GET /api/v1/admin/crm/service-issues`, `POST /service-issues`, `PATCH /service-issues/:id`, `POST /service-issues/:id/resolve` (`customers.manage_service_issues`)

## Customer Communications & Private Documents (`/api/v1/admin/customers/:id`)
- `GET /communications`, `POST /communications` (supports optional atomic follow-up creation)
- `GET /documents`, `POST /documents` (`multipart/form-data`, magic-byte + size validated), `GET /documents/:docId/download`, `POST /documents/:docId/archive`
