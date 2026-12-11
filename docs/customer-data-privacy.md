# ColorLab Printers — Customer Data Privacy & RBAC Scoping

## Staff-Scoped Visibility
- Staff without `customers.view_all` (such as `sales_executive`) can only read or mutate customer profiles, contacts, addresses, notes, communications, follow-ups, inquiries, and documents where `assigned_sales_executive_id = actor.user.id` or `created_by = actor.user.id` (`canActorAccessCustomerRecord`). Direct URL probing (`/api/v1/admin/customers/:id`) returns `403` (IDOR blocked).

## Customer Portal Isolation
- Authenticated customers (`/customer`, `/api/v1/customer/*`) can only read their own `customers` record (`user_id = req.auth.user.id`), their own non-sensitive profile fields (`displayName`, `companyName`, `contactPerson`, `phone`, `whatsappNumber`, `preferredLanguage`, `preferredChannel`, `taxBinTin`), and their own notifications/orders/quotations/artwork.
- Internal staff notes (`customer_notes`), credit review remarks, internal costs, audit logs, and private internal documents (`is_customer_visible = 0`) are never exposed on `/customer` endpoints.
