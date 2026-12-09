# ColorLab Printers — Authentication & RBAC API Reference (Phase 03)

All endpoints are mounted under `/api/v1`. State-changing requests require a valid `cl_csrf` cookie + matching `X-CSRF-Token` header.

## Authentication (`/api/v1/auth`)
- `GET /auth/csrf-token` — Issues/reuses CSRF cookie & token (`{ csrfToken }`).
- `GET /auth/me` — Returns current authenticated user, roles, permissions, and `lastReauthAt` (`503` if DB not ready, `401` if signed out).
- `POST /auth/register` — Public customer-only registration.
- `POST /auth/verify-email` — Consumes verification or email-change token (`mode: 'verify' | 'email-change'`).
- `POST /auth/resend-verification` — Enumeration-safe verification resend.
- `POST /auth/login` — Email/password login setting `HttpOnly` `cl_sid` session cookie.
- `POST /auth/logout` — Revokes current session and clears cookie.
- `POST /auth/logout-all` — Revokes all sessions for the current user.
- `POST /auth/forgot-password` — Enumeration-safe reset email trigger.
- `POST /auth/reset-password` — Consumes single-use reset or staff invitation token (`mode: 'reset' | 'invite'`).
- `POST /auth/change-password` — Verifies current password, updates hash, rotates session ID, revokes other sessions.
- `POST /auth/reauthenticate` — Refreshes `last_reauth_at` on the active session.
- `PATCH /auth/profile` — Updates full name, phone, preferred language, or triggers email-change verification.
- `GET /auth/sessions` — Lists active sessions for current user.
- `DELETE /auth/sessions/:sessionId` — Revokes a specific active session.

## Users, Roles & Permissions
- `GET /api/v1/users`, `POST /api/v1/users`, `GET /api/v1/users/:id`, `PATCH /api/v1/users/:id`
- `PATCH /api/v1/users/:id/status`, `PUT /api/v1/users/:id/roles`, `POST /api/v1/users/:id/revoke-sessions`
- `GET /api/v1/users/:id/activity`, `GET /api/v1/users/:id/login-history`, `GET /api/v1/users/audit-logs`
- `GET /api/v1/roles`, `GET /api/v1/roles/:id`, `PUT /api/v1/roles/:id/permissions`, `GET /api/v1/permissions`
