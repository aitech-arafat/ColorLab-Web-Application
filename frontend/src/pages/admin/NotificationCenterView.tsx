import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  FileCode2,
  ListChecks,
  Mail,
  MessageSquare,
  Play,
  RefreshCw,
  ScrollText,
  Send,
  Sliders,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { ErpEmptyState, ErpStatusBadge } from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import { phase14Api } from '../../services/phase14Api';
import type { NotificationItem } from '../../types/erp';
import type {
  NotificationDeliveryLogItem,
  NotificationEventRecord,
  NotificationOverviewData,
  NotificationProviderRecord,
  NotificationQueueItem,
  NotificationTemplateRecord,
} from '../../types/phase14';

type NotifTab = 'inbox' | 'events' | 'templates' | 'channels' | 'queue' | 'logs' | 'preferences';

export function NotificationCenterView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(
    'notifications.manage',
    'notifications.manage_events',
    'notifications.manage_templates',
    'notifications.manage_providers',
    'notifications.process_queue',
    'notifications.view_logs',
  );

  const [tab, setTab] = useState<NotifTab>('inbox');
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [overview, setOverview] = useState<NotificationOverviewData | null>(null);
  const [events, setEvents] = useState<NotificationEventRecord[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplateRecord[]>([]);
  const [providers, setProviders] = useState<NotificationProviderRecord[]>([]);
  const [queueItems, setQueueItems] = useState<NotificationQueueItem[]>([]);
  const [logs, setLogs] = useState<NotificationDeliveryLogItem[]>([]);
  const [prefs, setPrefs] = useState<Array<{ channel: string; isEnabled: boolean }>>([]);
  const [selectedTpl, setSelectedTpl] = useState<NotificationTemplateRecord | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [testEmail, setTestEmail] = useState('');
  const [smtpForm, setSmtpForm] = useState({
    host: '',
    port: 465,
    secure: true,
    user: '',
    password: '',
    fromEmail: '',
    fromName: 'ColorLab Printers',
    isEnabled: false,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await erpApi.listNotifications({ isRead: filter, page: 1, limit: 50 });
      setItems(res.items);
      setUnreadCount(res.unreadCount);
      if (canManage) {
        const ov = await phase14Api.getNotificationOverview().catch(() => null);
        if (ov) setOverview(ov);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [filter, canManage]);

  const loadTabData = useCallback(async () => {
    setError(null);
    setNotice(null);
    try {
      if (tab === 'inbox') await loadInbox();
      else if (tab === 'events') {
        const res = await phase14Api.listNotificationEvents();
        setEvents(res.items);
      } else if (tab === 'templates') {
        const res = await phase14Api.listNotificationTemplates();
        setTemplates(res.items);
        if (res.items.length > 0 && !selectedTpl) setSelectedTpl(res.items[0]);
      } else if (tab === 'channels') {
        const res = await phase14Api.listNotificationProviders();
        setProviders(res.items);
        const smtp = res.items.find((p) => p.channel === 'email');
        if (smtp) {
          setSmtpForm((prev) => ({
            ...prev,
            host: String(smtp.config.host ?? ''),
            port: Number(smtp.config.port ?? 465),
            secure: Boolean(smtp.config.secure ?? true),
            user: String(smtp.config.user ?? ''),
            fromEmail: String(smtp.config.fromEmail ?? ''),
            fromName: String(smtp.config.fromName ?? 'ColorLab Printers'),
            isEnabled: smtp.isEnabled,
          }));
        }
      } else if (tab === 'queue') {
        const res = await phase14Api.listNotificationQueue();
        setQueueItems(res.items);
      } else if (tab === 'logs') {
        const res = await phase14Api.listDeliveryLogs();
        setLogs(res.items);
      } else if (tab === 'preferences') {
        const res = await phase14Api.getMyPreferences();
        setPrefs(res.channels);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load section.');
    }
  }, [tab, loadInbox, selectedTpl]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  const tabs: Array<{ key: NotifTab; en: string; bn: string; icon: typeof Bell; adminOnly?: boolean }> = [
    { key: 'inbox', en: 'In-App Center', bn: 'ইন-অ্যাপ কেন্দ্র', icon: Bell },
    { key: 'events', en: 'Event Registry', bn: 'ইভেন্ট রেজিস্ট্রি', icon: ListChecks, adminOnly: true },
    { key: 'templates', en: 'Templates', bn: 'টেমপ্লেট', icon: FileCode2, adminOnly: true },
    { key: 'channels', en: 'Email / SMS / WA', bn: 'চ্যানেল ও SMTP', icon: Mail, adminOnly: true },
    { key: 'queue', en: 'Queue', bn: 'ডেলিভারি কিউ', icon: Play, adminOnly: true },
    { key: 'logs', en: 'Delivery Logs', bn: 'ডেলিভারি লগ', icon: ScrollText, adminOnly: true },
    { key: 'preferences', en: 'My Preferences', bn: 'আমার পছন্দ', icon: Sliders },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || canManage);

  const handlePreview = async () => {
    if (!selectedTpl) return;
    setError(null);
    try {
      const res = await phase14Api.previewNotificationTemplate({
        language,
        title: isBn ? selectedTpl.titleBn : selectedTpl.titleEn,
        subject: (isBn ? selectedTpl.subjectBn : selectedTpl.subjectEn) ?? undefined,
        body: isBn ? selectedTpl.bodyBn : selectedTpl.bodyEn,
        allowedVariables: selectedTpl.variables,
      });
      setPreviewHtml(res.htmlPreview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed.');
    }
  };

  const handleSaveTemplate = async () => {
    if (!selectedTpl) return;
    setError(null);
    setNotice(null);
    try {
      await phase14Api.updateNotificationTemplate(selectedTpl.id, {
        titleEn: selectedTpl.titleEn,
        titleBn: selectedTpl.titleBn,
        subjectEn: selectedTpl.subjectEn,
        subjectBn: selectedTpl.subjectBn,
        bodyEn: selectedTpl.bodyEn,
        bodyBn: selectedTpl.bodyBn,
        isActive: selectedTpl.isActive,
      });
      setNotice(isBn ? 'টেমপ্লেট সংরক্ষিত হয়েছে।' : 'Template saved with new version history.');
      await loadTabData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleToggleEvent = async (ev: NotificationEventRecord, field: 'isActive' | 'inAppEnabled' | 'emailEnabled') => {
    try {
      await phase14Api.updateNotificationEvent(ev.id, { [field]: !ev[field] });
      await loadTabData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update event.');
    }
  };

  const handleSaveSmtp = async () => {
    setError(null);
    setNotice(null);
    try {
      await phase14Api.updateSmtpProvider(smtpForm);
      setNotice(isBn ? 'SMTP কনফিগারেশন সংরক্ষিত হয়েছে।' : 'SMTP settings saved securely.');
      setSmtpForm((p) => ({ ...p, password: '' }));
      await loadTabData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SMTP settings.');
    }
  };

  const handleTestSmtp = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await phase14Api.testSmtpConnection();
      if (res.ok) setNotice(res.message);
      else setError(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SMTP connection test failed.');
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmail.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await phase14Api.sendTestEmail(testEmail.trim(), language);
      setNotice(isBn ? 'টেস্ট ইমেইল পাঠানো হয়েছে।' : `Test email sent to ${testEmail.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send test email.');
    }
  };

  const handleProcessQueue = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await phase14Api.processNotificationQueue(25);
      setNotice(
        `Processed ${res.claimedCount}: ${res.sentCount} sent, ${res.retriedCount} retried, ${res.failedCount} failed, ${res.skippedCount} skipped.`,
      );
      await loadTabData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Queue processing failed.');
    }
  };

  const handleTogglePref = async (channel: 'in_app' | 'email' | 'sms' | 'whatsapp') => {
    const existing = prefs.find((p) => p.channel === channel);
    const nextEnabled = existing ? !existing.isEnabled : false;
    try {
      await phase14Api.updateMyPreferences([{ channel, isEnabled: nextEnabled }]);
      await loadTabData();
      setNotice(isBn ? 'পছন্দ আপডেট হয়েছে।' : 'Preference updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update preference.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-[#F28C28]" />
            <div>
              <h2 className="text-lg font-bold text-[#142B4A]">
                {isBn ? 'নোটিফিকেশন ম্যানেজমেন্ট সেন্টার' : 'Notification Management Center'}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {isBn
                  ? `অপঠিত: ${unreadCount} · ইভেন্ট রেজিস্ট্রি: ${overview?.events.total ?? '—'}`
                  : `Unread: ${unreadCount} · Registered events: ${overview?.events.total ?? '—'}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadTabData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === t.key
                    ? 'bg-[#142B4A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{isBn ? t.bn : t.en}</span>
              </button>
            );
          })}
        </div>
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

      {tab === 'inbox' ? (
        <div className="space-y-4">
          {overview ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] text-slate-500">{isBn ? 'কিউ পেন্ডিং' : 'Queue Pending'}</div>
                <div className="text-xl font-bold text-[#142B4A] tabular-nums">{overview.queue.pending ?? 0}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] text-slate-500">{isBn ? 'কিউ পাঠানো' : 'Sent'}</div>
                <div className="text-xl font-bold text-emerald-700 tabular-nums">{overview.queue.sent ?? 0}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] text-slate-500">{isBn ? 'ব্যর্থ' : 'Failed'}</div>
                <div className="text-xl font-bold text-rose-700 tabular-nums">{overview.queue.failed ?? 0}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] text-slate-500">{isBn ? 'ইমেইল (SMTP)' : 'Email (SMTP)'}</div>
                <div className="text-sm font-bold text-[#142B4A]">
                  {overview.channels.email.configured
                    ? isBn ? 'কনফিগারকৃত' : 'Configured'
                    : isBn ? 'কনফিগার করা হয়নি' : 'Unconfigured'}
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {(['all', 'unread', 'read'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                    filter === f ? 'bg-[#142B4A] text-white' : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={async () => {
                await erpApi.markAllNotificationsRead();
                await loadInbox();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#142B4A] disabled:opacity-50 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{isBn ? 'সব পঠিত করুন' : 'Mark All Read'}</span>
            </button>
          </div>

          {items.length === 0 ? (
            <ErpEmptyState
              title={isBn ? 'কোনো নোটিফিকেশন নেই' : 'No Notifications Found'}
              description={
                isBn
                  ? 'নির্বাচিত ফিল্টারে কোনো সিস্টেম বা অর্ডার নোটিফিকেশন পাওয়া যায়নি।'
                  : 'No in-app notifications match this filter.'
              }
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {items.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 flex items-start justify-between gap-4 ${n.isRead ? 'bg-white' : 'bg-amber-50/40'}`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <ErpStatusBadge status={n.isRead ? 'inactive' : 'new'} label={n.eventKey.replace(/_/g, ' ')} />
                      <span className="text-sm font-semibold text-[#142B4A]">
                        {isBn ? n.titleBn : n.titleEn}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{isBn ? n.bodyBn : n.bodyEn}</p>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {!n.isRead ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await erpApi.markNotificationRead(n.id);
                        await loadInbox();
                      }}
                      className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-medium text-[#142B4A] shrink-0 cursor-pointer"
                    >
                      {isBn ? 'পঠিত' : 'Mark Read'}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'events' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left p-3 font-semibold">{isBn ? 'ইভেন্ট' : 'Event'}</th>
                <th className="text-left p-3 font-semibold">{isBn ? 'মডিউল' : 'Module'}</th>
                <th className="text-center p-3 font-semibold">{isBn ? 'সক্রিয়' : 'Active'}</th>
                <th className="text-center p-3 font-semibold">In-App</th>
                <th className="text-center p-3 font-semibold">Email</th>
                <th className="text-center p-3 font-semibold">SMS / WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="p-3">
                    <div className="font-semibold text-[#142B4A]">{isBn ? ev.nameBn : ev.nameEn}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{ev.eventKey}</div>
                    {ev.securityMandatory ? (
                      <span className="text-[10px] text-amber-700 font-semibold">
                        {isBn ? 'নিরাপত্তা-বাধ্যতামূলক' : 'Security Mandatory'}
                      </span>
                    ) : null}
                  </td>
                  <td className="p-3 text-slate-600">{ev.moduleKey.replace(/_/g, ' ')}</td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      disabled={ev.securityMandatory}
                      onClick={() => void handleToggleEvent(ev, 'isActive')}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                        ev.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ev.isActive ? 'ON' : 'OFF'}
                    </button>
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      disabled={ev.securityMandatory}
                      onClick={() => void handleToggleEvent(ev, 'inAppEnabled')}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                        ev.inAppEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ev.inAppEnabled ? 'ON' : 'OFF'}
                    </button>
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => void handleToggleEvent(ev, 'emailEnabled')}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        ev.emailEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ev.emailEnabled ? 'ON' : 'OFF'}
                    </button>
                  </td>
                  <td className="p-3 text-center text-[11px] text-slate-400">
                    {isBn ? 'কনফিগার করা হয়নি' : 'Unconfigured'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {events.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              {isBn ? 'কোনো ইভেন্ট পাওয়া যায়নি।' : 'No registered notification events loaded.'}
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'templates' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedTpl(tpl);
                  setPreviewHtml('');
                }}
                className={`w-full text-left p-3 text-xs cursor-pointer hover:bg-slate-50 ${
                  selectedTpl?.id === tpl.id ? 'bg-amber-50/70 border-l-4 border-[#F28C28]' : ''
                }`}
              >
                <div className="font-semibold text-[#142B4A]">{isBn ? tpl.titleBn : tpl.titleEn}</div>
                <div className="text-[11px] text-slate-500">
                  {tpl.templateKey} · {tpl.channel} · v{tpl.versionNumber}
                </div>
              </button>
            ))}
          </div>
          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            {selectedTpl ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Title (EN)</span>
                    <input
                      value={selectedTpl.titleEn}
                      onChange={(e) => setSelectedTpl({ ...selectedTpl, titleEn: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Title (BN)</span>
                    <input
                      value={selectedTpl.titleBn}
                      onChange={(e) => setSelectedTpl({ ...selectedTpl, titleBn: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-semibold text-slate-700">Body (EN)</span>
                    <textarea
                      rows={3}
                      value={selectedTpl.bodyEn}
                      onChange={(e) => setSelectedTpl({ ...selectedTpl, bodyEn: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-semibold text-slate-700">Body (BN)</span>
                    <textarea
                      rows={3}
                      value={selectedTpl.bodyBn}
                      onChange={(e) => setSelectedTpl({ ...selectedTpl, bodyBn: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                </div>
                <div className="text-[11px] text-slate-500">
                  {isBn ? 'অনুমোদিত ভ্যারিয়েবল: ' : 'Allowed variables: '}
                  {selectedTpl.variables.map((v) => `{{${v}}}`).join(', ') || 'none'}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveTemplate()}
                    className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                  >
                    {isBn ? 'সংরক্ষণ করুন' : 'Save New Version'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePreview()}
                    className="px-4 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
                  >
                    {isBn ? 'নিরাপদ প্রিভিউ' : 'Safe Branded Preview'}
                  </button>
                </div>
                {previewHtml ? (
                  <iframe
                    title="Email template preview"
                    sandbox=""
                    srcDoc={previewHtml}
                    className="w-full h-80 border border-slate-200 rounded-lg bg-[#F7F8FA]"
                  />
                ) : null}
              </>
            ) : (
              <ErpEmptyState title="Select a template" description="Choose a template on the left to edit or preview." />
            )}
          </div>
        </div>
      ) : null}

      {tab === 'channels' ? (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#F28C28]" />
                <h3 className="text-sm font-bold text-[#142B4A]">
                  {isBn ? 'SMTP ইমেইল কনফিগারেশন (Nodemailer)' : 'SMTP Email Configuration (Nodemailer)'}
                </h3>
              </div>
              <ErpStatusBadge
                status={
                  providers.find((p) => p.channel === 'email')?.credentialsStatus === 'configured'
                    ? 'active'
                    : 'pending'
                }
                label={providers.find((p) => p.channel === 'email')?.credentialsStatus || 'unconfigured'}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">SMTP Host</span>
                <input
                  value={smtpForm.host}
                  onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
                  placeholder="mail.yourdomain.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Port</span>
                <input
                  type="number"
                  value={smtpForm.port}
                  onChange={(e) => setSmtpForm({ ...smtpForm, port: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">SMTP User</span>
                <input
                  value={smtpForm.user}
                  onChange={(e) => setSmtpForm({ ...smtpForm, user: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">SMTP Password</span>
                <input
                  type="password"
                  value={smtpForm.password}
                  onChange={(e) => setSmtpForm({ ...smtpForm, password: e.target.value })}
                  placeholder="Leave blank to keep existing"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">From Email</span>
                <input
                  value={smtpForm.fromEmail}
                  onChange={(e) => setSmtpForm({ ...smtpForm, fromEmail: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">From Name</span>
                <input
                  value={smtpForm.fromName}
                  onChange={(e) => setSmtpForm({ ...smtpForm, fromName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSaveSmtp()}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                {isBn ? 'SMTP সংরক্ষণ' : 'Save SMTP Settings'}
              </button>
              <button
                type="button"
                onClick={() => void handleTestSmtp()}
                className="px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] text-xs font-semibold cursor-pointer"
              >
                {isBn ? 'সংযোগ পরীক্ষা' : 'Test Connection'}
              </button>
              <div className="flex items-center gap-2 ml-auto">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="recipient@example.com"
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleSendTestEmail()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isBn ? 'টেস্ট ইমেইল' : 'Send Test'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {providers
              .filter((p) => p.channel !== 'email')
              .map((p) => (
                <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#F28C28]" />
                      <h4 className="text-sm font-bold text-[#142B4A]">{p.displayName}</h4>
                    </div>
                    <ErpStatusBadge status="pending" label={p.credentialsStatus} />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {p.channel === 'whatsapp'
                      ? isBn
                        ? 'অফিশিয়াল WhatsApp Business Cloud API কনফিগার না হওয়া পর্যন্ত সরাসরি wa.me/8801575820538 ম্যানুয়াল লিংক সক্রিয় রয়েছে।'
                        : 'Automated WhatsApp API stays disabled until official credentials are configured. Direct manual contact link (wa.me/8801575820538) remains active.'
                      : isBn
                        ? 'অফিশিয়াল বাংলাদেশি SMS গেটওয়ে ক্রেডেনশিয়াল সেট না করা পর্যন্ত SMS পাঠানো নিষ্ক্রিয় থাকবে।'
                        : 'Automated SMS delivery stays disabled until official provider API credentials are configured in server environment.'}
                  </p>
                </div>
              ))}
          </div>
        </div>
      ) : null}

      {tab === 'queue' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-600">
              {isBn
                ? 'শেয়ার্ড হোস্টিংয়ে নিরাপদ ব্যাচ প্রক্রিয়াকরণ (সর্বোচ্চ ২৫টি বার্তা)।'
                : 'Shared-hosting safe bounded batch processing (up to 25 items per manual run).'}
            </div>
            <button
              type="button"
              onClick={() => void handleProcessQueue()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isBn ? 'কিউ প্রসেস করুন' : 'Process Batch Now'}</span>
            </button>
          </div>
          {queueItems.length === 0 ? (
            <ErpEmptyState
              title={isBn ? 'কিউ খালি' : 'Queue is Empty'}
              description={isBn ? 'বর্তমানে কোনো অপেক্ষমাণ বা ব্যর্থ বার্তা নেই।' : 'No queued outbound messages recorded.'}
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="text-left p-3">Channel</th>
                    <th className="text-left p-3">Destination</th>
                    <th className="text-left p-3">Status</th>
                    <th className="text-left p-3">Attempts</th>
                    <th className="text-left p-3">Error</th>
                    <th className="text-right p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queueItems.map((q) => (
                    <tr key={q.id}>
                      <td className="p-3 capitalize">{q.channel}</td>
                      <td className="p-3 font-mono">{q.destination}</td>
                      <td className="p-3"><ErpStatusBadge status={q.status} /></td>
                      <td className="p-3 tabular-nums">{q.attemptCount}/{q.maxAttempts}</td>
                      <td className="p-3 text-rose-700 max-w-xs truncate">{q.lastError || '—'}</td>
                      <td className="p-3 text-right space-x-2">
                        {q.status === 'failed' || q.status === 'cancelled' ? (
                          <button
                            type="button"
                            onClick={() => void phase14Api.retryQueueItem(q.id).then(loadTabData)}
                            className="text-xs font-semibold text-[#142B4A] hover:underline cursor-pointer"
                          >
                            Retry
                          </button>
                        ) : null}
                        {q.status === 'pending' || q.status === 'failed' ? (
                          <button
                            type="button"
                            onClick={() => void phase14Api.cancelQueueItem(q.id).then(loadTabData)}
                            className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'logs' ? (
        logs.length === 0 ? (
          <ErpEmptyState
            title={isBn ? 'কোনো ডেলিভারি লগ নেই' : 'No Delivery Logs'}
            description={isBn ? 'কোনো ইমেইল/এসএমএস ডেলিভারি চেষ্টা এখনো রেকর্ড হয়নি।' : 'No outbound delivery attempts have been logged yet.'}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left p-3">Time</th>
                  <th className="text-left p-3">Channel</th>
                  <th className="text-left p-3">Destination</th>
                  <th className="text-left p-3">Result</th>
                  <th className="text-left p-3">Category</th>
                  <th className="text-left p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-3 tabular-nums">{new Date(l.attemptedAt).toLocaleString()}</td>
                    <td className="p-3 uppercase">{l.channel}</td>
                    <td className="p-3 font-mono">{l.destination}</td>
                    <td className="p-3">
                      <ErpStatusBadge status={l.wasSuccessful ? 'active' : 'failed'} label={l.wasSuccessful ? 'Sent' : 'Failed'} />
                    </td>
                    <td className="p-3">{l.errorCategory || '—'}</td>
                    <td className="p-3 text-slate-600">{l.providerResponse || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === 'preferences' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
            {isBn
              ? 'গুরুত্বপূর্ণ নিরাপত্তা সতর্কতা (পাসওয়ার্ড পরিবর্তন, অ্যাকাউন্ট লক ইত্যাদি) নিষ্ক্রিয় করা যায় না।'
              : 'Critical security alerts (password changes, account lockouts) cannot be disabled through channel preferences.'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(['in_app', 'email', 'sms', 'whatsapp'] as const).map((ch) => {
              const pref = prefs.find((p) => p.channel === ch);
              const enabled = pref ? pref.isEnabled : ch === 'in_app' || ch === 'email';
              return (
                <div key={ch} className="border border-slate-200 rounded-lg p-4 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#142B4A] uppercase">{ch.replace('_', ' ')}</span>
                  <button
                    type="button"
                    onClick={() => void handleTogglePref(ch)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
