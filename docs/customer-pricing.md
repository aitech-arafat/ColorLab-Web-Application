# ColorLab Printers — Customer & Group Special Pricing Rules

- Backed by `customer_special_pricing` (`0023_erp_dashboard_customers_crm.sql`) supporting overrides scoped by individual `customer_id` or `customer_group_id`, optionally targeting a specific `product_id`, `category_id`, or `product_variant_id`.
- **Supported Price Rules:** Fixed unit price (`fixed_unit_price`), percentage discount (`percentage_discount`), fixed discount (`fixed_discount`), and minimum quantity threshold (`min_quantity`) with optional validity window (`effective_from`, `effective_to`).
- Managed via `GET/POST /api/v1/admin/customers/:id/special-pricing`, `POST /api/v1/admin/customer-groups/:id/special-pricing`, and `PATCH /api/v1/admin/special-pricing/:ruleId` (`customers.manage_groups` or `customers.manage`).
- Below-cost pricing safeguards integrate cleanly with Phase 06 `pricing_rules` protection without altering immutable historical `pricing_snapshots` or existing `orders`.
