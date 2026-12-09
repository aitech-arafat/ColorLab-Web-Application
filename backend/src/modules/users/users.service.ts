import type { SystemRole } from '../../config/constants.js';
import { AppError } from '../../errors/AppError.js';
import { sendStaffInvitationEmail } from '../../utils/mailer.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  validatePasswordStrength,
} from '../../utils/password.js';
import { authRepository } from '../auth/auth.repository.js';
import type { AuthContextData, PreferredLanguage, RequestMeta } from '../auth/auth.types.js';
import { usersRepository } from './users.repository.js';

export class UsersService {
  private assertPrivilegeBoundaries(
    actor: AuthContextData,
    requestedRoles: SystemRole[],
    requestedPermissions: string[],
  ): void {
    const actorIsSuperAdmin = actor.roles.includes('super_admin');
    if (requestedRoles.includes('super_admin') && !actorIsSuperAdmin) {
      throw new AppError(
        'Only an active Super Admin can assign or modify the Super Admin role.',
        403,
        'SUPER_ADMIN_PROTECTION',
      );
    }

    if (!actorIsSuperAdmin) {
      const actorPermSet = new Set(actor.permissions);
      const unauthorized = requestedPermissions.filter((perm) => !actorPermSet.has(perm));
      if (unauthorized.length > 0) {
        throw new AppError(
          'You cannot assign roles containing permissions you do not possess.',
          403,
          'PRIVILEGE_ESCALATION_BLOCKED',
        );
      }
    }
  }

  async listUsers(query: {
    q: string;
    role: string;
    status: string;
    page: number;
    limit: number;
  }) {
    return usersRepository.listUsers(query);
  }

  async getUser(userId: number) {
    const user = await usersRepository.getUserById(userId);
    if (!user) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }
    return user;
  }

  async createStaff(
    actor: AuthContextData,
    input: {
      fullName: string;
      email: string;
      phone?: string | null;
      preferredLanguage: PreferredLanguage;
      roles: SystemRole[];
      employeeCode?: string;
      department?: string | null;
      designation?: string | null;
      joiningDate?: string | null;
      initialPassword?: string;
    },
    meta: RequestMeta,
  ) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const rolePermissions = await usersRepository.getPermissionsForRoles(input.roles);
    this.assertPrivilegeBoundaries(actor, input.roles, rolePermissions);

    let passwordHash: string;
    let activateImmediately = false;
    let rawInviteToken: string | null = null;
    let inviteTokenHash: string | null = null;
    let inviteExpiresAt: Date | null = null;

    if (input.initialPassword) {
      const strength = validatePasswordStrength(input.initialPassword, {
        email: normalizedEmail,
        fullName: input.fullName,
      });
      if (!strength.valid) {
        throw new AppError(strength.errors.join(' '), 400, 'WEAK_PASSWORD');
      }
      passwordHash = await hashPassword(input.initialPassword);
      activateImmediately = true;
    } else {
      // Create an unreachable cryptographic placeholder hash until user completes invitation password setup
      passwordHash = await hashPassword(generateOpaqueToken(32));
      rawInviteToken = generateOpaqueToken(32);
      inviteTokenHash = hashToken(rawInviteToken);
      inviteExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    }

    const created = await usersRepository.createStaffUser({
      actorUserId: actor.user.id,
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || null,
      preferredLanguage: input.preferredLanguage,
      passwordHash,
      activateImmediately,
      roles: input.roles,
      employeeCode: input.employeeCode?.trim(),
      department: input.department?.trim() || null,
      designation: input.designation?.trim() || null,
      joiningDate: input.joiningDate || null,
      invitationTokenHash: inviteTokenHash,
      invitationExpiresAt: inviteExpiresAt,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    let invitationEmailSent = false;
    let smtpConfigured = false;

    if (rawInviteToken) {
      const mailRes = await sendStaffInvitationEmail({
        to: normalizedEmail,
        fullName: input.fullName.trim(),
        token: rawInviteToken,
        language: input.preferredLanguage,
      });
      invitationEmailSent = mailRes.sent;
      smtpConfigured = mailRes.smtpConfigured;
    }

    const user = await usersRepository.getUserById(created.userId);
    return {
      user,
      invitationRequired: Boolean(rawInviteToken),
      invitationEmailSent,
      smtpConfigured,
    };
  }

  async updateUser(
    actor: AuthContextData,
    targetUserId: number,
    input: {
      fullName?: string;
      phone?: string | null;
      preferredLanguage?: PreferredLanguage;
      department?: string | null;
      designation?: string | null;
      emergencyContact?: string | null;
      address?: string | null;
    },
    meta: RequestMeta,
  ) {
    const target = await usersRepository.getUserById(targetUserId);
    if (!target) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    if (target.roles.includes('super_admin') && !actor.roles.includes('super_admin')) {
      throw new AppError(
        'Only a Super Admin can modify another Super Admin account.',
        403,
        'SUPER_ADMIN_PROTECTION',
      );
    }

    await usersRepository.updateStaffUser({
      actorUserId: actor.user.id,
      targetUserId,
      fullName: input.fullName?.trim(),
      phone: input.phone?.trim() ?? null,
      preferredLanguage: input.preferredLanguage,
      department: input.department?.trim() ?? null,
      designation: input.designation?.trim() ?? null,
      emergencyContact: input.emergencyContact?.trim() ?? null,
      address: input.address?.trim() ?? null,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return usersRepository.getUserById(targetUserId);
  }

  async updateStatus(
    actor: AuthContextData,
    targetUserId: number,
    input: { status: 'active' | 'suspended' | 'locked'; reason: string },
    meta: RequestMeta,
  ) {
    if (actor.user.id === targetUserId && input.status !== 'active') {
      throw new AppError(
        'You cannot suspend or lock your own active session account.',
        400,
        'CANNOT_SUSPEND_SELF',
      );
    }

    const target = await usersRepository.getUserById(targetUserId);
    if (!target) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    if (target.roles.includes('super_admin') && !actor.roles.includes('super_admin')) {
      throw new AppError(
        'Only a Super Admin can change the status of a Super Admin account.',
        403,
        'SUPER_ADMIN_PROTECTION',
      );
    }

    await usersRepository.updateUserStatusWithProtection({
      actorUserId: actor.user.id,
      targetUserId,
      newStatus: input.status,
      reason: input.reason,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return usersRepository.getUserById(targetUserId);
  }

  async assignRoles(
    actor: AuthContextData,
    targetUserId: number,
    roles: SystemRole[],
    meta: RequestMeta,
  ) {
    const target = await usersRepository.getUserById(targetUserId);
    if (!target) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    const actorIsSuperAdmin = actor.roles.includes('super_admin');
    if (target.roles.includes('super_admin') && !actorIsSuperAdmin) {
      throw new AppError(
        'Only a Super Admin can modify roles of a Super Admin user.',
        403,
        'SUPER_ADMIN_PROTECTION',
      );
    }

    const rolePermissions = await usersRepository.getPermissionsForRoles(roles);
    this.assertPrivilegeBoundaries(actor, roles, rolePermissions);

    await usersRepository.replaceUserRolesWithProtection({
      actorUserId: actor.user.id,
      targetUserId,
      newRoles: roles,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return usersRepository.getUserById(targetUserId);
  }

  async revokeUserSessions(actor: AuthContextData, targetUserId: number, meta: RequestMeta) {
    const target = await usersRepository.getUserById(targetUserId);
    if (!target) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    if (target.roles.includes('super_admin') && !actor.roles.includes('super_admin')) {
      throw new AppError(
        'Only a Super Admin can revoke sessions of a Super Admin account.',
        403,
        'SUPER_ADMIN_PROTECTION',
      );
    }

    const revokedCount = await authRepository.revokeAllUserSessions(
      targetUserId,
      `admin_revoked_by_${actor.user.id}`,
    );

    await authRepository.recordSecurityEvent({
      userId: targetUserId,
      eventType: 'SESSIONS_REVOKED_BY_ADMIN',
      severity: 'warning',
      ipAddress: meta.ipAddress,
      metadata: { actorUserId: actor.user.id, revokedCount },
    });

    return { revokedCount };
  }

  async getUserActivity(targetUserId: number) {
    const target = await usersRepository.getUserById(targetUserId);
    if (!target) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }
    return usersRepository.getUserActivityAndSecurityEvents(targetUserId);
  }

  async getUserLoginHistory(targetUserId: number) {
    const target = await usersRepository.getUserById(targetUserId);
    if (!target) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }
    return usersRepository.getUserLoginHistory(targetUserId);
  }

  async listAuditLogs() {
    return usersRepository.listSystemAuditLogs(50);
  }
}

export const usersService = new UsersService();
