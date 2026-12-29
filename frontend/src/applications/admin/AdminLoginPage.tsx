import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Globe, Lock, Shield } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { BrandLogo } from '../../components/BrandLogo';
import { SeoHead } from '../../components/SeoHead';
import { ApiClientError } from '../../services/authApi';
import { getAdminBasePath, resolveAdminUrl, resolveSafeRedirect } from '../shared/adminPath';
import { useAdminAuth } from './AdminAuthContext';

export function AdminLoginPage() {
  const { language, setLanguage } = useLanguage();
  const { login } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const adminBasePath = getAdminBasePath();

  const stateFrom = (location.state as { from?: string } | null)?.from;
  const safeTarget = resolveSafeRedirect(stateFrom, adminBasePath, {
    requiredPrefix: adminBasePath,
  });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      const loginPath = resolveAdminUrl('/login');
      const destination = safeTarget === loginPath ? adminBasePath : safeTarget;
      navigate(destination, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          language === 'en'
            ? 'Unable to sign in to the administration workspace.'
            : 'প্রশাসন প্যানেলে সাইন ইন করা যায়নি।',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F213A] flex flex-col items-center justify-center px-4 py-10">
      <SeoHead
        title={language === 'en' ? 'Administration Sign In' : 'প্রশাসন সাইন ইন'}
        description="Restricted ColorLab Printers administration sign-in workspace."
        noIndex
      />

      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="bg-[#142B4A] px-6 py-5 flex items-center justify-between gap-3">
          <BrandLogo variant="light" />
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97714] uppercase tracking-wider">
              <Shield className="w-3.5 h-3.5" />
              <span>
                {language === 'en' ? 'Restricted Staff Workspace' : 'সংরক্ষিত স্টাফ প্যানেল'}
              </span>
            </div>
            <h1 className="text-xl font-bold text-[#142B4A]">
              {language === 'en' ? 'Administration Sign In' : 'প্রশাসন সাইন ইন'}
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {language === 'en'
                ? 'Sign in with your authorized ColorLab Printers staff credentials.'
                : 'আপনার অনুমোদিত কালারল্যাব প্রিন্টার্স স্টাফ তথ্য দিয়ে সাইন ইন করুন।'}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {language === 'en' ? 'Work Email' : 'অফিসিয়াল ইমেইল'}
              </label>
              <input
                id="admin-login-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@colorlabprinters.com"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#142B4A] focus:outline-none focus:border-[#142B4A]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-semibold text-[#142B4A] mb-1.5"
              >
                {language === 'en' ? 'Password' : 'পাসওয়ার্ড'}
              </label>
              <input
                id="admin-login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#142B4A] focus:outline-none focus:border-[#142B4A]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[#F28C28]" />
              <span>
                {submitting
                  ? language === 'en'
                    ? 'Signing in...'
                    : 'যাচাই হচ্ছে...'
                  : language === 'en'
                    ? 'Sign In to Workspace'
                    : 'সাইন ইন করুন'}
              </span>
            </button>
          </form>

          <p className="text-[11px] text-slate-500 text-center leading-relaxed pt-2 border-t border-slate-100">
            {language === 'en'
              ? 'This session is isolated from public storefront accounts. All access attempts are audited.'
              : 'এই সেশনটি পাবলিক কাস্টমার অ্যাকাউন্ট থেকে সম্পূর্ণ আলাদা। সকল প্রবেশ প্রচেষ্টা সংরক্ষিত থাকে।'}
          </p>
        </div>
      </div>
    </div>
  );
}
