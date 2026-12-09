# ColorLab Printers — cPanel SMTP Email Configuration (Phase 03)

## 1. Configuration Variables
Configure these server-side environment variables in cPanel Node.js App settings or local `.env`:
- `SMTP_HOST` (e.g. `mail.colorlabprinters.com`)
- `SMTP_PORT` (`465` for SSL/TLS or `587` for STARTTLS)
- `SMTP_SECURE` (`true` for port 465, `false` for STARTTLS port 587)
- `SMTP_USER`
- `SMTP_PASSWORD`
- `SMTP_FROM_EMAIL` (e.g. `noreply@colorlabprinters.com`)
- `SMTP_FROM_NAME` (`ColorLab Printers`)
- `APP_URL` (base URL used to generate verification, reset, and invitation links)

## 2. Unconfigured SMTP Behavior
When `SMTP_HOST`, `SMTP_USER`, or `SMTP_PASSWORD` is absent:
- `backend/src/utils/mailer.ts` returns `{ sent: false, smtpConfigured: false, reason: 'SMTP_NOT_CONFIGURED' }`.
- Registration and recovery routes never fabricate email delivery or expose raw verification/reset tokens in production responses.
- `/api/v1/system/overview` exposes `smtpConfigured: false` honestly so admins know email setup is pending.
