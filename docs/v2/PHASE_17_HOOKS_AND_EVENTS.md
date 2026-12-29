# ColorLab Printers V2.0 — Phase 17 Hooks & Domain Events

## Design Principles
- **Safe in-process TypeScript callbacks only** — no dynamic code evaluation, no `eval()`, no execution of arbitrary uploaded JavaScript.
- **Deterministic priority ordering** (lower numeric priority runs first; ties broken by listener ID).
- **Error isolation:** a failing listener or subscriber is captured in the dispatch result and never crashes sibling listeners or the core process.
- **Output validation:** `applyFilters()` accepts a runtime type guard validator; invalid return values are rejected and the previous safe value is preserved.

## Core Extension Points (`CORE_EXTENSION_POINTS`)
| Hook Name | Kind | Owner | Description |
| --- | --- | --- | --- |
| `core.bootstrap.completed` | action | `core` | Fired once after predictable bootstrap completes. |
| `core.admin_navigation.build` | filter | `core` | Controlled extension point for future module nav items. |
| `core.public_settings.filter` | filter | `core` | Safe filtering of non-sensitive public settings. |
| `auth.admin_login.succeeded` | action | `auth` | Fired after isolated admin session login succeeds. |
| `auth.admin_logout.completed` | action | `auth` | Fired after isolated admin session logout completes. |
| `order.created` | action | `orders` | Fired after a printing order is persisted. |
| `quotation.approved` | action | `quotations` | Fired after quotation approval. |
| `artwork.approved` | action | `artwork` | Fired after customer artwork proof approval. |
| `payment.verified` | action | `payments` | Fired after payment verification. |
| `shipment.status_changed` | action | `delivery` | Fired on shipment status transitions. |
| `pricing.quote.filter` | filter | `pricing` | Controlled output-validated quote filter point. |

## Transaction-Aware Domain Events
`coreEventBus.createTransactionBuffer()` enables modules to enqueue events during a MySQL transaction and call:
- `flushAfterCommit()` only after `COMMIT` succeeds.
- `discardOnRollback()` when `ROLLBACK` occurs.
