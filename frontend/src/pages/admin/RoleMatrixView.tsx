import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { PasswordField } from '../../components/PasswordField';
import { ApiClientError, authApi } from '../../services/authApi';
import type { PermissionCatalogItem, RoleSummaryView, SystemAuditLogItem } from '../../types/auth';

export function RoleMatrixView() {
  const { language } = useLanguage();
  const { hasPermission } = useAuth();
  const canManageRoles = hasPermission('roles.manage');
  const canViewAudit = hasPermission('audit.view');

  const [roles, setRoles] = useState<RoleSummaryView[]>([]);
  const [permissions, setPermissions] = useState<PermissionCatalogItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<SystemAuditLogItem[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [draftKeys, setDraftKeys] = useState<string[]>([]);
  const [reauthPassword, setReauthPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        authApi.listRoles(),
        authApi.listPermissions(),
      ]);
      setRoles(rolesRes.roles);
      setPermissions(permsRes.permissions);

      if (rolesRes.roles.length > 0 && selectedRoleId === null) {
        setSelectedRoleId(rolesRes.roles[0].id);
        setDraftKeys(rolesRes.roles[0].permissionKeys);
      }

      if (canViewAudit) {
        const auditRes = await authApi.listAuditLogs().catch(() => ({ logs: [] }));
        setAuditLogs(auditRes.logs);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load RBAC matrix.');
    } finally {
      setLoading(false);
    }
  }, [canViewAudit, selectedRoleId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionCatalogItem[]>();
    for (const item of permissions) {
      const list = groups.get(item.moduleKey) ?? [];
      list.push(item);
      groups.set(item.moduleKey, list);
    }
    return Array.from(groups.entries());
  }, [permissions]);

  const handleSelectRole = (role: RoleSummaryView) => {
    setSelectedRoleId(role.id);
    setDraftKeys([...role.permissionKeys]);
    setSaveMsg(null);
    setErrorMsg(null);
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole || selectedRole.roleKey === 'super_admin') return;
    setSaving(true);
    setErrorMsg(null);
    setSaveMsg(null);
    try {
      if (reauthPassword) {
        await authApi.reauthenticate(reauthPassword);
      }
      const res = await authApi.updateRolePermissions(selectedRole.id, draftKeys);
      setRoles((prev) => prev.map((r) => (r.id === res.role.id ? res.role : r)));
      setReauthPassword('');
      setSaveMsg(
        language === 'en'
          ? `Permissions updated for ${res.role.nameEn}. Affected sessions were invalidated.`
          : `${res.role.nameBn}-এর পারমিশন হালনাগাদ করা হয়েছে।`,
      );
      if (canViewAudit) {
        const auditRes = await authApi.listAuditLogs().catch(() => ({ logs: [] }));
        setAuditLogs(auditRes.logs);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to save permissions.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
        {language === 'en' ? 'Loading 11 RBAC roles and permission catalog...' : 'রোল ও পারমিশন লোড হচ্ছে...'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#142B4A]">
          {language === 'en'
            ? '11-Role RBAC & Permission Matrix'
            : '১১টি রোল ও পারমিশন ম্যাট্রিক্স'}
        </h2>
        <p className="text-xs text-slate-500">
          {language === 'en'
            ? 'Granular permissions across all 18 ERP and E-Commerce modules. Super Admin privileges are system-locked.'
            : '১৮টি মডিউলের সূক্ষ্ম পারমিশন নিয়ন্ত্রণ। সুপার অ্যাডমিনের ক্ষমতা সিস্টেম দ্বারা সুরক্ষিত।'}
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {errorMsg}
        </div>
      )}
      {saveMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {saveMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Roles Sidebar */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {roles.map((role) => {
            const active = role.id === selectedRoleId;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => handleSelectRole(role)}
                className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                  active ? 'bg-[#142B4A] text-white' : 'hover:bg-slate-50 text-[#142B4A]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">
                    {language === 'en' ? role.nameEn : role.nameBn}
                  </span>
                  <span className={`text-xs tabular-nums ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                    {role.userCount} {language === 'en' ? 'users' : 'জন'}
                  </span>
                </div>
                <div className={`text-xs mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                  {role.permissionKeys.length} {language === 'en' ? 'permissions' : 'পারমিশন'}
                  {role.roleKey === 'super_admin' ? ' · Protected' : ''}
                </div>
              </button>
            );
          })}
        </div>

        {/* Permission Matrix Editor */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {selectedRole && (
            <form onSubmit={handleSavePermissions} className="space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-[#142B4A]">
                    {language === 'en' ? selectedRole.nameEn : selectedRole.nameBn}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedRole.description}</p>
                </div>
                {selectedRole.roleKey === 'super_admin' ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#142B4A]">
                    <Lock className="w-4 h-4 text-[#F28C28]" />
                    <span>{language === 'en' ? 'Immutable' : 'অপরিবর্তনীয়'}</span>
                  </div>
                ) : (
                  <ShieldCheck className="w-5 h-5 text-[#F28C28]" />
                )}
              </div>

              <div className="space-y-4 max-h-[32rem] overflow-y-auto pr-1">
                {groupedPermissions.map(([moduleKey, items]) => (
                  <div key={moduleKey} className="border border-slate-200 rounded-lg p-3.5 space-y-2">
                    <div className="text-xs font-bold text-[#142B4A] border-b border-slate-100 pb-1.5">
                      {moduleKey.replaceAll('_', ' ')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {items.map((perm) => {
                        const checked = draftKeys.includes(perm.permissionKey);
                        const disabled =
                          !canManageRoles || selectedRole.roleKey === 'super_admin';
                        return (
                          <label
                            key={perm.permissionKey}
                            className={`flex items-start gap-2 text-xs p-1.5 rounded ${
                              disabled ? 'opacity-75' : 'hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={disabled}
                              checked={checked}
                              onChange={() =>
                                setDraftKeys((prev) =>
                                  prev.includes(perm.permissionKey)
                                    ? prev.filter((k) => k !== perm.permissionKey)
                                    : [...prev, perm.permissionKey],
                                )
                              }
                              className="mt-0.5 rounded border-slate-300"
                            />
                            <div>
                              <div className="font-medium text-[#142B4A]">
                                {language === 'en'
                                  ? perm.nameEn
                                  : perm.nameBn || perm.nameEn}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400">
                                {perm.permissionKey}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {canManageRoles && selectedRole.roleKey !== 'super_admin' && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-end justify-between gap-4">
                  <div className="w-full sm:w-72">
                    <PasswordField
                      id="matrix-reauth"
                      label={
                        language === 'en'
                          ? 'Confirm your password to save changes'
                          : 'পরিবর্তন সংরক্ষণে পাসওয়ার্ড দিন'
                      }
                      value={reauthPassword}
                      onChange={setReauthPassword}
                      required={false}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#dc7917] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {saving
                      ? language === 'en'
                        ? 'Saving...'
                        : 'সংরক্ষণ হচ্ছে...'
                      : language === 'en'
                        ? 'Save Role Permissions'
                        : 'পারমিশন সংরক্ষণ করুন'}
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Audit Trail Preview */}
      {canViewAudit && auditLogs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h3 className="text-base font-bold text-[#142B4A]">
            {language === 'en' ? 'Recent Security & RBAC Audit Logs' : 'নিরাপত্তা ও অডিট লগ'}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Summary</th>
                  <th className="py-2 pr-3">IP</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.slice(0, 10).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 font-mono text-[#142B4A]">{log.actionType}</td>
                    <td className="py-2 pr-3 text-slate-700">{log.summary}</td>
                    <td className="py-2 pr-3 font-mono tabular-nums text-slate-500">
                      {log.ipAddress || '—'}
                    </td>
                    <td className="py-2 tabular-nums text-slate-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
