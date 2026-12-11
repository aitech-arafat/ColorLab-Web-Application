# ColorLab Printers — Role-Specific ERP Workspaces

The Admin ERP dynamically adapts both navigation visibility and returned KPI/record scopes for all 11 predefined roles:

| Role | Primary ERP Focus & Scoped Enforcement |
|---|---|
| `super_admin` | Unrestricted access across all modules, financial metrics, audit logs, credit governance, and RBAC |
| `admin` | Full operational/financial dashboard, staff management (except Super Admin), customer 360°, CRM, pricing, orders, artwork, audit logs |
| `manager` | Operational dashboard, all-customer CRM, order & quote approvals, production prepress view, audit logs |
| `sales_executive` | Scoped to own assigned or created customers (`customers.view` without `customers.view_all`); inquiry qualification, follow-ups, quotes, internal pricing (costs/margins masked), no credit approval |
| `designer` | Artwork & prepress dashboard scoped to `artwork.view_assigned`; financial & all-customer modules masked |
| `production_manager` | Press-ready artwork, order queue status, and service issue coordination (Phase 10 production workspace reserved) |
| `production_staff` / `inventory_manager` / `delivery_staff` | Role-scoped overview banner with Phase 10/11/13 activation notices and notification center |
| `accountant` | Customer directory, financial order/payment summaries, payment terms configuration, credit control governance (`customers.approve_credit`), private customer tax/agreement documents |
| `customer` | Restricted strictly to Customer Portal (`/customer`); denied all `/api/v1/admin/*` routes (`403`) |
