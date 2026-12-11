# ColorLab Printers — Customer Portal Orders, Quotations & Addresses

## Portal Modules (`/customer`)
- **My Orders & Tracking (`CustomerOrdersView.tsx`):**
  - Searchable, status-filtered list of orders owned by the logged-in customer (`customer_id` verified on server).
  - Full order detail breakdown: BDT financial summary, advance vs due balance, itemized printing specifications, billing/shipping snapshots, chronological `order_status_history` timeline, and customer-visible notes.
  - Printable Order Confirmation rendered in a sandboxed iframe modal (`PrintableDocumentModal`).
  - **Request Cancellation** for eligible pre-production orders (`pending`, `confirmed`, `awaiting_artwork`, `artwork_review`, `payment_pending`, `on_hold`).
  - **Reorder into Cart** re-validating items against live Phase 06 pricing.
- **My Quotations (`CustomerQuotationsView.tsx`):**
  - Inspect quote line items, download private attachments securely, print commercial quote HTML, accept/reject/request revision, and convert accepted quotes to live orders.
- **Saved Addresses (`CustomerAddressesView.tsx`):**
  - Manage Bangladesh delivery and billing addresses across divisions, districts, and upazilas/thanas.
