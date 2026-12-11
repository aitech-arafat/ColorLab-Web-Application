# ColorLab Printers — Customer Credit Control & Phase 12 Ledger Guard

## Credit Governance (`POST /api/v1/admin/customers/:id/credit-decision`)
- Strictly restricted to roles holding `customers.approve_credit` (`super_admin`, `admin`, `accountant`). Sales Executives cannot approve, raise, or override credit limits.
- Tracks `credit_eligible`, `credit_status` (`not_eligible`, `pending_review`, `approved`, `suspended`, `blocked`), `credit_limit`, `credit_notes`, `credit_approved_by`, and `credit_approved_at`.

## Phase 12 Ledger Readiness Guard (`evaluateCreditControlReadiness`)
- Authoritative credit exposure and available balance depend on Phase 12 double-entry `customer_ledgers` and `payments` allocation tables.
- In Phase 09, `evaluateCreditControlReadiness()` explicitly returns:
  - `authoritativeCreditAvailable: false`
  - `reasonCode: 'PHASE_12_LEDGER_REQUIRED'`
  - `manualReviewRequired: true`
  - `operationalUnpaidOrdersTotal`: sum of unpaid active order totals for manual staff review only.
- The system never fabricates available credit or auto-approves credit orders from incomplete operational totals.
