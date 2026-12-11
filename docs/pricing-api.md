# ColorLab Printers — Dynamic Pricing REST API (`/api/v1`)

## 1. Public Storefront Route
- `POST /api/v1/public/pricing/calculate` (rate-limited via `publicReadLimiter`, zero auth required)
  - Request body validated by `publicCalculatePriceSchema` (`productSlug` or `productId`, `quantity`, optional `width`, `height`, `dimensionUnit`, `pageCount`, `sideMode`, `colorMode`, `paperTypeId`, `gsm`, `coverPaperTypeId`, `coverGsm`, `finishingOptionIds`, `finishingOptionCodes`, `isUrgent`, `includeDesignService`, `selections`, `saveSnapshot`).
  - Client overrides (`manualPriceOverrideTotal`, `customerGroupId`, `selectedAdditionalCostCodes`) are stripped by schema/service.
  - Returns `PublicPricingResponse` (`status`, `unitPrice`, `subtotal`, `customerChargesTotal`, `discountAmount`, `taxableAmount`, `taxAmount`, `isTaxInclusive`, `estimatedTotal`, `priceValidUntil`, `publicBreakdown`, optional `snapshotUuid`).

## 2. Admin ERP Routes (`/api/v1/admin/pricing/*`)
All Admin routes require valid authenticated session (`requireAuth`), RBAC permission check (`requirePermissions(...)`), and CSRF protection (`X-CSRF-Token` + CSRF cookie) on state-changing requests:

| Method & Endpoint | Permission Required | Purpose |
|---|---|---|
| `GET /overview` | `pricing.view` | Load rules, rates, machines, discounts, taxes, counts (masks internal costs unless `pricing.view_costs`) |
| `POST /calculate` | `pricing.calculate_internal` | Internal price + optional cost/margin simulation (`override_price` requires `pricing.override_price`) |
| `POST /paper-rates`, `PATCH /paper-rates/:id` | `pricing.manage_paper_rates` | Create/update paper rates with automatic history retirement |
| `POST /machines`, `PATCH /machines/:id` | `pricing.manage_machines` | Create/update press capacities, GSM/size limits & setup charges |
| `POST /printing-rates`, `PATCH /printing-rates/:id` | `pricing.manage_printing_rates` | Create/update color/side/technology rates |
| `POST /finishing-rates`, `PATCH /finishing-rates/:id` | `pricing.manage_finishing_rates` | Create/update finishing operation rates |
| `POST /additional-costs`, `PATCH /additional-costs/:id` | `pricing.manage_rules` | Create/update separated design/setup/labor/packaging/urgent costs |
| `POST /rules`, `PATCH /rules/:id` | `pricing.manage_rules` | Create/update draft rule + quantity tiers + immutable version entry |
| `GET /rules/:id/versions` | `pricing.view` | View historical version snapshots |
| `POST /rules/:id/publish`, `POST /rules/:id/retire` | `pricing.publish_rules` | Publish active rule version or retire rule |
| `POST /rules/:id/versions/:versionNumber/restore` | `pricing.manage_rules` | Clone historical snapshot into a new draft version |
| `POST /discounts`, `PATCH /discounts/:id` | `pricing.manage_discounts` | Create/update stackable or exclusive discounts |
| `POST /tax-rates`, `PATCH /tax-rates/:id` | `pricing.manage_tax_rates` | Create/update inclusive or exclusive tax rules |
| `GET /audit-logs` | `pricing.view_audit` | View redacted `pricing_engine` audit trail |
