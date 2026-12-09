# ColorLab Printers — User Management Guide (Phase 03)

## 1. Staff & User Endpoints (`/api/v1/users`)
- `GET /api/v1/users` (`users.view`) — Search by name, email, phone, or employee code; filter by role or account status; paginated results without password hashes.
- `POST /api/v1/users` (`users.create`) — Creates user, `staff_profiles` row, and `role_user` assignments atomically. Issues a 48-hour `staff_invitation_tokens` setup link via SMTP (or hashes an admin-supplied initial password without ever returning or logging plaintext passwords).
- `GET /api/v1/users/:id` (`users.view`) — Returns user details, role list, and staff profile.
- `PATCH /api/v1/users/:id` (`users.update`) — Updates user profile and `staff_profiles` attributes.
- `PATCH /api/v1/users/:id/status` (`users.manage_status`) — Activates, suspends, or locks accounts with mandatory reason; immediately revokes sessions when suspended/locked.
- `PUT /api/v1/users/:id/roles` (`users.assign_roles` + `requireRecentReauth`) — Updates role assignments and revokes active target sessions.
- `POST /api/v1/users/:id/revoke-sessions` (`auth.revoke_user_sessions`) — Forces sign-out across all active sessions for a target user.
- `GET /api/v1/users/:id/activity` & `GET /api/v1/users/:id/login-history` (`audit.view` or `users.view`) — Inspects activity logs, security events, and login attempt records.
- `GET /api/v1/users/audit-logs` (`audit.view`) — Inspects `system_audit_logs`.

## 2. Roles & Permissions Endpoints
- `GET /api/v1/roles` & `GET /api/v1/roles/:id` (`roles.view`) — Lists all 11 roles, user counts, and assigned permission keys.
- `GET /api/v1/permissions` (`roles.view`) — Lists granular permissions grouped by module.
- `PUT /api/v1/roles/:id/permissions` (`roles.manage` + `requireRecentReauth`) — Updates role permissions cleanly for non-protected roles and invalidates affected sessions.
