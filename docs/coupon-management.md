# ColorLab Printers — Coupon & Promo Management

## Coupon Scopes & Rules
- Table `coupons` and `coupon_redemptions` govern promotional codes:
  - **Scopes:** `all_orders`, `product`, `category`, `customer_group`.
  - **Discount Types:** `percentage` (1–100%, optional `max_discount_amount` BDT cap) or `fixed_amount` (BDT).
  - **Constraints:** `min_order_amount`, `usage_limit`, `per_customer_limit`, `starts_at`, `expires_at`, `stack_mode` (`stackable` vs `exclusive`), `is_active`, and `is_archived`.

## Atomic Redemption Integrity
- During checkout (`place-order`), coupons are re-verified inside the MySQL transaction under row-level locks (`FOR UPDATE`), ensuring `usage_limit` and `per_customer_limit` cannot be exceeded under concurrent requests.
- Each redemption writes an audit row into `coupon_redemptions` linked to `order_id` and `customer_id`.

## Admin ERP Workspace
- Staff holding `coupons.view` and `coupons.manage` manage coupons and inspect live redemption logs at `/admin/coupons`.
