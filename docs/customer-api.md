# ColorLab Printers — Customer Management & Customer Portal API Reference

## Admin Customer Directory, Groups & 360° APIs (`/api/v1/admin`)
- `GET /api/v1/admin/customers`, `POST /api/v1/admin/customers`, `POST /api/v1/admin/customers/duplicate-check`
- `GET /api/v1/admin/customers/export` (UTF-8 BOM CSV with formula neutralization)
- `POST /api/v1/admin/customers/import/preview`, `POST /api/v1/admin/customers/import/confirm` (`customers.import`)
- `POST /api/v1/admin/customers/bulk-actions`
- `GET /api/v1/admin/customers/:id`, `PATCH /api/v1/admin/customers/:id`, `POST .../:id/archive`, `POST .../:id/restore`, `POST .../:id/assign`
- `PATCH /api/v1/admin/customers/:id/payment-terms` (`customers.manage_payment_terms`)
- `POST /api/v1/admin/customers/:id/credit-decision` (`customers.approve_credit` + Phase 12 readiness guard)
- `POST /api/v1/admin/customers/:id/link-account` (`customers.link_account`)
- `GET/POST/PATCH/DELETE /api/v1/admin/customers/:id/contacts` & `/addresses` & `/notes` & `/special-pricing`
- `GET /api/v1/admin/customers/:id/orders`, `/quotations`, `/artwork`, `/payments`, `/activity`
- `GET/POST/PATCH /api/v1/admin/customer-groups`, `POST .../:id/archive`, `POST .../:id/restore`, `POST .../:id/special-pricing`
- `GET/POST/PATCH /api/v1/admin/customer-classifications`

## Customer Portal Self-Service APIs (`/api/v1/customer`)
- `GET /api/v1/customer/overview`, `GET /api/v1/customer/profile`, `PATCH /api/v1/customer/profile`
- `GET /api/v1/customer/notifications`, `POST /api/v1/customer/notifications/:id/read`, `POST /api/v1/customer/notifications/read-all`
