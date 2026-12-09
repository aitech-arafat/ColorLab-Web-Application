export type SystemRole =
  | 'super_admin'
  | 'admin'
  | 'manager'
  | 'sales_executive'
  | 'designer'
  | 'production_manager'
  | 'production_staff'
  | 'inventory_manager'
  | 'accountant'
  | 'delivery_staff'
  | 'customer';

export type AccountStatus = 'pending_verification' | 'active' | 'suspended' | 'locked';

export interface AuthUserSummary {
  id: number;
  uuid: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: AccountStatus;
  preferredLanguage: 'en' | 'bn';
  avatarPath: string | null;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  roles: SystemRole[];
  permissions: string[];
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
  preferredLanguage: 'en' | 'bn';
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  failedLoginCount: number;
  createdAt: string;
  roles: SystemRole[];
  staffProfile: StaffProfileInfo | null;
}

export interface RoleSummaryView {
  id: number;
  roleKey: SystemRole;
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

export interface UserActivityData {
  activityLogs: {
    id: number;
    moduleKey: string;
    action: string;
    description: string;
    ipAddress: string | null;
    createdAt: string;
  }[];
  securityEvents: {
    id: number;
    eventType: string;
    severity: string;
    ipAddress: string | null;
    createdAt: string;
  }[];
}

export interface LoginHistoryItem {
  id: number;
  emailAttempted: string;
  ipAddress: string;
  userAgent: string | null;
  wasSuccessful: boolean;
  failureReason: string | null;
  attemptedAt: string;
}

export interface SystemAuditLogItem {
  id: number;
  actorUserId: number | null;
  moduleKey: string;
  actionType: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
}
