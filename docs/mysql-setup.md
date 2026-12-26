# ColorLab Printers — cPanel MySQL Database Setup Guide

1. Open cPanel and select **MySQL Databases** (or **MySQL Database Wizard**).
2. Under **Create New Database**, create a dedicated empty database (for example, `colorlab`). Note the full prefixed name cPanel creates (e.g., `cpaneluser_colorlab`).
3. Under **MySQL Users → Add New User**, create a dedicated username (e.g., `clapp`) and a strong random password. Note the full prefixed username (e.g., `cpaneluser_clapp`).
4. Under **Add User to Database**, select the new user and new database, click **Add**, and grant **ALL PRIVILEGES** on **that database only** (needed for running migrations, indexes, foreign keys, and baseline seeders).
5. Confirm your **MySQL hostname** from your hosting provider (`localhost` is common for same-server cPanel setups, but not guaranteed). Port is usually `3306`.
6. Use **phpMyAdmin** in cPanel to inspect tables (`263` domain tables + `2` ledger tables = `265` after install) or run backups/exports.
7. **Security rules:** Never use `root` credentials, never enable unrestricted remote MySQL (`%`), and keep database credentials strictly inside server-side `.env` or hosting environment variables.

## Compatibility Note
- **Static SQL review:** Targets MySQL `8.0+` / MariaDB `10.6+` (`InnoDB`, `utf8mb4_unicode_ci`, parameterized queries, `multipleStatements: false`).
- **Automated mocked verification:** Passed checksum, ordering, table-count, and unsafe-statement checks.
- **Live MySQL / MariaDB execution:** **NOT RUN** in the preview container (will be verified in Phase 17B/17C).
