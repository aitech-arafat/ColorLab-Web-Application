import crypto from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import {
  executeWithConnection,
  queryRows,
  queryWithConnection,
  withTransaction,
} from '../../config/database.js';
import { SYSTEM_ROLES, type SystemRole } from '../../config/constants.js';
import { AppError } from '../../errors/AppError.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AccountStatus, PreferredLanguage } from '../auth/auth.types.js';

export interface StaffProfileInfo {
  employeeCode: string;
  department: string | null;
  designation: string | null;
  joiningDate: string | null;
  emergencyContact: string | null;
  address: string | null;
  isActive: boolean;
}

export interface ManagedUserView {
  id: number;
  uuid: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: AccountStatus;
  preferredLanguage: PreferredLanguage;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  failedLoginCount: number;
  createdAt: string;
  roles: SystemRole[];
  staffProfile: StaffProfileInfo | null;
}

interface UserListRow extends RowDataPacket {
  id: number | string;
  uuid: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: AccountStatus;
  preferred_language: PreferredLanguage;
  email_verified_at: string | Date | null;
  last_login_at: string | Date | null;
  last_login_ip: string | null;
  failed_login_count: number | string;
  created_at: string | Date;
  employee_code: string | null;
  department: string | null;
  designation: string | null;
  joining_date: string | Date | null;
  emergency_contact: string | null;
  address: string | null;
  staff_active: number | null;
  role_keys: string | null;
}

interface CountRow extends RowDataPacket {
  total: number | string;
}

interface RoleRow extends RowDataPacket {
  id: number | string;
  role_key: string;
}

interface AuditLogRow extends RowDataPacket {
  id: number | string;
  actor_user_id: number | string | null;
  module_key: string;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  ip_address: string | null;
  created_at: string | Date;
}

function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function mapUserRow(row: UserListRow): ManagedUserView {
  const allowed = new Set<string>(SYSTEM_ROLES);
  const roles = (row.role_keys ? row.role_keys.split(',') : []).filter((r): r is SystemRole =>
    allowed.has(r),
  );

  return {
    id: Number(row.id),
    uuid: row.uuid,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    preferredLanguage: row.preferred_language,
    emailVerifiedAt: toIso(row.email_verified_at),
    lastLoginAt: toIso(row.last_login_at),
    lastLoginIp: row.last_login_ip,
    failedLoginCount: Number(row.failed_login_count ?? 0),
    createdAt: toIso(row.created_at) ?? '',
    roles,
    staffProfile: row.employee_code
      ? {
          employeeCode: row.employee_code,
          department: row.department,
          designation: row.designation,
          joiningDate: row.joining_date ? String(row.joining_date).slice(0, 10) : null,
          emergencyContact: row.emergency_contact,
          address: row.address,
          isActive: Boolean(row.staff_active),
        }
      : null,
  };
}

export class UsersRepository {
  async listUsers(params: {
    q: string;
    role: string;
    status: string;
    page: number;
    limit: number;
  }): Promise<{ users: ManagedUserView[]; total: number; page: number; limit: number }> {
    const conditions: string[] = ['u.deleted_at IS NULL'];
    const queryParams: (string | number)[] = [];

    if (params.q) {
      const like = `%${params.q}%`;
      conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR sp.employee_code LIKE ?)');
      queryParams.push(like, like, like, like);
    }

    if (params.status) {
      conditions.push('u.status = ?');
      queryParams.push(params.status);
    }

    if (params.role) {
      conditions.push(
        `EXISTS (
          SELECT 1 FROM role_user ru_f
          INNER JOIN roles r_f ON r_f.id = ru_f.role_id
          WHERE ru_f.user_id = u.id AND r_f.role_key = ?
        )`,
      );
      queryParams.push(params.role);
    }

    const whereClause = conditions.join(' AND ');
    const countRows = await queryRows<CountRow[]>(
      `SELECT COUNT(DISTINCT u.id) AS total
       FROM users u
       LEFT JOIN staff_profiles sp ON sp.user_id = u.id
       WHERE ${whereClause}`,
      queryParams,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const offset = (params.page - 1) * params.limit;

    const rows = await queryRows<UserListRow[]>(
      `SELECT u.id, u.uuid, u.full_name, u.email, u.phone, u.status, u.preferred_language,
              u.email_verified_at, u.last_login_at, u.last_login_ip, u.failed_login_count, u.created_at,
              sp.employee_code, sp.department, sp.designation, sp.joining_date,
              sp.emergency_contact, sp.address, sp.is_active AS staff_active,
              GROUP_CONCAT(DISTINCT r.role_key ORDER BY r.id SEPARATOR ',') AS role_keys
       FROM users u
       LEFT JOIN staff_profiles sp ON sp.user_id = u.id
       LEFT JOIN role_user ru ON ru.user_id = u.id
       LEFT JOIN roles r ON r.id = ru.role_id
       WHERE ${whereClause}
       GROUP BY u.id, sp.employee_code, sp.department, sp.designation, sp.joining_date,
                sp.emergency_contact, sp.address, sp.is_active
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, params.limit, offset],
    );

    return {
      users: rows.map(mapUserRow),
      total,
      page: params.page,
      limit: params.limit,
    };
  }

  async getUserById(userId: number): Promise<ManagedUserView | null> {
    const rows = await queryRows<UserListRow[]>(
      `SELECT u.id, u.uuid, u.full_name, u.email, u.phone, u.status, u.preferred_language,
              u.email_verified_at, u.last_login_at, u.last_login_ip, u.failed_login_count, u.created_at,
              sp.employee_code, sp.department, sp.designation, sp.joining_date,
              sp.emergency_contact, sp.address, sp.is_active AS staff_active,
              GROUP_CONCAT(DISTINCT r.role_key ORDER BY r.id SEPARATOR ',') AS role_keys
       FROM users u
       LEFT JOIN staff_profiles sp ON sp.user_id = u.id
       LEFT JOIN role_user ru ON ru.user_id = u.id
       LEFT JOIN roles r ON r.id = ru.role_id
       WHERE u.id = ? AND u.deleted_at IS NULL
       GROUP BY u.id, sp.employee_code, sp.department, sp.designation, sp.joining_date,
                sp.emergency_contact, sp.address, sp.is_active
       LIMIT 1`,
      [userId],
    );
    return rows[0] ? mapUserRow(rows[0]) : null;
  }

  async getPermissionsForRoles(roleKeys: SystemRole[]): Promise<string[]> {
    if (roleKeys.length === 0) return [];
    const placeholders = roleKeys.map(() => '?').join(', ');
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT DISTINCT p.permission_key
       FROM roles r
       INNER JOIN permission_role pr ON pr.role_id = r.id
       INNER JOIN permissions p ON p.id = pr.permission_id
       WHERE r.role_key IN (${placeholders})`,
      roleKeys,
    );
    return rows.map((r) => String(r.permission_key));
  }

  async createStaffUser(input: {
    actorUserId: number;
    fullName: string;
    email: string;
    phone: string | null;
    preferredLanguage: PreferredLanguage;
    passwordHash: string;
    activateImmediately: boolean;
    roles: SystemRole[];
    employeeCode?: string;
    department: string | null;
    designation: string | null;
    joiningDate: string | null;
    invitationTokenHash: string | null;
    invitationExpiresAt: Date | null;
    ipAddress: string;
    userAgent: string;
  }): Promise<{ userId: number; uuid: string }> {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [input.email],
      );
      if (existing.length > 0) {
        throw new AppError('An account with this email already exists.', 409, 'EMAIL_ALREADY_EXISTS');
      }

      const placeholders = input.roles.map(() => '?').join(', ');
      const roleRows = await queryWithConnection<RoleRow[]>(
        conn,
        `SELECT id, role_key FROM roles WHERE role_key IN (${placeholders})`,
        input.roles,
      );
      if (roleRows.length !== input.roles.length) {
        throw new AppError('One or more specified roles do not exist.', 400, 'INVALID_ROLES');
      }

      const uuid = crypto.randomUUID();
      const status = input.activateImmediately ? 'active' : 'pending_verification';

      const insertUser = await executeWithConnection(
        conn,
        `INSERT INTO users (
          uuid, full_name, email, phone, password_hash, status, preferred_language,
          email_verified_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ${input.activateImmediately ? 'UTC_TIMESTAMP()' : 'NULL'})`,
        [
          uuid,
          input.fullName,
          input.email,
          input.phone,
          input.passwordHash,
          status,
          input.preferredLanguage,
        ],
      );
      const userId = Number(insertUser.insertId);

      for (const role of roleRows) {
        await executeWithConnection(
          conn,
          'INSERT INTO role_user (user_id, role_id, assigned_by) VALUES (?, ?, ?)',
          [userId, Number(role.id), input.actorUserId],
        );
      }

      const employeeCode = input.employeeCode || `CL-EMP-${String(userId).padStart(4, '0')}`;
      await executeWithConnection(
        conn,
        `INSERT INTO staff_profiles (user_id, employee_code, department, designation, joining_date, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [userId, employeeCode, input.department, input.designation, input.joiningDate],
      );

      if (input.invitationTokenHash && input.invitationExpiresAt) {
        await executeWithConnection(
          conn,
          `INSERT INTO staff_invitation_tokens (user_id, invited_by, token_hash, expires_at)
           VALUES (?, ?, ?, ?)`,
          [userId, input.actorUserId, input.invitationTokenHash, input.invitationExpiresAt],
        );
      }

      await executeWithConnection(
        conn,
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id, summary, new_values_json, ip_address, user_agent
        ) VALUES (?, 'user_management', 'STAFF_CREATED', 'user', ?, ?, ?, ?, ?)`,
        [
          input.actorUserId,
          String(userId),
          `Created staff account ${input.email}`,
          JSON.stringify(redactSensitiveData({ roles: input.roles, employeeCode, status })),
          input.ipAddress,
          input.userAgent.slice(0, 500),
        ],
      );

      return { userId, uuid };
    });
  }

  async updateStaffUser(input: {
    actorUserId: number;
    targetUserId: number;
    fullName?: string;
    phone?: string | null;
    preferredLanguage?: PreferredLanguage;
    department?: string | null;
    designation?: string | null;
    emergencyContact?: string | null;
    address?: string | null;
    ipAddress: string;
    userAgent: string;
  }): Promise<void> {
    await withTransaction(async (conn) => {
      await executeWithConnection(
        conn,
        `UPDATE users
         SET full_name = COALESCE(?, full_name),
             phone = COALESCE(?, phone),
             preferred_language = COALESCE(?, preferred_language)
         WHERE id = ? AND deleted_at IS NULL`,
        [
          input.fullName ?? null,
          input.phone ?? null,
          input.preferredLanguage ?? null,
          input.targetUserId,
        ],
      );

      const spRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM staff_profiles WHERE user_id = ? LIMIT 1',
        [input.targetUserId],
      );
      if (spRows.length > 0) {
        await executeWithConnection(
          conn,
          `UPDATE staff_profiles
           SET department = COALESCE(?, department),
               designation = COALESCE(?, designation),
               emergency_contact = COALESCE(?, emergency_contact),
               address = COALESCE(?, address)
           WHERE user_id = ?`,
          [
            input.department ?? null,
            input.designation ?? null,
            input.emergencyContact ?? null,
            input.address ?? null,
            input.targetUserId,
          ],
        );
      }

      await executeWithConnection(
        conn,
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent
        ) VALUES (?, 'user_management', 'USER_UPDATED', 'user', ?, ?, ?, ?)`,
        [
          input.actorUserId,
          String(input.targetUserId),
          `Updated user profile #${input.targetUserId}`,
          input.ipAddress,
          input.userAgent.slice(0, 500),
        ],
      );
    });
  }

  async updateUserStatusWithProtection(input: {
    actorUserId: number;
    targetUserId: number;
    newStatus: 'active' | 'suspended' | 'locked';
    reason: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<void> {
    await withTransaction(async (conn) => {
      const targetRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, status FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1 FOR UPDATE',
        [input.targetUserId],
      );
      if (targetRows.length === 0) {
        throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
      }
      const oldStatus = String(targetRows[0].status);

      const targetRoleRows = await queryWithConnection<RoleRow[]>(
        conn,
        `SELECT r.id, r.role_key
         FROM role_user ru
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE ru.user_id = ?`,
        [input.targetUserId],
      );
      const isTargetSuperAdmin = targetRoleRows.some((r) => r.role_key === 'super_admin');

      if (isTargetSuperAdmin && input.newStatus !== 'active') {
        const activeSuperAdmins = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT u.id
           FROM users u
           INNER JOIN role_user ru ON ru.user_id = u.id
           INNER JOIN roles r ON r.id = ru.role_id
           WHERE r.role_key = 'super_admin' AND u.status = 'active' AND u.deleted_at IS NULL
           FOR UPDATE`,
        );
        if (activeSuperAdmins.length <= 1) {
          throw new AppError(
            'Cannot suspend or lock the last active Super Admin account.',
            409,
            'LAST_SUPER_ADMIN_PROTECTED',
          );
        }
      }

      await executeWithConnection(
        conn,
        `UPDATE users
         SET status = ?,
             failed_login_count = CASE WHEN ? = 'active' THEN 0 ELSE failed_login_count END,
             locked_until = CASE WHEN ? = 'active' THEN NULL ELSE locked_until END
         WHERE id = ?`,
        [input.newStatus, input.newStatus, input.newStatus, input.targetUserId],
      );

      if (input.newStatus !== 'active') {
        await executeWithConnection(
          conn,
          `UPDATE user_sessions
           SET revoked_at = UTC_TIMESTAMP(), revoke_reason = ?
           WHERE user_id = ? AND revoked_at IS NULL`,
          [`account_${input.newStatus}`, input.targetUserId],
        );
      }

      await executeWithConnection(
        conn,
        `INSERT INTO account_security_events (user_id, event_type, severity, ip_address, metadata_json)
         VALUES (?, ?, ?, ?, ?)`,
        [
          input.targetUserId,
          `ACCOUNT_STATUS_${input.newStatus.toUpperCase()}`,
          input.newStatus === 'active' ? 'info' : 'warning',
          input.ipAddress,
          JSON.stringify({ oldStatus, newStatus: input.newStatus, reason: input.reason }),
        ],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id, summary, old_values_json, new_values_json, ip_address, user_agent
        ) VALUES (?, 'user_management', 'USER_STATUS_CHANGED', 'user', ?, ?, ?, ?, ?, ?)`,
        [
          input.actorUserId,
          String(input.targetUserId),
          `Changed user #${input.targetUserId} status from ${oldStatus} to ${input.newStatus}`,
          JSON.stringify({ status: oldStatus }),
          JSON.stringify({ status: input.newStatus, reason: input.reason }),
          input.ipAddress,
          input.userAgent.slice(0, 500),
        ],
      );
    });
  }

  async replaceUserRolesWithProtection(input: {
    actorUserId: number;
    targetUserId: number;
    newRoles: SystemRole[];
    ipAddress: string;
    userAgent: string;
  }): Promise<void> {
    await withTransaction(async (conn) => {
      const targetUserRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, status FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1 FOR UPDATE',
        [input.targetUserId],
      );
      if (targetUserRows.length === 0) {
        throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
      }

      const currentRoleRows = await queryWithConnection<RoleRow[]>(
        conn,
        `SELECT r.id, r.role_key
         FROM role_user ru
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE ru.user_id = ? FOR UPDATE`,
        [input.targetUserId],
      );
      const oldRoles = currentRoleRows.map((r) => r.role_key);
      const hadSuperAdmin = oldRoles.includes('super_admin');
      const keepsSuperAdmin = input.newRoles.includes('super_admin');

      if (hadSuperAdmin && !keepsSuperAdmin) {
        const activeSuperAdmins = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT u.id
           FROM users u
           INNER JOIN role_user ru ON ru.user_id = u.id
           INNER JOIN roles r ON r.id = ru.role_id
           WHERE r.role_key = 'super_admin' AND u.status = 'active' AND u.deleted_at IS NULL
           FOR UPDATE`,
        );
        if (activeSuperAdmins.length <= 1) {
          throw new AppError(
            'Cannot remove the Super Admin role from the last active Super Admin.',
            409,
            'LAST_SUPER_ADMIN_PROTECTED',
          );
        }
      }

      const placeholders = input.newRoles.map(() => '?').join(', ');
      const targetRoles = await queryWithConnection<RoleRow[]>(
        conn,
        `SELECT id, role_key FROM roles WHERE role_key IN (${placeholders})`,
        input.newRoles,
      );
      if (targetRoles.length !== input.newRoles.length) {
        throw new AppError('One or more specified roles do not exist.', 400, 'INVALID_ROLES');
      }

      await executeWithConnection(conn, 'DELETE FROM role_user WHERE user_id = ?', [
        input.targetUserId,
      ]);

      for (const role of targetRoles) {
        await executeWithConnection(
          conn,
          'INSERT INTO role_user (user_id, role_id, assigned_by) VALUES (?, ?, ?)',
          [input.targetUserId, Number(role.id), input.actorUserId],
        );
      }

      await executeWithConnection(
        conn,
        `UPDATE user_sessions
         SET revoked_at = UTC_TIMESTAMP(), revoke_reason = 'roles_updated'
         WHERE user_id = ? AND revoked_at IS NULL`,
        [input.targetUserId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id, summary, old_values_json, new_values_json, ip_address, user_agent
        ) VALUES (?, 'user_management', 'USER_ROLES_UPDATED', 'user', ?, ?, ?, ?, ?, ?)`,
        [
          input.actorUserId,
          String(input.targetUserId),
          `Updated role assignments for user #${input.targetUserId}`,
          JSON.stringify({ roles: oldRoles }),
          JSON.stringify({ roles: input.newRoles }),
          input.ipAddress,
          input.userAgent.slice(0, 500),
        ],
      );
    });
  }

  async getUserActivityAndSecurityEvents(userId: number) {
    const [activityRows, securityRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT id, module_key, action, description, ip_address, created_at
         FROM activity_logs
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`,
        [userId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, event_type, severity, ip_address, metadata_json, created_at
         FROM account_security_events
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`,
        [userId],
      ),
    ]);

    return {
      activityLogs: activityRows.map((r) => ({
        id: Number(r.id),
        moduleKey: String(r.module_key),
        action: String(r.action),
        description: String(r.description),
        ipAddress: r.ip_address ? String(r.ip_address) : null,
        createdAt: toIso(r.created_at) ?? '',
      })),
      securityEvents: securityRows.map((r) => ({
        id: Number(r.id),
        eventType: String(r.event_type),
        severity: String(r.severity),
        ipAddress: r.ip_address ? String(r.ip_address) : null,
        metadata: r.metadata_json ?? null,
        createdAt: toIso(r.created_at) ?? '',
      })),
    };
  }

  async getUserLoginHistory(userId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, email_attempted, ip_address, user_agent, was_successful, failure_reason, attempted_at
       FROM login_attempts
       WHERE user_id = ?
       ORDER BY attempted_at DESC
       LIMIT 50`,
      [userId],
    );

    return rows.map((r) => ({
      id: Number(r.id),
      emailAttempted: String(r.email_attempted),
      ipAddress: String(r.ip_address),
      userAgent: r.user_agent ? String(r.user_agent) : null,
      wasSuccessful: Boolean(r.was_successful),
      failureReason: r.failure_reason ? String(r.failure_reason) : null,
      attemptedAt: toIso(r.attempted_at) ?? '',
    }));
  }

  async listSystemAuditLogs(limit = 50) {
    const rows = await queryRows<AuditLogRow[]>(
      `SELECT id, actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, created_at
       FROM system_audit_logs
       ORDER BY created_at DESC
       LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      actorUserId: r.actor_user_id ? Number(r.actor_user_id) : null,
      moduleKey: r.module_key,
      actionType: r.action_type,
      entityType: r.entity_type,
      entityId: r.entity_id,
      summary: r.summary,
      ipAddress: r.ip_address,
      createdAt: toIso(r.created_at) ?? '',
    }));
  }
}

export const usersRepository = new UsersRepository();
