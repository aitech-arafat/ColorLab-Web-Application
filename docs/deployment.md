# ColorLab Printers — cPanel Shared Hosting Deployment Guide

## Provisional Hosting Compatibility
- **Node.js:** 22 LTS preferred (20+ LTS supported via cPanel "Setup Node.js App")
- **Database:** MySQL 8+ or compatible MariaDB via phpMyAdmin (`InnoDB`, `utf8mb4_unicode_ci`)
- **Startup File:** `dist/server.js` (compiled from `server.ts`)
- **No Root / SSH / Redis / Docker / Cron Required:** Single-process Express serves `/api/v1` and built static files (`dist/public`).

## Database & Build Preparation
1. Run `npm install` and `npm run build` to compile React assets (`dist/public/`) and backend TypeScript (`dist/`).
2. Never upload `.env`, `node_modules/`, or test secrets.
3. Configure environment variables (`NODE_ENV=production`, `APP_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `SESSION_SECRET`, `INSTALL_SETUP_SECRET`, `COOKIE_SECURE`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`) inside cPanel's Node.js Application environment settings.
4. Primary setup (Phase 15): run the `/install` wizard over HTTPS. Optional manual recovery: import `deployment/sql/colorlab_printers_install.sql` into your cPanel-created database via **phpMyAdmin** (see `docs/database-testing.md`).
