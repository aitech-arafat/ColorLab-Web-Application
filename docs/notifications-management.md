# Notification Management (Phase 14)

- **Event Registry:** 28 domain notification events covering all 18 ColorLab Printers modules (`notification_events` table).
- **Templates & Safe Rendering:** Bilingual (`en`/`bn`) templates with version snapshots (`notification_template_versions`). Placeholders use strict `{{variable_name}}` allowlist substitution (`renderSafeTemplate`) — zero `eval`, zero prototype traversal, HTML-escaped when rendering emails.
- **Branded Email Layout:** Responsive HTML + plain-text fallback styled in ColorLab Navy (`#142B4A`) and Amber (`#F28C28`) with safe URL validation.
- **Channels & Honest Adapters:**
  - `in_app`: Live MySQL persistence when connected.
  - `email`: Nodemailer SMTP configuration stored with AES-256-GCM encrypted secrets (`SETTINGS_ENCRYPTION_KEY` in `.env` only). Connection probing blocks loopback, link-local, and private RFC1918 addresses.
  - `sms` & `whatsapp`: Honest unconfigured adapters until provider credentials are supplied. Includes manual `https://wa.me/8801575820538` fallback link helper.
- **Queue & Delivery Logs:** Durable MySQL queue (`notification_queue`, `notification_queue_runs`, `notification_delivery_logs`) with exponential backoff retries (`computeNextRetryDelayMinutes`), error classification (`transient` vs `permanent`), and zero synthetic entries.
- **Preferences:** Users/customers can control non-security notification preferences; `security_mandatory` events cannot be suppressed. Marketing channels require explicit consent (`notification_consents`).
