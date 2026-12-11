# ColorLab Printers — Admin Navigation, Global Search & Notifications

## Grouped Collapsible Sidebar (`AdminLayout.tsx`)
- Organizes modules into 5 collapsible groups persisted in `localStorage` (`colorlab_admin_nav_groups`):
  1. **Overview**: ERP Dashboard, Notifications, Operational Reports.
  2. **Sales, Customers & CRM**: Customer Directory, Groups & Tiers, CRM Workspace, Orders, Custom Quotations, Coupons.
  3. **Catalog, Pricing & Artwork**: Categories, Products, Pricing Engine, Artwork Review.
  4. **Future Operations (Ph 10–13)**: Production, Inventory, Payments & Accounting, Delivery.
  5. **Administration & Security**: Users & Staff, 11 RBAC Roles, Audit Logs, System Settings, My Profile & Sessions.
- Every item filters dynamically against the authenticated user's permission set via `hasAnyPermission`.

## Global Workspace Search (`GET /api/v1/admin/search?q=...`)
- Searches across Customers, Orders, Quotations, Artwork Requests, Products, Categories, and Staff Users in parallel, strictly scoped by each user's permissions (`customers.view_all` vs own assigned customers, `orders.view_all` vs `orders.view_own`, `artwork.view_all` vs `artwork.view_assigned`).
- Clicking any result navigates directly to its module detail or pre-filtered queue (`?q=...` or `/admin/customers/:id`).

## Notification Bell & Center (`/admin/notifications`)
- Backed by `notifications` (`GET /api/v1/admin/notifications`, `POST /:id/read`, `POST /read-all`) for staff and `/api/v1/customer/notifications` for customers.
