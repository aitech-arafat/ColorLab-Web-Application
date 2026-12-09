import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useLanguage } from '../app/LanguageContext';
import { PasswordField } from '../components/PasswordField';
import { ApiClientError, authApi } from '../services/authApi';
import type { ActiveSessionView } from '../types/auth';

export function AccountSecurityPanel() {
  const { user, setUser, logoutAll } = useAuth();
  const { language, setLanguage } = useLanguage();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'bn'>(
    user?.preferredLanguage || language,
  );
  const [newEmail, setNewEmail] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [sessions, setSessions] = useState<ActiveSessionView[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const data = await authApi.listSessions();
      setSessions(data.sessions);
    } catch (err) {
      setSessionsError(err instanceof ApiClientError ? err.message : 'Unable to load sessions.');
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileError(null);
    setProfileMessage(null);
    try {
      const res = await authApi.updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        preferredLanguage,
        ...(newEmail.trim() ? { newEmail: newEmail.trim() } : {}),
      });
      setUser(res.user);
      setLanguage(preferredLanguage);
      setNewEmail('');
      setProfileMessage(
        res.emailChangePending
          ? language === 'en'
            ? 'Profile updated. A verification link was triggered for your new email address.'
            : 'প্রোফাইল হালনাগাদ হয়েছে। নতুন ইমেইল যাচাইয়ের জন্য নিশ্চিতকরণ বার্তা পাঠানো হয়েছে।'
          : language === 'en'
            ? 'Profile settings updated.'
            : 'প্রোফাইল তথ্য সংরক্ষিত হয়েছে।',
      );
    } catch (err) {
      setProfileError(err instanceof ApiClientError ? err.message : 'Update failed.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);
    if (newPassword !== confirmNewPassword) {
      setPasswordError(language === 'en' ? 'New passwords do not match.' : 'নতুন পাসওয়ার্ড মিলছে না।');
      return;
    }

    setPasswordSaving(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordMessage(
        language === 'en'
          ? 'Password updated. Other device sessions were signed out.'
          : 'পাসওয়ার্ড পরিবর্তন হয়েছে এবং অন্যান্য ডিভাইসের সেশন বাতিল হয়েছে।',
      );
      void loadSessions();
    } catch (err) {
      setPasswordError(err instanceof ApiClientError ? err.message : 'Password change failed.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await authApi.revokeSession(sessionId);
      await loadSessions();
    } catch (err) {
      setSessionsError(err instanceof ApiClientError ? err.message : 'Failed to revoke session.');
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Profile Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {language === 'en' ? 'Profile & Language Preferences' : 'প্রোফাইল ও ভাষা সেটিংস'}
            </h2>
            <p className="text-xs text-slate-500">
              {user?.email} · {user?.roles.join(', ')}
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-[#F28C28]" />
        </div>

        {profileError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
            {profileError}
          </div>
        )}
        {profileMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
            {profileMessage}
          </div>
        )}

        <form onSubmit={handleProfileSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-sm font-medium text-[#142B4A]">
              {language === 'en' ? 'Full Name' : 'পূর্ণ নাম'}
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-phone" className="block text-sm font-medium text-[#142B4A]">
              {language === 'en' ? 'Phone Number' : 'ফোন নম্বর'}
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-lang" className="block text-sm font-medium text-[#142B4A]">
              {language === 'en' ? 'Preferred Language' : 'পছন্দের ভাষা'}
            </label>
            <select
              id="prof-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'bn')}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm bg-white"
            >
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-new-email" className="block text-sm font-medium text-[#142B4A]">
              {language === 'en' ? 'Request Email Change (Optional)' : 'নতুন ইমেইল (ঐচ্ছিক)'}
            </label>
            <input
              id="prof-new-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder={user?.email}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={profileSaving}
              className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#1c3a63] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              {profileSaving
                ? language === 'en'
                  ? 'Saving...'
                  : 'সংরক্ষণ হচ্ছে...'
                : language === 'en'
                  ? 'Save Profile'
                  : 'প্রোফাইল সংরক্ষণ করুন'}
            </button>
          </div>
        </form>
      </section>

      {/* Change Password */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#142B4A] border-b border-slate-200 pb-3">
          {language === 'en' ? 'Change Password' : 'পাসওয়ার্ড পরিবর্তন'}
        </h2>

        {passwordError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
            {passwordError}
          </div>
        )}
        {passwordMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
            {passwordMessage}
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          <PasswordField
            id="chg-current"
            label={language === 'en' ? 'Current Password' : 'বর্তমান পাসওয়ার্ড'}
            value={currentPassword}
            onChange={setCurrentPassword}
            autoComplete="current-password"
          />
          <PasswordField
            id="chg-new"
            label={language === 'en' ? 'New Password' : 'নতুন পাসওয়ার্ড'}
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
            showStrength
          />
          <PasswordField
            id="chg-confirm"
            label={language === 'en' ? 'Confirm New Password' : 'নিশ্চিত করুন'}
            value={confirmNewPassword}
            onChange={setConfirmNewPassword}
            autoComplete="new-password"
          />
          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={passwordSaving}
              className="px-4 py-2 rounded-lg bg-[#F28C28] hover:bg-[#dc7917] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              {passwordSaving
                ? language === 'en'
                  ? 'Updating...'
                  : 'হালনাগাদ হচ্ছে...'
                : language === 'en'
                  ? 'Update Password'
                  : 'পাসওয়ার্ড আপডেট করুন'}
            </button>
          </div>
        </form>
      </section>

      {/* Active Sessions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {language === 'en' ? 'Active Sessions' : 'সক্রিয় সেশনসমূহ'}
            </h2>
            <p className="text-xs text-slate-500">
              {language === 'en'
                ? 'MySQL-backed sessions across your browsers and devices.'
                : 'আপনার ব্রাউজার ও ডিভাইসসমূহের সক্রিয় সেশন তালিকা।'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logoutAll()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{language === 'en' ? 'Sign Out All Devices' : 'সব ডিভাইস থেকে লগআউট'}</span>
          </button>
        </div>

        {sessionsError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
            {sessionsError}
          </div>
        )}

        {sessionsLoading ? (
          <div className="text-sm text-slate-500">
            {language === 'en' ? 'Loading active sessions...' : 'সেশন লোড হচ্ছে...'}
          </div>
        ) : sessions.length === 0 ? (
          <div className="text-sm text-slate-500">
            {language === 'en' ? 'No active sessions found.' : 'কোনো সক্রিয় সেশন পাওয়া যায়নি।'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">IP</th>
                  <th className="py-2 pr-3 font-semibold">
                    {language === 'en' ? 'Device / Browser' : 'ডিভাইস / ব্রাউজার'}
                  </th>
                  <th className="py-2 pr-3 font-semibold">
                    {language === 'en' ? 'Last Activity' : 'সর্বশেষ সক্রিয়'}
                  </th>
                  <th className="py-2 text-right font-semibold">
                    {language === 'en' ? 'Action' : 'অ্যাকশন'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s.sessionId}>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-[#142B4A]">
                      {s.ipAddress || '—'}
                      {s.isCurrent && (
                        <span className="ml-2 text-emerald-700 font-sans font-semibold">
                          · {language === 'en' ? 'Current' : 'বর্তমান'}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 max-w-xs truncate">
                      {s.userAgent || 'Unknown'}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums text-slate-600">
                      {new Date(s.lastActivityAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.sessionId)}
                        className="inline-flex items-center gap-1 text-red-700 hover:underline font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{language === 'en' ? 'Revoke' : 'বাতিল'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
