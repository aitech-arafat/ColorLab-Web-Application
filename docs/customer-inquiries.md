# ColorLab Printers — Customer Inquiries & Quotation Conversion

- Backed by `customer_inquiries` (`CLP-INQ-YYYY-XXXXXX` via `document_sequences`).
- Tracks contact details, linked `customer_id` (optional for new walk-in/phone leads), source channel (`phone`, `whatsapp`, `facebook`, `email`, `walk_in`, `website`, `referral`), printing summary, estimated quantity, budget (BDT), expected completion date, assigned sales executive, and status (`new`, `contacted`, `qualified`, `quoted`, `won`, `lost`, `closed`).
- **1-Click Quotation Conversion (`POST /api/v1/admin/crm/inquiries/:id/create-quotation`)**: Atomically inserts a draft `custom_quotes` record (`CLP-QTN-...`) + initial `custom_quote_items` & `quotation_versions`, links `converted_quote_id`, transitions inquiry status to `quoted`, and writes an immutable audit entry.
