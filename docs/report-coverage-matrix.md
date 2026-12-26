# ColorLab Printers — Report Coverage Matrix (Blueprint Section 19)

| Blueprint Report Area | Blueprint Report | Centralized Registry Key (`reports.pure.ts`) | Module-Level Coverage | Export Formats | Live DB Status |
| --- | --- | --- | --- | --- | --- |
| Executive | Cross-module overview | `executive_overview` | `dashboard` module | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Sales | Daily/Weekly/Monthly/Yearly, Product/Customer/Exec | `sales_orders`, `sales_quotations`, `catalog_products` | `dashboard`, `orders`, `quotations` | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Orders | Pending/Completed/Cancelled/Delayed/By Status | `sales_orders` (grouped by status + date range) | `orders` module | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Customers | Customer activity & CRM | `customers_overview` | `customers`, `crm` | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Artwork | Artwork & prepress workload | `artwork_queue` | `artwork` module | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Production | Summary, QC, Rework, Staff, Completion Time, Wastage | `production_jobs` | `production` reports endpoints | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Inventory | Current Stock, Low Stock, Movements, Consumption, Purchases | `inventory_stock`, `purchases_orders` | `inventory.getReports` / export | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Financial | Payments, Trial Balance, P&L, Ledger, AR/AP | `payments_collections`, `accounting_ledger_summary` | `accounting` CSV exports (Trial Balance, P&L) | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |
| Delivery | Shipments, Couriers, COD Settlement | `delivery_shipments` | `delivery` CSV export | CSV, XLSX, Print | IMPLEMENTED, NOT LIVE-VERIFIED |

> **Note:** The centralized reporting hub provides **12 live-query report families** backed by real SQL queries with zero synthetic data, complemented by specialized domain exports in Accounting, Inventory, Production, and Delivery. Genuine OOXML `.xlsx` generation and spreadsheet formula-injection neutralization are verified in `phase14.pure.test.ts`.
