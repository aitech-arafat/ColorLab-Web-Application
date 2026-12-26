# ColorLab Printers — Post-Installation Security Checklist

Complete immediately after Step 7 of `/install`:
- [ ] Re-open `/install` and confirm permanent lock message is displayed.
- [ ] Verify `POST /api/v1/install/*` setup endpoints return `410 INSTALLER_LOCKED`.
- [ ] Confirm `backend/storage/private/installed.lock.json` exists with restrictive permissions (`0600`) and is **outside** `public_html`.
- [ ] Confirm MySQL contains the installation metadata flag (`installed = true`).
- [ ] Restart Node.js app and confirm `/api/v1/ready` returns `200 OK` and `/install` stays locked.
- [ ] Verify HTTPS certificate is active and HTTP redirects to HTTPS (`COOKIE_SECURE=auto` or `true`).
- [ ] Verify `.env`, `storage/private/*`, and `backend/storage/private/*` are **not** publicly downloadable.
- [ ] Save offline encrypted backups of `.env`, `SESSION_SECRET`, `SETTINGS_ENCRYPTION_KEY`, and `installed.lock.json`.
- [ ] Review initial Super Admin account and role permission assignments in Admin ERP.
- [ ] Configure real business phone, email, address, and accounting/inventory opening policies before live transactions.
- [ ] Delete the uploaded ZIP archive from the server after extraction.
