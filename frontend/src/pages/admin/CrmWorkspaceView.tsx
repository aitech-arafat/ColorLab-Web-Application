import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Headset,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  KpiMetricCard,
} from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type {
  CustomerFollowUpView,
  CustomerInquiryView,
  CustomerListItemView,
  CustomerServiceIssueView,
} from '../../types/erp';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

export function CrmWorkspaceView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();
  const { hasPermission, databaseStatus } = useAuth();

  const canManageInquiries = hasPermission('customers.manage_inquiries');
  const canManageFollowUps = hasPermission('customers.manage_follow_ups');
  const canManageIssues = hasPermission('customers.manage_service_issues');
  const canCreateQuote = hasPermission('quotations.create');

  const [tab, setTab] = useState<'inquiries' | 'follow_ups' | 'issues'>('inquiries');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<Awaited<
    ReturnType<typeof erpApi.getCrmWorkspace>
  > | null>(null);
  const [inquiries, setInquiries] = useState<CustomerInquiryView[]>([]);
  const [followUps, setFollowUps] = useState<CustomerFollowUpView[]>([]);
  const [issues, setIssues] = useState<CustomerServiceIssueView[]>([]);
  const [customerOptions, setCustomerOptions] = useState<CustomerListItemView[]>([]);

  // Filters
  const [inqStatus, setInqStatus] = useState('all');
  const [inqQ, setInqQ] = useState('');
  const [fuStatus, setFuStatus] = useState('pending');
  const [fuOverdueOnly, setFuOverdueOnly] = useState(false);
  const [issueStatus, setIssueStatus] = useState('all');
  const [issueQ, setIssueQ] = useState('');

  // Modals
  const [inqModalOpen, setInqModalOpen] = useState(false);
  const [inqForm, setInqForm] = useState({
    customerId: '',
    prospectName: '',
    prospectPhone: '',
    prospectEmail: '',
    companyName: '',
    inquirySource: 'telephone',
    subject: '',
    printingRequirements: '',
    estimatedQuantity: '500',
    followUpDate: '',
  });

  const [fuModalOpen, setFuModalOpen] = useState(false);
  const [fuForm, setFuForm] = useState({
    customerId: '',
    title: '',
    followUpDate: new Date().toISOString().slice(0, 10),
    followUpTime: '11:00',
    priority: 'normal',
    instructions: '',
  });
  const [completeModalId, setCompleteModalId] = useState<number | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');

  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({
    customerId: '',
    category: 'order_inquiry',
    subject: '',
    description: '',
    priority: 'normal',
  });
  const [resolveIssueId, setResolveIssueId] = useState<number | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const loadAll = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ws, inqRes, fuRes, issRes, custRes] = await Promise.all([
        erpApi.getCrmWorkspace(),
        erpApi.listInquiries({ status: inqStatus, q: inqQ.trim() || undefined, limit: 40 }),
        erpApi.listFollowUps({ status: fuStatus, overdueOnly: fuOverdueOnly, limit: 40 }),
        erpApi.listServiceIssues({ status: issueStatus, q: issueQ.trim() || undefined, limit: 40 }),
        erpApi.listCustomers({ limit: 50 }).catch(() => ({ items: [] })),
      ]);
      setWorkspace(ws);
      setInquiries(inqRes.items);
      setFollowUps(fuRes.items);
      setIssues(issRes.items);
      setCustomerOptions(custRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CRM workspace.');
    } finally {
      setLoading(false);
    }
  }, [databaseStatus, inqStatus, inqQ, fuStatus, fuOverdueOnly, issueStatus, issueQ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await erpApi.createInquiry({
        customerId: inqForm.customerId ? Number(inqForm.customerId) : null,
        prospectName: inqForm.prospectName.trim(),
        prospectPhone: inqForm.prospectPhone.trim(),
        prospectEmail: inqForm.prospectEmail.trim() || null,
        companyName: inqForm.companyName.trim() || null,
        inquirySource: inqForm.inquirySource,
        subject: inqForm.subject.trim(),
        printingRequirements: inqForm.printingRequirements.trim(),
        estimatedQuantity: inqForm.estimatedQuantity ? Number(inqForm.estimatedQuantity) : null,
        followUpDate: inqForm.followUpDate || null,
      });
      setInqModalOpen(false);
      setInqForm({
        customerId: '',
        prospectName: '',
        prospectPhone: '',
        prospectEmail: '',
        companyName: '',
        inquirySource: 'telephone',
        subject: '',
        printingRequirements: '',
        estimatedQuantity: '500',
        followUpDate: '',
      });
      setNotice(`Created inquiry ${res.inquiry.inquiryNumber}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create inquiry.');
    }
  };

  const handleConvertToQuote = async (inq: CustomerInquiryView) => {
    setError(null);
    try {
      const res = await erpApi.convertInquiryToQuotation(inq.id);
      setNotice(
        `Converted inquiry ${inq.inquiryNumber} into Quotation ${res.quotation.quoteNumber}.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to convert inquiry to quotation.');
    }
  };

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await erpApi.createFollowUp({
        customerId: Number(fuForm.customerId),
        title: fuForm.title.trim(),
        followUpDate: fuForm.followUpDate,
        followUpTime: fuForm.followUpTime,
        priority: fuForm.priority,
        instructions: fuForm.instructions.trim() || null,
      });
      setFuModalOpen(false);
      setFuForm((f) => ({ ...f, title: '', instructions: '' }));
      setNotice('Follow-up scheduled.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule follow-up.');
    }
  };

  const handleCompleteFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeModalId) return;
    setError(null);
    try {
      await erpApi.completeFollowUp(completeModalId, completionNotes.trim());
      setCompleteModalId(null);
      setCompletionNotes('');
      setNotice('Follow-up marked completed.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete follow-up.');
    }
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await erpApi.createServiceIssue({
        customerId: Number(issueForm.customerId),
        category: issueForm.category,
        subject: issueForm.subject.trim(),
        description: issueForm.description.trim(),
        priority: issueForm.priority,
      });
      setIssueModalOpen(false);
      setIssueForm({
        customerId: '',
        category: 'order_inquiry',
        subject: '',
        description: '',
        priority: 'normal',
      });
      setNotice(`Logged service issue ${res.issueNumber}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log service issue.');
    }
  };

  const handleResolveIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveIssueId) return;
    setError(null);
    try {
      await erpApi.resolveServiceIssue(resolveIssueId, resolutionNotes.trim());
      setResolveIssueId(null);
      setResolutionNotes('');
      setNotice('Service issue resolved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve issue.');
    }
  };

  if (databaseStatus !== 'ready') {
    return (
      <ErpEmptyState
        title={isBn ? 'সিআরএম ওয়ার্কস্পেসের জন্য MySQL প্রয়োজন' : 'Live MySQL Required for CRM'}
        description="Inquiries, follow-ups, communications, and service tickets require MySQL without mock leads."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Headset className="w-5 h-5 text-[#F28C28]" />
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'সিআরএম ও সেলস এক্সিকিউটিভ ওয়ার্কস্পেস' : 'CRM & Sales Executive Workspace'}
            </h2>
            <p className="text-xs text-slate-500">
              {workspace
                ? `Scope: ${workspace.scope === 'assigned' ? 'Assigned Customers Only' : 'Organization-wide'} · Business Timezone: Asia/Dhaka`
                : 'Leads, follow-ups, and customer service resolution'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManageInquiries ? (
            <button
              type="button"
              onClick={() => setInqModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Inquiry
            </button>
          ) : null}
          {canManageFollowUps ? (
            <button
              type="button"
              onClick={() => setFuModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" /> Schedule Follow-up
            </button>
          ) : null}
          {canManageIssues ? (
            <button
              type="button"
              onClick={() => setIssueModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
            >
              <AlertCircle className="w-3.5 h-3.5" /> Log Service Issue
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh CRM workspace"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {workspace ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiMetricCard
            label={isBn ? 'কাস্টমার সংখ্যা' : 'Scoped Customers'}
            value={workspace.assignedCustomersCount}
            icon={Users}
            onClick={() => navigate(resolveAdminUrl('/customers'))}
          />
          <KpiMetricCard
            label={isBn ? 'সক্রিয় অনুসন্ধান' : 'Active Inquiries'}
            value={workspace.activeInquiriesCount}
            sublabel={`New leads: ${workspace.newInquiriesCount}`}
            icon={MessageSquare}
            onClick={() => setTab('inquiries')}
          />
          <KpiMetricCard
            label={isBn ? 'ফলো-আপ (অপেক্ষমাণ / বিলম্বিত)' : 'Pending / Overdue Follow-ups'}
            value={`${workspace.pendingFollowUpsCount} / ${workspace.overdueFollowUpsCount}`}
            icon={Clock}
            onClick={() => setTab('follow_ups')}
          />
          <KpiMetricCard
            label={isBn ? 'খোলা সার্ভিস ইস্যু' : 'Open Service Issues'}
            value={workspace.openServiceIssuesCount}
            icon={AlertCircle}
            onClick={() => setTab('issues')}
          />
        </div>
      ) : null}

      {notice ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-medium">
          {error}
        </div>
      ) : null}

      {/* Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 p-1.5 flex flex-wrap gap-1">
        {(
          [
            { key: 'inquiries', label: `Inquiries & Leads (${inquiries.length})` },
            { key: 'follow_ups', label: `Follow-up Queue (${followUps.length})` },
            { key: 'issues', label: `Service Issues (${issues.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === t.key ? 'bg-[#142B4A] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Inquiries Tab */}
      {tab === 'inquiries' ? (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={inqQ}
                onChange={(e) => setInqQ(e.target.value)}
                placeholder="Search inquiry #, prospect, company, subject..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              value={inqStatus}
              onChange={(e) => setInqStatus(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              aria-label="Filter inquiries by status"
            >
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="qualified">Qualified</option>
              <option value="quoted">Quoted</option>
              <option value="won">Won</option>
              <option value="lost">Lost</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          {inquiries.length === 0 ? (
            <ErpEmptyState
              title="No Inquiries Found"
              description="Log incoming phone, WhatsApp, email, or walk-in printing inquiries here and convert qualified leads into custom quotations in one click."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Inquiry #</th>
                    <th className="px-4 py-3 text-left font-semibold">Prospect / Customer</th>
                    <th className="px-4 py-3 text-left font-semibold">Printing Need</th>
                    <th className="px-4 py-3 text-left font-semibold">Source</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inquiries.map((inq) => (
                    <tr key={inq.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-[#142B4A]">{inq.inquiryNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#142B4A]">{inq.prospectName}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {inq.prospectPhone}
                          {inq.companyName ? ` · ${inq.companyName}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-medium text-slate-800">{inq.subject}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {inq.printingRequirements}
                        </div>
                      </td>
                      <td className="px-4 py-3 capitalize">{inq.inquirySource.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3">
                        {canManageInquiries ? (
                          <select
                            value={inq.status}
                            onChange={async (e) => {
                              await erpApi.updateInquiry(inq.id, { status: e.target.value });
                              await loadAll();
                            }}
                            className="px-2 py-1 rounded border border-slate-300 text-xs"
                            aria-label={`Status for ${inq.inquiryNumber}`}
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="qualified">Qualified</option>
                            <option value="quoted">Quoted</option>
                            <option value="won">Won</option>
                            <option value="lost">Lost</option>
                            <option value="closed">Closed</option>
                          </select>
                        ) : (
                          <ErpStatusBadge status={inq.status} />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {inq.convertedQuoteNumber ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(resolveAdminUrl(`/quotations?q=${encodeURIComponent(inq.convertedQuoteNumber!)}`))
                            }
                            className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>{inq.convertedQuoteNumber}</span>
                          </button>
                        ) : canManageInquiries && canCreateQuote ? (
                          <button
                            type="button"
                            onClick={() => void handleConvertToQuote(inq)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#142B4A] text-white font-semibold hover:bg-[#1e3d69] cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3 h-3" /> Create Quotation
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {/* Follow-ups Tab */}
      {tab === 'follow_ups' ? (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3 text-xs">
            <select
              value={fuStatus}
              onChange={(e) => setFuStatus(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300"
            >
              <option value="pending">Pending</option>
              <option value="all">All</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={fuOverdueOnly}
                onChange={(e) => setFuOverdueOnly(e.target.checked)}
              />
              <span className="font-medium text-rose-700">Overdue only</span>
            </label>
          </div>

          {followUps.length === 0 ? (
            <ErpEmptyState
              title="No Follow-ups Scheduled"
              description="Scheduled sales and account follow-ups in Asia/Dhaka time will appear here."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Task</th>
                    <th className="px-4 py-3 text-left font-semibold">Customer</th>
                    <th className="px-4 py-3 text-left font-semibold">Due (Dhaka)</th>
                    <th className="px-4 py-3 text-left font-semibold">Priority</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {followUps.map((fu) => (
                    <tr key={fu.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#142B4A]">{fu.title}</div>
                        {fu.instructions ? (
                          <div className="text-[11px] text-slate-500">{fu.instructions}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => navigate(resolveAdminUrl(`/customers/${fu.customerId}`))}
                          className="font-semibold text-[#142B4A] hover:text-[#F28C28] cursor-pointer"
                        >
                          {fu.customerName || fu.customerCode || `#${fu.customerId}`}
                        </button>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {fu.followUpDate} {fu.followUpTime || ''}
                      </td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={fu.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={fu.isOverdue ? 'overdue' : fu.status} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {fu.status === 'pending' && canManageFollowUps ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setCompleteModalId(fu.id)}
                              className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await erpApi.cancelFollowUp(fu.id, 'Cancelled from queue');
                                await loadAll();
                              }}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {/* Service Issues Tab */}
      {tab === 'issues' ? (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={issueQ}
                onChange={(e) => setIssueQ(e.target.value)}
                placeholder="Search issue #, subject, customer..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300"
              />
            </div>
            <select
              value={issueStatus}
              onChange={(e) => setIssueStatus(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="awaiting_customer">Awaiting Customer</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          {issues.length === 0 ? (
            <ErpEmptyState
              title="No Customer Service Issues"
              description="Track printing quality inquiries, delivery concerns, or post-order support tickets linked directly to customer profiles."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Issue #</th>
                    <th className="px-4 py-3 text-left font-semibold">Customer</th>
                    <th className="px-4 py-3 text-left font-semibold">Subject</th>
                    <th className="px-4 py-3 text-left font-semibold">Priority</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {issues.map((iss) => (
                    <tr key={iss.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-[#142B4A]">{iss.issueNumber}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => navigate(resolveAdminUrl(`/customers/${iss.customerId}`))}
                          className="font-semibold text-[#142B4A] hover:text-[#F28C28] cursor-pointer"
                        >
                          {iss.customerName || iss.customerCode || `#${iss.customerId}`}
                        </button>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-medium text-slate-800">{iss.subject}</div>
                        <div className="text-[11px] text-slate-500 truncate">{iss.description}</div>
                      </td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={iss.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={iss.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {iss.status !== 'resolved' && iss.status !== 'closed' && canManageIssues ? (
                          <button
                            type="button"
                            onClick={() => setResolveIssueId(iss.id)}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Resolve
                          </button>
                        ) : (
                          <span className="text-slate-400">
                            {iss.resolvedByName || 'Closed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {/* Create Inquiry Modal */}
      <ErpModal open={inqModalOpen} onClose={() => setInqModalOpen(false)} title="Create CRM Inquiry">
        <form onSubmit={(e) => void handleCreateInquiry(e)} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Link Existing Customer (Optional)
            </label>
            <select
              value={inqForm.customerId}
              onChange={(e) => {
                const cid = e.target.value;
                const found = customerOptions.find((c) => String(c.id) === cid);
                setInqForm((f) => ({
                  ...f,
                  customerId: cid,
                  prospectName: found ? found.displayName : f.prospectName,
                  prospectPhone: found ? found.phone : f.prospectPhone,
                  prospectEmail: found?.email || f.prospectEmail,
                  companyName: found?.companyName || f.companyName,
                }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="">New / Unregistered Prospect</option>
              {customerOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName} ({c.customerCode} · {c.phone})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Contact Name *</label>
              <input
                type="text"
                required
                value={inqForm.prospectName}
                onChange={(e) => setInqForm((f) => ({ ...f, prospectName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Phone (BD) *</label>
              <input
                type="tel"
                required
                value={inqForm.prospectPhone}
                onChange={(e) => setInqForm((f) => ({ ...f, prospectPhone: e.target.value }))}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Source</label>
              <select
                value={inqForm.inquirySource}
                onChange={(e) => setInqForm((f) => ({ ...f, inquirySource: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="telephone">Telephone</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="walk_in">Walk-in</option>
                <option value="email">Email</option>
                <option value="website_contact">Website Contact</option>
                <option value="referral">Referral</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Estimated Quantity</label>
              <input
                type="number"
                min="1"
                value={inqForm.estimatedQuantity}
                onChange={(e) =>
                  setInqForm((f) => ({ ...f, estimatedQuantity: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Subject *</label>
            <input
              type="text"
              required
              value={inqForm.subject}
              onChange={(e) => setInqForm((f) => ({ ...f, subject: e.target.value }))}
              placeholder="e.g., 5,000 Annual Prospectus Booklets"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Printing Specifications & Requirements *
            </label>
            <textarea
              rows={3}
              required
              value={inqForm.printingRequirements}
              onChange={(e) =>
                setInqForm((f) => ({ ...f, printingRequirements: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInqModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Save Inquiry
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Schedule Follow-up Modal */}
      <ErpModal open={fuModalOpen} onClose={() => setFuModalOpen(false)} title="Schedule Follow-up">
        <form onSubmit={(e) => void handleCreateFollowUp(e)} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Customer *</label>
            <select
              required
              value={fuForm.customerId}
              onChange={(e) => setFuForm((f) => ({ ...f, customerId: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="">Select customer...</option>
              {customerOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName} ({c.customerCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={fuForm.title}
              onChange={(e) => setFuForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              required
              value={fuForm.followUpDate}
              onChange={(e) => setFuForm((f) => ({ ...f, followUpDate: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              type="time"
              value={fuForm.followUpTime}
              onChange={(e) => setFuForm((f) => ({ ...f, followUpTime: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <select
              value={fuForm.priority}
              onChange={(e) => setFuForm((f) => ({ ...f, priority: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={fuForm.instructions}
            onChange={(e) => setFuForm((f) => ({ ...f, instructions: e.target.value }))}
            placeholder="Follow-up instructions..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFuModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Schedule
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Complete Follow-up Modal */}
      <ErpModal
        open={completeModalId !== null}
        onClose={() => setCompleteModalId(null)}
        title="Complete Follow-up"
      >
        <form onSubmit={(e) => void handleCompleteFollowUp(e)} className="space-y-3 text-xs">
          <textarea
            rows={3}
            required
            minLength={2}
            value={completionNotes}
            onChange={(e) => setCompletionNotes(e.target.value)}
            placeholder="Outcome & completion notes..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompleteModalId(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
            >
              Mark Completed
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Create Service Issue Modal */}
      <ErpModal
        open={issueModalOpen}
        onClose={() => setIssueModalOpen(false)}
        title="Log Customer Service Issue"
      >
        <form onSubmit={(e) => void handleCreateIssue(e)} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Customer *</label>
            <select
              required
              value={issueForm.customerId}
              onChange={(e) => setIssueForm((f) => ({ ...f, customerId: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="">Select customer...</option>
              {customerOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName} ({c.customerCode})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={issueForm.category}
              onChange={(e) => setIssueForm((f) => ({ ...f, category: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="order_inquiry">Order Inquiry</option>
              <option value="printing_quality">Printing Quality</option>
              <option value="artwork_concern">Artwork Concern</option>
              <option value="delivery_concern">Delivery Concern</option>
              <option value="payment_inquiry">Payment Inquiry</option>
              <option value="quotation_inquiry">Quotation Inquiry</option>
              <option value="other">Other</option>
            </select>
            <select
              value={issueForm.priority}
              onChange={(e) => setIssueForm((f) => ({ ...f, priority: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <input
            type="text"
            required
            value={issueForm.subject}
            onChange={(e) => setIssueForm((f) => ({ ...f, subject: e.target.value }))}
            placeholder="Issue Subject *"
            className="w-full px-3 py-2 rounded-lg border border-slate-300"
          />
          <textarea
            rows={3}
            required
            value={issueForm.description}
            onChange={(e) => setIssueForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Detailed description *"
            className="w-full px-3 py-2 rounded-lg border border-slate-300"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIssueModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Submit Issue
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Resolve Service Issue Modal */}
      <ErpModal
        open={resolveIssueId !== null}
        onClose={() => setResolveIssueId(null)}
        title="Resolve Service Issue"
      >
        <form onSubmit={(e) => void handleResolveIssue(e)} className="space-y-3 text-xs">
          <textarea
            rows={3}
            required
            minLength={5}
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
            placeholder="Describe final resolution details..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolveIssueId(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
            >
              Mark Resolved
            </button>
          </div>
        </form>
      </ErpModal>
    </div>
  );
}
