# ColorLab Printers — Known Limitations (`1.0.0-rc.1`)

1. **Live MySQL / MariaDB Execution Pending:** Database migrations, seeders, accounting postings, and live SEO queries have been validated via static SQL inspection, checksum verification, and isolated mocked tests — **not** yet against a live MySQL server (pending Phase 17B/17C).
2. **Rendering Strategy:** Public SEO uses server-side metadata and semantic crawlable HTML summary injection into `dist/public/index.html`, **not** full React `renderToString` SSR.
3. **Google Analytics 4 (GA4):** Stores and validates `G-XXXXXXXXXX` measurement ID only. `gtag.js` script injection is **not** implemented in `1.0.0-rc.1` to preserve strict production CSP (`script-src 'self'`).
4. **Search Console / Bing API:** Meta tag verification injection is implemented when enabled; external ownership verification and Search Console API OAuth connectivity are not configured or verified.
5. **External Providers Optional/Unverified:** SMTP, SMS, WhatsApp, SSLCommerz/bKash/Nagad, Pathao/Steadfast/RedX webhooks remain unconfigured and unverified until real credentials are supplied and tested.
6. **Notification Queue Cron:** No permanent background worker or unauthenticated cron URL is included. Process queued notifications manually inside Admin ERP (requires `notifications.process_queue` or `notifications.manage`) or configure an authenticated trigger.
7. **Database Rollbacks:** Some MySQL DDL migrations cannot be automatically reversed; rollback requires restoring the pre-upgrade database backup.
