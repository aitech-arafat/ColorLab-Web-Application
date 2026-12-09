import type { SystemRole } from '../../config/constants.js';

export type AccountStatus = 'pending_verification' | 'active' | 'suspended' | 'locked';
export type PreferredLanguage = 'en' | 'bn';

export interface AuthUserSummary {
  id: number;
  uuid: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: AccountStatus;
  preferredLanguage: PreferredLanguage;
  avatarPath: string | null;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  roles: SystemRole[];
  permissions: string[];
}

export interface AuthContextData {
  sessionId: string;
  user: AuthUserSummary;
  roles: SystemRole[];
  permissions: string[];
  lastReauthAt: string | null;
}

export interface RequestMeta {
  ipAddress: string;
  userAgent: string;
}

export interface ActiveSessionView {
  sessionId: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  idleExpiresAt: string | null;
  isCurrent: boolean;
}
