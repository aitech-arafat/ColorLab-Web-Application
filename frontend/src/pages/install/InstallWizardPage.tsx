import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  Server,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { VERIFIED_BUSINESS_PROFILE } from '../../config/business';
import { installerApi } from '../../services/installerApi';
import type {
  InstallerCheckItem,
  InstallerCheckpointView,
  InstallerDbTestResult,
  InstallerFinalizeResult,
  InstallerFinalizeSummary,
  InstallerMigrationsOverview,
  InstallerPublicStatus,
  InstallerStepKey,
} from '../../types/installer';

const STEP_META: Array<{
  key: InstallerStepKey;
  titleEn: string;
  titleBn: string;
  shortEn: string;
  shortBn: string;
  icon: typeof KeyRound;
}> = [
  { key: 'authorization', titleEn: 'Welcome & Setup Authorization', titleBn: 'স্বাগতম ও সেটআপ অনুমোদন', shortEn: 'Authorize', shortBn: 'অনুমোদন', icon: KeyRound },
  { key: 'requirements', titleEn: 'Server & Environment Checks', titleBn: 'সার্ভার ও পরিবেশ যাচাই', shortEn: 'Requirements', shortBn: 'প্রয়োজনীয়তা', icon: Server },
  { key: 'database', titleEn: 'MySQL Database Connection', titleBn: 'MySQL ডাটাবেজ সংযোগ', shortEn: 'Database', shortBn: 'ডাটাবেজ', icon: Database },
  { key: 'migrations', titleEn: 'Migrations & Baseline Seeders', titleBn: 'মাইগ্রেশন ও সিডার', shortEn: 'Schema', shortBn: 'স্কিমা', icon: Layers },
  { key: 'business', titleEn: 'Business Profile & Defaults', titleBn: 'ব্যবসায়িক তথ্য ও সেটিংস', shortEn: 'Business', shortBn: 'ব্যবসা', icon: Building2 },
  { key: 'admin', titleEn: 'Initial Super Admin Account', titleBn: 'প্রাথমিক সুপার অ্যাডমিন', shortEn: 'Super Admin', shortBn: 'সুপার অ্যাডমিন', icon: UserPlus },
  { key: 'finalize', titleEn: 'Review, Finalize & Lock', titleBn: 'চূড়ান্ত যাচাই ও লক', shortEn: 'Lock & Finish', shortBn: 'সমাপ্তি', icon: Lock },
];

function checkStatusBadge(status: InstallerCheckItem['status']) {
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5" /> PASS
      </span>
    );
  }
  if (status === 'warn') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
        <AlertTriangle className="w-3.5 h-3.5" /> WARN
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
      <XCircle className="w-3.5 h-3.5" /> FAIL
    </span>
  );
}

function dbReadinessMeta(status: string, isBn: boolean): { label: string; className: string } {
  switch (status) {
    case 'ready':
      return {
        label: isBn ? 'প্রস্তুত' : 'Ready',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'not_configured':
      return {
        label: isBn ? 'কনফিগার হয়নি' : 'Not Configured',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
      };
    case 'not_installed':
      return {
        label: isBn ? 'ইনস্টল হয়নি' : 'Not Installed',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'pending_migrations':
      return {
        label: isBn ? 'মাইগ্রেশন বাকি' : 'Pending Migrations',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'unreachable':
    default:
      return {
        label: isBn ? 'সংযোগ বিচ্ছিন্ন' : 'Unreachable',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
      };
  }
}

export function InstallWizardPage() {
  const { language, setLanguage } = useLanguage();
  const isBn = language === 'bn';

  const [loading, setLoading] = useState(true);
  const [publicStatus, setPublicStatus] = useState<InstallerPublicStatus | null>(null);
  const [checkpoint, setCheckpoint] = useState<InstallerCheckpointView | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [activeStep, setActiveStep] = useState<InstallerStepKey>('authorization');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Step 1
  const [setupKey, setSetupKey] = useState('');
  const [showSetupKey, setShowSetupKey] = useState(false);

  // Step 2
  const [reqChecks, setReqChecks] = useState<InstallerCheckItem[]>([]);
  const [reqPassed, setReqPassed] = useState(false);

  // Step 3
  const [dbHost, setDbHost] = useState('localhost');
  const [dbPort, setDbPort] = useState('3306');
  const [dbName, setDbName] = useState('');
  const [dbUser, setDbUser] = useState('');
  const [dbPassword, setDbPassword] = useState('');
  const [showDbPassword, setShowDbPassword] = useState(false);
  const [appUrl, setAppUrl] = useState(() => (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'));
  const [dbTestResult, setDbTestResult] = useState<InstallerDbTestResult | null>(null);
  const [manualEnvSnippet, setManualEnvSnippet] = useState<string | null>(null);

  // Step 4
  const [migOverview, setMigOverview] = useState<InstallerMigrationsOverview | null>(null);
  const [migLogs, setMigLogs] = useState<string[]>([]);

  // Step 5
  const [businessName, setBusinessName] = useState<string>(VERIFIED_BUSINESS_PROFILE.nameEn);
  const [businessNameBn, setBusinessNameBn] = useState<string>(VERIFIED_BUSINESS_PROFILE.nameBn);
  const [businessAddress, setBusinessAddress] = useState<string>(VERIFIED_BUSINESS_PROFILE.addressEn);
  const [businessPhone, setBusinessPhone] = useState<string>(VERIFIED_BUSINESS_PROFILE.phone);
  const [businessEmail, setBusinessEmail] = useState('');
  const [businessWebsite, setBusinessWebsite] = useState<string>(VERIFIED_BUSINESS_PROFILE.website);
  const [defaultLanguage, setDefaultLanguage] = useState<'en' | 'bn'>('en');
  const [defaultTimezone, setDefaultTimezone] = useState('Asia/Dhaka');
  const [defaultCurrency, setDefaultCurrency] = useState('BDT');

  // Step 6
  const [existingAdmin, setExistingAdmin] = useState<{ exists: boolean; emailMasked: string | null }>({ exists: false, emailMasked: null });
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState<string>(VERIFIED_BUSINESS_PROFILE.phone);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminLanguage, setAdminLanguage] = useState<'en' | 'bn'>('en');

  // Step 7
  const [finalizeSummary, setFinalizeSummary] = useState<InstallerFinalizeSummary | null>(null);
  const [finalizeResult, setFinalizeResult] = useState<InstallerFinalizeResult | null>(null);

  const hydrateStepData = useCallback(async (step: InstallerStepKey) => {
    try {
      if (step === 'requirements') {
        const res = await installerApi.checkRequirements();
        setReqChecks(res.checks);
        setReqPassed(res.allCriticalPassed);
      } else if (step === 'migrations') {
        const res = await installerApi.getMigrationsOverview();
        setMigOverview(res);
      } else if (step === 'admin') {
        const res = await installerApi.getExistingSuperAdmin();
        setExistingAdmin(res);
      } else if (step === 'finalize') {
        const res = await installerApi.getFinalizeSummary();
        setFinalizeSummary(res);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load step data.');
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const status = await installerApi.getStatus();
      setPublicStatus(status);
      if (status.installed) {
        setLoading(false);
        return;
      }
      if (!status.authorized) {
        setAuthorized(false);
        setActiveStep('authorization');
        setLoading(false);
        return;
      }
      // Resume session only when server confirms an active HttpOnly installer cookie
      try {
        const cp = await installerApi.getState();
        setCheckpoint(cp);
        setAuthorized(true);
        if (cp.database) {
          setDbHost(cp.database.host);
          setDbPort(String(cp.database.port));
          setDbName(cp.database.name);
          setDbUser(cp.database.user);
        }
        if (cp.business) {
          setBusinessName(cp.business.businessName);
          setBusinessNameBn(cp.business.businessNameBn);
          setBusinessAddress(cp.business.businessAddress);
          setBusinessPhone(cp.business.businessPhone);
          setBusinessEmail(cp.business.businessEmail);
          setBusinessWebsite(cp.business.businessWebsite);
          setDefaultLanguage(cp.business.defaultLanguage);
          setDefaultTimezone(cp.business.defaultTimezone);
          setDefaultCurrency(cp.business.defaultCurrency);
        }
        setActiveStep(cp.currentStep);
        await hydrateStepData(cp.currentStep);
      } catch {
        setAuthorized(false);
        setActiveStep('authorization');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach installer API.');
    } finally {
      setLoading(false);
    }
  }, [hydrateStepData]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const completedSteps = new Set(checkpoint?.completedSteps ?? []);

  const goToStep = async (step: InstallerStepKey) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setActiveStep(step);
    await hydrateStepData(step);
  };

  // Step handlers
  const handleAuthorize = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await installerApi.authorize(setupKey);
      setSetupKey('');
      setAuthorized(true);
      setCheckpoint(res.checkpoint);
      const nextStep = res.checkpoint.currentStep || 'requirements';
      setActiveStep(nextStep);
      await hydrateStepData(nextStep);
      setNoticeMsg(isBn ? 'সেটআপ অনুমোদন সফল হয়েছে।' : 'Setup authorization verified.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authorization failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRequirements = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await installerApi.confirmRequirements();
      setReqChecks(res.checks);
      setReqPassed(res.allCriticalPassed);
      setCheckpoint(res.checkpoint);
      await goToStep('database');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Server requirements check failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestDb = async () => {
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    setDbTestResult(null);
    try {
      const res = await installerApi.testDatabase({
        host: dbHost,
        port: Number(dbPort) || 3306,
        name: dbName,
        user: dbUser,
        password: dbPassword,
        appUrl: appUrl || undefined,
      });
      setDbTestResult(res);
      setNoticeMsg(
        isBn
          ? `MySQL সংযোগ সফল হয়েছে (${res.latencyMs}ms)।`
          : `Connected to MySQL ${res.serverVersion} (${res.latencyMs}ms).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'MySQL connection test failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfigureDb = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await installerApi.configureDatabase({
        host: dbHost,
        port: Number(dbPort) || 3306,
        name: dbName,
        user: dbUser,
        password: dbPassword,
        appUrl: appUrl || undefined,
      });
      setDbTestResult(res.testResult);
      setManualEnvSnippet(res.manualEnvSnippet);
      setCheckpoint(res.checkpoint);
      setDbPassword('');
      await goToStep('migrations');
      setNoticeMsg(
        res.envPersisted
          ? isBn
            ? 'ডাটাবেজ কনফিগারেশন নিরাপদে সংরক্ষিত হয়েছে।'
            : 'Database verified and saved securely to .env (mode 0600).'
          : isBn
            ? 'ডাটাবেজ যাচাই সম্পন্ন; নিচের .env তথ্যগুলো cPanel-এ সংরক্ষণ করুন।'
            : 'Database verified; filesystem is read-only — copy the manual .env snippet below.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save database configuration.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunMigrations = async () => {
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await installerApi.runMigrationsAndSeeds(false);
      setMigOverview({ migrations: res.status, seedFilesCount: publicStatus?.seedFilesCount ?? 0 });
      setMigLogs([...res.migrations.logs, ...res.seeds.logs]);
      setCheckpoint(res.checkpoint);
      setNoticeMsg(
        isBn
          ? 'সব মাইগ্রেশন ও বেসলাইন সিডার সফলভাবে সম্পন্ন হয়েছে।'
          : `Schema ready: ${res.status.appliedCount} migrations applied, ${res.seeds.applied.length + res.seeds.updated.length + res.seeds.skipped.length} seeds processed.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Migrations or seeders failed.');
      const refresh = await installerApi.getMigrationsOverview().catch(() => null);
      if (refresh) setMigOverview(refresh);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await installerApi.saveBusiness({
        businessName,
        businessNameBn,
        businessAddress,
        businessPhone,
        businessEmail,
        businessWebsite,
        defaultLanguage,
        defaultTimezone,
        defaultCurrency,
      });
      setCheckpoint(res.checkpoint);
      await goToStep('admin');
      setNoticeMsg(isBn ? 'ব্যবসায়িক তথ্য সংরক্ষিত হয়েছে।' : 'Business profile saved to MySQL.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save business settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent, useExisting = false) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await installerApi.createSuperAdmin({
        fullName: useExisting ? 'Administrator' : adminFullName,
        email: useExisting ? 'existing@placeholder.local' : adminEmail,
        phone: useExisting ? businessPhone : adminPhone,
        password: useExisting ? '' : adminPassword,
        confirmPassword: useExisting ? '' : adminConfirmPassword,
        preferredLanguage: adminLanguage,
        useExisting,
      });
      setAdminPassword('');
      setAdminConfirmPassword('');
      setCheckpoint(res.checkpoint);
      await goToStep('finalize');
      setNoticeMsg(
        res.reusedExisting
          ? isBn
            ? `বিদ্যমান সুপার অ্যাডমিন (${res.emailMasked}) সংযুক্ত করা হয়েছে।`
            : `Verified existing Super Admin account (${res.emailMasked}).`
          : isBn
            ? `সুপার অ্যাডমিন অ্যাকাউন্ট (${res.emailMasked}) তৈরি হয়েছে।`
            : `Super Admin account (${res.emailMasked}) created.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create Super Admin account.');
    } finally {
      setBusy(false);
    }
  };

  const handleFinalize = async () => {
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await installerApi.finalize();
      setFinalizeResult(res);
      setPublicStatus((prev) =>
        prev
          ? { ...prev, installed: true, lockReason: 'both', currentStep: 'finalize' }
          : null,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to finalize installation.');
    } finally {
      setBusy(false);
    }
  };

  const activeMeta = STEP_META.find((s) => s.key === activeStep) ?? STEP_META[0];
  const activeIdx = STEP_META.findIndex((s) => s.key === activeStep);

  // Permanently Locked / Completed View
  if (!loading && (publicStatus?.installed || finalizeResult)) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] text-[#142B4A] flex flex-col">
        <header className="bg-[#142B4A] text-white px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold">
            <Printer className="w-5 h-5 text-[#F28C28]" />
            <span>{isBn ? 'কালারল্যাব প্রিন্টার্স' : 'ColorLab Printers'}</span>
          </div>
          <button
            type="button"
            onClick={() => setLanguage(isBn ? 'en' : 'bn')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
            {isBn ? 'EN' : 'বাংলা'}
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold text-[#142B4A]">
              {isBn
                ? 'ইনস্টলেশন সম্পন্ন ও স্থায়ীভাবে লক করা হয়েছে'
                : 'Installation Complete & Permanently Locked'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isBn
                ? 'কালারল্যাব প্রিন্টার্স ইতিমধ্যে ইনস্টল করা হয়েছে এবং নিরাপত্তার স্বার্থে ব্রাউজার ইনস্টলার স্থায়ীভাবে বন্ধ রয়েছে। অ্যাডমিন ইআরপি বা ওয়েবসাইটে প্রবেশ করতে নিচের বাটন ব্যবহার করুন।'
                : 'ColorLab Printers is already installed and this setup wizard is permanently locked for security. Use the links below to sign in to Admin ERP or open the storefront.'}
            </p>
            {finalizeResult ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left text-xs space-y-1.5 text-slate-700">
                <div><span className="font-semibold">Installation ID:</span> <span className="font-mono">{finalizeResult.installationUuid}</span></div>
                <div><span className="font-semibold">Migrations Applied:</span> {finalizeResult.migrationCount}</div>
                <div><span className="font-semibold">Seeders Processed:</span> {finalizeResult.seedCount}</div>
                <div><span className="font-semibold">Super Admin:</span> {finalizeResult.superAdminEmailMasked}</div>
                <div><span className="font-semibold">Locked At:</span> {new Date(finalizeResult.installedAt).toLocaleString()}</div>
              </div>
            ) : null}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/login"
                className="px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3A5F] text-white text-sm font-semibold"
              >
                {isBn ? 'অ্যাডমিন সাইন ইন' : 'Sign In to Admin ERP'}
              </Link>
              <Link
                to="/"
                className="px-5 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-[#142B4A] text-sm font-semibold"
              >
                {isBn ? 'ওয়েবসাইট দেখুন' : 'Open Storefront'}
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#142B4A] flex flex-col">
      {/* Top Bar */}
      <header className="bg-[#142B4A] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F28C28] flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-base truncate">
                {isBn ? 'কালারল্যাব প্রিন্টার্স — ইনস্টলেশন উইজার্ড' : 'ColorLab Printers — Setup Wizard'}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {isBn ? 'নিরাপদ ৭-ধাপের ব্রাউজার ইনস্টলার' : 'Secure 7-Step Browser Installer'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(isBn ? 'en' : 'bn')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>{isBn ? 'English' : 'বাংলা'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-3 text-sm text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-[#F28C28]" />
            <span>{isBn ? 'ইনস্টলারের অবস্থা যাচাই করা হচ্ছে...' : 'Checking installation status...'}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Step Sidebar */}
            <aside className="order-2 lg:order-1 lg:col-span-4 space-y-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-100">
                  {isBn ? 'ইনস্টলেশন ধাপসমূহ' : 'Installation Progress'} ({completedSteps.size}/7)
                </div>
                <ol className="space-y-1.5">
                  {STEP_META.map((step, index) => {
                    const Icon = step.icon;
                    const done = completedSteps.has(step.key);
                    const isCurrent = activeStep === step.key;
                    const canJump =
                      authorized &&
                      (done ||
                        index === 0 ||
                        STEP_META.slice(0, index).every((prev) => completedSteps.has(prev.key)));
                    return (
                      <li key={step.key}>
                        <button
                          type="button"
                          disabled={!canJump}
                          onClick={() => void goToStep(step.key)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-xs transition-colors ${
                            isCurrent
                              ? 'bg-[#142B4A] text-white font-semibold'
                              : done
                                ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                                : canJump
                                  ? 'hover:bg-slate-50 text-slate-700 cursor-pointer'
                                  : 'text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold ${
                              isCurrent
                                ? 'bg-[#F28C28] text-white'
                                : done
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {done ? '✓' : index + 1}
                          </span>
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{isBn ? step.shortBn : step.shortEn}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>

              {publicStatus ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs text-slate-600 space-y-1.5">
                  <div className="font-semibold text-[#142B4A]">
                    {isBn ? 'ডাটাবেজ ও স্কিমা তথ্য' : 'Deployment Package'}
                  </div>
                  <div className="flex justify-between">
                    <span>{isBn ? 'মাইগ্রেশন ফাইল' : 'SQL Migrations'}</span>
                    <span className="font-semibold tabular-nums">{publicStatus.migrationFilesCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{isBn ? 'বেসলাইন সিডার' : 'Baseline Seeders'}</span>
                    <span className="font-semibold tabular-nums">{publicStatus.seedFilesCount}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>{isBn ? 'বর্তমান DB অবস্থা' : 'DB Status'}</span>
                    {(() => {
                      const meta = dbReadinessMeta(publicStatus.databaseReadiness, isBn);
                      return (
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.className}`}>
                          {meta.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              ) : null}
            </aside>

            {/* Step Content */}
            <section className="order-1 lg:order-2 lg:col-span-8">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-6">
                <div className="border-b border-slate-100 pb-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#F28C28]">
                    {isBn ? `ধাপ ${activeIdx + 1} / 7` : `Step ${activeIdx + 1} of 7`}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold text-[#142B4A] mt-1">
                    {isBn ? activeMeta.titleBn : activeMeta.titleEn}
                  </h1>
                </div>

                {errorMsg ? (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs sm:text-sm text-rose-800 flex items-start gap-2.5">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{errorMsg}</span>
                  </div>
                ) : null}

                {noticeMsg ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs sm:text-sm text-emerald-800 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{noticeMsg}</span>
                  </div>
                ) : null}

                {/* STEP 1: AUTHORIZATION */}
                {activeStep === 'authorization' ? (
                  <form onSubmit={(e) => void handleAuthorize(e)} className="space-y-5">
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {isBn
                        ? 'নিরাপদ ইনস্টলেশন শুরু করতে আপনার সার্ভার এনভায়রনমেন্টে সেট করা INSTALL_SETUP_SECRET কী প্রদান করুন। এটি ছাড়া কেউ ব্রাউজার থেকে ইনস্টলার চালাতে পারবে না।'
                        : 'Enter the server-side INSTALL_SETUP_SECRET configured in your hosting environment (.env or cPanel Node.js env vars) to unlock this setup wizard.'}
                    </p>

                    {!publicStatus?.setupSecretConfigured ? (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-2">
                        <div className="font-bold flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4" />
                          {isBn ? 'INSTALL_SETUP_SECRET কনফিগার করা হয়নি' : 'INSTALL_SETUP_SECRET Is Not Configured'}
                        </div>
                        <p>
                          {isBn
                            ? 'প্রথমে আপনার .env বা cPanel পরিবেশে কমপক্ষে ১৬ অক্ষরের INSTALL_SETUP_SECRET যোগ করে সার্ভার রিস্টার্ট করুন।'
                            : 'Add an INSTALL_SETUP_SECRET (minimum 16 characters) in your .env or cPanel environment settings and restart the server to authorize browser setup.'}
                        </p>
                      </div>
                    ) : null}

                    <div className="space-y-1.5">
                      <label htmlFor="setupKey" className="block text-xs font-semibold text-[#142B4A]">
                        {isBn ? 'ইনস্টলেশন অনুমোদন কী (Setup Secret)' : 'Setup Authorization Key'}
                      </label>
                      <div className="relative">
                        <input
                          id="setupKey"
                          type={showSetupKey ? 'text' : 'password'}
                          required
                          autoComplete="off"
                          value={setupKey}
                          onChange={(e) => setSetupKey(e.target.value)}
                          placeholder={isBn ? 'INSTALL_SETUP_SECRET লিখুন' : 'Enter INSTALL_SETUP_SECRET'}
                          className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 text-sm focus:border-[#142B4A] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSetupKey((p) => !p)}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-[#142B4A] cursor-pointer"
                          aria-label="Toggle setup key visibility"
                        >
                          {showSetupKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <Link to="/" className="text-xs text-slate-500 hover:text-[#142B4A]">
                        {isBn ? '← মূল ওয়েবসাইটে ফিরুন' : '← Back to Storefront'}
                      </Link>
                      <button
                        type="submit"
                        disabled={busy || !setupKey.trim() || !publicStatus?.setupSecretConfigured}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#e07b18] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                        <span>{isBn ? 'অনুমোদন যাচাই ও শুরু করুন' : 'Authorize & Continue'}</span>
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* STEP 2: REQUIREMENTS */}
                {activeStep === 'requirements' ? (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm text-slate-600">
                        {isBn
                          ? 'ডাটাবেজ সংযোগের আগে সার্ভার রানটাইম, ফাইল পারমিশন এবং SQL প্যাকেজ যাচাই করা হচ্ছে।'
                          : 'Live verification of Node.js runtime, writable storage directories, and migration/seed bundles.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => void hydrateStepData('requirements')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 shrink-0 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{isBn ? 'পুনরায় যাচাই' : 'Re-check'}</span>
                      </button>
                    </div>

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {reqChecks.map((check) => (
                        <div key={check.key} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#142B4A]">
                              {isBn ? check.labelBn : check.labelEn}
                              {check.critical ? <span className="text-rose-500 ml-1">*</span> : null}
                            </div>
                            <div className="text-xs text-slate-500">{check.detail}</div>
                          </div>
                          {checkStatusBadge(check.status)}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => void goToStep('authorization')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>{isBn ? 'পূর্ববর্তী' : 'Back'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy || !reqPassed}
                        onClick={() => void handleConfirmRequirements()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3A5F] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        <span>{isBn ? 'পরবর্তী: ডাটাবেজ' : 'Continue to Database'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* STEP 3: DATABASE */}
                {activeStep === 'database' ? (
                  <form onSubmit={(e) => void handleConfigureDb(e)} className="space-y-4">
                    <p className="text-sm text-slate-600">
                      {isBn
                        ? 'আপনার খালি MySQL InnoDB (utf8mb4) ডাটাবেজের তথ্য দিন। সংরক্ষণ করার আগে সরাসরি লাইভ সংযোগ পরীক্ষা করা হবে।'
                        : 'Enter your empty MySQL InnoDB (utf8mb4) database credentials. A live connection test runs before anything is saved.'}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs font-semibold">DB_HOST</label>
                        <input
                          required
                          value={dbHost}
                          onChange={(e) => setDbHost(e.target.value)}
                          placeholder="localhost"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">DB_PORT</label>
                        <input
                          required
                          type="number"
                          min={1}
                          max={65535}
                          value={dbPort}
                          onChange={(e) => setDbPort(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">DB_NAME</label>
                        <input
                          required
                          value={dbName}
                          onChange={(e) => setDbName(e.target.value)}
                          placeholder="colorlab_printers"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">DB_USER</label>
                        <input
                          required
                          value={dbUser}
                          onChange={(e) => setDbUser(e.target.value)}
                          placeholder="cpanel_dbuser"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">DB_PASSWORD</label>
                        <div className="relative">
                          <input
                            type={showDbPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={dbPassword}
                            onChange={(e) => setDbPassword(e.target.value)}
                            className="w-full px-3 py-2 pr-9 rounded-lg border border-slate-300 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => setShowDbPassword((p) => !p)}
                            className="absolute right-2.5 top-2.5 text-slate-400 cursor-pointer"
                            aria-label="Toggle database password"
                          >
                            {showDbPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">APP_URL</label>
                        <input
                          type="url"
                          value={appUrl}
                          onChange={(e) => setAppUrl(e.target.value)}
                          placeholder="https://colorlabprinters.com"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                    </div>

                    {dbTestResult ? (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <div><span className="text-slate-500">Server:</span> <strong>{dbTestResult.serverVersion}</strong></div>
                        <div><span className="text-slate-500">Charset:</span> <strong>{dbTestResult.charset}</strong></div>
                        <div><span className="text-slate-500">InnoDB:</span> <strong>{dbTestResult.innoDbAvailable ? 'Yes' : 'No'}</strong></div>
                        <div><span className="text-slate-500">Tables:</span> <strong>{dbTestResult.existingTableCount}</strong></div>
                        <div><span className="text-slate-500">Latency:</span> <strong>{dbTestResult.latencyMs}ms</strong></div>
                        <div><span className="text-slate-500">Installed:</span> <strong>{dbTestResult.alreadyInstalledInDb ? 'Yes' : 'No'}</strong></div>
                      </div>
                    ) : null}

                    {manualEnvSnippet ? (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-xs">
                        <div className="font-bold text-amber-900">Manual .env Configuration</div>
                        <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 overflow-x-auto text-[11px]">{manualEnvSnippet}</pre>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        disabled={busy || !dbHost || !dbName || !dbUser}
                        onClick={() => void handleTestDb()}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#142B4A] text-[#142B4A] hover:bg-slate-50 text-sm font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                        <span>{isBn ? 'সংযোগ পরীক্ষা করুন' : 'Test Connection'}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={busy || !dbHost || !dbName || !dbUser}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3A5F] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        <span>{isBn ? 'সংরক্ষণ ও পরবর্তী' : 'Verify, Save & Continue'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* STEP 4: MIGRATIONS & SEEDERS */}
                {activeStep === 'migrations' ? (
                  <div className="space-y-5">
                    <p className="text-sm text-slate-600">
                      {isBn
                        ? 'সব সংস্করণযুক্ত SQL মাইগ্রেশন এবং বেসলাইন সিডার (১১ রোল, পারমিশন, ৮ ক্যাটাগরি ও স্ট্যাটাস) নিরাপদে চালান। মাঝপথে বন্ধ হলে পুনরায় চালিয়ে শেষ করা যাবে।'
                        : 'Apply all versioned SQL migrations and repeat-safe baseline seeders (11 roles, permissions, 8 categories, workflows). Interrupted runs can safely resume.'}
                    </p>

                    {migOverview ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                        <div className="rounded-xl border border-slate-200 p-3">
                          <div className="text-xs text-slate-500">Total</div>
                          <div className="text-xl font-bold tabular-nums">{migOverview.migrations.totalFiles}</div>
                        </div>
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                          <div className="text-xs text-emerald-700">Applied</div>
                          <div className="text-xl font-bold text-emerald-800 tabular-nums">{migOverview.migrations.appliedCount}</div>
                        </div>
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                          <div className="text-xs text-amber-700">Pending</div>
                          <div className="text-xl font-bold text-amber-800 tabular-nums">{migOverview.migrations.pendingCount}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 p-3">
                          <div className="text-xs text-slate-500">Seed Files</div>
                          <div className="text-xl font-bold tabular-nums">{migOverview.seedFilesCount}</div>
                        </div>
                      </div>
                    ) : null}

                    {migLogs.length > 0 ? (
                      <pre className="bg-slate-900 text-slate-100 rounded-xl p-4 text-[11px] max-h-60 overflow-y-auto whitespace-pre-wrap">{migLogs.join('\n')}</pre>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRunMigrations()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#e07b18] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                        <span>{isBn ? 'মাইগ্রেশন ও সিডার চালান' : 'Run / Resume Migrations & Seeds'}</span>
                      </button>

                      {completedSteps.has('migrations') ? (
                        <button
                          type="button"
                          onClick={() => void goToStep('business')}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142B4A] text-white text-sm font-semibold cursor-pointer"
                        >
                          <span>{isBn ? 'পরবর্তী: ব্যবসা তথ্য' : 'Continue to Business Setup'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* STEP 5: BUSINESS */}
                {activeStep === 'business' ? (
                  <form onSubmit={(e) => void handleSaveBusiness(e)} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Business Name (EN)</label>
                        <input required value={businessName} onChange={(e) => setBusinessName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Business Name (বাংলা)</label>
                        <input required value={businessNameBn} onChange={(e) => setBusinessNameBn(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold">Address</label>
                      <input required value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Phone</label>
                        <input required value={businessPhone} onChange={(e) => setBusinessPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Email (Optional)</label>
                        <input type="email" value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Website</label>
                        <input type="url" value={businessWebsite} onChange={(e) => setBusinessWebsite(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Default Language</label>
                        <select value={defaultLanguage} onChange={(e) => setDefaultLanguage(e.target.value as 'en' | 'bn')} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                          <option value="en">English</option>
                          <option value="bn">বাংলা</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Timezone</label>
                        <input required value={defaultTimezone} onChange={(e) => setDefaultTimezone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Currency (ISO)</label>
                        <input required value={defaultCurrency} onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())} maxLength={3} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3A5F] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        <span>{isBn ? 'সংরক্ষণ ও সুপার অ্যাডমিন' : 'Save & Continue'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* STEP 6: SUPER ADMIN */}
                {activeStep === 'admin' ? (
                  existingAdmin.exists ? (
                    <div className="space-y-5">
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 space-y-1">
                        <div className="font-bold">
                          {isBn ? 'বিদ্যমান সুপার অ্যাডমিন পাওয়া গেছে' : 'Existing Super Admin Detected'}
                        </div>
                        <p className="text-xs">
                          {isBn
                            ? `অ্যাকাউন্ট (${existingAdmin.emailMasked}) ইতিমধ্যে তৈরি রয়েছে। ডুপ্লিকেট এড়াতে এটি ব্যবহার করে পরবর্তী ধাপে যান।`
                            : `Account (${existingAdmin.emailMasked}) already exists in this database. Continue without creating duplicate admins or resetting its password.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => void handleCreateAdmin(e, true)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142B4A] text-white text-sm font-semibold cursor-pointer"
                      >
                        <span>{isBn ? 'বিদ্যমান অ্যাডমিন ব্যবহার করে এগিয়ে যান' : 'Keep Existing Admin & Continue'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleCreateAdmin(e, false)} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold">Full Name</label>
                          <input required value={adminFullName} onChange={(e) => setAdminFullName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-semibold">Email Address</label>
                          <input required type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold">Phone Number</label>
                          <input required value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-semibold">Preferred Language</label>
                          <select value={adminLanguage} onChange={(e) => setAdminLanguage(e.target.value as 'en' | 'bn')} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                            <option value="en">English</option>
                            <option value="bn">বাংলা</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold">Password</label>
                          <div className="relative">
                            <input required type={showAdminPassword ? 'text' : 'password'} autoComplete="new-password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="w-full px-3 py-2 pr-9 rounded-lg border border-slate-300 text-sm" />
                            <button type="button" onClick={() => setShowAdminPassword((p) => !p)} className="absolute right-2.5 top-2.5 text-slate-400 cursor-pointer" aria-label="Toggle admin password">
                              {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-semibold">Confirm Password</label>
                          <input required type={showAdminPassword ? 'text' : 'password'} autoComplete="new-password" value={adminConfirmPassword} onChange={(e) => setAdminConfirmPassword(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                        </div>
                      </div>

                      <p className="text-xs text-slate-500">
                        Use at least 8 characters with uppercase, lowercase, number, and symbol. Never include your name or email.
                      </p>

                      <div className="flex justify-end pt-2">
                        <button
                          type="submit"
                          disabled={busy}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3A5F] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                        >
                          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                          <span>{isBn ? 'সুপার অ্যাডমিন তৈরি করুন' : 'Create Super Admin'}</span>
                        </button>
                      </div>
                    </form>
                  )
                ) : null}

                {/* STEP 7: FINALIZE & LOCK */}
                {activeStep === 'finalize' ? (
                  <div className="space-y-5">
                    <p className="text-sm text-slate-600">
                      {isBn
                        ? 'সব শর্ত যাচাই করে নিচের বাটনে ক্লিক করলে ইনস্টলেশন সম্পন্ন হবে এবং এই উইজার্ড স্থায়ীভাবে লক হয়ে যাবে।'
                        : 'Once all checks pass, finalizing writes installation metadata to MySQL and creates an immutable lock file so this wizard cannot be re-run.'}
                    </p>

                    {finalizeSummary ? (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {finalizeSummary.checks.map((c) => (
                          <div key={c.key} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-[#142B4A]">{isBn ? c.labelBn : c.labelEn}</div>
                              <div className="text-xs text-slate-500">{c.detail}</div>
                            </div>
                            {checkStatusBadge(c.status)}
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => void hydrateStepData('finalize')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>{isBn ? 'পুনরায় যাচাই' : 'Re-verify'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy || !finalizeSummary?.allCriticalPassed}
                        onClick={() => void handleFinalize()}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                        <span>{isBn ? 'চূড়ান্ত করুন ও স্থায়ীভাবে লক করুন' : 'Complete & Permanently Lock'}</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
