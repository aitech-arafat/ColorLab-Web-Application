# ColorLab Printers — Production Operational Reports

Implemented via `GET /api/v1/admin/production/reports` (permissions: `production.view_reports` or `production.view_all`) and rendered in `frontend/src/pages/admin/production/ProductionReportsTab.tsx`.

## Available Operational Analytics (Zero Fake Numbers)
All metrics query live MySQL rows across `Asia/Dhaka` date ranges and display `0` / empty tables cleanly until real shop orders run:
1. **Stage & Status Distribution:** Active counts of job cards across all 10 `production_stages` and holds.
2. **Machine Workload & Availability Summary:** Scheduled minutes and slot counts per machine alongside active maintenance/downtime windows.
3. **Quality Control & Defect Breakdown:** Pass/fail/conditional inspection totals, defect severity distribution (`minor`, `major`, `critical`), and defect categories.
4. **Rework, Reprint & Wastage Summary:** Total rework tasks, reprint batches, and logged physical wastage quantities by category.
5. **Cost & Variance Overview (`production.view_costs` only):** Aggregated quoted vs. planned vs. operational costs and variance amounts in `BDT (৳)`, strictly masked for roles lacking `production.view_costs`.
6. **Overdue / On-Time Delivery Readiness:** Counts of overdue vs. on-schedule active jobs and completed dispatch-ready packages.
