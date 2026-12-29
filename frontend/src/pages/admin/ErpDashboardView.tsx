import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  Calendar,
  ClipboardList,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import {
  ErpBarChart,
  ErpEmptyState,
  ErpStatusBadge,
  KpiMetricCard,
  formatBdt,
} from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type {
  ArtworkSummaryResponse,
  CustomerActivityResponse,
  DashboardActionItem,
  DashboardDatePreset,
  DashboardOverviewData,
  OrderActivityResponse,
  QuotationSummaryResponse,
} from '../../types/erp';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

export function ErpDashboardView() {
  const { language } = useLanguage();
  const { user, databaseStatus, hasAnyPermission } = useAuth();
  const navigate = useNavigate();
  const canViewOverview = hasAnyPermission(
    'dashboard.view',
    'reports.view_operational',
    'reports.view_financial',
  );

  const [preset, setPreset] = useState<DashboardDatePreset>('last_30_days');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [orderSeries, setOrderSeries] = useState<OrderActivityResponse | null>(null);
  const [custSeries, setCustSeries] = useState<CustomerActivityResponse | null>(null);
  const [quoteSeries, setQuoteSeries] = useState<QuotationSummaryResponse | null>(null);
  const [artSeries, setArtSeries] = useState<ArtworkSummaryResponse | null>(null);
  const [actions, setActions] = useState<DashboardActionItem[]>([]);

  const loadDashboard = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    if (preset === 'custom' && (!customFrom || !customTo)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rangeParams =
        preset === 'custom' && customFrom && customTo
          ? { preset, from: customFrom, to: customTo }
          : { preset };
      const [ov, ord, cust, quo, art, act] = await Promise.all([
        canViewOverview ? erpApi.getDashboardOverview(rangeParams) : Promise.resolve(null),
        erpApi.getOrderActivity(rangeParams).catch(() => null),
        erpApi.getCustomerActivity(rangeParams).catch(() => null),
        erpApi.getQuotationSummary(rangeParams).catch(() => null),
        erpApi.getArtworkSummary(rangeParams).catch(() => null),
        erpApi.getActionCenter().catch(() => ({ items: [] })),
      ]);
      setOverview(ov);
      setOrderSeries(ord);
      setCustSeries(cust);
      setQuoteSeries(quo);
      setArtSeries(art);
      setActions(act.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, [preset, customFrom, customTo, databaseStatus, canViewOverview]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const isBn = language === 'bn';

  if (databaseStatus !== 'ready') {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#142B4A]">
            <AlertCircle className="w-5 h-5 text-[#F28C28]" />
            <h2 className="text-lg font-bold">
              {isBn
                ? 'ড্যাশবোর্ডের জন্য লাইভ MySQL সংযোগ প্রয়োজন'
                : 'Live MySQL Connection Required for ERP Dashboard'}
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isBn
              ? 'ColorLab Printers ড্যাশবোর্ড কোনো কাল্পনিক বা মক ডাটা প্রদর্শন করে না। ডাটাবেজ কনফিগার ও মাইগ্রেশন সম্পন্ন হলে লাইভ অর্ডার, কাস্টমার ও সিআরএম পরিসংখ্যান এখানে প্রদর্শিত হবে।'
              : 'ColorLab Printers never displays synthetic or fabricated metrics. Once MySQL is configured and migrations are applied, live KPIs, customer growth, and CRM action items will render here.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Asia/Dhaka Date Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-xl border border-slate-200 p-4">
        <div>
          <h2 className="text-lg font-bold text-[#142B4A]">
            {isBn ? 'অপারেশনাল ইআরপি ড্যাশবোর্ড' : 'Executive & Operational ERP Dashboard'}
          </h2>
          <p className="text-xs text-slate-500">
            {isBn
              ? `স্বাগতম, ${user?.fullName || ''} · ব্যবসায়িক সময় অঞ্চল: Asia/Dhaka`
              : `Welcome, ${user?.fullName || ''} · Business Timezone: Asia/Dhaka (UTC+6)`}
            {overview?.range
              ? ` · ${overview.range.startDateDhaka} → ${overview.range.endDateDhaka}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          {(
            [
              { key: 'today', en: 'Today', bn: 'আজ' },
              { key: 'last_7_days', en: '7 Days', bn: '৭ দিন' },
              { key: 'last_30_days', en: '30 Days', bn: '৩০ দিন' },
              { key: 'this_month', en: 'This Month', bn: 'এই মাস' },
              { key: 'this_year', en: 'This Year', bn: 'এই বছর' },
              { key: 'custom', en: 'Custom', bn: 'কাস্টম' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPreset(item.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                preset === item.key
                  ? 'bg-[#142B4A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isBn ? item.bn : item.en}
            </button>
          ))}

          {preset === 'custom' ? (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2 py-1 rounded border border-slate-300 text-xs"
                aria-label="From date"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2 py-1 rounded border border-slate-300 text-xs"
                aria-label="To date"
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
            aria-label="Refresh dashboard"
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

      {overview ? (
        <>
          {/* Primary Role-Scoped KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {overview.orders.accessible ? (
              <KpiMetricCard
                label={isBn ? 'অর্ডার (নির্বাচিত সময়)' : 'Orders in Period'}
                value={overview.orders.totalOrdersInRange}
                deltaPercent={overview.orders.ordersChangePercent}
                sublabel={
                  isBn
                    ? `আজ: ${overview.orders.ordersTodayDhaka} · নিশ্চিতকরণ বাকি: ${overview.orders.awaitingConfirmationCurrent}`
                    : `Today: ${overview.orders.ordersTodayDhaka} · Pending confirm: ${overview.orders.awaitingConfirmationCurrent}`
                }
                icon={ClipboardList}
                onClick={() => navigate(resolveAdminUrl('/orders'))}
              />
            ) : null}

            {overview.quotations.accessible ? (
              <KpiMetricCard
                label={isBn ? 'খোলা কোটেশন' : 'Open Quotations'}
                value={overview.quotations.openQuotationsCurrent}
                sublabel={
                  isBn
                    ? `কাস্টমার সিদ্ধান্তের অপেক্ষায়: ${overview.quotations.awaitingCustomerResponseCurrent}`
                    : `Awaiting response: ${overview.quotations.awaitingCustomerResponseCurrent}${
                        overview.quotations.conversionRatePercent !== null
                          ? ` · ${overview.quotations.conversionRatePercent}% conv.`
                          : ''
                      }`
                }
                icon={FileSpreadsheet}
                onClick={() => navigate(resolveAdminUrl('/quotations'))}
              />
            ) : null}

            {overview.artwork.accessible ? (
              <KpiMetricCard
                label={isBn ? 'আর্টওয়ার্ক ও প্রি-প্রেস' : 'Artwork & Prepress Queue'}
                value={
                  overview.artwork.awaitingReviewCurrent +
                  overview.artwork.requiringRevisionCurrent +
                  overview.artwork.awaitingCustomerApprovalCurrent
                }
                sublabel={
                  isBn
                    ? `প্রোডাকশন রেডি: ${overview.artwork.productionReadyCurrent}`
                    : `Production ready: ${overview.artwork.productionReadyCurrent} · Review: ${overview.artwork.awaitingReviewCurrent}`
                }
                icon={FileCheck2}
                onClick={() => navigate(resolveAdminUrl('/artwork'))}
              />
            ) : null}

            {overview.customers.accessible ? (
              <KpiMetricCard
                label={isBn ? 'নতুন কাস্টমার' : 'New Customers in Period'}
                value={overview.customers.newCustomersInRange}
                deltaPercent={overview.customers.newCustomersChangePercent}
                sublabel={
                  isBn
                    ? `মোট সক্রিয় কাস্টমার: ${overview.customers.activeCustomers}`
                    : `Active directory: ${overview.customers.activeCustomers} of ${overview.customers.totalCustomers}`
                }
                icon={Users}
                onClick={() => navigate(resolveAdminUrl('/customers'))}
              />
            ) : null}

            {overview.production?.accessible ? (
              <KpiMetricCard
                label={isBn ? 'সক্রিয় প্রোডাকশন জব' : 'Active Production Jobs'}
                value={overview.production.activeJobsCurrent}
                sublabel={
                  isBn
                    ? `হোল্ড: ${overview.production.onHoldCurrent} · কিউসি অপেক্ষায়: ${overview.production.awaitingQcCurrent} · হ্যান্ডওভার রেডি: ${overview.production.handoverReadyCurrent}`
                    : `Hold: ${overview.production.onHoldCurrent} · QC queue: ${overview.production.awaitingQcCurrent} · Handover ready: ${overview.production.handoverReadyCurrent}`
                }
                icon={Wrench}
                onClick={() => navigate(resolveAdminUrl('/production'))}
              />
            ) : null}

            {overview.inventory?.accessible ? (
              <KpiMetricCard
                label={isBn ? 'ইনভেন্টরি ও স্টক' : 'Inventory & Low Stock'}
                value={overview.inventory.activeItems}
                sublabel={
                  isBn
                    ? `কম স্টক: ${overview.inventory.lowStockCount} · মেয়াদোত্তীর্ণ-প্রায়: ${overview.inventory.expiringBatchesCount}${
                        overview.inventory.costsVisible && overview.inventory.totalValuationBdt !== null
                          ? ` · মূল্যায়ন: ${formatBdt(overview.inventory.totalValuationBdt)}`
                          : ''
                      }`
                    : `Low stock: ${overview.inventory.lowStockCount} · Requests: ${overview.inventory.pendingMaterialRequests}${
                        overview.inventory.costsVisible && overview.inventory.totalValuationBdt !== null
                          ? ` · Value: ${formatBdt(overview.inventory.totalValuationBdt)}`
                          : ''
                      }`
                }
                icon={Boxes}
                onClick={() => navigate(resolveAdminUrl('/inventory'))}
              />
            ) : null}

            {overview.purchases?.accessible ? (
              <KpiMetricCard
                label={isBn ? 'ক্রয় আদেশ ও জিআরএন' : 'Purchases & Discrepancies'}
                value={overview.purchases.openPos}
                sublabel={
                  isBn
                    ? `অনুমোদন বাকি PO: ${overview.purchases.pendingApprovalPos} · ইনভয়েস অসঙ্গতি: ${overview.purchases.discrepancyInvoices}`
                    : `Pending PO approval: ${overview.purchases.pendingApprovalPos} · Match issues: ${overview.purchases.discrepancyInvoices}`
                }
                icon={ShoppingCart}
                onClick={() => navigate(resolveAdminUrl('/purchases'))}
              />
            ) : null}
          </div>

          {/* CRM & Financial Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {overview.crm.accessible ? (
              <>
                <KpiMetricCard
                  label={isBn ? 'খোলা অনুসন্ধান / লিড' : 'Active CRM Inquiries'}
                  value={overview.crm.openInquiriesCurrent}
                  sublabel={
                    overview.crm.metricScope === 'assigned_only'
                      ? isBn
                        ? 'আপনার নির্ধারিত লিড'
                        : 'Assigned to your pipeline'
                      : isBn
                        ? 'সক্রিয় অনুসন্ধান ও কোটেড লিড'
                        : 'Open prospect & repeat leads'
                  }
                  icon={ShoppingBag}
                  onClick={() => navigate(resolveAdminUrl('/crm'))}
                />
                <KpiMetricCard
                  label={isBn ? 'বিলম্বিত ফলো-আপ' : 'Overdue Follow-ups'}
                  value={overview.crm.overdueFollowUpsCurrent}
                  sublabel={
                    isBn
                      ? `মোট অপেক্ষমাণ: ${overview.crm.pendingFollowUpsCurrent} · ইস্যু: ${overview.crm.openServiceIssuesCurrent}`
                      : `Pending: ${overview.crm.pendingFollowUpsCurrent} · Open issues: ${overview.crm.openServiceIssuesCurrent}`
                  }
                  icon={Clock}
                  onClick={() => navigate(resolveAdminUrl('/crm'))}
                />
              </>
            ) : null}

            {overview.orders.accessible && overview.orders.financialVisible ? (
              <>
                <KpiMetricCard
                  label={isBn ? 'অর্ডার ও নিশ্চিত বিক্রয় মূল্য' : 'Confirmed Order Value'}
                  value={formatBdt(overview.orders.confirmedSalesOrderValueInRange)}
                  sublabel={
                    isBn
                      ? `মোট অর্ডার মূল্য: ${formatBdt(overview.orders.orderValueInRange)}`
                      : `Total order value: ${formatBdt(overview.orders.orderValueInRange)}`
                  }
                  icon={Wallet}
                />
                <KpiMetricCard
                  label={isBn ? 'সংগৃহীত পেমেন্ট / বকেয়া' : 'Verified Paid / Unpaid Balance'}
                  value={formatBdt(overview.orders.verifiedPaymentsInRange)}
                  sublabel={
                    isBn
                      ? `বকেয়া অর্ডার মূল্য: ${formatBdt(overview.orders.outstandingOrderAmountCurrent)}`
                      : `Unpaid order balance: ${formatBdt(overview.orders.outstandingOrderAmountCurrent)}`
                  }
                  icon={Wallet}
                />
              </>
            ) : (
              <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center gap-3">
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <div className="text-xs text-slate-600">
                  {isBn
                    ? overview.orders.accountingStatusNoteBn
                    : 'Financial totals are scoped to finance & leadership permissions. Recognized accounting ledgers activate in Phase 12.'}
                </div>
              </div>
            )}
          </div>

          {/* Action Center + Activity Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#142B4A]">
                  {isBn ? 'অ্যাকশন সেন্টার' : 'Operational Action Center'}
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {actions.length} {isBn ? 'আইটেম' : 'items'}
                </span>
              </div>

              {actions.length === 0 ? (
                <ErpEmptyState
                  title={isBn ? 'কোনো জরুরি কাজ বকেয়া নেই' : 'No Pending Action Items'}
                  description={
                    isBn
                      ? 'বর্তমানে কোনো অমীমাংসিত অর্ডার, বিলম্বিত ফলো-আপ বা প্রুফ রিভিউ নেই।'
                      : 'All visible orders, quotations, artwork proofs, and CRM follow-ups are up to date.'
                  }
                />
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {actions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.targetRoute)}
                      className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-[#F28C28] transition-colors flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <ErpStatusBadge status={item.severity} />
                          <span className="text-xs font-semibold text-[#142B4A] truncate">
                            {isBn ? item.titleBn : item.titleEn}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {isBn ? item.subtitleBn : item.subtitleEn}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
              <ErpBarChart
                title={isBn ? 'অর্ডার প্রবণতা' : 'Order Activity Timeline'}
                subtitle={isBn ? 'নির্বাচিত সময়ে অর্ডার সংখ্যা' : 'Orders aggregated in Asia/Dhaka'}
                data={(orderSeries?.timeline || []).map((pt) => ({
                  label: pt.period,
                  value: pt.orderCount,
                  secondaryLabel:
                    pt.orderValue !== null && pt.orderValue !== undefined
                      ? `${pt.orderCount} (${formatBdt(pt.orderValue)})`
                      : String(pt.orderCount),
                }))}
                emptyLabel={
                  isBn ? 'নির্বাচিত সময়ে কোনো অর্ডার নেই।' : 'No order activity recorded in this period.'
                }
                color="#142B4A"
              />
              <ErpBarChart
                title={isBn ? 'নতুন কাস্টমার নিবন্ধন' : 'Customer Registrations'}
                subtitle={isBn ? 'নতুন তৈরি কাস্টমার প্রোফাইল' : 'New customer records per period'}
                data={(custSeries?.registrationTrend || []).map((pt) => ({
                  label: pt.period,
                  value: pt.count,
                }))}
                emptyLabel={
                  isBn
                    ? 'নির্বাচিত সময়ে কোনো নতুন কাস্টমার যুক্ত হয়নি।'
                    : 'No new customer records added in this period.'
                }
                color="#F28C28"
              />
            </div>
          </div>

          {/* Pipeline Distributions */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#142B4A]">
                  {isBn ? 'অর্ডার অবস্থা বিন্যাস' : 'Order Status Breakdown'}
                </h3>
                <button
                  type="button"
                  onClick={() => navigate(resolveAdminUrl('/orders'))}
                  className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
                >
                  {isBn ? 'অর্ডার খুলুন' : 'Orders'}
                </button>
              </div>
              {!orderSeries?.accessible || orderSeries.statusDistribution.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  {isBn ? 'কোনো অর্ডার ডাটা পাওয়া যায়নি।' : 'No orders recorded in this date window.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {orderSeries.statusDistribution.slice(0, 8).map((s) => (
                    <div key={s.statusKey} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700">{isBn ? s.nameBn : s.nameEn}</span>
                      <span className="font-bold tabular-nums text-[#142B4A]">{s.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#142B4A]">
                  {isBn ? 'কোটেশন পাইপলাইন' : 'Quotation Status Summary'}
                </h3>
                <button
                  type="button"
                  onClick={() => navigate(resolveAdminUrl('/quotations'))}
                  className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
                >
                  {isBn ? 'কোটেশন খুলুন' : 'Quotations'}
                </button>
              </div>
              {!quoteSeries?.accessible || quoteSeries.statusDistribution.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  {isBn ? 'কোনো কোটেশন ডাটা নেই।' : 'No quotations recorded in this date window.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {quoteSeries.statusDistribution.map((q) => (
                    <div key={q.status} className="flex items-center justify-between text-xs">
                      <ErpStatusBadge status={q.status} />
                      <span className="font-bold tabular-nums text-[#142B4A]">{q.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#142B4A]">
                  {isBn ? 'আর্টওয়ার্ক ধাপ ও ওয়ার্কলোড' : 'Artwork Stage Pipeline'}
                </h3>
                <button
                  type="button"
                  onClick={() => navigate(resolveAdminUrl('/artwork'))}
                  className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
                >
                  {isBn ? 'আর্টওয়ার্ক খুলুন' : 'Artwork'}
                </button>
              </div>
              {!artSeries?.accessible || artSeries.stageDistribution.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  {isBn ? 'কোনো আর্টওয়ার্ক অনুরোধ নেই।' : 'No artwork requests currently active.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {artSeries.stageDistribution.map((a) => (
                    <div key={a.stageKey} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700">{isBn ? a.nameBn : a.nameEn}</span>
                      <span className="font-bold tabular-nums text-[#142B4A]">{a.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Module Readiness & Upcoming Phase Module Notices */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-[#F28C28]" />
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn
                  ? 'ইআরপি অপারেশন মডিউল (ফেজ ১০–১৩)'
                  : 'ERP Operations Modules (Phases 10–13)'}
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {(
                [
                  {
                    key: 'production',
                    titleEn: 'Production Management',
                    titleBn: 'প্রোডাকশন ব্যবস্থাপনা',
                    phase: 'Phase 10',
                    active: true,
                    route: resolveAdminUrl('/production'),
                    item: overview.futureModules.productionManagement,
                  },
                  {
                    key: 'inventory',
                    titleEn: 'Inventory & Purchases',
                    titleBn: 'ইনভেন্টরি ও ক্রয়',
                    phase: 'Phase 11',
                    active: true,
                    route: resolveAdminUrl('/inventory'),
                    item: overview.futureModules.inventoryManagement,
                  },
                  {
                    key: 'accounting',
                    titleEn: 'Payments & Accounting',
                    titleBn: 'পেমেন্ট ও অ্যাকাউন্টিং',
                    phase: 'Phase 12',
                    active: false,
                    route: undefined,
                    item: overview.futureModules.accountingAndPayments,
                  },
                  {
                    key: 'delivery',
                    titleEn: 'Delivery Management',
                    titleBn: 'ডেলিভারি ব্যবস্থাপনা',
                    phase: 'Phase 13',
                    active: false,
                    route: undefined,
                    item: overview.futureModules.deliveryManagement,
                  },
                ] as const
              ).map((fm) => (
                <div
                  key={fm.key}
                  onClick={fm.active && fm.route ? () => navigate(fm.route!) : undefined}
                  className={`p-3.5 rounded-lg border space-y-1 ${
                    fm.active
                      ? 'bg-emerald-50/70 border-emerald-200 cursor-pointer hover:border-emerald-400 transition-colors'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#142B4A]">
                      {isBn ? fm.titleBn : fm.titleEn}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        fm.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {fm.active
                        ? isBn
                          ? `সক্রিয় (${fm.phase === 'Phase 10' ? 'ফেজ ১০' : 'ফেজ ১১'})`
                          : `Active · ${fm.phase === 'Phase 10' ? 'Ph 10' : 'Ph 11'}`
                        : fm.phase}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {isBn ? fm.item.labelBn : fm.item.labelEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
