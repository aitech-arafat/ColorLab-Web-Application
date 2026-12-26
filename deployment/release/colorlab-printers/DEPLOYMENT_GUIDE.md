# ColorLab Printers — Beginner-Friendly cPanel Deployment Guide

This guide deploys **ColorLab Printers `v1.0.0-rc.1`** to Node.js-enabled shared cPanel hosting (`https://colorlabprinters.com`) without compiling source code on the server.

## Step-by-Step Deployment (Phase 17B)

1. **Download the compiled archive:** Obtain `ColorLab-Printers-v1.0.0-rc.1-cPanel.zip` (verify its SHA-256 against `SHA256SUMS.txt`). **Do not** upload the `-Source.zip` file for production hosting.
2. **Open cPanel:** Sign in to your hosting provider's cPanel dashboard.
3. **Open File Manager:** Navigate to your home directory (`/home/CPANEL_USERNAME`).
4. **Create the application root:** Create a folder **outside** `public_html`, for example: `/home/CPANEL_USERNAME/colorlab-printers`.
5. **Upload the deployment archive:** Upload `ColorLab-Printers-v1.0.0-rc.1-cPanel.zip` into `/home/CPANEL_USERNAME/colorlab-printers`.
6. **Extract the archive:** Select the ZIP file and click **Extract** directly into `/home/CPANEL_USERNAME/colorlab-printers`.
7. **Verify the extracted structure:** Confirm these items sit directly inside the application root (no extra wrapper folder): `dist/server.js`, `dist/public/index.html`, `package.json`, `package-lock.json`, `.env.example`, `backend/database/migrations/` (29 `.sql` files), `backend/database/seeds/` (16 `.sql` files), `backend/storage/private/`, `storage/`, `deployment/sql/colorlab_printers_install.sql`, and `release-manifest.json`.
8. **Open your Node.js application manager:** Open CloudLinux **Setup Node.js App** or cPanel **Application Manager** (exact label depends on your host).
9. **Select Node.js runtime:** Choose **Node.js 22 LTS** (recommended) or **Node.js 20 LTS** (minimum `>=20.0.0`).
10. **Set Application Mode:** Choose **Production** (`NODE_ENV=production`).
11. **Set Application Root:** Enter `colorlab-printers` (or `/home/CPANEL_USERNAME/colorlab-printers`, matching your panel's format).
12. **Set Application URL:** Select `https://colorlabprinters.com`.
13. **Set Startup File:** Enter `dist/server.js`. **Do not** hardcode `PORT`; your host supplies `PORT` automatically.
14. **Install production dependencies:** Click **Run NPM Install** in the panel, or if terminal/SSH is available run inside the application root:
    ```bash
    npm ci --omit=dev
    ```
    Only the 11 pure-JS runtime dependencies are installed.
15. **Create a dedicated MySQL database:** In cPanel **MySQL Databases**, create a new empty database (note the exact prefixed name, e.g., `cpaneluser_colorlab`). See `docs/mysql-setup.md`.
16. **Create a dedicated database user:** Create a new MySQL user with a strong random password (note the exact prefixed username, e.g., `cpaneluser_clapp`).
17. **Assign required database privileges:** Add that user to the database and grant **ALL PRIVILEGES** on that database only (do not use root credentials or enable unrestricted remote access).
18. **Generate & configure server-side secrets:** Run locally (or in host terminal) to generate three separate 64-character hex secrets:
    ```bash
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    ```
    In your Node.js app manager **Environment Variables** (or `.env` with `0600` permissions), set:
    - `NODE_ENV=production`
    - `APP_URL=https://colorlabprinters.com`
    - `TZ=Asia/Dhaka`
    - `SESSION_SECRET=<secret 1>`
    - `INSTALL_SETUP_SECRET=<secret 2>`
    - `SETTINGS_ENCRYPTION_KEY=<secret 3>`
    Save a secure offline backup of all three keys. See `docs/production-secret-management.md`.
19. **Confirm HTTPS:** Ensure your domain has an active SSL certificate (e.g., AutoSSL / Let's Encrypt) and redirects HTTP to HTTPS.
20. **Start or restart the application:** Click **Start** / **Restart** in your Node.js application manager.
21. **Verify the health endpoint:** Open `https://colorlabprinters.com/api/v1/health` in your browser. Expect HTTP `200` with `"ok": true` and `"version": "1.0.0-rc.1"`. (`/api/v1/ready` will honestly return `503` until installation connects MySQL.)
22. **Open the browser Installation Wizard:** Visit `https://colorlabprinters.com/install`.
23. **Complete all 7 installation steps:** Follow `INSTALLATION_GUIDE.md`.
24. **Confirm permanent installer locking:** Re-visiting `/install` must show the locked state and `/api/v1/install/*` setup mutations must return `410 INSTALLER_LOCKED`.
25. **Sign in normally:** Visit `https://colorlabprinters.com/login` using the Super Admin account you created in Step 6.
26. **Begin live verification (Phase 17C):** Work through `docs/live-verification-checklist.md` and `docs/seo-deployment-checklist.md` before announcing public launch.

## Optional: Remove Archive File After Extraction
Delete `ColorLab-Printers-v1.0.0-rc.1-cPanel.zip` from the server after confirming extraction succeeded. Keep a local backup copy.
