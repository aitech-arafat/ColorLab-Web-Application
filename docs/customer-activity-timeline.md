# ColorLab Printers — Unified Customer 360° Activity Timeline

- Endpoint: `GET /api/v1/admin/customers/:id/activity`.
- Aggregates chronological customer history across 7 live MySQL tables without synthetic events:
  - Orders placed (`orders`)
  - Custom quotations created/quoted (`custom_quotes`)
  - Inquiries & lead updates (`customer_inquiries`)
  - Communication entries (`customer_communications`)
  - Scheduled & completed follow-ups (`customer_follow_ups`)
  - Service issues & resolutions (`customer_service_issues`)
  - Staff notes (`customer_notes`)
- Returns unified entries ordered newest-first with event type, actor name, summary, reference code, and timestamp formatted cleanly in `Asia/Dhaka`.
