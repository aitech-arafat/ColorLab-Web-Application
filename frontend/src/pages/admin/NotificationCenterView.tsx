import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ErpEmptyState, ErpStatusBadge } from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type { NotificationItem } from '../../types/erp';

export function NotificationCenterView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await erpApi.listNotifications({ isRead: filter, page: 1, limit: 50 });
      setItems(res.items);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkRead = async (id: number) => {
    await erpApi.markNotificationRead(id);
    await load();
  };

  const handleMarkAll = async () => {
    await erpApi.markAllNotificationsRead();
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Bell className="w-5 h-5 text-[#F28C28]" />
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'নোটিফিকেশন কেন্দ্র' : 'Notification Center'}
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {isBn ? `অপঠিত: ${unreadCount}` : `Unread notifications: ${unreadCount}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'unread', 'read'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                filter === tab
                  ? 'bg-[#142B4A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void handleMarkAll()}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>{isBn ? 'সব পঠিত করুন' : 'Mark All Read'}</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh notifications"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          {error}
        </div>
      ) : null}

      {items.length === 0 && !loading ? (
        <ErpEmptyState
          title={isBn ? 'কোনো নোটিফিকেশন নেই' : 'No Notifications Found'}
          description={
            isBn
              ? 'নির্বাচিত ফিল্টারে কোনো সিস্টেম বা অর্ডার নোটিফিকেশন পাওয়া যায়নি।'
              : 'No system, order, artwork, or assignment notifications match the selected filter.'
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${
                n.isRead ? 'bg-white' : 'bg-amber-50/35'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <ErpStatusBadge status={n.isRead ? 'inactive' : 'new'} label={n.eventKey.replace(/_/g, ' ')} />
                  <span className="text-sm font-semibold text-[#142B4A]">
                    {isBn ? n.titleBn : n.titleEn}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isBn ? n.bodyBn : n.bodyEn}
                </p>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {new Date(n.createdAt).toLocaleString()}
                </div>
              </div>
              {!n.isRead ? (
                <button
                  type="button"
                  onClick={() => void handleMarkRead(n.id)}
                  className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-medium text-[#142B4A] hover:bg-slate-50 shrink-0 cursor-pointer"
                >
                  {isBn ? 'পঠিত' : 'Mark Read'}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
