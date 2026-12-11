# ColorLab Printers — cPanel Persistent Media Storage (`MEDIA_STORAGE_DIR`)

## Storage Layout
- Configured via `MEDIA_STORAGE_DIR` (default `storage/media`, excluded from git except `.gitkeep` and stored outside `dist/` so builds preserve uploaded files).
- Isolated subdirectories: `products/`, `categories/`, `thumbnails/`.
- Database registry (`media_assets`) records scope, UUID filename, relative path, MIME type, byte length, dimensions, SHA-256 checksum, entity reference, and orphan state.

## Upload & Serving Security (`backend/src/modules/media/`)
- **Memory-Buffered Parsing:** `multer.memoryStorage()` capped by `MEDIA_MAX_UPLOAD_BYTES` (default 5 MB).
- **Binary Header & Dimension Validation (`validateImageBuffer`):** Pure-TypeScript parser verifies authentic JPEG (`SOF`), PNG (`IHDR`), or WebP (`VP8`/`VP8L`/`VP8X`) headers and dimensions (`16×16` to `8000×8000`) while rejecting PHP, SVG, HTML/scripts, PDF, ELF/PE executables, polyglots, and corrupted files.
- **UUID Naming & Traversal Prevention (`resolveSafeMediaFilePath`):** Rejects arbitrary filenames/scopes, generates `crypto.randomUUID()` filenames, and enforces strict `path.resolve` + trailing `path.sep` containment.
- **Safe Serving:** `GET /api/v1/media/public/:scope/:filename` sets explicit image `Content-Type`, `X-Content-Type-Options: nosniff`, and cache headers.
- **Orphan Cleanup:** Replacing or deleting category/product images removes disk files only when unreferenced elsewhere; `GET /api/v1/admin/media/orphans` and `POST /api/v1/admin/media/orphans/cleanup` purge unreferenced files with audit logs.
