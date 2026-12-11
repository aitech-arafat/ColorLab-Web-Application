# ColorLab Printers — CRM Architecture

The ColorLab Printers CRM (`backend/src/modules/crm/`, `/admin/crm`) connects customer inquiries, follow-ups, multi-channel communications, service issue resolution, and 1-click quotation conversion directly to MySQL tables (`customer_inquiries`, `customer_follow_ups`, `customer_communications`, `customer_service_issues`, `customer_notes`, `customer_documents`).

- **Workspace Summary (`GET /api/v1/admin/crm/workspace`)**: Reports live counts of assigned customers, pending/overdue follow-ups, active/new inquiries, open service issues, and recent communication entries.
- **Role Scope**: Staff holding `customers.view_all` see organization-wide CRM queues; Sales Executives without `customers.view_all` see strictly assigned/owned records.
