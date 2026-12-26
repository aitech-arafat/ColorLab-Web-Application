# ColorLab Printers — cPanel Shared Hosting Deployment Guide

## Provisional Hosting Compatibility
- **Node.js:** 22 LTS preferred (20+ LTS supported via cPanel "Setup Node.js App")
- **Database:** MySQL 8+ or compatible MariaDB via phpMyAdmin (`InnoDB`, `utf8mb4_unicode_ci`)
- **Startup File:** `dist/server.js` (compiled from `server.ts`)
- **No Root / SSH / Redis / Docker / Cron Required:** Single-process Express serves `/api/v1` and built static files (`dist/public`).

## Database & Build Preparation
1. Run `npm install` and `npm run build` to compile React assets (`dist/public/`) and backend TypeScript (`dist/`).
2. Never upload `.env`, `node_modules/`, or test secrets.
3. Configure environment variables (`NODE_ENV=production`, `APP_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `SESSION_SECRET`, `INSTALL_SETUP_SECRET`, `COOKIE_SECURE`, `MEDIA_STORAGE_DIR`, `PRIVATE_UPLOAD_DIR`, `ARTWORK_STORAGE_DIR`, `CUSTOMER_DOCUMENTS_DIR`, `QC_EVIDENCE_DIR`, `INVENTORY_DOCUMENTS_DIR`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`) inside cPanel's Node.js Application environment settings. Ensure `MEDIA_STORAGE_DIR` (`storage/media`), `ARTWORK_STORAGE_DIR` (`storage/private/artwork`), `CUSTOMER_DOCUMENTS_DIR` (`storage/private/customer-documents`), `QC_EVIDENCE_DIR` (`storage/private/qc-evidence`), and `INVENTORY_DOCUMENTS_DIR` (`storage/private/inventory-documents`) point to writable directories outside `dist/` so uploaded media, artwork, customer documents, QC evidence, and supplier/inventory documents survive rebuilds. `SESSION_SECRET` also signs tamper-evident Phase 06 `pricing_snapshots` integrity hashes.
4. Primary setup (Phase 15): run the `/install` wizard over HTTPS. Optional manual recovery: import `deployment/sql/colorlab_printers_install.sql` (containing migrations `0001`–`0025` and baseline seeders `0001`–`0012`) into your cPanel-created database via **phpMyAdmin** (see `docs/database-testing.md`), then configure paper, press, finishing, rule, tax, and discount rates in `/admin/pricing` and set `inventory_valuation_method` (`weighted_average` or `fifo`) in inventory policy settings.
