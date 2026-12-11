import { useCallback, useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  Columns3,
  Cpu,
  Database,
  LayoutList,
  Plus,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { authApi } from '../../services/authApi';
import { erpApi } from '../../services/erpApi';
import type { ManagedUserView } from '../../types/auth';
import type {
  MachineAvailabilityWindowItem,
  ProductionAwaitingOrderItem,
  ProductionCalendarPayload,
  ProductionDashboardPayload,
  ProductionJobDetailData,
  ProductionJobListItem,
  ProductionMachineItem,
  ProductionOperationalReports,
} from '../../types/erp';
import { ProductionCalendarTab } from './production/ProductionCalendarTab';
import { CreateProductionJobModal } from './production/ProductionHelpers';
import { ProductionJobDetailDrawer } from './production/ProductionJobDetailDrawer';
import { ProductionKanbanTab } from './production/ProductionKanbanTab';
import { ProductionMachinesTab } from './production/ProductionMachinesTab';
import { ProductionOverviewTab } from './production/ProductionOverviewTab';
import { ProductionReportsTab } from './production/ProductionReportsTab';
import { ProductionStaffTab } from './production/ProductionStaffTab';

type ProductionTabKey = 'overview' | 'kanban' | 'calendar' | 'machines' | 'my_work' | 'reports';

export function ProductionManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { user, databaseStatus, hasAnyPermission } = useAuth();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // RBAC flags
  const hasViewAll = hasAnyPermission('production.view_all', 'production.view', 'production.manage');
  const canCreate = hasAnyPermission('production.create', 'production.manage');
  const canManageCards = hasAnyPermission('production.manage_job_cards', 'production.manage');
  const canManageSchedules = hasAnyPermission('production.manage_schedules', 'production.manage');
  const canManageMachines = hasAnyPermission('production.manage_machines', 'production.manage');
  const canExecuteTasks = hasAnyPermission(
    'production.execute_tasks',
    'production.update_task',
    'production.manage_job_cards',
    'production.manage',
  );
  const canHold = hasAnyPermission('production.hold_resume', 'production.manage');
  const canManageMaterials = hasAnyPermission('production.manage_materials', 'production.manage');
  const canRecordWastage = hasAnyPermission('production.record_wastage', 'production.manage');
  const canInspectQc = hasAnyPermission('production.inspect_qc', 'production.manage');
  const canManageRework = hasAnyPermission('production.manage_rework', 'production.manage');
  const canViewCosts = hasAnyPermission('production.view_costs', 'accounting.view', 'accounting.manage');
  const canViewReports = hasAnyPermission('production.view_reports', 'reports.view_operational', 'production.manage');
  const canComplete = hasAnyPermission('production.complete', 'production.manage');
  const canApproveCorrections = hasAnyPermission('production.approve_corrections', 'production.manage');

  const isPureStaffDefault = !hasViewAll && canExecuteTasks;

  const resolveInitialTab = (): ProductionTabKey => {
    const paramTab = searchParams.get('tab') as ProductionTabKey | null;
    if (
      paramTab &&
      ['overview', 'kanban', 'calendar', 'machines', 'my_work', 'reports'].includes(paramTab)
    ) {
      return paramTab;
    }
    if (pathname.endsWith('/my-work') || isPureStaffDefault) {
      return 'my_work';
    }
    return 'overview';
  };

  const [activeTab, setActiveTab] = useState<ProductionTabKey>(resolveInitialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');

  // Calendar Filters
  const [calStartDate, setCalStartDate] = useState('');
  const [calEndDate, setCalEndDate] = useState('');
  const [calMachineFilter, setCalMachineFilter] = useState('');
  const [calStaffFilter, setCalStaffFilter] = useState('');

  // Data States
  const [dashboard, setDashboard] = useState<ProductionDashboardPayload | null>(null);
  const [jobs, setJobs] = useState<ProductionJobListItem[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [calendar, setCalendar] = useState<ProductionCalendarPayload>({
    schedules: [],
    unscheduledQueue: [],
  });
  const [machines, setMachines] = useState<ProductionMachineItem[]>([]);
  const [machineWindows, setMachineWindows] = useState<MachineAvailabilityWindowItem[]>([]);
  const [reports, setReports] = useState<ProductionOperationalReports | null>(null);
  const [staffUsers, setStaffUsers] = useState<ManagedUserView[]>([]);

  // Detail & Modal States
  const [selectedDetail, setSelectedDetail] = useState<ProductionJobDetailData | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createInitialOrder, setCreateInitialOrder] = useState<ProductionAwaitingOrderItem | null>(
    null,
  );

  // Sync URL query params -> tab or direct jobId open
  useEffect(() => {
    const paramTab = searchParams.get('tab') as ProductionTabKey | null;
    if (
      paramTab &&
      ['overview', 'kanban', 'calendar', 'machines', 'my_work', 'reports'].includes(paramTab)
    ) {
      setActiveTab(paramTab);
    } else if (pathname.endsWith('/my-work')) {
      setActiveTab('my_work');
    }
    const q = searchParams.get('q');
    if (q !== null) {
      setSearchQuery(q);
    }
  }, [searchParams, pathname]);

  const loadWorkspaceData = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const promises: Promise<void>[] = [];

      if (hasViewAll || canManageCards) {
        promises.push(
          erpApi.getProductionDashboard().then((res) => setDashboard(res)),
          erpApi
            .listProductionJobs({
              status: statusFilter,
              stageKey: stageFilter,
              priority: priorityFilter,
              search: searchQuery.trim() || undefined,
              limit: 60,
            })
            .then((res) => {
              setJobs(res.items);
              setTotalJobs(res.total);
            }),
        );
      }

      if (hasViewAll || canManageSchedules || canManageMachines) {
        promises.push(
          erpApi.listProductionMachines().then((res) => {
            setMachines(res.machines);
            setMachineWindows(res.windows);
          }),
        );
      }

      if (activeTab === 'calendar' && (hasViewAll || canManageSchedules || canExecuteTasks)) {
        promises.push(
          erpApi
            .listProductionCalendar({
              startDate: calStartDate || undefined,
              endDate: calEndDate || undefined,
              machineId: calMachineFilter ? Number(calMachineFilter) : undefined,
              staffId: calStaffFilter ? Number(calStaffFilter) : undefined,
            })
            .then((res) => setCalendar(res)),
        );
      }

      if (activeTab === 'reports' && (canViewReports || hasViewAll)) {
        promises.push(erpApi.getProductionOperationalReports().then((res) => setReports(res)));
      }

      if (hasViewAll || canManageCards || canManageSchedules) {
        promises.push(
          authApi
            .listUsers({ limit: 100 })
            .then((res) => setStaffUsers(res.users))
            .catch(() => setStaffUsers([])),
        );
      }

      await Promise.all(promises);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load production workspace.');
    } finally {
      setLoading(false);
    }
  }, [
    databaseStatus,
    hasViewAll,
    canManageCards,
    canManageSchedules,
    canManageMachines,
    canExecuteTasks,
    canViewReports,
    activeTab,
    statusFilter,
    stageFilter,
    priorityFilter,
    searchQuery,
    calStartDate,
    calEndDate,
    calMachineFilter,
    calStaffFilter,
  ]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const openJobDetail = useCallback(async (jobIdOrNum: string | number) => {
    setDetailLoading(true);
    setError(null);
    try {
      const res = await erpApi.getProductionJobDetail(jobIdOrNum);
      setSelectedDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open production job card.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // Auto-open job card if ?jobId= is in query
  useEffect(() => {
    if (databaseStatus !== 'ready') return;
    const jobIdParam = searchParams.get('jobId');
    if (jobIdParam && (!selectedDetail || String(selectedDetail.job.id) !== jobIdParam)) {
      void openJobDetail(jobIdParam);
    }
  }, [databaseStatus, searchParams, openJobDetail, selectedDetail]);

  const handleTabChange = (tab: ProductionTabKey) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  if (databaseStatus !== 'ready') {
    return (
      <div className="max-w-3xl bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-3 text-[#142B4A]">
          <Database className="w-6 h-6 text-[#F28C28]" />
          <div>
            <h2 className="text-lg font-bold">
              {isBn
                ? 'প্রোডাকশন, জব কার্ড ও কিউসি ওয়ার্কস্পেস'
                : 'Production Management, Job Cards & QC'}
            </h2>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'লাইভ MySQL সংযোগ সক্রিয় হলে এই মডিউলটি পূর্ণভাবে কাজ করবে।'
                : 'Connect live MySQL to view production jobs, press scheduling, and QC records.'}
            </p>
          </div>
        </div>
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 leading-relaxed">
          {isBn
            ? 'ডাটাবেজ বর্তমানে সংযুক্ত নয়। কোনো ডেমো জব কার্ড, মেশিন বা শিডিউল প্রদর্শিত হচ্ছে না।'
            : 'MySQL is currently disconnected in this environment. No synthetic production jobs, press schedules, or quality inspections are displayed.'}
        </div>
      </div>
    );
  }

  if (selectedDetail) {
    return (
      <ProductionJobDetailDrawer
        isBn={isBn}
        detail={selectedDetail}
        staffUsers={staffUsers}
        permissions={{
          canManageCards,
          canExecuteTasks,
          canHold,
          canManageMaterials,
          canRecordWastage,
          canInspectQc,
          canManageRework,
          canViewCosts,
          canComplete,
          canApproveCorrections,
        }}
        onBack={() => {
          setSelectedDetail(null);
          const next = new URLSearchParams(searchParams);
          next.delete('jobId');
          setSearchParams(next, { replace: true });
          void loadWorkspaceData();
        }}
        onUpdated={(nextDetail) => setSelectedDetail(nextDetail)}
        onOpenOtherJob={(otherId) => void openJobDetail(otherId)}
      />
    );
  }

  const allTabConfigs: Array<{
    key: ProductionTabKey;
    labelEn: string;
    labelBn: string;
    icon: typeof LayoutList;
    visible: boolean;
  }> = [
    {
      key: 'overview',
      labelEn: 'Overview & Jobs',
      labelBn: 'ওভারভিউ ও জব তালিকা',
      icon: LayoutList,
      visible: hasViewAll || canManageCards,
    },
    {
      key: 'kanban',
      labelEn: '10-Stage Kanban',
      labelBn: '১০-ধাপ কানবান',
      icon: Columns3,
      visible: hasViewAll || canManageCards,
    },
    {
      key: 'calendar',
      labelEn: 'Press Schedule',
      labelBn: 'প্রেস শিডিউল',
      icon: Calendar,
      visible: hasViewAll || canManageSchedules,
    },
    {
      key: 'machines',
      labelEn: 'Machines & Downtime',
      labelBn: 'মেশিন ও মেইনটেন্যান্স',
      icon: Cpu,
      visible: hasViewAll || canManageMachines,
    },
    {
      key: 'my_work',
      labelEn: 'My Work Queue',
      labelBn: 'আমার কাজের তালিকা',
      icon: UserCheck,
      visible: canExecuteTasks,
    },
    {
      key: 'reports',
      labelEn: 'Production Reports',
      labelBn: 'প্রোডাকশন রিপোর্ট',
      icon: BarChart3,
      visible: canViewReports || hasViewAll,
    },
  ];
  const tabs = allTabConfigs.filter((t) => t.visible);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn
              ? 'প্রোডাকশন, জব কার্ড ও কোয়ালিটি কন্ট্রোল'
              : 'Production, Job Cards & Quality Control'}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {isBn
              ? 'অর্ডার থেকে ১০-ধাপ প্রোডাকশন, প্রেস শিডিউলিং, ওয়েস্টেজ, ১৫-পয়েন্ট কিউসি ও ডেলিভারি হ্যান্ডওভার।'
              : '10-stage commercial printing workflow, press scheduling, material planning, 15-point QC, rework & delivery handover.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadWorkspaceData()}
            disabled={loading || detailLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setCreateInitialOrder(null);
                setCreateModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] hover:bg-[#d97719] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBn ? 'নতুন জব তৈরি' : 'Create Production Job'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs">
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabChange(tab.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#142B4A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#142B4A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isBn ? tab.labelBn : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {loading && !dashboard && activeTab !== 'my_work' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          {isBn ? 'প্রোডাকশন ডাটা লোড হচ্ছে...' : 'Loading live production workspace...'}
        </div>
      ) : activeTab === 'overview' && dashboard ? (
        <ProductionOverviewTab
          isBn={isBn}
          canCreate={canCreate}
          dashboard={dashboard}
          jobs={jobs}
          totalJobs={totalJobs}
          statusFilter={statusFilter}
          stageFilter={stageFilter}
          priorityFilter={priorityFilter}
          searchQuery={searchQuery}
          onStatusFilterChange={setStatusFilter}
          onStageFilterChange={setStageFilter}
          onPriorityFilterChange={setPriorityFilter}
          onSearchQueryChange={setSearchQuery}
          onOpenCreateJob={(order) => {
            setCreateInitialOrder(order);
            setCreateModalOpen(true);
          }}
          onOpenJobDetail={(id) => void openJobDetail(id)}
        />
      ) : activeTab === 'kanban' ? (
        <ProductionKanbanTab
          isBn={isBn}
          canTransition={canManageCards || canExecuteTasks}
          jobs={jobs}
          onOpenJobDetail={(id) => void openJobDetail(id)}
          onRefresh={loadWorkspaceData}
        />
      ) : activeTab === 'calendar' ? (
        <ProductionCalendarTab
          isBn={isBn}
          canManageSchedules={canManageSchedules}
          calendar={calendar}
          machines={machines}
          staffUsers={staffUsers}
          startDate={calStartDate}
          endDate={calEndDate}
          machineFilterId={calMachineFilter}
          staffFilterId={calStaffFilter}
          onStartDateChange={setCalStartDate}
          onEndDateChange={setCalEndDate}
          onMachineFilterChange={setCalMachineFilter}
          onStaffFilterChange={setCalStaffFilter}
          onOpenJobDetail={(id) => void openJobDetail(id)}
          onRefresh={loadWorkspaceData}
        />
      ) : activeTab === 'machines' ? (
        <ProductionMachinesTab
          isBn={isBn}
          canManageMachines={canManageMachines}
          machines={machines}
          windows={machineWindows}
          onRefresh={loadWorkspaceData}
        />
      ) : activeTab === 'my_work' ? (
        <ProductionStaffTab
          isBn={isBn}
          userId={user?.id || 0}
          onOpenJobDetail={(id) => void openJobDetail(id)}
        />
      ) : activeTab === 'reports' ? (
        <ProductionReportsTab isBn={isBn} reports={reports} />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          {isBn
            ? 'এই ট্যাবের জন্য প্রয়োজনীয় অনুমতি বা ডাটা অনুপস্থিত।'
            : 'Select an available production tab above.'}
        </div>
      )}

      {createModalOpen && dashboard && (
        <CreateProductionJobModal
          open={createModalOpen}
          isBn={isBn}
          canApproveCorrections={canApproveCorrections}
          initialOrder={createInitialOrder}
          templates={dashboard.templates}
          onClose={() => {
            setCreateModalOpen(false);
            setCreateInitialOrder(null);
          }}
          onCreated={(detail) => {
            setCreateModalOpen(false);
            setCreateInitialOrder(null);
            setSelectedDetail(detail);
          }}
        />
      )}
    </div>
  );
}
