import React, { useCallback, useEffect, useState } from 'react';
import { History, Plus, Search, Shield, UserCheck, UserX } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { PasswordField } from '../../components/PasswordField';
import { ApiClientError, authApi } from '../../services/authApi';
import type { LoginHistoryItem, ManagedUserView, SystemRole, UserActivityData } from '../../types/auth';

const ALL_ROLES: { key: SystemRole; en: string; bn: string }[] = [
  { key: 'super_admin', en: 'Super Admin', bn: 'সুপার অ্যাডমিন' },
  { key: 'admin', en: 'Admin', bn: 'অ্যাডমিন' },
  { key: 'manager', en: 'Manager', bn: 'ম্যানেজার' },
  { key: 'sales_executive', en: 'Sales Executive', bn: 'সেলস এক্সিকিউটিভ' },
  { key: 'designer', en: 'Designer', bn: 'ডিজাইনার' },
  { key: 'production_manager', en: 'Production Manager', bn: 'প্রোডাকশন ম্যানেজার' },
  { key: 'production_staff', en: 'Production Staff', bn: 'প্রোডাকশন স্টাফ' },
  { key: 'inventory_manager', en: 'Inventory Manager', bn: 'ইনভেন্টরি ম্যানেজার' },
  { key: 'accountant', en: 'Accountant', bn: 'অ্যাকাউন্ট্যান্ট' },
  { key: 'delivery_staff', en: 'Delivery Staff', bn: 'ডেলিভারি স্টাফ' },
  { key: 'customer', en: 'Customer', bn: 'কাস্টমার' },
];

export function UserManagementView() {
  const { language } = useLanguage();
  const { user: currentUser, hasRole, hasPermission } = useAuth();
  const isSuperAdmin = hasRole('super_admin');

  const [users, setUsers] = useState<ManagedUserView[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  // Create Staff Form Modal
  const [showCreate, setShowCreate] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDepartment, setNewDepartment] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newRoles, setNewRoles] = useState<SystemRole[]>(['sales_executive']);
  const [newInitialPassword, setNewInitialPassword] = useState('');
  const [creating, setCreating] = useState(false);

  // Inspect Activity / Roles Modal
  const [selectedUser, setSelectedUser] = useState<ManagedUserView | null>(null);
  const [inspectTab, setInspectTab] = useState<'roles' | 'activity' | 'logins'>('roles');
  const [roleDraft, setRoleDraft] = useState<SystemRole[]>([]);
  const [reauthPassword, setReauthPassword] = useState('');
  const [activityData, setActivityData] = useState<UserActivityData | null>(null);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryItem[]>([]);
  const [savingAction, setSavingAction] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await authApi.listUsers({
        q: searchQuery.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        page,
        limit: 15,
      });
      setUsers(data.users);
      setTotal(data.total);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, roleFilter, statusFilter, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await authApi.createStaffUser({
        fullName: newFullName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim() || null,
        preferredLanguage: language,
        roles: newRoles,
        department: newDepartment.trim() || null,
        designation: newDesignation.trim() || null,
        ...(newInitialPassword ? { initialPassword: newInitialPassword } : {}),
      });
      setShowCreate(false);
      setNewFullName('');
      setNewEmail('');
      setNewPhone('');
      setNewDepartment('');
      setNewDesignation('');
      setNewInitialPassword('');
      setActionMsg(
        res.invitationRequired
          ? res.invitationEmailSent
            ? 'Staff account created and invitation email dispatched.'
            : 'Staff account created. Configure SMTP to email setup invitations.'
          : 'Staff account created and activated.',
      );
      void loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to create staff user.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (target: ManagedUserView) => {
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    const reason =
      nextStatus === 'suspended'
        ? 'Suspended by administrator'
        : 'Reactivated by administrator';
    setErrorMsg(null);
    setActionMsg(null);
    try {
      await authApi.updateUserStatus(target.id, nextStatus, reason);
      setActionMsg(`Updated ${target.email} status to ${nextStatus}.`);
      void loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Status update failed.');
    }
  };

  const handleRevokeUserSessions = async (target: ManagedUserView) => {
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await authApi.revokeUserSessions(target.id);
      setActionMsg(`Revoked ${res.revokedCount} active session(s) for ${target.email}.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Session revocation failed.');
    }
  };

  const openInspector = async (target: ManagedUserView, tab: 'roles' | 'activity' | 'logins') => {
    setSelectedUser(target);
    setInspectTab(tab);
    setRoleDraft([...target.roles]);
    setReauthPassword('');
    setActivityData(null);
    setLoginHistory([]);

    if (tab === 'activity') {
      try {
        setActivityData(await authApi.getUserActivity(target.id));
      } catch (err) {
        setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load activity.');
      }
    } else if (tab === 'logins') {
      try {
        const res = await authApi.getUserLoginHistory(target.id);
        setLoginHistory(res.history);
      } catch (err) {
        setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load login history.');
      }
    }
  };

  const handleSaveRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setSavingAction(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      if (reauthPassword) {
        await authApi.reauthenticate(reauthPassword);
      }
      await authApi.assignUserRoles(selectedUser.id, roleDraft);
      setActionMsg(`Updated roles for ${selectedUser.email} and revoked prior sessions.`);
      setSelectedUser(null);
      void loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Role assignment failed.');
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {language === 'en' ? 'Users & Staff Directory' : 'ব্যবহারকারী ও স্টাফ তালিকা'}
          </h2>
          <p className="text-xs text-slate-500">
            {language === 'en'
              ? 'Manage staff onboarding, account statuses, role assignments, and session revocations.'
              : 'স্টাফ অ্যাকাউন্ট, অবস্থা, রোল নির্ধারণ ও সেশন বাতিল পরিচালনা করুন।'}
          </p>
        </div>

        {hasPermission('users.create') && (
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F28C28] hover:bg-[#dc7917] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{language === 'en' ? 'Add Staff Member' : 'নতুন স্টাফ যোগ করুন'}</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {errorMsg}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {actionMsg}
        </div>
      )}

      {/* Create Staff Drawer */}
      {showCreate && (
        <form
          onSubmit={handleCreateStaff}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-bold text-[#142B4A]">
              {language === 'en' ? 'Create Staff Account' : 'নতুন স্টাফ অ্যাকাউন্ট তৈরি'}
            </h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs text-slate-500 hover:text-[#142B4A] cursor-pointer"
            >
              {language === 'en' ? 'Close' : 'বন্ধ করুন'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder={language === 'en' ? 'Full Name' : 'পূর্ণ নাম'}
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder={language === 'en' ? 'Work Email' : 'ইমেইল ঠিকানা'}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              placeholder={language === 'en' ? 'Phone (Optional)' : 'ফোন (ঐচ্ছিক)'}
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder={language === 'en' ? 'Department' : 'বিভাগ'}
              value={newDepartment}
              onChange={(e) => setNewDepartment(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder={language === 'en' ? 'Designation' : 'পদবি'}
              value={newDesignation}
              onChange={(e) => setNewDesignation(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <PasswordField
              id="staff-init-password"
              label={
                language === 'en'
                  ? 'Initial Password (leave empty to send invite)'
                  : 'প্রাথমিক পাসওয়ার্ড (আমন্ত্রণ পাঠাতে খালি রাখুন)'
              }
              value={newInitialPassword}
              onChange={setNewInitialPassword}
              required={false}
              autoComplete="new-password"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#142B4A]">
              {language === 'en' ? 'Assign Roles' : 'রোল নির্বাচন করুন'}
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_ROLES.filter((r) => isSuperAdmin || r.key !== 'super_admin').map((role) => {
                const checked = newRoles.includes(role.key);
                return (
                  <label
                    key={role.key}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      checked
                        ? 'border-[#142B4A] bg-[#142B4A] text-white'
                        : 'border-slate-300 bg-white text-[#142B4A]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewRoles((prev) =>
                          prev.includes(role.key)
                            ? prev.filter((k) => k !== role.key)
                            : [...prev, role.key],
                        )
                      }
                      className="sr-only"
                    />
                    <span>{language === 'en' ? role.en : role.bn}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating || newRoles.length === 0}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-semibold cursor-pointer"
            >
              {creating
                ? language === 'en'
                  ? 'Creating...'
                  : 'তৈরি হচ্ছে...'
                : language === 'en'
                  ? 'Create Staff User'
                  : 'স্টাফ তৈরি করুন'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder={
              language === 'en'
                ? 'Search name, email, phone, or employee code...'
                : 'নাম, ইমেইল, ফোন বা এমপ্লয়ি কোড দিয়ে খুঁজুন...'
            }
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          aria-label="Filter by role"
        >
          <option value="">{language === 'en' ? 'All 11 Roles' : 'সব ১১টি রোল'}</option>
          {ALL_ROLES.map((r) => (
            <option key={r.key} value={r.key}>
              {language === 'en' ? r.en : r.bn}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 text-xs">
          {[
            { key: '', en: 'All', bn: 'সব' },
            { key: 'active', en: 'Active', bn: 'সক্রিয়' },
            { key: 'pending_verification', en: 'Pending', bn: 'অপেক্ষমাণ' },
            { key: 'suspended', en: 'Suspended', bn: 'স্থগিত' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                statusFilter === tab.key
                  ? 'bg-white text-[#142B4A] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {language === 'en' ? tab.en : tab.bn}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">
            {language === 'en' ? 'Loading directory...' : 'তালিকা লোড হচ্ছে...'}
          </div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {language === 'en'
              ? 'No matching user accounts found.'
              : 'কোনো ব্যবহারকারী পাওয়া যায়নি।'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F7F8FA] text-slate-600">
                  <th className="py-3 px-4 font-semibold">
                    {language === 'en' ? 'User' : 'ব্যবহারকারী'}
                  </th>
                  <th className="py-3 px-4 font-semibold">
                    {language === 'en' ? 'Roles' : 'রোলসমূহ'}
                  </th>
                  <th className="py-3 px-4 font-semibold">
                    {language === 'en' ? 'Status' : 'অবস্থা'}
                  </th>
                  <th className="py-3 px-4 font-semibold">
                    {language === 'en' ? 'Last Login' : 'সর্বশেষ লগইন'}
                  </th>
                  <th className="py-3 px-4 text-right font-semibold">
                    {language === 'en' ? 'Actions' : 'অ্যাকশন'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#142B4A]">{u.fullName}</div>
                      <div className="text-slate-500">
                        {u.email}
                        {u.staffProfile ? ` · ${u.staffProfile.employeeCode}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{u.roles.join(' / ')}</td>
                    <td className="py-3 px-4 font-medium">
                      <span
                        className={
                          u.status === 'active'
                            ? 'text-emerald-700'
                            : u.status === 'suspended'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {hasPermission('users.assign_roles') && (
                        <button
                          type="button"
                          onClick={() => void openInspector(u, 'roles')}
                          className="inline-flex items-center gap-1 text-[#142B4A] hover:underline font-medium cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>{language === 'en' ? 'Roles' : 'রোল'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openInspector(u, 'activity')}
                        className="inline-flex items-center gap-1 text-slate-600 hover:underline font-medium cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>{language === 'en' ? 'Logs' : 'লগ'}</span>
                      </button>
                      {hasPermission('users.manage_status') && u.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(u)}
                          className={`inline-flex items-center gap-1 font-medium hover:underline cursor-pointer ${
                            u.status === 'active' ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {u.status === 'active' ? (
                            <UserX className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {u.status === 'active'
                              ? language === 'en'
                                ? 'Suspend'
                                : 'স্থগিত'
                              : language === 'en'
                                ? 'Activate'
                                : 'সক্রিয়'}
                          </span>
                        </button>
                      )}
                      {hasPermission('auth.revoke_user_sessions') && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeUserSessions(u)}
                          className="text-amber-700 hover:underline font-medium cursor-pointer"
                        >
                          {language === 'en' ? 'Kick' : 'সেশন বাতিল'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-200 px-4 py-3 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            {language === 'en' ? `Total accounts: ${total}` : `মোট অ্যাকাউন্ট: ${total}`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              {language === 'en' ? 'Prev' : 'পূর্ববর্তী'}
            </button>
            <span className="tabular-nums">{page}</span>
            <button
              type="button"
              disabled={users.length < 15}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              {language === 'en' ? 'Next' : 'পরবর্তী'}
            </button>
          </div>
        </div>
      </div>

      {/* Inspector Modal */}
      {selectedUser && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-bold text-[#142B4A]">
                {selectedUser.fullName} · {selectedUser.email}
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => void openInspector(selectedUser, 'roles')}
                className={`px-3 py-1 rounded-md cursor-pointer ${
                  inspectTab === 'roles' ? 'bg-[#142B4A] text-white' : 'bg-slate-100'
                }`}
              >
                {language === 'en' ? 'Roles' : 'রোল'}
              </button>
              <button
                type="button"
                onClick={() => void openInspector(selectedUser, 'activity')}
                className={`px-3 py-1 rounded-md cursor-pointer ${
                  inspectTab === 'activity' ? 'bg-[#142B4A] text-white' : 'bg-slate-100'
                }`}
              >
                {language === 'en' ? 'Security & Activity' : 'নিরাপত্তা ও অ্যাক্টিভিটি'}
              </button>
              <button
                type="button"
                onClick={() => void openInspector(selectedUser, 'logins')}
                className={`px-3 py-1 rounded-md cursor-pointer ${
                  inspectTab === 'logins' ? 'bg-[#142B4A] text-white' : 'bg-slate-100'
                }`}
              >
                {language === 'en' ? 'Login History' : 'লগইন ইতিহাস'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-3 py-1 text-slate-500 hover:text-[#142B4A] cursor-pointer"
              >
                {language === 'en' ? 'Close' : 'বন্ধ'}
              </button>
            </div>
          </div>

          {inspectTab === 'roles' && (
            <form onSubmit={handleSaveRoles} className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {ALL_ROLES.filter((r) => isSuperAdmin || r.key !== 'super_admin').map((role) => {
                  const checked = roleDraft.includes(role.key);
                  return (
                    <label
                      key={role.key}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                        checked
                          ? 'border-[#142B4A] bg-[#142B4A] text-white'
                          : 'border-slate-300 bg-white text-[#142B4A]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setRoleDraft((prev) =>
                            prev.includes(role.key)
                              ? prev.filter((k) => k !== role.key)
                              : [...prev, role.key],
                          )
                        }
                        className="sr-only"
                      />
                      <span>{language === 'en' ? role.en : role.bn}</span>
                    </label>
                  );
                })}
              </div>

              <div className="max-w-sm">
                <PasswordField
                  id="role-reauth-pass"
                  label={
                    language === 'en'
                      ? 'Confirm your password (required for privilege updates)'
                      : 'আপনার পাসওয়ার্ড নিশ্চিত করুন'
                  }
                  value={reauthPassword}
                  onChange={setReauthPassword}
                  required={false}
                />
              </div>

              <button
                type="submit"
                disabled={savingAction || roleDraft.length === 0}
                className="px-4 py-2 rounded-lg bg-[#F28C28] text-white text-sm font-semibold cursor-pointer"
              >
                {savingAction
                  ? language === 'en'
                    ? 'Updating...'
                    : 'সংরক্ষণ হচ্ছে...'
                  : language === 'en'
                    ? 'Save Role Assignments'
                    : 'রোল সংরক্ষণ করুন'}
              </button>
            </form>
          )}

          {inspectTab === 'activity' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <h4 className="font-semibold text-[#142B4A] mb-2">
                  {language === 'en' ? 'Recent Security Events' : 'নিরাপত্তা ইভেন্ট'}
                </h4>
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {activityData?.securityEvents.map((ev) => (
                    <div key={ev.id} className="border border-slate-200 rounded p-2">
                      <div className="font-semibold text-[#142B4A]">{ev.eventType}</div>
                      <div className="text-slate-500 tabular-nums">
                        {ev.severity} · {ev.ipAddress || '—'} ·{' '}
                        {new Date(ev.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))}
                  {(!activityData || activityData.securityEvents.length === 0) && (
                    <p className="text-slate-500">No security events recorded.</p>
                  )}
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-[#142B4A] mb-2">
                  {language === 'en' ? 'Activity Logs' : 'অ্যাক্টিভিটি লগ'}
                </h4>
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {activityData?.activityLogs.map((log) => (
                    <div key={log.id} className="border border-slate-200 rounded p-2">
                      <div className="font-semibold text-[#142B4A]">{log.action}</div>
                      <div className="text-slate-600">{log.description}</div>
                      <div className="text-slate-400 tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))}
                  {(!activityData || activityData.activityLogs.length === 0) && (
                    <p className="text-slate-500">No activity logs recorded.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {inspectTab === 'logins' && (
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Outcome</th>
                    <th className="py-2 pr-3">IP</th>
                    <th className="py-2 pr-3">Reason</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loginHistory.map((row) => (
                    <tr key={row.id}>
                      <td
                        className={`py-2 pr-3 font-semibold ${
                          row.wasSuccessful ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {row.wasSuccessful ? 'Success' : 'Failed'}
                      </td>
                      <td className="py-2 pr-3 font-mono tabular-nums">{row.ipAddress}</td>
                      <td className="py-2 pr-3 text-slate-600">{row.failureReason || '—'}</td>
                      <td className="py-2 tabular-nums text-slate-600">
                        {new Date(row.attemptedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {loginHistory.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-slate-500">
                        No login history recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
