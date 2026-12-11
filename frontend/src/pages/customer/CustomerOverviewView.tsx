import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  FileImage,
  FileSpreadsheet,
  Package,
  RefreshCw,
  Save,
  User,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import {
  ErpEmptyState,
  ErpStatusBadge,
  KpiMetricCard,
  formatBdt,
} from '../../components/admin/ErpPrimitives';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { erpApi } from '../../services/erpApi';
import type { NotificationItem } from '../../types/erp';
import { formatDisplayDate } from '../../utils/formatters';

type OverviewData = Awaited<ReturnType<typeof erpApi.getCustomerPortalOverview>>;

export function CustomerOverviewView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { databaseStatus, refreshAuth } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [data, setData] = useState<OverviewData | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    companyName: '',
    contactPerson: '',
    phone: '',
    alternatePhone: '',
    whatsappNumber: '',
    preferredLanguage: 'en' as 'en' | 'bn',
    preferredChannel: 'portal' as 'phone' | 'whatsapp' | 'email' | 'in_person' | 'portal',
    taxBinTin: '',
  });

  const loadAll = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ov, notifs] = await Promise.all([
        erpApi.getCustomerPortalOverview(),
        erpApi.listCustomerNotifications({ limit: 8 }).catch(() => ({
          items: [],
          total: 0,
          unreadCount: 0,
        })),
      ]);
      setData(ov);
      setNotifications(notifs.items);
      setUnreadCount(notifs.unreadCount);
      setProfileForm({
        displayName: ov.profile.displayName || '',
        companyName: ov.profile.companyName || '',
        contactPerson: ov.profile.contactPerson || '',
        phone: ov.profile.phone || '',
        alternatePhone: ov.profile.alternatePhone || '',
        whatsappNumber: ov.profile.whatsappNumber || '',
        preferredLanguage: ov.profile.preferredLanguage || 'en',
        preferredChannel: ov.profile.preferredChannel || 'portal',
        taxBinTin: ov.profile.taxBinTin || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer dashboard.');
    } finally {
      setLoading(false);
    }
  }, [databaseStatus]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice(null);
    setError(null);
    try {
      const updated = await erpApi.updateCustomerPortalProfile({
        displayName: profileForm.displayName.trim(),
        companyName: profileForm.companyName.trim() || null,
        contactPerson: profileForm.contactPerson.trim() || null,
        phone: profileForm.phone.trim(),
        alternatePhone: profileForm.alternatePhone.trim() || null,
        whatsappNumber: profileForm.whatsappNumber.trim() || null,
        preferredLanguage: profileForm.preferredLanguage,
        preferredChannel: profileForm.preferredChannel,
        taxBinTin: profileForm.taxBinTin.trim() || null,
      });
      setData(updated);
      setNotice(
        isBn
          ? 'আপনার কাস্টমার প্রোফাইল সফলভাবে হালনাগাদ হয়েছে।'
          : 'Your customer profile preferences were updated.',
      );
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      await erpApi.markCustomerNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notification read.');
    }
  };

  if (databaseStatus !== 'ready') {
    return (
      <StateNotice
        tone="warning"
        title={isBn ? 'ডাটাবেজ সংযোগ অনুপলব্ধ' : 'Live Database Connection Required'}
        message={
          isBn
            ? 'লাইভ MySQL কনফিগার করা হলে আপনার অর্ডার, কোটেশন ও আর্টওয়ার্ক সারসংক্ষেপ এখানে প্রদর্শিত হবে।'
            : 'Once MySQL is configured, your live orders, quotations, and artwork approvals will appear here.'
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'কাস্টমার পোর্টাল ওভারভিউ' : 'Customer Account Overview'}
            </h2>
            {data?.profile.customerCode && (
              <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] font-mono text-xs font-semibold">
                {data.profile.customerCode}
              </span>
            )}
            {data?.profile.classificationNameEn && (
              <span className="px-2 py-0.5 rounded bg-orange-50 text-[#142B4A] border border-orange-200 text-xs font-semibold">
                {isBn
                  ? data.profile.classificationNameBn || data.profile.classificationNameEn
                  : data.profile.classificationNameEn}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {data?.profile.memberSince
              ? isBn
                ? `সদস্য শুরু: ${formatDisplayDate(data.profile.memberSince, language)}`
                : `Member since ${formatDisplayDate(data.profile.memberSince, language)}`
              : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {error && <StateNotice tone="error" title={error} />}
      {notice && <StateNotice tone="success" title={notice} />}

      {/* Summary KPIs */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiMetricCard
            label={isBn ? 'মোট অর্ডার' : 'Total Orders'}
            value={data.summary.totalOrders}
            sublabel={
              isBn
                ? `${data.summary.activeOrders}টি সক্রিয় অর্ডার`
                : `${data.summary.activeOrders} active in workflow`
            }
            icon={Package}
          />
          <KpiMetricCard
            label={isBn ? 'কাস্টম কোটেশন' : 'Quotations'}
            value={data.summary.totalQuotes}
            sublabel={
              isBn
                ? `${data.summary.pendingDecisionQuotes}টি অনুমোদনের অপেক্ষায়`
                : `${data.summary.pendingDecisionQuotes} awaiting decision`
            }
            icon={FileSpreadsheet}
          />
          <KpiMetricCard
            label={isBn ? 'আর্টওয়ার্ক অনুমোদন' : 'Artwork Requests'}
            value={data.summary.totalArtwork}
            sublabel={
              isBn
                ? `${data.summary.awaitingApprovalArtwork}টি প্রুফ অনুমোদনের অপেক্ষায়`
                : `${data.summary.awaitingApprovalArtwork} proof(s) awaiting approval`
            }
            icon={FileImage}
          />
          <KpiMetricCard
            label={isBn ? 'অপঠিত নোটিফিকেশন' : 'Unread Alerts'}
            value={unreadCount}
            sublabel={
              isBn ? 'অর্ডার, কোটেশন ও আর্টওয়ার্ক আপডেট' : 'Orders, quotes & artwork updates'
            }
            icon={Bell}
          />
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => navigate('/customer?tab=orders')}
          className="bg-white rounded-xl border border-slate-200 hover:border-[#F28C28] p-4 flex items-center justify-between text-left cursor-pointer transition-colors"
        >
          <div>
            <div className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track & Manage Orders'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {isBn ? '১৯-ধাপের প্রিন্টিং অগ্রগতি দেখুন' : 'Inspect live status & reorder items'}
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#F28C28]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/customer?tab=artwork')}
          className="bg-white rounded-xl border border-slate-200 hover:border-[#F28C28] p-4 flex items-center justify-between text-left cursor-pointer transition-colors"
        >
          <div>
            <div className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'আর্টওয়ার্ক ও প্রুফ' : 'Artwork & Proof Center'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {isBn ? 'ফাইল আপলোড বা প্রুফ অনুমোদন করুন' : 'Upload design files or approve proofs'}
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#F28C28]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/customer?tab=quotations')}
          className="bg-white rounded-xl border border-slate-200 hover:border-[#F28C28] p-4 flex items-center justify-between text-left cursor-pointer transition-colors"
        >
          <div>
            <div className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'কোটেশন পর্যালোচনা' : 'Review Quotations'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {isBn ? 'মূল্য প্রস্তাব গ্রহণ বা কনভার্ট করুন' : 'Accept quoted estimates & place orders'}
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#F28C28]" />
        </button>
      </div>

      {/* Main Grid: Recent Orders + Notifications + Self-Service Profile */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Recent Orders & Notifications */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'সাম্প্রতিক অর্ডারসমূহ' : 'Recent Printing Orders'}
              </h3>
              <button
                type="button"
                onClick={() => navigate('/customer?tab=orders')}
                className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
              >
                {isBn ? 'সব দেখুন' : 'View All Orders'}
              </button>
            </div>
            {!data || data.recentOrders.length === 0 ? (
              <div className="p-4">
                <ErpEmptyState
                  title={isBn ? 'কোনো অর্ডার পাওয়া যায়নি' : 'No Orders Placed Yet'}
                  description={
                    isBn
                      ? 'প্রিন্টিং অর্ডার করলে এখানে লাইভ অগ্রগতি দেখা যাবে।'
                      : 'Once you place a printing order, live status tracking appears here.'
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">
                        {isBn ? 'অর্ডার #' : 'Order #'}
                      </th>
                      <th className="text-left px-4 py-2.5 font-semibold">
                        {isBn ? 'অবস্থা' : 'Status'}
                      </th>
                      <th className="text-right px-4 py-2.5 font-semibold">
                        {isBn ? 'মোট টাকা' : 'Total'}
                      </th>
                      <th className="text-right px-4 py-2.5 font-semibold">
                        {isBn ? 'তারিখ' : 'Date'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentOrders.map((ord) => (
                      <tr
                        key={ord.id}
                        onClick={() => navigate('/customer?tab=orders')}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-4 py-2.5 font-mono font-bold text-[#142B4A]">
                          {ord.orderNumber}
                        </td>
                        <td className="px-4 py-2.5">
                          <ErpStatusBadge
                            status={ord.statusKey}
                            label={isBn ? ord.statusNameBn || ord.statusNameEn : ord.statusNameEn}
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-[#142B4A] tabular-nums">
                          {formatBdt(ord.totalAmount)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-500">
                          {formatDisplayDate(ord.createdAt, language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Notifications Inbox */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#F28C28]" />
                <h3 className="text-sm font-bold text-[#142B4A]">
                  {isBn ? 'নোটিফিকেশন ইনবক্স' : 'Notifications Inbox'}
                </h3>
              </div>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">
                  {unreadCount} {isBn ? 'অপঠিত' : 'unread'}
                </span>
              )}
            </div>
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {isBn ? 'কোনো নতুন নোটিফিকেশন নেই।' : 'No account notifications right now.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((item) => (
                  <div
                    key={item.id}
                    className={`p-4 flex items-start justify-between gap-3 ${
                      !item.isRead ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-bold text-[#142B4A]">
                        {isBn ? item.titleBn || item.titleEn : item.titleEn}
                      </div>
                      <p className="text-xs text-slate-600">
                        {isBn ? item.bodyBn || item.bodyEn : item.bodyEn}
                      </p>
                      <div className="text-[11px] text-slate-400">
                        {formatDisplayDate(item.createdAt, language)}
                      </div>
                    </div>
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#142B4A] shrink-0 cursor-pointer"
                      >
                        <CheckCheck className="w-3 h-3 text-emerald-600" />
                        <span>{isBn ? 'পঠিত' : 'Mark Read'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Self-Service Customer Profile & Preferences */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <User className="w-4 h-4 text-[#F28C28]" />
            <div>
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'কাস্টমার প্রোফাইল ও যোগাযোগ পছন্দ' : 'Customer Profile & Preferences'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isBn
                  ? 'কোম্পানির তথ্য, ফোন নম্বর ও পছন্দের মাধ্যম হালনাগাদ করুন'
                  : 'Update business name, contact numbers, BIN/TIN & channel preference'}
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold text-[#142B4A]">
                {isBn ? 'প্রদর্শিত নাম *' : 'Display Name *'}
              </span>
              <input
                type="text"
                required
                value={profileForm.displayName}
                onChange={(e) => setProfileForm((f) => ({ ...f, displayName: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-300"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#142B4A]">
                {isBn ? 'প্রতিষ্ঠানের নাম' : 'Company / Organization'}
              </span>
              <input
                type="text"
                value={profileForm.companyName}
                onChange={(e) => setProfileForm((f) => ({ ...f, companyName: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-300"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#142B4A]">
                {isBn ? 'যোগাযোগকারী ব্যক্তি' : 'Primary Contact Person'}
              </span>
              <input
                type="text"
                value={profileForm.contactPerson}
                onChange={(e) => setProfileForm((f) => ({ ...f, contactPerson: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-300"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-[#142B4A]">
                  {isBn ? 'মোবাইল নম্বর *' : 'Primary Phone *'}
                </span>
                <input
                  type="text"
                  required
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[#142B4A]">
                  {isBn ? 'হোয়াটসঅ্যাপ' : 'WhatsApp Number'}
                </span>
                <input
                  type="text"
                  value={profileForm.whatsappNumber}
                  onChange={(e) => setProfileForm((f) => ({ ...f, whatsappNumber: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-[#142B4A]">
                  {isBn ? 'বিকল্প ফোন' : 'Alternate Phone'}
                </span>
                <input
                  type="text"
                  value={profileForm.alternatePhone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, alternatePhone: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[#142B4A]">
                  {isBn ? 'টিন / বিআইএন' : 'Tax BIN / TIN'}
                </span>
                <input
                  type="text"
                  value={profileForm.taxBinTin}
                  onChange={(e) => setProfileForm((f) => ({ ...f, taxBinTin: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-[#142B4A]">
                  {isBn ? 'পছন্দের ভাষা' : 'Preferred Language'}
                </span>
                <select
                  value={profileForm.preferredLanguage}
                  onChange={(e) =>
                    setProfileForm((f) => ({
                      ...f,
                      preferredLanguage: e.target.value as 'en' | 'bn',
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="en">English</option>
                  <option value="bn">বাংলা (Bengali)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[#142B4A]">
                  {isBn ? 'যোগাযোগের মাধ্যম' : 'Preferred Channel'}
                </span>
                <select
                  value={profileForm.preferredChannel}
                  onChange={(e) =>
                    setProfileForm((f) => ({
                      ...f,
                      preferredChannel: e.target.value as typeof f.preferredChannel,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="portal">Customer Portal</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="phone">Phone Call</option>
                  <option value="email">Email</option>
                  <option value="in_person">In Person (Cumilla Press)</option>
                </select>
              </label>
            </div>
          </div>

          <Button type="submit" disabled={savingProfile} className="w-full">
            <Save className="w-4 h-4 mr-1.5" />
            {savingProfile
              ? isBn
                ? 'সংরক্ষণ হচ্ছে...'
                : 'Saving...'
              : isBn
                ? 'প্রোফাইল সংরক্ষণ করুন'
                : 'Save Profile Preferences'}
          </Button>
        </form>
      </div>
    </div>
  );
}
