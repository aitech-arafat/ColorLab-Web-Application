# ColorLab Printers — Customer Payment Terms

- Configurable per-customer payment terms persisted on `customers` and governed via `PATCH /api/v1/admin/customers/:id/payment-terms` (`customers.manage_payment_terms`).
- **Supported Terms (`payment_term_type`):**
  - `advance_required` (custom `default_advance_percent`, e.g., 50% advance before printing)
  - `full_advance` (100% upfront prior to prepress/production)
  - `cash_on_delivery` (COD)
  - `net_days` (e.g., Net 15 / Net 30 commercial corporate invoicing with `payment_term_days`)
  - `custom`
- Every change writes an immutable before/after record to `system_audit_logs` and requires authenticated CSRF protection.
