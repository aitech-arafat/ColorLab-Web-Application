# ColorLab Printers — Measurement Conversion, Sheet Imposition & Paper Consumption

Implemented in `backend/src/modules/pricing/pricing.conversion.ts` and `backend/src/modules/pricing/pricing.imposition.ts`.

## 1. Measurement Conversions
Supported length units: `mm`, `cm`, `in` (`25.4 mm`), `ft` (`304.8 mm`), `m` (`1000 mm`). Area outputs report `sqin`, `sqft` (`144 sqin`), and `sqm`. Zero, negative, `NaN`, or extreme non-finite values raise `RangeError` and return a structured `400`/`pricing_unavailable` error.

## 2. Press Sheet Imposition Algorithm
1. Convert parent sheet dimensions (`inch`, `cm`, or `mm`) and item trim dimensions (`mm|cm|in|ft|m`) into inches.
2. Validate sheet against machine `max_width_inch × max_height_inch` (rotation-agnostic short-side/long-side check); oversized sheets return `manual_quote_required` (`SHEET_EXCEEDS_MACHINE_CAPACITY`).
3. Subtract gripper (`gripperMm`), left/right (`marginLeftMm`, `marginRightMm`), and bottom (`marginBottomMm`) margins to compute usable sheet area.
4. Expand item slot by `2 × bleedMm` and compute fit across gutters (`gutterXMm`, `gutterYMm`):
   $$\text{fit}(\text{usable}, \text{slot}, \text{gutter}) = \left\lfloor \frac{\text{usable} + \text{gutter}}{\text{slot} + \text{gutter}} \right\rfloor$$
5. Evaluate normal (`0°`) vs rotated (`90°`, when `allowRotation !== false`) orientations and choose maximum yield (`productsPerSheet`). If `overrideProductsPerSheet` is configured on the rule, it takes precedence. If yield is `0` or `complexDielineManualQuote` is enabled without an override, return `manual_quote_required`.
6. Compute sheet consumption strictly rounding upward to whole physical sheets:
   - `netSheetsRequired = ceil(quantity / productsPerSheet)`
   - `wastagePercent = resolveWastagePercent(...)` (single resolved source via `rule_only`, `paper_only`, `machine_only`, or `highest`)
   - `wastageSheets = wasteSetupSheets + ceil(netSheetsRequired × wastagePercent / 100)`
   - `totalPhysicalSheets = netSheetsRequired + wastageSheets`
   - `impressionsRequired = totalPhysicalSheets × (sideMode === 'double_side' ? 2 : 1)`

## 3. Publication Cover + Inner Stock Mode
When `componentsConfig.hasCoverAndInner = true` and `pageCount` is provided, the engine computes **cover stock consumption** (4 cover pages / 2 leaves per book divided by cover imposition yield) independently from **inner text stock consumption** (`ceil((innerPages / 2) × quantity / innerPerSheet)`), allowing distinct cover GSM (e.g., 300 GSM Art Card) and inner paper GSM (e.g., 100 GSM Art Paper).
