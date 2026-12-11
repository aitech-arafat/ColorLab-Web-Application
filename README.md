# ColorLab Printers

Bilingual (English & বাংলা) printing e-commerce website, dynamic price calculator, and printing ERP platform for **ColorLab Printers** (Laksam Bypass, Cumilla, Bangladesh).

## Quick Commands
- `npm run dev` — Starts Express + Vite dev server on port `3000`.
- `npm run build` — Builds React production bundle (`dist/public/`) and compiles Express TypeScript (`dist/`).
- `npm run lint` — Runs TypeScript checks for frontend and backend.
- `npm test` — Runs automated Vitest + Supertest verification suite.
- `npm run db:status` — Checks MySQL readiness and applied/pending migration status.
- `npm run db:migrate` — Runs pending versioned SQL migrations (`0001`–`0024`).
- `npm run db:seed` — Runs repeat-safe essential baseline seeders (`0001`–`0011`).
- `npm run db:export-sql` — Regenerates `deployment/sql/colorlab_printers_install.sql` for phpMyAdmin.

## Project Documentation
- Master Blueprint: `ColorLab_Printers_Master_Blueprint.md`
- Production Management, Job Cards, Scheduling & QC (Phase 10): `docs/production-management.md`, `docs/job-cards-and-routing.md`, `docs/production-workflow.md`, `docs/production-scheduling.md`, `docs/machine-capacity-and-availability.md`, `docs/material-planning-and-wastage.md`, `docs/production-execution-and-logging.md`, `docs/quality-control-and-defects.md`, `docs/rework-and-reprints.md`, `docs/production-cost-tracking.md`, `docs/packaging-and-delivery-handover.md`, `docs/production-calendar-ui.md`, `docs/production-kanban-board.md`, `docs/production-staff-workspace.md`, `docs/customer-production-tracking.md`, `docs/production-reports.md`, `docs/artwork-to-production-integration.md`, `docs/order-to-production-integration.md`, `docs/production-to-inventory-contract.md`, `docs/production-to-delivery-contract.md`, `docs/production-security.md`
- Admin ERP, Customer Management & CRM (Phase 09): `docs/admin-erp.md`, `docs/admin-dashboard.md`, `docs/dashboard-metrics.md`, `docs/admin-navigation.md`, `docs/role-specific-workspaces.md`, `docs/customer-management.md`, `docs/customer-groups.md`, `docs/customer-pricing.md`, `docs/customer-payment-terms.md`, `docs/customer-credit-control.md`, `docs/customer-account-linking.md`, `docs/customer-import-export.md`, `docs/customer-documents.md`, `docs/customer-data-privacy.md`, `docs/crm.md`, `docs/customer-inquiries.md`, `docs/customer-follow-ups.md`, `docs/customer-communications.md`, `docs/customer-service.md`, `docs/customer-activity-timeline.md`, `docs/admin-api.md`, `docs/customer-api.md`, `docs/crm-api.md`
- Artwork, Design & Customer Proof Approval (Phase 08): `docs/artwork-management.md`, `docs/artwork-workflow.md`, `docs/prepress-checklist.md`, `docs/artwork-file-security.md`, `docs/artwork-api.md`
- Cart, Checkout, Quotations & Order Management (Phase 07): `docs/cart-system.md`, `docs/checkout-system.md`, `docs/quotation-management.md`, `docs/order-management.md`, `docs/commerce-api.md`
- Dynamic Pricing Engine (Phase 06): `docs/pricing-engine.md`, `docs/pricing-methods.md`, `docs/pricing-formulas.md`, `docs/paper-consumption.md`, `docs/printing-rate-management.md`, `docs/finishing-rate-management.md`, `docs/pricing-rule-management.md`, `docs/pricing-versioning.md`, `docs/pricing-snapshots.md`, `docs/pricing-api.md`, `docs/pricing-security.md`
- Product, Category & Media Catalog: `docs/product-management.md`, `docs/category-management.md`, `docs/product-options.md`, `docs/product-variants.md`, `docs/printing-specifications.md`, `docs/media-storage.md`, `docs/catalogue-api.md`
- Authentication, Sessions & RBAC: `docs/authentication.md`, `docs/authorization.md`, `docs/rbac-permission-matrix.md`, `docs/user-management.md`, `docs/session-management.md`, `docs/api-authentication.md`
- Public Storefront, UI/UX & SEO: `docs/design-system.md`, `docs/public-website.md`, `docs/frontend-architecture.md`, `docs/responsive-design.md`, `docs/accessibility.md`, `docs/localization.md`, `docs/seo.md`, `docs/assets-and-branding.md`
- Email & Security: `docs/email-configuration.md`, `docs/security.md`, `docs/database-security.md`
- Database Design & Dictionary: `docs/database-design.md`, `docs/database-dictionary.md`, `docs/database-erd.md`
- Migrations, Seeds & Testing: `docs/database-migrations.md`, `docs/database-seeders.md`, `docs/database-testing.md`, `docs/testing.md`
- Traceability, Deployment & Installer: `docs/requirements-traceability.md`, `docs/deployment.md`, `docs/installation.md`
