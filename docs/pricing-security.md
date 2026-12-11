# ColorLab Printers — Dynamic Pricing Security & Confidentiality Controls

1. **Server-Side Authority:** All price computation executes in Express (`pricing.service.ts` + `pricing.engine.ts`). The frontend never multiplies hidden costs or determines final payable totals.
2. **Confidential Cost & Margin Stripping:**
   - Public storefront (`calculatePublic`) always filters through `stripConfidentialPricingFields()`, hiding `rawPaperCost`, `paperWastageCost`, `printingImpressionCost`, `plateAndSetupCost`, `finishingCost`, `additionalProductionCost`, `totalProductionCost`, `profitAmount`, `markupPercentEffective`, `grossMarginPercentEffective`, `belowCostWarning`, supplier notes, and `internalCostBreakdown`.
   - Internal Admin APIs enforce granular RBAC masking: `sales_executive` without `pricing.view_costs` sees `purchaseRate: null`, `costPerSheet: 0`, and `notes: null` on paper rates, and receives null/omitted cost breakdown fields during simulation unless granted `pricing.view_costs` / `pricing.view_margins`.
3. **Price Override Protection:** `POST /api/v1/admin/pricing/calculate` returns `403 FORBIDDEN` if `manualPriceOverrideTotal` is supplied by any account lacking `pricing.override_price`.
4. **No Arbitrary Code Execution:** No `eval()`, `new Function()`, or dynamic JS expression evaluation exists anywhere in pricing condition evaluation or formula execution.
5. **Input Validation & Bounds:** All request payloads use strict Zod v4 schemas rejecting `NaN`, `Infinity`, negative quantities/rates, gross margin `>= 100%`, percentage discount `> 100%`, and overlapping quantity tiers.
6. **Parameterized Queries, CSRF & Redacted Auditing:** All SQL queries use `mysql2/promise` bound parameters (`?`); all admin mutations require verified CSRF tokens and log redacted before/after snapshots to `system_audit_logs`.
