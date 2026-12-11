import type {
  ActiveSessionView,
  AuthUserSummary,
  LoginHistoryItem,
  ManagedUserView,
  PermissionCatalogItem,
  RoleSummaryView,
  SystemAuditLogItem,
  SystemRole,
  UserActivityData,
} from '../types/auth';

const API_BASE = '/api/v1';

let cachedCsrfToken: string | null = null;

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) {
    return cachedCsrfToken;
  }
  const res = await fetch(`${API_BASE}/auth/csrf-token`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const payload = (await res.json()) as { success: boolean; data?: { csrfToken: string } };
  if (!res.ok || !payload.data?.csrfToken) {
    throw new ApiClientError('Failed to obtain security CSRF token.', res.status, 'CSRF_FETCH_FAILED');
  }
  cachedCsrfToken = payload.data.csrfToken;
  return cachedCsrfToken;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET') {
    headers['X-CSRF-Token'] = await ensureCsrfToken();
  }

  let response = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  // If CSRF cookie rotated, retry once with a fresh token
  if (response.status === 403 && method !== 'GET') {
    const cloneJson = (await response.clone().json().catch(() => null)) as {
      error?: { code?: string };
    } | null;
    if (cloneJson?.error?.code === 'CSRF_TOKEN_INVALID') {
      headers['X-CSRF-Token'] = await ensureCsrfToken(true);
      response = await fetch(`${API_BASE}${path}`, {
        method,
        credentials: 'include',
        headers,
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      });
    }
  }

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  } | null;

  if (!response.ok || !json?.success) {
    throw new ApiClientError(
      json?.error?.message || `Request failed (${response.status})`,
      response.status,
      json?.error?.code || 'REQUEST_FAILED',
    );
  }

  return json.data as T;
}

export const authApi = {
  clearCsrfCache() {
    cachedCsrfToken = null;
  },

  me() {
    return apiRequest<{ user: AuthUserSummary; lastReauthAt: string | null }>('/auth/me');
  },

  register(input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    preferredLanguage: 'en' | 'bn';
    customerType: 'individual' | 'business';
    companyName?: string | null;
    acceptTerms: boolean;
  }) {
    return apiRequest<{
      requiresVerification: boolean;
      emailSent: boolean;
      smtpConfigured: boolean;
      message: string;
    }>('/auth/register', { method: 'POST', body: input });
  },

  verifyEmail(token: string, mode: 'verify' | 'email-change' = 'verify') {
    return apiRequest<{ verified: boolean; mode: 'verify' | 'email-change' }>(
      '/auth/verify-email',
      { method: 'POST', body: { token, mode } },
    );
  },

  resendVerification(email: string) {
    return apiRequest<{ message: string; emailSent?: boolean; smtpConfigured?: boolean }>(
      '/auth/resend-verification',
      { method: 'POST', body: { email } },
    );
  },

  login(email: string, password: string) {
    return apiRequest<{ user: AuthUserSummary; csrfToken: string }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  },

  logout() {
    return apiRequest<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' });
  },

  logoutAll() {
    return apiRequest<{ loggedOutAll: boolean; revokedCount: number }>('/auth/logout-all', {
      method: 'POST',
    });
  },

  forgotPassword(email: string) {
    return apiRequest<{ message: string; smtpConfigured?: boolean }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
  },

  resetPassword(token: string, newPassword: string, mode: 'reset' | 'invite' = 'reset') {
    return apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword, mode },
    });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return apiRequest<{ changed: boolean }>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
  },

  reauthenticate(password: string) {
    return apiRequest<{ reauthenticatedAt: string }>('/auth/reauthenticate', {
      method: 'POST',
      body: { password },
    });
  },

  updateProfile(input: {
    fullName?: string;
    phone?: string;
    preferredLanguage?: 'en' | 'bn';
    newEmail?: string;
  }) {
    return apiRequest<{
      user: AuthUserSummary;
      emailChangePending: boolean;
      emailSent?: boolean;
      smtpConfigured?: boolean;
    }>('/auth/profile', { method: 'PATCH', body: input });
  },

  listSessions() {
    return apiRequest<{ sessions: ActiveSessionView[] }>('/auth/sessions');
  },

  revokeSession(sessionId: string) {
    return apiRequest<{ revoked: boolean }>(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  },

  // User Management
  listUsers(params: { q?: string; role?: string; status?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params.q) query.set('q', params.q);
    if (params.role) query.set('role', params.role);
    if (params.status) query.set('status', params.status);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    return apiRequest<{ users: ManagedUserView[]; total: number; page: number; limit: number }>(
      `/users?${query.toString()}`,
    );
  },

  createStaffUser(input: {
    fullName: string;
    email: string;
    phone?: string | null;
    preferredLanguage: 'en' | 'bn';
    roles: SystemRole[];
    department?: string | null;
    designation?: string | null;
    initialPassword?: string;
  }) {
    return apiRequest<{
      user: ManagedUserView;
      invitationRequired: boolean;
      invitationEmailSent: boolean;
      smtpConfigured: boolean;
    }>('/users', { method: 'POST', body: input });
  },

  updateUser(
    id: number,
    input: {
      fullName?: string;
      phone?: string | null;
      preferredLanguage?: 'en' | 'bn';
      department?: string | null;
      designation?: string | null;
    },
  ) {
    return apiRequest<{ user: ManagedUserView }>(`/users/${id}`, {
      method: 'PATCH',
      body: input,
    });
  },

  updateUserStatus(id: number, status: 'active' | 'suspended' | 'locked', reason: string) {
    return apiRequest<{ user: ManagedUserView }>(`/users/${id}/status`, {
      method: 'PATCH',
      body: { status, reason },
    });
  },

  assignUserRoles(id: number, roles: SystemRole[]) {
    return apiRequest<{ user: ManagedUserView }>(`/users/${id}/roles`, {
      method: 'PUT',
      body: { roles },
    });
  },

  revokeUserSessions(id: number) {
    return apiRequest<{ revokedCount: number }>(`/users/${id}/revoke-sessions`, {
      method: 'POST',
    });
  },

  getUserActivity(id: number) {
    return apiRequest<UserActivityData>(`/users/${id}/activity`);
  },

  getUserLoginHistory(id: number) {
    return apiRequest<{ history: LoginHistoryItem[] }>(`/users/${id}/login-history`);
  },

  listAuditLogs() {
    return apiRequest<{ logs: SystemAuditLogItem[] }>('/users/audit-logs');
  },

  // Roles & Permissions
  listRoles() {
    return apiRequest<{ roles: RoleSummaryView[] }>('/roles');
  },

  listPermissions() {
    return apiRequest<{ permissions: PermissionCatalogItem[] }>('/permissions');
  },

  updateRolePermissions(roleId: number, permissionKeys: string[]) {
    return apiRequest<{ role: RoleSummaryView }>(`/roles/${roleId}/permissions`, {
      method: 'PUT',
      body: { permissionKeys },
    });
  },
};
