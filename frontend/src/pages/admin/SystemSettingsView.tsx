import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  Building2,
  Database,
  FileText,
  Flag,
  HardDrive,
  Hash,
  History,
  ImagePlus,
  Plug,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ErpEmptyState, ErpStatusBadge } from '../../components/admin/ErpPrimitives';
import { phase14Api } from '../../services/phase14Api';
import type {
  DocumentSequenceItem,
  FeatureFlagItem,
  IntegrationItem,
  SettingItem,
  SystemHealthData,
} from '../../types/phase14';

type SettingsTab =
  | 'business'
  | 'branding'
  | 'seo'
  | 'localization'
  | 'invoice'
  | 'sequences'
  | 'security'
  | 'features'
  | 'integrations'
  | 'storage'
  | 'backups'
  | 'health'
  | 'maintenance'
  | 'history';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SystemSettingsView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [tab, setTab] = useState<SettingsTab>('business');
  const [searchTerm, setSearchTerm] = useState('');
  const [allSettings, setAllSettings] = useState<SettingItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sequences, setSequences] = useState<DocumentSequenceItem[]>([]);
  const [flags, setFlags] = useState<FeatureFlagItem[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [health, setHealth] = useState<SystemHealthData | null>(null);
  const [storage, setStorage] = useState<{
    items: Array<{ key: string; label: string; relativeRoot: string; exists: boolean; fileCount: number; totalBytes: number }>;
    totalBytes: number;
    note: string;
  } | null>(null);
  const [dryRun, setDryRun] = useState<{
    retentionDays: number;
    eligibleReadNotifications: number;
    eligibleQueueRecords: number;
    eligibleDeliveryLogs: number;
  } | null>(null);
  const [backups, setBackups] = useState<{
    items: Array<{ id: number; backupType: string; label: string; checksumSha256: string | null; status: string; createdAt: string }>;
    guidance: { sharedHostingNote: string };
  } | null>(null);
  const [maintenance, setMaintenance] = useState<{
    isEnabled: boolean;
    envOverride: string;
    messageEn: string;
    messageBn: string;
    history: Array<{ id: number; isEnabled: boolean; actionByName: string | null; createdAt: string }>;
  } | null>(null);
  const [history, setHistory] = useState<
    Array<{
      id: number;
      settingKey: string;
      versionNumber: number;
      oldValueMasked: string | null;
      newValueMasked: string | null;
      changedByName: string | null;
      createdAt: string;
    }>
  >([]);
  const [invoiceCfg, setInvoiceCfg] = useState<Record<string, unknown> | null>(null);
  const [backupLabel, setBackupLabel] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (['business', 'branding', 'seo', 'localization', 'security'].includes(tab)) {
        const res = await phase14Api.listSettings('all');
        setAllSettings(res.items);
        const init: Record<string, string> = {};
        for (const s of res.items) init[s.settingKey] = s.value ?? '';
        setDrafts(init);
      } else if (tab === 'invoice') {
        const res = await phase14Api.getInvoiceSettings();
        setInvoiceCfg(res);
      } else if (tab === 'sequences') {
        const res = await phase14Api.listDocumentSequences();
        setSequences(res.items);
      } else if (tab === 'features') {
        const res = await phase14Api.listFeatureFlags();
        setFlags(res.items);
      } else if (tab === 'integrations') {
        const res = await phase14Api.listIntegrations();
        setIntegrations(res.items);
      } else if (tab === 'storage') {
        const res = await phase14Api.getStorageMetrics();
        setStorage(res);
      } else if (tab === 'backups') {
        const res = await phase14Api.listBackups();
        setBackups(res);
      } else if (tab === 'health') {
        const res = await phase14Api.getSystemHealth();
        setHealth(res);
      } else if (tab === 'maintenance') {
        const res = await phase14Api.getMaintenance();
        setMaintenance(res);
      } else if (tab === 'history') {
        const res = await phase14Api.listSettingsHistory();
        setHistory(res.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings section.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const categories: Array<{ key: SettingsTab; en: string; bn: string; icon: typeof Settings }> = [
    { key: 'business', en: 'Business Profile', bn: 'ব্যবসায়িক প্রোফাইল', icon: Building2 },
    { key: 'branding', en: 'Branding & Colors', bn: 'ব্র্যান্ডিং ও রঙ', icon: ImagePlus },
    { key: 'seo', en: 'Website, SEO & Social', bn: 'ওয়েবসাইট ও এসইও', icon: Settings },
    { key: 'localization', en: 'Localization & Tax', bn: 'ভাষা, মুদ্রা ও কর', icon: Database },
    { key: 'invoice', en: 'Invoice & Documents', bn: 'ইনভয়েস ও ডকুমেন্ট', icon: FileText },
    { key: 'sequences', en: 'Document Numbering', bn: 'নাম্বারিং সিকোয়েন্স', icon: Hash },
    { key: 'security', en: 'Security Policies', bn: 'নিরাপত্তা নীতিমালা', icon: ShieldCheck },
    { key: 'features', en: 'Feature Flags', bn: 'ফিচার ফ্ল্যাগ', icon: Flag },
    { key: 'integrations', en: 'Integrations', bn: 'ইন্টিগ্রেশন', icon: Plug },
    { key: 'storage', en: 'Storage & Cleanup', bn: 'স্টোরেজ ও ক্লিনআপ', icon: HardDrive },
    { key: 'backups', en: 'Backups & Guidance', bn: 'ব্যাকআপ ও ইতিহাস', icon: Archive },
    { key: 'health', en: 'System Health & Info', bn: 'সিস্টেম হেলথ', icon: Activity },
    { key: 'maintenance', en: 'Maintenance Mode', bn: 'রক্ষণাবেক্ষণ মোড', icon: ShieldAlert },
    { key: 'history', en: 'Change History', bn: 'পরিবর্তনের ইতিহাস', icon: History },
  ];

  const groupMap: Record<string, string[]> = {
    business: ['business'],
    branding: ['branding'],
    seo: ['website', 'seo'],
    localization: ['localization', 'currency', 'tax'],
    security: ['security', 'notifications'],
  };

  const visibleSettings = useMemo(() => {
    const groups = groupMap[tab] ?? [];
    const q = searchTerm.trim().toLowerCase();
    return allSettings.filter((s) => {
      if (!groups.includes(s.settingGroup)) return false;
      if (!q) return true;
      return (
        s.settingKey.toLowerCase().includes(q) ||
        s.labelEn.toLowerCase().includes(q) ||
        s.labelBn.toLowerCase().includes(q)
      );
    });
  }, [allSettings, tab, searchTerm]);

  const handleSaveSettings = async () => {
    const updates = visibleSettings
      .filter((s) => !s.envOverrideActive && (drafts[s.settingKey] ?? '') !== (s.value ?? ''))
      .map((s) => ({ settingKey: s.settingKey, value: drafts[s.settingKey] ?? '' }));
    if (updates.length === 0) {
      setNotice(isBn ? 'কোনো পরিবর্তন পাওয়া যায়নি।' : 'No modified settings to save.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const res = await phase14Api.updateSettings(updates);
      setNotice(
        isBn
          ? `${res.updatedKeys.length}টি সেটিং সংরক্ষিত হয়েছে।`
          : `Saved ${res.updatedKeys.length} setting(s) with version history.`,
      );
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleBrandingUpload = async (kind: 'logo' | 'favicon', file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      await phase14Api.uploadBrandingAsset(kind, file);
      setNotice(isBn ? 'ব্র্যান্ডিং ফাইল আপলোড সম্পন্ন।' : `${kind} uploaded safely.`);
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Branding upload failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Settings className="w-5 h-5 text-[#F28C28]" />
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'ব্যবসায়িক সেটিংস ও সিস্টেম কনফিগারেশন' : 'Business Settings & System Configuration'}
            </h2>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'অগ্রাধিকার: Environment > Installer > Database > Defaults'
                : 'Precedence: Environment > Installer > Database > Defaults'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadTab()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {notice ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-2 space-y-0.5 h-fit">
          {categories.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setTab(c.key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-left cursor-pointer ${
                  tab === c.key ? 'bg-[#142B4A] text-white' : 'text-[#142B4A] hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${tab === c.key ? 'text-[#F28C28]' : 'text-slate-500'}`} />
                <span className="truncate">{isBn ? c.bn : c.en}</span>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-9 space-y-4">
          {['business', 'branding', 'seo', 'localization', 'security'].includes(tab) ? (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={isBn ? 'সেটিং খুঁজুন...' : 'Filter settings...'}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveSettings()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isBn ? 'পরিবর্তন সংরক্ষণ' : 'Save Changes'}</span>
                </button>
              </div>

              {tab === 'branding' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold text-[#142B4A]">
                      {isBn ? 'লোগো আপলোড (PNG/JPG/WebP/Safe SVG)' : 'Upload Logo (PNG/JPG/WebP/Safe SVG)'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => void handleBrandingUpload('logo', e.target.files?.[0])}
                      className="block w-full text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#142B4A]">
                      {isBn ? 'ফেভিকন আপলোড (ICO/PNG/SVG)' : 'Upload Favicon (ICO/PNG/SVG)'}
                    </span>
                    <input
                      type="file"
                      accept="image/x-icon,image/png,image/svg+xml"
                      onChange={(e) => void handleBrandingUpload('favicon', e.target.files?.[0])}
                      className="block w-full text-xs"
                    />
                  </label>
                </div>
              ) : null}

              <div className="space-y-3">
                {visibleSettings.map((s) => (
                  <div key={s.settingKey} className="border-b border-slate-100 pb-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="text-xs font-semibold text-[#142B4A]">
                        {isBn ? s.labelBn : s.labelEn}
                      </label>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                          {s.source}
                        </span>
                        {s.requiresReauth ? (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Re-auth</span>
                        ) : null}
                      </div>
                    </div>
                    {s.valueType === 'boolean' ? (
                      <select
                        disabled={s.envOverrideActive}
                        value={drafts[s.settingKey] ?? 'false'}
                        onChange={(e) => setDrafts({ ...drafts, [s.settingKey]: e.target.value })}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-xs disabled:bg-slate-100"
                      >
                        <option value="true">Enabled</option>
                        <option value="false">Disabled</option>
                      </select>
                    ) : (
                      <input
                        type={s.valueType === 'number' ? 'number' : 'text'}
                        disabled={s.envOverrideActive}
                        value={drafts[s.settingKey] ?? ''}
                        onChange={(e) => setDrafts({ ...drafts, [s.settingKey]: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs disabled:bg-slate-100"
                      />
                    )}
                    <p className="text-[11px] text-slate-500">
                      {isBn ? s.descriptionBn || s.descriptionEn : s.descriptionEn}
                    </p>
                  </div>
                ))}
                {visibleSettings.length === 0 ? (
                  <ErpEmptyState
                    title={isBn ? 'কোনো সেটিং পাওয়া যায়নি' : 'No Settings Found'}
                    description={isBn ? 'MySQL সংযুক্ত হলে সেটিংস তালিকা লোড হবে।' : 'Settings load once live MySQL is connected.'}
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          {tab === 'invoice' && invoiceCfg ? (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold">Legal Business Name</span>
                  <input
                    value={String(invoiceCfg.businessLegalName ?? '')}
                    onChange={(e) => setInvoiceCfg({ ...invoiceCfg, businessLegalName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Tax / BIN Registration No.</span>
                  <input
                    value={String(invoiceCfg.taxRegistrationNumber ?? '')}
                    onChange={(e) => setInvoiceCfg({ ...invoiceCfg, taxRegistrationNumber: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Default Tax Rate (%)</span>
                  <input
                    type="number"
                    value={Number(invoiceCfg.defaultTaxRate ?? 0)}
                    onChange={(e) => setInvoiceCfg({ ...invoiceCfg, defaultTaxRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Paper Size</span>
                  <select
                    value={String(invoiceCfg.paperSize ?? 'A4')}
                    onChange={(e) => setInvoiceCfg({ ...invoiceCfg, paperSize: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="A4">A4</option>
                    <option value="Letter">Letter</option>
                    <option value="A5">A5</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold">Footer Note (EN)</span>
                  <input
                    value={String(invoiceCfg.footerNoteEn ?? '')}
                    onChange={(e) => setInvoiceCfg({ ...invoiceCfg, footerNoteEn: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold">Footer Note (BN)</span>
                  <input
                    value={String(invoiceCfg.footerNoteBn ?? '')}
                    onChange={(e) => setInvoiceCfg({ ...invoiceCfg, footerNoteBn: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await phase14Api.updateInvoiceSettings(invoiceCfg);
                    setNotice('Invoice template settings saved.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Save failed.');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                {isBn ? 'ইনভয়েস সেটিং সংরক্ষণ' : 'Save Invoice Settings'}
              </button>
            </div>
          ) : null}

          {tab === 'sequences' ? (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="text-left p-3">Sequence</th>
                    <th className="text-left p-3">Year</th>
                    <th className="text-left p-3">Prefix</th>
                    <th className="text-right p-3">Current Counter</th>
                    <th className="text-right p-3">Pad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sequences.map((seq) => (
                    <tr key={seq.id}>
                      <td className="p-3 font-mono text-[#142B4A]">{seq.sequenceKey}</td>
                      <td className="p-3 tabular-nums">{seq.currentYear}</td>
                      <td className="p-3 font-mono font-semibold">{seq.prefix}</td>
                      <td className="p-3 text-right tabular-nums">{seq.lastNumber}</td>
                      <td className="p-3 text-right tabular-nums">{seq.paddingLength}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="p-3 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-200">
                {isBn
                  ? 'নিরাপত্তার জন্য সিকোয়েন্স কাউন্টার রিসেট করা যায় না।'
                  : 'Counters never reset automatically to guarantee duplicate-free commercial numbering.'}
              </div>
            </div>
          ) : null}

          {tab === 'features' ? (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {flags.map((f) => (
                <div key={f.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold font-mono text-[#142B4A]">{f.flagKey}</div>
                    <div className="text-[11px] text-slate-500">{f.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await phase14Api.toggleFeatureFlag(f.flagKey, !f.isEnabled);
                      await loadTab();
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      f.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.isEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {tab === 'integrations' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {integrations.map((intg) => (
                <div key={intg.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-bold text-[#142B4A]">
                      {isBn ? intg.displayNameBn : intg.displayNameEn}
                    </div>
                    <ErpStatusBadge
                      status={intg.status === 'configured' ? 'active' : 'pending'}
                      label={intg.status}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {intg.providerName} · Mode: {intg.mode}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {intg.envKeys.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {tab === 'storage' && storage ? (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#142B4A]">
                    {isBn ? 'লোকাল স্টোরেজ ব্যবহার' : 'Actual Filesystem Storage Metrics'}
                  </h3>
                  <span className="text-xs font-bold tabular-nums text-[#F28C28]">
                    {formatBytes(storage.totalBytes)}
                  </span>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="text-left py-2">Directory</th>
                      <th className="text-left py-2">Relative Root</th>
                      <th className="text-right py-2">Files</th>
                      <th className="text-right py-2">Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {storage.items.map((d) => (
                      <tr key={d.key}>
                        <td className="py-2 font-medium text-[#142B4A]">{d.label}</td>
                        <td className="py-2 font-mono text-slate-500">{d.relativeRoot}</td>
                        <td className="py-2 text-right tabular-nums">{d.fileCount}</td>
                        <td className="py-2 text-right tabular-nums">{formatBytes(d.totalBytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-[11px] text-slate-500">{storage.note}</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await phase14Api.runRetentionDryRun(90);
                    setDryRun(res);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  {isBn ? '৯০ দিনের ড্রাই-রান ক্লিনআপ চেক' : 'Run 90-Day Retention Dry-Run'}
                </button>
                {dryRun ? (
                  <div className="text-xs text-slate-700">
                    Eligible for cleanup (read-only dry run): {dryRun.eligibleReadNotifications} read notifications,{' '}
                    {dryRun.eligibleQueueRecords} old queue records, {dryRun.eligibleDeliveryLogs} delivery logs.
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {tab === 'backups' && backups ? (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 leading-relaxed">
                {backups.guidance.sharedHostingNote}
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center gap-3">
                <a
                  href="/api/v1/admin/settings/backups/export-config"
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold"
                >
                  {isBn ? 'স্যানিটাইজড কনফিগ JSON এক্সপোর্ট' : 'Export Sanitized Config JSON'}
                </a>
                <input
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder="cPanel SQL backup label..."
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs flex-1 min-w-[200px]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!backupLabel.trim()) return;
                    await phase14Api.recordBackupNote({
                      backupType: 'external_cpanel_recorded',
                      label: backupLabel.trim(),
                    });
                    setBackupLabel('');
                    await loadTab();
                  }}
                  className="px-4 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'নোট রেকর্ড করুন' : 'Log External Backup'}
                </button>
              </div>
              {backups.items.length === 0 ? (
                <ErpEmptyState title="No Backup Records" description="Record verified cPanel/phpMyAdmin backups or export sanitized config JSON." />
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="text-left p-3">Date</th>
                        <th className="text-left p-3">Type</th>
                        <th className="text-left p-3">Label</th>
                        <th className="text-left p-3">SHA-256</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {backups.items.map((b) => (
                        <tr key={b.id}>
                          <td className="p-3 tabular-nums">{new Date(b.createdAt).toLocaleString()}</td>
                          <td className="p-3">{b.backupType}</td>
                          <td className="p-3 font-medium text-[#142B4A]">{b.label}</td>
                          <td className="p-3 font-mono text-[10px] text-slate-500">{b.checksumSha256?.slice(0, 16) || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {tab === 'health' && health ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2 text-xs">
                <h3 className="text-sm font-bold text-[#142B4A]">Runtime & Platform</h3>
                <div>Node: {health.runtime.nodeVersion} ({health.runtime.platform})</div>
                <div>Environment: {health.runtime.environment}</div>
                <div>Uptime: {health.runtime.uptimeSeconds}s</div>
                <div>Memory RSS: {formatBytes(health.runtime.memoryRssBytes)}</div>
                <div>Modules: {health.platform.modulesCount} · Roles: {health.platform.rolesCount}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2 text-xs">
                <h3 className="text-sm font-bold text-[#142B4A]">Database & Integrations</h3>
                <div>
                  DB Status: <ErpStatusBadge status={health.database.status === 'ready' ? 'active' : 'failed'} label={health.database.status} />
                </div>
                <div>Migrations Loaded: {health.database.migrationsTotal}</div>
                <div>SMTP Configured: {health.integrations.smtpConfigured ? 'Yes' : 'No'}</div>
                <div>SMS Configured: {health.integrations.smsConfigured ? 'Yes' : 'No'}</div>
                <div>WhatsApp API Configured: {health.integrations.whatsappApiConfigured ? 'Yes' : 'No'}</div>
                <div>Encryption Key Ready: {health.integrations.encryptionKeyConfigured ? 'Yes' : 'No'}</div>
              </div>
            </div>
          ) : null}

          {tab === 'maintenance' && maintenance ? (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#142B4A]">
                    {isBn ? 'নিয়ন্ত্রিত রক্ষণাবেক্ষণ মোড' : 'Controlled Maintenance Mode'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Env override: <span className="font-mono">{maintenance.envOverride}</span>
                  </p>
                </div>
                <ErpStatusBadge
                  status={maintenance.isEnabled ? 'pending' : 'active'}
                  label={maintenance.isEnabled ? 'MAINTENANCE ON' : 'ONLINE'}
                />
              </div>
              <textarea
                rows={2}
                value={maintenance.messageEn}
                onChange={(e) => setMaintenance({ ...maintenance, messageEn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <textarea
                rows={2}
                value={maintenance.messageBn}
                onChange={(e) => setMaintenance({ ...maintenance, messageBn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const updated = await phase14Api.setMaintenance({
                      isEnabled: !maintenance.isEnabled,
                      messageEn: maintenance.messageEn,
                      messageBn: maintenance.messageBn,
                    });
                    setMaintenance(updated);
                    setNotice(
                      updated.isEnabled
                        ? 'Maintenance mode activated (staff recovery routes remain accessible).'
                        : 'Maintenance mode disabled.',
                    );
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Re-authentication may be required.');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                {maintenance.isEnabled ? 'Disable Maintenance Mode' : 'Enable Maintenance Mode'}
              </button>
            </div>
          ) : null}

          {tab === 'history' ? (
            history.length === 0 ? (
              <ErpEmptyState title="No Change History" description="Settings edits are logged here with masked secret values." />
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="text-left p-3">Time</th>
                      <th className="text-left p-3">Key</th>
                      <th className="text-left p-3">Ver</th>
                      <th className="text-left p-3">Old</th>
                      <th className="text-left p-3">New</th>
                      <th className="text-left p-3">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="p-3 tabular-nums">{new Date(h.createdAt).toLocaleString()}</td>
                        <td className="p-3 font-mono">{h.settingKey}</td>
                        <td className="p-3 tabular-nums">v{h.versionNumber}</td>
                        <td className="p-3 text-slate-500 max-w-[140px] truncate">{h.oldValueMasked ?? '—'}</td>
                        <td className="p-3 text-[#142B4A] max-w-[140px] truncate">{h.newValueMasked ?? '—'}</td>
                        <td className="p-3">{h.changedByName || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
