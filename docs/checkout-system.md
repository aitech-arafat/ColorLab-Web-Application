# ColorLab Printers — Checkout System & Bangladesh Addresses

## Checkout Eligibility & Guest Policy
- `GET /api/v1/checkout/options` exposes active delivery methods, delivery zones, payment methods, Bangladesh divisions & districts, and saved customer addresses.
- `guest_checkout_enabled` setting controls guest ordering (`0` by default): when `0`, unauthenticated checkout submits return HTTP `401` and the storefront directs customers to `/login?redirect=/checkout` while retaining their cart cookie for seamless post-login merge.

## Server-Side Preview & Idempotent Order Placement
- `POST /api/v1/checkout/preview` validates blockers (empty cart, unpriced/manual quote items, missing delivery method) and computes subtotal, item discounts, coupon discount, delivery charge, tax, grand total, and required advance payment (`advance_payment_policies`).
- `POST /api/v1/checkout/place-order` enforces `termsAccepted: true`, re-evaluates all pricing & coupons inside a single `withTransaction`, acquires `checkout_idempotency_keys` lock per cart/key to prevent duplicate order creation, allocates an atomic `CLP-ORD-YYYY-NNNNNN` number (`document_sequences`), snapshots billing/shipping addresses, records coupon redemptions, clears/converts the active cart, and inserts initial `order_status_history`.

## Saved Bangladesh Addresses
- Customer addresses (`customer_addresses`) support Bangladesh divisions, districts, upazilas/thanas, normalized local mobile numbers (`01XXXXXXXXX`), and independent default billing/delivery selections.
