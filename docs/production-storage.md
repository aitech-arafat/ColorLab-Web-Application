# ColorLab Printers — Persistent Storage Layout

All storage directories must live outside `public_html` (inside your app root, e.g., `/home/CPANEL_USERNAME/colorlab-printers/`), survive restarts and future code upgrades, and remain writable by your Node.js process user (**never use `chmod 777`** — use `0750` or `0755` for directories and `0600` for `.env` and lock files).

| Directory | Contents | Access |
|---|---|---|
| `storage/media/` | Public product catalog photography | Controlled API media routes |
| `storage/media/branding/` | Uploaded logo / branding assets | Controlled API media routes |
| `storage/private/artwork/` | Customer print artwork & `_tmp/` uploads | Private (authenticated, outside docroot) |
| `storage/private/customer-documents/` | Customer KYC/business files | Private |
| `storage/private/quotations/` | Custom quotation attachments | Private |
| `storage/private/qc-evidence/` | Quality control photos/evidence | Private |
| `storage/private/inventory-documents/` | Supplier/GRN/purchase documents | Private |
| `storage/private/payment-evidence/` | Payment slips/receipts | Private |
| `storage/private/financial-documents/` | Exported financial documents | Private |
| `storage/private/delivery-evidence/` | Proof-of-delivery photos/signatures | Private |
| `storage/private/backups/` | Optional local backup artifacts | Private |
| `backend/storage/private/` | `installed.lock.json`, `installer-state.json`, `.installer-mutation.lock` | Private (critical — preserve across upgrades) |

Private downloads enforce `X-Content-Type-Options: nosniff`, sanitized `Content-Disposition`, and `Cache-Control: private, no-store`.
