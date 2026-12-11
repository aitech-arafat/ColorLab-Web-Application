import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ErpEmptyState, ErpStatusBadge } from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type { UnifiedAuditLogItem } from '../../types/erp';

export function AuditLogViewerView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [source, setSource] = useState<'all' | 'system' | 'activity' | 'security'>('all');
  const [moduleKey, setModuleKey] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<UnifiedAuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await erpApi.listAuditLogs({
        source,
        moduleKey: moduleKey || undefined,
        q: q || undefined,
        page,
        limit: 25,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [source, moduleKey, q, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#F28C28]" />
            <div>
              <h2 className="text-lg font-bold text-[#142B4A]">
                {isBn ? 'সমন্বিত সিস্টেম ও নিরাপত্তা অডিট লগ' : 'System, Activity & Security Audit Logs'}
              </h2>
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'সংবেদনশীল তথ্য ও সিক্রেট অটো-রিড্যাক্টেড অবস্থায় সংরক্ষিত।'
                  : 'All audit summaries automatically redact tokens, credentials, and raw storage paths.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value as 'all' | 'system' | 'activity' | 'security');
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
            aria-label="Audit source"
          >
            <option value="all">{isBn ? 'সব সোর্স' : 'All Sources'}</option>
            <option value="system">System Audit Logs</option>
            <option value="activity">Activity Logs</option>
            <option value="security">Security Events</option>
          </select>

          <select
            value={moduleKey}
            onChange={(e) => {
              setModuleKey(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
            aria-label="Module filter"
          >
            <option value="">{isBn ? 'সব মডিউল' : 'All Modules'}</option>
            <option value="customer_management">Customer Management & CRM</option>
            <option value="ecommerce_orders">Orders & Quotations</option>
            <option value="artwork_management">Artwork Management</option>
            <option value="pricing_engine">Pricing Engine</option>
            <option value="authentication">Authentication</option>
            <option value="user_management">Users & Staff</option>
          </select>

          <div className="md:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder={isBn ? 'অ্যাকশন, সত্ত্বা বা বিবরণ খুঁজুন...' : 'Search action, entity, or summary...'}
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
        </div>
      </div>

      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          {error}
        </div>
      ) : null}

      {items.length === 0 && !loading ? (
        <ErpEmptyState
          title={isBn ? 'কোনো অডিট রেকর্ড পাওয়া যায়নি' : 'No Audit Entries Match'}
          description={
            isBn
              ? 'নির্বাচিত ফিল্টারে কোনো সিস্টেম বা নিরাপত্তা অডিট এন্ট্রি নেই।'
              : 'No system, activity, or security audit entries matched the selected criteria.'
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">{isBn ? 'সময়' : 'Timestamp'}</th>
                  <th className="text-left px-4 py-3 font-semibold">{isBn ? 'সোর্স' : 'Source'}</th>
                  <th className="text-left px-4 py-3 font-semibold">{isBn ? 'ব্যবহারকারী' : 'Actor'}</th>
                  <th className="text-left px-4 py-3 font-semibold">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                  <th className="text-left px-4 py-3 font-semibold">{isBn ? 'বিবরণ' : 'Summary'}</th>
                  <th className="text-left px-4 py-3 font-semibold">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => (
                  <tr key={`${row.logSource}-${row.sourceId}`} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap tabular-nums">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge
                        status={row.logSource === 'security' ? 'urgent' : 'active'}
                        label={row.logSource}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#142B4A]">
                        {row.actorName || (row.actorUserId ? `User #${row.actorUserId}` : 'System')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{row.actionType}</div>
                      <div className="text-[11px] text-slate-400">
                        {row.moduleKey} · {row.entityType}
                        {row.entityId ? ` #${row.entityId}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-md">{row.summary}</td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums">{row.ipAddress || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Page {page} of {totalPages} ({total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
