# ColorLab Printers — Financial Security & Internal Controls (Phase 12)

## 1. Access Control & Segregation of Duties (RBAC)
Phase 12 adds **22** granular financial permissions (bringing total unique RBAC permissions to **199** across the **11** predefined roles):
- **Segregation of Duties (Maker-Checker)**:
  - Manual journal entries exceeding threshold require separate approver (`accounting.approve_journal`).
  - Customer refunds require distinct requester (`payments.refund`), approver (`payments.approve_refund`), and executor (`payments.execute_refund`) unless `super_admin`.
  - Financial period closing/locking/reopening is restricted to `accounting.manage_periods`.
  - Journal reversals require explicit `accounting.reverse` permission with mandatory reason.

## 2. Cryptographic & Input Security Controls
- **HMAC-SHA256 Webhook Verification**: `/api/v1/payments/webhooks/:provider` verifies the raw request body (`req.rawBody` captured via `express.json({ verify })`) using constant-time `crypto.timingSafeEqual` against environment-stored secrets (`BKASH_WEBHOOK_SECRET`, `NAGAD_WEBHOOK_SECRET`, `SSLCOMMERZ_WEBHOOK_SECRET`, `ROCKET_WEBHOOK_SECRET`, `UPAY_WEBHOOK_SECRET`). Unconfigured secrets return `503`; invalid signatures return `401`.
- **Private Payment Evidence Confinement**: Customer-uploaded payment proofs are validated via magic-byte signatures (PDF/PNG/JPEG/WebP), renamed to UUIDs, stored outside public web paths (`STORAGE_ROOT/private/payment-evidence`), and streamed only via `/api/v1/payments/evidence/:uuid` after strict customer ownership or finance-admin RBAC verification with `path.resolve` + `path.sep` confinement checks.
- **CSV Formula Injection Neutralization**: All financial report CSV exports prefix cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`) and wrap with RFC 4180 escaping plus UTF-8 BOM.
- **CSRF & Rate Limiting**: Every state-changing financial route enforces `csrfProtection` (double-submit cookie/header). Evidence upload/download and gateway webhooks enforce dedicated rate limiters.
- **XSS-Safe Printable Documents**: All A4 printable HTML outputs (Invoices, Receipts, Accounting Vouchers) escape every dynamic field via `escapeHtml`.

## 3. Auditability
Every financial mutation writes an immutable trail in `accounting_audit_logs` capturing `actor_user_id`, `action_type`, `entity_type`, `entity_id`, `journal_entry_id`, `details`, `ip_address`, and `user_agent`.
