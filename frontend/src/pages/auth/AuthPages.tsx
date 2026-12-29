import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock, MailCheck, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { PasswordField, evaluatePasswordChecks } from '../../components/PasswordField';
import { ApiClientError, authApi } from '../../services/authApi';

function DatabaseSetupBanner({ databaseStatus }: { databaseStatus: string }) {
  const { language } = useLanguage();
  if (databaseStatus === 'ready' || databaseStatus === 'checking') {
    return null;
  }

  const labelEn =
    databaseStatus === 'not_configured'
      ? 'MySQL database is not configured in this environment. Configure DB_HOST, DB_NAME, and DB_USER and run migrations before signing in.'
      : databaseStatus === 'not_installed'
        ? 'Database connection is available, but installation and schema setup have not completed yet.'
        : databaseStatus === 'pending_migrations'
          ? 'Pending database migrations must be applied before authentication can proceed.'
          : 'Database server is currently unreachable.';

  const labelBn =
    databaseStatus === 'not_configured'
      ? 'এই পরিবেশে MySQL ডাটাবেজ কনফিগার করা নেই। সাইন ইন করার আগে DB_HOST, DB_NAME ও DB_USER সেট করে মাইগ্রেশন চালান।'
      : databaseStatus === 'not_installed'
        ? 'ডাটাবেজ সংযোগ পাওয়া গেছে, কিন্তু ইনস্টলেশন ও স্কিমা সেটআপ এখনো সম্পন্ন হয়নি।'
        : databaseStatus === 'pending_migrations'
          ? 'অথেনটিকেশন চালু হওয়ার আগে বাকি ডাটাবেজ মাইগ্রেশনগুলো সম্পন্ন করতে হবে।'
          : 'MySQL ডাটাবেজ সার্ভারে বর্তমানে সংযোগ পাওয়া যাচ্ছে না।';

  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
      <span>{language === 'en' ? labelEn : labelBn}</span>
    </div>
  );
}

function AuthCardShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { databaseStatus } = useAuth();
  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[#142B4A] tracking-tight">{title}</h1>
          <p className="text-sm text-slate-600">{subtitle}</p>
        </div>
        <DatabaseSetupBanner databaseStatus={databaseStatus} />
        {children}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { language } = useLanguage();
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam &&
    redirectParam.startsWith('/') &&
    !redirectParam.startsWith('//') &&
    !redirectParam.includes('\\') &&
    !/^[a-z][a-z0-9+.-]*:/i.test(redirectParam)
      ? redirectParam
      : null;
  const fromPath =
    safeRedirect ?? (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsVerification(false);
    setSubmitting(true);
    try {
      const data = await authApi.login(email.trim(), password);
      setUser(data.user);

      if (
        fromPath &&
        fromPath.startsWith('/') &&
        !fromPath.startsWith('//') &&
        fromPath !== '/login'
      ) {
        navigate(fromPath, { replace: true });
        return;
      }

      navigate('/my-account', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
        if (err.code === 'EMAIL_NOT_VERIFIED') {
          setNeedsVerification(true);
        }
      } else {
        setErrorMsg(
          language === 'en' ? 'Unable to complete sign in.' : 'সাইন ইন সম্পন্ন করা যায়নি।',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title={language === 'en' ? 'Sign In to ColorLab Printers' : 'ColorLab Printers-এ সাইন ইন করুন'}
      subtitle={
        language === 'en'
          ? 'Access your printing orders, artwork proofs, or ERP workspace.'
          : 'আপনার প্রিন্টিং অর্ডার, আর্টওয়ার্ক প্রুফ বা ইআরপি প্যানেলে প্রবেশ করুন।'
      }
    >
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 space-y-1.5"
        >
          <div>{errorMsg}</div>
          {needsVerification && (
            <Link
              to={`/resend-verification?email=${encodeURIComponent(email)}`}
              className="inline-block font-semibold underline text-red-900"
            >
              {language === 'en' ? 'Resend verification email' : 'ভেরিফিকেশন ইমেইল আবার পাঠান'}
            </Link>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="block text-sm font-medium text-[#142B4A]">
            {language === 'en' ? 'Email Address' : 'ইমেইল ঠিকানা'}
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A] focus:border-[#142B4A] focus:outline-none focus:ring-2 focus:ring-[#142B4A]/15"
          />
        </div>

        <PasswordField
          id="login-password"
          label={language === 'en' ? 'Password' : 'পাসওয়ার্ড'}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        <div className="flex items-center justify-between text-xs">
          <Link to="/forgot-password" className="text-[#142B4A] font-medium hover:text-[#F28C28]">
            {language === 'en' ? 'Forgot password?' : 'পাসওয়ার্ড ভুলে গেছেন?'}
          </Link>
          <Link to="/register" className="text-[#F28C28] font-semibold hover:underline">
            {language === 'en' ? 'Create customer account' : 'নতুন কাস্টমার অ্যাকাউন্ট খুলুন'}
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[#142B4A] hover:bg-[#1b3961] disabled:opacity-60 text-white text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer"
        >
          {submitting
            ? language === 'en'
              ? 'Signing in...'
              : 'সাইন ইন হচ্ছে...'
            : language === 'en'
              ? 'Sign In'
              : 'সাইন ইন'}
        </button>
      </form>
    </AuthCardShell>
  );
}

export function RegisterPage() {
  const { language } = useLanguage();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [customerType, setCustomerType] = useState<'individual' | 'business'>('individual');
  const [companyName, setCompanyName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    message: string;
    emailSent: boolean;
    smtpConfigured: boolean;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg(
        language === 'en' ? 'Passwords do not match.' : 'দুটি পাসওয়ার্ড একরকম নয়।',
      );
      return;
    }

    const checks = evaluatePasswordChecks(password);
    if (!Object.values(checks).every(Boolean)) {
      setErrorMsg(
        language === 'en'
          ? 'Please satisfy all password complexity requirements.'
          : 'পাসওয়ার্ডের সব নিরাপত্তা শর্ত পূরণ করুন।',
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await authApi.register({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        preferredLanguage: language,
        customerType,
        companyName: customerType === 'business' ? companyName.trim() || null : null,
        acceptTerms,
      });
      setSuccessData({
        message: data.message,
        emailSent: data.emailSent,
        smtpConfigured: data.smtpConfigured,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : language === 'en'
            ? 'Registration failed.'
            : 'নিবন্ধন সম্পন্ন হয়নি।',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (successData) {
    return (
      <AuthCardShell
        title={language === 'en' ? 'Verify Your Email Address' : 'আপনার ইমেইল যাচাই করুন'}
        subtitle={
          language === 'en'
            ? 'Customer account created with pending verification status.'
            : 'ইমেইল যাচাই বাকি রেখে কাস্টমার অ্যাকাউন্ট তৈরি হয়েছে।'
        }
      >
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <MailCheck className="w-4 h-4 text-emerald-700" />
            <span>{language === 'en' ? 'Account Created' : 'অ্যাকাউন্ট তৈরি হয়েছে'}</span>
          </div>
          <p className="text-xs leading-relaxed">{successData.message}</p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <Link
            to="/login"
            className="inline-flex items-center px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold"
          >
            {language === 'en' ? 'Go to Sign In' : 'সাইন ইন পেজে যান'}
          </Link>
          <Link
            to={`/resend-verification?email=${encodeURIComponent(email)}`}
            className="inline-flex items-center px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] font-medium"
          >
            {language === 'en' ? 'Resend Verification' : 'আবার ইমেইল পাঠান'}
          </Link>
        </div>
      </AuthCardShell>
    );
  }

  return (
    <AuthCardShell
      title={language === 'en' ? 'Create Customer Account' : 'নতুন কাস্টমার অ্যাকাউন্ট'}
      subtitle={
        language === 'en'
          ? 'Register to place printing orders, upload artwork, and track delivery.'
          : 'প্রিন্টিং অর্ডার, আর্টওয়ার্ক আপলোড ও ডেলিভারি ট্র্যাক করতে নিবন্ধন করুন।'
      }
    >
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100">
          <button
            type="button"
            onClick={() => setCustomerType('individual')}
            className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              customerType === 'individual'
                ? 'bg-white text-[#142B4A] shadow-xs'
                : 'text-slate-600'
            }`}
          >
            {language === 'en' ? 'Individual' : 'ব্যক্তিগত'}
          </button>
          <button
            type="button"
            onClick={() => setCustomerType('business')}
            className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              customerType === 'business'
                ? 'bg-white text-[#142B4A] shadow-xs'
                : 'text-slate-600'
            }`}
          >
            {language === 'en' ? 'Business' : 'প্রতিষ্ঠান'}
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reg-name" className="block text-sm font-medium text-[#142B4A]">
            {language === 'en' ? 'Full Name' : 'পূর্ণ নাম'}
          </label>
          <input
            id="reg-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A] focus:border-[#142B4A] focus:outline-none"
          />
        </div>

        {customerType === 'business' && (
          <div className="space-y-1.5">
            <label htmlFor="reg-company" className="block text-sm font-medium text-[#142B4A]">
              {language === 'en' ? 'Company / Organization Name' : 'প্রতিষ্ঠানের নাম'}
            </label>
            <input
              id="reg-company"
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A] focus:border-[#142B4A] focus:outline-none"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="reg-email" className="block text-sm font-medium text-[#142B4A]">
            {language === 'en' ? 'Email Address' : 'ইমেইল ঠিকানা'}
          </label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A] focus:border-[#142B4A] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reg-phone" className="block text-sm font-medium text-[#142B4A]">
            {language === 'en' ? 'Mobile / Phone Number' : 'মোবাইল নম্বর'}
          </label>
          <input
            id="reg-phone"
            type="tel"
            required
            placeholder="01XXXXXXXXX"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#142B4A] focus:border-[#142B4A] focus:outline-none"
          />
        </div>

        <PasswordField
          id="reg-password"
          label={language === 'en' ? 'Password' : 'পাসওয়ার্ড'}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          showStrength
        />

        <PasswordField
          id="reg-confirm"
          label={language === 'en' ? 'Confirm Password' : 'পাসওয়ার্ড নিশ্চিত করুন'}
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
        />

        <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            required
            className="mt-0.5 rounded border-slate-300"
          />
          <span>
            {language === 'en' ? (
              <>
                I accept the{' '}
                <Link to="/terms" className="text-[#142B4A] underline">
                  Terms & Conditions
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="text-[#142B4A] underline">
                  Privacy Policy
                </Link>
                .
              </>
            ) : (
              <>
                আমি{' '}
                <Link to="/terms" className="text-[#142B4A] underline">
                  শর্তাবলী
                </Link>{' '}
                এবং{' '}
                <Link to="/privacy" className="text-[#142B4A] underline">
                  গোপনীয়তা নীতি
                </Link>{' '}
                মেনে নিচ্ছি।
              </>
            )}
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[#F28C28] hover:bg-[#dc7917] disabled:opacity-60 text-white text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer"
        >
          {submitting
            ? language === 'en'
              ? 'Creating Account...'
              : 'অ্যাকাউন্ট তৈরি হচ্ছে...'
            : language === 'en'
              ? 'Register Account'
              : 'নিবন্ধন করুন'}
        </button>

        <p className="text-center text-xs text-slate-600">
          {language === 'en' ? 'Already have an account? ' : 'ইতিমধ্যে অ্যাকাউন্ট আছে? '}
          <Link to="/login" className="text-[#142B4A] font-semibold hover:underline">
            {language === 'en' ? 'Sign In' : 'সাইন ইন করুন'}
          </Link>
        </p>
      </form>
    </AuthCardShell>
  );
}

export function VerifyEmailPage() {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const tokenParam = searchParams.get('token') || '';
  const modeParam = searchParams.get('mode') === 'email-change' ? 'email-change' : 'verify';

  const [token, setToken] = useState(tokenParam);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>(
    tokenParam ? 'loading' : 'idle',
  );
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!tokenParam) return;
    let active = true;
    authApi
      .verifyEmail(tokenParam, modeParam)
      .then(() => {
        if (!active) return;
        setStatus('success');
        setMessage(
          language === 'en'
            ? 'Your email address has been verified. You may now sign in.'
            : 'আপনার ইমেইল যাচাই সম্পন্ন হয়েছে। এখন আপনি সাইন ইন করতে পারবেন।',
        );
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(
          err instanceof ApiClientError ? err.message : 'Verification failed or token expired.',
        );
      });
    return () => {
      active = false;
    };
  }, [tokenParam, modeParam, language]);

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('loading');
    try {
      await authApi.verifyEmail(token.trim(), modeParam);
      setStatus('success');
      setMessage(
        language === 'en'
          ? 'Your email address has been verified.'
          : 'আপনার ইমেইল যাচাই সম্পন্ন হয়েছে।',
      );
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof ApiClientError ? err.message : 'Verification failed.');
    }
  };

  return (
    <AuthCardShell
      title={language === 'en' ? 'Email Verification' : 'ইমেইল যাচাই'}
      subtitle={
        language === 'en'
          ? 'Confirming your ColorLab Printers email address.'
          : 'আপনার ColorLab Printers ইমেইল ঠিকানা নিশ্চিত করা হচ্ছে।'
      }
    >
      {status === 'loading' && (
        <div className="text-sm text-slate-600">
          {language === 'en' ? 'Verifying token...' : 'টোকেন যাচাই করা হচ্ছে...'}
        </div>
      )}

      {status === 'success' && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>{language === 'en' ? 'Verified' : 'যাচাই সম্পন্ন'}</span>
          </div>
          <p className="text-xs">{message}</p>
          <Link
            to="/login"
            className="inline-block px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold"
          >
            {language === 'en' ? 'Proceed to Sign In' : 'সাইন ইন করুন'}
          </Link>
        </div>
      )}

      {status === 'error' && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800 space-y-2">
          <div>{message}</div>
          <Link to="/resend-verification" className="inline-block underline font-semibold">
            {language === 'en' ? 'Request a new verification email' : 'নতুন ইমেইল অনুরোধ করুন'}
          </Link>
        </div>
      )}

      {status === 'idle' && (
        <form onSubmit={handleManualVerify} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="verify-token" className="block text-sm font-medium text-[#142B4A]">
              {language === 'en' ? 'Verification Token' : 'ভেরিফিকেশন টোকেন'}
            </label>
            <input
              id="verify-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#142B4A] text-white text-sm font-semibold py-2.5 px-4 cursor-pointer"
          >
            {language === 'en' ? 'Verify Email' : 'ইমেইল যাচাই করুন'}
          </button>
        </form>
      )}
    </AuthCardShell>
  );
}

export function ResendVerificationPage() {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await authApi.resendVerification(email.trim());
      setFeedback(res.message);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to send request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title={language === 'en' ? 'Resend Verification Email' : 'ভেরিফিকেশন ইমেইল পুনরায় পাঠান'}
      subtitle={
        language === 'en'
          ? 'Enter your registered email address to receive a new verification link.'
          : 'নতুন ভেরিফিকেশন লিংক পেতে নিবন্ধিত ইমেইল লিখুন।'
      }
    >
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
          {feedback}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@company.com"
          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[#142B4A] text-white text-sm font-semibold py-2.5 px-4 cursor-pointer"
        >
          {submitting
            ? language === 'en'
              ? 'Sending...'
              : 'পাঠানো হচ্ছে...'
            : language === 'en'
              ? 'Send Verification Link'
              : 'ভেরিফিকেশন লিংক পাঠান'}
        </button>
      </form>
    </AuthCardShell>
  );
}

export function ForgotPasswordPage() {
  const { language } = useLanguage();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setFeedback(res.message);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title={language === 'en' ? 'Forgot Password' : 'পাসওয়ার্ড পুনরুদ্ধার'}
      subtitle={
        language === 'en'
          ? 'Request a single-use password reset link valid for 30 minutes.'
          : '৩০ মিনিট মেয়াদী পাসওয়ার্ড রিসেট লিংকের জন্য অনুরোধ করুন।'
      }
    >
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
          {feedback}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="forgot-email" className="block text-sm font-medium text-[#142B4A]">
            {language === 'en' ? 'Account Email' : 'অ্যাকাউন্ট ইমেইল'}
          </label>
          <input
            id="forgot-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[#142B4A] text-white text-sm font-semibold py-2.5 px-4 cursor-pointer"
        >
          {submitting
            ? language === 'en'
              ? 'Sending...'
              : 'পাঠানো হচ্ছে...'
            : language === 'en'
              ? 'Send Reset Link'
              : 'রিসেট লিংক পাঠান'}
        </button>
        <div className="text-center text-xs">
          <Link to="/login" className="text-[#142B4A] hover:underline">
            {language === 'en' ? 'Back to Sign In' : 'সাইন ইন পেজে ফিরুন'}
          </Link>
        </div>
      </form>
    </AuthCardShell>
  );
}

export function ResetPasswordPage() {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const tokenParam = searchParams.get('token') || '';
  const mode = searchParams.get('mode') === 'invite' ? 'invite' : 'reset';

  const [token, setToken] = useState(tokenParam);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPassword !== confirmPassword) {
      setErrorMsg(language === 'en' ? 'Passwords do not match.' : 'পাসওয়ার্ড মিলছে না।');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.resetPassword(token.trim(), newPassword, mode);
      setDoneMessage(res.message);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title={
        mode === 'invite'
          ? language === 'en'
            ? 'Activate Staff Account'
            : 'স্টাফ অ্যাকাউন্ট সক্রিয় করুন'
          : language === 'en'
            ? 'Set New Password'
            : 'নতুন পাসওয়ার্ড নির্ধারণ করুন'
      }
      subtitle={
        mode === 'invite'
          ? language === 'en'
            ? 'Choose a strong password for your ColorLab Printers staff account.'
            : 'আপনার স্টাফ অ্যাকাউন্টের জন্য শক্তিশালী পাসওয়ার্ড নির্ধারণ করুন।'
          : language === 'en'
            ? 'All prior active sessions will be signed out once reset completes.'
            : 'পাসওয়ার্ড রিসেট হলে পূর্বের সব সেশন স্বয়ংক্রিয়ভাবে লগআউট হবে।'
      }
    >
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {doneMessage ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-3">
          <div>{doneMessage}</div>
          <Link
            to="/login"
            className="inline-block px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold"
          >
            {language === 'en' ? 'Sign In' : 'সাইন ইন করুন'}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {!tokenParam && (
            <div className="space-y-1.5">
              <label htmlFor="reset-token" className="block text-sm font-medium text-[#142B4A]">
                {language === 'en' ? 'Reset Token' : 'রিসেট টোকেন'}
              </label>
              <input
                id="reset-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          )}

          <PasswordField
            id="reset-new-password"
            label={language === 'en' ? 'New Password' : 'নতুন পাসওয়ার্ড'}
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
            showStrength
          />

          <PasswordField
            id="reset-confirm-password"
            label={language === 'en' ? 'Confirm New Password' : 'নতুন পাসওয়ার্ড নিশ্চিত করুন'}
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#142B4A] text-white text-sm font-semibold py-2.5 px-4 cursor-pointer"
          >
            {submitting
              ? language === 'en'
                ? 'Saving...'
                : 'সংরক্ষণ হচ্ছে...'
              : language === 'en'
                ? 'Save Password'
                : 'পাসওয়ার্ড সংরক্ষণ করুন'}
          </button>
        </form>
      )}
    </AuthCardShell>
  );
}

export function AccountStatusPage({
  kind,
}: {
  kind: 'suspended' | 'access-denied' | 'session-expired';
}) {
  const { language } = useLanguage();
  const { logout } = useAuth();

  const copy = {
    suspended: {
      titleEn: 'Account Suspended',
      titleBn: 'অ্যাকাউন্ট স্থগিত করা হয়েছে',
      bodyEn:
        'Your ColorLab Printers account is currently suspended. Please contact our Cumilla office or a Super Admin for assistance.',
      bodyBn:
        'আপনার ColorLab Printers অ্যাকাউন্টটি বর্তমানে স্থগিত রয়েছে। সহায়তার জন্য প্রশাসকের সাথে যোগাযোগ করুন।',
    },
    'access-denied': {
      titleEn: 'Access Denied',
      titleBn: 'প্রবেশাধিকার সংরক্ষিত',
      bodyEn:
        'Your current role does not hold permission to access this module or record.',
      bodyBn:
        'আপনার বর্তমান রোলের এই মডিউল বা তথ্যে প্রবেশের অনুমতি নেই।',
    },
    'session-expired': {
      titleEn: 'Session Expired',
      titleBn: 'সেশনের মেয়াদ শেষ',
      bodyEn:
        'For your security, your session expired due to inactivity or credential update. Please sign in again.',
      bodyBn:
        'নিরাপত্তার স্বার্থে আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার সাইন ইন করুন।',
    },
  }[kind];

  return (
    <div className="max-w-lg mx-auto px-4 py-16">
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
        <div className="flex items-center gap-3 text-[#142B4A]">
          {kind === 'session-expired' ? (
            <Lock className="w-6 h-6 text-[#F28C28]" />
          ) : (
            <ShieldAlert className="w-6 h-6 text-red-600" />
          )}
          <h1 className="text-xl font-bold">
            {language === 'en' ? copy.titleEn : copy.titleBn}
          </h1>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          {language === 'en' ? copy.bodyEn : copy.bodyBn}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to="/login"
            className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-semibold"
          >
            {language === 'en' ? 'Sign In' : 'সাইন ইন'}
          </Link>
          {kind === 'suspended' && (
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-[#142B4A] cursor-pointer"
            >
              {language === 'en' ? 'Clear Session' : 'সেশন পরিষ্কার করুন'}
            </button>
          )}
          <Link
            to="/"
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-[#142B4A]"
          >
            {language === 'en' ? 'Home' : 'হোম'}
          </Link>
        </div>
      </div>
    </div>
  );
}
