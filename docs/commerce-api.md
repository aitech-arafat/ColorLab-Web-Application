# ColorLab Printers — Phase 07 Commerce REST API Reference

Base URL: `/api/v1`

## Cart & Checkout (Public / Authenticated)
- `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:id`, `DELETE /cart/items/:id`, `POST /cart/clear`
- `POST /cart/coupon`, `DELETE /cart/coupon`
- `GET /checkout/options`, `POST /checkout/preview`, `POST /checkout/place-order`

## Customer Portal (Authenticated)
- `GET/POST /customer/addresses`, `PATCH/DELETE /customer/addresses/:id`
- `GET /customer/orders`, `GET /customer/orders/:id`, `GET /customer/orders/:id/document`
- `POST /customer/orders/:id/cancel-request`, `POST /customer/orders/:id/reorder`
- `GET /customer/quotations`, `GET /customer/quotations/:id`, `GET /customer/quotations/:id/document`
- `POST /customer/quotations/:id/decision`, `POST /customer/quotations/:id/convert`

## Public Quotations
- `POST /quotations`, `POST /quotations/:id/attachments` (CSRF + signed `uploadToken`), `GET /quotations/attachments/:attachmentId` (Auth + owner/staff permission verified)

## Admin ERP (Authenticated + RBAC + CSRF)
- `GET /admin/orders/summary`, `GET /admin/orders`, `POST /admin/orders`, `GET /admin/orders/:id`, `GET /admin/orders/:id/document`
- `PATCH /admin/orders/:id/status`, `POST /admin/orders/:id/notes`, `POST /admin/orders/:id/adjustments`, `PATCH /admin/orders/:id/assign`, `POST /admin/orders/:id/cancellations/:cancelId/decision`
- `GET/POST /admin/quotations`, `GET /admin/quotations/:id`, `GET /admin/quotations/:id/document`, `PATCH /admin/quotations/:id`, `POST /admin/quotations/:id/convert`
- `GET /admin/coupons`, `GET /admin/coupons/redemptions`, `GET /admin/coupons/:id`, `POST/PATCH /admin/coupons`
