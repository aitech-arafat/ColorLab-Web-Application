# ColorLab Printers — Pricing Rule Versioning & Lifecycle

Every change to a pricing rule creates an immutable version record in `pricing_rule_versions`:

1. **Draft (`draft`):** Created on `POST /api/v1/admin/pricing/rules` as `v1` or appended as `v(N+1)` on `PUT /api/v1/admin/pricing/rules/:id`. Public storefront quotes do not activate draft-only versions if `version_status !== 'published'`.
2. **Published (`published`):** Triggered via `POST /api/v1/admin/pricing/rules/:id/publish` (requires `pricing.publish_rules` permission). Sets `version_status = 'published'`, records `published_at` / `published_by`, updates `active_version_number`, and writes an immutable entry in `system_audit_logs`.
3. **Retired (`retired`):** Triggered via `POST /api/v1/admin/pricing/rules/:id/retire`, removing the rule from active calculations while preserving historical versions and audit records.
4. **Restore Historical Version:** `POST /api/v1/admin/pricing/rules/:id/restore/:versionNumber` creates a **new draft version** cloned from the historical snapshot—old versions remain immutable and never overwrite existing version rows.
