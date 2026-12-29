# ColorLab Printers V2.0 — Phase 18 Module Manager Admin Guide

Access at `${ADMIN_BASE_PATH}/modules` (default `/clp-admin/modules`, requires `modules.view` or `modules.manage` permission).

## Tabs
1. **Installed Modules** — Search, filter by classification (`protected_core`, `required_business`, `optional_business`, `external_extension`) and state, inspect dependency/dependent status, bulk activate/deactivate eligible optional modules, and open **Details** drawer (compatibility, checksum, permissions, health, retention policy, and uninstall for eligible inactive extensions).
2. **Add New Module** — Upload a `.zip` package to run security, ZIP Slip, Manifest v2, SHA-256 checksum, and Ed25519 trust validation in isolated staging. Valid packages remain inactive unless explicitly activated (and restart is not required).
3. **Module Settings** — Edit typed module configuration values with defaults preserved non-destructively and secret values encrypted/masked (`••••xxxx`).
4. **Module Health** — View real-time integrity, core compatibility, dependency satisfaction, and lifecycle state checks across all modules.
5. **Activity Log** — Audit module installation, activation, deactivation, uninstall, and settings updates.

## Intentional Boundaries
- No fake online marketplace or fake external modules.
- No fake "Update Now" execution (reserved for Phase 20 Update Center).
