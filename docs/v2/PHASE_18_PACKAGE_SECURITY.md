# ColorLab Printers V2.0 — Phase 18 Package Security

Implemented with **zero external ZIP dependencies** in `backend/src/core/modules/packageSecurity.ts` using `node:zlib` and `node:crypto` (keeping `bun audit` at **0 vulnerabilities**).

## Defenses Enforced
1. **ZIP Structure & Limits**: Validates EOCD/Central Directory bounds, rejects multi-disk and encrypted ZIPs, enforces `MODULE_MAX_PACKAGE_BYTES` (default 15 MB), max uncompressed bytes (50 MB), max file count (250), max compression ratio (40:1 ZIP-bomb defense), and verifies CRC-32 per entry.
2. **Path & Core Protection**: Rejects `..` (ZIP Slip), leading `/`, Windows drive letters, backslashes, control/NUL bytes, duplicate entries, Unix symlinks (`0o120000`), executable extensions (`.sh`, `.exe`, `.php`, `.py`, `.js`? wait: `.sh/.bash/.exe/.dll/.so/.bat/.cmd/.ps1/.vbs/.msi/.jar/.php/.py/.rb/.pl/.cgi/.htaccess`), core config files (`package.json`, `.env*`, `server.ts`, `vite.config.ts`), and core prefixes (`backend/`, `frontend/`, `deployment/`, `node_modules/`, `.git/`, `storage/`).
3. **Integrity & Trust**: Verifies SHA-256 hash of every archive file against `checksums.json` and verifies Ed25519 signature (`signature.json`) against `MODULE_TRUSTED_PUBLIC_KEYS`. Fail-closed when `MODULE_REQUIRE_SIGNATURE=true` (default).
4. **No Arbitrary JS Execution**: Uploaded packages are extracted only into private storage (`MODULE_STORAGE_DIR`) in an `inactive` state — never dynamically `eval()`-ed or executed directly.
5. **Admin API Isolation**: `/api/v1/admin/modules/*` requires isolated `cl_admin_sid` cookie, active account, RBAC `modules.*` permission, and CSRF tokens on all mutations.
