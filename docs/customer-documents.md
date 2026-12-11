# ColorLab Printers — Private Customer Documents Storage

## Disk Storage Outside Public Web Root
- Stored under `CUSTOMER_DOCUMENTS_DIR` (`storage/private/customer-documents/<customerId>/<uuid>.<ext>`) outside `dist/` and never exposed as static files.
- Controlled download streaming via `GET /api/v1/admin/customers/:id/documents/:docId/download` (`customers.view_documents`) with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.

## Validation & Security (`crm.storage.ts`)
- Allowed extensions: `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.zip`, `.docx`, `.xlsx` (max `CUSTOMER_DOC_MAX_BYTES`, default 10 MB).
- Magic-byte signature sniffing (`%PDF`, `89504E47`, `FFD8FF`, `RIFF....WEBP`, `504B0304`) rejects disguised executables or mismatched MIME files.
- SHA-256 content hashes and relative paths are recorded in `customer_documents`, and `resolveSafeCustomerDocumentPath()` blocks directory traversal (`..`).
- Archiving soft-marks `archived_at` / `archived_by` (`customers.manage_documents`) and writes to `system_audit_logs`.
