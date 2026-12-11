# ColorLab Printers — Artwork Management Architecture (Phase 08)

## Overview
Phase 08 implements a complete commercial printing **Artwork Management, Design Briefs, Prepress Verification, Immutable Versioning, Customer Proof Approval, and Production Release Gate** architecture backed by live MySQL tables (`0022_artwork_management_workflow.sql`) and private disk storage (`ARTWORK_STORAGE_DIR=storage/private/artwork`).

## Core Workflows
1. **Customer-Supplied Artwork (`customer_upload`)** — Customers upload print-ready files either pre-checkout on the product configurator (temp staged UUIDs linked atomically at checkout) or post-checkout inside `/customer?tab=artwork`.
2. **Professional Design Service (`design_service`)** — Customers submit structured 12-field design briefs (`designTitle`, `designCategory`, `designDescription`, `requiredText`, `companyName`, `brandInformation`, `preferredColors`, `preferredStyle`, `requiredDimensions`, `printingSpecifications`, `preferredCompletionDate`, `additionalInstructions`), reviewed and designed by an assigned ColorLab designer.
3. **Previous Approved Artwork Reuse / Modification (`artwork_reuse` / `artwork_modification`)** — Logged-in customers reuse previously approved production files from their order history with optional modification notes.

## Immutable Versioning & Production Release Gate
- Every customer upload, designer source upload, proof submission, and production master upload creates an immutable `artwork_versions` record (`v1`, `v2`, ...).
- Submitting a new revision or withdrawing an active proof automatically invalidates previous `artwork_approvals` rows and clears `is_production_ready = 0`.
- Orders flagged `requires_artwork = 1` cannot transition to `production_queued` (unless authorized supervisor override) until every artwork item satisfies all 8 checks in `evaluateArtworkReadiness()` and has a prepared `artwork_production_packages` record.
