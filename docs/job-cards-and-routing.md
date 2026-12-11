# ColorLab Printers — Job Cards, Versioning & Dynamic Routing

## Job Cards (`job_cards` & `job_card_versions`)
Every production batch (`production_jobs`, numbered `CLP-JOB-YYYY-NNNNNN`) generates one or more item-level job cards (`CLP-JC-YYYY-NNNNNN`) that carry immutable production snapshots:
- **Order & Spec Snapshot:** `sku_snapshot`, bilingual `product_name_en_snapshot` / `product_name_bn_snapshot`, `finished_dimensions`, `paper_type_name`, `paper_gsm`, `parent_sheet_dimensions`, `printing_technology`, `printing_colors`, `printing_sides`, `page_count`, `bleed_mm`, `plate_count_required`, `imposition_summary_json`, and `spec_snapshot_json`.
- **Artwork Contract Link:** `approved_artwork_version_id`, `production_package_id`, and `production_file_ids_json` from Phase 08.
- **Immutable Job Card Versioning:** Any instruction update, material substitution override, rework modification, or change-control approval inserts an append-only row into `job_card_versions` with `version_number` and `snapshot_json` while incrementing `job_cards.active_version_number`.
- **Printable A4 Job Card (`GET /api/v1/admin/production/jobs/:id/print-card`):** `production.document.ts` renders an HTML-escaped, zero-PII A4 sheet containing a deterministic `21x21` inline SVG QR code (`CLP-JC:...|JOB:...|ORD:...|TOK:...`), signature blocks, operation sequence, and planned materials.

## Dynamic Routing (`production_routing_templates` & `production.routing.ts`)
- Five baseline routing profiles (`TPL-BUSINESS-CARD`, `TPL-PUBLICATION-BOOK`, `TPL-PACKAGING-BOX`, `TPL-LARGE-FORMAT`, `TPL-DIGITAL-PRINT`) live in `production_routing_templates`.
- `buildProductionRoutingOperations()` compiles sequential `production_tasks` respecting:
  1. `artwork_verification` (`design_approval`) whenever the order item requires customer/design artwork.
  2. Technology-specific steps (`paper_preparation`, `plate_preparation` for offset, `offset_printing` / `digital_printing` / `large_format_printing`, `cutting`).
  3. Conditional finishing steps (`lamination`, `spot_uv`, `foiling`, `embossing`, `die_cutting`, `binding`, `folding`, `numbering_perforation`, `eyelets`) inserted prior to `quality_inspection` and `packaging`.
- Task dependencies (`depends_on_task_id`, `is_parallel_allowed`) enforce ordered completion before downstream tasks may start or finish.
