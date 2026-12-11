# ColorLab Printers — Decimal Formulas, Rounding, Discounts & Tax Math

All financial formulas execute with `decimal.js` (`precision: 24`, `ROUND_HALF_UP`) inside `backend/src/modules/pricing/pricing.decimal.ts` and `pricing.rules.ts`. Intermediate values remain unrounded until final BDT rounding.

## 1. Paper Purchasing Conversion
- `sheet`: `costPerSheet = purchaseRate`
- `ream`: `costPerSheet = purchaseRate / (sheetsPerReam || 500)`
- `kg` / `pack`: `costPerSheet = purchaseRate / conversionFactor` (strictly requires `conversionFactor > 0`)

## 2. Profit / Selling Strategies
- **Fixed Profit (`fixed_profit`):** `Selling = Cost + fixedProfitAmount`
- **Markup % (`markup_percent`):** `Selling = Cost × (1 + r / 100)`
- **Gross Margin % (`gross_margin_percent`):** `Selling = Cost / (1 - r / 100)`, strictly rejecting `r >= 100%` at both Zod validation (`400`) and engine execution.

## 3. Quantity Tier Modes
- `single_tier`: Applies matching tier unit override or tier discount to total cost before profit.
- `graduated`: Evaluates bracket-by-bracket across cumulative tiers using each bracket's `unitPriceOverride` or `discountPercent`.
- `rate_replacement`: Replaces total run rate using `unitPriceOverride × quantity` when matched.

## 4. Discounts & Tax Precedence
- **Discounts:** Evaluated after subtotal + urgent surcharge + minimum order floor, never producing a negative total (`clampNonNegative(subtotal - discount)`). Eligible `exclusive` discount with highest BDT reduction competes against cumulative sorted `stackable` discounts.
- **Tax (`is_inclusive` vs exclusive):**
  - Exclusive: `tax = taxableBase × (ratePercent / 100)`, `total = taxableBase + tax`
  - Inclusive: `netBeforeTax = taxableBase / (1 + ratePercent / 100)`, `tax = taxableBase - netBeforeTax`, `total = taxableBase`

## 5. Synthetic Walkthrough Examples (Illustrative Only — Not Seeded DB Data)
1. **Business Cards (Synthetic):** 1,000 cards (`3.5" × 2"`), 300 GSM Art Card (`23" × 36"` sheet at `12 BDT/sheet`), 4-color double-side offset, 5% wastage + 5 setup sheets -> optimal 90-up (`12 net + 1 waste + 5 setup = 18 sheets × 12 = 216 BDT paper`), 36 impressions @ `2 BDT` (min `200 BDT`), press setup + plates, 30% markup, 5% exclusive VAT -> positive itemized estimate in BDT with customer breakdown stripped of supplier rates.
2. **Large-Format PVC Banner (Synthetic):** `4 ft × 3 ft` (`12 sq.ft`) × `2 pcs` = `24 sq.ft` at `45 BDT/sq.ft` -> `1,080 BDT` base before optional eyelet finishing, margin, and VAT.
