# Settings to Phase 15 Installer Contract

- **Boundary:** Phase 14 prepares internal TypeScript contracts (`backend/src/modules/settings/installerContracts.ts`) without exposing any public installation or database-initialization endpoints.
- **Reserved Keys (`INSTALLER_RESERVED_SETTING_KEYS`):** Settings populated by the upcoming Phase 15 Installation Wizard remain read-only/precedence-aware once environment or installer overrides exist.
- **Clean Install SQL:** `deployment/sql/colorlab_printers_install.sql` includes migrations `0001`–`0029` and idempotent baseline seeds `0001`–`0016` (263 domain tables + 2 ledger tables).
- **Secrets Separation:** `SETTINGS_ENCRYPTION_KEY`, DB credentials, SMTP credentials, and future gateway secrets stay in `.env` or encrypted envelopes outside public responses.
