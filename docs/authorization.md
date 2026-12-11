# ColorLab Printers — Authorization & RBAC Architecture (Phase 03)

## 1. Deny-by-Default Middleware Stack
Located in `backend/src/middleware/auth.ts`:
- `authenticateOptional` — Reads `cl_sid` cookie, validates session existence, non-revocation, absolute expiry, idle expiry, and active account status in MySQL.
- `requireAuth` — Rejects unauthenticated requests with `401 UNAUTHORIZED` (`SESSION_EXPIRED` / `SESSION_REVOKED` when applicable).
- `requireActiveAccount` — Blocks `suspended` (`403`), `locked` (`423`), or non-active accounts (`403`).
- `requireVerifiedEmail` — Requires `email_verified_at` (`403 EMAIL_NOT_VERIFIED`).
- `requireRecentReauth` — Requires recent password confirmation (`REAUTH_TTL_MINUTES`, default 15 minutes) for sensitive privilege changes (`PUT /api/v1/users/:id/roles`, `PUT /api/v1/roles/:id/permissions`).
- `requireRole(...roles)` / `requirePermission(key)` / `requireAnyPermission(...keys)` — Enforces role and permission membership server-side (`super_admin` bypasses permission key checks while remaining protected by explicit Super Admin safeguards).
- `requireResourceOwnership(resolver)` — Enforces record-level ownership and assignment scoping before returning or mutating domain data.

## 2. Privilege-Escalation & Super Admin Safeguards
- Public registration strictly assigns `customer`.
- Non-`super_admin` actors cannot create, edit, suspend, revoke sessions for, or assign roles on `super_admin` accounts.
- Non-`super_admin` actors cannot assign roles or edit role permissions containing permission keys their own account does not possess.
- `super_admin` role permissions are locked (`403 PROTECTED_ROLE_IMMUTABLE`).
- Inside database transactions (`FOR UPDATE`), ColorLab Printers prevents suspending, locking, or stripping the `super_admin` role from the **last active Super Admin** (`409 LAST_SUPER_ADMIN_PROTECTED`).
- Role or permission updates immediately revoke affected users' `user_sessions` so stale privileges cannot persist.

## 3. Commerce Ownership & RBAC Scoping (Phase 07)
- **Customer Portal Ownership:** `orders.service.ts`, `quotations.service.ts`, and `checkout.service.ts` resolve the caller's linked `customers.id` from `req.auth.user.id` and deny cross-customer reads, cancellations, decisions, address edits, or attachment downloads (`403`/`404`).
- **Admin Operation Gating:** `orders.change_status`, `orders.adjust`, `orders.assign`, `orders.cancel_approve`, `orders.create`, `quotations.publish`, `quotations.convert`, `coupons.manage`, and `pricing.override_price` are independently checked on Express routes and services.
- **Internal Cost Masking:** Order responses strip `internalCostSnapshot` unless the authenticated staff member holds `pricing.view_costs`.
