# Business Settings & System Configuration (Phase 14)

- **Precedence Order:** `environment > installer > database > default > user_preference` (`resolveSettingWithPrecedence`).
- **Encryption & Masking:** Sensitive credentials use AES-256-GCM encrypted envelopes keyed by `SETTINGS_ENCRYPTION_KEY` from `.env` (outside the database). Admin APIs return masked previews only (`••••last4`).
- **Public Allowlist:** `GET /api/v1/public/settings` exposes only non-sensitive storefront values (`PUBLIC_SETTINGS_ALLOWLIST`) with URL validation and safe fallback to verified ColorLab defaults when MySQL is unavailable.
- **Branding Assets:** Magic-byte validation for PNG, JPEG, WebP, ICO, plus strict safe-SVG validation rejecting `<script>`, `<foreignObject>`, inline event handlers, and `javascript:` URIs. Served with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Security Minimums & Numbering:** Password length (`8–64`), idle timeout (`5–1440` min), failed logins (`3–20`), lockout (`1–1440` min). Document prefix updates detect collisions and never reset live sequence counters.
- **Storage, Backups & Maintenance:** Real filesystem storage inspection, honest cPanel backup instructions & history (`backup_records`) with sanitized config JSON export, health diagnostics preserving `503 DATABASE_UNAVAILABLE`, and controlled maintenance mode keeping health/auth/admin-settings recovery routes accessible.
