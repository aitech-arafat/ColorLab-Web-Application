# ColorLab Printers — Order Management System

## Core Order Tables & Numbering
- `orders`, `order_items`, `order_item_options`, `order_status_history`, `order_notes`, `order_adjustments`, and `order_cancellations`.
- Order numbers follow `CLP-ORD-YYYY-NNNNNN` allocated safely under `FOR UPDATE` row locking in `document_sequences` using the `Asia/Dhaka` calendar year.
- Tracking codes follow `CLP-TRK-YYYY-XXXXXXXX`.

## Channels & Sources
- **Order Sources:** `web_storefront`, `admin_manual`, `quotation_converted`.
- **Order Channels:** `website`, `walk_in`, `telephone`, `whatsapp`, `corporate`, `institutional`.
- Staff with `orders.create` can create manual counter/phone/corporate orders with automatic Phase 06 pricing or authorized `pricing.override_price` overrides.

## Phase Contracts Preserved
- Orders cleanly initialize integration fields (`requires_artwork`, `artwork_status_contract`, `production_status_contract`, `delivery_status_contract`, `required_advance_amount`, `paid_amount`, `due_amount`) for Phase 08 (Artwork), Phase 10 (Production), Phase 12 (Payments/Accounting), and Phase 13 (Delivery) without pre-implementing those phases.
