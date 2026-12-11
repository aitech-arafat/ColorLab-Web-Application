# ColorLab Printers — Printing Specifications & Pre-Press Templates

## Structured Specifications (`product_specifications`)
- Grouped into 7 printing domains (`spec_group`): `dimensions`, `paper_material`, `printing`, `finishing`, `artwork`, `packaging`, `general`.
- Every row holds bilingual labels (`spec_label_en`, `spec_label_bn`), bilingual values (`spec_value_en`, `spec_value_bn`), optional `unit_id` foreign key (`measurement_units`), `sort_order`, and `is_customer_visible` visibility flag.
- Uniqueness per product key enforced via `UNIQUE KEY uq_prod_spec_key (product_id, spec_key)`.

## Reusable Pre-Press Templates (`product_specification_templates`)
Seed `0006_catalog_permissions_and_materials.sql` registers 16 standard print specification definitions (`finished_width`, `finished_height`, `standard_paper_size`, `paper_type`, `paper_gsm`, `printing_technology`, `printing_sides`, `color_mode`, `bleed_requirements`, `safe_area_margin`, `resolution_dpi`, `page_count`, `binding_type`, `folding_type`, `lamination_type`, `packaging_requirements`) available in the Admin ERP Quick-Add palette.
