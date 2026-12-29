import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  CheckCircle2,
  Database,
  History,
  KeyRound,
  LifeBuoy,
  Loader2,
  Palette,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import {
  updatesApi,
  type InstalledTargetInfo,
  type TrustedPublisherRecord,
  type UpdateBackupReferenceRecord,
  type UpdateChannel,
  type UpdateOperationRecord,
  type UpdateOverviewPayload,
  type UpdatePlanRecord,
  type UpdateRecoveryRecord,
  type UpdateZipValidationResponse,
} from '../../../services/updatesApi';

type UpdatesTab =
  | 'overview'
  | 'core'
  | 'modules'
  | 'themes'
  | 'manual'
  | 'history'
  | 'settings'
  | 'recovery';

const STATUS_STYLE: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  synchronized: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  up_to_date: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  update_available: 'bg-amber-50 text-amber-800 border-amber-200',
  unknown_unavailable: 'bg-slate-100 text-slate-700 border-slate-300',
  pending_migrations: 'bg-amber-50 text-amber-800 border-amber-200',
  failed: 'bg-red-50 text-red-800 border-red-200',
  recovery_required: 'bg-red-50 text-red-800 border-red-200',
  incompatible: 'bg-red-50 text-red-800 border-red-200',
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  revoked: 'bg-red-50 text-red-800 border-red-200',
  rotated: 'bg-amber-50 text-amber-800 border-amber-200',
};

export function UpdatesManagerView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [tab, setTab] = useState<UpdatesTab>('overview');
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error' | 'warning'; text: string } | null>(
    null,
  );
  const [overview, setOverview] = useState<UpdateOverviewPayload | null>(null);
  const [historyOps, setHistoryOps] = useState<UpdateOperationRecord[]>([]);
  const [historyBackups, setHistoryBackups] = useState<UpdateBackupReferenceRecord[]>([]);
  const [publishers, setPublishers] = useState<TrustedPublisherRecord[]>([]);
  const [recoveryRecords, setRecoveryRecords] = useState<UpdateRecoveryRecord[]>([]);

  // Manual ZIP upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [validationResult, setValidationResult] = useState<UpdateZipValidationResponse | null>(null);

  // Plan & Execution modal state
  const [activePlan, setActivePlan] = useState<UpdatePlanRecord | null>(null);
  const [manualBackupConfirmed, setManualBackupConfirmed] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [activeOperation, setActiveOperation] = useState<UpdateOperationRecord | null>(null);

  // Settings form state
  const [channelDraft, setChannelDraft] = useState<UpdateChannel>('stable');
  const [freqDraft, setFreqDraft] = useState<'manual' | 'daily' | 'weekly'>('manual');
  const [savingSettings, setSavingSettings] = useState(false);

  // Health check result
  const [healthResult, setHealthResult] = useState<{
    passed: boolean;
    checkedAt: string;
    checks: Array<{ key: string; status: string; message: string }>;
  } | null>(null);

  // Changelog drawer
  const [changelogTarget, setChangelogTarget] = useState<InstalledTargetInfo | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await updatesApi.getOverview();
      setOverview(data);
      setChannelDraft(data.settings.releaseChannel);
      setFreqDraft(data.settings.checkFrequency);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : isBn ? 'আপডেট তথ্য লোড করা যায়নি।' : 'Failed to load update center status.',
      });
    } finally {
      setLoading(false);
    }
  }, [isBn]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'history') {
      void updatesApi
        .getHistory()
        .then((h) => {
          setHistoryOps(h.operations);
          setHistoryBackups(h.backups);
        })
        .catch(() => undefined);
    }
    if (tab === 'settings') {
      void updatesApi
        .listPublishers()
        .then((p) => setPublishers(p))
        .catch(() => undefined);
    }
    if (tab === 'recovery') {
      void updatesApi
        .getRecovery()
        .then((r) => setRecoveryRecords(r.records))
        .catch(() => undefined);
    }
  }, [tab]);

  // Poll active in-progress operation until settled
  useEffect(() => {
    if (!activeOperation) return;
    const settled = ['completed', 'failed', 'rolled_back', 'recovery_required'];
    if (settled.includes(activeOperation.state)) return;
    const timer = window.setInterval(async () => {
      try {
        const latest = await updatesApi.getOperation(activeOperation.operationId);
        setActiveOperation(latest);
        if (settled.includes(latest.state)) {
          window.clearInterval(timer);
          void loadOverview();
        }
      } catch {
        window.clearInterval(timer);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [activeOperation, loadOverview]);

  const handleCheckUpdates = async () => {
    setChecking(true);
    setBanner(null);
    try {
      const res = await updatesApi.checkForUpdates();
      if (!res.remoteConfigured) {
        setBanner({
          kind: 'warning',
          text: isBn
            ? 'কোনো বিশ্বস্ত রিমোট আপডেট রিপোজিটরি কনফিগার করা হয়নি। ম্যানুয়াল জিপ আপলোড ব্যবহার করুন।'
            : 'No trusted remote update repository is configured. Use Manual Signed ZIP Update or configure a trusted HTTPS repository.',
        });
      } else {
        setBanner({
          kind: 'success',
          text: isBn
            ? `আপডেট যাচাই সম্পন্ন (${res.newReleasesCount}টি নতুন রিলিজ পাওয়া গেছে)।`
            : `Update check completed (${res.newReleasesCount} eligible release(s) discovered).`,
        });
      }
      await loadOverview();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to check for updates.',
      });
    } finally {
      setChecking(false);
    }
  };

  const handleUploadValidate = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setBanner(null);
    setValidationResult(null);
    try {
      const result = await updatesApi.uploadAndValidateZip(selectedFile);
      setValidationResult(result);
      if (result.report.valid) {
        setBanner({
          kind: 'success',
          text: isBn
            ? 'প্যাকেজ যাচাই সফল এবং স্টেজ করা হয়েছে। আপডেট প্ল্যান তৈরি করতে পারেন।'
            : 'Update package verified and staged. You may now generate an update plan.',
        });
        await loadOverview();
      } else {
        setBanner({
          kind: 'error',
          text: result.report.errors[0] || 'Update package validation failed.',
        });
      }
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Upload validation failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleCreatePlanForTargets = async (
    targets: Array<{ targetType: 'core' | 'module' | 'theme'; targetId: string; releaseId: string }>,
  ) => {
    setBanner(null);
    try {
      const plan = await updatesApi.createPlan(targets);
      setActivePlan(plan);
      setManualBackupConfirmed(false);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate update plan.',
      });
    }
  };

  const handleExecutePlan = async () => {
    if (!activePlan) return;
    setExecuting(true);
    setBanner(null);
    try {
      const op = await updatesApi.executePlan(activePlan.planId, {
        manualBackupConfirmed,
      });
      setActiveOperation(op);
      setActivePlan(null);
      setBanner({
        kind: op.state === 'completed' ? 'success' : 'error',
        text: op.progressMessage,
      });
      await loadOverview();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Update execution failed.',
      });
    } finally {
      setExecuting(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setBanner(null);
    try {
      await updatesApi.updateSettings({
        releaseChannel: channelDraft,
        checkFrequency: freqDraft,
      });
      setBanner({
        kind: 'success',
        text: isBn ? 'আপডেট সেটিংস সংরক্ষিত হয়েছে।' : 'Update settings saved.',
      });
      await loadOverview();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to save update settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const coreTargets = useMemo(
    () => (overview?.targets ?? []).filter((t) => t.targetType === 'core'),
    [overview],
  );
  const moduleTargets = useMemo(
    () => (overview?.targets ?? []).filter((t) => t.targetType === 'module'),
    [overview],
  );
  const themeTargets = useMemo(
    () => (overview?.targets ?? []).filter((t) => t.targetType === 'theme'),
    [overview],
  );

  const tabs: Array<{ id: UpdatesTab; labelEn: string; labelBn: string; icon: typeof RefreshCw }> = [
    { id: 'overview', labelEn: 'Overview', labelBn: 'ওভারভিউ', icon: Server },
    { id: 'core', labelEn: 'Core Updates', labelBn: 'কোর আপডেট', icon: ShieldCheck },
    { id: 'modules', labelEn: 'Module Updates', labelBn: 'মডিউল আপডেট', icon: Blocks },
    { id: 'themes', labelEn: 'Theme Updates', labelBn: 'থিম আপডেট', icon: Palette },
    { id: 'manual', labelEn: 'Manual ZIP Update', labelBn: 'ম্যানুয়াল জিপ', icon: Upload },
    { id: 'history', labelEn: 'Update History', labelBn: 'ইতিহাস', icon: History },
    { id: 'settings', labelEn: 'Update Settings', labelBn: 'সেটিংস', icon: Settings },
    { id: 'recovery', labelEn: 'Recovery', labelBn: 'রিকভারি', icon: LifeBuoy },
  ];

  const renderTargetTable = (items: InstalledTargetInfo[]) => (
    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
          <tr>
            <th className="py-3 px-4">{isBn ? 'নাম' : 'Component'}</th>
            <th className="py-3 px-4">{isBn ? 'ইনস্টলড ভার্সন' : 'Installed'}</th>
            <th className="py-3 px-4">{isBn ? 'আপডেট কৌশল' : 'Strategy'}</th>
            <th className="py-3 px-4">{isBn ? 'অবস্থা' : 'Status'}</th>
            <th className="py-3 px-4 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => {
            const avail = item.availableUpdate;
            return (
              <tr key={`${item.targetType}:${item.targetId}`} className="hover:bg-slate-50/60">
                <td className="py-3.5 px-4">
                  <div className="font-semibold text-[#142B4A]">
                    {isBn ? item.displayName.bn : item.displayName.en}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{item.targetId}</div>
                </td>
                <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                  v{item.installedVersion}
                </td>
                <td className="py-3.5 px-4">
                  <div className="text-xs font-medium text-slate-700">
                    {item.executionMode === 'assisted_manual'
                      ? isBn
                        ? 'সহায়তামূলক ম্যানুয়াল (cPanel)'
                        : 'Assisted Manual (cPanel)'
                      : item.executionMode === 'staged_restart'
                        ? isBn
                          ? 'স্টেজড রিস্টার্ট'
                          : 'Staged Restart'
                        : isBn
                          ? 'স্বতন্ত্র প্যাকেজ'
                          : 'Independent Package'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 max-w-xs">
                    {item.updateSupportNote}
                  </div>
                </td>
                <td className="py-3.5 px-4">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-medium ${STATUS_STYLE[item.availabilityStatus] ?? 'bg-slate-100 text-slate-700 border-slate-200'}`}
                  >
                    {avail
                      ? isBn
                        ? `আপডেট উপলব্ধ: v${avail.version}`
                        : `Update v${avail.version}`
                      : isBn
                        ? 'আপ-টু-ডেট'
                        : 'Up to date'}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                  {avail && (
                    <>
                      <button
                        type="button"
                        onClick={() => setChangelogTarget(item)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer"
                      >
                        {isBn ? 'চেঞ্জলগ' : 'Changelog'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCreatePlanForTargets([
                            {
                              targetType: item.targetType,
                              targetId: item.targetId,
                              releaseId: avail.releaseId,
                            },
                          ])
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-medium hover:bg-[#0F213A] cursor-pointer"
                      >
                        {isBn ? 'আপডেট প্ল্যান' : 'Plan Update'}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#142B4A] flex items-center gap-2.5">
            <RefreshCw className="w-6 h-6 text-[#F28C28]" />
            <span>{isBn ? 'কেন্দ্রীয় আপডেট সেন্টার' : 'Central Update Center'}</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isBn
              ? 'কোর, মডিউল এবং থিমের ভার্সন, স্বাক্ষরিত প্যাকেজ, আপডেট প্ল্যান এবং রিকভারি নিরাপদভাবে পরিচালনা করুন।'
              : 'Manage core, module, and theme versions, signed update packages, upgrade plans, and safe recovery.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCheckUpdates()}
          disabled={checking}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium hover:bg-[#0F213A] disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          <span>{isBn ? 'আপডেট পরীক্ষা করুন' : 'Check for Updates'}</span>
        </button>
      </div>

      {/* Banner */}
      {banner && (
        <div
          className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-sm ${
            banner.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.kind === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {banner.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : banner.kind === 'warning' ? (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#142B4A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#142B4A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isBn ? t.labelBn : t.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Active Operation Progress Card */}
      {activeOperation && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-[#142B4A]">
              {isBn ? 'আপডেট অপারেশন' : 'Update Operation'}: {activeOperation.operationId}
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${STATUS_STYLE[activeOperation.state] ?? 'bg-slate-100 text-slate-700 border-slate-200'}`}
            >
              {activeOperation.state}
            </span>
          </div>
          <p className="text-sm text-slate-600">{activeOperation.progressMessage}</p>
          <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
            {activeOperation.progressPct !== null ? (
              <div
                className="bg-[#F28C28] h-full transition-all"
                style={{ width: `${Math.min(100, Math.max(5, activeOperation.progressPct))}%` }}
              />
            ) : (
              <div className="bg-[#142B4A]/70 h-full w-1/3 animate-pulse" />
            )}
          </div>
          {activeOperation.rollbackGuidance.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
              {activeOperation.rollbackGuidance.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {loading && !overview ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{isBn ? 'লোড হচ্ছে...' : 'Loading Update Center...'}</span>
        </div>
      ) : overview ? (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              {!overview.remoteRepositoryConfigured && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                  <div className="text-sm text-amber-900">
                    <div className="font-semibold">
                      {isBn
                        ? 'রিমোট আপডেট রিপোজিটরি কনফিগার করা হয়নি'
                        : 'Remote Update Repository Not Configured'}
                    </div>
                    <p className="mt-1 text-amber-800">
                      {isBn
                        ? 'কোনো বিশ্বস্ত রিমোট আপডেট সার্ভার যুক্ত করা হয়নি। স্বতন্ত্র প্যাকেজ আপডেটের জন্য "ম্যানুয়াল জিপ" ট্যাব ব্যবহার করুন।'
                        : 'No trusted remote HTTPS update repository is configured. Upload verified signed ZIP packages under Manual ZIP Update.'}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">{isBn ? 'চলমান কোর ভার্সন' : 'Running Core Version'}</div>
                  <div className="text-xl font-bold text-[#142B4A] mt-1">
                    v{overview.versions.runningAppVersion}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {isBn ? 'চ্যানেল' : 'Channel'}: {overview.versions.releaseChannel}
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">{isBn ? 'স্কিমা ভার্সন (প্রত্যাশিত / প্রয়োগকৃত)' : 'Schema (Expected / Applied)'}</div>
                  <div className="text-xl font-bold text-[#142B4A] mt-1 font-mono">
                    {overview.versions.expectedSchemaVersion} /{' '}
                    {overview.versions.actualAppliedSchemaVersion ?? (isBn ? 'অজানা' : 'unknown')}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                    <Database className="w-3.5 h-3.5" />
                    <span>{overview.versions.schemaStatus}</span>
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">{isBn ? 'উপলব্ধ আপডেট' : 'Available Updates'}</div>
                  <div className="text-xl font-bold text-[#142B4A] mt-1">
                    {overview.summary.availableUpdatesCount}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {overview.targets.length} {isBn ? 'ট্র্যাককৃত কম্পোনেন্ট' : 'tracked components'}
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">{isBn ? 'রিকভারি ও মেইনটেনেন্স' : 'Recovery & Maintenance'}</div>
                  <div className="text-xl font-bold text-[#142B4A] mt-1">
                    {overview.summary.pendingRecoveryCount}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {overview.maintenance.active
                      ? isBn
                        ? 'মেইনটেনেন্স মোড সক্রিয়'
                        : 'Maintenance active'
                      : isBn
                        ? 'স্বাভাবিক পরিচালনা'
                        : 'Normal operation'}
                  </div>
                </div>
              </div>

              {overview.versions.warnings.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-semibold uppercase text-slate-600">
                    {isBn ? 'ভার্সন ও স্কিমা সতর্কতা' : 'Version & Schema Notices'}
                  </div>
                  {overview.versions.warnings.map((w, idx) => (
                    <div key={idx} className="text-xs text-slate-700">
                      • {w}
                    </div>
                  ))}
                </div>
              )}

              {renderTargetTable(overview.targets.slice(0, 8))}
            </div>
          )}

          {tab === 'core' && (
            <div className="space-y-4">
              {renderTargetTable(coreTargets)}
              <div className="bg-white rounded-xl border border-slate-200 p-5 text-sm text-slate-700 space-y-2">
                <h3 className="font-semibold text-[#142B4A]">
                  {isBn ? 'cPanel নিরাপদ কোর আপডেট প্রক্রিয়া' : 'Safe cPanel Core Update Workflow'}
                </h3>
                <ol className="list-decimal pl-5 space-y-1 text-xs">
                  <li>Take a full MySQL database backup in cPanel / phpMyAdmin before applying schema upgrades.</li>
                  <li>Upload and validate the signed core release ZIP package in Manual ZIP Update.</li>
                  <li>Apply additive database migrations (<code>deployment/sql/colorlab_printers_phase20_upgrade.sql</code>).</li>
                  <li>Deploy updated build output without overwriting <code>.env</code>, <code>storage/</code>, or uploaded media.</li>
                  <li>Restart the Node.js application in cPanel Setup Node.js App and verify health endpoints.</li>
                </ol>
              </div>
            </div>
          )}

          {tab === 'modules' && renderTargetTable(moduleTargets)}
          {tab === 'themes' && renderTargetTable(themeTargets)}

          {tab === 'manual' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 max-w-2xl">
              <h2 className="text-lg font-semibold text-[#142B4A]">
                {isBn ? 'স্বাক্ষরিত আপডেট জিপ যাচাই ও স্টেজিং' : 'Validate & Stage Signed Update ZIP'}
              </h2>
              <p className="text-xs text-slate-600">
                {isBn
                  ? `সর্বোচ্চ ফাইল সাইজ: ${overview.settings.maxPackageMb} MB। প্যাকেজে release.json, payload/, checksums.json এবং স্বাক্ষর থাকতে হবে।`
                  : `Max package size: ${overview.settings.maxPackageMb} MB. Archives must include release.json, payload/, checksums.json, and a trusted Ed25519 signature.`}
              </p>
              <input
                type="file"
                accept=".zip"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#142B4A] file:text-white hover:file:bg-[#0F213A]"
              />
              <button
                type="button"
                disabled={!selectedFile || uploading}
                onClick={() => void handleUploadValidate()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F28C28] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{isBn ? 'প্যাকেজ যাচাই করুন' : 'Validate & Stage Package'}</span>
              </button>

              {validationResult && (
                <div
                  className={`rounded-xl border p-4 text-xs space-y-2 ${
                    validationResult.report.valid
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="font-semibold">
                    {validationResult.report.valid
                      ? 'Package validated and staged'
                      : 'Package rejected'}
                  </div>
                  <div>Trust: {validationResult.report.trust.status} — {validationResult.report.trust.reason}</div>
                  {validationResult.report.errors.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1">
                      {validationResult.report.errors.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  )}
                  {validationResult.release && validationResult.report.valid && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCreatePlanForTargets([
                          {
                            targetType: validationResult.release!.targetType,
                            targetId: validationResult.release!.targetId,
                            releaseId: validationResult.release!.releaseId,
                          },
                        ])
                      }
                      className="mt-2 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                    >
                      {isBn ? 'আপডেট প্ল্যান তৈরি করুন' : 'Create Update Plan'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Operation</th>
                      <th className="py-3 px-4">Target</th>
                      <th className="py-3 px-4">Version</th>
                      <th className="py-3 px-4">State</th>
                      <th className="py-3 px-4">Started</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyOps.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 text-xs">
                          {isBn ? 'এখনও কোনো আপডেট অপারেশন রেকর্ড নেই।' : 'No update operations recorded yet.'}
                        </td>
                      </tr>
                    ) : (
                      historyOps.map((op) => (
                        <tr key={op.operationId}>
                          <td className="py-3 px-4 font-mono text-xs">{op.operationId}</td>
                          <td className="py-3 px-4">{op.targetType}: {op.targetId}</td>
                          <td className="py-3 px-4 font-mono text-xs">
                            {op.fromVersion ?? '-'} → {op.toVersion ?? '-'}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full border text-xs ${STATUS_STYLE[op.state] ?? 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                              {op.state}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">{op.startedAt}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {historyBackups.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase text-slate-600">
                    Backup Snapshots ({historyBackups.length})
                  </div>
                  {historyBackups.map((b) => (
                    <div key={b.backupId} className="text-xs flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
                      <span className="font-mono">{b.backupId} ({b.backupType})</span>
                      <span className="text-slate-500">
                        {b.fullDatabaseBackupVerified ? 'Full DB Verified' : 'Config Snapshot Only'} • {b.sizeBytes} bytes
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 max-w-xl">
                <h2 className="text-lg font-semibold text-[#142B4A]">
                  {isBn ? 'আপডেট নীতি ও চ্যানেল' : 'Update Policy & Channel'}
                </h2>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isBn ? 'রিলিজ চ্যানেল' : 'Release Channel'}
                  </label>
                  <select
                    value={channelDraft}
                    onChange={(e) => setChannelDraft(e.target.value as UpdateChannel)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="stable">Stable (Recommended)</option>
                    <option value="prerelease">Prerelease / RC</option>
                    <option value="beta">Beta</option>
                    <option value="alpha">Alpha</option>
                    <option value="development">Development</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isBn ? 'চেক করার ফ্রিকোয়েন্সি' : 'Check Frequency'}
                  </label>
                  <select
                    value={freqDraft}
                    onChange={(e) => setFreqDraft(e.target.value as 'manual' | 'daily' | 'weekly')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="manual">Manual only</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
                <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <div>Automatic Installation: <strong>Disabled (Locked for Production Safety)</strong></div>
                  <div className="mt-1">Signed Packages Required: <strong>{overview.settings.requireSignedPackages ? 'Yes' : 'No (Dev Override)'}</strong></div>
                  <div className="mt-1">Allowlisted Remote Hosts: <strong>{overview.settings.allowedRemoteHosts.join(', ') || 'None configured'}</strong></div>
                </div>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleSaveSettings()}
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingSettings ? 'Saving...' : isBn ? 'সেটিংস সংরক্ষণ করুন' : 'Save Settings'}
                </button>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 font-semibold text-[#142B4A]">
                  <KeyRound className="w-4 h-4 text-[#F28C28]" />
                  <span>{isBn ? 'বিশ্বস্ত পাবলিশার কী (Ed25519)' : 'Trusted Publisher Keys (Ed25519)'}</span>
                </div>
                {publishers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No trusted publisher public keys configured yet. Add keys via UPDATE_TRUSTED_PUBLIC_KEYS or the admin API.
                  </p>
                ) : (
                  publishers.map((p) => (
                    <div key={`${p.publisherId}:${p.keyId}`} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                      <div>
                        <div className="font-semibold text-[#142B4A]">{p.displayName} ({p.publisherId}:{p.keyId})</div>
                        <div className="text-slate-500">Targets: {p.allowedTargetTypes.join(', ')} • Status: {p.status}</div>
                      </div>
                      {p.status !== 'revoked' && (
                        <button
                          type="button"
                          onClick={() => void updatesApi.revokePublisherKey(p.publisherId, p.keyId).then(() => updatesApi.listPublishers().then(setPublishers))}
                          className="px-2.5 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'recovery' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void updatesApi.runHealthCheck().then(setHealthResult)}
                  className="px-3.5 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'হেলথ চেক চালান' : 'Run Health Check'}
                </button>
                <button
                  type="button"
                  onClick={() => void updatesApi.clearMaintenanceMode().then(() => loadOverview())}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#142B4A] cursor-pointer"
                >
                  {isBn ? 'মেইনটেনেন্স মোড বন্ধ করুন' : 'Disable Maintenance Mode'}
                </button>
                <button
                  type="button"
                  onClick={() => void updatesApi.clearStaleLock().then(() => loadOverview())}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#142B4A] cursor-pointer"
                >
                  {isBn ? 'স্টেল লক পরিষ্কার করুন' : 'Clear Stale Lock'}
                </button>
              </div>

              {healthResult && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                  <div className="font-semibold text-[#142B4A]">
                    Health Check: {healthResult.passed ? 'PASS' : 'ISSUES DETECTED'} ({healthResult.checkedAt})
                  </div>
                  {healthResult.checks.map((c) => (
                    <div key={c.key} className="flex justify-between gap-2 border-t border-slate-100 pt-1.5">
                      <span className="font-mono">{c.key}</span>
                      <span>[{c.status.toUpperCase()}] {c.message}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="font-semibold text-sm text-[#142B4A]">
                  {isBn ? 'রিকভারি রেকর্ড' : 'Recovery Records'}
                </div>
                {recoveryRecords.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {isBn ? 'কোনো অমীমাংসিত রিকভারি রেকর্ড নেই।' : 'No pending or historical recovery incidents.'}
                  </p>
                ) : (
                  recoveryRecords.map((r) => (
                    <div key={r.recoveryId} className="border-t border-slate-100 pt-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="font-semibold">{r.targetType}: {r.targetId} — {r.outcome}</span>
                        <span>{r.resolved ? 'Resolved' : 'Open'}</span>
                      </div>
                      <ul className="list-disc pl-4 text-slate-600">
                        {r.manualSteps.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                      {!r.resolved && (
                        <button
                          type="button"
                          onClick={() => void updatesApi.resolveRecovery(r.recoveryId, 'Verified manually by administrator.').then(() => updatesApi.getRecovery().then((x) => setRecoveryRecords(x.records)))}
                          className="mt-1 px-2.5 py-1 rounded bg-emerald-700 text-white cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Plan Confirmation Modal */}
      {activePlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'আপডেট প্ল্যান নিশ্চিত করুন' : 'Confirm Update Plan'}
            </h2>
            <div className="text-xs text-slate-600 space-y-1">
              {activePlan.steps.map((s) => (
                <div key={s.releaseId} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <strong>{s.order}. {s.targetType}:{s.targetId}</strong> ({s.fromVersion} → {s.toVersion}) — {s.executionMode}
                </div>
              ))}
            </div>
            {activePlan.blockers.length > 0 && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                {activePlan.blockers.map((b, i) => <div key={i}>• {b.message}</div>)}
              </div>
            )}
            {activePlan.requiresBackup && (
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualBackupConfirmed}
                  onChange={(e) => setManualBackupConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm I have taken a full MySQL database backup in cPanel/phpMyAdmin (required for core and migration updates).
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActivePlan(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!activePlan.valid || executing}
                onClick={() => void handleExecutePlan()}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {executing ? 'Executing...' : 'Confirm & Execute Update'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Changelog Modal */}
      {changelogTarget?.availableUpdate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-xl">
            <h2 className="text-lg font-bold text-[#142B4A]">
              {changelogTarget.displayName.en} — v{changelogTarget.availableUpdate.version}
            </h2>
            <p className="text-sm text-slate-700">{changelogTarget.availableUpdate.changelog.summary}</p>
            <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
              {changelogTarget.availableUpdate.changelog.changes.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setChangelogTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
