# ColorLab Printers — Production Management Architecture (Phase 10)

The Commercial Printing Production Management module (Module 10) governs press-floor planning, job card creation, multi-operation routing, machine and operator scheduling, material & wastage planning, stage execution, quality control, rework/reprints, operational cost visibility, packaging, and dispatch handover readiness.

## Core Architecture
- **Backend Modules (`backend/src/modules/production/`):**
  - Pure deterministic domain modules (`production.eligibility.ts`, `production.workflow.ts`, `production.routing.ts`, `production.scheduling.ts`, `production.materials.ts`, `production.quantities.ts`, `production.costing.ts`, `production.completion.ts`, `production.document.ts`).
  - Transactional MySQL service (`production.service.ts`), parameterized repository (`production.repository.ts`), Zod validator (`production.validator.ts`), private QC evidence storage (`production.storage.ts`), controller & routes (`production.controller.ts`, `production.routes.ts`).
- **API Mounts (`backend/src/routes/v1/index.ts`):**
  - `/api/v1/admin/production/*` — Admin, Manager, Production Manager, Production Staff, Inventory Manager & Accountant operations.
  - `/api/v1/customer/production/orders/:orderIdOrNumber` — Customer-safe production progress tracking.
  - `/api/v1/production/qc-evidence/:evidenceUuid` — Authenticated private QC evidence download stream.
- **Database Migration & Baseline Seed:**
  - `backend/database/migrations/0024_production_management_workflow.sql` expands `printing_machines` and Phase 02 production tables while adding 11 tables (`machine_availability_windows`, `job_card_versions`, `production_routing_templates`, `production_material_requests`, `quality_defects`, `quality_inspection_evidence`, `reprint_requests`, `production_packages`, `production_staff_assignments`, `production_cost_records`, `production_change_requests`).
  - `backend/database/seeds/0011_phase10_production_permissions.sql` seeds 17 granular permissions (`production.*`), 6 document sequences (`CLP-JOB-`, `CLP-JC-`, `CLP-QC-`, `CLP-RWK-`, `CLP-RPR-`, `CLP-PKG-`), operating hours settings (`09:00`–`21:00`), and 5 routing templates with **zero synthetic jobs, machines, or KPIs**.
