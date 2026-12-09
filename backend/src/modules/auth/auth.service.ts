import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import {
  sendEmailChangeConfirmation,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../../utils/mailer.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  validatePasswordStrength,
  verifyPassword,
} from '../../utils/password.js';
import { authRepository } from './auth.repository.js';
import type {
  ActiveSessionView,
  AuthUserSummary,
  PreferredLanguage,
  RequestMeta,
} from './auth.types.js';

export class AuthService {
  private computeSessionExpiries() {
    const now = Date.now();
    const expiresAt = new Date(now + env.SESSION_ABSOLUTE_TTL_HOURS * 60 * 60 * 1000);
    const idleExpiresAt = new Date(now + env.SESSION_IDLE_TTL_MINUTES * 60 * 1000);
    return { expiresAt, idleExpiresAt };
  }

  async registerCustomer(
    input: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      preferredLanguage: PreferredLanguage;
      customerType: 'individual' | 'business';
      companyName?: string | null;
    },
    meta: RequestMeta,
  ): Promise<{
    requiresVerification: boolean;
    emailSent: boolean;
    smtpConfigured: boolean;
    message: string;
  }> {
    await authRepository.ensureApplicationInstalled();

    const normalizedEmail = input.email.trim().toLowerCase();
    const strength = validatePasswordStrength(input.password, {
      email: normalizedEmail,
      fullName: input.fullName,
    });
    if (!strength.valid) {
      throw new AppError(strength.errors.join(' '), 400, 'WEAK_PASSWORD');
    }

    const passwordHash = await hashPassword(input.password);
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const created = await authRepository.createCustomerUserWithProfile({
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      phone: input.phone.trim(),
      passwordHash,
      preferredLanguage: input.preferredLanguage,
      customerType: input.customerType,
      companyName: input.companyName?.trim() || null,
      tokenHash,
      tokenExpiresAt,
      ipAddress: meta.ipAddress,
    });

    await authRepository.recordActivityLog({
      userId: created.userId,
      moduleKey: 'authentication',
      action: 'register_customer',
      description: 'Customer registered account pending email verification',
      ipAddress: meta.ipAddress,
    });

    const emailResult = await sendVerificationEmail({
      to: normalizedEmail,
      fullName: input.fullName.trim(),
      token: rawToken,
      language: input.preferredLanguage,
    });

    return {
      requiresVerification: true,
      emailSent: emailResult.sent,
      smtpConfigured: emailResult.smtpConfigured,
      message: emailResult.sent
        ? 'Registration successful. Please check your email inbox to verify your account.'
        : 'Registration successful, but SMTP email delivery is not configured yet. Contact an administrator or configure SMTP before signing in.',
    };
  }

  async verifyEmail(
    token: string,
    mode: 'verify' | 'email-change',
    meta: RequestMeta,
  ): Promise<{ verified: boolean; mode: 'verify' | 'email-change' }> {
    await authRepository.ensureApplicationInstalled();

    const tokenHash = hashToken(token.trim());
    const userId =
      mode === 'email-change'
        ? await authRepository.consumeEmailChangeRequest(tokenHash, meta.ipAddress)
        : await authRepository.verifyEmailToken(tokenHash, meta.ipAddress);

    await authRepository.recordActivityLog({
      userId,
      moduleKey: 'authentication',
      action: mode === 'email-change' ? 'verify_email_change' : 'verify_email',
      description:
        mode === 'email-change'
          ? 'Verified new email address'
          : 'Verified account email address',
      ipAddress: meta.ipAddress,
    });

    return { verified: true, mode };
  }

  async resendVerification(
    email: string,
    meta: RequestMeta,
  ): Promise<{ message: string; emailSent?: boolean; smtpConfigured?: boolean }> {
    await authRepository.ensureApplicationInstalled();

    const normalizedEmail = email.trim().toLowerCase();
    const user = await authRepository.findUserByEmail(normalizedEmail);

    if (user && user.status === 'pending_verification' && !user.email_verified_at) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await authRepository.replaceEmailVerificationToken(Number(user.id), tokenHash, expiresAt);

      const emailResult = await sendVerificationEmail({
        to: user.email,
        fullName: user.full_name,
        token: rawToken,
        language: user.preferred_language,
      });

      await authRepository.recordSecurityEvent({
        userId: Number(user.id),
        eventType: 'VERIFICATION_EMAIL_RESENT',
        severity: 'info',
        ipAddress: meta.ipAddress,
      });

      return {
        message:
          'If an unverified account exists for that email address, a verification message has been dispatched.',
        emailSent: emailResult.sent,
        smtpConfigured: emailResult.smtpConfigured,
      };
    }

    return {
      message:
        'If an unverified account exists for that email address, a verification message has been dispatched.',
    };
  }

  async login(
    input: { email: string; password: string },
    meta: RequestMeta,
  ): Promise<{ sessionId: string; user: AuthUserSummary }> {
    await authRepository.ensureApplicationInstalled();

    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await authRepository.findUserByEmail(normalizedEmail);

    if (!user) {
      await authRepository.recordLoginAttempt({
        emailAttempted: normalizedEmail,
        userId: null,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        wasSuccessful: false,
        failureReason: 'invalid_credentials',
      });
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const userId = Number(user.id);

    if (user.status === 'suspended') {
      await authRepository.recordLoginAttempt({
        emailAttempted: normalizedEmail,
        userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        wasSuccessful: false,
        failureReason: 'account_suspended',
      });
      throw new AppError(
        'Your account has been suspended. Contact an administrator for assistance.',
        403,
        'ACCOUNT_SUSPENDED',
      );
    }

    const lockUntilMs = user.locked_until ? new Date(user.locked_until).getTime() : 0;
    if (user.status === 'locked' && lockUntilMs > Date.now()) {
      await authRepository.recordLoginAttempt({
        emailAttempted: normalizedEmail,
        userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        wasSuccessful: false,
        failureReason: 'account_locked',
      });
      throw new AppError(
        'Account temporarily locked due to repeated failed login attempts. Try again later or reset your password.',
        423,
        'ACCOUNT_LOCKED',
      );
    }

    const passwordValid = await verifyPassword(input.password, user.password_hash);
    if (!passwordValid) {
      const lockState = await authRepository.registerFailedLoginAttempt(
        userId,
        env.MAX_FAILED_LOGIN_ATTEMPTS,
        env.ACCOUNT_LOCK_MINUTES,
        meta.ipAddress,
      );

      await authRepository.recordLoginAttempt({
        emailAttempted: normalizedEmail,
        userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        wasSuccessful: false,
        failureReason: lockState.locked ? 'account_locked' : 'invalid_credentials',
      });

      if (lockState.locked) {
        throw new AppError(
          'Account temporarily locked due to repeated failed login attempts. Try again later or reset your password.',
          423,
          'ACCOUNT_LOCKED',
        );
      }

      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (user.status === 'pending_verification' || !user.email_verified_at) {
      await authRepository.recordLoginAttempt({
        emailAttempted: normalizedEmail,
        userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        wasSuccessful: false,
        failureReason: 'email_not_verified',
      });
      throw new AppError(
        'Please verify your email address before signing in.',
        403,
        'EMAIL_NOT_VERIFIED',
      );
    }

    // Regenerate fresh cryptographic session ID to prevent session fixation
    const sessionId = generateOpaqueToken(32);
    const { expiresAt, idleExpiresAt } = this.computeSessionExpiries();

    await authRepository.createSessionOnLogin({
      sessionId,
      userId,
      expiresAt,
      idleExpiresAt,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await authRepository.recordLoginAttempt({
      emailAttempted: normalizedEmail,
      userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      wasSuccessful: true,
      failureReason: null,
    });

    await authRepository.recordActivityLog({
      userId,
      moduleKey: 'authentication',
      action: 'login',
      description: 'User signed in cleanly',
      ipAddress: meta.ipAddress,
    });

    const { roles, permissions } = await authRepository.getUserRolesAndPermissions(userId);
    const summary = authRepository.toUserSummary(user, roles, permissions);

    return { sessionId, user: summary };
  }

  async logout(sessionId: string, userId: number, meta: RequestMeta): Promise<void> {
    await authRepository.revokeSession(sessionId, 'user_logout');
    await authRepository.recordSecurityEvent({
      userId,
      eventType: 'LOGOUT',
      severity: 'info',
      ipAddress: meta.ipAddress,
    });
  }

  async logoutAll(userId: number, meta: RequestMeta): Promise<number> {
    const count = await authRepository.revokeAllUserSessions(userId, 'logout_all_devices');
    await authRepository.recordSecurityEvent({
      userId,
      eventType: 'LOGOUT_ALL_DEVICES',
      severity: 'info',
      ipAddress: meta.ipAddress,
      metadata: { revokedCount: count },
    });
    return count;
  }

  async forgotPassword(
    email: string,
    meta: RequestMeta,
  ): Promise<{ message: string; smtpConfigured?: boolean }> {
    await authRepository.ensureApplicationInstalled();

    const normalizedEmail = email.trim().toLowerCase();
    const user = await authRepository.findUserByEmail(normalizedEmail);

    const genericMessage =
      'If an active account matches that email address, password reset instructions have been sent.';

    if (!user || user.status === 'suspended' || user.status === 'pending_verification') {
      return { message: genericMessage };
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await authRepository.createPasswordResetToken(
      Number(user.id),
      tokenHash,
      expiresAt,
      meta.ipAddress,
    );

    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      fullName: user.full_name,
      token: rawToken,
      language: user.preferred_language,
    });

    return {
      message: genericMessage,
      smtpConfigured: emailResult.smtpConfigured,
    };
  }

  async resetPassword(
    token: string,
    newPassword: string,
    mode: 'reset' | 'invite',
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    await authRepository.ensureApplicationInstalled();

    const tokenHash = hashToken(token.trim());
    const user =
      mode === 'invite'
        ? await authRepository.findUserByInvitationTokenHash(tokenHash)
        : await authRepository.findUserByResetTokenHash(tokenHash);

    if (!user) {
      throw new AppError(
        mode === 'invite'
          ? 'Invitation token is invalid or has expired.'
          : 'Password reset token is invalid or has expired.',
        400,
        mode === 'invite' ? 'INVALID_INVITATION_TOKEN' : 'INVALID_RESET_TOKEN',
      );
    }

    const strength = validatePasswordStrength(newPassword, {
      email: user.email,
      fullName: user.full_name,
    });
    if (!strength.valid) {
      throw new AppError(strength.errors.join(' '), 400, 'WEAK_PASSWORD');
    }

    const newHash = await hashPassword(newPassword);
    const userId =
      mode === 'invite'
        ? await authRepository.consumeStaffInvitationToken(tokenHash, newHash, meta.ipAddress)
        : await authRepository.consumePasswordResetToken(tokenHash, newHash, meta.ipAddress);

    await authRepository.recordActivityLog({
      userId,
      moduleKey: 'authentication',
      action: mode === 'invite' ? 'accept_staff_invitation' : 'reset_password',
      description:
        mode === 'invite'
          ? 'Staff member set initial password via invitation link'
          : 'User completed password reset and invalidated prior sessions',
      ipAddress: meta.ipAddress,
    });

    return {
      message:
        mode === 'invite'
          ? 'Staff password configured and account activated. You may now sign in.'
          : 'Your password has been reset and existing sessions were signed out.',
    };
  }

  async changePassword(
    userId: number,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
    meta: RequestMeta,
  ): Promise<{ newSessionId: string }> {
    const user = await authRepository.findUserById(userId);
    if (!user) {
      throw new AppError('User account was not found.', 404, 'USER_NOT_FOUND');
    }

    const currentValid = await verifyPassword(currentPassword, user.password_hash);
    if (!currentValid) {
      await authRepository.recordSecurityEvent({
        userId,
        eventType: 'PASSWORD_CHANGE_INVALID_CURRENT',
        severity: 'warning',
        ipAddress: meta.ipAddress,
      });
      throw new AppError('Current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }

    if (currentPassword === newPassword) {
      throw new AppError(
        'New password must be different from your current password.',
        400,
        'PASSWORD_REUSE_REJECTED',
      );
    }

    const strength = validatePasswordStrength(newPassword, {
      email: user.email,
      fullName: user.full_name,
    });
    if (!strength.valid) {
      throw new AppError(strength.errors.join(' '), 400, 'WEAK_PASSWORD');
    }

    const newHash = await hashPassword(newPassword);
    const newSessionId = generateOpaqueToken(32);
    const { expiresAt, idleExpiresAt } = this.computeSessionExpiries();

    await authRepository.rotatePasswordAndSession({
      userId,
      newPasswordHash: newHash,
      oldSessionId: currentSessionId,
      newSessionId,
      expiresAt,
      idleExpiresAt,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await authRepository.recordActivityLog({
      userId,
      moduleKey: 'authentication',
      action: 'change_password',
      description: 'User changed password and rotated session',
      ipAddress: meta.ipAddress,
    });

    return { newSessionId };
  }

  async reauthenticate(
    userId: number,
    sessionId: string,
    password: string,
    meta: RequestMeta,
  ): Promise<{ reauthenticatedAt: string }> {
    const user = await authRepository.findUserById(userId);
    if (!user) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      await authRepository.recordSecurityEvent({
        userId,
        eventType: 'REAUTH_FAILED',
        severity: 'warning',
        ipAddress: meta.ipAddress,
      });
      throw new AppError('Password verification failed.', 401, 'INVALID_CREDENTIALS');
    }

    await authRepository.updateSessionReauth(sessionId);
    await authRepository.recordSecurityEvent({
      userId,
      eventType: 'REAUTH_SUCCEEDED',
      severity: 'info',
      ipAddress: meta.ipAddress,
    });

    return { reauthenticatedAt: new Date().toISOString() };
  }

  async updateProfile(
    userId: number,
    input: {
      fullName?: string;
      phone?: string;
      preferredLanguage?: PreferredLanguage;
      newEmail?: string;
    },
    meta: RequestMeta,
  ): Promise<{
    user: AuthUserSummary;
    emailChangePending: boolean;
    emailSent?: boolean;
    smtpConfigured?: boolean;
  }> {
    const user = await authRepository.findUserById(userId);
    if (!user) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    await authRepository.updateProfileFields(userId, {
      fullName: input.fullName,
      phone: input.phone,
      preferredLanguage: input.preferredLanguage,
    });

    let emailChangePending = false;
    let emailSent: boolean | undefined;
    let smtpConfigured: boolean | undefined;

    if (input.newEmail) {
      const normalizedNewEmail = input.newEmail.trim().toLowerCase();
      if (normalizedNewEmail !== user.email.toLowerCase()) {
        const rawToken = generateOpaqueToken(32);
        const tokenHash = hashToken(rawToken);
        const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

        await authRepository.createEmailChangeRequest({
          userId,
          newEmail: normalizedNewEmail,
          tokenHash,
          expiresAt,
          ipAddress: meta.ipAddress,
        });

        const sendRes = await sendEmailChangeConfirmation({
          to: normalizedNewEmail,
          fullName: input.fullName ?? user.full_name,
          token: rawToken,
          language: input.preferredLanguage ?? user.preferred_language,
        });

        emailChangePending = true;
        emailSent = sendRes.sent;
        smtpConfigured = sendRes.smtpConfigured;
      }
    }

    await authRepository.recordActivityLog({
      userId,
      moduleKey: 'authentication',
      action: 'update_profile',
      description: 'Updated profile details',
      ipAddress: meta.ipAddress,
    });

    const refreshed = await authRepository.findUserById(userId);
    if (!refreshed) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }
    const { roles, permissions } = await authRepository.getUserRolesAndPermissions(userId);

    return {
      user: authRepository.toUserSummary(refreshed, roles, permissions),
      emailChangePending,
      ...(emailSent !== undefined ? { emailSent } : {}),
      ...(smtpConfigured !== undefined ? { smtpConfigured } : {}),
    };
  }

  async listSessions(userId: number, currentSessionId: string): Promise<ActiveSessionView[]> {
    return authRepository.listUserActiveSessions(userId, currentSessionId);
  }

  async revokeOwnSession(
    userId: number,
    targetSessionId: string,
    meta: RequestMeta,
  ): Promise<void> {
    const revoked = await authRepository.revokeOwnSessionById(
      userId,
      targetSessionId,
      'revoked_by_user',
    );
    if (!revoked) {
      throw new AppError('Session was not found or is already revoked.', 404, 'SESSION_NOT_FOUND');
    }
    await authRepository.recordSecurityEvent({
      userId,
      eventType: 'SESSION_REVOKED_BY_USER',
      severity: 'info',
      ipAddress: meta.ipAddress,
    });
  }
}

export const authService = new AuthService();

/**
 * Reserved for Phase 15 Browser Installation Wizard and authorized CLI bootstrap only.
 * Never mounted as an unauthenticated public HTTP route.
 */
export async function createInitialSuperAdmin(input: {
  fullName: string;
  email: string;
  phone?: string | null;
  password: string;
  preferredLanguage?: PreferredLanguage;
}): Promise<{ userId: number; uuid: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const strength = validatePasswordStrength(input.password, {
    email: normalizedEmail,
    fullName: input.fullName,
  });
  if (!strength.valid) {
    throw new AppError(strength.errors.join(' '), 400, 'WEAK_PASSWORD');
  }

  const passwordHash = await hashPassword(input.password);
  return authRepository.createInitialSuperAdminAccount({
    fullName: input.fullName.trim(),
    email: normalizedEmail,
    phone: input.phone ?? null,
    passwordHash,
    preferredLanguage: input.preferredLanguage ?? 'en',
  });
}
