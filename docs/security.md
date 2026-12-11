# ColorLab Printers — Application Security Controls (Phase 03)

## 1. Verified Safeguards
- **Secrets Isolation:** Database credentials, SMTP credentials, and `SESSION_SECRET` remain exclusively on the Node.js server (`process.env`).
- **Parameterized SQL:** All MySQL operations in `AuthRepository`, `UsersRepository`, and `RolesRepository` use prepared placeholders (`?`) via `mysql2/promise` (`multipleStatements: false`).
- **CSRF Protection:** State-changing API routes (`POST`, `PUT`, `PATCH`, `DELETE`) verify an HMAC-signed `HttpOnly` cookie (`cl_csrf`) paired with an `X-CSRF-Token` request header issued by `GET /api/v1/auth/csrf-token`.
- **Rate Limiting & Lockout:** Bounded in-memory rate limiters protect `/api/v1/auth/login`, `/register`, `/verify-email`, `/resend-verification`, `/forgot-password`, and `/reset-password`; repeated failed logins temporarily lock the account (`MAX_FAILED_LOGIN_ATTEMPTS`, `ACCOUNT_LOCK_MINUTES`).
- **Enumeration Prevention:** Login returns generic `Invalid email or password`; forgot-password and resend-verification return constant neutral messages.
- **Audit Redaction:** `redactSensitiveData()` strips keys matching `password`, `secret`, `token`, `hash`, `authorization`, `cookie`, and `smtp_pass` before recording audit metadata.
- **XSS Protection:** HTML email templates and printable order/quotation HTML documents escape all user-provided strings (`escapeHtml`) and strip active markup (`sanitizePlainText`).
- **Private Uploads & Path Traversal Defense:** Quotation reference files are stored outside `public/` under `PRIVATE_UPLOAD_DIR/quotations` using random filenames, strict extension + magic-byte validation (`%PDF`, PNG, JPEG, WebP, ZIP, AI, EPS), SHA-256 checksums, and canonical path containment (`resolveSafeQuoteFilePath`).
- **Checkout Idempotency & Concurrency Locks:** Atomic `document_sequences` `FOR UPDATE` locking and `checkout_idempotency_keys` prevent duplicate orders or overspent coupon redemptions under concurrent load.
