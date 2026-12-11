# ColorLab Printers — Customer Follow-up Scheduling & Overdue Tracking

- Backed by `customer_follow_ups` (`customers.manage_follow_ups`).
- Follow-ups link to a `customer_id` (and optionally `inquiry_id`, `quote_id`, or `order_id`), `assigned_staff_id`, `follow_up_date`, `follow_up_time`, `priority` (`low`, `normal`, `high`, `urgent`), and `instructions`.
- **Asia/Dhaka Overdue Computation**: Evaluated dynamically against the Bangladesh (`Asia/Dhaka`, UTC+6) clock; overdue items surface immediately in the CRM Workspace and Admin Dashboard Action Center.
- **Lifecycle**: `pending` -> `completed` (`POST /api/v1/admin/crm/follow-ups/:id/complete` with `completionNotes`) or `cancelled` (`POST .../cancel`).
