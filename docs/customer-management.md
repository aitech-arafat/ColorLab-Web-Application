# ColorLab Printers — Customer Management & 360° Profile

## Directory & Lifecycle (`/admin/customers`)
- Generates unique sequential customer codes (`CLP-CUS-YYYY-XXXXXX` via `document_sequences`).
- Supports `individual` and `business` profiles mapped to 12 configurable printing classifications (`customer_classifications`: Individual, Retail, Wholesale, Corporate, Educational Institution, Madrasa, Government Org, NGO, Printing Reseller, Advertising Agency, Election Campaign, Other Business).
- Server-side search, filtering (status, group, classification, sales executive, tag), sorting, pagination, bulk group/sales-executive assignment, and safe archive/restore (historical orders and quotes remain intact via `ON DELETE RESTRICT`).

## Duplicate Detection (`scoreDuplicateCustomerMatch`)
- Automatically checks BD-normalized phone (`01XXXXXXXXX`), WhatsApp, email, and company name (`POST /api/v1/admin/customers/check-duplicate`) prior to customer creation or import. Staff must explicitly confirm duplicate override if conflicts exist.

## 360° Profile (`/admin/customers/:id`)
Unifies Overview KPIs, Contacts & Bangladesh Division/District/Upazila Addresses, Orders & Quotations, Artwork & Operational Financial Summary, Categorized Notes, Asia/Dhaka Follow-ups, Communications Log, Private Documents, Unified Timeline, Special Pricing, Payment Terms, Credit Guard, and Portal Account Linking.
