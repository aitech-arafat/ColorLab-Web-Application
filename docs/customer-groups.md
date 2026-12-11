# ColorLab Printers — Customer Groups & Classifications

## Customer Groups (`/admin/customer-groups`)
- Backed by `customer_groups` and managed via `/api/v1/admin/customer-groups`.
- Groups configure bilingual names (`name_en`, `name_bn`), unique `group_code`, tier description, `default_discount_percent`, priority order, active/archive state, member list inspection, and group-scoped special pricing rules (`customer_special_pricing`).

## Customer Classifications
- Backed by `customer_classifications` (12 seeded printing-industry classifications in `0010_phase09_erp_crm_permissions.sql`).
- Managed through `/api/v1/admin/customer-classifications` by authorized staff (`customers.manage_groups`) without editing code; system classifications cannot be hard-deleted while referenced.
