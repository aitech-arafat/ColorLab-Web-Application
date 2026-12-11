# ColorLab Printers — Customer Portal Account Linking

- Allows authorized staff (`customers.link_account`) to link or invite an offline walk-in/corporate customer profile (`customers.id`) to a registered portal account (`users.id`, role `customer`) via `POST /api/v1/admin/customers/:id/link-account`.
- **Two Verified Linking Flows:**
  1. **Link Existing Verified Account**: Matches `userId` or `email` against `users` (`customer` role, not already linked to another customer record).
  2. **Send Account Invitation / Creation**: Creates a pending `customer` user (`email_verified_at = NULL`, unusable random hash) and dispatches a tokenized setup invitation via SMTP when configured (returned gracefully with honest `SMTP not configured` status if SMTP is inactive in preview).
- **Portal Ownership Guard:** A customer profile can only link to one portal user (`customers.user_id UNIQUE`), and `orders`/`quotations`/`artwork` enforce strict `customer_id` isolation.
