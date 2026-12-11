# ColorLab Printers — Shopping Cart System

## Architecture & Persistence
- Database-backed persistent shopping carts stored in `carts` and `cart_items` using InnoDB MySQL (`utf8mb4`).
- Guest sessions receive an HTTP-only signed `cl_cart` cookie (`cart_uuid`) that resolves cleanly in `GET/POST/PATCH/DELETE /api/v1/cart*`.
- Upon login via `POST /api/v1/auth/login`, `cartService.mergeGuestCartOnLogin(guestUuid, userId)` merges guest line items atomically into the authenticated customer's active cart, combining identical configurations using deterministic SHA-256 `spec_hash` matching (`buildCanonicalSpecHash`).

## Dynamic Pricing Integrity
- Client requests never supply trusted prices or discounts.
- Adding, updating, or loading cart items executes the Phase 06 Dynamic Pricing Engine (`calculateDynamicPrice`) for live rates and stores `pricing_snapshot_json` alongside `unit_price`, `discount_amount`, `tax_amount`, and `line_total`.
- When live pricing shifts after an item was added, the cart response computes `priceChangedSinceAdded` and recalculates totals safely before checkout.

## Coupon Integration
- Cart coupons apply via `POST /api/v1/cart/coupon` and detach via `DELETE /api/v1/cart/coupon`.
- Coupon discount calculations run strictly server-side using `Decimal.js` in `BDT`.
