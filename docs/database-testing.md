# ColorLab Printers — Local XAMPP & cPanel MySQL Testing Guide

Because Google AI Studio preview blocks outbound TCP to external databases, run live MySQL verification using either **Windows + XAMPP** or your **cPanel MySQL** account.

---

## Option A: Windows + XAMPP + phpMyAdmin (Local Testing)

### 1. Create Database & User in phpMyAdmin
1. Open **XAMPP Control Panel** and start **Apache** and **MySQL**.
2. Open `http://localhost/phpmyadmin`.
3. Click **New**, enter database name `colorlab_printers_test`, select collation `utf8mb4_unicode_ci`, and click **Create**.
4. Go to **User accounts → Add user account** (or use a dedicated test user), grant privileges on `colorlab_printers_test` (`SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES` — no `SUPER` or `GRANT` needed).

### 2. Configure Local `.env`
Copy `.env.example` to `.env` in the project root (never commit `.env` to Git):
```env
NODE_ENV=development
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=colorlab_printers_test
DB_USER=your_local_db_user
DB_PASSWORD=your_local_db_password
```

### 3. Install Dependencies, Migrate, Seed & Verify
```bash
npm install
npm run db:migrate
npm run db:seed
npm run db:status
```
Expected verification:
- `18` migrations applied in `schema_migrations` (`status = 'applied'`).
- `5` baseline seeds applied in `schema_seeds`.
- Re-running `npm run db:migrate` and `npm run db:seed` skips unchanged files cleanly without errors.

### 4. Verify API Readiness
Start the app (`npm run dev`) and visit:
- `http://localhost:3000/api/v1/health` → `200 OK`
- `http://localhost:3000/api/v1/ready` → `503 not_installed` (until `installation_metadata.is_installed = 1` via Phase 15 wizard) or `200 ready` once installed.

---

## Option B: Node.js-Enabled cPanel + MySQL + phpMyAdmin (No SSH Assumed)

### 1. Create Database & User in cPanel
1. Log in to **cPanel → MySQL® Databases**.
2. Create a database (example: `cpaneluser_colorlab`).
3. Create a MySQL user with a strong password.
4. Under **Add User to Database**, assign **ALL PRIVILEGES** on that database (note: cPanel databases use the `prefix_` naming format; use the exact full prefixed name).

### 2. Configure Environment Variables in cPanel
In **cPanel → Setup Node.js App**, add server-only environment variables (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `SESSION_SECRET`, `INSTALL_SETUP_SECRET`, and `SMTP_*` variables for email delivery).

### 3. Manual Clean-Install SQL Import via phpMyAdmin (Optional Recovery / Without SSH)
If running without SSH prior to Phase 15's browser installer:
1. Open **cPanel → phpMyAdmin** and select your newly created database (`cpaneluser_colorlab`).
2. Click **Import**, choose `deployment/sql/colorlab_printers_install.sql`, ensure format is **SQL**, and click **Go**.
3. Verify all **134 tables** (`132` domain + `schema_migrations` + `schema_seeds`) appear with `InnoDB` and `utf8mb4_unicode_ci`.

---

## Safe Backup & Troubleshooting
- **Backup before testing:** In phpMyAdmin, select the database → **Export → Quick / Custom SQL** before running any manual changes.
- **Error `ER_ACCESS_DENIED_ERROR`:** Double-check the cPanel prefix on `DB_USER` and `DB_NAME`, and verify `DB_HOST` (usually `localhost` or provider-specified host).
- **Error `MIGRATION_CHECKSUM_MISMATCH`:** Never edit an already-applied `.sql` migration file; add a new numbered migration instead.
- **Destructive Test Rule:** Never run destructive tests or resets against a production database.
