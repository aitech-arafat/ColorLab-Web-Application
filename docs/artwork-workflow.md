# ColorLab Printers — 6-Stage Artwork Workflow & Approval Rules

## 6 Preserved `artwork_stages`
1. `customer_upload` — Customer Upload / Design Brief Intake (`CLP-ART-YYYY-NNNNNN`)
2. `designer_review` — Designer Assignment & 18-Check Prepress Inspection
3. `design_revision` — Design Preparation / Customer-Requested Revision
4. `customer_preview` — Active Customer-Visible Proof Published for Review
5. `customer_approval` — Explicit Portal Terms Confirmation (`v1.0`) or Verified Channel Recording
6. `production_approval` — Production Master Package Prepared & Released to Phase 10 Production

## Stage Transition & Approval Guards (`artwork.workflow.ts` & `artwork.approval.ts`)
- Cannot enter `customer_preview` without an active customer-visible proof version (`PROOF_REQUIRED_FOR_PREVIEW`).
- Cannot record approval against a `withdrawn`, `superseded`, or file-less version.
- Customer Portal approval requires explicit `confirmedTerms: true` acknowledging spelling, phone numbers, layout, and RGB-to-CMYK expectations (`APPROVAL_STATEMENT_VERSION = 'v1.0'`), storing the primary file's SHA-256 checksum.
- Staff-assisted approval (`artwork.record_customer_approval`) strictly requires channel (`staff_in_person`, `staff_telephone`, `staff_email`, `staff_whatsapp`) and verifiable `evidenceReference`.
- Moving back from `production_approval` requires an explicit change-control reason.
