# ColorLab Printers — Cart, Checkout, Order & Quotation Security

## Server-Authoritative Pricing & Totals
- Cart pricing, discount calculation, coupon eligibility, tax, delivery charges, and advance payment policies are computed strictly on the backend; client-submitted price fields are ignored.
- Internal production costs (`internal_cost_snapshot_json`) are stripped unless the authenticated staff user holds `pricing.view_costs`.

## CSRF, Idempotency & Ownership Enforcement
- All mutating endpoints (`POST`, `PATCH`, `PUT`, `DELETE`) enforce double-submit CSRF tokens (`X-CSRF-Token`).
- `POST /checkout/place-order` enforces `checkout_idempotency_keys` locking to prevent double orders on network retries.
- Customer order, quotation, and address endpoints verify record ownership (`customer_id`) on the server and deny cross-customer access (`403`/`404`).

## Private Attachment Storage & Printable HTML Hardening
- Quotation reference attachments reside outside `public/` under `PRIVATE_UPLOAD_DIR/quotations` with canonical path traversal checks (`resolveSafeQuoteFilePath`), magic-byte MIME validation (`%PDF`, PNG, JPEG, WebP, ZIP, AI/EPS), SHA-256 hashing, and `X-Content-Type-Options: nosniff` downloads.
- Printable order/quotation HTML documents sanitize and HTML-escape every user-supplied field (`escapeHtml`).
