# Phase 13 — Delivery API Reference (`/api/v1`)

## Public Endpoints
- `GET /api/v1/public/delivery/methods` — Active customer-visible methods and zones.
- `POST /api/v1/public/delivery/quote` — Server-side decimal-safe delivery charge calculation (returns `quotation_required` when unconfigured).
- `POST /api/v1/public/tracking` — Rate-limited (20 req/min) lookup by opaque `token` OR (`shipmentNumber` + `phoneLast4`). PII redacted.

## Webhook & Private Evidence
- `POST /api/v1/webhooks/couriers/:providerCode` — HMAC-SHA256 signature + timestamp replay protection (5-minute window).
- `GET /api/v1/delivery/evidence/:uuid` — Authenticated private storage streaming (`delivery.view_evidence`, `delivery.view_all`, or assigned staff).

## Customer Portal (`/api/v1/customer/shipments`)
- `GET /` — Own shipments list.
- `GET /:id` — Own shipment detail with customer-visible timeline.
- `GET /:id/challan/print?lang=en|bn` — Printable bilingual delivery challan.
- `POST /:id/return-request` — Submit return request (CSRF protected).

## Delivery Staff Mobile Workspace (`/api/v1/delivery-staff`)
- `GET /my-shipments`, `GET /my-shipments/:id` — Assignment-scoped views.
- `POST /my-shipments/:id/pickup`, `/attempt`, `/complete`, `/cod-collection` — Field actions.

## Admin ERP (`/api/v1/admin/delivery`)
- Overview & Ready Orders: `GET /overview`, `GET /ready-orders`
- Shipments: `GET /shipments`, `POST /shipments`, `GET /shipments/:id`, `/assign`, `/schedule`, `/dispatch`, `/status`, `/attempt`, `/complete`, `/cancel`, `/evidence`, `/book-courier`, `/book-courier-auto`, `/label/print`, `/challan/print`
- Manifests: `POST /manifests`, `GET /manifests/:id/print`
- Configuration: `/config/methods`, `/config/zones`, `/config/pricing-rules`, `/config/failure-reasons`, `/couriers`, `/staff`
- COD & Settlements: `/cod/collections`, `/cod/collections/:id/verify`, `/cod/handovers`, `/cod/settlements`
- Returns, Incidents, Reports & Audit: `/returns`, `/returns/:id/inspect`, `/incidents`, `/reports`, `/reports/export.csv`, `/audit-logs`
