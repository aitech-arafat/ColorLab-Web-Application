# ColorLab Printers V2.0 — Phase 16 Bug Fix Report

## Summary of Fixed Defects

| ID | Severity | Component / File | Root Cause | Fix Applied |
| --- | --- | --- | --- | --- |
| BUG-01 | CRITICAL | `backend/database/seeds/0014_phase13_delivery_permissions.sql` | 7 `INSERT IGNORE INTO role_permissions` statements targeted non-existent table (real table: `permission_role`). | Replaced all 7 with `permission_role`. |
| BUG-02 | CRITICAL | `backend/database/seeds/0015_phase14_permissions_and_defaults.sql` | 7 `INSERT IGNORE INTO role_permissions` statements targeted non-existent table. | Replaced all 7 with `permission_role`. |
| BUG-03 | CRITICAL | `backend/database/seeds/0016_phase16_1_seo_permissions_and_defaults.sql` | 2 `INSERT IGNORE INTO role_permissions` statements targeted non-existent table. | Replaced both with `permission_role`. |
| BUG-04 | CRITICAL | `backend/database/seeds/0014_phase13_delivery_permissions.sql` | 3 `accounting_event_mappings` INSERTs referenced 7 non-existent columns (`source_module`, `event_name_en`, `event_name_bn`, `secondary_account_id`, `is_active`, `auto_post`, `valuation_policy_required`). | Aligned columns to real schema (`module_key`, `name_en`, `name_bn`, `tax_account_id`, `is_auto_post_enabled`, `requires_policy_config`, `policy_setting_key`). |
| BUG-05 | CRITICAL | `backend/src/modules/delivery/delivery.service.ts` (L253, L853, L1584) | 3 queries joined non-existent table `user_roles` (real table: `role_user`). | Replaced all 3 references with `role_user`. |
| BUG-06 | CRITICAL | `customer-groups.repository.ts:202`, `customers.repository.ts:1221`, `crm.repository.ts:168,222` | 4 queries joined non-existent table `category_translations` (`categories` stores `name_en`/`name_bn` directly). | Replaced with `LEFT JOIN categories cat ON cat.id = ...` and `cat.name_en AS category_name_en`. |
| BUG-07 | HIGH | Seeders `0004`, `0008`, `0009`, `0010`, `0011`, `0012`, `0013` | `ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)` overwrote admin-customized settings on re-seed. | Changed to `ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group)` so existing customized values are preserved. |
| BUG-08 | HIGH | Seeders `0006`, `0011` | `is_active = VALUES(is_active)` reactivated admin-disabled spec templates, paper types, finishing options, and routing templates. | Removed `is_active = VALUES(is_active)` from duplicate-key updates. |
| BUG-09 | MEDIUM | Seeders `0004`, `0008`–`0014` | `document_sequences` / `invoice_settings` / `0004.system_info` overwrote custom prefixes or regressed schema version metadata. | Switched to `INSERT IGNORE` (preserving existing customized rows); updated `0015` `system_info` baseline to `0029` / `Phase 16`. |
| BUG-10 | HIGH | `backend/src/utils/migrationRunner.ts` | `splitSqlStatements()` checked only `sql[i - 1] !== '\\'`, breaking when a string literal ends with an escaped backslash (`'C:\\temp\\'`). | Added `isEscapedByBackslash()` counting consecutive preceding backslashes (odd = escaped). Added duration tracking, checksum mismatch & missing-file drift detection, and redacted error messages. |
| BUG-11 | HIGH | `backend/src/utils/seedRunner.ts` | Missing duplicate-version check, seeder categories, dependency validation, production demo-seeder guard, `getSeedStatus()`, DDL warnings, duration tracking, and redacted error logging. | Implemented full classification registry (`required_system`, `optional_business`, `demo_dev`), duplicate check, dependency validation, production guard, `getSeedStatus()`, implicit-commit DDL detection, and error redaction. |
| BUG-12 | MEDIUM | `backend/src/config/database.ts` | `mapDatabaseError()` missed `ER_BAD_FIELD_ERROR`, `ER_NO_SUCH_TABLE`, `ER_PARSE_ERROR`, `ER_ACCESS_DENIED_ERROR`, `ER_BAD_DB_ERROR`, `ER_DATA_TOO_LONG`, `ER_CON_COUNT_ERROR`, `ECONNRESET`, etc. | Added complete sanitized mappings and structured server-side MySQL error code logging (suppressed in `NODE_ENV=test`). |
| BUG-13 | MEDIUM | `backend/src/middleware/errorHandler.ts` | Malformed JSON body `SyntaxError` returned HTTP `500` instead of `400`; unexpected logs lacked redaction/context. | Added `400 INVALID_JSON` handling and redacted `{ method, path, code, message }` logging. |
| BUG-14 | MEDIUM | `frontend/src/pages/HomePage.tsx` | Queried only `featured=true` products, showing empty state even when real published products exist without `is_featured = 1`. | Added fallback fetch for latest active non-featured products when `catalogReady === true` and featured list is empty. |
| BUG-15 | LOW | `frontend/src/pages/admin/QuotationManagementView.tsx` | User-facing strings exposed internal labels (`"Phase 06 engine"`, `"Phase 06 rules"`). | Replaced with clean user-facing `"pricing engine"` / `"pricing rules"` copy. |

## Additive Infrastructure Delivered

- `backend/src/modules/system/dbHealth.pure.ts` — Pure diagnostic evaluator & non-destructive dry-run repair planner.
- `backend/src/modules/system/dbHealth.service.ts` — Read-only diagnostic runner & safe explicit repair executor.
- `backend/src/modules/system/dbHealth.routes.ts` — Authenticated, CSRF/RBAC-protected admin routes mounted at `/api/v1/admin/system`.
- `deployment/sql/colorlab_printers_phase16_upgrade.sql` — Safe, idempotent, non-destructive SQL upgrade for existing live deployments.
- `backend/tests/phase16-audit.pure.test.ts` & `backend/tests/phase16-integration.test.ts` — Permanent automated regression guards.
