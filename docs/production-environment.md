# ColorLab Printers — Production Environment Reference

Authoritative schema: `backend/src/config/env.ts` (validated via Zod at startup). Template: `.env.example`.

## Core Required Variables
| Variable | Purpose | Notes |
|---|---|---|
| `NODE_ENV` | Runtime mode | Must be `production` on hosting |
| `PORT` | HTTP listen port | Provided by hosting platform; do not hardcode |
| `APP_URL` | Canonical public origin | `https://colorlabprinters.com` (also used for CORS in prod) |
| `TZ` | Runtime timezone | `Asia/Dhaka` |
| `SESSION_SECRET` | Session & lock signing | Min 16 chars; use 32-byte random hex (64 chars) |
| `INSTALL_SETUP_SECRET` | Installer Step 1 secret | Min 16 chars; high-entropy random hex |
| `SETTINGS_ENCRYPTION_KEY` | AES-256-GCM settings encryption | Min 32 chars; 32-byte random hex (64 chars) |
| `DB_HOST` | MySQL hostname | Supplied by host (often `localhost`, not guaranteed) |
| `DB_PORT` | MySQL port | Default `3306` |
| `DB_NAME` | Prefixed database name | E.g. `cpaneluser_colorlab` |
| `DB_USER` | Prefixed database user | E.g. `cpaneluser_clapp` |
| `DB_PASSWORD` | Database password | Exact special-character round-trip supported |

## Key Optional Groups
- **Auth & Cookies:** `COOKIE_SECURE` (`auto`|`true`|`false`), `SESSION_IDLE_TTL_MINUTES` (`30`), `SESSION_ABSOLUTE_TTL_HOURS` (`12`), `REAUTH_TTL_MINUTES` (`15`), `PASSWORD_MIN_LENGTH` (`8`), `BCRYPT_ROUNDS` (`12`), `MAX_FAILED_LOGIN_ATTEMPTS` (`5`), `ACCOUNT_LOCK_MINUTES` (`15`).
- **SMTP Email:** `SMTP_HOST`, `SMTP_PORT` (`465`), `SMTP_SECURE` (`true`), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`.
- **SMS & WhatsApp (Optional):** `SMS_PROVIDER`, `SMS_API_URL`, `SMS_API_KEY`, `SMS_SENDER_ID`, `WHATSAPP_PROVIDER`, `WHATSAPP_API_URL`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_DEFAULT_NUMBER`.
- **Payment & Courier Webhooks (Optional):** `PAYMENT_WEBHOOK_SSLCOMMERZ_SECRET`, `PAYMENT_WEBHOOK_BKASH_SECRET`, `PAYMENT_WEBHOOK_NAGAD_SECRET`, `COURIER_WEBHOOK_SECRET_PATHAO`, `COURIER_WEBHOOK_SECRET_STEADFAST`, `COURIER_WEBHOOK_SECRET_REDX`.
- **Storage Paths & Limits:** `MEDIA_STORAGE_DIR`, `BRANDING_STORAGE_DIR`, `PRIVATE_UPLOAD_DIR`, `ARTWORK_STORAGE_DIR`, `CUSTOMER_DOCUMENTS_DIR`, `QC_EVIDENCE_DIR`, `INVENTORY_DOCUMENTS_DIR`, `PAYMENT_EVIDENCE_DIR`, `FINANCIAL_DOCUMENTS_DIR`, `DELIVERY_EVIDENCE_DIR`, `BACKUP_STORAGE_DIR`, plus `*_MAX_*` byte limits.
- **Document Numbering Prefixes:** `ORDER_NUMBER_PREFIX` (`CLP-ORD-`), `QUOTE_NUMBER_PREFIX` (`CLP-QTN-`), `ARTWORK_NUMBER_PREFIX` (`CLP-ART-`), `CUSTOMER_CODE_PREFIX` (`CLP-CUS-`), `INVOICE_NUMBER_PREFIX` (`CLP-INV-`), etc.
- **Queue & Maintenance:** `NOTIFICATION_QUEUE_BATCH_SIZE` (`25`), `NOTIFICATION_QUEUE_MAX_ATTEMPTS` (`4`), `NOTIFICATION_QUEUE_LEASE_SECONDS` (`120`), `MAINTENANCE_MODE_OVERRIDE` (`auto`|`true`|`false`).

## Precedence & Installer Safety
Hosting-managed environment variables take precedence over `.env` values read via `dotenv/config`. The installer writes `.env` atomically (`0600` permissions), refuses symlinks, preserves existing secrets, and quotes special characters safely for `dotenv.parse` round-tripping.
