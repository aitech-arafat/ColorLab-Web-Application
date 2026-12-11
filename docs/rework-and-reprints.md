# ColorLab Printers — Rework & Reprint Management

## Rework Workflow (`rework_records`)
When QC rejects output or flags defects requiring remediation:
- Authorized staff (`production.manage_rework`) create a numbered rework record (`CLP-RWK-YYYY-NNNNNN`) via `POST /api/v1/admin/production/job-cards/:jobCardId/rework`, linking optional `defect_id`, `affected_quantity`, `corrective_operations_json`, assigned staff, schedule window, and `requires_artwork_reapproval`.
- Active rework records (`open`, `in_progress`) block the Quality Release Gate in `evaluateQualityAndCompletionGate()` (`OPEN_REWORK_TASKS`).
- Completion (`PATCH /api/v1/admin/production/rework/:reworkId`) requires post-rework verification notes (`rework_qc_record_id`, `resolution_notes`) and transitions any linked `quality_defects` to `resolved`.

## Reprint Workflow (`reprint_requests`)
For irreparable scrap, full-run replacements, or approved customer additional runs:
- `POST /api/v1/admin/production/job-cards/:jobCardId/reprint` generates `CLP-RPR-YYYY-NNNNNN` in `reprint_requests` (`reprint_category`: `internal_correction`, `quality_reprint`, `customer_additional`, `customer_spec_change`).
- Tracks `reprint_quantity`, `approved_artwork_version_id`, `estimated_cost` (redacted from unauthorized roles), `customer_chargeable`, and linkage to a newly spawned child `production_jobs` batch (`created_job_id`, `job_type = 'reprint'`).
- Customer-caused spec changes (`requires_artwork_reapproval`) integrate with Phase 08 artwork approval before the reprint batch can enter `plate_setup`.
