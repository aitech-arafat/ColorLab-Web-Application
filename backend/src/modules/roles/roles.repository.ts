import type { RowDataPacket } from 'mysql2/promise';
import {
  executeWithConnection,
  queryRows,
  queryWithConnection,
  withTransaction,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';

export interface RoleSummaryView {
  id: number;
  roleKey: string;
  nameEn: string;
  nameBn: string;
  description: string | null;
  isSystemRole: boolean;
  userCount: number;
  permissionKeys: string[];
}

export interface PermissionCatalogItem {
  id: number;
  permissionKey: string;
  moduleKey: string;
  nameEn: string;
  nameBn: string | null;
  description: string | null;
}

interface RoleRow extends RowDataPacket {
  id: number | string;
  role_key: string;
  name_en: string;
  name_bn: string;
  description: string | null;
  is_system_role: number;
  user_count: number | string;
  permission_keys: string | null;
}

interface PermissionRow extends RowDataPacket {
  id: number | string;
  permission_key: string;
  module_key: string;
  name_en: string;
  name_bn: string | null;
  description: string | null;
}

export class RolesRepository {
  async listRoles(): Promise<RoleSummaryView[]> {
    const rows = await queryRows<RoleRow[]>(
      `SELECT r.id, r.role_key, r.name_en, r.name_bn, r.description, r.is_system_role,
              COUNT(DISTINCT ru.user_id) AS user_count,
              GROUP_CONCAT(DISTINCT p.permission_key ORDER BY p.id SEPARATOR ',') AS permission_keys
       FROM roles r
       LEFT JOIN role_user ru ON ru.role_id = r.id
       LEFT JOIN permission_role pr ON pr.role_id = r.id
       LEFT JOIN permissions p ON p.id = pr.permission_id
       GROUP BY r.id
       ORDER BY r.id ASC`,
    );

    return rows.map((r) => ({
      id: Number(r.id),
      roleKey: r.role_key,
      nameEn: r.name_en,
      nameBn: r.name_bn,
      description: r.description,
      isSystemRole: Boolean(r.is_system_role),
      userCount: Number(r.user_count ?? 0),
      permissionKeys: r.permission_keys ? r.permission_keys.split(',') : [],
    }));
  }

  async getRoleById(roleId: number): Promise<RoleSummaryView | null> {
    const rows = await queryRows<RoleRow[]>(
      `SELECT r.id, r.role_key, r.name_en, r.name_bn, r.description, r.is_system_role,
              COUNT(DISTINCT ru.user_id) AS user_count,
              GROUP_CONCAT(DISTINCT p.permission_key ORDER BY p.id SEPARATOR ',') AS permission_keys
       FROM roles r
       LEFT JOIN role_user ru ON ru.role_id = r.id
       LEFT JOIN permission_role pr ON pr.role_id = r.id
       LEFT JOIN permissions p ON p.id = pr.permission_id
       WHERE r.id = ?
       GROUP BY r.id
       LIMIT 1`,
      [roleId],
    );
    const r = rows[0];
    if (!r) return null;

    return {
      id: Number(r.id),
      roleKey: r.role_key,
      nameEn: r.name_en,
      nameBn: r.name_bn,
      description: r.description,
      isSystemRole: Boolean(r.is_system_role),
      userCount: Number(r.user_count ?? 0),
      permissionKeys: r.permission_keys ? r.permission_keys.split(',') : [],
    };
  }

  async listPermissions(): Promise<PermissionCatalogItem[]> {
    const rows = await queryRows<PermissionRow[]>(
      `SELECT id, permission_key, module_key, name_en, name_bn, description
       FROM permissions
       ORDER BY module_key ASC, id ASC`,
    );
    return rows.map((p) => ({
      id: Number(p.id),
      permissionKey: p.permission_key,
      moduleKey: p.module_key,
      nameEn: p.name_en,
      nameBn: p.name_bn,
      description: p.description,
    }));
  }

  async updateRolePermissions(input: {
    actorUserId: number;
    roleId: number;
    permissionKeys: string[];
    ipAddress: string;
    userAgent: string;
  }): Promise<void> {
    await withTransaction(async (conn) => {
      const roleRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, role_key FROM roles WHERE id = ? LIMIT 1 FOR UPDATE',
        [input.roleId],
      );
      const role = roleRows[0];
      if (!role) {
        throw new AppError('Role not found.', 404, 'ROLE_NOT_FOUND');
      }

      if (role.role_key === 'super_admin') {
        throw new AppError(
          'Super Admin permissions are system-locked and cannot be modified or restricted.',
          403,
          'PROTECTED_ROLE_IMMUTABLE',
        );
      }

      const oldPermRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT p.permission_key
         FROM permission_role pr
         INNER JOIN permissions p ON p.id = pr.permission_id
         WHERE pr.role_id = ?`,
        [input.roleId],
      );
      const oldKeys = oldPermRows.map((p) => String(p.permission_key));

      let permRows: RowDataPacket[] = [];
      if (input.permissionKeys.length > 0) {
        const placeholders = input.permissionKeys.map(() => '?').join(', ');
        permRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, permission_key FROM permissions WHERE permission_key IN (${placeholders})`,
          input.permissionKeys,
        );
        if (permRows.length !== new Set(input.permissionKeys).size) {
          throw new AppError(
            'One or more specified permission keys are invalid.',
            400,
            'INVALID_PERMISSION_KEYS',
          );
        }
      }

      await executeWithConnection(conn, 'DELETE FROM permission_role WHERE role_id = ?', [
        input.roleId,
      ]);

      for (const perm of permRows) {
        await executeWithConnection(
          conn,
          'INSERT INTO permission_role (role_id, permission_id) VALUES (?, ?)',
          [input.roleId, Number(perm.id)],
        );
      }

      // Immediately revoke active sessions of affected role holders so permissions update without delay
      await executeWithConnection(
        conn,
        `UPDATE user_sessions s
         INNER JOIN role_user ru ON ru.user_id = s.user_id
         SET s.revoked_at = UTC_TIMESTAMP(), s.revoke_reason = 'role_permissions_updated'
         WHERE ru.role_id = ? AND s.revoked_at IS NULL`,
        [input.roleId],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id, summary, old_values_json, new_values_json, ip_address, user_agent
        ) VALUES (?, 'user_management', 'ROLE_PERMISSIONS_UPDATED', 'role', ?, ?, ?, ?, ?, ?)`,
        [
          input.actorUserId,
          String(input.roleId),
          `Updated permissions for role ${String(role.role_key)}`,
          JSON.stringify({ permissionKeys: oldKeys }),
          JSON.stringify({ permissionKeys: input.permissionKeys }),
          input.ipAddress,
          input.userAgent.slice(0, 500),
        ],
      );
    });
  }
}

export const rolesRepository = new RolesRepository();
