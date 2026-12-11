# ColorLab Printers — Quality Control Inspections, Defects & Evidence

## 15-Point Commercial QC Checklist (`production.completion.ts`)
`STANDARD_QC_CHECKLIST_CATALOG` standardizes inspection criteria across sheet-fed, book/publication, packaging, and large-format print runs:
`correct_dimensions`, `correct_material`, `correct_gsm`, `correct_artwork_version`, `print_clarity`, `color_consistency`, `cutting_accuracy`, `lamination_quality`, `folding_accuracy`, `binding_quality`, `dieline_accuracy`, `page_sequence`, `page_count`, `quantity_accuracy`, `packaging_quality`.

## Inspection Lifecycle (`quality_control_records` & `quality_defects`)
- Created via `POST /api/v1/admin/production/job-cards/:jobCardId/qc` with numbered inspection codes (`CLP-QC-YYYY-NNNNNN`).
- Supports `inspection_type` (`in_process`, `post_printing`, `post_finishing`, `final_quality`, `batch`, `rework`) and `result` (`passed`, `conditional_pass`, `failed`).
- Finalizing a passing final/batch/rework inspection requires `production.approve_qc` (`status = 'finalized'`).
- Failing checks log structured defects into `quality_defects` (`minor`, `major`, `critical`, `affected_quantity`, `recommended_action`, `status`: `open`, `in_rework`, `resolved`, `accepted_with_concession`).

## Private QC Evidence Storage (`quality_inspection_evidence` & `production.storage.ts`)
- Evidence files upload via `POST /api/v1/admin/production/qc/:qcRecordId/evidence` (rate-limited, CSRF-protected) into `env.QC_EVIDENCE_DIR` (`storage/private/qc-evidence/`, outside public `dist/`).
- Validated by extension (`.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`), file size limit (`10 MB`), **magic-byte signature verification**, and SHA-256 checksum.
- Served exclusively through authenticated endpoint `GET /api/v1/production/qc-evidence/:evidenceUuid` with `X-Content-Type-Options: nosniff` and `resolveSafeQcEvidencePath()` path-traversal protection.
