# ColorLab Printers — Authentication Architecture (Phase 03)

## 1. Overview
ColorLab Printers implements a real, MySQL-backed authentication system under `/api/v1/auth`. All authentication checks execute parameterized `mysql2/promise` queries against `users`, `user_sessions`, `email_verification_tokens`, `password_reset_tokens`, `email_change_requests`, `staff_invitation_tokens`, `login_attempts`, `account_security_events`, and `activity_logs`.

If the database is unconfigured or installation is incomplete, authentication endpoints return `503` (`DATABASE_NOT_CONFIGURED`, `INSTALLATION_REQUIRED`, or `PENDING_MIGRATIONS`) without simulating login or leaking credentials.

## 2. Password Hashing & Strength Policy
- **Hashing Library:** `bcryptjs` (pure JavaScript, configurable cost factor `BCRYPT_ROUNDS=12`). Selected for verified compatibility on Node.js 22 LTS and owner-managed cPanel shared hosting without requiring native C++ compilation or SSH access.
- **Strength Validation:** Minimum length `PASSWORD_MIN_LENGTH` (default `8`, max `128`), requiring lowercase, uppercase, digit, and special character, while rejecting common weak passwords and substrings of the user's email or full name.

## 3. Core Flows
- **Customer Registration (`POST /api/v1/auth/register`):** Strictly assigns the `customer` role inside a database transaction creating both `users` and `customers` records, records legal consent timestamps (`terms_accepted_at`, `privacy_accepted_at`), hashes the password, creates a SHA-256 hashed 24-hour verification token, and attempts SMTP delivery. Strict validation blocks any `role` or `roles` escalation fields.
- **Email Verification (`POST /api/v1/auth/verify-email` & `POST /api/v1/auth/resend-verification`):** Single-use SHA-256 token verification activates `pending_verification` accounts (`status = 'active'`). Resend responses are enumeration-safe.
- **Sign In (`POST /api/v1/auth/login`):** Enforces active & verified account status, tracks `login_attempts`, applies lockout throttling (`MAX_FAILED_LOGIN_ATTEMPTS`, `ACCOUNT_LOCK_MINUTES`), returns generic `401 INVALID_CREDENTIALS` for unknown emails or wrong passwords, and generates a fresh 32-byte cryptographic `session_id` on login.
- **Password Recovery (`POST /api/v1/auth/forgot-password` & `POST /api/v1/auth/reset-password`):** Enumeration-safe forgot-password trigger, 30-minute single-use token, revokes all active sessions upon password reset, and also supports 48-hour staff invitation password setup (`mode=invite`).
- **Password Change & Profile (`POST /api/v1/auth/change-password` & `PATCH /api/v1/auth/profile`):** Verifies current password, rotates session ID, invalidates other sessions, and requires new-email confirmation before modifying `users.email`.
- **Initial Super Admin Bootstrap:** `createInitialSuperAdmin()` in `backend/src/modules/auth/auth.service.ts` is reserved strictly for the Phase 15 Installation Wizard / authorized CLI bootstrap and is never exposed as a public HTTP route.
