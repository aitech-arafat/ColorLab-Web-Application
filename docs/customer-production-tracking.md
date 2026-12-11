# ColorLab Printers — Customer Production Tracking Portal

Implemented in `backend/src/modules/production/production.routes.ts` (`GET /api/v1/customer/production/orders/:orderIdOrNumber`) and rendered inside `frontend/src/pages/customer/CustomerOrdersView.tsx`.

## Customer-Safe Milestone Projection
Customers authenticated into their account can inspect live manufacturing progress on their own orders (`customer_id` ownership verified) via a clean bilingual (**English & বাংলা**) timeline:
- **Overall Progress Percentage (`0%–100%`):** Derived from `computeOverallProductionProgressPercent()`.
- **High-Level Milestone Strip:** Summarizes current press phase (`Pre-Press & Verification`, `Press Printing`, `Finishing & Binding`, `Quality Inspection`, `Packaging & Ready for Dispatch`) plus explicit `On Hold` status when an active manufacturing hold pauses progress.
- **Batch Breakdown:** Shows per-item job card reference code, current customer-friendly stage label, accepted progress badge, and `QC Verified` badge once cleared.

## Strict Data Redaction
Customer tracking responses **never** expose:
- Internal staff names, operator assignments, machine codes, or press schedules.
- Planned or operational production costs, margins, wastage quantities, or supplier/outsourcing pricing.
- Raw defect logs, internal hold audit notes, or private QC inspection files.
