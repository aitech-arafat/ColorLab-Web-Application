import crypto from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  checkDatabaseReadiness,
  executeStatement,
  executeWithConnection,
  queryRows,
  queryWithConnection,
  withTransaction,
} from '../../config/database.js';
import { isDatabaseConfigured } from '../../config/env.js';
import { SYSTEM_ROLES, type SystemRole } from '../../config/constants.js';
import { AppError } from '../../errors/AppError.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';
import { redactSensitiveData } from '../../utils/password.js';
import type {
  AccountStatus,
  ActiveSessionView,
  AuthUserSummary,
  PreferredLanguage,
} from './auth.types.js';

export interface UserRow extends RowDataPacket {
  id: number | string;
  uuid: string;
  full_name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  status: AccountStatus;
  preferred_language: PreferredLanguage;
  avatar_path: string | null;
  email_verified_at: string | Date | null;
  last_login_at: string | Date | null;
  last_login_ip: string | null;
  failed_login_count: number | string;
  locked_until: string | Date | null;
  deleted_at: string | Date | null;
}

interface RoleKeyRow extends RowDataPacket {
  role_key: string;
}

interface PermissionKeyRow extends RowDataPacket {
  permission_key: string;
}

interface TokenRow extends RowDataPacket {
  id: number | string;
  user_id: number | string;
  expires_at: string | Date;
  used_at: string | Date | null;
  revoked_at: string | Date | null;
  new_email?: string;
}

interface SessionWithUserRow extends RowDataPacket {
  session_id: string;
  user_id: number | string;
  expires_at: string | Date;
  idle_expires_at: string | Date | null;
  last_activity_at: string | Date;
  last_reauth_at: string | Date | null;
  revoked_at: string | Date | null;
  uuid: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: AccountStatus;
  preferred_language: PreferredLanguage;
  avatar_path: string | null;
  email_verified_at: string | Date | null;
  last_login_at: string | Date | null;
  locked_until: string | Date | null;
  deleted_at: string | Date | null;
}

interface SessionListRow extends RowDataPacket {
  session_id: string;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string | Date;
  last_activity_at: string | Date;
  expires_at: string | Date;
  idle_expires_at: string | Date | null;
}

function toIsoOrNull(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function filterSystemRoles(keys: string[]): SystemRole[] {
  const allowed = new Set<string>(SYSTEM_ROLES);
  return keys.filter((k): k is SystemRole => allowed.has(k));
}

export class AuthRepository {
  async ensureApplicationInstalled(): Promise<void> {
    if (!isDatabaseConfigured()) {
      throw new AppError(
        'MySQL database is not configured. Complete installation setup before signing in.',
        503,
        'DATABASE_NOT_CONFIGURED',
      );
    }

    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);

    if (readiness.status === 'unreachable') {
      throw new AppError(
        'Database connection is currently unavailable.',
        503,
        'DATABASE_UNREACHABLE',
      );
    }

    if (readiness.status === 'not_installed') {
      throw new AppError(
        'Application installation is not complete. Run database setup before authenticating.',
        503,
        'INSTALLATION_REQUIRED',
      );
    }

    if (readiness.status === 'pending_migrations') {
      throw new AppError(
        'Database migrations are pending. Complete migrations before authenticating.',
        503,
        'PENDING_MIGRATIONS',
      );
    }
  }

  async findUserByEmail(email: string): Promise<UserRow | null> {
    const normalized = email.trim().toLowerCase();
    const rows = await queryRows<UserRow[]>(
      `SELECT id, uuid, full_name, email, phone, password_hash, status, preferred_language,
              avatar_path, email_verified_at, last_login_at, last_login_ip,
              failed_login_count, locked_until, deleted_at
       FROM users
       WHERE email = ? AND deleted_at IS NULL
       LIMIT 1`,
      [normalized],
    );
    return rows[0] ?? null;
  }

  async findUserById(userId: number): Promise<UserRow | null> {
    const rows = await queryRows<UserRow[]>(
      `SELECT id, uuid, full_name, email, phone, password_hash, status, preferred_language,
              avatar_path, email_verified_at, last_login_at, last_login_ip,
              failed_login_count, locked_until, deleted_at
       FROM users
       WHERE id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [userId],
    );
    return rows[0] ?? null;
  }

  async getUserRolesAndPermissions(
    userId: number,
    connection?: PoolConnection,
  ): Promise<{ roles: SystemRole[]; permissions: string[] }> {
    const runRoleQuery = connection
      ? queryWithConnection<RoleKeyRow[]>(
          connection,
          `SELECT r.role_key
           FROM role_user ru
           INNER JOIN roles r ON r.id = ru.role_id
           WHERE ru.user_id = ?`,
          [userId],
        )
      : queryRows<RoleKeyRow[]>(
          `SELECT r.role_key
           FROM role_user ru
           INNER JOIN roles r ON r.id = ru.role_id
           WHERE ru.user_id = ?`,
          [userId],
        );

    const runPermQuery = connection
      ? queryWithConnection<PermissionKeyRow[]>(
          connection,
          `SELECT DISTINCT p.permission_key
           FROM role_user ru
           INNER JOIN permission_role pr ON pr.role_id = ru.role_id
           INNER JOIN permissions p ON p.id = pr.permission_id
           WHERE ru.user_id = ?`,
          [userId],
        )
      : queryRows<PermissionKeyRow[]>(
          `SELECT DISTINCT p.permission_key
           FROM role_user ru
           INNER JOIN permission_role pr ON pr.role_id = ru.role_id
           INNER JOIN permissions p ON p.id = pr.permission_id
           WHERE ru.user_id = ?`,
          [userId],
        );

    const [roleRows, permRows] = await Promise.all([runRoleQuery, runPermQuery]);
    return {
      roles: filterSystemRoles(roleRows.map((r) => r.role_key)),
      permissions: permRows.map((p) => p.permission_key),
    };
  }

  toUserSummary(
    row: UserRow | SessionWithUserRow,
    roles: SystemRole[],
    permissions: string[],
  ): AuthUserSummary {
    const idValue = 'user_id' in row && row.user_id !== undefined ? row.user_id : row.id;
    return {
      id: Number(idValue),
      uuid: row.uuid,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      preferredLanguage: row.preferred_language,
      avatarPath: row.avatar_path ?? null,
      emailVerifiedAt: toIsoOrNull(row.email_verified_at),
      lastLoginAt: toIsoOrNull(row.last_login_at),
      roles,
      permissions,
    };
  }

  async createCustomerUserWithProfile(input: {
    fullName: string;
    email: string;
    phone: string;
    passwordHash: string;
    preferredLanguage: PreferredLanguage;
    customerType: 'individual' | 'business';
    companyName?: string | null;
    tokenHash: string;
    tokenExpiresAt: Date;
    ipAddress: string;
  }): Promise<{ userId: number; uuid: string }> {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [input.email],
      );
      if (existing.length > 0) {
        throw new AppError(
          'An account with this email address already exists.',
          409,
          'EMAIL_ALREADY_EXISTS',
        );
      }

      const roleRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        "SELECT id FROM roles WHERE role_key = 'customer' LIMIT 1",
      );
      if (roleRows.length === 0) {
        throw new AppError(
          'Baseline customer role is missing from database seeds.',
          500,
          'MISSING_ROLE_SEED',
        );
      }
      const customerRoleId = Number(roleRows[0].id);

      const userUuid = crypto.randomUUID();
      const userInsert = await executeWithConnection(
        conn,
        `INSERT INTO users (
          uuid, full_name, email, phone, password_hash, status, preferred_language,
          terms_accepted_at, privacy_accepted_at
        ) VALUES (?, ?, ?, ?, ?, 'pending_verification', ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
        [
          userUuid,
          input.fullName,
          input.email,
          input.phone,
          input.passwordHash,
          input.preferredLanguage,
        ],
      );
      const userId = Number(userInsert.insertId);

      await executeWithConnection(
        conn,
        'INSERT INTO role_user (user_id, role_id, assigned_by) VALUES (?, ?, NULL)',
        [userId, customerRoleId],
      );

      const customerCode = `CL-CUST-${String(userId).padStart(6, '0')}`;
      await executeWithConnection(
        conn,
        `INSERT INTO customers (
          user_id, customer_code, customer_type, display_name, company_name, email, phone, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          userId,
          customerCode,
          input.customerType,
          input.fullName,
          input.companyName ?? null,
          input.email,
          input.phone,
        ],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [userId, input.tokenHash, input.tokenExpiresAt],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address, metadata_json)
         VALUES (?, 'CUSTOMER_REGISTERED', 'info', ?, ?)`,
        [userId, input.ipAddress, JSON.stringify({ customerCode })],
      );

      return { userId, uuid: userUuid };
    });
  }

  async createInitialSuperAdminAccount(input: {
    fullName: string;
    email: string;
    phone?: string | null;
    passwordHash: string;
    preferredLanguage: PreferredLanguage;
  }): Promise<{ userId: number; uuid: string }> {
    return withTransaction(async (conn) => {
      const roleRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        "SELECT id FROM roles WHERE role_key = 'super_admin' LIMIT 1",
      );
      if (roleRows.length === 0) {
        throw new AppError('Baseline super_admin role is missing.', 500, 'MISSING_ROLE_SEED');
      }
      const superAdminRoleId = Number(roleRows[0].id);

      const existingAdmins = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT u.id
         FROM users u
         INNER JOIN role_user ru ON ru.user_id = u.id
         WHERE ru.role_id = ? AND u.deleted_at IS NULL
         LIMIT 1 FOR UPDATE`,
        [superAdminRoleId],
      );
      if (existingAdmins.length > 0) {
        throw new AppError(
          'Initial Super Admin account already exists.',
          409,
          'SUPER_ADMIN_ALREADY_EXISTS',
        );
      }

      const existingEmail = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [input.email],
      );
      if (existingEmail.length > 0) {
        throw new AppError('Email address is already registered.', 409, 'EMAIL_ALREADY_EXISTS');
      }

      const userUuid = crypto.randomUUID();
      const userInsert = await executeWithConnection(
        conn,
        `INSERT INTO users (
          uuid, full_name, email, phone, password_hash, status, preferred_language,
          email_verified_at, terms_accepted_at, privacy_accepted_at
        ) VALUES (?, ?, ?, ?, ?, 'active', ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
        [
          userUuid,
          input.fullName,
          input.email,
          input.phone ?? null,
          input.passwordHash,
          input.preferredLanguage,
        ],
      );
      const userId = Number(userInsert.insertId);

      await executeWithConnection(
        conn,
        'INSERT INTO role_user (user_id, role_id, assigned_by) VALUES (?, ?, ?)',
        [userId, superAdminRoleId, userId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO staff_profiles (user_id, employee_code, department, designation, is_active)
         VALUES (?, ?, 'Executive', 'Super Admin', 1)`,
        [userId, `CL-EMP-${String(userId).padStart(4, '0')}`],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, metadata_json)
         VALUES (?, 'INITIAL_SUPER_ADMIN_CREATED', 'info', ?)`,
        [userId, JSON.stringify({ source: 'installer_or_cli' })],
      );

      return { userId, uuid: userUuid };
    });
  }

  async replaceEmailVerificationToken(
    userId: number,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        `UPDATE email_verification_tokens
         SET revoked_at = UTC_TIMESTAMP()
         WHERE user_id = ? AND used_at IS NULL AND revoked_at IS NULL`,
        [userId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [userId, tokenHash, expiresAt],
      );
    });
  }

  async verifyEmailToken(tokenHash: string, ipAddress: string): Promise<number> {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<TokenRow[]>(
        conn,
        `SELECT id, user_id, expires_at, used_at, revoked_at
         FROM email_verification_tokens
         WHERE token_hash = ?
         LIMIT 1 FOR UPDATE`,
        [tokenHash],
      );
      const record = rows[0];
      if (!record || record.used_at || record.revoked_at) {
        throw new AppError(
          'Verification token is invalid or has already been used.',
          400,
          'INVALID_VERIFICATION_TOKEN',
        );
      }

      if (new Date(record.expires_at).getTime() <= Date.now()) {
        throw new AppError(
          'Verification token has expired. Please request a new verification email.',
          400,
          'EXPIRED_VERIFICATION_TOKEN',
        );
      }

      const userId = Number(record.user_id);
      await executeWithConnection(
        conn,
        'UPDATE email_verification_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?',
        [Number(record.id)],
      );

      await executeWithConnection(
        conn,
        `UPDATE users
         SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()),
             status = CASE WHEN status = 'pending_verification' THEN 'active' ELSE status END
         WHERE id = ?`,
        [userId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address)
         VALUES (?, 'EMAIL_VERIFIED', 'info', ?)`,
        [userId, ipAddress],
      );

      return userId;
    });
  }

  async createPasswordResetToken(
    userId: number,
    tokenHash: string,
    expiresAt: Date,
    ipAddress: string,
  ): Promise<void> {
    await withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        `UPDATE password_reset_tokens
         SET revoked_at = UTC_TIMESTAMP()
         WHERE user_id = ? AND used_at IS NULL AND revoked_at IS NULL`,
        [userId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, requested_ip)
         VALUES (?, ?, ?, ?)`,
        [userId, tokenHash, expiresAt, ipAddress],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address)
         VALUES (?, 'PASSWORD_RESET_REQUESTED', 'info', ?)`,
        [userId, ipAddress],
      );
    });
  }

  async consumePasswordResetToken(
    tokenHash: string,
    newPasswordHash: string,
    ipAddress: string,
  ): Promise<number> {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<TokenRow[]>(
        conn,
        `SELECT id, user_id, expires_at, used_at, revoked_at
         FROM password_reset_tokens
         WHERE token_hash = ?
         LIMIT 1 FOR UPDATE`,
        [tokenHash],
      );
      const record = rows[0];
      if (!record || record.used_at || record.revoked_at) {
        throw new AppError(
          'Password reset token is invalid or has already been used.',
          400,
          'INVALID_RESET_TOKEN',
        );
      }
      if (new Date(record.expires_at).getTime() <= Date.now()) {
        throw new AppError('Password reset token has expired.', 400, 'EXPIRED_RESET_TOKEN');
      }

      const userId = Number(record.user_id);

      await executeWithConnection(
        conn,
        'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?',
        [Number(record.id)],
      );

      await executeWithConnection(
        conn,
        `UPDATE users
         SET password_hash = ?,
             failed_login_count = 0,
             locked_until = NULL,
             status = CASE WHEN status = 'locked' THEN 'active' ELSE status END
         WHERE id = ?`,
        [newPasswordHash, userId],
      );

      await executeWithConnection(
        conn,
        `UPDATE user_sessions
         SET revoked_at = UTC_TIMESTAMP(), revoke_reason = 'password_reset'
         WHERE user_id = ? AND revoked_at IS NULL`,
        [userId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address)
         VALUES (?, 'PASSWORD_RESET_COMPLETED', 'warning', ?)`,
        [userId, ipAddress],
      );

      return userId;
    });
  }

  async findUserByResetTokenHash(tokenHash: string): Promise<UserRow | null> {
    const rows = await queryRows<UserRow[]>(
      `SELECT u.id, u.uuid, u.full_name, u.email, u.phone, u.password_hash, u.status,
              u.preferred_language, u.avatar_path, u.email_verified_at, u.last_login_at,
              u.last_login_ip, u.failed_login_count, u.locked_until, u.deleted_at
       FROM password_reset_tokens prt
       INNER JOIN users u ON u.id = prt.user_id
       WHERE prt.token_hash = ? AND prt.used_at IS NULL AND prt.revoked_at IS NULL
         AND prt.expires_at > UTC_TIMESTAMP() AND u.deleted_at IS NULL
       LIMIT 1`,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async findUserByInvitationTokenHash(tokenHash: string): Promise<UserRow | null> {
    const rows = await queryRows<UserRow[]>(
      `SELECT u.id, u.uuid, u.full_name, u.email, u.phone, u.password_hash, u.status,
              u.preferred_language, u.avatar_path, u.email_verified_at, u.last_login_at,
              u.last_login_ip, u.failed_login_count, u.locked_until, u.deleted_at
       FROM staff_invitation_tokens sit
       INNER JOIN users u ON u.id = sit.user_id
       WHERE sit.token_hash = ? AND sit.used_at IS NULL AND sit.revoked_at IS NULL
         AND sit.expires_at > UTC_TIMESTAMP() AND u.deleted_at IS NULL
       LIMIT 1`,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async consumeStaffInvitationToken(
    tokenHash: string,
    newPasswordHash: string,
    ipAddress: string,
  ): Promise<number> {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<TokenRow[]>(
        conn,
        `SELECT id, user_id, expires_at, used_at, revoked_at
         FROM staff_invitation_tokens
         WHERE token_hash = ?
         LIMIT 1 FOR UPDATE`,
        [tokenHash],
      );
      const record = rows[0];
      if (!record || record.used_at || record.revoked_at) {
        throw new AppError(
          'Staff invitation token is invalid or has already been used.',
          400,
          'INVALID_INVITATION_TOKEN',
        );
      }
      if (new Date(record.expires_at).getTime() <= Date.now()) {
        throw new AppError('Staff invitation token has expired.', 400, 'EXPIRED_INVITATION_TOKEN');
      }

      const userId = Number(record.user_id);
      await executeWithConnection(
        conn,
        'UPDATE staff_invitation_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?',
        [Number(record.id)],
      );
      await executeWithConnection(
        conn,
        `UPDATE users
         SET password_hash = ?,
             email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()),
             status = 'active',
             failed_login_count = 0,
             locked_until = NULL
         WHERE id = ?`,
        [newPasswordHash, userId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address)
         VALUES (?, 'STAFF_INVITATION_ACCEPTED', 'info', ?)`,
        [userId, ipAddress],
      );

      return userId;
    });
  }

  async recordLoginAttempt(input: {
    emailAttempted: string;
    userId: number | null;
    ipAddress: string;
    userAgent: string;
    wasSuccessful: boolean;
    failureReason: string | null;
  }): Promise<void> {
    await executeStatement(
      `INSERT INTO login_attempts (email_attempted, user_id, ip_address, user_agent, was_successful, failure_reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.emailAttempted,
        input.userId,
        input.ipAddress,
        input.userAgent.slice(0, 500),
        input.wasSuccessful ? 1 : 0,
        input.failureReason,
      ],
    );
  }

  async registerFailedLoginAttempt(
    userId: number,
    maxAttempts: number,
    lockMinutes: number,
    ipAddress: string,
  ): Promise<{ locked: boolean; failedCount: number }> {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT failed_login_count FROM users WHERE id = ? LIMIT 1 FOR UPDATE',
        [userId],
      );
      const nextCount = Number(rows[0]?.failed_login_count ?? 0) + 1;
      const shouldLock = nextCount >= maxAttempts;

      if (shouldLock) {
        const lockUntil = new Date(Date.now() + lockMinutes * 60_000);
        await executeWithConnection(
          conn,
          `UPDATE users
           SET failed_login_count = ?, locked_until = ?, status = 'locked'
           WHERE id = ?`,
          [nextCount, lockUntil, userId],
        );
        await executeWithConnection(
          conn,
          `INSERT INTO account_security_events (user_id, event_type, severity, ip_address, metadata_json)
           VALUES (?, 'ACCOUNT_LOCKED_TOO_MANY_ATTEMPTS', 'critical', ?, ?)`,
          [userId, ipAddress, JSON.stringify({ failedCount: nextCount, lockMinutes })],
        );
      } else {
        await executeWithConnection(
          conn,
          'UPDATE users SET failed_login_count = ? WHERE id = ?',
          [nextCount, userId],
        );
      }

      return { locked: shouldLock, failedCount: nextCount };
    });
  }

  async createSessionOnLogin(input: {
    sessionId: string;
    userId: number;
    expiresAt: Date;
    idleExpiresAt: Date;
    ipAddress: string;
    userAgent: string;
  }): Promise<void> {
    await withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        `UPDATE users
         SET failed_login_count = 0,
             locked_until = NULL,
             status = CASE WHEN status = 'locked' THEN 'active' ELSE status END,
             last_login_at = UTC_TIMESTAMP(),
             last_login_ip = ?
         WHERE id = ?`,
        [input.ipAddress, input.userId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO user_sessions (
          session_id, user_id, expires_at, idle_expires_at, last_activity_at, last_reauth_at,
          ip_address, user_agent, payload
        ) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), ?, ?, ?)`,
        [
          input.sessionId,
          input.userId,
          input.expiresAt,
          input.idleExpiresAt,
          input.ipAddress,
          input.userAgent.slice(0, 500),
          JSON.stringify({ auth: 'mysql_session' }),
        ],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address)
         VALUES (?, 'LOGIN_SUCCEEDED', 'info', ?)`,
        [input.userId, input.ipAddress],
      );
    });
  }

  async findSessionWithUser(sessionId: string): Promise<{
    row: SessionWithUserRow | null;
    reason?: 'NOT_FOUND' | 'REVOKED' | 'EXPIRED';
  }> {
    const rows = await queryRows<SessionWithUserRow[]>(
      `SELECT s.session_id, s.user_id, s.expires_at, s.idle_expires_at, s.last_activity_at,
              s.last_reauth_at, s.revoked_at,
              u.uuid, u.full_name, u.email, u.phone, u.status, u.preferred_language,
              u.avatar_path, u.email_verified_at, u.last_login_at, u.locked_until, u.deleted_at
       FROM user_sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.session_id = ?
       LIMIT 1`,
      [sessionId],
    );

    const record = rows[0];
    if (!record) {
      return { row: null, reason: 'NOT_FOUND' };
    }
    if (record.revoked_at) {
      return { row: null, reason: 'REVOKED' };
    }

    const now = Date.now();
    const absExpired = new Date(record.expires_at).getTime() <= now;
    const idleExpired =
      record.idle_expires_at !== null && new Date(record.idle_expires_at).getTime() <= now;
    if (absExpired || idleExpired) {
      return { row: null, reason: 'EXPIRED' };
    }

    return { row: record };
  }

  async touchSessionActivity(sessionId: string, newIdleExpiresAt: Date): Promise<void> {
    await executeStatement(
      `UPDATE user_sessions
       SET idle_expires_at = ?, last_activity_at = UTC_TIMESTAMP()
       WHERE session_id = ? AND revoked_at IS NULL`,
      [newIdleExpiresAt, sessionId],
    );
  }

  async updateSessionReauth(sessionId: string): Promise<void> {
    await executeStatement(
      `UPDATE user_sessions
       SET last_reauth_at = UTC_TIMESTAMP()
       WHERE session_id = ? AND revoked_at IS NULL`,
      [sessionId],
    );
  }

  async revokeSession(sessionId: string, reason: string): Promise<void> {
    await executeStatement(
      `UPDATE user_sessions
       SET revoked_at = UTC_TIMESTAMP(), revoke_reason = ?
       WHERE session_id = ? AND revoked_at IS NULL`,
      [reason, sessionId],
    );
  }

  async revokeOwnSessionById(userId: number, sessionId: string, reason: string): Promise<boolean> {
    const result = await executeStatement(
      `UPDATE user_sessions
       SET revoked_at = UTC_TIMESTAMP(), revoke_reason = ?
       WHERE session_id = ? AND user_id = ? AND revoked_at IS NULL`,
      [reason, sessionId, userId],
    );
    return result.affectedRows > 0;
  }

  async revokeAllUserSessions(
    userId: number,
    reason: string,
    exceptSessionId?: string,
  ): Promise<number> {
    if (exceptSessionId) {
      const result = await executeStatement(
        `UPDATE user_sessions
         SET revoked_at = UTC_TIMESTAMP(), revoke_reason = ?
         WHERE user_id = ? AND session_id <> ? AND revoked_at IS NULL`,
        [reason, userId, exceptSessionId],
      );
      return result.affectedRows;
    }

    const result = await executeStatement(
      `UPDATE user_sessions
       SET revoked_at = UTC_TIMESTAMP(), revoke_reason = ?
       WHERE user_id = ? AND revoked_at IS NULL`,
      [reason, userId],
    );
    return result.affectedRows;
  }

  async listUserActiveSessions(userId: number, currentSessionId: string): Promise<ActiveSessionView[]> {
    const rows = await queryRows<SessionListRow[]>(
      `SELECT session_id, ip_address, user_agent, created_at, last_activity_at, expires_at, idle_expires_at
       FROM user_sessions
       WHERE user_id = ?
         AND revoked_at IS NULL
         AND expires_at > UTC_TIMESTAMP()
         AND (idle_expires_at IS NULL OR idle_expires_at > UTC_TIMESTAMP())
       ORDER BY last_activity_at DESC`,
      [userId],
    );

    return rows.map((r) => ({
      sessionId: r.session_id,
      ipAddress: r.ip_address,
      userAgent: r.user_agent,
      createdAt: toIsoOrNull(r.created_at) ?? '',
      lastActivityAt: toIsoOrNull(r.last_activity_at) ?? '',
      expiresAt: toIsoOrNull(r.expires_at) ?? '',
      idleExpiresAt: toIsoOrNull(r.idle_expires_at),
      isCurrent: r.session_id === currentSessionId,
    }));
  }

  async rotatePasswordAndSession(input: {
    userId: number;
    newPasswordHash: string;
    oldSessionId: string;
    newSessionId: string;
    expiresAt: Date;
    idleExpiresAt: Date;
    ipAddress: string;
    userAgent: string;
  }): Promise<void> {
    await withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        'UPDATE users SET password_hash = ? WHERE id = ?',
        [input.newPasswordHash, input.userId],
      );
      await executeWithConnection(
        conn,
        `UPDATE user_sessions
         SET revoked_at = UTC_TIMESTAMP(), revoke_reason = 'password_changed'
         WHERE user_id = ? AND revoked_at IS NULL`,
        [input.userId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO user_sessions (
          session_id, user_id, expires_at, idle_expires_at, last_activity_at, last_reauth_at,
          ip_address, user_agent, payload
        ) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), ?, ?, ?)`,
        [
          input.newSessionId,
          input.userId,
          input.expiresAt,
          input.idleExpiresAt,
          input.ipAddress,
          input.userAgent.slice(0, 500),
          JSON.stringify({ auth: 'mysql_session', rotatedFrom: 'password_change' }),
        ],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address)
         VALUES (?, 'PASSWORD_CHANGED', 'warning', ?)`,
        [input.userId, input.ipAddress],
      );
    });
  }

  async updateProfileFields(
    userId: number,
    fields: { fullName?: string; phone?: string | null; preferredLanguage?: PreferredLanguage },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        `UPDATE users
         SET full_name = COALESCE(?, full_name),
             phone = COALESCE(?, phone),
             preferred_language = COALESCE(?, preferred_language)
         WHERE id = ?`,
        [
          fields.fullName ?? null,
          fields.phone ?? null,
          fields.preferredLanguage ?? null,
          userId,
        ],
      );
      if (fields.fullName || fields.phone) {
        await executeWithConnection(
          conn,
          `UPDATE customers
           SET display_name = COALESCE(?, display_name),
               phone = COALESCE(?, phone)
           WHERE user_id = ?`,
          [fields.fullName ?? null, fields.phone ?? null, userId],
        );
      }
    });
  }

  async createEmailChangeRequest(input: {
    userId: number;
    newEmail: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress: string;
  }): Promise<void> {
    await withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1',
        [input.newEmail, input.userId],
      );
      if (existing.length > 0) {
        throw new AppError(
          'This email address is already associated with another account.',
          409,
          'EMAIL_ALREADY_EXISTS',
        );
      }

      await executeWithConnection(
        conn,
        `UPDATE email_change_requests
         SET revoked_at = UTC_TIMESTAMP()
         WHERE user_id = ? AND verified_at IS NULL AND revoked_at IS NULL`,
        [input.userId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO email_change_requests (user_id, new_email, token_hash, expires_at, requested_ip)
         VALUES (?, ?, ?, ?, ?)`,
        [input.userId, input.newEmail, input.tokenHash, input.expiresAt, input.ipAddress],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address, metadata_json)
         VALUES (?, 'EMAIL_CHANGE_REQUESTED', 'warning', ?, ?)`,
        [input.userId, input.ipAddress, JSON.stringify({ newEmail: input.newEmail })],
      );
    });
  }

  async consumeEmailChangeRequest(tokenHash: string, ipAddress: string): Promise<number> {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<TokenRow[]>(
        conn,
        `SELECT id, user_id, new_email, expires_at, verified_at AS used_at, revoked_at
         FROM email_change_requests
         WHERE token_hash = ?
         LIMIT 1 FOR UPDATE`,
        [tokenHash],
      );
      const record = rows[0];
      if (!record || record.used_at || record.revoked_at || !record.new_email) {
        throw new AppError(
          'Email change token is invalid or has already been used.',
          400,
          'INVALID_EMAIL_CHANGE_TOKEN',
        );
      }
      if (new Date(record.expires_at).getTime() <= Date.now()) {
        throw new AppError('Email change token has expired.', 400, 'EXPIRED_EMAIL_CHANGE_TOKEN');
      }

      const userId = Number(record.user_id);
      const conflict = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1',
        [record.new_email, userId],
      );
      if (conflict.length > 0) {
        throw new AppError('Email address is already in use.', 409, 'EMAIL_ALREADY_EXISTS');
      }

      await executeWithConnection(
        conn,
        'UPDATE email_change_requests SET verified_at = UTC_TIMESTAMP() WHERE id = ?',
        [Number(record.id)],
      );

      await executeWithConnection(
        conn,
        'UPDATE users SET email = ?, email_verified_at = UTC_TIMESTAMP() WHERE id = ?',
        [record.new_email, userId],
      );

      await executeWithConnection(
        conn,
        'UPDATE customers SET email = ? WHERE user_id = ?',
        [record.new_email, userId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address)
         VALUES (?, 'EMAIL_CHANGED_AND_VERIFIED', 'warning', ?)`,
        [userId, ipAddress],
      );

      return userId;
    });
  }

  async recordSecurityEvent(input: {
    userId: number;
    eventType: string;
    severity?: 'info' | 'warning' | 'critical';
    ipAddress?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const safeMetadata = input.metadata ? redactSensitiveData(input.metadata) : null;
    await executeStatement(
      `INSERT INTO account_security_events (user_id, event_type, severity, ip_address, metadata_json)
       VALUES (?, ?, ?, ?, ?)`,
      [
        input.userId,
        input.eventType,
        input.severity ?? 'info',
        input.ipAddress ?? null,
        safeMetadata ? JSON.stringify(safeMetadata) : null,
      ],
    );
  }

  async recordActivityLog(input: {
    userId: number | null;
    moduleKey: string;
    action: string;
    description: string;
    ipAddress?: string;
  }): Promise<void> {
    await executeStatement(
      `INSERT INTO activity_logs (user_id, module_key, action, description, ip_address)
       VALUES (?, ?, ?, ?, ?)`,
      [input.userId, input.moduleKey, input.action, input.description.slice(0, 500), input.ipAddress ?? null],
    );
  }
}

export const authRepository = new AuthRepository();
