# ColorLab Printers — Dynamic Printing Pricing Engine (Phase 06 / Module 05)

## 1. Architecture Overview
ColorLab Printers computes real printing prices strictly on the **Express.js backend** (`backend/src/modules/pricing/`) using arbitrary-precision decimal math (`decimal.js`, `precision: 24`, `ROUND_HALF_UP`) and MySQL-persisted rate tables. The browser only sends selected customer specifications and displays returned BDT estimates—client-supplied prices, discounts, tax exemptions, or manual overrides are rejected or stripped.

```
Customer Selection (qty, size, paper, GSM, side, color, finishing, urgent, design)
   │
   ▼
pricingService.calculatePublic() / calculateInternal()
   ├── Load published pricing_rules (+ quantity_tiers), active paper_rates,
   │   printing_machines, printing_rates, finishing_rates, additional_production_costs,
   │   discounts, tax_rates
   ├── Evaluate declarative conditions_json (NO eval / Function)
   ├── Run pricing.engine.ts -> calculateDynamicPrice()
   │     ├── Publication Cover+Inner split or standard Sheet Imposition
   │     ├── Press run & plate/setup cost + finishing + additional production costs
   │     ├── Quantity tiers -> Markup / Gross Margin / Fixed Profit -> Urgent surcharge
   │     ├── Minimum order charge floor -> BDT rounding rule -> Below-cost check
   │     └── Exclusive/stackable discounts (non-negative clamped) -> Inclusive/Exclusive VAT
   └── Public callers: stripConfidentialPricingFields()
       Internal staff: RBAC field filtering (view_costs, view_margins, override_price)
```

## 2. Core Design Guarantees
- **Zero Fake Production Rates:** Baseline migrations and seeders never insert fictional BDT printing, paper, finishing, discount, or tax rates. Until administrators configure real rates in `/admin/pricing`, unconfigured products return `pricing_unavailable` or `manual_quote_required` rather than `0 BDT`.
- **Single-Source Wastage Precedence:** Spoilage applies from one resolved source (`rule`, `paper_rate`, `machine`, or `highest`) plus optional setup waste sheets so wastage is never double-counted.
- **No `eval()` / Dynamic Code:** Custom conditions use declarative operators (`equals`, `not_equals`, `in`, `gte`, `lte`) and typed JSON configuration (`components_json`, `imposition_config_json`).
- **Time-Zone Safe Effective Windows:** Rate lookups compare UTC datetimes stored in MySQL (`effective_from` / `effective_to`), displayed in `Asia/Dhaka` inside the Admin ERP.
