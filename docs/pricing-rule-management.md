# ColorLab Printers — Declarative Pricing Rules, Tiers & Precedence

## 1. Rule Precedence & Conflict Detection
`selectActivePricingRule()` (`backend/src/modules/pricing/pricing.rules.ts`) evaluates **published** active rules inside their effective date window:
1. Product-scoped rules (`product_id === product.id`) take precedence over category-scoped fallback rules (`product_id IS NULL && category_id === product.categoryId`).
2. Declarative conditions (`conditions_json`) filter eligibility against request context (`quantity`, `gsm`, `sideMode`, `colorMode`, `paperTypeId`, `isUrgent`, `pageCount`, or `selections.<optionCode>`) using only safe operators: `equals`, `not_equals`, `in`, `gte`, `lte`.
3. Rules sort by lowest numeric `priority` (ascending), then newest `id` descending.

## 2. Quantity Tier Overlap Guard
Before saving or updating `quantity_tiers`, `validateTierOverlaps()` checks every active bracket (`min_quantity` to `max_quantity`, where `null` means open-ended `∞`) and rejects overlapping ranges with `400 TIER_OVERLAP_ERROR`.
