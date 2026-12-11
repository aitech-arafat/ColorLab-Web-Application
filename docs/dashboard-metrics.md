# ColorLab Printers — Dashboard Metrics Definitions

All monetary metrics display in BDT (`৳`) and remain masked (`null`, `financialVisible: false`) unless the authenticated user holds `customers.view_financial` or `reports.view_financial`.

| Metric | Source Query & Semantics | Accounting Boundary |
|---|---|---|
| `totalOrdersInRange` | Non-draft `orders` created within selected `Asia/Dhaka` range | Operational order count |
| `ordersChangePercent` | Percentage delta vs preceding equal-length Dhaka period (`null` when previous = 0) | Operational |
| `confirmedSalesOrderValueInRange` | Sum of `orders.total_amount` excluding `cancelled` / `rejected` / `refunded` | Clearly labeled Operational Sales Order Value (not Phase 12 GL Revenue) |
| `verifiedPaymentsInRange` | Sum of verified `payments` when available | Operational receipts |
| `recognizedAccountingRevenue` | Always `null` in Phase 09 (`accountingStatusNoteEn`: Phase 12 required) | Authoritative GL revenue activates in Phase 12 |
| `conversionRatePercent` | Accepted/converted quotations divided by quotations in selected range | Operational quote metric |
| `overdueFollowUpsCurrent` | Pending `customer_follow_ups` whose `follow_up_date`/`follow_up_time` is past current `Asia/Dhaka` time | Scoped by `customers.view_all` or assigned sales executive |
