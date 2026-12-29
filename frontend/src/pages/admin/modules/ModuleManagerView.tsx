import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveAdminUrl } from '../../../applications/shared/adminPath';
import {
  Activity,
  AlertTriangle,
  Blocks,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import {
  modulesApi,
  type ModuleDetailResponse,
  type ModuleHealthReport,
  type ModuleLifecycleOperationRecord,
  type ModuleListItem,
  type ModulePackageValidationReport,
  type ModuleSettingView,
  type ModuleSummaryCounts,
} from '../../../services/modulesApi';

type TabKey = 'installed' | 'add' | 'settings' | 'health' | 'activity';

const CLASSIFICATION_LABELS: Record<string, { en: string; bn: string; badge: string }> = {
  protected_core: {
    en: 'Protected Core',
    bn: 'সুরক্ষিত কোর',
    badge: 'bg-slate-900 text-white',
  },
  required_business: {
    en: 'Required Business',
    bn: 'প্রয়োজনীয় ব্যবসা',
    badge: 'bg-blue-100 text-blue-900',
  },
  optional_business: {
    en: 'Optional Module',
    bn: 'ঐচ্ছিক মডিউল',
    badge: 'bg-amber-100 text-amber-900',
  },
  external_extension: {
    en: 'Extension',
    bn: 'এক্সটেনশন',
    badge: 'bg-emerald-100 text-emerald-900',
  },
};

const STATE_BADGE_MAP: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  installed: 'bg-slate-100 text-slate-600 border-slate-200',
  discovered: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  incompatible: 'bg-red-50 text-red-700 border-red-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  recovery_required: 'bg-amber-50 text-amber-800 border-amber-300',
};

export function ModuleManagerView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [tab, setTab] = useState<TabKey>('installed');
  const [modules, setModules] = useState<ModuleListItem[]>([]);
  const [summary, setSummary] = useState<ModuleSummaryCounts | null>(null);
  const [packagePolicy, setPackagePolicy] = useState<{
    maxPackageBytes: number;
    requireSignature: boolean;
    trustedKeysConfigured: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & bulk selection
  const [search, setSearch] = useState('');
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Details drawer
  const [detail, setDetail] = useState<ModuleDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Add New Module upload
  const [uploading, setUploading] = useState(false);
  const [validationReport, setValidationReport] = useState<ModulePackageValidationReport | null>(null);
  const [activateOnInstall, setActivateOnInstall] = useState(false);

  // Module Settings tab
  const [settingsModuleId, setSettingsModuleId] = useState('seo_management');
  const [moduleSettings, setModuleSettings] = useState<ModuleSettingView[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<Record<string, unknown>>({});
  const [savingSettings, setSavingSettings] = useState(false);

  // Health & Activity tabs
  const [healthData, setHealthData] = useState<{
    overallStatus: string;
    summary: { healthy: number; warning: number; unhealthy: number };
    modules: ModuleHealthReport[];
  } | null>(null);
  const [history, setHistory] = useState<ModuleLifecycleOperationRecord[]>([]);

  const loadModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await modulesApi.listModules({
        search: search.trim() || undefined,
        classification: classificationFilter,
        state: stateFilter,
      });
      setModules(res.modules);
      setSummary(res.summary);
      setPackagePolicy(res.packagePolicy);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load modules.');
    } finally {
      setLoading(false);
    }
  }, [search, classificationFilter, stateFilter]);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  const loadHealth = useCallback(async () => {
    try {
      const res = await modulesApi.getAllHealth();
      setHealthData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load health reports.');
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const res = await modulesApi.getHistory(undefined, 80);
      setHistory(res.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load activity history.');
    }
  }, []);

  const loadModuleSettings = useCallback(async (modId: string) => {
    try {
      const res = await modulesApi.getSettings(modId);
      setModuleSettings(res.settings);
      const draft: Record<string, unknown> = {};
      for (const s of res.settings) {
        draft[s.key] = s.isSecret ? '' : s.value;
      }
      setSettingsDraft(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load module settings.');
    }
  }, []);

  useEffect(() => {
    if (tab === 'health') void loadHealth();
    if (tab === 'activity') void loadHistory();
    if (tab === 'settings' && settingsModuleId) void loadModuleSettings(settingsModuleId);
  }, [tab, loadHealth, loadHistory, loadModuleSettings, settingsModuleId]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleToggle = async (mod: ModuleListItem) => {
    setBusyId(mod.moduleId);
    setError(null);
    try {
      if (mod.lifecycleState === 'active') {
        await modulesApi.deactivate(mod.moduleId);
        showToast(isBn ? `${mod.displayNameBn} নিষ্ক্রিয় করা হয়েছে।` : `Deactivated ${mod.displayNameEn}. Business data retained.`);
      } else {
        await modulesApi.activate(mod.moduleId);
        showToast(isBn ? `${mod.displayNameBn} সক্রিয় করা হয়েছে।` : `Activated ${mod.displayNameEn}.`);
      }
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkAction = async (action: 'activate' | 'deactivate') => {
    if (selectedIds.length === 0) return;
    setError(null);
    try {
      const res = await modulesApi.bulkStatus(selectedIds, action);
      const parts: string[] = [];
      if (res.succeeded.length > 0) parts.push(`${res.succeeded.length} ${action}d`);
      if (res.failed.length > 0) parts.push(`${res.failed.length} skipped/blocked`);
      showToast(parts.join(', '));
      setSelectedIds([]);
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk action failed.');
    }
  };

  const handleUninstall = async (mod: ModuleListItem) => {
    setBusyId(mod.moduleId);
    setError(null);
    try {
      await modulesApi.uninstall(mod.moduleId);
      showToast(
        isBn
          ? `${mod.displayNameBn} আনইনস্টল করা হয়েছে। সকল ডেটা সংরক্ষিত আছে।`
          : `Uninstalled ${mod.displayNameEn}. All business data and settings were retained.`,
      );
      setDetail(null);
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uninstall failed.');
    } finally {
      setBusyId(null);
    }
  };

  const openDetails = async (moduleId: string) => {
    setDetailLoading(true);
    try {
      const res = await modulesApi.getDetail(moduleId);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load module details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handlePackageUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    setValidationReport(null);
    try {
      const report = await modulesApi.validatePackage(file);
      setValidationReport(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Package upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleInstallStaged = async () => {
    if (!validationReport?.stagingId) return;
    setUploading(true);
    setError(null);
    try {
      const installed = await modulesApi.installStaged(validationReport.stagingId, activateOnInstall);
      showToast(`Installed ${installed.displayNameEn} v${installed.installedVersion}.`);
      setValidationReport(null);
      setTab('installed');
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Package installation failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {};
      for (const s of moduleSettings) {
        if (s.isSecret && (!settingsDraft[s.key] || String(settingsDraft[s.key]).trim() === '')) continue;
        payload[s.key] = settingsDraft[s.key];
      }
      await modulesApi.saveSettings(settingsModuleId, payload);
      showToast(isBn ? 'মডিউল সেটিংস সংরক্ষিত হয়েছে।' : 'Module settings saved.');
      await loadModuleSettings(settingsModuleId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save module settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const modulesWithSettings = useMemo(
    () => modules.filter((m) => (m.manifestJson.settingsSchema?.length ?? 0) > 0),
    [modules],
  );

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#142B4A] flex items-center gap-2.5">
            <Blocks className="w-6 h-6 text-[#F28C28]" />
            <span>{isBn ? 'মডিউল ম্যানেজার' : 'Module Manager'}</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isBn
              ? 'কোর, প্রয়োজনীয় ও ঐচ্ছিক মডিউল পরিচালনা, নির্ভরতা যাচাই এবং স্বাক্ষরিত প্যাকেজ ইনস্টল করুন।'
              : 'Manage built-in and extension modules, inspect dependencies, and install signed packages without modifying core files.'}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <a
            href={resolveAdminUrl('/updates')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium hover:bg-[#0F213A]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{isBn ? 'আপডেট সেন্টার' : 'Check Updates'}</span>
          </a>
          <button
            type="button"
            onClick={() => void loadModules()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: isBn ? 'মোট' : 'Total', val: summary.total, tone: 'text-[#142B4A]' },
            { label: isBn ? 'সক্রিয়' : 'Active', val: summary.active, tone: 'text-emerald-700' },
            { label: isBn ? 'নিষ্ক্রিয়' : 'Inactive', val: summary.inactive, tone: 'text-slate-600' },
            { label: isBn ? 'সুরক্ষিত কোর' : 'Protected Core', val: summary.protectedCore, tone: 'text-slate-900' },
            { label: isBn ? 'প্রয়োজনীয়' : 'Required', val: summary.requiredBusiness, tone: 'text-blue-800' },
            { label: isBn ? 'ঐচ্ছিক' : 'Optional', val: summary.optionalBusiness, tone: 'text-amber-800' },
          ].map((stat) => (
            <div key={stat.label} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="text-xs font-medium text-slate-500">{stat.label}</div>
              <div className={`text-2xl font-bold mt-0.5 ${stat.tone}`}>{stat.val}</div>
            </div>
          ))}
        </div>
      )}

      {toast && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-2 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {([
          { id: 'installed', en: 'Installed Modules', bn: 'ইনস্টলকৃত মডিউল', icon: Blocks },
          { id: 'add', en: 'Add New Module', bn: 'নতুন মডিউল যোগ করুন', icon: Upload },
          { id: 'settings', en: 'Module Settings', bn: 'মডিউল সেটিংস', icon: Settings2 },
          { id: 'health', en: 'Module Health', bn: 'মডিউল হেলথ', icon: ShieldCheck },
          { id: 'activity', en: 'Activity Log', bn: 'কার্যক্রম লগ', icon: Activity },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#F28C28] text-[#142B4A]'
                  : 'border-transparent text-slate-600 hover:text-[#142B4A]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{isBn ? t.bn : t.en}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: INSTALLED MODULES */}
      {tab === 'installed' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isBn ? 'মডিউল খুঁজুন...' : 'Search modules...'}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F28C28]/40"
                />
              </div>
              <select
                value={classificationFilter}
                onChange={(e) => setClassificationFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">{isBn ? 'সব ধরন' : 'All Classifications'}</option>
                <option value="protected_core">{isBn ? 'সুরক্ষিত কোর' : 'Protected Core'}</option>
                <option value="required_business">{isBn ? 'প্রয়োজনীয় ব্যবসা' : 'Required Business'}</option>
                <option value="optional_business">{isBn ? 'ঐচ্ছিক মডিউল' : 'Optional Business'}</option>
                <option value="external_extension">{isBn ? 'এক্সটেনশন' : 'External Extension'}</option>
              </select>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">{isBn ? 'সব অবস্থা' : 'All States'}</option>
                <option value="active">{isBn ? 'সক্রিয়' : 'Active'}</option>
                <option value="inactive">{isBn ? 'নিষ্ক্রিয়' : 'Inactive'}</option>
                <option value="discovered">{isBn ? 'সনাক্তকৃত' : 'Discovered'}</option>
                <option value="incompatible">{isBn ? 'অসামঞ্জস্যপূর্ণ' : 'Incompatible'}</option>
              </select>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600">{selectedIds.length} selected</span>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('activate')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                >
                  {isBn ? 'সক্রিয় করুন' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('deactivate')}
                  className="px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-medium cursor-pointer"
                >
                  {isBn ? 'নিষ্ক্রিয় করুন' : 'Deactivate'}
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <span className="sr-only">Select</span>
                  </th>
                  <th className="px-4 py-3">{isBn ? 'মডিউল' : 'Module'}</th>
                  <th className="px-4 py-3">{isBn ? 'ধরন' : 'Classification'}</th>
                  <th className="px-4 py-3">{isBn ? 'সংস্করণ' : 'Version'}</th>
                  <th className="px-4 py-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                  <th className="px-4 py-3">{isBn ? 'নির্ভরতা' : 'Dependencies'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {modules.map((mod) => {
                  const classMeta = CLASSIFICATION_LABELS[mod.classification] ?? {
                    en: mod.classification,
                    bn: mod.classification,
                    badge: 'bg-slate-100 text-slate-700',
                  };
                  const isSelected = selectedIds.includes(mod.moduleId);
                  return (
                    <tr key={mod.moduleId} className="hover:bg-slate-50/70 align-top">
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!mod.canToggle}
                          onChange={() => toggleSelected(mod.moduleId)}
                          className="rounded border-slate-300"
                        />
                      </td>
                      <td className="px-4 py-3.5 max-w-md">
                        <div className="font-semibold text-[#142B4A] flex items-center gap-2">
                          <span>{isBn ? mod.displayNameBn : mod.displayNameEn}</span>
                          {mod.protected && (
                            <Lock className="w-3.5 h-3.5 text-slate-400" aria-label="Protected" />
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{mod.description}</div>
                        {mod.disabledReason && !mod.canToggle && (
                          <div className="text-[11px] text-amber-700 mt-1 flex items-center gap-1">
                            <Info className="w-3 h-3 shrink-0" />
                            <span>{mod.disabledReason}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium ${classMeta.badge}`}>
                          {isBn ? classMeta.bn : classMeta.en}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-slate-700">
                        v{mod.installedVersion}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            STATE_BADGE_MAP[mod.lifecycleState] ?? 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {mod.lifecycleState.replace('_', ' ')}
                        </span>
                        {mod.pendingRestart && (
                          <div className="text-[11px] text-amber-700 mt-1">Restart required</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {mod.requiredDependencies.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <div className="space-y-0.5">
                            <div>Req: {mod.requiredDependencies.join(', ')}</div>
                            {mod.activeDependents.length > 0 && (
                              <div className="text-amber-700">
                                Used by: {mod.activeDependents.join(', ')}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openDetails(mod.moduleId)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer"
                          >
                            {isBn ? 'বিস্তারিত' : 'Details'}
                          </button>
                          <button
                            type="button"
                            disabled={!mod.canToggle || busyId === mod.moduleId}
                            onClick={() => void handleToggle(mod)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              mod.lifecycleState === 'active'
                                ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                                : 'bg-[#142B4A] text-white hover:bg-[#1e3d68]'
                            }`}
                          >
                            {mod.lifecycleState === 'active' ? (
                              <>
                                <PowerOff className="w-3.5 h-3.5" />
                                <span>{isBn ? 'নিষ্ক্রিয়' : 'Deactivate'}</span>
                              </>
                            ) : (
                              <>
                                <Power className="w-3.5 h-3.5" />
                                <span>{isBn ? 'সক্রিয়' : 'Activate'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && modules.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      {isBn ? 'কোনো মডিউল পাওয়া যায়নি।' : 'No modules match your filters.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ADD NEW MODULE (SECURE PACKAGE UPLOAD) */}
      {tab === 'add' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[#142B4A]">
                {isBn ? 'স্বাক্ষরিত মডিউল ZIP প্যাকেজ যাচাই ও ইনস্টল' : 'Upload Signed Module Package (.zip)'}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {isBn
                  ? 'নিরাপত্তার জন্য প্রতিটি প্যাকেজ SHA-256 চেকসাম, Ed25519 স্বাক্ষর, ZIP Slip এবং ম্যানিফেস্ট v2 যাচাইয়ের পরে স্টেজিংয়ে রাখা হয়।'
                  : 'Packages undergo ZIP Slip blocking, compression-ratio limits, Manifest v2 validation, SHA-256 checksum checks, and Ed25519 trust verification in an isolated staging area.'}
              </p>
              {packagePolicy && (
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span>Max size: {(packagePolicy.maxPackageBytes / 1024 / 1024).toFixed(0)} MB</span>
                  <span>
                    Signature policy: {packagePolicy.requireSignature ? 'Required (Ed25519)' : 'Optional'}
                  </span>
                  <span>
                    Trusted keys: {packagePolicy.trustedKeysConfigured ? 'Configured' : 'None configured (fail-closed)'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:border-[#F28C28] cursor-pointer transition-colors">
            <Upload className="w-8 h-8 text-slate-400 mb-2" />
            <span className="text-sm font-medium text-[#142B4A]">
              {uploading ? 'Validating package...' : isBn ? 'একটি .zip মডিউল প্যাকেজ নির্বাচন করুন' : 'Choose a .zip module package to validate'}
            </span>
            <span className="text-xs text-slate-500 mt-1">No arbitrary server JS execution • Private staging</span>
            <input
              type="file"
              accept=".zip"
              disabled={uploading}
              className="hidden"
              onChange={(e) => void handlePackageUpload(e.target.files?.[0])}
            />
          </label>

          {validationReport && (
            <div
              className={`border rounded-xl p-4 space-y-3 ${
                validationReport.valid
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : 'border-red-200 bg-red-50/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="font-semibold text-sm text-[#142B4A]">
                  {validationReport.valid ? 'Package Validated & Staged' : 'Package Validation Failed'}
                </div>
                <span className="text-xs font-mono text-slate-600">
                  {validationReport.fileCount} files • {(validationReport.compressedBytes / 1024).toFixed(1)} KB
                </span>
              </div>
              {validationReport.manifest && (
                <div className="text-xs text-slate-700">
                  <strong>{validationReport.manifest.name}</strong> ({validationReport.manifest.id}) v
                  {validationReport.manifest.version} by {validationReport.manifest.author}
                </div>
              )}
              <div className="text-xs text-slate-700">
                Trust: <strong>{validationReport.trust.status}</strong> — {validationReport.trust.reason}
              </div>
              {validationReport.errors.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-red-700 space-y-1">
                  {validationReport.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}
              {validationReport.warnings.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-amber-800 space-y-1">
                  {validationReport.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              )}
              {validationReport.valid && validationReport.stagingId && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={activateOnInstall}
                      onChange={(e) => setActivateOnInstall(e.target.checked)}
                    />
                    <span>Activate immediately after install (if restart not required)</span>
                  </label>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void handleInstallStaged()}
                    className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Install Staged Package
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MODULE SETTINGS */}
      {tab === 'settings' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-2xl">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              {isBn ? 'মডিউল নির্বাচন করুন' : 'Select Module'}
            </label>
            <select
              value={settingsModuleId}
              onChange={(e) => setSettingsModuleId(e.target.value)}
              className="w-full sm:w-80 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {modulesWithSettings.map((m) => (
                <option key={m.moduleId} value={m.moduleId}>
                  {isBn ? m.displayNameBn : m.displayNameEn} (v{m.installedVersion})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-4">
            {moduleSettings.map((s) => (
              <div key={s.key} className="space-y-1">
                <label className="block text-sm font-medium text-[#142B4A]">
                  {isBn ? s.label.bn : s.label.en}
                  {s.source === 'default' && (
                    <span className="ml-2 text-[11px] font-normal text-slate-400">(default)</span>
                  )}
                </label>
                {s.description && (
                  <p className="text-xs text-slate-500">{isBn ? s.description.bn : s.description.en}</p>
                )}
                {s.type === 'boolean' ? (
                  <label className="inline-flex items-center gap-2 text-sm mt-1">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsDraft[s.key])}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({ ...prev, [s.key]: e.target.checked }))
                      }
                    />
                    <span>{Boolean(settingsDraft[s.key]) ? 'Enabled' : 'Disabled'}</span>
                  </label>
                ) : s.type === 'select' ? (
                  <select
                    value={String(settingsDraft[s.key] ?? '')}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, [s.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {(s.options ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {isBn ? opt.label.bn : opt.label.en}
                      </option>
                    ))}
                  </select>
                ) : s.type === 'number' ? (
                  <input
                    type="number"
                    min={s.min}
                    max={s.max}
                    value={settingsDraft[s.key] === null || settingsDraft[s.key] === undefined ? '' : String(settingsDraft[s.key])}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        [s.key]: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                ) : (
                  <input
                    type={s.isSecret ? 'password' : 'text'}
                    placeholder={s.isSecret && s.hasValue ? String(s.value) : ''}
                    value={String(settingsDraft[s.key] ?? '')}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, [s.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={savingSettings}
            onClick={() => void handleSaveSettings()}
            className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            {savingSettings ? 'Saving...' : isBn ? 'সেটিংস সংরক্ষণ করুন' : 'Save Module Settings'}
          </button>
        </div>
      )}

      {/* TAB 4: MODULE HEALTH */}
      {tab === 'health' && (
        <div className="space-y-4">
          {healthData && (
            <div className="grid grid-cols-3 gap-3 max-w-md">
              <div className="bg-white border border-slate-200 rounded-xl p-3">
                <div className="text-xs text-slate-500">Healthy</div>
                <div className="text-xl font-bold text-emerald-700">{healthData.summary.healthy}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3">
                <div className="text-xs text-slate-500">Warning</div>
                <div className="text-xl font-bold text-amber-700">{healthData.summary.warning}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-3">
                <div className="text-xs text-slate-500">Unhealthy</div>
                <div className="text-xl font-bold text-red-700">{healthData.summary.unhealthy}</div>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(healthData?.modules ?? []).map((rep) => (
              <div key={rep.moduleId} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-[#142B4A]">{rep.moduleId}</span>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      rep.overallStatus === 'healthy'
                        ? 'bg-emerald-50 text-emerald-700'
                        : rep.overallStatus === 'warning'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {rep.overallStatus}
                  </span>
                </div>
                <div className="space-y-1">
                  {rep.checks.map((c) => (
                    <div key={c.checkKey} className="text-xs text-slate-600 flex items-start gap-2">
                      <span
                        className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                          c.status === 'pass'
                            ? 'bg-emerald-500'
                            : c.status === 'warn'
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        }`}
                      />
                      <span>{c.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: ACTIVITY LOG */}
      {tab === 'activity' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Operation</th>
                <th className="px-4 py-3">Transition</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((h) => (
                <tr key={h.operationId}>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                    <Clock className="w-3 h-3 inline mr-1" />
                    {new Date(h.startedAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#142B4A]">{h.moduleId}</td>
                  <td className="px-4 py-3 text-xs font-medium">{h.operation}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {h.fromState ?? '—'} → {h.toState}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-full ${
                        h.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : h.status === 'failed'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {h.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{h.summary}</td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500 text-sm">
                    No module lifecycle operations recorded yet in this session.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* DETAILS MODAL */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#142B4A]">
                  {detail ? (isBn ? detail.displayNameBn : detail.displayNameEn) : 'Loading...'}
                </h2>
                {detail && (
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {detail.moduleId} • v{detail.installedVersion} • {detail.author}
                  </div>
                )}
              </div>
              <button type="button" onClick={() => setDetail(null)} className="p-1 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {detail && (
              <>
                <p className="text-sm text-slate-600">{detail.description}</p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Compatibility</div>
                    <div className="font-medium text-[#142B4A] mt-0.5">
                      Core &gt;= {detail.manifestJson.compatibility.minCoreVersion} • API v
                      {detail.manifestJson.compatibility.extensionApiVersion}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Data Retention</div>
                    <div className="font-medium text-[#142B4A] mt-0.5">
                      {detail.manifestJson.dataRetentionPolicy}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Update Readiness (Phase 20)</div>
                    <div className="font-medium text-[#142B4A] mt-0.5">
                      Channel: {detail.manifestJson.update.channel} • Backup required
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Manifest Checksum</div>
                    <div className="font-mono text-[11px] text-[#142B4A] mt-0.5 truncate">
                      {detail.manifestChecksum}
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Health Checks</h3>
                  <div className="space-y-1.5">
                    {detail.health.checks.map((c) => (
                      <div key={c.checkKey} className="text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-2">
                        <strong className="uppercase mr-1">{c.status}:</strong> {c.message}
                      </div>
                    ))}
                  </div>
                </div>

                {detail.manifestJson.permissions.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">
                      Permissions ({detail.manifestJson.permissions.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {detail.manifestJson.permissions.slice(0, 24).map((p) => (
                        <span
                          key={p.key}
                          className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px] font-mono"
                        >
                          {p.key}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {detail.uninstallable && detail.lifecycleState !== 'active' && (
                  <div className="pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={busyId === detail.moduleId}
                      onClick={() => void handleUninstall(detail)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Uninstall Module (Retain Business Data)</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
