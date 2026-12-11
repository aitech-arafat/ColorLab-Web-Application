# ColorLab Printers — Order-to-Production Integration (Phase 07 -> Phase 10)

## Pre-Production Order & Finance Gate (`production.eligibility.ts`)
Before an order (`orders` + `order_items`) enters press manufacturing, `evaluateProductionEligibility()` enforces:
- **Order Status:** Rejects `cancelled`, `rejected`, `refunded` (`ORDER_TERMINAL_BLOCKED`), pauses `on_hold` (`ORDER_ON_HOLD`), and requires `confirmed` or later (`ORDER_CONFIRMATION_REQUIRED`).
- **Valid Quantities:** Requires at least one printable `order_items` row with `quantity > 0`.
- **Advance Payment Verification / Credit Exception:** Compares `orders.paid_amount` vs `orders.required_advance_amount`. Unpaid advance balances prevent execution release (`ADVANCE_PAYMENT_REQUIRED`) unless the order or customer holds a valid approved credit override (`allowCreditOverride`).

## Bidirectional Order Contracts & ERP Links
- **Order Contract Synchronization:** Production batch creation, stage advances, holds, and completion atomically update `orders.production_status_contract`, `orders.status_key` (via `mapProductionStageToOrderStatus()`), and `order_status_history`.
- **Order Management Deep-Link:** `OrderManagementView.tsx` links directly to `/admin/production?q=<orderNumber>`, while `ProductionManagementView.tsx` supports instant order eligibility lookup and batch creation (`CreateProductionJobModal`).
- **Admin Dashboard (`dashboard.service.ts`):** `ErpDashboardView.tsx` renders live Phase 10 `overview.production` KPIs (`activeJobsCount`, `inPrintingCount`, `awaitingQcCount`, `onHoldCount`, `readyForDispatchCount`).
