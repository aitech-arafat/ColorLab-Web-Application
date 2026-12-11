# ColorLab Printers — Private Artwork Storage & File Security

## Private Storage Architecture (`artwork.storage.ts`)
- Stored exclusively outside the public web root under `ARTWORK_STORAGE_DIR` (default `storage/private/artwork`):
  - `_tmp/`: streaming Multer staging directory
  - `temp/<scope>/`: pre-checkout temporary uploads (`ARTWORK_TEMP_TTL_HOURS=24`)
  - `orders/<orderId>/`: permanent order-scoped UUID filenames (`<uuid>.<ext>`)
- Never served as static Express assets; every read goes through authenticated `/api/v1/artwork/files/:fileIdOrUuid/preview` or `/download` with strict ownership (`customer_id`) or staff RBAC checks and path-traversal validation (`resolveSafeArtworkFilePath`).

## Upload Validation & Honest Preview Policy
- Strict extension allowlist (`.pdf`, `.ai`, `.eps`, `.psd`, `.cdr`, `.tif`, `.tiff`, `.jpg`, `.jpeg`, `.png`, `.webp`, `.svg`, `.zip`).
- Rejects double executable extensions (e.g., `.pdf.exe`, `.exe.pdf`, `.php.jpg`) and PE/ELF/script headers.
- Parses SVG payloads and rejects `<script>`, inline `on*=` handlers, `javascript:`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`.
- Serves all files with `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Honest Preview Policy:** Raster images render in browser zoom/pin viewer; PDFs render via `<object type="application/pdf">`; `.ai`, `.cdr`, `.psd`, `.eps`, `.tiff`, `.svg`, and `.zip` are strictly `Content-Disposition: attachment` download-only.
- **Honest Malware Scan Status:** cPanel shared hosting Node.js environments lack a native antivirus daemon, so `malware_scan_status` explicitly records `'not_scanned'` (or `'quarantined'` by staff action) rather than claiming simulated virus scans.
