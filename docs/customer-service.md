# ColorLab Printers — Customer Service Issues & Complaints

- Backed by `customer_service_issues` (`CLP-TKT-YYYY-XXXXXX`, `customers.manage_service_issues`).
- Tracks printing quality, color mismatch, quantity shortage, delivery delay, billing question, or artwork issues with priority (`low`, `normal`, `high`, `urgent`), assigned staff, and status (`open`, `in_progress`, `awaiting_customer`, `resolved`, `closed`).
- **Resolution Workflow (`POST /api/v1/admin/crm/service-issues/:id/resolve`)**: Captures `resolutionNotes`, `resolved_by`, and `resolved_at` alongside full `system_audit_logs` history.
