# ColorLab Printers — Phase 08 Artwork REST API Reference

## Pre-Checkout & Authenticated Private File Endpoints
- `POST /api/v1/artwork/temp` — Multipart temp file staging (`CSRF` + rate-limited; returns `uploadUuid`, `sha256Hash`, `warnings`).
- `GET /api/v1/artwork/files/:fileIdOrUuid/preview` — Authorized inline stream (`raster_image` / `pdf_object`; forces attachment for `.svg` and proprietary formats).
- `GET /api/v1/artwork/files/:fileIdOrUuid/download` — Authorized `Content-Disposition: attachment` stream.

## Customer Portal Endpoints (`/api/v1/customer/artwork`)
- `GET /` — List customer's artwork requests (filtered by stage, workflow, search).
- `GET /reusable-files` — Approved reusable production/print files from customer's prior orders.
- `POST /design-requests` — Submit or update 12-field professional design brief (`CSRF`).
- `GET /:id` — Full artwork workspace detail + `approvalTerms`.
- `POST /:id/upload` — Upload multiple files creating a new immutable version (`CSRF`).
- `POST /:id/reuse` — Copy an approved prior order file as a new version (`CSRF`).
- `POST /:id/feedback` — Post categorized feedback with optional `(x%, y%)` coordinate pin (`CSRF`).
- `POST /:id/revisions` — Submit structured revision request (invalidates existing approvals) (`CSRF`).
- `POST /:id/approve` — Explicit customer proof approval with `confirmedTerms: true` (`CSRF`).

## Admin & Designer Studio Endpoints (`/api/v1/admin/artwork`)
- `GET /summary`, `GET /designers`, `GET /`, `GET /:id`
- `GET /orders/:orderId/production-contract` — Phase 10 Production Management readiness & files contract.
- `POST /:id/assign` (`artwork.assign`), `POST /:id/accept`, `PATCH /:id/schedule`
- `POST /:id/prepress-review` (`artwork.prepress_review`), `POST /:id/proofs`, `POST /:id/proofs/:versionId/withdraw`
- `POST /:id/source-files`, `POST /:id/production-files` (`artwork.manage_production`)
- `POST /:id/feedback`, `PATCH /:id/revisions/:revisionId` (supports chargeable order surcharge via `orders.adjust`)
- `POST /:id/staff-approval` (`artwork.record_customer_approval`), `POST /:id/stage`, `POST /:id/release-production`
- `PATCH /files/:fileId/lifecycle`, `POST /storage/cleanup-temp` (`artwork.manage_storage`)
