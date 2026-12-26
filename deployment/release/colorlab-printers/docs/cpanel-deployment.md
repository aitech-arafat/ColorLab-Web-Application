# ColorLab Printers — cPanel Deployment Architecture

- **Illustrative Application Root:** `/home/CPANEL_USERNAME/colorlab-printers` (outside `public_html` where supported).
- **Application URL:** `https://colorlabprinters.com`
- **Startup Entry Point:** `dist/server.js` (ESM `"type": "module"`, imports `./backend/src/server.js`).
- **Node.js Mode:** `production` (`NODE_ENV=production`).
- **Port Binding:** Server reads `process.env.PORT` (default `3000` locally); **do not** hardcode a hosting port.
- **Reverse Proxy:** Express sets `app.set('trust proxy', 1)` — respects single hosting reverse proxy hop for `req.secure` and `req.ip` without blindly trusting spoofed forwarded chains.
- **Static Serving & SPA Fallback:** Express serves `dist/public` (`index: false`), handles `/api/v1/*`, `/robots.txt`, `/sitemap*.xml`, and `301`/`302` redirects **before** the HTML fallback. Unknown `/api/v1/*` paths return JSON `404` (never HTML).
- **No Required Server Compilation / Root / Docker:** All React, Tailwind, and TypeScript output is pre-compiled in `dist/`. No root access, systemd, Redis, Bun, or permanent background worker is required.
- **Notification Queue Processing:** Notifications are queued in MySQL (`notification_queue`). Staff with `notifications.process_queue` or `notifications.manage` permission can process batches via authenticated `POST /api/v1/admin/notifications/queue/process` in Admin ERP (no unauthenticated public cron endpoint exists). Optional shared-hosting cron automation requires an authenticated script or future CLI trigger; without cron, pending notifications remain safely queued until manually triggered from Admin ERP.
