# ColorLab Printers — 19-Status Order Workflow

## Lifecycle States
- **15 Standard Workflow Statuses:** `pending` → `confirmed` → `awaiting_artwork` → `artwork_review` → `artwork_approved` → `payment_pending` → `paid_verified` → `production_queued` → `printing` → `finishing` → `quality_check` → `ready_for_delivery` → `dispatched` → `delivered` → `completed`.
- **4 Exception / Terminal Statuses:** `on_hold`, `cancelled`, `rejected`, `refunded`.
- **Terminal Lock:** `completed`, `cancelled`, `rejected`, `refunded` cannot transition further.

## Transition & Prerequisite Guards
- Implemented centrally in `backend/src/modules/orders/orders.workflow.ts` (`validateOrderStatusTransition`).
- Entering `production_queued` verifies:
  1. `artwork_status_contract` is `approved` or `bypassed` whenever `requires_artwork` is enabled.
  2. `paid_amount >= required_advance_amount` when advance payment is required.
- Authorized staff may supply `forceOverride: true` with an audit note for supervisor exception handling; terminal status mutations remain strictly locked.
- Every transition writes an immutable entry to `order_status_history` and `system_audit_logs`.
