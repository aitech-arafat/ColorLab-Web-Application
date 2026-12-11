# ColorLab Printers — Admin Order & Quotation Operations

## ERP Workspaces
- **Orders Management (`/admin/orders`, `OrderManagementView.tsx`):**
  - Live MySQL order KPI strip (total, pending, pending cancellations, open unpaid BDT balance).
  - Multi-filter queue (19 statuses, 6 channels, 3 sources, payment status, search).
  - Create Manual Order modal across `walk_in`, `telephone`, `whatsapp`, `corporate`, `institutional`, and `website`.
  - Workflow transition form, internal/customer-visible notes, authorized financial adjustments (`surcharge`, `discount`, `correction`), staff assignment, cancellation review, and printable order sheets.
- **Custom Quotations (`/admin/quotations`, `QuotationManagementView.tsx`):**
  - Multi-item quotation editor with Phase 06 pricing helper, immutable version publishing (`quotation_versions`), print view, and quote-to-order conversion.
- **Coupons & Promos (`/admin/coupons`, `CouponManagementView.tsx`):**
  - Full coupon lifecycle CRUD and redemption history inspection.
