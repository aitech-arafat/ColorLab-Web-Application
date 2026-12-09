# ColorLab Printers — MySQL Session Management (Phase 03)

## 1. Storage & Cookies
- Sessions are persisted in the MySQL `user_sessions` table (no Redis required for cPanel shared hosting).
- Session cookie name: `cl_sid`.
- Attributes: `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` (`COOKIE_SECURE=auto` checks HTTPS / `X-Forwarded-Proto` behind cPanel reverse proxies).
- Frontend JavaScript never reads session cookies or stores auth tokens in `localStorage` or `sessionStorage`.

## 2. Lifetimes & Rotation
- **Absolute Expiry:** `SESSION_ABSOLUTE_TTL_HOURS` (default `12` hours, stored in `expires_at`).
- **Idle Expiry:** `SESSION_IDLE_TTL_MINUTES` (default `30` minutes, stored in `idle_expires_at` and rolled forward on authenticated requests when >60s since `last_activity_at`).
- **Session Fixation Protection:** A new 32-byte cryptographic `session_id` is generated on login and rotated upon password change.
- **Immediate Revocation:** Logging out, logging out all devices, resetting password, changing password, suspending an account, changing user roles, or editing role permissions revokes matching `user_sessions` rows (`revoked_at`, `revoke_reason`).
