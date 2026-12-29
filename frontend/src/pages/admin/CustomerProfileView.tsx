import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  FolderLock,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Tag,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  KpiMetricCard,
  formatBdt,
} from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type {
  CustomerCommunicationView,
  CustomerContactView,
  CustomerCrmAddressView,
  CustomerDetailView,
  CustomerDocumentView,
  CustomerFollowUpView,
  CustomerGroupView,
  CustomerNoteView,
  CustomerSpecialPricingView,
  CustomerTimelineEntry,
} from '../../types/erp';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

type ProfileTab =
  | 'overview'
  | 'contacts'
  | 'orders'
  | 'artwork'
  | 'follow_ups'
  | 'notes'
  | 'communications'
  | 'documents'
  | 'timeline'
  | 'commercial';

export function CustomerProfileView() {
  const { id } = useParams();
  const customerId = Number(id);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasPermission, hasAnyPermission } = useAuth();

  const canUpdate = hasAnyPermission('customers.update', 'customers.manage');
  const canAssign = hasPermission('customers.assign');
  const canArchive = hasPermission('customers.archive');
  const canManageNotes = hasPermission('customers.manage_notes');
  const canManageComms = hasPermission('customers.manage_communications');
  const canManageFollowUps = hasPermission('customers.manage_follow_ups');
  const canViewDocs = hasPermission('customers.view_documents');
  const canManageDocs = hasPermission('customers.manage_documents');
  const canViewFinancial = hasPermission('customers.view_financial');
  const canManageTerms = hasPermission('customers.manage_payment_terms');
  const canApproveCredit = hasPermission('customers.approve_credit');
  const canLinkAccount = hasPermission('customers.link_account');
  const canManagePricing = hasAnyPermission('customers.manage_groups', 'pricing.manage');

  const initialTab = (searchParams.get('tab') as ProfileTab | null) || 'overview';
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);

  const [customer, setCustomer] = useState<CustomerDetailView | null>(null);
  const [executives, setExecutives] = useState<Array<{ id: number; fullName: string; email: string }>>([]);
  const [groups, setGroups] = useState<CustomerGroupView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Lazy-loaded tab data
  const [contacts, setContacts] = useState<CustomerContactView[]>([]);
  const [addresses, setAddresses] = useState<CustomerCrmAddressView[]>([]);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [quotations, setQuotations] = useState<Array<Record<string, unknown>>>([]);
  const [artwork, setArtwork] = useState<Array<Record<string, unknown>>>([]);
  const [paymentSummary, setPaymentSummary] = useState<Record<string, unknown> | null>(null);
  const [notes, setNotes] = useState<CustomerNoteView[]>([]);
  const [followUps, setFollowUps] = useState<CustomerFollowUpView[]>([]);
  const [communications, setCommunications] = useState<CustomerCommunicationView[]>([]);
  const [documents, setDocuments] = useState<CustomerDocumentView[]>([]);
  const [timeline, setTimeline] = useState<CustomerTimelineEntry[]>([]);
  const [specialPricing, setSpecialPricing] = useState<CustomerSpecialPricingView[]>([]);

  // Edit Profile Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    displayName: '',
    companyName: '',
    contactPerson: '',
    phone: '',
    whatsappNumber: '',
    email: '',
    customerGroupId: '',
    preferredLanguage: 'en' as 'en' | 'bn',
    preferredChannel: 'phone' as 'phone' | 'whatsapp' | 'email' | 'in_person' | 'portal',
    taxBinTin: '',
    status: 'active',
    internalNotesSummary: '',
  });

  // Archive Modal
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');

  // Quick Form States
  const [contactForm, setContactForm] = useState({
    fullName: '',
    contactRole: 'other',
    phone: '',
    email: '',
    designation: '',
  });
  const [addrForm, setAddrForm] = useState({
    label: 'Office',
    addressType: 'both',
    recipientName: '',
    recipientPhone: '',
    addressLine1: '',
    district: 'Cumilla',
    division: 'Chattogram',
  });
  const [noteForm, setNoteForm] = useState({
    noteCategory: 'general',
    noteText: '',
    isInternal: true,
  });
  const [fuForm, setFuForm] = useState({
    title: '',
    followUpDate: new Date().toISOString().slice(0, 10),
    followUpTime: '11:00',
    priority: 'normal',
    instructions: '',
  });
  const [commForm, setCommForm] = useState({
    channel: 'telephone',
    direction: 'outbound',
    subject: '',
    summary: '',
    followUpRequired: false,
    nextFollowUpDate: '',
  });
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docCategory, setDocCategory] = useState('purchase_order');
  const [docTitle, setDocTitle] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [spForm, setSpForm] = useState({
    title: '',
    arrangementType: 'contract_discount',
    discountPercent: '5',
    specialTerms: '',
  });
  const [termsForm, setTermsForm] = useState({
    paymentTermType: 'advance_required',
    paymentDueDays: '0',
    paymentConditions: '',
  });
  const [creditForm, setCreditForm] = useState({
    creditEligible: false,
    creditStatus: 'not_applicable',
    creditLimit: '0',
    approvalReference: '',
    restrictionReason: '',
    manualLedgerAcknowledgement: false,
  });
  const [linkEmail, setLinkEmail] = useState('');
  const [linkUserId, setLinkUserId] = useState('');

  const loadCore = useCallback(async () => {
    if (!Number.isInteger(customerId) || customerId <= 0) {
      setError('Invalid customer ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [custRes, execRes, grpRes] = await Promise.all([
        erpApi.getCustomer(customerId),
        erpApi.listSalesExecutives().catch(() => ({ executives: [] })),
        erpApi.listCustomerGroups().catch(() => ({ groups: [] })),
      ]);
      const c = custRes.customer;
      setCustomer(c);
      setExecutives(execRes.executives);
      setGroups(grpRes.groups.filter((g) => !g.isArchived));
      setEditForm({
        displayName: c.displayName,
        companyName: c.companyName || '',
        contactPerson: c.contactPerson || '',
        phone: c.phone,
        whatsappNumber: c.whatsappNumber || '',
        email: c.email || '',
        customerGroupId: c.customerGroupId ? String(c.customerGroupId) : '',
        preferredLanguage: c.preferredLanguage,
        preferredChannel: c.preferredChannel,
        taxBinTin: c.taxBinTin || '',
        status: c.status,
        internalNotesSummary: c.internalNotesSummary || '',
      });
      setTermsForm({
        paymentTermType: c.paymentTermType,
        paymentDueDays: String(c.paymentDueDays ?? 0),
        paymentConditions: c.paymentConditions || '',
      });
      setCreditForm({
        creditEligible: c.creditEligible,
        creditStatus: c.creditStatus,
        creditLimit: String(c.creditLimit ?? 0),
        approvalReference: c.creditApprovalReference || '',
        restrictionReason: c.creditRestrictionReason || '',
        manualLedgerAcknowledgement: false,
      });
      setLinkEmail(c.email || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer profile.');
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  const loadTabDetails = useCallback(
    async (tab: ProfileTab) => {
      if (!customerId) return;
      if (tab === 'contacts') {
        const [cRes, aRes] = await Promise.all([
          erpApi.listContacts(customerId).catch(() => ({ contacts: [] })),
          erpApi.listAddresses(customerId).catch(() => ({ addresses: [] })),
        ]);
        setContacts(cRes.contacts);
        setAddresses(aRes.addresses);
      } else if (tab === 'orders') {
        const [oRes, qRes] = await Promise.all([
          erpApi.getCustomerOrders(customerId).catch(() => ({ orders: [] })),
          erpApi.getCustomerQuotations(customerId).catch(() => ({ quotations: [] })),
        ]);
        setOrders(oRes.orders);
        setQuotations(qRes.quotations);
      } else if (tab === 'artwork') {
        const [artRes, payRes] = await Promise.all([
          erpApi.getCustomerArtwork(customerId).catch(() => ({ artwork: [] })),
          canViewFinancial
            ? erpApi.getCustomerPayments(customerId).catch(() => ({ summary: null }))
            : Promise.resolve({ summary: null }),
        ]);
        setArtwork(artRes.artwork);
        setPaymentSummary(payRes.summary);
      } else if (tab === 'notes' || tab === 'follow_ups') {
        const [nRes, fRes] = await Promise.all([
          erpApi.listNotes(customerId).catch(() => ({ notes: [] })),
          erpApi.listFollowUps({ status: 'all', customerId, limit: 50 }).catch(() => ({ items: [] })),
        ]);
        setNotes(nRes.notes);
        setFollowUps(fRes.items);
      } else if (tab === 'communications') {
        const res = await erpApi.listCustomerCommunications(customerId).catch(() => ({
          communications: [],
        }));
        setCommunications(res.communications);
      } else if (tab === 'documents' && canViewDocs) {
        const res = await erpApi.listCustomerDocuments(customerId).catch(() => ({ documents: [] }));
        setDocuments(res.documents);
      } else if (tab === 'timeline') {
        const res = await erpApi.getCustomerTimeline(customerId).catch(() => ({ timeline: [] }));
        setTimeline(res.timeline);
      } else if (tab === 'commercial') {
        const res = await erpApi.listSpecialPricing(customerId).catch(() => ({ items: [] }));
        setSpecialPricing(res.items);
      }
    },
    [customerId, canViewFinancial, canViewDocs],
  );

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  useEffect(() => {
    if (customer) {
      void loadTabDetails(activeTab);
    }
  }, [customer, activeTab, loadTabDetails]);

  const switchTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const handleAssignExec = async (execId: string) => {
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.assignCustomer(customer.id, execId ? Number(execId) : null);
      setCustomer(res.customer);
      setNotice('Assigned sales executive updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign sales executive.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.updateCustomer(customer.id, {
        displayName: editForm.displayName.trim(),
        companyName: editForm.companyName.trim() || null,
        contactPerson: editForm.contactPerson.trim() || null,
        phone: editForm.phone.trim(),
        whatsappNumber: editForm.whatsappNumber.trim() || null,
        email: editForm.email.trim() || null,
        customerGroupId: editForm.customerGroupId ? Number(editForm.customerGroupId) : null,
        preferredLanguage: editForm.preferredLanguage,
        preferredChannel: editForm.preferredChannel,
        taxBinTin: editForm.taxBinTin.trim() || null,
        status: editForm.status === 'archived' ? undefined : editForm.status,
        internalNotesSummary: editForm.internalNotesSummary.trim() || null,
      });
      setCustomer(res.customer);
      setEditOpen(false);
      setNotice('Customer profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer.');
    }
  };

  const handleArchiveConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.archiveCustomer(customer.id, archiveReason.trim());
      setCustomer(res.customer);
      setArchiveOpen(false);
      setArchiveReason('');
      setNotice('Customer archived safely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to archive customer.');
    }
  };

  const handleRestore = async () => {
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.restoreCustomer(customer.id);
      setCustomer(res.customer);
      setNotice('Customer profile restored.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore customer.');
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.createContact(customer.id, {
        ...contactForm,
        email: contactForm.email.trim() || null,
      });
      setContacts(res.contacts);
      setContactForm({ fullName: '', contactRole: 'other', phone: '', email: '', designation: '' });
      setNotice('Contact person added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add contact.');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.createAddress(customer.id, {
        ...addrForm,
        recipientName: addrForm.recipientName.trim() || customer.displayName,
        recipientPhone: addrForm.recipientPhone.trim() || customer.phone,
      });
      setAddresses(res.addresses);
      setAddrForm({
        label: 'Branch / Delivery',
        addressType: 'both',
        recipientName: '',
        recipientPhone: '',
        addressLine1: '',
        district: 'Cumilla',
        division: 'Chattogram',
      });
      setNotice('Address added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save address.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.createNote(customer.id, noteForm);
      setNotes(res.notes);
      setNoteForm((prev) => ({ ...prev, noteText: '' }));
      setNotice('Customer note added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save note.');
    }
  };

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      await erpApi.createFollowUp({
        customerId: customer.id,
        ...fuForm,
        instructions: fuForm.instructions.trim() || null,
      });
      setFuForm((f) => ({ ...f, title: '', instructions: '' }));
      const list = await erpApi.listFollowUps({ status: 'all', customerId: customer.id, limit: 50 });
      setFollowUps(list.items);
      setNotice('Follow-up scheduled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule follow-up.');
    }
  };

  const handleLogCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const nextFollowUpIso =
        commForm.followUpRequired && commForm.nextFollowUpDate
          ? new Date(`${commForm.nextFollowUpDate}T16:00:00+06:00`).toISOString()
          : null;
      const res = await erpApi.createCustomerCommunication(customer.id, {
        channel: commForm.channel,
        direction: commForm.direction,
        subject: commForm.subject.trim(),
        summary: commForm.summary.trim(),
        followUpRequired: commForm.followUpRequired,
        nextFollowUpAt: nextFollowUpIso,
      });
      setCommunications(res.communications);
      setCommForm({
        channel: 'telephone',
        direction: 'outbound',
        subject: '',
        summary: '',
        followUpRequired: false,
        nextFollowUpDate: '',
      });
      setNotice(
        commForm.followUpRequired
          ? 'Communication logged and next follow-up scheduled automatically.'
          : 'Communication logged.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log communication.');
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || !docFile) return;
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('documentCategory', docCategory);
      fd.append('title', docTitle.trim() || docFile.name);
      if (docNotes.trim()) fd.append('notes', docNotes.trim());
      const res = await erpApi.uploadCustomerDocument(customer.id, fd);
      setDocuments(res.documents);
      setDocFile(null);
      setDocTitle('');
      setDocNotes('');
      setNotice('Private document uploaded securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    }
  };

  const handleSavePaymentTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.updatePaymentTerms(customer.id, {
        paymentTermType: termsForm.paymentTermType,
        paymentDueDays: Number(termsForm.paymentDueDays) || 0,
        paymentConditions: termsForm.paymentConditions.trim() || null,
      });
      setCustomer(res.customer);
      setNotice('Payment terms updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update payment terms.');
    }
  };

  const handleSaveCreditDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.applyCreditDecision(customer.id, {
        creditEligible: creditForm.creditEligible,
        creditStatus: creditForm.creditStatus,
        creditLimit: Number(creditForm.creditLimit) || 0,
        approvalReference: creditForm.approvalReference.trim() || null,
        restrictionReason: creditForm.restrictionReason.trim() || null,
        manualLedgerAcknowledgement: creditForm.manualLedgerAcknowledgement,
      });
      setCustomer(res.customer);
      setNotice('Credit decision recorded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save credit decision.');
    }
  };

  const handlePortalLinkAction = async (action: 'link_existing' | 'unlink' | 'send_invitation') => {
    if (!customer) return;
    setError(null);
    try {
      const res = await erpApi.linkAccount(customer.id, {
        action,
        userId: action === 'link_existing' && linkUserId ? Number(linkUserId) : undefined,
        email: linkEmail.trim() || undefined,
        verificationMethod: action === 'send_invitation' ? 'portal_invite' : 'admin_manual_verification',
      });
      setCustomer(res.customer);
      if (action === 'send_invitation') {
        setNotice(
          res.smtpConfigured
            ? res.invitationEmailSent
              ? 'Portal invitation sent via SMTP.'
              : 'Invitation token saved; email dispatch reported failure.'
            : 'Portal invitation token generated. SMTP is not configured in this environment so no email was sent.',
        );
      } else if (action === 'link_existing') {
        setNotice('Customer profile linked to user portal account.');
      } else {
        setNotice('Portal account link removed.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account link action failed.');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-xs text-slate-500">
        Loading customer profile...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate(resolveAdminUrl('/customers'))}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#142B4A] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Customer Directory
        </button>
        <ErpEmptyState
          title="Customer Profile Unavailable"
          description={error || 'The requested customer profile could not be loaded.'}
        />
      </div>
    );
  }

  const tabs: { key: ProfileTab; en: string; hidden?: boolean }[] = [
    { key: 'overview', en: 'Overview & Summary' },
    { key: 'contacts', en: 'Contacts & Addresses' },
    { key: 'orders', en: `Orders & Quotes (${customer.summary.ordersCount}/${customer.summary.quotationsCount})` },
    { key: 'artwork', en: `Artwork & Payments` },
    { key: 'notes', en: 'Notes & Follow-ups' },
    { key: 'communications', en: 'Communications' },
    { key: 'documents', en: 'Private Documents', hidden: !canViewDocs },
    { key: 'timeline', en: 'Activity Timeline' },
    { key: 'commercial', en: 'Pricing, Credit & Account' },
  ];

  return (
    <div className="space-y-5">
      {/* Top Customer Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(resolveAdminUrl('/customers'))}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#142B4A] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isBn ? 'কাস্টমার ডিরেক্টরি' : 'Back to Directory'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {canUpdate ? (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isBn ? 'তথ্য সম্পাদনা' : 'Edit Profile'}</span>
              </button>
            ) : null}
            {canArchive ? (
              customer.status === 'archived' ? (
                <button
                  type="button"
                  onClick={() => void handleRestore()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setArchiveOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </button>
              )
            ) : null}
            <button
              type="button"
              onClick={() => void loadCore()}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label="Reload profile"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#142B4A] text-white text-[11px] font-bold">
                {customer.customerCode}
              </span>
              <h2 className="text-xl font-bold text-[#142B4A]">{customer.displayName}</h2>
              <ErpStatusBadge status={customer.status} />
              {customer.classificationNameEn ? (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                  {isBn ? customer.classificationNameBn : customer.classificationNameEn}
                </span>
              ) : null}
              {customer.customerGroupNameEn ? (
                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                  {isBn ? customer.customerGroupNameBn : customer.customerGroupNameEn}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
                {customer.phone}
              </span>
              {customer.email ? (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-[#F28C28]" />
                  {customer.email}
                </span>
              ) : null}
              {customer.companyName ? (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-[#F28C28]" />
                  {customer.companyName}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Assigned Sales Exec:</span>
            {canAssign ? (
              <select
                value={customer.assignedSalesExecutiveId ?? ''}
                onChange={(e) => void handleAssignExec(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-[#142B4A]"
                aria-label="Assigned Sales Executive"
              >
                <option value="">Unassigned</option>
                {executives.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.fullName}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-semibold text-[#142B4A]">
                {customer.assignedSalesExecutiveName || 'Unassigned'}
              </span>
            )}
          </div>
        </div>
      </div>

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
        {tabs
          .filter((t) => !t.hidden)
          .map((t) => {
            const active =
              activeTab === t.key || (activeTab === 'follow_ups' && t.key === 'notes');
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  active ? 'bg-[#142B4A] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.en}
              </button>
            );
          })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiMetricCard
              label="Total Orders"
              value={customer.summary.ordersCount}
              sublabel={`Active: ${customer.summary.activeOrdersCount} · Completed: ${customer.summary.completedOrdersCount}`}
            />
            <KpiMetricCard
              label="Quotations & Artwork"
              value={`${customer.summary.quotationsCount} / ${customer.summary.artworkRequestsCount}`}
              sublabel={`Follow-ups pending: ${customer.summary.pendingFollowUpsCount}`}
            />
            {canViewFinancial ? (
              <>
                <KpiMetricCard
                  label="Total Order Value"
                  value={formatBdt(customer.summary.totalOrderValue)}
                  sublabel={`Verified paid: ${formatBdt(customer.summary.verifiedPaidAmount)}`}
                />
                <KpiMetricCard
                  label="Unpaid Order Amount"
                  value={formatBdt(customer.summary.unpaidOrderAmount)}
                  sublabel={`Terms: ${customer.paymentTermType.replace(/_/g, ' ')}`}
                />
              </>
            ) : (
              <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 flex items-center">
                Financial order values and payment history require <code>customers.view_financial</code>.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
              <h3 className="text-sm font-bold text-[#142B4A]">Customer Identity & Tax Profile</h3>
              <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4">
                <dt className="text-slate-500">Customer Type</dt>
                <dd className="font-medium capitalize">{customer.customerType}</dd>
                <dt className="text-slate-500">Contact Person</dt>
                <dd className="font-medium">{customer.contactPerson || '—'}</dd>
                <dt className="text-slate-500">WhatsApp</dt>
                <dd className="font-medium tabular-nums">{customer.whatsappNumber || '—'}</dd>
                <dt className="text-slate-500">Preferred Language / Channel</dt>
                <dd className="font-medium">
                  {customer.preferredLanguage.toUpperCase()} · {customer.preferredChannel}
                </dd>
                <dt className="text-slate-500">BIN / TIN</dt>
                <dd className="font-medium tabular-nums">{customer.taxBinTin || '—'}</dd>
                <dt className="text-slate-500">PO Reference Required</dt>
                <dd className="font-medium">{customer.requiresPoReference ? 'Yes' : 'No'}</dd>
              </dl>
              {customer.internalNotesSummary ? (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-500 mb-1">Internal Summary</div>
                  <p className="text-slate-700 leading-relaxed">{customer.internalNotesSummary}</p>
                </div>
              ) : null}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
              <h3 className="text-sm font-bold text-[#142B4A]">Portal Access & Credit Guard</h3>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-semibold text-[#142B4A]">Portal Account Status</div>
                {customer.linkedAccount ? (
                  <div className="text-slate-700">
                    Linked to <strong>{customer.linkedAccount.fullName}</strong> (
                    {customer.linkedAccount.email}) · Status:{' '}
                    <ErpStatusBadge status={customer.linkedAccount.status} />
                  </div>
                ) : (
                  <div className="text-slate-600">
                    Walk-in / Admin-managed customer (not yet linked to an online login account).
                  </div>
                )}
              </div>

              {customer.creditAssessment ? (
                <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#142B4A]">Credit & Terms Status</span>
                    <ErpStatusBadge status={customer.creditStatus} />
                  </div>
                  <p className="text-[11px] text-slate-700">
                    {isBn ? customer.creditAssessment.messageBn : customer.creditAssessment.messageEn}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === 'contacts' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Contacts */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A]">Organization Contacts</h3>
            {contacts.length === 0 ? (
              <p className="text-slate-500">No additional contact persons recorded.</p>
            ) : (
              <div className="space-y-2">
                {contacts.map((ct) => (
                  <div
                    key={ct.id}
                    className="p-3 rounded-lg border border-slate-200 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {ct.fullName}{' '}
                        <span className="text-[11px] font-normal text-slate-500">
                          ({ct.contactRole})
                        </span>
                      </div>
                      <div className="text-slate-600 tabular-nums">
                        {ct.phone}
                        {ct.email ? ` · ${ct.email}` : ''}
                      </div>
                      {ct.designation ? (
                        <div className="text-[11px] text-slate-500">{ct.designation}</div>
                      ) : null}
                    </div>
                    {canUpdate ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await erpApi.deleteContact(customer.id, ct.id);
                          const res = await erpApi.listContacts(customer.id);
                          setContacts(res.contacts);
                        }}
                        className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                        aria-label={`Remove contact ${ct.fullName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            {canUpdate ? (
              <form
                onSubmit={(e) => void handleAddContact(e)}
                className="pt-3 border-t border-slate-200 space-y-2"
              >
                <div className="font-semibold text-[#142B4A]">Add Contact Person</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={contactForm.fullName}
                    onChange={(e) => setContactForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="Full Name *"
                    className="px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <select
                    value={contactForm.contactRole}
                    onChange={(e) => setContactForm((f) => ({ ...f, contactRole: e.target.value }))}
                    className="px-2.5 py-1.5 rounded border border-slate-300"
                  >
                    <option value="primary">Primary</option>
                    <option value="procurement">Procurement</option>
                    <option value="billing">Billing / Accounts</option>
                    <option value="delivery">Delivery Receiver</option>
                    <option value="executive">Executive</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="tel"
                    required
                    value={contactForm.phone}
                    onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="BD Phone *"
                    className="px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    value={contactForm.designation}
                    onChange={(e) =>
                      setContactForm((f) => ({ ...f, designation: e.target.value }))
                    }
                    placeholder="Designation"
                    className="px-2.5 py-1.5 rounded border border-slate-300"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Contact
                </button>
              </form>
            ) : null}
          </div>

          {/* Bangladesh Addresses */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#F28C28]" />
              <span>Delivery & Billing Addresses</span>
            </h3>
            {addresses.length === 0 ? (
              <p className="text-slate-500">No saved addresses yet.</p>
            ) : (
              <div className="space-y-2">
                {addresses.map((ad) => (
                  <div
                    key={ad.id}
                    className="p-3 rounded-lg border border-slate-200 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {ad.label} <ErpStatusBadge status="active" label={ad.addressType} />
                      </div>
                      <div className="text-slate-700 mt-1">
                        {ad.addressLine1}
                        {ad.areaThana ? `, ${ad.areaThana}` : ''}, {ad.district}
                        {ad.division ? ` (${ad.division})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {ad.recipientName} · {ad.recipientPhone}
                      </div>
                    </div>
                    {canUpdate ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await erpApi.archiveAddress(customer.id, ad.id);
                          const res = await erpApi.listAddresses(customer.id);
                          setAddresses(res.addresses);
                        }}
                        className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                        aria-label={`Archive address ${ad.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            {canUpdate ? (
              <form
                onSubmit={(e) => void handleAddAddress(e)}
                className="pt-3 border-t border-slate-200 space-y-2"
              >
                <div className="font-semibold text-[#142B4A]">Add Bangladesh Address</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={addrForm.label}
                    onChange={(e) => setAddrForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="Label (Office / Factory)"
                    className="px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    required
                    value={addrForm.district}
                    onChange={(e) => setAddrForm((f) => ({ ...f, district: e.target.value }))}
                    placeholder="District (e.g., Cumilla)"
                    className="px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    required
                    value={addrForm.addressLine1}
                    onChange={(e) => setAddrForm((f) => ({ ...f, addressLine1: e.target.value }))}
                    placeholder="Full Street / Road Address *"
                    className="col-span-2 px-2.5 py-1.5 rounded border border-slate-300"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Save Address
                </button>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeTab === 'orders' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A]">Orders History</h3>
            {orders.length === 0 ? (
              <p className="text-slate-500">No orders placed for this customer yet.</p>
            ) : (
              <div className="space-y-2">
                {orders.map((o) => (
                  <button
                    key={String(o.id)}
                    type="button"
                    onClick={() =>
                      navigate(resolveAdminUrl(`/orders?q=${encodeURIComponent(String(o.orderNumber || o.order_number || ''))}`))
                    }
                    className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-[#F28C28] flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {String(o.orderNumber || o.order_number)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(String(o.createdAt || o.created_at)).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="text-right space-y-1">
                      <ErpStatusBadge status={String(o.statusKey || o.status_key)} />
                      {canViewFinancial && (o.totalAmount ?? o.total_amount) !== null ? (
                        <div className="font-bold tabular-nums">
                          {formatBdt(Number(o.totalAmount ?? o.total_amount))}
                        </div>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A]">Custom Quotations</h3>
            {quotations.length === 0 ? (
              <p className="text-slate-500">No custom quotations for this customer.</p>
            ) : (
              <div className="space-y-2">
                {quotations.map((q) => (
                  <button
                    key={String(q.id)}
                    type="button"
                    onClick={() =>
                      navigate(resolveAdminUrl(`/quotations?q=${encodeURIComponent(String(q.quoteNumber || q.quote_number || ''))}`))
                    }
                    className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-[#F28C28] flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {String(q.quoteNumber || q.quote_number)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(String(q.createdAt || q.created_at)).toLocaleDateString()}
                      </div>
                    </div>
                    <ErpStatusBadge status={String(q.status)} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {activeTab === 'artwork' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A]">Artwork & Design Requests</h3>
            {artwork.length === 0 ? (
              <p className="text-slate-500">No artwork requests recorded for this customer.</p>
            ) : (
              <div className="space-y-2">
                {artwork.map((a) => (
                  <button
                    key={String(a.id)}
                    type="button"
                    onClick={() => navigate(resolveAdminUrl(`/artwork?requestId=${String(a.id)}`))}
                    className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-[#F28C28] flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {String(a.requestNumber || a.request_number || `ART-${String(a.id)}`)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {String(a.title || a.workflowType || a.workflow_type)}
                      </div>
                    </div>
                    <ErpStatusBadge status={String(a.currentStageKey || a.current_stage_key)} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A]">Operational Payments Summary</h3>
            {!canViewFinancial ? (
              <p className="text-slate-500">
                Requires <code>customers.view_financial</code> permission.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Order Amounts</span>
                  <span className="font-bold tabular-nums">
                    {formatBdt(customer.summary.totalOrderValue)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Verified Payments Recorded</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    {formatBdt(customer.summary.verifiedPaidAmount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Unpaid Order Balance</span>
                  <span className="font-bold tabular-nums text-amber-700">
                    {formatBdt(customer.summary.unpaidOrderAmount)}
                  </span>
                </div>
                {paymentSummary ? (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                    Double-entry receivable ledgers, official tax invoices, and full payment reconciliation activate in Phase 12.
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {activeTab === 'notes' || activeTab === 'follow_ups' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Notes */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A]">Internal & Preference Notes</h3>
            {canManageNotes ? (
              <form onSubmit={(e) => void handleAddNote(e)} className="space-y-2">
                <div className="flex gap-2">
                  <select
                    value={noteForm.noteCategory}
                    onChange={(e) => setNoteForm((f) => ({ ...f, noteCategory: e.target.value }))}
                    className="px-2.5 py-1.5 rounded border border-slate-300"
                  >
                    <option value="general">General</option>
                    <option value="sales">Sales</option>
                    <option value="printing_preference">Printing Preference</option>
                    <option value="internal_service">Internal Service</option>
                    <option value="follow_up">Follow-up Note</option>
                  </select>
                  <label className="flex items-center gap-1.5 text-slate-600">
                    <input
                      type="checkbox"
                      checked={noteForm.isInternal}
                      onChange={(e) => setNoteForm((f) => ({ ...f, isInternal: e.target.checked }))}
                    />
                    <span>Staff-only internal note</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  required
                  value={noteForm.noteText}
                  onChange={(e) => setNoteForm((f) => ({ ...f, noteText: e.target.value }))}
                  placeholder="Write customer preference, paper quality note, or commercial remark..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Save Note
                </button>
              </form>
            ) : null}
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {notes.length === 0 ? (
                <p className="text-slate-500">No notes saved yet.</p>
              ) : (
                notes.map((n) => (
                  <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#142B4A] capitalize">
                        {n.noteCategory.replace(/_/g, ' ')} · {n.isInternal ? 'Internal' : 'Shared'}
                      </span>
                      <span className="text-slate-400">
                        {n.createdByName || 'Staff'} · {new Date(n.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-slate-700">{n.noteText}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Follow-ups */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#F28C28]" />
              <span>Scheduled Follow-ups (Asia/Dhaka)</span>
            </h3>
            {canManageFollowUps ? (
              <form onSubmit={(e) => void handleCreateFollowUp(e)} className="space-y-2">
                <input
                  type="text"
                  required
                  value={fuForm.title}
                  onChange={(e) => setFuForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Follow-up subject (e.g., Confirm 5000 brochure quote)"
                  className="w-full px-3 py-1.5 rounded border border-slate-300"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    required
                    value={fuForm.followUpDate}
                    onChange={(e) => setFuForm((f) => ({ ...f, followUpDate: e.target.value }))}
                    className="px-2 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    type="time"
                    value={fuForm.followUpTime}
                    onChange={(e) => setFuForm((f) => ({ ...f, followUpTime: e.target.value }))}
                    className="px-2 py-1.5 rounded border border-slate-300"
                  />
                  <select
                    value={fuForm.priority}
                    onChange={(e) => setFuForm((f) => ({ ...f, priority: e.target.value }))}
                    className="px-2 py-1.5 rounded border border-slate-300"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-[#F28C28] text-white font-semibold cursor-pointer"
                >
                  Schedule Follow-up
                </button>
              </form>
            ) : null}

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {followUps.length === 0 ? (
                <p className="text-slate-500">No follow-ups recorded.</p>
              ) : (
                followUps.map((fu) => (
                  <div key={fu.id} className="p-3 rounded-lg border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#142B4A]">{fu.title}</span>
                      <ErpStatusBadge status={fu.isOverdue ? 'overdue' : fu.status} />
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      Due: {fu.followUpDate} {fu.followUpTime || ''} · {fu.assignedStaffName}
                    </div>
                    {fu.status === 'pending' && canManageFollowUps ? (
                      <div className="pt-1 flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await erpApi.completeFollowUp(fu.id, 'Completed from customer profile.');
                            const list = await erpApi.listFollowUps({
                              status: 'all',
                              customerId: customer.id,
                              limit: 50,
                            });
                            setFollowUps(list.items);
                          }}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === 'communications' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManageComms ? (
            <form
              onSubmit={(e) => void handleLogCommunication(e)}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs h-fit"
            >
              <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-[#F28C28]" />
                <span>Log Communication</span>
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={commForm.channel}
                  onChange={(e) => setCommForm((f) => ({ ...f, channel: e.target.value }))}
                  className="px-2.5 py-2 rounded border border-slate-300"
                >
                  <option value="telephone">Telephone</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="in_person">In Person</option>
                  <option value="email">Email</option>
                  <option value="quotation_discussion">Quotation Discussion</option>
                  <option value="order_update">Order Update</option>
                </select>
                <select
                  value={commForm.direction}
                  onChange={(e) => setCommForm((f) => ({ ...f, direction: e.target.value }))}
                  className="px-2.5 py-2 rounded border border-slate-300"
                >
                  <option value="outbound">Outbound</option>
                  <option value="inbound">Inbound</option>
                  <option value="internal_summary">Internal Summary</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={commForm.subject}
                onChange={(e) => setCommForm((f) => ({ ...f, subject: e.target.value }))}
                placeholder="Subject *"
                className="w-full px-3 py-2 rounded border border-slate-300"
              />
              <textarea
                rows={3}
                required
                value={commForm.summary}
                onChange={(e) => setCommForm((f) => ({ ...f, summary: e.target.value }))}
                placeholder="Summary of discussion..."
                className="w-full px-3 py-2 rounded border border-slate-300"
              />
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={commForm.followUpRequired}
                  onChange={(e) =>
                    setCommForm((f) => ({ ...f, followUpRequired: e.target.checked }))
                  }
                />
                <span>Auto-schedule next follow-up</span>
              </label>
              {commForm.followUpRequired ? (
                <input
                  type="date"
                  required
                  value={commForm.nextFollowUpDate}
                  onChange={(e) =>
                    setCommForm((f) => ({ ...f, nextFollowUpDate: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded border border-slate-300"
                />
              ) : null}
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                Save Communication Log
              </button>
            </form>
          ) : null}

          <div
            className={`${
              canManageComms ? 'lg:col-span-2' : 'lg:col-span-3'
            } bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs`}
          >
            <h3 className="text-sm font-bold text-[#142B4A]">Communication History</h3>
            {communications.length === 0 ? (
              <p className="text-slate-500">No communications logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {communications.map((cm) => (
                  <div key={cm.id} className="p-3.5 rounded-lg border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#142B4A]">{cm.subject}</span>
                      <ErpStatusBadge status="active" label={`${cm.channel} · ${cm.direction}`} />
                    </div>
                    <p className="text-slate-700">{cm.summary}</p>
                    <div className="text-[11px] text-slate-400">
                      {cm.staffName || 'Staff'} · {new Date(cm.communicationAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {activeTab === 'documents' && canViewDocs ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManageDocs ? (
            <form
              onSubmit={(e) => void handleUploadDoc(e)}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs h-fit"
            >
              <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
                <FolderLock className="w-4 h-4 text-[#F28C28]" />
                <span>Upload Private Document</span>
              </h3>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300"
              >
                <option value="purchase_order">Purchase Order</option>
                <option value="business_registration">Trade License / Registration</option>
                <option value="customer_agreement">Customer Agreement</option>
                <option value="pricing_agreement">Pricing Agreement</option>
                <option value="tax_registration">TIN / BIN Document</option>
                <option value="printing_requirement">Printing Specification</option>
                <option value="other">Other</option>
              </select>
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document Title *"
                className="w-full px-3 py-2 rounded border border-slate-300"
              />
              <input
                type="file"
                required
                accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,.docx,.xlsx"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="w-full text-xs"
              />
              <textarea
                rows={2}
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                placeholder="Optional notes..."
                className="w-full px-3 py-2 rounded border border-slate-300"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Upload Privately
              </button>
            </form>
          ) : null}

          <div
            className={`${
              canManageDocs ? 'lg:col-span-2' : 'lg:col-span-3'
            } bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs`}
          >
            <h3 className="text-sm font-bold text-[#142B4A]">Stored Customer Documents</h3>
            <p className="text-[11px] text-slate-500">
              Files are stored privately outside public web directories with magic-byte validation and permission-checked streaming downloads.
            </p>
            {documents.length === 0 ? (
              <p className="text-slate-500 py-4">No private documents uploaded yet.</p>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#142B4A] truncate">{doc.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {doc.documentCategory.replace(/_/g, ' ')} · {doc.originalFilename} ·{' '}
                        {Math.round(doc.fileSizeBytes / 1024)} KB · SHA {doc.sha256Hash.slice(0, 10)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`/api/v1/admin/customers/${customer.id}/documents/${doc.id}/download`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#142B4A] font-semibold hover:bg-slate-50"
                      >
                        <Download className="w-3 h-3" /> Download
                      </a>
                      {canManageDocs ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await erpApi.archiveCustomerDocument(customer.id, doc.id);
                            const res = await erpApi.listCustomerDocuments(customer.id);
                            setDocuments(res.documents);
                          }}
                          className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                          aria-label={`Archive ${doc.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {activeTab === 'timeline' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
          <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-[#F28C28]" />
            <span>Unified Customer Activity Timeline</span>
          </h3>
          {timeline.length === 0 ? (
            <p className="text-slate-500">No chronological events recorded yet.</p>
          ) : (
            <div className="space-y-3 border-l-2 border-slate-200 pl-4">
              {timeline.map((ev) => (
                <div key={ev.id} className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#142B4A]">
                      {isBn ? ev.titleBn : ev.titleEn}
                    </span>
                    {ev.statusBadge ? <ErpStatusBadge status={ev.statusBadge} /> : null}
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-700">{ev.summary}</p>
                  {ev.actorName ? (
                    <div className="text-[11px] text-slate-400">By {ev.actorName}</div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'commercial' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {/* Special Pricing */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-[#F28C28]" />
              <span>Special Pricing & Group Arrangements</span>
            </h3>
            {specialPricing.length === 0 ? (
              <p className="text-slate-500">No customer-specific or group pricing rules.</p>
            ) : (
              <div className="space-y-2">
                {specialPricing.map((sp) => (
                  <div key={sp.id} className="p-3 rounded-lg border border-slate-200 space-y-0.5">
                    <div className="flex justify-between font-bold text-[#142B4A]">
                      <span>{sp.title}</span>
                      <span className="text-[#F28C28] tabular-nums">{sp.discountPercent}% off</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {sp.arrangementType.replace(/_/g, ' ')}
                      {sp.specialTerms ? ` · ${sp.specialTerms}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {canManagePricing ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await erpApi.createSpecialPricing(customer.id, {
                    arrangementType: spForm.arrangementType,
                    title: spForm.title.trim(),
                    discountPercent: Number(spForm.discountPercent) || 0,
                    specialTerms: spForm.specialTerms.trim() || null,
                  });
                  setSpecialPricing(res.items);
                  setSpForm({
                    title: '',
                    arrangementType: 'contract_discount',
                    discountPercent: '5',
                    specialTerms: '',
                  });
                  setNotice('Special pricing arrangement added.');
                }}
                className="pt-3 border-t border-slate-200 space-y-2"
              >
                <div className="font-semibold text-[#142B4A]">Add Customer Pricing Rule</div>
                <input
                  type="text"
                  required
                  value={spForm.title}
                  onChange={(e) => setSpForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Agreement title *"
                  className="w-full px-3 py-1.5 rounded border border-slate-300"
                />
                <div className="flex gap-2">
                  <select
                    value={spForm.arrangementType}
                    onChange={(e) => setSpForm((f) => ({ ...f, arrangementType: e.target.value }))}
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-300"
                  >
                    <option value="contract_discount">Contract Discount</option>
                    <option value="special_quote_terms">Special Quote Terms</option>
                    <option value="rate_eligibility">Rate Eligibility</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={spForm.discountPercent}
                    onChange={(e) => setSpForm((f) => ({ ...f, discountPercent: e.target.value }))}
                    className="w-24 px-2.5 py-1.5 rounded border border-slate-300"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Save Pricing Arrangement
                </button>
              </form>
            ) : null}
          </div>

          {/* Payment Terms */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#F28C28]" />
              <span>Payment Terms</span>
            </h3>
            <form onSubmit={(e) => void handleSavePaymentTerms(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Term Type</label>
                  <select
                    disabled={!canManageTerms}
                    value={termsForm.paymentTermType}
                    onChange={(e) =>
                      setTermsForm((f) => ({ ...f, paymentTermType: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded border border-slate-300 disabled:bg-slate-50"
                  >
                    <option value="advance_required">Advance Required</option>
                    <option value="full_payment_required">Full Payment Required</option>
                    <option value="partial_advance">Partial Advance</option>
                    <option value="payment_on_delivery">Payment on Delivery</option>
                    <option value="approved_credit">Approved Credit</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Due Days</label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    disabled={!canManageTerms}
                    value={termsForm.paymentDueDays}
                    onChange={(e) =>
                      setTermsForm((f) => ({ ...f, paymentDueDays: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded border border-slate-300 disabled:bg-slate-50"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                disabled={!canManageTerms}
                value={termsForm.paymentConditions}
                onChange={(e) =>
                  setTermsForm((f) => ({ ...f, paymentConditions: e.target.value }))
                }
                placeholder="Payment conditions / PO note..."
                className="w-full px-3 py-2 rounded border border-slate-300 disabled:bg-slate-50"
              />
              {canManageTerms ? (
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Save Payment Terms
                </button>
              ) : null}
            </form>
          </div>

          {/* Credit Control with Phase 12 Guard */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#F28C28]" />
                <span>Credit Control & Readiness Guard</span>
              </h3>
              <ErpStatusBadge status={customer.creditStatus} />
            </div>

            {customer.creditAssessment ? (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-1">
                <div className="font-bold text-amber-900">
                  Guard Code: {customer.creditAssessment.reasonCode}
                </div>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  {isBn ? customer.creditAssessment.messageBn : customer.creditAssessment.messageEn}
                </p>
                <div className="text-[11px] text-slate-700 tabular-nums">
                  Operational Unpaid Order Total:{' '}
                  <strong>{formatBdt(customer.creditAssessment.operationalUnpaidOrdersTotal)}</strong>
                </div>
              </div>
            ) : null}

            <form onSubmit={(e) => void handleSaveCreditDecision(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <select
                  disabled={!canApproveCredit}
                  value={creditForm.creditStatus}
                  onChange={(e) => setCreditForm((f) => ({ ...f, creditStatus: e.target.value }))}
                  className="px-2.5 py-2 rounded border border-slate-300 disabled:bg-slate-50"
                >
                  <option value="not_applicable">Not Applicable</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="approved">Approved</option>
                  <option value="restricted">Restricted</option>
                  <option value="suspended">Suspended</option>
                </select>
                <input
                  type="number"
                  min="0"
                  disabled={!canApproveCredit}
                  value={creditForm.creditLimit}
                  onChange={(e) => setCreditForm((f) => ({ ...f, creditLimit: e.target.value }))}
                  placeholder="Credit Limit (BDT)"
                  className="px-2.5 py-2 rounded border border-slate-300 disabled:bg-slate-50"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canApproveCredit}
                  checked={creditForm.creditEligible}
                  onChange={(e) =>
                    setCreditForm((f) => ({ ...f, creditEligible: e.target.checked }))
                  }
                />
                <span>Credit terms eligible (subject to manual verification until Phase 12)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-amber-900">
                <input
                  type="checkbox"
                  disabled={!canApproveCredit}
                  checked={creditForm.manualLedgerAcknowledgement}
                  onChange={(e) =>
                    setCreditForm((f) => ({
                      ...f,
                      manualLedgerAcknowledgement: e.target.checked,
                    }))
                  }
                />
                <span>Acknowledge manual ledger review before Phase 12 accounting activation</span>
              </label>
              {canApproveCredit ? (
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Record Credit Decision
                </button>
              ) : null}
            </form>
          </div>

          {/* Portal Account Linking */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-[#F28C28]" />
              <span>Customer Portal Account Linking</span>
            </h3>

            {customer.linkedAccount ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-emerald-900">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Linked User #{customer.linkedAccount.userId}</span>
                </div>
                <div className="text-slate-700">
                  {customer.linkedAccount.fullName} · {customer.linkedAccount.email}
                </div>
                {canLinkAccount ? (
                  <button
                    type="button"
                    onClick={() => void handlePortalLinkAction('unlink')}
                    className="px-3 py-1.5 rounded border border-rose-300 text-rose-700 font-semibold hover:bg-rose-50 cursor-pointer"
                  >
                    Unlink Portal Account
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-slate-600">
                  Connect an existing registered customer user or send a portal invitation token.
                </p>
                {canLinkAccount ? (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={linkEmail}
                        onChange={(e) => setLinkEmail(e.target.value)}
                        placeholder="Customer email for lookup / invite"
                        className="flex-1 px-3 py-2 rounded border border-slate-300"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePortalLinkAction('send_invitation')}
                        className="px-3 py-2 rounded bg-[#F28C28] text-white font-semibold cursor-pointer"
                      >
                        Send Invitation
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={linkUserId}
                        onChange={(e) => setLinkUserId(e.target.value)}
                        placeholder="Existing User ID"
                        className="w-40 px-3 py-2 rounded border border-slate-300"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePortalLinkAction('link_existing')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Link Existing User
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Edit Modal */}
      <ErpModal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Customer Profile">
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Display Name *</label>
              <input
                type="text"
                required
                value={editForm.displayName}
                onChange={(e) => setEditForm((f) => ({ ...f, displayName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Company Name</label>
              <input
                type="text"
                value={editForm.companyName}
                onChange={(e) => setEditForm((f) => ({ ...f, companyName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Phone *</label>
              <input
                type="tel"
                required
                value={editForm.phone}
                onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">WhatsApp</label>
              <input
                type="tel"
                value={editForm.whatsappNumber}
                onChange={(e) => setEditForm((f) => ({ ...f, whatsappNumber: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Customer Group</label>
              <select
                value={editForm.customerGroupId}
                onChange={(e) => setEditForm((f) => ({ ...f, customerGroupId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">No Group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status</label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="restricted">Restricted</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tax BIN / TIN</label>
              <input
                type="text"
                value={editForm.taxBinTin}
                onChange={(e) => setEditForm((f) => ({ ...f, taxBinTin: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Internal Summary</label>
            <textarea
              rows={2}
              value={editForm.internalNotesSummary}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, internalNotesSummary: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Archive Modal */}
      <ErpModal open={archiveOpen} onClose={() => setArchiveOpen(false)} title="Archive Customer">
        <form onSubmit={(e) => void handleArchiveConfirm(e)} className="space-y-4 text-xs">
          <p className="text-slate-600">
            Archiving hides this profile from active customer lists while preserving historical orders, quotations, and audit history.
          </p>
          <textarea
            rows={2}
            required
            minLength={3}
            value={archiveReason}
            onChange={(e) => setArchiveReason(e.target.value)}
            placeholder="Reason for archiving..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setArchiveOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
            >
              Confirm Archive
            </button>
          </div>
        </form>
      </ErpModal>
    </div>
  );
}
