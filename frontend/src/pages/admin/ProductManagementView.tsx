import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive,
  CheckSquare,
  Edit3,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { adminCatalogApi } from '../../services/adminCatalogApi';
import { ApiClientError } from '../../services/authApi';
import type {
  AdminCategoryRecord,
  AdminProductDetail,
  AdminProductSummary,
  CatalogReferencesPayload,
  PublishReadinessResult,
} from '../../types/adminCatalog';
import { ProductEditorView } from './ProductEditorView';

export function ProductManagementView() {
  const { language } = useLanguage();
  const { hasPermission } = useAuth();

  const canCreate = hasPermission('products.create');
  const canUpdate = hasPermission('products.update');
  const canPublish = hasPermission('products.publish');
  const canDelete = hasPermission('products.delete');
  const canRestore = hasPermission('products.restore');

  const [products, setProducts] = useState<AdminProductSummary[]>([]);
  const [categories, setCategories] = useState<AdminCategoryRecord[]>([]);
  const [references, setReferences] = useState<CatalogReferencesPayload | null>(null);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Filters
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState(() => searchParams.get('q') ?? '');

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setQ(qParam);
      setPage(1);
    }
  }, [searchParams]);
  const [categoryId, setCategoryId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'active' | 'inactive' | 'archived'>('all');
  const [productType, setProductType] = useState<string>('all');
  const [featured, setFeatured] = useState<'all' | 'true' | 'false'>('all');
  const [sort, setSort] = useState('updated_desc');
  const [page, setPage] = useState(1);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkCategoryId, setBulkCategoryId] = useState<string>('');

  // Editor state
  const [editorMode, setEditorMode] = useState<'list' | 'create' | 'edit'>('list');
  const [activeProduct, setActiveProduct] = useState<AdminProductDetail | null>(null);
  const [activeReadiness, setActiveReadiness] = useState<PublishReadinessResult | null>(null);

  const loadBootstrapAndList = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [prodRes, catRes, refRes] = await Promise.all([
        adminCatalogApi.listProducts({
          q: q.trim() || undefined,
          categoryId: categoryId ? Number(categoryId) : undefined,
          status: statusFilter,
          productType,
          featured,
          sort,
          page,
          limit: 15,
        }),
        adminCatalogApi.listCategories({ status: 'all' }),
        references ? Promise.resolve(references) : adminCatalogApi.getReferences(),
      ]);
      setProducts(prodRes.items);
      setTotal(prodRes.pagination.total);
      setTotalPages(prodRes.pagination.totalPages);
      setCategories(catRes.items);
      if (!references) setReferences(refRes);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to load products.',
      );
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, statusFilter, productType, featured, sort, page, references]);

  useEffect(() => {
    void loadBootstrapAndList();
  }, [loadBootstrapAndList]);

  const openEditorForProduct = async (productId: number) => {
    setErrorMsg(null);
    try {
      const res = await adminCatalogApi.getProduct(productId);
      setActiveProduct(res.product);
      setActiveReadiness(res.publishReadiness);
      setEditorMode('edit');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to load product.');
    }
  };

  const handleBulkAction = async (
    action:
      | 'activate'
      | 'deactivate'
      | 'archive'
      | 'restore'
      | 'change_category'
      | 'set_featured'
      | 'unset_featured',
  ) => {
    if (selectedIds.length === 0) return;
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await adminCatalogApi.bulkProductAction({
        productIds: selectedIds,
        action,
        ...(action === 'change_category' && bulkCategoryId
          ? { categoryId: Number(bulkCategoryId) }
          : {}),
      });
      setSelectedIds([]);
      setActionMsg(
        language === 'en'
          ? `Bulk action "${action}" applied to ${res.affectedCount} product(s).`
          : `${res.affectedCount}টি পণ্যে অ্যাকশন সম্পন্ন হয়েছে।`,
      );
      await loadBootstrapAndList();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Bulk action failed.');
    }
  };

  if (editorMode !== 'list' && references) {
    return (
      <ProductEditorView
        key={activeProduct ? `edit-${activeProduct.id}-v${activeProduct.version}` : 'create-new'}
        mode={editorMode}
        initialProduct={activeProduct}
        initialReadiness={activeReadiness}
        categories={categories}
        references={references}
        onBack={() => {
          setEditorMode('list');
          setActiveProduct(null);
          setActiveReadiness(null);
          void loadBootstrapAndList();
        }}
        onReloadProduct={openEditorForProduct}
      />
    );
  }

  const allOnPageSelected =
    products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A] flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#F28C28]" />
            <span>
              {language === 'en'
                ? 'Printing Product Catalog Management'
                : 'প্রিন্টিং পণ্য ক্যাটালগ ব্যবস্থাপনা'}
            </span>
          </h2>
          <p className="text-sm text-slate-600">
            {language === 'en'
              ? 'Create, configure specifications, dynamic options, variants, and publish products to the storefront.'
              : 'পণ্য তৈরি, স্পেসিফিকেশন, ডায়নামিক অপশন, ভ্যারিয়েন্ট এবং স্টোরফ্রন্ট প্রকাশনা পরিচালনা করুন।'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setActiveProduct(null);
              setActiveReadiness(null);
              setEditorMode('create');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#F28C28]" />
            <span>{language === 'en' ? 'New Printing Product' : 'নতুন প্রিন্টিং পণ্য'}</span>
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

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={
              language === 'en'
                ? 'Search SKU, slug, EN or বাংলা title...'
                : 'এসকেইউ, স্লাগ বা পণ্যের নাম খুঁজুন...'
            }
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="">{language === 'en' ? 'All Categories' : 'সকল ক্যাটাগরি'}</option>
          {categories
            .filter((c) => !c.deletedAt)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentId ? '↳ ' : ''}
                {language === 'en' ? c.nameEn : c.nameBn}
              </option>
            ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'draft' | 'active' | 'inactive' | 'archived');
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">{language === 'en' ? 'All Active & Draft' : 'সক্রিয় ও ড্রাফট'}</option>
          <option value="active">{language === 'en' ? 'Published' : 'প্রকাশিত'}</option>
          <option value="draft">{language === 'en' ? 'Draft' : 'ড্রাফট'}</option>
          <option value="inactive">{language === 'en' ? 'Inactive' : 'নিষ্ক্রিয়'}</option>
          <option value="archived">{language === 'en' ? 'Archived' : 'আর্কাইভকৃত'}</option>
        </select>

        <select
          value={productType}
          onChange={(e) => {
            setProductType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">{language === 'en' ? 'All Product Types' : 'সকল ধরন'}</option>
          <option value="standard_print">Standard Print</option>
          <option value="custom_print">Custom Print</option>
          <option value="packaging">Packaging</option>
          <option value="publication">Publication</option>
          <option value="large_format">Large Format</option>
          <option value="merchandise">Merchandise</option>
          <option value="document">Document</option>
        </select>

        <div className="flex gap-2">
          <select
            value={featured}
            onChange={(e) => {
              setFeatured(e.target.value as 'all' | 'true' | 'false');
              setPage(1);
            }}
            className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="all">Featured: All</option>
            <option value="true">Featured</option>
            <option value="false">Standard</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="updated_desc">Updated</option>
            <option value="display_order">Display Order</option>
            <option value="name_asc">Name A–Z</option>
            <option value="sku_asc">SKU A–Z</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#142B4A] text-white rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-[#F28C28]" />
            <span>{selectedIds.length} product(s) selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canPublish && (
              <>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('activate')}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-xs font-semibold cursor-pointer"
                >
                  Publish
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('deactivate')}
                  className="px-2.5 py-1 rounded bg-amber-600 text-xs font-semibold cursor-pointer"
                >
                  Unpublish
                </button>
              </>
            )}
            {canUpdate && (
              <>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('set_featured')}
                  className="px-2.5 py-1 rounded bg-white/15 text-xs font-medium cursor-pointer"
                >
                  Feature
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('unset_featured')}
                  className="px-2.5 py-1 rounded bg-white/15 text-xs font-medium cursor-pointer"
                >
                  Unfeature
                </button>
                <div className="flex items-center gap-1">
                  <select
                    value={bulkCategoryId}
                    onChange={(e) => setBulkCategoryId(e.target.value)}
                    className="px-2 py-1 rounded text-xs text-[#142B4A] bg-white"
                  >
                    <option value="">Move to category...</option>
                    {categories
                      .filter((c) => !c.deletedAt && !c.parentId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nameEn}
                        </option>
                      ))}
                  </select>
                  {bulkCategoryId && (
                    <button
                      type="button"
                      onClick={() => void handleBulkAction('change_category')}
                      className="px-2 py-1 rounded bg-[#F28C28] text-xs font-semibold cursor-pointer"
                    >
                      Move
                    </button>
                  )}
                </div>
              </>
            )}
            {canDelete && statusFilter !== 'archived' && (
              <button
                type="button"
                onClick={() => void handleBulkAction('archive')}
                className="px-2.5 py-1 rounded bg-red-600 text-xs font-semibold cursor-pointer"
              >
                Archive
              </button>
            )}
            {canRestore && statusFilter === 'archived' && (
              <button
                type="button"
                onClick={() => void handleBulkAction('restore')}
                className="px-2.5 py-1 rounded bg-emerald-600 text-xs font-semibold cursor-pointer"
              >
                Restore
              </button>
            )}
          </div>
        </div>
      )}

      {/* Product Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-3 w-10">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])
                  }
                />
              </th>
              <th className="px-4 py-3">{language === 'en' ? 'Product' : 'পণ্য'}</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">{language === 'en' ? 'Category' : 'ক্যাটাগরি'}</th>
              <th className="px-4 py-3">{language === 'en' ? 'Config' : 'কনফিগারেশন'}</th>
              <th className="px-4 py-3">{language === 'en' ? 'Status' : 'অবস্থা'}</th>
              <th className="px-4 py-3 text-right">{language === 'en' ? 'Actions' : 'অ্যাকশন'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  {language === 'en' ? 'Loading printing catalog...' : 'পণ্য তালিকা লোড হচ্ছে...'}
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  {language === 'en'
                    ? 'No products found for this filter. Use "New Printing Product" to create one.'
                    : 'এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি।'}
                </td>
              </tr>
            ) : (
              products.map((prod) => (
                <tr key={prod.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(prod.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked
                            ? [...prev, prod.id]
                            : prev.filter((id) => id !== prod.id),
                        )
                      }
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {prod.thumbnailPath || prod.primaryImagePath ? (
                        <img
                          src={prod.thumbnailPath || prod.primaryImagePath!}
                          alt={prod.nameEn}
                          className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-[#142B4A] flex items-center gap-1.5">
                          <span>{language === 'en' ? prod.nameEn : prod.nameBn}</span>
                          {prod.isFeatured && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold">
                              Featured
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {language === 'en' ? prod.nameBn : prod.nameEn} · {prod.productType}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{prod.sku}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{language === 'en' ? prod.categoryNameEn : prod.categoryNameBn}</div>
                    {prod.subcategoryNameEn && (
                      <div className="text-slate-400">
                        ↳ {language === 'en' ? prod.subcategoryNameEn : prod.subcategoryNameBn}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>Min {prod.minimumQuantity} pcs</div>
                    <div className="text-slate-400">
                      {prod.optionCount} options · {prod.variantCount} variants
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        prod.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : prod.status === 'draft'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {prod.status === 'active'
                        ? language === 'en'
                          ? 'Published'
                          : 'প্রকাশিত'
                        : prod.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void openEditorForProduct(prod.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-medium text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{language === 'en' ? 'Configure' : 'সম্পাদনা'}</span>
                      </button>

                      {canPublish && !prod.deletedAt && prod.status !== 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminCatalogApi.publishProduct(prod.id);
                              await loadBootstrapAndList();
                            } catch (err) {
                              setErrorMsg(
                                err instanceof ApiClientError ? err.message : 'Publish failed.',
                              );
                            }
                          }}
                          title="Publish"
                          className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {prod.deletedAt ? (
                        canRestore && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminCatalogApi.restoreProduct(prod.id);
                              await loadBootstrapAndList();
                            }}
                            title="Restore"
                            className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )
                      ) : (
                        canDelete && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminCatalogApi.archiveProduct(prod.id);
                              await loadBootstrapAndList();
                            }}
                            title="Archive"
                            className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Showing page {page} of {totalPages} ({total} total products)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
