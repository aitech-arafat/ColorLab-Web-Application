# ColorLab Printers — RBAC Permission Matrix (11 Roles × 18 Modules)

Granular action-level permissions (**177 unique permissions** across 18 modules) are seeded cleanly across cumulative, idempotent baseline SQL seeds:
- `0001_roles_and_permissions.sql`: **36 permissions**
- `0005_granular_permissions.sql`: **64 entries** (`27` bilingual label enrichments + `37` net new keys) -> **73 unique permissions**
- `0006_catalog_permissions_and_materials.sql`: **+11 net new keys** -> **84 unique permissions**
- `0007_pricing_permissions.sql`: **+13 net new keys** -> **97 unique permissions**
- `0008_phase07_permissions.sql`: **+14 net new keys** -> **111 unique permissions**
- `0009_phase08_artwork_permissions.sql`: **+10 net new keys** -> **121 unique permissions**
- `0010_phase09_erp_crm_permissions.sql`: **+17 net new keys** -> **138 unique permissions**
- `0011_phase10_production_permissions.sql`: **+17 net new keys** -> **155 unique permissions**
- `0012_phase11_inventory_purchase_permissions.sql`: **+22 net new keys** -> **177 unique permissions**

| Role Key | Bilingual Label | Scope Summary |
|---|---|---|
| `super_admin` | Super Admin / সুপার অ্যাডমিন | Unrestricted control across all 18 modules (`PROTECTED_ROLE_IMMUTABLE`) |
| `admin` | Admin / অ্যাডমিন | Staff onboarding (non-Super-Admin), catalog, full pricing & margin governance, orders, artwork, payments, production, inventory, warehouses, suppliers, purchases, delivery, operational reports, audit view |
| `manager` | Manager / ম্যানেজার | Order oversight & approval, internal pricing calculation + view/cost/margin review (`pricing.override_price` excluded), production oversight, inventory/purchase oversight & approvals |
| `sales_executive` | Sales Executive / সেলস এক্সিকিউটিভ | Customer creation/updates, `pricing.view` + `pricing.calculate_internal` (supplier costs & margins strictly masked), quotations/orders, payment recording, delivery tracking |
| `designer` | Designer / ডিজাইনার | Assigned artwork viewing, revisions, proof submission, and production-ready artwork approval |
| `production_manager` | Production Manager / প্রোডাকশন ম্যানেজার | `pricing.view` + `pricing.view_costs` (paper/machine/press parameters), job card creation, task assignment, stage updates, QC approval, material reservations/issues, purchase requisitions (purchase costs redacted) |
| `production_staff` | Production Staff / প্রোডাকশন স্টাফ | Assigned production task progress and wastage updates |
| `inventory_manager` | Inventory Manager / ইনভেন্টরি ম্যানেজার | Inventory stock, batches, warehouses/bins, opening stock, material issues/returns, transfers, quarantine, imports, supplier catalogue, requisitions, quotations, GRNs, and purchase reports |
| `accountant` | Accountant / অ্যাকাউন্ট্যান্ট | `pricing.view`, `pricing.view_costs`, `pricing.view_margins`, `pricing.manage_tax_rates`, `pricing.view_audit`; `inventory.view_costs`, `purchases.view_costs`, `purchases.manage_invoices` (3-way match); payments verification/refunds; double-entry accounting |
| `delivery_staff` | Delivery Staff / ডেলিভারি স্টাফ | Assigned shipment lookup and dispatch/delivery status updates |
| `customer` | Customer / কাস্টমার | Public storefront & public pricing calculation, catalog viewing, cart, own orders/quotations, own artwork upload/proof approval, own payments |

## Phase 06 Pricing Permissions (`0007_pricing_permissions.sql`)
- `pricing.view`, `pricing.calculate_internal`, `pricing.view_costs`, `pricing.view_margins`, `pricing.manage_paper_rates`, `pricing.manage_machines`, `pricing.manage_printing_rates`, `pricing.manage_finishing_rates`, `pricing.manage_rules`, `pricing.publish_rules`, `pricing.manage_discounts`, `pricing.manage_tax_rates`, `pricing.override_price`, `pricing.view_audit` (`pricing.view` updated + 13 net new keys = 14 pricing permissions total).

## Phase 07 Commerce, Order & Quotation Permissions (`0008_phase07_permissions.sql`)
- **Total After Phase 07:** **111 unique permissions** across 18 modules (`+14` net new Phase 07 keys mapped across roles):
  - **Orders:** `orders.view_all`, `orders.view_own`, `orders.create`, `orders.change_status`, `orders.adjust`, `orders.assign`, `orders.manage_notes`, `orders.cancel_request`, `orders.cancel_approve` (plus existing `orders.edit` where mapped or baseline `orders.update` / `orders.cancel` / `orders.approve`).
  - **Quotations:** `quotations.view_all`, `quotations.view_own`, `quotations.create`, `quotations.edit`, `quotations.publish`, `quotations.convert`.
  - **Coupons & Cart:** `coupons.view`, `coupons.manage`.

## Phase 08 Artwork Management Permissions (`0009_phase08_artwork_permissions.sql`)
- **Total After Phase 08:** **121 unique permissions** across 18 modules (`+10` Phase 08 keys):
  - `artwork.view_all` (Super Admin, Admin, Manager, Sales Executive, Production Manager; **explicitly excluded from `designer`** who remains scoped to `artwork.view_assigned`), `artwork.assign`, `artwork.design_requests_manage`, `artwork.prepress_review`, `artwork.submit_proof`, `artwork.manage_revisions`, `artwork.record_customer_approval`, `artwork.manage_production`, `artwork.view_history`, `artwork.manage_storage`.

## Phase 09 Admin ERP, Customers & CRM Permissions (`0010_phase09_erp_crm_permissions.sql`)
- **Total After Phase 09:** **138 unique permissions** across 18 modules (`+17` Phase 09 keys):
  - `dashboard.view`, `customers.view_all` (excluded from `sales_executive` so Sales Executives remain scoped to assigned/created customers), `customers.archive`, `customers.assign`, `customers.manage_groups`, `customers.manage_payment_terms`, `customers.approve_credit` (restricted strictly to `super_admin`, `admin`, `accountant`), `customers.view_financial`, `customers.manage_notes`, `customers.manage_communications`, `customers.manage_inquiries`, `customers.manage_follow_ups`, `customers.manage_service_issues`, `customers.import`, `customers.view_documents`, `customers.manage_documents`, `customers.link_account`.

## Phase 10 Production Management Permissions (`0011_phase10_production_permissions.sql`)
- **Total After Phase 10:** **155 unique permissions** across 18 modules (`+17` Phase 10 keys):
  - `production.view_all`, `production.release`, `production.manage_job_cards`, `production.manage_schedules`, `production.manage_machines`, `production.execute_tasks`, `production.manage_materials`, `production.manage_holds`, `production.inspect_qc`, `production.approve_qc`, `production.manage_rework`, `production.record_wastage`, `production.approve_corrections`, `production.view_costs` (restricted strictly to `super_admin`, `admin`, `production_manager`, `accountant`), `production.complete`, `production.view_reports`, `production.view_audit`.
  - **`production_staff` scoping:** Assigned `production.execute_tasks` and `production.record_wastage` only; restricted strictly to assigned job cards/tasks with all cost records redacted.

## Phase 11 Inventory, Warehouse, Supplier & Purchase Permissions (`0012_phase11_inventory_purchase_permissions.sql`)
- **Total Cumulative Unique Permissions:** **177 unique permissions** across 18 modules (`+22` Phase 11 keys):
  - **Inventory & Warehouse (`inventory_management`):** `inventory.view_costs`, `inventory.manage_categories`, `inventory.opening_stock`, `inventory.reserve_materials`, `inventory.issue_materials`, `inventory.approve_adjustments`, `inventory.manage_transfers`, `inventory.manage_warehouses`, `inventory.manage_quarantine`, `inventory.import`, `inventory.view_reports`.
  - **Suppliers (`supplier_management`):** `suppliers.view_documents`, `suppliers.manage_catalogue`, `suppliers.view_performance`.
  - **Purchases (`purchase_management`):** `purchases.view_costs`, `purchases.manage_requisitions`, `purchases.manage_quotations`, `purchases.receive_goods`, `purchases.approve_over_receipt`, `purchases.manage_invoices`, `purchases.approve_returns`, `purchases.view_reports`.
  - **Strict Cost Redaction & Scoping:** Non-cost callers (`!inventory.view_costs`, `!purchases.view_costs`, `!reports.view_financial`) receive `null` for all cost/valuation/unit-price fields. Warehouse transactions and stock visibility obey per-user `warehouse_staff_assignments` scoping for warehouse-restricted roles.
