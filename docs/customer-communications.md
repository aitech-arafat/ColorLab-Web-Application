# ColorLab Printers — Customer Communication History

- Backed by `customer_communications` (`customers.manage_communications`).
- Records `channel` (`phone`, `whatsapp`, `email`, `in_person`, `sms`, `facebook_messenger`, `portal`), `direction` (`inbound`, `outbound`), `subject`, `summary`, `communication_at` (UTC stored, Dhaka displayed), optional `order_id`/`quote_id`/`inquiry_id`, and `staff_user_id`.
- **Auto-Follow-up Integration**: Logging a communication optionally creates a linked `customer_follow_ups` reminder in the same MySQL transaction when `nextFollowUpDate` is provided.
