# ColorLab Printers — Production Kanban Board UI

Implemented in `frontend/src/pages/admin/production/ProductionKanbanTab.tsx` inside `/admin/production?tab=kanban`.

## 10-Stage Column Layout
Displays columns strictly matching the 10 canonical `production_stages` in exact order:
`pre_press` -> `design_approval` -> `plate_setup` -> `printing` -> `cutting` -> `lamination` -> `binding_finishing` -> `quality_check` -> `packaging` -> `ready_for_dispatch`.

## Card Metadata & Safe Stage Actions
- Each card shows `job_card_number`, `job_number`, `order_number`, localized product name, quantity progress (`completed / target`), priority pill, due date, assigned press/staff, and visible `ON HOLD` badges.
- **Validated Transitions:** Selecting a target stage invokes `POST /api/v1/admin/production/job-cards/:jobCardId/stage`. All workflow gates (hold freeze, Artwork Release Gate, pending mandatory stage tasks, Quality Release Gate, and documented regression reason) are enforced server-side.
- Clicking any card opens `ProductionJobDetailDrawer` with full tabs for operations, materials, QC inspections, rework/reprints, packaging, audit history, printable A4 card link, and permission-gated cost summary.
