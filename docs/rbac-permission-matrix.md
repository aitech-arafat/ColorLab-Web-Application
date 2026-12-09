# ColorLab Printers — RBAC Permission Matrix (11 Roles × 18 Modules)

Granular action-level permissions are seeded in `backend/database/seeds/0001_roles_and_permissions.sql` and expanded in `backend/database/seeds/0005_granular_permissions.sql`.

| Role Key | Bilingual Label | Scope Summary |
|---|---|---|
| `super_admin` | Super Admin / সুপার অ্যাডমিন | Unrestricted control across all 18 modules (`PROTECTED_ROLE_IMMUTABLE`) |
| `admin` | Admin / অ্যাডমিন | Staff onboarding (non-Super-Admin), catalog, pricing, orders, artwork, payments, production, inventory, delivery, operational reports, audit view |
| `manager` | Manager / ম্যানেজার | Order oversight & approval, production oversight, inventory/purchase approval, operational reports |
| `sales_executive` | Sales Executive / সেলস এক্সিকিউটিভ | Customer creation/updates, pricing view, quotations/orders, payment recording, delivery tracking |
| `designer` | Designer / ডিজাইনার | Assigned artwork viewing, revisions, proof submission, and production-ready artwork approval |
| `production_manager` | Production Manager / প্রোডাকশন ম্যানেজার | Job card creation, task assignment, stage updates, QC approval, operational reports |
| `production_staff` | Production Staff / প্রোডাকশন স্টাফ | Assigned production task progress and wastage updates |
| `inventory_manager` | Inventory Manager / ইনভেন্টরি ম্যানেজার | Inventory stock, adjustments, exports, suppliers, and purchase orders |
| `accountant` | Accountant / অ্যাকাউন্ট্যান্ট | Payments verification/refunds, double-entry journal/expense posting & reversals, financial reports, audit view |
| `delivery_staff` | Delivery Staff / ডেলিভারি স্টাফ | Assigned shipment lookup and dispatch/delivery status updates |
| `customer` | Customer / কাস্টমার | Catalog viewing, cart, own orders/quotations, own artwork upload/proof approval, own payments |
