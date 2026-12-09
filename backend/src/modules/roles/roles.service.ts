import { AppError } from '../../errors/AppError.js';
import type { AuthContextData, RequestMeta } from '../auth/auth.types.js';
import { rolesRepository } from './roles.repository.js';

export class RolesService {
  async listRoles() {
    return rolesRepository.listRoles();
  }

  async getRoleById(roleId: number) {
    const role = await rolesRepository.getRoleById(roleId);
    if (!role) {
      throw new AppError('Role not found.', 404, 'ROLE_NOT_FOUND');
    }
    return role;
  }

  async listPermissions() {
    return rolesRepository.listPermissions();
  }

  async updateRolePermissions(
    actor: AuthContextData,
    roleId: number,
    permissionKeys: string[],
    meta: RequestMeta,
  ) {
    const uniqueKeys = [...new Set(permissionKeys)];

    if (!actor.roles.includes('super_admin')) {
      const actorPermSet = new Set(actor.permissions);
      const unauthorized = uniqueKeys.filter((k) => !actorPermSet.has(k));
      if (unauthorized.length > 0) {
        throw new AppError(
          'You cannot grant permissions that your own account does not hold.',
          403,
          'PRIVILEGE_ESCALATION_BLOCKED',
        );
      }
    }

    await rolesRepository.updateRolePermissions({
      actorUserId: actor.user.id,
      roleId,
      permissionKeys: uniqueKeys,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return rolesRepository.getRoleById(roleId);
  }
}

export const rolesService = new RolesService();
