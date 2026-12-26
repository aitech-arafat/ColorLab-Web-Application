import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Download,
  FileSpreadsheet,
  History,
  Printer,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ErpBarChart, ErpEmptyState, ErpStatusBadge } from '../../components/admin/ErpPrimitives';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { phase14Api } from '../../services/phase14Api';
import type {
  ReportExportHistoryItem,
  ReportRegistryItem,
  ReportRunResult,
  SavedReportItem,
} from '../../types/phase14';

type ReportTab = 'registry' | 'saved' | 'history';

export function OperationalReportsView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [tab, setTab] = useState<ReportTab>('registry');
  const [registry, setRegistry] = useState<ReportRegistryItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>('executive_overview');
  const [preset, setPreset] = useState<string>('last_30_days');
  const [reportData, setReportData] = useState<ReportRunResult | null>(null);
  const [savedReports, setSavedReports] = useState<SavedReportItem[]>([]);
  const [exportHistory, setExportHistory] = useState<ReportExportHistoryItem[]>([]);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRegistry = useCallback(async () => {
    try {
      const res = await phase14Api.listReportRegistry();
      setRegistry(res.items);
      if (res.items.length > 0 && !res.items.some((r) => r.key === selectedKey)) {
        setSelectedKey(res.items[0].key);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report registry.');
    }
  }, [selectedKey]);

  const loadReport = useCallback(async () => {
    if (!selectedKey) return;
    setLoading(true);
    setError(null);
    try {
      const res = await phase14Api.runReport(selectedKey, { preset });
      setReportData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run report.');
    } finally {
      setLoading(false);
    }
  }, [selectedKey, preset]);

  const loadSavedAndHistory = useCallback(async () => {
    try {
      if (tab === 'saved') {
        const res = await phase14Api.listSavedReports();
        setSavedReports(res.items);
      } else if (tab === 'history') {
        const res = await phase14Api.listExportHistory();
        setExportHistory(res.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data.');
    }
  }, [tab]);

  useEffect(() => {
    void loadRegistry();
  }, [loadRegistry]);

  useEffect(() => {
    if (tab === 'registry') void loadReport();
    else void loadSavedAndHistory();
  }, [tab, loadReport, loadSavedAndHistory]);

  const filteredRegistry = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return registry;
    return registry.filter(
      (r) =>
        r.titleEn.toLowerCase().includes(q) ||
        r.titleBn.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q),
    );
  }, [registry, searchTerm]);

  const chartData = useMemo(() => {
    if (!reportData || reportData.rows.length === 0) return [];
    const numCol = reportData.columns.find((c) => typeof reportData.rows[0]?.[c] === 'number');
    const labelCol = reportData.columns.find((c) => c !== numCol) || reportData.columns[0];
    if (!numCol) return [];
    return reportData.rows.slice(0, 10).map((r) => ({
      label: String(r[labelCol] ?? '—'),
      value: Number(r[numCol] ?? 0),
      secondaryLabel: String(r[numCol] ?? 0),
    }));
  }, [reportData]);

  const handleSaveCurrent = async () => {
    if (!reportData) return;
    setNotice(null);
    setError(null);
    try {
      await phase14Api.createSavedReport({
        reportKey: reportData.report.key,
        titleEn: `${reportData.report.titleEn} (${preset.replace(/_/g, ' ')})`,
        titleBn: `${reportData.report.titleBn} (${preset})`,
        filters: { preset },
        defaultFormat: 'csv',
        isShared: false,
      });
      setNotice(isBn ? 'রিপোর্ট কনফিগারেশন সংরক্ষিত হয়েছে।' : 'Report configuration saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save report.');
    }
  };

  const handlePrint = async () => {
    if (!reportData) return;
    try {
      const html = await phase14Api.fetchPrintableReportHtml(reportData.report.key, {
        preset,
        lang: language,
      });
      setPrintHtml(html);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build printable view.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BarChart3 className="w-5 h-5 text-[#F28C28]" />
            <div>
              <h2 className="text-lg font-bold text-[#142B4A]">
                {isBn ? 'সেন্ট্রালাইজড রিপোর্টিং সেন্টার' : 'Centralized Reporting Center'}
              </h2>
              <p className="text-xs text-slate-500">
                {reportData
                  ? `${reportData.range.startDateDhaka} → ${reportData.range.endDateDhaka} (Asia/Dhaka)`
                  : 'Asia/Dhaka'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {([
              { key: 'registry', en: 'Report Library', bn: 'রিপোর্ট লাইব্রেরি', icon: BarChart3 },
              { key: 'saved', en: 'Saved Reports', bn: 'সংরক্ষিত রিপোর্ট', icon: Bookmark },
              { key: 'history', en: 'Export History', bn: 'এক্সপোর্ট ইতিহাস', icon: History },
            ] as const).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    tab === t.key ? 'bg-[#142B4A] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{isBn ? t.bn : t.en}</span>
                </button>
              );
            })}
          </div>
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

      {tab === 'registry' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-3 space-y-3 h-fit">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={isBn ? 'রিপোর্ট খুঁজুন...' : 'Search reports...'}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div className="space-y-1 max-h-[520px] overflow-y-auto">
              {filteredRegistry.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setSelectedKey(r.key)}
                  className={`w-full text-left p-3 rounded-lg text-xs cursor-pointer transition-colors ${
                    selectedKey === r.key
                      ? 'bg-[#142B4A] text-white'
                      : 'hover:bg-slate-50 text-[#142B4A]'
                  }`}
                >
                  <div className="font-semibold">{isBn ? r.titleBn : r.titleEn}</div>
                  <div
                    className={`text-[11px] capitalize ${
                      selectedKey === r.key ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {r.category}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(['today', 'last_7_days', 'last_30_days', 'this_month', 'this_year'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPreset(p)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      preset === p ? 'bg-[#F28C28] text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {p.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/v1/admin/reports/${encodeURIComponent(selectedKey)}/export?format=csv&preset=${encodeURIComponent(preset)}&lang=${language}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </a>
                <a
                  href={`/api/v1/admin/reports/${encodeURIComponent(selectedKey)}/export?format=xlsx&preset=${encodeURIComponent(preset)}&lang=${language}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>XLSX</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handlePrint()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isBn ? 'প্রিন্ট' : 'Print A4'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveCurrent()}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  aria-label="Save report configuration"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[#F28C28]" />
                </button>
                <button
                  type="button"
                  onClick={() => void loadReport()}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  aria-label="Refresh report"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {reportData ? (
              <>
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
                  <h3 className="text-base font-bold text-[#142B4A]">
                    {isBn ? reportData.report.titleBn : reportData.report.titleEn}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {isBn ? reportData.report.descriptionBn : reportData.report.descriptionEn}
                  </p>
                </div>

                {chartData.length > 0 ? (
                  <ErpBarChart
                    title={isBn ? 'ভিজ্যুয়াল সারসংক্ষেপ' : 'Visual Breakdown'}
                    data={chartData}
                    emptyLabel={isBn ? 'কোনো ডাটা নেই।' : 'No data available.'}
                  />
                ) : null}

                {reportData.rows.length === 0 ? (
                  <ErpEmptyState
                    title={isBn ? 'কোনো রেকর্ড নেই' : 'No Live Records in Period'}
                    description={
                      isBn
                        ? 'নির্বাচিত সময়সীমায় এই রিপোর্টের জন্য MySQL-এ কোনো প্রকৃত ডাটা পাওয়া যায়নি।'
                        : reportData.emptyMessage || 'No live MySQL records match the selected filters.'
                    }
                  />
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          {reportData.columns.map((c) => (
                            <th key={c} className="text-left p-3 font-semibold uppercase">
                              {c.replace(/_/g, ' ')}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportData.rows.map((row, idx) => (
                          <tr key={idx}>
                            {reportData.columns.map((c) => (
                              <td key={c} className="p-3 tabular-nums text-[#142B4A]">
                                {String(row[c] ?? '—')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === 'saved' ? (
        savedReports.length === 0 ? (
          <ErpEmptyState
            title={isBn ? 'কোনো সংরক্ষিত রিপোর্ট নেই' : 'No Saved Reports'}
            description={isBn ? 'রিপোর্ট লাইব্রেরি থেকে বুকমার্ক আইকনে ক্লিক করে সংরক্ষণ করুন।' : 'Save any report configuration from the Report Library for quick access.'}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedReports.map((sr) => (
              <div key={sr.id} className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-[#142B4A]">{isBn ? sr.titleBn : sr.titleEn}</div>
                  <div className="text-[11px] text-slate-500">{sr.reportKey} · {sr.defaultFormat.toUpperCase()}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKey(sr.reportKey);
                      setPreset(String(sr.filters?.preset ?? 'last_30_days'));
                      setTab('registry');
                    }}
                    className="px-3 py-1 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                  >
                    {isBn ? 'খুলুন' : 'Open'}
                  </button>
                  {sr.isOwner ? (
                    <button
                      type="button"
                      onClick={() => void phase14Api.deleteSavedReport(sr.id).then(loadSavedAndHistory)}
                      className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50 cursor-pointer"
                      aria-label="Delete saved report"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === 'history' ? (
        exportHistory.length === 0 ? (
          <ErpEmptyState
            title={isBn ? 'কোনো এক্সপোর্ট ইতিহাস নেই' : 'No Export History Yet'}
            description={isBn ? 'CSV, XLSX বা প্রিন্ট করলে অডিট লগ এখানে দেখা যাবে।' : 'Completed CSV, XLSX, and printable exports appear here.'}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left p-3">Time (UTC)</th>
                  <th className="text-left p-3">Report</th>
                  <th className="text-left p-3">Format</th>
                  <th className="text-right p-3">Rows</th>
                  <th className="text-left p-3">Status</th>
                  <th className="text-left p-3">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exportHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="p-3 tabular-nums">{new Date(h.createdAt).toLocaleString()}</td>
                    <td className="p-3 font-mono">{h.reportKey}</td>
                    <td className="p-3 uppercase">{h.exportFormat}</td>
                    <td className="p-3 text-right tabular-nums">{h.rowCount}</td>
                    <td className="p-3"><ErpStatusBadge status={h.status} /></td>
                    <td className="p-3">{h.generatedByName || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {printHtml ? (
        <PrintableDocumentModal
          open={Boolean(printHtml)}
          title={isBn ? 'প্রিন্টযোগ্য রিপোর্ট (A4)' : 'Printable Report (A4)'}
          htmlContent={printHtml}
          onClose={() => setPrintHtml(null)}
        />
      ) : null}
    </div>
  );
}
