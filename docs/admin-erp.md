# ColorLab Printers — Admin ERP Architecture

The Admin ERP (`/admin/*`) unifies all operational printing modules inside a permission-driven React + Express shell backed strictly by MySQL (`InnoDB`, `utf8mb4_unicode_ci`) with `Asia/Dhaka` (UTC+6) business dates and BDT (`৳`) currency formatting.

## Live ERP Modules (Phases 03–09)
- **Executive & Operational Dashboard (`/admin`)**: Role-scoped KPIs, Dhaka date presets, activity charts, Action Center, and future Phase 10–13 boundary notices.
- **Customer Management & 360° CRM (`/admin/customers`, `/admin/customers/:id`)**: Searchable directory, live duplicate scoring, contacts/addresses, notes, communications, follow-ups, private documents, special pricing, payment terms, Phase 12 credit guard, and user account linking.
- **Customer Groups & Classifications (`/admin/customer-groups`)**: Configurable tiers, 12 printing classifications, member inspector, and group special pricing overrides.
- **CRM Workspace (`/admin/crm`)**: Inquiries/leads -> 1-click quotation conversion, overdue follow-ups queue, and service issue resolution tracking.
- **Orders, Quotations & Coupons (`/admin/orders`, `/admin/quotations`, `/admin/coupons`)**: 19-status order operations, quote builder/versioning, and promo governance.
- **Catalog, Pricing & Artwork (`/admin/categories`, `/admin/products`, `/admin/pricing`, `/admin/artwork`)**: Bilingual catalog specs/rules, 16-method `decimal.js` pricing engine, and 6-stage prepress/proof approval workflow.
- **Administration & Governance (`/admin/staff`, `/admin/roles`, `/admin/audit-logs`, `/admin/reports`)**: 11-role RBAC matrix, unified audit log viewer, and operational reports.
