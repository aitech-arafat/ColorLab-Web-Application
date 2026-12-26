# ColorLab Printers — Double-Entry Ledger Architecture (Phase 12)

## 1. Accounting Invariants
1. **Strict Balance Rule**: Every posted journal entry MUST satisfy `SUM(debit_amount) == SUM(credit_amount)` to exact `0.01 BDT` precision using `decimal.js`. Auto-balancing plug lines are strictly prohibited.
2. **Immutability**: Posted `journal_entries` and `journal_entry_lines` are immutable. Corrections are performed exclusively via reversal entries (`POST /api/v1/admin/accounting/journals/:id/reverse`) which create a new balanced contra journal referencing the original entry.
3. **Period-Close Enforcement**: Every posting date is validated against `financial_periods`. Postings into `closed` or `locked` periods are rejected (`409 PERIOD_CLOSED_OR_LOCKED`).
4. **Control Account Integrity**: Control accounts (`1100` Accounts Receivable, `2010` Accounts Payable) require explicit party attribution (`party_type`, `party_id`) and automatically mirror every posted movement into `customer_ledgers` or `supplier_ledgers` inside the same database transaction.
5. **Idempotent Cross-Module Posting**: Operational events across Orders, Payments, Purchases, Inventory, and Production route through `postAccountingEventTx` using deterministic `idempotency_key` values recorded in `accounting_events`.

## 2. Commercial Printing Chart of Accounts (COA)
- **Assets (`1xxx`)**: Cash in Hand (`1010`), Bank Main (`1020`), bKash (`1030`), Nagad (`1031`), Rocket (`1032`), Upay (`1033`), Undeposited Cheques (`1040`), Accounts Receivable Control (`1100`), Supplier Advances (`1150`), Raw Material Inventory (`1200`), Work-in-Progress / WIP (`1230`), Finished Goods Inventory (`1240`), Input Tax Receivable (`1250`), Fixed Assets & Printing Machinery (`1500`).
- **Liabilities (`2xxx`)**: Accounts Payable Control (`2010`), GRNI / Goods Received Not Invoiced (`2020`), Customer Advances & Deposits (`2110`), Output VAT / Tax Payable (`2200`), Accrued Operating Expenses (`2300`), Short/Long-Term Loans (`2500`).
- **Equity (`3xxx`)**: Owner Capital (`3010`), Owner Drawings (`3020`), Retained Earnings (`3100`), Opening Balance Equity (`3900`).
- **Revenue (`4xxx`)**: Printing Sales Revenue (`4010`), Design Service Revenue (`4015`), Delivery Charge Income (`4020`), Sales Returns & Allowances (`4090`), Scrap & Other Income (`4100`).
- **Direct COGS & Production (`5xxx`)**: Direct Material COGS (`5010`), Production Spoilage / Wastage (`5050`), Inventory Adjustment Variance (`5060`), Direct Production Overhead (`5100`).
- **Operating Expenses (`6xxx`)**: Staff Salaries (`6010`), Rent & Utilities (`6020`), Machine Maintenance (`6030`), Marketing & Delivery (`6040`), Bank & MFS Charges (`6050`), General Admin Expenses (`6090`).

## 3. Cross-Module Event Bridges Active in Phase 12
| Event Key | Trigger Module | Double-Entry Posting | Policy Gate |
|---|---|---|---|
| `goods_receipt_posted` | Purchases (GRN) | `Dr 1200 Inventory / Cr 2020 GRNI` | None (uses landed GRN cost) |
| `supplier_invoice_approved` | Purchases / AP | `Dr 2020 GRNI (+1250 Tax) / Cr 2010 AP` | 3-way match approval |
| `purchase_return_debit_note` | Purchases | `Dr 2010 AP / Cr 1200 Inventory` | Auto-creates `CLP-DN-` |
| `production_material_issued` | Inventory -> Press | `Dr 1230 WIP / Cr 1200 Inventory` | Requires `inventory_valuation_method` |
| `production_material_returned` | Press -> Inventory | `Dr 1200 Inventory / Cr 1230 WIP` | Requires `inventory_valuation_method` |
| `production_wastage_posted` | Press Spoilage | `Dr 5050 Spoilage / Cr 1230 WIP` | Requires `inventory_valuation_method` |
| `production_finished_goods_completed` | Press -> FG Store | `Dr 1240 Finished Goods / Cr 1230 WIP` | Requires `inventory_valuation_method` |
| `inventory_adjustment_posted` | Inventory Adjust | `Dr/Cr 5060 Variance vs 1200 Inventory` | Requires `inventory_valuation_method` |

## 4. Zero Synthetic Financial Data Policy
Fresh installs seed structural metadata only (`account_groups`, `accounts` at `0.00`, `expense_categories`, `income_categories`, `payment_accounts` at `0.00`, `payment_gateway_configs` as `unconfigured`, `accounting_event_mappings`, and `document_sequences`). Zero synthetic invoices, payments, journals, expenses, or fake balances are seeded.
