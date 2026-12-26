# Phase 13 — Delivery Management, Courier Integration & COD Settlement

## Overview
ColorLab Printers implements end-to-end delivery management on top of Phases 00–12 while keeping the **7 canonical delivery statuses**:
`pending`, `ready_for_dispatch`, `dispatched`, `in_transit`, `delivered`, `failed_delivery`, `returned`.

## Database Changes
- Migration: `backend/database/migrations/0027_phase13_delivery_management.sql`
  - Additive columns on `delivery_methods`, `delivery_zones`, `shipments`, `shipment_items`, `delivery_attempts`, and `delivery_status_history`.
  - **22 new domain tables** bringing the schema to **243 domain tables** (`245` including migration/seed ledgers).
- Baseline Seed: `backend/database/seeds/0014_phase13_delivery_permissions.sql`
  - **24 new granular `delivery.*` permissions** (`223` total unique permissions across 11 roles).
  - 7 structural delivery methods, 11 bilingual failure reasons, 6 unconfigured Bangladesh courier providers (`pathao`, `steadfast`, `redx`, `paperfly`, `sundarban`, `sa_paribahan`).
  - 10 new document sequences (`CLP-SHP-`, `CLP-DSP-`, `CLP-DCH-`, `CLP-MNF-`, `CLP-POD-`, `CLP-COD-`, `CLP-HND-`, `CLP-SET-`, `CLP-RTN-`, `CLP-DIN-`).
  - **Zero synthetic operational or financial data:** No shipments, bookings, attempts, PODs, COD collections, handovers, or settlements are seeded.

## Honest External Integration Status
- Courier APIs are **unconfigured** (`integration_mode = 'manual'`, `credentials_status = 'unconfigured'`, `auto_booking_enabled = 0`).
- Live external MySQL, SMTP, SMS, and courier API calls remain unconfigured / NOT RUN in preview.
