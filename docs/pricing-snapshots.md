# ColorLab Printers — Pricing Snapshots & Future Cart/Order Integration

`pricing_snapshots` (Migration `0020_dynamic_pricing_engine.sql`) establishes the tamper-evident handoff contract between Phase 06 (Dynamic Pricing Engine) and Phases 07+ (Cart, Quotations, Orders):

- **Columns Captured:** `snapshot_uuid` (UUID v4), `product_id`, `product_version`, `pricing_rule_id`, `rule_version_number`, `pricing_method`, `quantity`, `dimensions_json`, `selected_options_json`, `rate_versions_json` (`paperRateId`, `printingRateId`, `finishingRateIds`, `taxRateId`, `discountIds`), `public_breakdown_json`, `internal_cost_breakdown_json` (saved only on authorized internal runs), `unit_price`, `subtotal_amount`, `charges_amount`, `discount_amount`, `tax_amount`, `total_amount`, `currency_code` (`BDT`), `expires_at`, and SHA-256 `integrity_hash`.
- **Tamper Resistance (`buildSnapshotIntegrityHash()`):** Computes SHA-256 over key calculation outputs and inputs using `SESSION_SECRET` / configured secret material so future cart checkout / quote conversion workflows can verify authenticity before committing an order.
- **Immutability:** Later edits to paper rates, press rates, or rule versions never rewrite existing `pricing_snapshots` rows.
