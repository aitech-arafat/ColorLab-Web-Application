import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Edit3,
  FolderTree,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { adminCatalogApi } from '../../services/adminCatalogApi';
import { ApiClientError } from '../../services/authApi';
import type { AdminCategoryRecord, AdminCategoryTreeNode } from '../../types/adminCatalog';

interface CategoryFormState {
  parentId: number | null;
  nameEn: string;
  nameBn: string;
  slug: string;
  descriptionEn: string;
  descriptionBn: string;
  iconName: string;
  sortOrder: number;
  isFeatured: boolean;
  showInNav: boolean;
  showInHome: boolean;
  isActive: boolean;
  seoTitle: string;
  seoDescription: string;
}

const EMPTY_FORM: CategoryFormState = {
  parentId: null,
  nameEn: '',
  nameBn: '',
  slug: '',
  descriptionEn: '',
  descriptionBn: '',
  iconName: '',
  sortOrder: 0,
  isFeatured: false,
  showInNav: true,
  showInHome: true,
  isActive: true,
  seoTitle: '',
  seoDescription: '',
};

function toSlugPreview(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function collectDescendantIds(nodes: AdminCategoryRecord[], rootId: number): Set<number> {
  const blocked = new Set<number>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of nodes) {
      if (item.parentId && blocked.has(item.parentId) && !blocked.has(item.id)) {
        blocked.add(item.id);
        changed = true;
      }
    }
  }
  return blocked;
}

export function CategoryManagementView() {
  const { language } = useLanguage();
  const { hasPermission } = useAuth();

  const canCreate = hasPermission('categories.create');
  const canUpdate = hasPermission('categories.update');
  const canArchive = hasPermission('categories.archive');
  const canManageImages = hasPermission('categories.manage_images');

  const [items, setItems] = useState<AdminCategoryRecord[]>([]);
  const [tree, setTree] = useState<AdminCategoryTreeNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'archived'>('all');
  const [viewMode, setViewMode] = useState<'tree' | 'flat'>('tree');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategoryRecord | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await adminCatalogApi.listCategories({
        q: searchQuery.trim() || undefined,
        status: statusFilter,
      });
      setItems(data.items);
      setTree(data.tree);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to load product categories.',
      );
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const blockedParentIds = useMemo(() => {
    if (!editingCategory) return new Set<number>();
    return collectDescendantIds(items, editingCategory.id);
  }, [editingCategory, items]);

  const parentCandidates = useMemo(
    () =>
      items.filter(
        (cat) => !cat.deletedAt && (!editingCategory || !blockedParentIds.has(cat.id)),
      ),
    [items, editingCategory, blockedParentIds],
  );

  const openCreateModal = (defaultParentId: number | null = null) => {
    setEditingCategory(null);
    setForm({ ...EMPTY_FORM, parentId: defaultParentId });
    setSlugTouched(false);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (cat: AdminCategoryRecord) => {
    setEditingCategory(cat);
    setForm({
      parentId: cat.parentId,
      nameEn: cat.nameEn,
      nameBn: cat.nameBn,
      slug: cat.slug,
      descriptionEn: cat.descriptionEn ?? '',
      descriptionBn: cat.descriptionBn ?? '',
      iconName: cat.iconName ?? '',
      sortOrder: cat.sortOrder,
      isFeatured: cat.isFeatured,
      showInNav: cat.showInNav,
      showInHome: cat.showInHome,
      isActive: cat.isActive,
      seoTitle: cat.seoTitle ?? '',
      seoDescription: cat.seoDescription ?? '',
    });
    setSlugTouched(true);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const payload = {
        parentId: form.parentId,
        nameEn: form.nameEn.trim(),
        nameBn: form.nameBn.trim(),
        slug: form.slug.trim() || toSlugPreview(form.nameEn),
        descriptionEn: form.descriptionEn.trim() || null,
        descriptionBn: form.descriptionBn.trim() || null,
        iconName: form.iconName.trim() || null,
        sortOrder: Number(form.sortOrder) || 0,
        isFeatured: form.isFeatured,
        showInNav: form.showInNav,
        showInHome: form.showInHome,
        isActive: form.isActive,
        seoTitle: form.seoTitle.trim() || null,
        seoDescription: form.seoDescription.trim() || null,
      };

      if (editingCategory) {
        await adminCatalogApi.updateCategory(editingCategory.id, payload);
        setActionMsg(
          language === 'en'
            ? `Updated category "${payload.nameEn}".`
            : `"${payload.nameBn}" ক্যাটাগরি আপডেট করা হয়েছে।`,
        );
      } else {
        await adminCatalogApi.createCategory(payload);
        setActionMsg(
          language === 'en'
            ? `Created category "${payload.nameEn}".`
            : `"${payload.nameBn}" ক্যাটাগরি তৈরি করা হয়েছে।`,
        );
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to save category.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (cat: AdminCategoryRecord) => {
    setErrorMsg(null);
    setActionMsg(null);
    try {
      await adminCatalogApi.archiveCategory(cat.id);
      setActionMsg(
        language === 'en'
          ? `Archived category "${cat.nameEn}".`
          : `"${cat.nameBn}" ক্যাটাগরি আর্কাইভ করা হয়েছে।`,
      );
      await loadCategories();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to archive category.');
    }
  };

  const handleRestore = async (cat: AdminCategoryRecord) => {
    setErrorMsg(null);
    setActionMsg(null);
    try {
      await adminCatalogApi.restoreCategory(cat.id);
      setActionMsg(
        language === 'en'
          ? `Restored category "${cat.nameEn}".`
          : `"${cat.nameBn}" ক্যাটাগরি পুনরুদ্ধার করা হয়েছে।`,
      );
      await loadCategories();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to restore category.');
    }
  };

  const handleQuickToggle = async (
    cat: AdminCategoryRecord,
    field: 'isActive' | 'isFeatured' | 'showInNav' | 'showInHome',
  ) => {
    if (!canUpdate) return;
    setErrorMsg(null);
    try {
      await adminCatalogApi.updateCategory(cat.id, { [field]: !cat[field] });
      await loadCategories();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to update status.');
    }
  };

  const handleMoveSibling = async (cat: AdminCategoryRecord, direction: -1 | 1) => {
    if (!canUpdate) return;
    const siblings = items
      .filter((item) => item.parentId === cat.parentId && !item.deletedAt)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    const idx = siblings.findIndex((s) => s.id === cat.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;

    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    try {
      await adminCatalogApi.reorderCategories(
        reordered.map((entry, i) => ({ id: entry.id, sortOrder: i + 1 })),
      );
      await loadCategories();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to reorder categories.');
    }
  };

  const handleCategoryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingCategory) return;
    setUploadingImg(true);
    setErrorMsg(null);
    try {
      const res = await adminCatalogApi.uploadCategoryImage(editingCategory.id, file);
      setEditingCategory(res.category);
      await loadCategories();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to upload category image.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleRemoveCategoryImage = async () => {
    if (!editingCategory) return;
    setUploadingImg(true);
    setErrorMsg(null);
    try {
      const res = await adminCatalogApi.removeCategoryImage(editingCategory.id);
      setEditingCategory(res.category);
      await loadCategories();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to remove category image.');
    } finally {
      setUploadingImg(false);
    }
  };

  const renderCategoryRow = (cat: AdminCategoryRecord, depth = 0): React.ReactNode => {
    const isArchived = Boolean(cat.deletedAt);
    return (
      <tr key={cat.id} className="hover:bg-slate-50/70">
        <td className="px-4 py-3">
          <div className="flex items-center gap-3" style={{ paddingLeft: `${depth * 24}px` }}>
            {cat.imagePath ? (
              <img
                src={cat.imagePath}
                alt={language === 'en' ? cat.nameEn : cat.nameBn}
                className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                <ImageIcon className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-semibold text-[#142B4A] flex items-center gap-2 flex-wrap">
                {depth > 0 && <span className="text-slate-400 text-xs">↳</span>}
                <span>{language === 'en' ? cat.nameEn : cat.nameBn}</span>
                {cat.isFeatured && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold">
                    {language === 'en' ? 'Featured' : 'ফিচার্ড'}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500">
                {language === 'en' ? cat.nameBn : cat.nameEn} · /{cat.slug}
              </div>
            </div>
          </div>
        </td>
        <td className="px-4 py-3 text-xs text-slate-600">
          {cat.parentNameEn ? (language === 'en' ? cat.parentNameEn : cat.parentNameBn) : '—'}
        </td>
        <td className="px-4 py-3 text-xs font-medium text-[#142B4A]">
          {cat.productCount} ({cat.activeProductCount}{' '}
          {language === 'en' ? 'published' : 'প্রকাশিত'})
        </td>
        <td className="px-4 py-3">
          {isArchived ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-200 text-slate-700">
              {language === 'en' ? 'Archived' : 'আর্কাইভ'}
            </span>
          ) : (
            <button
              type="button"
              disabled={!canUpdate}
              onClick={() => void handleQuickToggle(cat, 'isActive')}
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium cursor-pointer disabled:cursor-default ${
                cat.isActive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {cat.isActive
                ? language === 'en'
                  ? 'Active'
                  : 'সক্রিয়'
                : language === 'en'
                  ? 'Inactive'
                  : 'নিষ্ক্রিয়'}
            </button>
          )}
        </td>
        <td className="px-4 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-1">
            <span>#{cat.sortOrder}</span>
            {canUpdate && !isArchived && (
              <>
                <button
                  type="button"
                  onClick={() => void handleMoveSibling(cat, -1)}
                  title={language === 'en' ? 'Move up' : 'উপরে নিন'}
                  className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleMoveSibling(cat, 1)}
                  title={language === 'en' ? 'Move down' : 'নিচে নিন'}
                  className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </td>
        <td className="px-4 py-3 text-right">
          <div className="inline-flex items-center gap-1.5">
            {canCreate && !isArchived && !cat.parentId && (
              <button
                type="button"
                onClick={() => openCreateModal(cat.id)}
                className="px-2 py-1 rounded border border-slate-300 text-xs text-[#142B4A] hover:bg-slate-100 cursor-pointer"
              >
                + {language === 'en' ? 'Sub' : 'সাব'}
              </button>
            )}
            {canUpdate && !isArchived && (
              <button
                type="button"
                onClick={() => openEditModal(cat)}
                className="p-1.5 rounded border border-slate-300 text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                title={language === 'en' ? 'Edit Category' : 'সম্পাদনা'}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
            {canArchive &&
              (isArchived ? (
                <button
                  type="button"
                  onClick={() => void handleRestore(cat)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Restore' : 'পুনরুদ্ধার'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleArchive(cat)}
                  className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                  title={language === 'en' ? 'Archive Category' : 'আর্কাইভ করুন'}
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
              ))}
          </div>
        </td>
      </tr>
    );
  };

  const renderTreeRows = (nodes: AdminCategoryTreeNode[], depth = 0): React.ReactNode[] => {
    const out: React.ReactNode[] = [];
    for (const node of nodes) {
      out.push(renderCategoryRow(node, depth));
      if (node.children.length > 0) {
        out.push(...renderTreeRows(node.children, depth + 1));
      }
    }
    return out;
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A] flex items-center gap-2">
            <FolderTree className="w-5 h-5 text-[#F28C28]" />
            <span>
              {language === 'en'
                ? 'Category & Subcategory Management'
                : 'ক্যাটাগরি ও সাবক্যাটাগরি ব্যবস্থাপনা'}
            </span>
          </h2>
          <p className="text-sm text-slate-600">
            {language === 'en'
              ? 'Manage hierarchical printing categories, display order, visibility, images, and SEO metadata.'
              : 'প্রিন্টিং ক্যাটাগরি, সাবক্যাটাগরি, ক্রম, ছবি এবং এসইও মেটাডাটা পরিচালনা করুন।'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => openCreateModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#F28C28]" />
            <span>{language === 'en' ? 'Add Category' : 'নতুন ক্যাটাগরি'}</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}
      {actionMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {actionMsg}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'en'
                ? 'Search categories in English or বাংলা...'
                : 'ইংরেজি বা বাংলায় ক্যাটাগরি খুঁজুন...'
            }
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'active' | 'inactive' | 'archived')
          }
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">{language === 'en' ? 'All Non-Archived' : 'সকল (আর্কাইভ ছাড়া)'}</option>
          <option value="active">{language === 'en' ? 'Active Only' : 'শুধুমাত্র সক্রিয়'}</option>
          <option value="inactive">{language === 'en' ? 'Inactive Only' : 'শুধুমাত্র নিষ্ক্রিয়'}</option>
          <option value="archived">{language === 'en' ? 'Archived Only' : 'আর্কাইভকৃত'}</option>
        </select>

        <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs font-medium">
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className={`px-3 py-2 cursor-pointer ${
              viewMode === 'tree' ? 'bg-[#142B4A] text-white' : 'bg-white text-slate-600'
            }`}
          >
            {language === 'en' ? 'Hierarchy Tree' : 'হায়ারার্কি ট্রি'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('flat')}
            className={`px-3 py-2 cursor-pointer ${
              viewMode === 'flat' ? 'bg-[#142B4A] text-white' : 'bg-white text-slate-600'
            }`}
          >
            {language === 'en' ? 'Flat List' : 'সাধারণ তালিকা'}
          </button>
        </div>
      </div>

      {/* Category Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{language === 'en' ? 'Category' : 'ক্যাটাগরি'}</th>
              <th className="px-4 py-3">{language === 'en' ? 'Parent' : 'মূল ক্যাটাগরি'}</th>
              <th className="px-4 py-3">{language === 'en' ? 'Products' : 'পণ্য সংখ্যা'}</th>
              <th className="px-4 py-3">{language === 'en' ? 'Status' : 'অবস্থা'}</th>
              <th className="px-4 py-3">{language === 'en' ? 'Order' : 'ক্রম'}</th>
              <th className="px-4 py-3 text-right">{language === 'en' ? 'Actions' : 'অ্যাকশন'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {language === 'en' ? 'Loading categories...' : 'ক্যাটাগরি লোড হচ্ছে...'}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {language === 'en' ? 'No categories match this filter.' : 'কোনো ক্যাটাগরি পাওয়া যায়নি।'}
                </td>
              </tr>
            ) : viewMode === 'tree' && statusFilter !== 'archived' && !searchQuery.trim() ? (
              renderTreeRows(tree)
            ) : (
              items.map((cat) => renderCategoryRow(cat, 0))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-[#142B4A]">
                {editingCategory
                  ? language === 'en'
                    ? `Edit Category: ${editingCategory.nameEn}`
                    : `ক্যাটাগরি সম্পাদনা: ${editingCategory.nameBn}`
                  : language === 'en'
                    ? 'Create New Category'
                    : 'নতুন ক্যাটাগরি তৈরি করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingCategory && canManageImages && (
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {editingCategory.imagePath ? (
                    <img
                      src={editingCategory.imagePath}
                      alt={editingCategory.nameEn}
                      className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-white border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                  <div>
                    <div className="text-sm font-semibold text-[#142B4A]">
                      {language === 'en' ? 'Category Showcase Image' : 'ক্যাটাগরি ছবি'}
                    </div>
                    <div className="text-xs text-slate-500">
                      JPG, PNG or WebP (verified server-side)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-medium cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingImg
                        ? language === 'en'
                          ? 'Uploading...'
                          : 'আপলোড হচ্ছে...'
                        : language === 'en'
                          ? 'Upload Image'
                          : 'ছবি আপলোড'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleCategoryImageUpload(e)}
                      disabled={uploadingImg}
                      className="sr-only"
                    />
                  </label>
                  {editingCategory.imagePath && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveCategoryImage()}
                      disabled={uploadingImg}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{language === 'en' ? 'Remove' : 'মুছুন'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'Category Name (English) *' : 'নাম (ইংরেজি) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nameEn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        nameEn: val,
                        slug: slugTouched ? prev.slug : toSlugPreview(val),
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'Category Name (বাংলা) *' : 'নাম (বাংলা) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nameBn}
                    onChange={(e) => setForm((prev) => ({ ...prev, nameBn: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'URL Slug *' : 'ইউআরএল স্লাগ *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm((prev) => ({ ...prev, slug: e.target.value }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'Parent Category' : 'মূল ক্যাটাগরি'}
                  </label>
                  <select
                    value={form.parentId ?? ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        parentId: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">
                      {language === 'en' ? 'Top-Level Category' : 'শীর্ষ-স্তরের ক্যাটাগরি'}
                    </option>
                    {parentCandidates.map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {language === 'en' ? cand.nameEn : cand.nameBn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'Description (English)' : 'বিবরণ (ইংরেজি)'}
                  </label>
                  <textarea
                    rows={3}
                    value={form.descriptionEn}
                    onChange={(e) => setForm((prev) => ({ ...prev, descriptionEn: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'Description (বাংলা)' : 'বিবরণ (বাংলা)'}
                  </label>
                  <textarea
                    rows={3}
                    value={form.descriptionBn}
                    onChange={(e) => setForm((prev) => ({ ...prev, descriptionBn: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'Display Order' : 'প্রদর্শনের ক্রম'}
                  </label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sortOrder: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'Icon Key (optional)' : 'আইকন কী (ঐচ্ছিক)'}
                  </label>
                  <input
                    type="text"
                    value={form.iconName}
                    onChange={(e) => setForm((prev) => ({ ...prev, iconName: e.target.value }))}
                    placeholder="e.g. credit-card, package, book"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'SEO Title' : 'এসইও শিরোনাম'}
                  </label>
                  <input
                    type="text"
                    value={form.seoTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'en' ? 'SEO Description' : 'এসইও বিবরণ'}
                  </label>
                  <input
                    type="text"
                    value={form.seoDescription}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, seoDescription: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  />
                  <span>{language === 'en' ? 'Active' : 'সক্রিয়'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                  />
                  <span>{language === 'en' ? 'Featured' : 'ফিচার্ড'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.showInNav}
                    onChange={(e) => setForm((prev) => ({ ...prev, showInNav: e.target.checked }))}
                  />
                  <span>{language === 'en' ? 'Show in Nav' : 'মেনুতে দেখান'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.showInHome}
                    onChange={(e) => setForm((prev) => ({ ...prev, showInHome: e.target.checked }))}
                  />
                  <span>{language === 'en' ? 'Show on Home' : 'হোমে দেখান'}</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer"
                >
                  {language === 'en' ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? language === 'en'
                      ? 'Saving...'
                      : 'সংরক্ষণ হচ্ছে...'
                    : editingCategory
                      ? language === 'en'
                        ? 'Save Category'
                        : 'আপডেট করুন'
                      : language === 'en'
                        ? 'Create Category'
                        : 'তৈরি করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
