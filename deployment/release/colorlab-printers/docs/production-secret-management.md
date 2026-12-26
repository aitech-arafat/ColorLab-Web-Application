# ColorLab Printers — Production Secret Management

## Generating High-Entropy Secrets
Run locally or on the server once per secret (never reuse the same value across keys):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Generate **three** distinct values for:
1. `SESSION_SECRET` (signs sessions and installer lock payload).
2. `INSTALL_SETUP_SECRET` (authorizes `/install` Step 1; constant-time checked).
3. `SETTINGS_ENCRYPTION_KEY` (AES-256-GCM encryption for sensitive DB-stored provider credentials).

## Security & Backup Rules
- **Never** include real `.env` files or secrets inside release archives or Git.
- **Never** expose secrets in `VITE_*` frontend variables.
- Store `.env` outside `public_html` with mode `0600` (owner read/write only).
- **Back up offline securely:** Keep an encrypted offline copy of `SESSION_SECRET`, `SETTINGS_ENCRYPTION_KEY`, and your DB credentials.
- **Do NOT delete `SESSION_SECRET`** after installation if it signed `backend/storage/private/installed.lock.json` — doing so breaks lock signature verification.
- **Do NOT rotate `SETTINGS_ENCRYPTION_KEY`** without first decrypting/re-encrypting encrypted settings rows.
- `INSTALL_SETUP_SECRET` cannot reopen a locked installer; after Phase 17C confirms permanent locking, you may optionally rotate it to a fresh random secret if desired (do not leave it empty if your panel expects non-empty values).
