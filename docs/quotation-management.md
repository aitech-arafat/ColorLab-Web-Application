# ColorLab Printers — Custom Quotation Management

## Public & Customer Flow
- Public customers and logged-in clients submit custom print requests via `POST /api/v1/quotations` (`CLP-QTN-YYYY-NNNNNN`) and upload artwork/specification reference files securely to private disk storage via `POST /api/v1/quotations/:id/attachments`.
- Once staff publish a quote version (`status = 'quoted'`), customers review pricing, payment terms, and validity (`valid_until`, evaluated in `Asia/Dhaka` end-of-day) in Customer Portal (`My Quotations`).
- Customers may **Accept**, **Request Revision**, or **Reject** active non-expired quotes, and convert accepted quotes once into a live order (`converted_order_id` uniqueness enforced).

## Admin Estimator & Versioning
- Staff build multi-item quotes at `/admin/quotations`, optionally invoking Phase 06 Dynamic Pricing (`calculateInternalPrice`) per catalog item.
- Publishing creates an immutable snapshot in `quotation_versions` (`v1`, `v2`, ...) preserving exact pricing, advance policy, and validity history.
