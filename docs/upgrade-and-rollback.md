# ColorLab Printers — Future Upgrade & Rollback Guide

**Never** re-run the fresh-install wizard or import `colorlab_printers_install.sql` over an existing operational database.

## Safe Upgrade Procedure
1. Review the new release notes and changelog.
2. Take a complete MySQL backup, persistent `storage/` backup, `backend/storage/private/installed.lock.json` backup, and `.env` backup.
3. Enable Maintenance Mode (`MAINTENANCE_MODE_OVERRIDE=true` or Admin ERP setting — automatically forces `noindex,nofollow`).
4. Replace `dist/`, `backend/database/migrations/`, `backend/database/seeds/`, `package.json`, `package-lock.json`, and docs while **preserving** `.env`, `storage/`, and `backend/storage/private/installed.lock.json`.
5. Run `npm ci --omit=dev` (or panel NPM Install).
6. Run pending migrations (`npm run db:migrate` if CLI/SSH available) and idempotent seeders (`npm run db:seed`).
7. Restart the Node.js application.
8. Verify `GET /api/v1/health`, `GET /api/v1/ready`, login, key workflows, and SEO sitemaps.
9. Disable Maintenance Mode.

## Rollback Limitations
Not all MySQL DDL migrations (column changes, new constraints, indexes) are automatically reversible. To roll back a failed schema upgrade, restore the previous compiled code (`dist/`, `package.json`, `package-lock.json`) **and** restore the pre-upgrade MySQL backup snapshot taken in Step 2.
