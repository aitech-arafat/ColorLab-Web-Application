import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveAdminUrl } from '../../../applications/shared/adminPath';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Info,
  Lock,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Smartphone,
  Tablet,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import {
  themesApi,
  type ThemeDetailResponse,
  type ThemeHealthReport,
  type ThemeHistoryRecord,
  type ThemeListItem,
  type ThemePackageValidationReport,
  type ThemePreviewSessionResponse,
  type ThemeSettingsResponse,
  type ThemeSummaryCounts,
} from '../../../services/themesApi';

type TabKey = 'themes' | 'add' | 'customize' | 'health' | 'activity';
type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

const SECTION_LABELS: Record<string, { en: string; bn: string }> = {
  identity: { en: 'Site Identity & Bar', bn: 'সাইট আইডেন্টিটি ও বার' },
  colors: { en: 'Colors & Brand Tokens', bn: 'রঙ ও ব্র্যান্ড টোকেন' },
  typography: { en: 'Typography', bn: 'টাইপোগ্রাফি' },
  layout: { en: 'Layout Width & Spacing', bn: 'লেআউট ও স্পেসিং' },
  header: { en: 'Header', bn: 'হেডার' },
  footer: { en: 'Footer', bn: 'ফুটার' },
  cards: { en: 'Product & Content Cards', bn: 'পণ্য ও কন্টেন্ট কার্ড' },
  buttons: { en: 'Buttons', bn: 'বাটন' },
  spacing: { en: 'Grid Spacing', bn: 'গ্রিড স্পেসিং' },
  custom_css: { en: 'Additional CSS (Scoped)', bn: 'অতিরিক্ত সিএসএস' },
};

const CLASSIFICATION_BADGES: Record<string, { en: string; bn: string; cls: string }> = {
  protected_fallback: {
    en: 'Protected Fallback',
    bn: 'সুরক্ষিত ফলব্যাক',
    cls: 'bg-[#142B4A] text-white',
  },
  parent: { en: 'Parent Theme', bn: 'প্যারেন্ট থিম', cls: 'bg-blue-100 text-blue-900' },
  child: { en: 'Child Theme', bn: 'চাইল্ড থিম', cls: 'bg-amber-100 text-amber-900' },
  standard: { en: 'Standard Theme', bn: 'স্ট্যান্ডার্ড থিম', cls: 'bg-slate-100 text-slate-700' },
  external_package: {
    en: 'External Package',
    bn: 'এক্সটার্নাল প্যাকেজ',
    cls: 'bg-emerald-100 text-emerald-900',
  },
};

export function AppearanceManagerView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [tab, setTab] = useState<TabKey>('themes');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [themes, setThemes] = useState<ThemeListItem[]>([]);
  const [summary, setSummary] = useState<ThemeSummaryCounts | null>(null);
  const [packagePolicy, setPackagePolicy] = useState<{
    maxPackageBytes: number;
    requireSignature: boolean;
    trustedKeysConfigured: boolean;
    previewTtlMinutes: number;
  } | null>(null);

  // Details Drawer
  const [detail, setDetail] = useState<ThemeDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Customizer State
  const [customizerThemeId, setCustomizerThemeId] = useState<string>('colorlab-classic');
  const [settingsState, setSettingsState] = useState<ThemeSettingsResponse | null>(null);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>('desktop');
  const [previewSession, setPreviewSession] = useState<ThemePreviewSessionResponse | null>(null);
  const [previewFrameKey, setPreviewFrameKey] = useState(1);

  // Upload / Validate State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationReport, setValidationReport] = useState<ThemePackageValidationReport | null>(null);
  const [uploading, setUploading] = useState(false);

  // Health & Activity
  const [healthData, setHealthData] = useState<{
    overallStatus: string;
    checkedAt: string;
    summary: { healthy: number; warning: number; unhealthy: number };
    themes: ThemeHealthReport[];
  } | null>(null);
  const [history, setHistory] = useState<ThemeHistoryRecord[]>([]);

  const loadThemes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await themesApi.listThemes();
      setThemes(res.themes);
      setSummary(res.summary);
      setPackagePolicy(res.packagePolicy);
      if (res.activeThemeId && !themes.length) {
        setCustomizerThemeId(res.activeThemeId);
      }
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : isBn ? 'থিম তালিকা লোড করা যায়নি।' : 'Failed to load themes.',
      });
    } finally {
      setLoading(false);
    }
  }, [isBn, themes.length]);

  useEffect(() => {
    void loadThemes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadCustomizer = useCallback(async (themeId: string) => {
    try {
      const res = await themesApi.getSettings(themeId);
      setSettingsState(res);
      const initial: Record<string, unknown> = {};
      for (const item of res.settings) {
        initial[item.key] = item.effectiveValue;
      }
      setFormValues(initial);
      setIsDirty(false);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to load theme settings.',
      });
    }
  }, []);

  useEffect(() => {
    if (tab === 'customize' && customizerThemeId) {
      void loadCustomizer(customizerThemeId);
    }
    if (tab === 'health') {
      themesApi
        .getAllHealth()
        .then(setHealthData)
        .catch(() => undefined);
    }
    if (tab === 'activity') {
      themesApi
        .getHistory(undefined, 60)
        .then((res) => setHistory(res.history))
        .catch(() => undefined);
    }
  }, [tab, customizerThemeId, loadCustomizer]);

  // Warn user before leaving with unsaved Customizer edits
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const groupedSettings = useMemo(() => {
    const groups = new Map<string, ThemeSettingsResponse['settings']>();
    for (const item of settingsState?.settings ?? []) {
      const existing = groups.get(item.section) ?? [];
      existing.push(item);
      groups.set(item.section, existing);
    }
    return Array.from(groups.entries());
  }, [settingsState]);

  const openDetails = async (themeId: string) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const data = await themesApi.getDetail(themeId);
      setDetail(data);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to load theme details.',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleInstallDiscovered = async (themeId: string) => {
    setBusyId(themeId);
    setBanner(null);
    try {
      await themesApi.installDiscovered(themeId);
      setBanner({
        kind: 'success',
        text: isBn ? 'থিম সফলভাবে ইনস্টল হয়েছে (নিষ্ক্রিয় অবস্থায়)।' : 'Theme installed in standby state.',
      });
      await loadThemes();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Install failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleActivate = async (themeId: string) => {
    setBusyId(themeId);
    setBanner(null);
    try {
      await themesApi.activate(themeId);
      setBanner({
        kind: 'success',
        text: isBn
          ? 'স্টোরফ্রন্ট থিম সফলভাবে পরিবর্তন হয়েছে।'
          : `Active storefront theme switched to "${themeId}".`,
      });
      await loadThemes();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Activation failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleUninstall = async (themeId: string) => {
    setBusyId(themeId);
    setBanner(null);
    try {
      await themesApi.uninstall(themeId);
      setBanner({
        kind: 'success',
        text: isBn
          ? 'থিম আনইনস্টল করা হয়েছে। কাস্টমাইজেশন সংরক্ষিত রয়েছে।'
          : 'Theme uninstalled safely. Saved customizations remain retained.',
      });
      await loadThemes();
      if (detail?.themeId === themeId) setDetail(null);
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Uninstall failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenPreview = async (themeId: string, useDraft = true) => {
    setBusyId(themeId);
    setBanner(null);
    try {
      const session = await themesApi.createPreview(themeId, useDraft);
      setPreviewSession(session);
      setCustomizerThemeId(themeId);
      setPreviewFrameKey((k) => k + 1);
      setTab('customize');
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to create preview session.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDraft = async () => {
    setBusyId('customizer');
    setBanner(null);
    try {
      const updated = await themesApi.saveDraft(customizerThemeId, formValues);
      setSettingsState(updated);
      setIsDirty(false);
      const session = await themesApi.createPreview(customizerThemeId, true);
      setPreviewSession(session);
      setPreviewFrameKey((k) => k + 1);
      setBanner({
        kind: 'success',
        text: isBn ? 'ড্রাফট সংরক্ষিত হয়েছে এবং লাইভ প্রিভিউ আপডেট হয়েছে।' : 'Draft saved and preview refreshed.',
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to save draft.' });
    } finally {
      setBusyId(null);
    }
  };

  const handlePublish = async () => {
    setBusyId('customizer');
    setBanner(null);
    try {
      const updated = await themesApi.publishSettings(customizerThemeId, formValues);
      setSettingsState(updated);
      setIsDirty(false);
      setPreviewFrameKey((k) => k + 1);
      setBanner({
        kind: 'success',
        text: isBn
          ? `সেটিংস লাইভ প্রকাশিত হয়েছে (v${updated.settingsVersion})।`
          : `Published live settings v${updated.settingsVersion}.`,
      });
      await loadThemes();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Publish failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDiscardDraft = async () => {
    setBusyId('customizer');
    try {
      await themesApi.discardDraft(customizerThemeId);
      await loadCustomizer(customizerThemeId);
      setPreviewFrameKey((k) => k + 1);
      setBanner({
        kind: 'success',
        text: isBn ? 'অপ্রকাশিত ড্রাফট বাতিল করা হয়েছে।' : 'Unpublished draft discarded.',
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Discard failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleResetDefaults = async () => {
    setBusyId('customizer');
    try {
      await themesApi.resetSettings(customizerThemeId);
      await loadCustomizer(customizerThemeId);
      setPreviewFrameKey((k) => k + 1);
      setBanner({
        kind: 'success',
        text: isBn ? 'থিম সেটিংস ডিফল্টে রিসেট করা হয়েছে।' : 'Theme settings reset to defaults.',
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Reset failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleValidateZip = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setValidationReport(null);
    setBanner(null);
    try {
      const report = await themesApi.validatePackage(selectedFile);
      setValidationReport(report);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Package validation failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleInstallStaged = async (stagingId: string) => {
    setUploading(true);
    setBanner(null);
    try {
      await themesApi.installStaged(stagingId, false);
      setValidationReport(null);
      setSelectedFile(null);
      setBanner({
        kind: 'success',
        text: isBn ? 'থিম প্যাকেজ নিরাপদভাবে ইনস্টল হয়েছে (নিষ্ক্রিয়)।' : 'Theme package installed in standby state.',
      });
      setTab('themes');
      await loadThemes();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Installation failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const iframeWidthClass =
    previewViewport === 'mobile'
      ? 'w-[390px]'
      : previewViewport === 'tablet'
        ? 'w-[768px]'
        : 'w-full';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#142B4A] flex items-center gap-2.5">
            <Palette className="w-6 h-6 text-[#F28C28]" />
            <span>{isBn ? 'অ্যাপিয়ারেন্স ও থিম ম্যানেজার' : 'Appearance & Themes'}</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isBn
              ? 'স্টোরফ্রন্টের থিম, ডিজাইন টোকেন, কাস্টমাইজার এবং নিরাপদ লাইভ প্রিভিউ পরিচালনা করুন।'
              : 'Manage storefront themes, design tokens, Customizer drafts, and secure live previews.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={resolveAdminUrl('/updates')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium hover:bg-[#0F213A]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{isBn ? 'আপডেট সেন্টার' : 'Check Updates'}</span>
          </a>
          <button
            type="button"
            onClick={() => void loadThemes()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      {summary ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{isBn ? 'সক্রিয় থিম' : 'Active Theme'}</div>
            <div className="text-sm font-bold text-[#142B4A] mt-1 truncate">{summary.activeThemeId}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{isBn ? 'ইনস্টলকৃত' : 'Installed'}</div>
            <div className="text-xl font-bold text-[#142B4A] mt-1 tabular-nums">{summary.installed}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{isBn ? 'আবিষ্কৃত (অইনস্টল)' : 'Discovered'}</div>
            <div className="text-xl font-bold text-indigo-700 mt-1 tabular-nums">{summary.discovered}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{isBn ? 'অসামঞ্জস্যপূর্ণ' : 'Incompatible'}</div>
            <div className="text-xl font-bold text-red-700 mt-1 tabular-nums">{summary.incompatible}</div>
          </div>
        </div>
      ) : null}

      {/* Feedback Banner */}
      {banner ? (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3 border ${
            banner.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notification"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="border-b border-slate-200 flex flex-wrap gap-1" role="tablist">
        {(
          [
            { key: 'themes', en: 'Themes', bn: 'থিমসমূহ', icon: Palette },
            { key: 'customize', en: 'Customize', bn: 'কাস্টমাইজ', icon: Sliders },
            { key: 'add', en: 'Add New Theme', bn: 'নতুন থিম আপলোড', icon: Upload },
            { key: 'health', en: 'Theme Health', bn: 'থিম হেলথ', icon: ShieldCheck },
            { key: 'activity', en: 'Theme Activity', bn: 'কার্যক্রম লগ', icon: Activity },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#F28C28] text-[#142B4A] bg-white'
                  : 'border-transparent text-slate-500 hover:text-[#142B4A]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{isBn ? item.bn : item.en}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Themes Gallery */}
      {tab === 'themes' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {loading && themes.length === 0 ? (
            <div className="col-span-full py-12 text-center text-sm text-slate-500">
              {isBn ? 'থিম লোড হচ্ছে...' : 'Loading themes...'}
            </div>
          ) : (
            themes.map((theme) => {
              const badge = CLASSIFICATION_BADGES[theme.classification] || CLASSIFICATION_BADGES.standard;
              const isBusy = busyId === theme.themeId;
              return (
                <article
                  key={theme.themeId}
                  className={`bg-white rounded-xl border overflow-hidden flex flex-col ${
                    theme.isConfiguredActive
                      ? 'border-[#F28C28] ring-1 ring-[#F28C28]/40'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Visual Preview Header */}
                  <div className="relative h-40 bg-gradient-to-br from-[#142B4A] to-[#0F213A] flex items-center justify-center overflow-hidden">
                    {theme.previewImageUrl ? (
                      <img
                        src={theme.previewImageUrl}
                        alt={isBn ? theme.displayNameBn : theme.displayNameEn}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center px-6">
                        <div className="text-white font-bold text-lg">
                          {isBn ? theme.displayNameBn : theme.displayNameEn}
                        </div>
                        <div className="text-xs text-[#F28C28] mt-1 font-medium">
                          {theme.themeId} • v{theme.installedVersion}
                        </div>
                      </div>
                    )}
                    {theme.isConfiguredActive ? (
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-[#F28C28] text-white text-[11px] font-bold">
                        {isBn ? 'সক্রিয়' : 'Active'}
                      </span>
                    ) : null}
                    <span
                      className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-semibold ${badge.cls}`}
                    >
                      {isBn ? badge.bn : badge.en}
                    </span>
                  </div>

                  <div className="p-4 flex-1 flex flex-col gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-[#142B4A] text-base">
                          {isBn ? theme.displayNameBn : theme.displayNameEn}
                        </h3>
                        <span className="text-xs text-slate-500 font-mono">v{theme.installedVersion}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">{theme.description}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
                        <span>{isBn ? 'নির্মাতা:' : 'By'} {theme.author}</span>
                        {theme.parentThemeId ? (
                          <span>• {isBn ? 'প্যারেন্ট:' : 'Parent:'} {theme.parentThemeId}</span>
                        ) : null}
                        {theme.childThemes.length > 0 ? (
                          <span className="text-amber-700">
                            • {theme.childThemes.length} {isBn ? 'চাইল্ড থিম' : 'child theme(s)'}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {theme.hasUnpublishedDraft ? (
                      <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1 rounded">
                        {isBn ? 'অপ্রকাশিত ড্রাফট পরিবর্তন রয়েছে' : 'Has unpublished Customizer draft changes'}
                      </div>
                    ) : null}

                    {theme.disabledReason && !theme.isConfiguredActive ? (
                      <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5">
                        {theme.disabledReason}
                      </div>
                    ) : null}

                    <div className="mt-auto pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      {theme.lifecycleState === 'discovered' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleInstallDiscovered(theme.themeId)}
                          className="px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                        >
                          {isBn ? 'ইনস্টল করুন' : 'Install'}
                        </button>
                      ) : theme.canActivate ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleActivate(theme.themeId)}
                          className="px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                        >
                          {isBn ? 'সক্রিয় করুন' : 'Activate'}
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={isBusy || theme.lifecycleState === 'incompatible'}
                        onClick={() => void handleOpenPreview(theme.themeId, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[#142B4A] text-xs font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isBn ? 'লাইভ প্রিভিউ' : 'Live Preview'}</span>
                      </button>

                      {theme.lifecycleState !== 'discovered' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomizerThemeId(theme.themeId);
                            setTab('customize');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[#142B4A] text-xs font-medium hover:bg-slate-50 cursor-pointer"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>{isBn ? 'কাস্টমাইজ' : 'Customize'}</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => void openDetails(theme.themeId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5" />
                        <span>{isBn ? 'বিস্তারিত' : 'Details'}</span>
                      </button>

                      {theme.canUninstall ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUninstall(theme.themeId)}
                          aria-label={`Uninstall ${theme.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs hover:bg-red-50 cursor-pointer ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isBn ? 'আনইনস্টল' : 'Uninstall'}</span>
                        </button>
                      ) : theme.protectedFallback ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 ml-auto">
                          <Lock className="w-3 h-3" />
                          <span>{isBn ? 'সুরক্ষিত' : 'Protected'}</span>
                        </span>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : null}

      {/* Tab 2: WordPress-Style Customizer */}
      {tab === 'customize' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Controls Panel */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="customizer-theme-select" className="text-xs font-bold uppercase text-slate-500">
                  {isBn ? 'কাস্টমাইজ থিম' : 'Customizing Theme'}
                </label>
                {settingsState ? (
                  <span className="text-[11px] text-slate-500">v{settingsState.settingsVersion}</span>
                ) : null}
              </div>
              <select
                id="customizer-theme-select"
                value={customizerThemeId}
                onChange={(e) => {
                  setCustomizerThemeId(e.target.value);
                  setPreviewSession(null);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-[#142B4A]"
              >
                {themes.map((t) => (
                  <option key={t.themeId} value={t.themeId}>
                    {isBn ? t.displayNameBn : t.displayNameEn} {t.isConfiguredActive ? '(Active)' : ''}
                  </option>
                ))}
              </select>

              {isDirty || settingsState?.hasUnpublishedDraft ? (
                <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">
                  {isBn
                    ? 'অপ্রকাশিত ড্রাফট পরিবর্তন রয়েছে। লাইভ করতে Publish চাপুন।'
                    : 'You have unpublished draft changes. Click Publish to go live.'}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === 'customizer'}
                  onClick={() => void handleSaveDraft()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#142B4A] text-[#142B4A] text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isBn ? 'ড্রাফট সংরক্ষণ' : 'Save Draft'}</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === 'customizer'}
                  onClick={() => void handlePublish()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'পাবলিশ করুন' : 'Publish Live'}</span>
                </button>
                {settingsState?.hasUnpublishedDraft ? (
                  <button
                    type="button"
                    disabled={busyId === 'customizer'}
                    onClick={() => void handleDiscardDraft()}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    {isBn ? 'ড্রাফট বাতিল' : 'Discard'}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busyId === 'customizer'}
                  onClick={() => void handleResetDefaults()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-500 text-xs hover:text-red-700 cursor-pointer ml-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isBn ? 'রিসেট' : 'Reset'}</span>
                </button>
              </div>
            </div>

            <div className="p-4 space-y-5 max-h-[650px] overflow-y-auto">
              {groupedSettings.map(([sectionKey, items]) => (
                <div key={sectionKey} className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#142B4A] border-b border-slate-100 pb-1">
                    {isBn
                      ? SECTION_LABELS[sectionKey]?.bn ?? sectionKey
                      : SECTION_LABELS[sectionKey]?.en ?? sectionKey}
                  </h3>
                  {items.map((field) => {
                    const val = formValues[field.key];
                    const updateVal = (next: unknown) => {
                      setFormValues((prev) => ({ ...prev, [field.key]: next }));
                      setIsDirty(true);
                    };

                    return (
                      <div key={field.key} className="space-y-1">
                        <label
                          htmlFor={`theme-setting-${field.key}`}
                          className="text-xs font-medium text-slate-700 flex items-center justify-between"
                        >
                          <span>{isBn ? field.label.bn : field.label.en}</span>
                          {field.isDraftModified ? (
                            <span className="text-[10px] text-amber-700 font-semibold">
                              {isBn ? 'ড্রাফট' : 'Draft'}
                            </span>
                          ) : null}
                        </label>

                        {field.type === 'boolean' ? (
                          <input
                            id={`theme-setting-${field.key}`}
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => updateVal(e.target.checked)}
                            className="w-4 h-4 accent-[#F28C28]"
                          />
                        ) : field.type === 'color' ? (
                          <div className="flex items-center gap-2">
                            <input
                              id={`theme-setting-${field.key}`}
                              type="color"
                              value={typeof val === 'string' && /^#/.test(val) ? val : '#142B4A'}
                              onChange={(e) => updateVal(e.target.value)}
                              className="w-9 h-9 rounded border border-slate-300 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={String(val ?? '')}
                              onChange={(e) => updateVal(e.target.value)}
                              aria-label={`${field.label.en} hex value`}
                              className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                            />
                          </div>
                        ) : field.type === 'select' ? (
                          <select
                            id={`theme-setting-${field.key}`}
                            value={String(val ?? '')}
                            onChange={(e) => updateVal(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                          >
                            {(field.options ?? []).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {isBn ? opt.label.bn : opt.label.en}
                              </option>
                            ))}
                          </select>
                        ) : field.type === 'css' ? (
                          <textarea
                            id={`theme-setting-${field.key}`}
                            rows={5}
                            value={String(val ?? '')}
                            onChange={(e) => updateVal(e.target.value)}
                            placeholder="/* Scoped to [data-clp-surface=&quot;storefront&quot;] */"
                            className="w-full px-2.5 py-2 rounded border border-slate-300 text-xs font-mono"
                          />
                        ) : (
                          <input
                            id={`theme-setting-${field.key}`}
                            type="text"
                            value={String(val ?? '')}
                            onChange={(e) => updateVal(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                          />
                        )}

                        {field.description ? (
                          <p className="text-[11px] text-slate-500">
                            {isBn ? field.description.bn : field.description.en}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Live Preview Frame */}
          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { key: 'desktop', icon: Monitor, label: 'Desktop' },
                    { key: 'tablet', icon: Tablet, label: 'Tablet' },
                    { key: 'mobile', icon: Smartphone, label: 'Mobile' },
                  ] as const
                ).map((vp) => {
                  const Icon = vp.icon;
                  return (
                    <button
                      key={vp.key}
                      type="button"
                      onClick={() => setPreviewViewport(vp.key)}
                      aria-label={`Preview ${vp.label}`}
                      className={`p-1.5 rounded cursor-pointer ${
                        previewViewport === vp.key
                          ? 'bg-[#142B4A] text-white'
                          : 'text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => void handleOpenPreview(customizerThemeId, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-[#142B4A] font-medium hover:bg-slate-50 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{isBn ? 'নতুন প্রিভিউ টোকেন' : 'Refresh Preview Token'}</span>
                </button>
              </div>
            </div>

            <div className="bg-slate-100 p-4 flex justify-center overflow-auto min-h-[640px]">
              <iframe
                key={`${previewFrameKey}-${previewSession?.token || 'active'}`}
                title="Storefront Theme Preview"
                src={previewSession ? previewSession.previewUrl : '/'}
                className={`${iframeWidthClass} h-[620px] bg-white rounded-lg border border-slate-300 shadow-sm transition-all`}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Tab 3: Upload & Validate Theme ZIP */}
      {tab === 'add' ? (
        <div className="max-w-3xl bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'নিরাপদ থিম ZIP প্যাকেজ আপলোড করুন' : 'Upload & Validate Theme Package'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {isBn
                ? 'আপলোডকৃত প্যাকেজগুলো ZIP Slip, সিগনেচার, ম্যানিফেস্ট v2, নিরাপদ CSS এবং ইমেজ যাচাইকরণের পর নিষ্ক্রিয় অবস্থায় স্টেজ করা হয়।'
                : 'Uploaded .zip packages are scanned for ZIP Slip, executable files, Ed25519 signature, manifest v2 compliance, and scoped CSS safety before staging.'}
            </p>
          </div>

          {packagePolicy ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="text-slate-500">{isBn ? 'সর্বোচ্চ সাইজ' : 'Max Size'}</div>
                <div className="font-bold text-[#142B4A] mt-0.5">
                  {Math.round(packagePolicy.maxPackageBytes / (1024 * 1024))} MB
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="text-slate-500">{isBn ? 'স্বাক্ষর যাচাই' : 'Signature Policy'}</div>
                <div className="font-bold text-[#142B4A] mt-0.5">
                  {packagePolicy.requireSignature ? 'Ed25519 Required' : 'Optional'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="text-slate-500">{isBn ? 'প্রিভিউ মেয়াদ' : 'Preview TTL'}</div>
                <div className="font-bold text-[#142B4A] mt-0.5">
                  {packagePolicy.previewTtlMinutes} min
                </div>
              </div>
            </div>
          ) : null}

          <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center space-y-3">
            <Upload className="w-8 h-8 text-[#F28C28] mx-auto" />
            <div>
              <label
                htmlFor="theme-zip-input"
                className="inline-flex items-center px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer hover:opacity-90"
              >
                {isBn ? 'থিম .zip ফাইল নির্বাচন করুন' : 'Choose Theme .zip File'}
              </label>
              <input
                id="theme-zip-input"
                type="file"
                accept=".zip"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] ?? null);
                  setValidationReport(null);
                }}
                className="hidden"
              />
            </div>
            {selectedFile ? (
              <div className="text-xs text-slate-700 font-medium">
                {selectedFile.name} ({Math.ceil(selectedFile.size / 1024)} KB)
              </div>
            ) : null}
          </div>

          {selectedFile ? (
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleValidateZip()}
              className="px-4 py-2 rounded-lg bg-[#F28C28] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {uploading
                ? isBn
                  ? 'যাচাই চলছে...'
                  : 'Validating...'
                : isBn
                  ? 'প্যাকেজ যাচাই করুন'
                  : 'Validate Package'}
            </button>
          ) : null}

          {validationReport ? (
            <div
              className={`rounded-xl border p-4 space-y-3 text-xs ${
                validationReport.valid
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-red-50 border-red-200'
              }`}
            >
              <div className="font-bold text-sm">
                {validationReport.valid
                  ? isBn
                    ? 'প্যাকেজটি ইনস্টলেশনের জন্য নিরাপদ'
                    : 'Package passed security validation'
                  : isBn
                    ? 'প্যাকেজটি প্রত্যাখ্যান করা হয়েছে'
                    : 'Package rejected by security policy'}
              </div>
              {validationReport.manifest ? (
                <div className="text-slate-700">
                  {validationReport.manifest.name} ({validationReport.manifest.id}) v
                  {validationReport.manifest.version} • {validationReport.fileCount} files
                </div>
              ) : null}
              <div className="text-slate-600">Trust: {validationReport.trust.reason}</div>
              {validationReport.errors.length > 0 ? (
                <ul className="list-disc pl-5 text-red-800 space-y-1">
                  {validationReport.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              ) : null}
              {validationReport.valid && validationReport.stagingId ? (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => void handleInstallStaged(validationReport.stagingId!)}
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  {isBn ? 'নিষ্ক্রিয় অবস্থায় ইনস্টল করুন' : 'Install Theme (Inactive)'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Tab 4: Health Diagnostics */}
      {tab === 'health' ? (
        <div className="space-y-4">
          {healthData?.themes.map((report) => (
            <div key={report.themeId} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-[#142B4A]">{report.themeId}</div>
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-semibold ${
                    report.overallStatus === 'healthy'
                      ? 'bg-emerald-100 text-emerald-800'
                      : report.overallStatus === 'warning'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-800'
                  }`}
                >
                  {report.overallStatus}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {report.checks.map((c) => (
                  <div
                    key={c.checkKey}
                    className="p-2.5 rounded-lg border border-slate-100 bg-slate-50 flex items-start gap-2"
                  >
                    {c.status === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : c.status === 'warn' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <X className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold text-[#142B4A]">{c.checkKey}</div>
                      <div className="text-slate-600">{c.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Tab 5: Lifecycle Activity */}
      {tab === 'activity' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {history.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {isBn ? 'এখনও কোনো থিম কার্যক্রম রেকর্ড হয়নি।' : 'No theme activity recorded yet.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((h) => (
                <div key={h.operationId} className="p-4 flex flex-wrap items-start justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#142B4A]">
                      {h.themeId} • {h.operation} ({h.status})
                    </div>
                    <div className="text-slate-600">{h.summary}</div>
                    {h.errorMessage ? (
                      <div className="text-red-700">{h.errorMessage}</div>
                    ) : null}
                  </div>
                  <div className="text-slate-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{new Date(h.startedAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Theme Details Drawer */}
      {detailLoading || detail ? (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-[#142B4A]">
                {detail ? (isBn ? detail.displayNameBn : detail.displayNameEn) : 'Loading...'}
              </h2>
              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label="Close details drawer"
                className="p-1.5 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {detailLoading || !detail ? (
              <div className="text-sm text-slate-500 py-8 text-center">Loading details...</div>
            ) : (
              <div className="space-y-4 text-xs">
                <p className="text-slate-700 text-sm">{detail.description}</p>
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <div>
                    <div className="text-slate-500">Theme ID</div>
                    <div className="font-mono font-semibold text-[#142B4A]">{detail.themeId}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Version</div>
                    <div className="font-mono font-semibold text-[#142B4A]">v{detail.installedVersion}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Inheritance Chain</div>
                    <div className="font-semibold text-[#142B4A]">
                      {detail.inheritance.chain.join(' → ')}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Retention Policy</div>
                    <div className="font-semibold text-[#142B4A]">
                      {detail.manifestJson.dataRetentionPolicy}
                    </div>
                  </div>
                </div>
                <div>
                  <h3 className="font-bold text-[#142B4A] mb-1">
                    Templates ({detail.manifestJson.templates.length})
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.manifestJson.templates.map((tpl) => (
                      <span
                        key={tpl}
                        className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px]"
                      >
                        {tpl}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="font-bold text-[#142B4A] mb-1">
                    Layout Slots ({detail.manifestJson.layoutSlots.length})
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.manifestJson.layoutSlots.map((slot) => (
                      <span
                        key={slot}
                        className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-[11px]"
                      >
                        {slot}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
