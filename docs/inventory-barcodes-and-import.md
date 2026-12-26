# ColorLab Printers — Real Barcodes, QR Codes & Safe Import/Export (Phase 11)

## Real ISO Code-128B Barcodes & ISO-18004 QR Vectors (`backend/src/modules/inventory/inventory.barcode.ts`)
- **Zero Placeholder Stubs:** Implemented in pure TypeScript with zero external fragile binary bindings:
  - `encodeCode128B()` & `renderCode128BSvg()`: Generates valid **ISO/IEC 15417 Code-128B** start/checksum-mod-103/stop bar geometry `<svg>`.
  - `buildQrMatrix()` & `renderQrSvg()`: Generates valid **ISO/IEC 18004 Byte-Mode QR Versions 1–6 ECC-L** matrices with Reed-Solomon (`GF(256)`) error correction, alignment/finder/timing patterns, Mask 0, and BCH(15,5) format info.
  - `renderPrintableBarcodeLabelSvg()`: Produces a 380×175 label combining item code, SKU, GSM/dimensions, warehouse/bin code, Code-128B barcode, and QR payload.
- **XSS-Safe UI Rendering:** Frontend renders SVG assets exclusively via `<img src="data:image/svg+xml;utf8,..." />` and uses `PrintableDocumentModal` for print layout.

## Bilingual CSV & Pure-Node XLSX Import/Export (`backend/src/modules/inventory/inventory.importExport.ts`)
- Supports `.csv` and `.xlsx` (zero external native dependencies, built cleanly over `node:zlib` ZIP parser/builder).
- **CSV Formula-Injection Neutralization (`sanitizeSpreadsheetCell`):** Any cell beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with `'` prior to quoting/export.
- **UTF-8 BOM:** CSV exports prepend `\uFEFF` so Microsoft Excel opens Bengali (`বাংলা`) item & supplier names cleanly without garbled glyphs.
- Endpoints:
  - `GET /api/v1/admin/inventory/items/export?format=csv|xlsx`
  - `GET /api/v1/admin/inventory/items/import-template?format=csv|xlsx`
  - `POST /api/v1/admin/inventory/items/import` (validates every row individually, returning per-row error feedback without corrupting valid items)
  - `GET /api/v1/admin/suppliers/export?format=csv|xlsx`
  - `POST /api/v1/admin/suppliers/import`
