-- 0018_auth_rbac_enhancements.sql
-- Phase 03: Authentication, Session Tracking, Bilingual Permissions & Staff Invitations

ALTER TABLE users
  ADD COLUMN avatar_path VARCHAR(255) NULL AFTER preferred_language,
  ADD COLUMN terms_accepted_at DATETIME NULL AFTER email_verified_at,
  ADD COLUMN privacy_accepted_at DATETIME NULL AFTER terms_accepted_at;

ALTER TABLE permissions
  ADD COLUMN name_bn VARCHAR(150) NULL AFTER name_en;

ALTER TABLE user_sessions
  ADD COLUMN idle_expires_at DATETIME NULL AFTER expires_at,
  ADD COLUMN last_activity_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER idle_expires_at,
  ADD COLUMN last_reauth_at DATETIME NULL AFTER last_activity_at,
  ADD COLUMN csrf_token_hash CHAR(64) NULL AFTER payload,
  ADD COLUMN revoke_reason VARCHAR(120) NULL AFTER revoked_at,
  ADD KEY idx_sessions_idle (idle_expires_at);

CREATE TABLE IF NOT EXISTS email_change_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  new_email VARCHAR(191) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  revoked_at DATETIME NULL,
  requested_ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email_change_token (token_hash),
  KEY idx_email_change_user (user_id),
  CONSTRAINT fk_email_change_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_invitation_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  invited_by BIGINT UNSIGNED NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_invite_token (token_hash),
  KEY idx_staff_invite_user (user_id),
  CONSTRAINT fk_staff_invite_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_staff_invite_by FOREIGN KEY (invited_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
