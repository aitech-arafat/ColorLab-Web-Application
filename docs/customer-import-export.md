# ColorLab Printers — Customer CSV / XLSX Import & Export Security

## Export (`GET /api/v1/admin/customers/export`)
- Generates UTF-8 BOM CSV (`\uFEFF`) so Bengali (`বাংলা`) company names and contact persons open cleanly in Microsoft Excel.
- **CSV Formula Injection Neutralization (`neutralizeSpreadsheetFormula`)**: Any cell beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` (even after leading whitespace) is prefixed with `'` before RFC-4180 quoting.

## Import Preview & Confirm (`/api/v1/admin/customers/import/preview` & `/import/confirm`)
- Restricted to `customers.import` + CSRF token.
- Pure-Node parser (`parseCsvRows`, `parseXlsxRows`) validates PK ZIP headers and bounds decompressed XML at 20 MB and 500 data rows (`CUSTOMER_IMPORT_MAX_ROWS`) — avoiding external vulnerable spreadsheet dependencies.
- Preview normalizes Bangladesh phones (`01XXXXXXXXX`), flags invalid numbers/missing names, scores duplicate conflicts against existing DB customers, and requires explicit confirmation before transactional insertion.
