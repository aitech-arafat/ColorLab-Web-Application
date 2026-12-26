import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Link2,
  RefreshCw,
  RotateCcw,
  Save,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { seoApi } from '../../services/seoApi';
import type {
  Seo404LogItem,
  SeoAnalysisResult,
  SeoAuditRunSummary,
  SeoCategoryItem,
  SeoEntityType,
  SeoHistoryItem,
  SeoImageItem,
  SeoIntegrationProfile,
  SeoLocale,
  SeoOverviewPayload,
  SeoPageItem,
  SeoProductItem,
  SeoRedirectItem,
} from '../../types/seo';

type SeoTabKey =
  | 'overview'
  | 'global'
  | 'metadata'
  | 'technical'
  | 'redirects'
  | 'images'
  | 'audit'
  | 'integrations'
  | 'tools';

function scoreTone(score: number): string {
  if (score >= 80) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (score >= 60) return 'text-amber-700 bg-amber-50 border-amber-200';
  return 'text-rose-700 bg-rose-50 border-rose-200';
}

function severityBadge(sev: string): string {
  if (sev === 'critical') return 'bg-rose-100 text-rose-800 border-rose-200';
  if (sev === 'warning') return 'bg-amber-100 text-amber-800 border-amber-200';
  if (sev === 'passed') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  return 'bg-sky-100 text-sky-800 border-sky-200';
}

function integrationLabel(status: string, isBn: boolean): { text: string; cls: string } {
  if (status === 'connected') {
    return {
      text: isBn ? 'সংযুক্ত' : 'Connected',
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    };
  }
  if (status === 'configured_unverified') {
    return {
      text: isBn ? 'কনফিগারকৃত (যাচাই হয়নি)' : 'Configured (Unverified)',
      cls: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }
  return {
    text: isBn ? 'সংযুক্ত নয়' : 'Not Connected',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export function SeoManagerView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [activeTab, setActiveTab] = useState<SeoTabKey>('overview');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [overview, setOverview] = useState<SeoOverviewPayload | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [confirmCrawlBlock, setConfirmCrawlBlock] = useState(false);

  const [entityScope, setEntityScope] = useState<'pages' | 'products' | 'categories'>('pages');
  const [editLocale, setEditLocale] = useState<SeoLocale>('en');
  const [pages, setPages] = useState<SeoPageItem[]>([]);
  const [products, setProducts] = useState<SeoProductItem[]>([]);
  const [categories, setCategories] = useState<SeoCategoryItem[]>([]);
  const [productQuery, setProductQuery] = useState('');
  const [selectedEntity, setSelectedEntity] = useState<{
    entityType: SeoEntityType;
    entityKey: string;
    path: string;
    label: string;
  } | null>(null);
  const [draft, setDraft] = useState({
    seoTitle: '',
    metaDescription: '',
    focusKeyword: '',
    canonicalUrl: '',
    robotsIndex: 'index' as 'index' | 'noindex',
    robotsFollow: 'follow' as 'follow' | 'nofollow',
    ogImageUrl: '',
    ogImageAlt: '',
    includeInSitemap: true,
  });
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [liveAnalysis, setLiveAnalysis] = useState<SeoAnalysisResult | null>(null);

  const [robotsPreview, setRobotsPreview] = useState('');
  const [sitemapKind, setSitemapKind] = useState<'index' | 'pages' | 'products' | 'categories'>('index');
  const [sitemapXml, setSitemapXml] = useState('');

  const [redirects, setRedirects] = useState<SeoRedirectItem[]>([]);
  const [logs404, setLogs404] = useState<Seo404LogItem[]>([]);
  const [newRedirect, setNewRedirect] = useState({
    sourcePath: '',
    destinationPath: '',
    statusCode: 301 as 301 | 302,
    reason: '',
    resolve404Id: undefined as number | undefined,
  });

  const [images, setImages] = useState<SeoImageItem[]>([]);
  const [imgDrafts, setImgDrafts] = useState<Record<number, { en: string; bn: string }>>({});

  const [audit, setAudit] = useState<SeoAuditRunSummary | null>(null);
  const [integrations, setIntegrations] = useState<SeoIntegrationProfile[]>([]);
  const [intDrafts, setIntDrafts] = useState<Record<string, { isEnabled: boolean; id: string }>>({});

  const [history, setHistory] = useState<SeoHistoryItem[]>([]);
  const [bulkSelection, setBulkSelection] = useState<Record<string, boolean>>({});
  const [bulkActionRobots, setBulkActionRobots] = useState<'index' | 'noindex'>('index');
  const [confirmMassNoindex, setConfirmMassNoindex] = useState(false);
  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<{
    validCount?: number;
    errorCount: number;
    errors: string[];
  } | null>(null);

  const showError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : isBn ? 'অনুরোধ সম্পন্ন হয়নি।' : 'Operation failed.';
    setBanner({ kind: 'err', text: msg });
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await seoApi.getOverview();
      setOverview(data);
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setBanner(null);
    const run = async () => {
      setLoading(true);
      try {
        if (activeTab === 'overview') {
          setOverview(await seoApi.getOverview());
        } else if (activeTab === 'global') {
          setSettings(await seoApi.getSettings());
        } else if (activeTab === 'metadata') {
          const [pRes, prRes, cRes] = await Promise.all([
            seoApi.listPages(),
            seoApi.listProducts(productQuery),
            seoApi.listCategories(),
          ]);
          setPages(pRes.items);
          setProducts(prRes.items);
          setCategories(cRes.items);
        } else if (activeTab === 'technical') {
          const [sRes, rRes, smRes] = await Promise.all([
            seoApi.getSettings(),
            seoApi.getRobotsPreview(),
            seoApi.getSitemapPreview(sitemapKind),
          ]);
          setSettings(sRes);
          setRobotsPreview(rRes.content);
          setSitemapXml(smRes.xml);
        } else if (activeTab === 'redirects') {
          const [rdRes, lRes] = await Promise.all([seoApi.listRedirects(), seoApi.list404Logs()]);
          setRedirects(rdRes.items);
          setLogs404(lRes.items);
        } else if (activeTab === 'images') {
          const imRes = await seoApi.listImages();
          setImages(imRes.productImages);
          const d: Record<number, { en: string; bn: string }> = {};
          for (const img of imRes.productImages) {
            d[img.id] = { en: img.altTextEn, bn: img.altTextBn };
          }
          setImgDrafts(d);
        } else if (activeTab === 'audit') {
          const aRes = await seoApi.getLatestAudit();
          setAudit(aRes.audit);
        } else if (activeTab === 'integrations') {
          const iRes = await seoApi.listIntegrations();
          setIntegrations(iRes.items);
          const d: Record<string, { isEnabled: boolean; id: string }> = {};
          for (const it of iRes.items) {
            d[it.providerKey] = { isEnabled: it.isEnabled, id: it.publicIdentifier ?? '' };
          }
          setIntDrafts(d);
        } else if (activeTab === 'tools') {
          const [pRes, hRes] = await Promise.all([seoApi.listPages(), seoApi.listHistory()]);
          setPages(pRes.items);
          setHistory(hRes.items);
        }
      } catch (err) {
        showError(err);
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'technical') return;
    seoApi
      .getSitemapPreview(sitemapKind)
      .then((res) => setSitemapXml(res.xml))
      .catch(() => undefined);
  }, [sitemapKind, activeTab]);

  const openEditorFor = (
    entityType: SeoEntityType,
    entityKey: string,
    path: string,
    label: string,
    meta: {
      seoTitle: string;
      metaDescription: string;
      focusKeyword: string;
      canonicalUrl?: string;
      robotsIndex: 'index' | 'noindex';
      robotsFollow?: 'follow' | 'nofollow';
      ogImageUrl?: string;
      ogImageAlt?: string;
      includeInSitemap: boolean;
    },
    locale: SeoLocale,
  ) => {
    setEditLocale(locale);
    setSelectedEntity({ entityType, entityKey, path, label });
    setDraft({
      seoTitle: meta.seoTitle || '',
      metaDescription: meta.metaDescription || '',
      focusKeyword: meta.focusKeyword || '',
      canonicalUrl: meta.canonicalUrl || '',
      robotsIndex: meta.robotsIndex || 'index',
      robotsFollow: meta.robotsFollow || 'follow',
      ogImageUrl: meta.ogImageUrl || '',
      ogImageAlt: meta.ogImageAlt || '',
      includeInSitemap: meta.includeInSitemap,
    });
    setLiveAnalysis(null);
  };

  const handleAnalyzeDraft = async () => {
    if (!selectedEntity) return;
    try {
      const result = await seoApi.analyzeDraft({
        locale: editLocale,
        path: selectedEntity.path,
        title: draft.seoTitle,
        metaDescription: draft.metaDescription,
        focusKeyword: draft.focusKeyword,
        canonicalUrl: draft.canonicalUrl || `${overview?.canonicalOrigin || 'https://colorlabprinters.com'}${selectedEntity.path}`,
        robotsIndex: draft.robotsIndex,
        heading: selectedEntity.label,
        bodyText: draft.metaDescription,
        imageUrl: draft.ogImageUrl,
        imageAlt: draft.ogImageAlt,
        hasSchema: true,
        hasHreflang: true,
      });
      setLiveAnalysis(result);
    } catch (err) {
      showError(err);
    }
  };

  const handleSaveMetadata = async () => {
    if (!selectedEntity) return;
    setLoading(true);
    try {
      await seoApi.saveMetadata({
        entityType: selectedEntity.entityType,
        entityKey: selectedEntity.entityKey,
        locale: editLocale,
        seoTitle: draft.seoTitle || null,
        metaDescription: draft.metaDescription || null,
        focusKeyword: draft.focusKeyword || null,
        canonicalUrl: draft.canonicalUrl || null,
        robotsIndex: draft.robotsIndex,
        robotsFollow: draft.robotsFollow,
        ogImageUrl: draft.ogImageUrl || null,
        ogImageAlt: draft.ogImageAlt || null,
        includeInSitemap: draft.includeInSitemap,
      });
      setBanner({
        kind: 'ok',
        text: isBn ? 'এসইও মেটাডেটা সংরক্ষিত হয়েছে।' : 'SEO metadata saved successfully.',
      });
      const [pRes, prRes, cRes] = await Promise.all([
        seoApi.listPages(),
        seoApi.listProducts(productQuery),
        seoApi.listCategories(),
      ]);
      setPages(pRes.items);
      setProducts(prRes.items);
      setCategories(cRes.items);
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async (subset?: Record<string, string>) => {
    setLoading(true);
    try {
      const updated = await seoApi.updateSettings(subset ?? settings, confirmCrawlBlock);
      setSettings(updated);
      setConfirmCrawlBlock(false);
      if (activeTab === 'technical') {
        const rp = await seoApi.getRobotsPreview();
        setRobotsPreview(rp.content);
        const sm = await seoApi.getSitemapPreview(sitemapKind);
        setSitemapXml(sm.xml);
      }
      setBanner({
        kind: 'ok',
        text: isBn ? 'এসইও সেটিংস আপডেট হয়েছে।' : 'SEO settings updated.',
      });
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await seoApi.createRedirect({
        sourcePath: newRedirect.sourcePath,
        destinationPath: newRedirect.destinationPath,
        statusCode: newRedirect.statusCode,
        reason: newRedirect.reason || undefined,
        sourceOrigin: newRedirect.resolve404Id ? '404_resolution' : 'manual',
        resolve404Id: newRedirect.resolve404Id,
      });
      setNewRedirect({ sourcePath: '', destinationPath: '', statusCode: 301, reason: '', resolve404Id: undefined });
      const [rdRes, lRes] = await Promise.all([seoApi.listRedirects(), seoApi.list404Logs()]);
      setRedirects(rdRes.items);
      setLogs404(lRes.items);
      setBanner({
        kind: 'ok',
        text: res.chainWarning
          ? `Redirect created. Warning: ${res.chainWarning}`
          : isBn
            ? 'রিডাইরেক্ট যুক্ত হয়েছে।'
            : 'Redirect created.',
      });
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRunAudit = async () => {
    setLoading(true);
    try {
      const res = await seoApi.runAudit();
      setAudit(res.audit);
      setBanner({
        kind: 'ok',
        text: isBn ? 'টেকনিক্যাল এসইও অডিট সম্পন্ন হয়েছে।' : 'Technical SEO audit completed and saved.',
      });
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkApply = async () => {
    const keys = Object.entries(bulkSelection)
      .filter(([, v]) => v)
      .map(([k]) => k);
    if (keys.length === 0) return;
    setLoading(true);
    try {
      const items = keys.flatMap((k) => {
        const [entityType, entityKey] = k.split(':') as [SeoEntityType, string];
        return [
          { entityType, entityKey, locale: 'en' as const, robotsIndex: bulkActionRobots },
          { entityType, entityKey, locale: 'bn' as const, robotsIndex: bulkActionRobots },
        ];
      });
      const res = await seoApi.bulkEdit(items, confirmMassNoindex);
      setBulkSelection({});
      setConfirmMassNoindex(false);
      setBanner({
        kind: 'ok',
        text: isBn ? `${res.updated} টি রেকর্ড আপডেট হয়েছে।` : `Updated ${res.updated} SEO metadata entries.`,
      });
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async (dryRun: boolean) => {
    setLoading(true);
    try {
      const parsed = JSON.parse(importText);
      const res = await seoApi.importSeo(parsed, dryRun);
      setImportPreview({
        validCount: res.validCount ?? res.applied,
        errorCount: res.errorCount,
        errors: res.errors,
      });
      if (!dryRun && res.errorCount === 0) {
        setBanner({
          kind: 'ok',
          text: isBn ? `ইম্পোর্ট সম্পন্ন (${res.applied} টি)।` : `Imported ${res.applied} SEO records.`,
        });
        setHistory((await seoApi.listHistory()).items);
      }
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  const tabs: Array<{ key: SeoTabKey; labelEn: string; labelBn: string; icon: typeof Globe }> = [
    { key: 'overview', labelEn: 'Overview', labelBn: 'ওভারভিউ', icon: Globe },
    { key: 'global', labelEn: 'Global & Local SEO', labelBn: 'গ্লোবাল ও লোকাল', icon: Layers },
    { key: 'metadata', labelEn: 'Pages, Products & Categories', labelBn: 'পেজ, পণ্য ও ক্যাটাগরি', icon: SearchCheck },
    { key: 'technical', labelEn: 'Sitemaps & Robots.txt', labelBn: 'সাইটম্যাপ ও রোবটস', icon: Link2 },
    { key: 'redirects', labelEn: 'Redirects & 404 Monitor', labelBn: 'রিডাইরেক্ট ও ৪০৪', icon: ArrowRightLeft },
    { key: 'images', labelEn: 'Image SEO', labelBn: 'ইমেজ এসইও', icon: ImageIcon },
    { key: 'audit', labelEn: 'Audit & Issues', labelBn: 'অডিট ও সমস্যা', icon: ShieldCheck },
    { key: 'integrations', labelEn: 'Webmaster & GA4', labelBn: 'ওয়েবমাস্টার ও GA4', icon: Sparkles },
    { key: 'tools', labelEn: 'Bulk, Import/Export & History', labelBn: 'বাল্ক, ইম্পোর্ট ও ইতিহাস', icon: History },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#142B4A]">
            {isBn ? 'এসইও ম্যানেজার ও টেকনিক্যাল এসইও' : 'SEO Manager & Technical SEO'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isBn
              ? 'দ্বিভাষিক মেটাডেটা, স্কিমা মার্কআপ, এক্সএমএল সাইটম্যাপ, রোবটস.টিএক্সটি, রিডাইরেক্ট ও অডিট ব্যবস্থাপনা।'
              : 'Manage bilingual metadata, Schema.org JSON-LD, XML sitemaps, robots.txt, redirects, 404 monitoring, and audits.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#142B4A] hover:bg-slate-50"
          >
            <span>sitemap.xml</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#F28C28]" />
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#142B4A] hover:bg-slate-50"
          >
            <span>robots.txt</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#F28C28]" />
          </a>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#142B4A] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F28C28]' : 'text-slate-500'}`} />
              <span>{isBn ? tab.labelBn : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {banner ? (
        <div
          className={`px-4 py-3 rounded-lg border text-sm flex items-center gap-2 ${
            banner.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {banner.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500 flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-[#F28C28]" />
          <span>{isBn ? 'তথ্য লোড হচ্ছে...' : 'Loading SEO data...'}</span>
        </div>
      ) : null}

      {/* ========== TAB 1: OVERVIEW ========== */}
      {activeTab === 'overview' && overview ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: isBn ? 'পাবলিক পেজ' : 'Public Pages',
                value: overview.stats.staticPublicPages,
                sub: isBn ? 'EN / BN hreflang সক্রিয়' : 'EN / BN hreflang active',
              },
              {
                label: isBn ? 'সক্রিয় পণ্য (মিসিং এসইও)' : 'Products Missing SEO',
                value: `${overview.stats.productsMissingSeo} / ${overview.stats.activeProducts}`,
                sub: isBn ? 'ক্যাটাগরি মিসিং: ' + overview.stats.categoriesMissingSeo : `${overview.stats.categoriesMissingSeo} categories missing`,
              },
              {
                label: isBn ? 'রিডাইরেক্ট ও ৪০৪' : 'Redirects / Open 404s',
                value: `${overview.stats.activeRedirects} / ${overview.stats.open404Count}`,
                sub: isBn ? '৩0১/৩0২ সক্রিয়' : 'Active 301/302 rules',
              },
              {
                label: isBn ? 'alt টেক্সট বিহীন ছবি' : 'Images Missing Alt',
                value: overview.stats.missingImageAltCount,
                sub: isBn ? 'noindex ওভাররাইড: ' + overview.stats.noindexOverrides : `${overview.stats.noindexOverrides} noindex overrides`,
              },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs font-medium text-slate-500">{card.label}</div>
                <div className="text-2xl font-bold text-[#142B4A] mt-1 tabular-nums">{card.value}</div>
                <div className="text-[11px] text-slate-500 mt-1">{card.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#142B4A]">
                  {isBn ? 'সর্বশেষ টেকনিক্যাল এসইও অডিট' : 'Latest Technical SEO Audit'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('audit');
                  }}
                  className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
                >
                  {isBn ? 'অডিট খুলুন' : 'Open Audit'}
                </button>
              </div>
              {overview.latestAudit ? (
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className={`p-3 rounded-lg border ${scoreTone(overview.latestAudit.overallScore)}`}>
                    <div className="text-2xl font-bold tabular-nums">{overview.latestAudit.overallScore}</div>
                    <div className="text-[11px] font-medium">{isBn ? 'সামগ্রিক স্কোর' : 'Overall'}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-xl font-bold text-rose-700 tabular-nums">{overview.latestAudit.criticalCount}</div>
                    <div className="text-[11px] text-slate-600">{isBn ? 'গুরুতর' : 'Critical'}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-xl font-bold text-amber-700 tabular-nums">{overview.latestAudit.warningCount}</div>
                    <div className="text-[11px] text-slate-600">{isBn ? 'সতর্কতা' : 'Warnings'}</div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  {isBn
                    ? 'এখনো কোনো অডিট চালানো হয়নি। অডিট ট্যাব থেকে প্রথম স্ক্যান চালান।'
                    : 'No audit run recorded yet. Open the Audit tab to run your first live technical scan.'}
                </p>
              )}
              <div className="text-xs text-slate-500">
                {isBn ? 'ক্যানোনিকাল অরিজিন:' : 'Preferred Canonical Origin:'}{' '}
                <span className="font-mono text-[#142B4A]">{overview.canonicalOrigin}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#142B4A]">
                  {isBn ? 'ওয়েবমাস্টার ও অ্যানালিটিক্স অবস্থা' : 'Webmaster & Analytics Status'}
                </h2>
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  className="text-xs text-slate-500 hover:text-[#142B4A] cursor-pointer"
                  aria-label="Refresh overview"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {overview.integrations.map((it) => {
                  const badge = integrationLabel(it.connectionStatus, isBn);
                  return (
                    <div key={it.providerKey} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-[#142B4A]">
                        {it.providerKey === 'google_search_console'
                          ? 'Google Search Console'
                          : it.providerKey === 'bing_webmaster'
                            ? 'Bing Webmaster Tools'
                            : 'Google Analytics 4'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ========== TAB 2: GLOBAL & LOCAL SEO ========== */}
      {activeTab === 'global' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
          <div className="grid md:grid-cols-2 gap-4">
            {[
              ['seo_site_name_en', isBn ? 'সাইটের নাম (ইংরেজি)' : 'Site Name (EN)'],
              ['seo_site_name_bn', isBn ? 'সাইটের নাম (বাংলা)' : 'Site Name (BN)'],
              ['seo_alt_site_name', isBn ? 'বিকল্প নাম' : 'Alternate Site Name'],
              ['seo_title_separator', isBn ? 'টাইটেল সেপারেটর' : 'Title Separator'],
              ['seo_canonical_origin', isBn ? 'ক্যানোনিকাল HTTPS অরিজিন' : 'Preferred Canonical Origin'],
              ['seo_default_og_image', isBn ? 'ডিফল্ট OpenGraph ছবি ইউআরএল' : 'Default Social Share Image URL'],
              ['seo_tpl_home_en', isBn ? 'হোমপেজ টাইটেল টেমপ্লেট (EN)' : 'Homepage Title Template (EN)'],
              ['seo_tpl_home_bn', isBn ? 'হোমপেজ টাইটেল টেমপ্লেট (BN)' : 'Homepage Title Template (BN)'],
              ['seo_tpl_product_en', isBn ? 'পণ্য টাইটেল টেমপ্লেট (EN)' : 'Product Title Template (EN)'],
              ['seo_tpl_product_bn', isBn ? 'পণ্য টাইটেল টেমপ্লেট (BN)' : 'Product Title Template (BN)'],
              ['seo_tpl_category_en', isBn ? 'ক্যাটাগরি টাইটেল টেমপ্লেট (EN)' : 'Category Title Template (EN)'],
              ['seo_tpl_category_bn', isBn ? 'ক্যাটাগরি টাইটেল টেমপ্লেট (BN)' : 'Category Title Template (BN)'],
              ['seo_local_category', isBn ? 'LocalBusiness ক্যাটাগরি' : 'Schema LocalBusiness Type (LocalBusiness / Store)'],
              ['seo_local_area_served', isBn ? 'সার্ভিস এলাকা' : 'Service Area (Area Served)'],
              ['seo_local_lat', isBn ? 'যাচাইকৃত অক্ষাংশ (ঐচ্ছিক)' : 'Verified Latitude (optional)'],
              ['seo_local_lng', isBn ? 'যাচাইকৃত দ্রাঘিমাংশ (ঐচ্ছিক)' : 'Verified Longitude (optional)'],
              ['seo_local_opening_hours', isBn ? 'যাচাইকৃত সময়সূচি (ঐচ্ছিক)' : 'Verified Opening Hours (optional)'],
              ['seo_gbp_url', isBn ? 'Google Business Profile লিংক' : 'Google Business Profile URL (optional)'],
            ].map(([key, label]) => (
              <label key={key} className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{label}</span>
                <input
                  type="text"
                  value={settings[key] ?? ''}
                  onChange={(e) => setSettings((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:border-[#142B4A] focus:outline-none"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100">
            {[
              ['seo_schema_org_enabled', isBn ? 'Organization / LocalBusiness স্কিমা' : 'Organization / LocalBusiness Schema'],
              ['seo_schema_website_enabled', isBn ? 'WebSite স্কিমা' : 'WebSite Schema'],
              ['seo_schema_product_enabled', isBn ? 'Product স্কিমা' : 'Product Schema'],
              ['seo_schema_breadcrumb_enabled', isBn ? 'BreadcrumbList স্কিমা' : 'BreadcrumbList Schema'],
              ['seo_sitemap_enabled', isBn ? 'XML সাইটম্যাপ সক্রিয়' : 'Enable XML Sitemap'],
            ].map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings[key] !== '0'}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [key]: e.target.checked ? '1' : '0' }))
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleSaveSettings()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-semibold hover:bg-[#0f223b] cursor-pointer"
            >
              <Save className="w-4 h-4 text-[#F28C28]" />
              <span>{isBn ? 'সেটিংস সংরক্ষণ করুন' : 'Save SEO Settings'}</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* ========== TAB 3: PAGES, PRODUCTS & CATEGORIES ========== */}
      {activeTab === 'metadata' ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex gap-1.5">
              {(['pages', 'products', 'categories'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setEntityScope(scope)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    entityScope === scope
                      ? 'bg-[#F28C28] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {scope === 'pages'
                    ? isBn ? 'পেজ' : 'Pages'
                    : scope === 'products'
                      ? isBn ? 'পণ্য' : 'Products'
                      : isBn ? 'ক্যাটাগরি' : 'Categories'}
                </button>
              ))}
            </div>

            {entityScope === 'products' ? (
              <div className="flex gap-2">
                <input
                  type="search"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder={isBn ? 'পণ্য খুঁজুন...' : 'Filter products...'}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => setProducts((await seoApi.listProducts(productQuery)).items)}
                  className="px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'খুঁজুন' : 'Go'}
                </button>
              </div>
            ) : null}

            <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
              {entityScope === 'pages' &&
                pages.map((p) => (
                  <div key={p.entityKey} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#142B4A] truncate">{p.path}</div>
                      <div className="text-[11px] text-slate-500 truncate">{p.en.seoTitle}</div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openEditorFor(p.entityType, p.entityKey, p.path, p.entityKey, p.en, 'en')
                        }
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-[#142B4A] hover:text-white text-[10px] font-bold cursor-pointer"
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openEditorFor(p.entityType, p.entityKey, `/bn${p.path === '/' ? '' : p.path}`, p.entityKey, p.bn, 'bn')
                        }
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-[#F28C28] hover:text-white text-[10px] font-bold cursor-pointer"
                      >
                        BN
                      </button>
                    </div>
                  </div>
                ))}

              {entityScope === 'products' &&
                (products.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    {isBn ? 'কোনো পণ্য পাওয়া যায়নি।' : 'No products found.'}
                  </p>
                ) : (
                  products.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#142B4A] truncate">{p.nameEn}</div>
                        <div className="text-[11px] text-slate-500 truncate">/products/{p.slug}</div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openEditorFor('product', p.slug, `/products/${p.slug}`, p.nameEn, p.en, 'en')
                          }
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-[#142B4A] hover:text-white text-[10px] font-bold cursor-pointer"
                        >
                          EN
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openEditorFor('product', p.slug, `/bn/products/${p.slug}`, p.nameBn, p.bn, 'bn')
                          }
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-[#F28C28] hover:text-white text-[10px] font-bold cursor-pointer"
                        >
                          BN
                        </button>
                      </div>
                    </div>
                  ))
                ))}

              {entityScope === 'categories' &&
                categories.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#142B4A] truncate">{c.nameEn}</div>
                      <div className="text-[11px] text-slate-500 truncate">/categories/{c.slug}</div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openEditorFor('category', c.slug, `/categories/${c.slug}`, c.nameEn, c.en, 'en')
                        }
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-[#142B4A] hover:text-white text-[10px] font-bold cursor-pointer"
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openEditorFor('category', c.slug, `/bn/categories/${c.slug}`, c.nameBn, c.bn, 'bn')
                        }
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-[#F28C28] hover:text-white text-[10px] font-bold cursor-pointer"
                      >
                        BN
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            {!selectedEntity ? (
              <div className="text-sm text-slate-500 py-16 text-center">
                {isBn
                  ? 'বাম তালিকা থেকে যেকোনো পেজ, পণ্য বা ক্যাটাগরির EN/BN নির্বাচন করুন।'
                  : 'Select EN or BN beside any page, product, or category to edit metadata and preview search snippets.'}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-xs font-bold uppercase text-[#F28C28]">
                      {selectedEntity.entityType} · {editLocale.toUpperCase()}
                    </div>
                    <div className="text-base font-bold text-[#142B4A]">{selectedEntity.path}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAnalyzeDraft()}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
                    >
                      {isBn ? 'বিশ্লেষণ করুন' : 'Analyze'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveMetadata()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#F28C28]" />
                      <span>{isBn ? 'সংরক্ষণ' : 'Save'}</span>
                    </button>
                  </div>
                </div>

                {/* Live Search Snippet Preview */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-slate-500">
                      {isBn ? 'গুগল সার্চ স্নিপেট প্রিভিউ' : 'Search Result Preview'}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewDevice('desktop')}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          previewDevice === 'desktop' ? 'bg-[#142B4A] text-white' : 'bg-white text-slate-600'
                        }`}
                      >
                        Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewDevice('mobile')}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          previewDevice === 'mobile' ? 'bg-[#142B4A] text-white' : 'bg-white text-slate-600'
                        }`}
                      >
                        Mobile
                      </button>
                    </div>
                  </div>
                  <div className={`bg-white border border-slate-200 rounded-lg p-3 ${previewDevice === 'mobile' ? 'max-w-[340px]' : ''}`}>
                    <div className="text-[11px] text-emerald-700 truncate">
                      https://colorlabprinters.com{selectedEntity.path}
                    </div>
                    <div className="text-base font-semibold text-[#1a0dab] leading-snug mt-0.5 truncate">
                      {draft.seoTitle || selectedEntity.label}
                    </div>
                    <div className="text-xs text-slate-600 mt-1 line-clamp-2">
                      {draft.metaDescription || (isBn ? 'কোনো মেটা ডেসক্রিপশন নেই।' : 'No meta description entered.')}
                    </div>
                  </div>
                </div>

                {/* Form */}
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span>{isBn ? 'এসইও টাইটেল' : 'SEO Title'}</span>
                      <span className="tabular-nums text-slate-500">{[...draft.seoTitle].length} / 60</span>
                    </div>
                    <input
                      type="text"
                      value={draft.seoTitle}
                      onChange={(e) => setDraft((prev) => ({ ...prev, seoTitle: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span>{isBn ? 'মেটা ডেসক্রিপশন' : 'Meta Description'}</span>
                      <span className="tabular-nums text-slate-500">{[...draft.metaDescription].length} / 160</span>
                    </div>
                    <textarea
                      rows={3}
                      value={draft.metaDescription}
                      onChange={(e) => setDraft((prev) => ({ ...prev, metaDescription: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </label>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        {isBn ? 'ফোকাস কিওয়ার্ড' : 'Focus Keyword'}
                      </span>
                      <input
                        type="text"
                        value={draft.focusKeyword}
                        onChange={(e) => setDraft((prev) => ({ ...prev, focusKeyword: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        {isBn ? 'ক্যানোনিকাল ইউআরএল (ঐচ্ছিক)' : 'Canonical URL Override'}
                      </span>
                      <input
                        type="text"
                        value={draft.canonicalUrl}
                        onChange={(e) => setDraft((prev) => ({ ...prev, canonicalUrl: e.target.value }))}
                        placeholder={`https://colorlabprinters.com${selectedEntity.path}`}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        {isBn ? 'সোশ্যাল শেয়ার ছবি ইউআরএল' : 'Social Image URL'}
                      </span>
                      <input
                        type="text"
                        value={draft.ogImageUrl}
                        onChange={(e) => setDraft((prev) => ({ ...prev, ogImageUrl: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        {isBn ? 'ছবির alt টেক্সট' : 'Image Alt Text'}
                      </span>
                      <input
                        type="text"
                        value={draft.ogImageAlt}
                        onChange={(e) => setDraft((prev) => ({ ...prev, ogImageAlt: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1">
                    <select
                      value={draft.robotsIndex}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, robotsIndex: e.target.value as 'index' | 'noindex' }))
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                    >
                      <option value="index">index</option>
                      <option value="noindex">noindex</option>
                    </select>
                    <select
                      value={draft.robotsFollow}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, robotsFollow: e.target.value as 'follow' | 'nofollow' }))
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                    >
                      <option value="follow">follow</option>
                      <option value="nofollow">nofollow</option>
                    </select>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.includeInSitemap}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, includeInSitemap: e.target.checked }))
                        }
                      />
                      <span>{isBn ? 'সাইটম্যাপে অন্তর্ভুক্ত' : 'Include in Sitemap'}</span>
                    </label>
                  </div>
                </div>

                {liveAnalysis ? (
                  <div className="border-t border-slate-100 pt-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <span className={`px-3 py-1 rounded-lg border text-sm font-bold tabular-nums ${scoreTone(liveAnalysis.overallScore)}`}>
                        Score: {liveAnalysis.overallScore}/100
                      </span>
                      <span className="text-xs text-slate-600">
                        Meta {liveAnalysis.metadataScore} · Content {liveAnalysis.contentScore} · Tech {liveAnalysis.technicalScore} · Image {liveAnalysis.imageScore}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {liveAnalysis.findings.map((f, i) => (
                        <div key={i} className="text-xs flex items-start gap-2">
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase shrink-0 ${severityBadge(f.severity)}`}>
                            {f.severity}
                          </span>
                          <span className="text-slate-700">{isBn ? f.messageBn : f.messageEn}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* ========== TAB 4: SITEMAPS & ROBOTS.TXT ========== */}
      {activeTab === 'technical' ? (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-[#142B4A]">
              {isBn ? 'এক্সএমএল সাইটম্যাপ প্রিভিউ' : 'XML Sitemap Preview'}
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(['index', 'pages', 'categories', 'products'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSitemapKind(k)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    sitemapKind === k ? 'bg-[#142B4A] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {k === 'index' ? 'sitemap.xml' : `sitemap-${k}.xml`}
                </button>
              ))}
            </div>
            <pre className="bg-slate-900 text-slate-100 p-3 rounded-lg text-[11px] overflow-x-auto max-h-96 font-mono">
              {sitemapXml}
            </pre>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-[#142B4A]">
              {isBn ? 'Robots.txt ব্যবস্থাপনা' : 'Robots.txt Management'}
            </h2>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {isBn ? 'অতিরিক্ত অনুমোদিত নির্দেশনা' : 'Additional Approved Directives'}
              </span>
              <textarea
                rows={4}
                value={settings.seo_robots_custom ?? ''}
                onChange={(e) => setSettings((prev) => ({ ...prev, seo_robots_custom: e.target.value }))}
                placeholder="Crawl-delay: 2"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmCrawlBlock}
                onChange={(e) => setConfirmCrawlBlock(e.target.checked)}
              />
              <span>
                {isBn
                  ? 'সম্পূর্ণ সাইট ব্লক (Disallow: /) হলে আমি তা নিশ্চিত করছি'
                  : 'Confirm if adding a global Disallow: / directive'}
              </span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleSaveSettings({ seo_robots_custom: settings.seo_robots_custom ?? '' })}
                className="px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                {isBn ? 'সংরক্ষণ করুন' : 'Save Directives'}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSettings({ seo_robots_custom: '' })}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                {isBn ? 'ডিফল্টে ফিরুন' : 'Restore Default'}
              </button>
            </div>
            <pre className="bg-slate-900 text-slate-100 p-3 rounded-lg text-[11px] overflow-x-auto max-h-64 font-mono">
              {robotsPreview}
            </pre>
          </div>
        </div>
      ) : null}

      {/* ========== TAB 5: REDIRECTS & 404 MONITOR ========== */}
      {activeTab === 'redirects' ? (
        <div className="space-y-6">
          <form onSubmit={handleCreateRedirect} className="bg-white border border-slate-200 rounded-xl p-5 grid md:grid-cols-12 gap-3 items-end">
            <label className="md:col-span-4 space-y-1">
              <span className="text-xs font-semibold text-slate-700">{isBn ? 'পুরানো পাথ' : 'Source Path'}</span>
              <input
                required
                value={newRedirect.sourcePath}
                onChange={(e) => setNewRedirect((prev) => ({ ...prev, sourcePath: e.target.value }))}
                placeholder="/old-page"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="md:col-span-4 space-y-1">
              <span className="text-xs font-semibold text-slate-700">{isBn ? 'গন্তব্য পাথ' : 'Destination Path'}</span>
              <input
                required
                value={newRedirect.destinationPath}
                onChange={(e) => setNewRedirect((prev) => ({ ...prev, destinationPath: e.target.value }))}
                placeholder="/new-page"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="md:col-span-2 space-y-1">
              <span className="text-xs font-semibold text-slate-700">{isBn ? 'কোড' : 'Status'}</span>
              <select
                value={newRedirect.statusCode}
                onChange={(e) =>
                  setNewRedirect((prev) => ({ ...prev, statusCode: Number(e.target.value) === 302 ? 302 : 301 }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              >
                <option value={301}>301</option>
                <option value={302}>302</option>
              </select>
            </label>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full px-3 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'যুক্ত করুন' : 'Add Redirect'}
              </button>
            </div>
          </form>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-[#142B4A]">
                {isBn ? 'সক্রিয় রিডাইরেক্ট' : 'Redirect Rules'} ({redirects.length})
              </h2>
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {redirects.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">No redirects configured yet.</p>
                ) : (
                  redirects.map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-[#142B4A] truncate">
                          {r.sourcePath} → {r.destinationPath}
                        </div>
                        <div className="text-slate-500">
                          {r.statusCode} · {r.sourceOrigin} · {r.hitCount} hits
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await seoApi.deleteRedirect(r.id);
                          setRedirects((await seoApi.listRedirects()).items);
                        }}
                        className="p-1.5 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="Delete redirect"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-[#142B4A]">
                {isBn ? 'পাবলিক ৪০৪ মনিটর' : '404 Error Monitor'} ({logs404.length})
              </h2>
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {logs404.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">No 404 errors logged yet.</p>
                ) : (
                  logs404.map((log) => (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-[#142B4A] truncate">{log.requestPath}</div>
                        <div className="text-slate-500">
                          {log.hitCount} hits · {log.status}
                        </div>
                      </div>
                      {log.status === 'open' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setNewRedirect({
                              sourcePath: log.requestPath,
                              destinationPath: '/',
                              statusCode: 301,
                              reason: 'Resolved from 404 monitor',
                              resolve404Id: log.id,
                            })
                          }
                          className="px-2 py-1 rounded bg-[#F28C28] text-white font-semibold shrink-0 cursor-pointer"
                        >
                          {isBn ? 'রিডাইরেক্ট' : 'Redirect'}
                        </button>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ========== TAB 6: IMAGE SEO ========== */}
      {activeTab === 'images' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-[#142B4A]">
            {isBn ? 'পণ্যের ছবির Alt টেক্সট ব্যবস্থাপনা' : 'Product Image Alt Text Manager'}
          </h2>
          {images.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              {isBn ? 'কোনো পণ্যের ছবি পাওয়া যায়নি।' : 'No product images found in database.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {images.map((img) => {
                const d = imgDrafts[img.id] ?? { en: img.altTextEn, bn: img.altTextBn };
                return (
                  <div key={img.id} className="py-3 grid md:grid-cols-12 gap-3 items-center">
                    <div className="md:col-span-3 flex items-center gap-3 min-w-0">
                      <div className="text-xs font-semibold text-[#142B4A] truncate">{img.productName}</div>
                    </div>
                    <input
                      value={d.en}
                      onChange={(e) =>
                        setImgDrafts((prev) => ({ ...prev, [img.id]: { ...d, en: e.target.value } }))
                      }
                      placeholder="English alt text"
                      className="md:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                    <input
                      value={d.bn}
                      onChange={(e) =>
                        setImgDrafts((prev) => ({ ...prev, [img.id]: { ...d, bn: e.target.value } }))
                      }
                      placeholder="বাংলা alt টেক্সট"
                      className="md:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await seoApi.updateProductImageAlt(img.id, d.en, d.bn);
                        setBanner({ kind: 'ok', text: isBn ? 'alt টেক্সট সংরক্ষিত।' : 'Image alt text saved.' });
                      }}
                      className="md:col-span-2 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                    >
                      {isBn ? 'সংরক্ষণ' : 'Save'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* ========== TAB 7: AUDIT & ISSUES ========== */}
      {activeTab === 'audit' ? (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#142B4A]">
                {isBn ? 'টেকনিক্যাল এসইও অডিট ও সমস্যা তালিকা' : 'Technical SEO Audit'}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {isBn
                  ? 'পাবলিক পেজ, সক্রিয় পণ্য, ক্যানোনিকাল, hreflang ও রিডাইরেক্ট চেইন পরীক্ষা করে ডাটাবেজে সংরক্ষণ করে।'
                  : 'Inspects public pages, active products, canonicals, hreflang, schema, and redirect loops.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRunAudit()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F28C28] text-white text-sm font-semibold cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isBn ? 'নতুন অডিট চালান' : 'Run Live Audit'}</span>
            </button>
          </div>

          {audit ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-center">
                {[
                  ['Overall', audit.overallScore],
                  ['Metadata', audit.metadataScore],
                  ['Content', audit.contentScore],
                  ['Technical', audit.technicalScore],
                  ['Image', audit.imageScore],
                  ['Schema', audit.schemaScore],
                ].map(([label, score]) => (
                  <div key={String(label)} className={`p-3 rounded-xl border ${scoreTone(Number(score))}`}>
                    <div className="text-xl font-bold tabular-nums">{score}</div>
                    <div className="text-[11px] font-semibold">{label}</div>
                  </div>
                ))}
              </div>
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {(audit.findings ?? []).map((f, idx) => (
                  <div key={idx} className="p-3.5 flex items-start gap-3 text-xs">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase shrink-0 ${severityBadge(f.severity)}`}>
                      {f.severity}
                    </span>
                    <div className="space-y-0.5">
                      <div className="font-semibold text-[#142B4A]">
                        {isBn ? f.messageBn : f.messageEn}
                      </div>
                      {f.urlPath ? <div className="font-mono text-[11px] text-slate-500">{f.urlPath}</div> : null}
                      {(isBn ? f.recommendationBn : f.recommendationEn) ? (
                        <div className="text-slate-600">{isBn ? f.recommendationBn : f.recommendationEn}</div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ========== TAB 8: INTEGRATIONS ========== */}
      {activeTab === 'integrations' ? (
        <div className="grid md:grid-cols-3 gap-4">
          {integrations.map((it) => {
            const d = intDrafts[it.providerKey] ?? { isEnabled: it.isEnabled, id: it.publicIdentifier ?? '' };
            const badge = integrationLabel(it.connectionStatus, isBn);
            const title =
              it.providerKey === 'google_search_console'
                ? 'Google Search Console'
                : it.providerKey === 'bing_webmaster'
                  ? 'Bing Webmaster Tools'
                  : 'Google Analytics 4';
            return (
              <div key={it.providerKey} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#142B4A]">{title}</h3>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                    {badge.text}
                  </span>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">
                    {it.providerKey === 'google_analytics_4'
                      ? 'Measurement ID (G-XXXXXXXXXX)'
                      : 'Meta Verification Token Content'}
                  </span>
                  <input
                    value={d.id}
                    onChange={(e) =>
                      setIntDrafts((prev) => ({
                        ...prev,
                        [it.providerKey]: { ...d, id: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.isEnabled}
                    onChange={(e) =>
                      setIntDrafts((prev) => ({
                        ...prev,
                        [it.providerKey]: { ...d, isEnabled: e.target.checked },
                      }))
                    }
                  />
                  <span>{isBn ? 'সক্রিয় রাখুন' : 'Enable Tag'}</span>
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const updated = await seoApi.updateIntegration(it.providerKey, d.isEnabled, d.id);
                      setIntegrations(updated.items);
                      setBanner({
                        kind: 'ok',
                        text: isBn ? `${title} সংরক্ষিত হয়েছে।` : `${title} configuration saved.`,
                      });
                    } catch (err) {
                      showError(err);
                    }
                  }}
                  className="w-full py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'সংরক্ষণ করুন' : 'Save'}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* ========== TAB 9: BULK, IMPORT/EXPORT & HISTORY ========== */}
      {activeTab === 'tools' ? (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Export & Import */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-[#142B4A]">
                {isBn ? 'এক্সপোর্ট ও ইম্পোর্ট' : 'Export & Import'}
              </h2>
              <div className="flex flex-wrap gap-2">
                {(['json', 'csv', 'xlsx'] as const).map((fmt) => (
                  <a
                    key={fmt}
                    href={`/api/v1/admin/seo/export?format=${fmt}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#142B4A] hover:bg-slate-100"
                  >
                    <Download className="w-3.5 h-3.5 text-[#F28C28]" />
                    <span>Export {fmt.toUpperCase()}</span>
                  </a>
                ))}
              </div>
              <textarea
                rows={5}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='{"metadata":[{"entityType":"page","entityKey":"about","locale":"en","seoTitle":"About ColorLab Printers"}]}'
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleImport(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'ড্রাই-রান যাচাই' : 'Dry-Run Validate'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleImport(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#F28C28]" />
                  <span>{isBn ? 'ইম্পোর্ট করুন' : 'Apply Import'}</span>
                </button>
              </div>
              {importPreview ? (
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                  <div>
                    Valid: {importPreview.validCount ?? 0} · Errors: {importPreview.errorCount}
                  </div>
                  {importPreview.errors.map((e, i) => (
                    <div key={i} className="text-rose-700">{e}</div>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Bulk Robots Editor */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-[#142B4A]">
                {isBn ? 'বাল্ক রোবটস এডিটর' : 'Bulk Robots Editor'}
              </h2>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg px-2">
                {pages.map((p) => {
                  const key = `${p.entityType}:${p.entityKey}`;
                  return (
                    <label key={key} className="py-1.5 flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(bulkSelection[key])}
                        onChange={(e) =>
                          setBulkSelection((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                      />
                      <span className="font-mono">{p.path}</span>
                    </label>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={bulkActionRobots}
                  onChange={(e) => setBulkActionRobots(e.target.value as 'index' | 'noindex')}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                >
                  <option value="index">index</option>
                  <option value="noindex">noindex</option>
                </select>
                {bulkActionRobots === 'noindex' ? (
                  <label className="inline-flex items-center gap-1.5 text-xs text-rose-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmMassNoindex}
                      onChange={(e) => setConfirmMassNoindex(e.target.checked)}
                    />
                    <span>{isBn ? 'বাল্ক noindex নিশ্চিত' : 'Confirm mass noindex'}</span>
                  </label>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleBulkApply()}
                  className="px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'প্রয়োগ করুন' : 'Apply Selected'}
                </button>
              </div>
            </div>
          </div>

          {/* History */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[#142B4A]">
              {isBn ? 'এসইও পরিবর্তনের ইতিহাস' : 'Change History'}
            </h2>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {history.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">No SEO changes recorded yet.</p>
              ) : (
                history.map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#142B4A]">
                        {h.entityType}:{h.entityKey}
                      </span>{' '}
                      <span className="text-slate-500">({h.fieldName})</span>
                      <div className="text-[11px] text-slate-500 truncate">
                        {h.actorName || 'System'} · {new Date(h.createdAt).toLocaleString()}
                      </div>
                    </div>
                    {h.entityType === 'setting' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await seoApi.restoreHistory(h.id);
                          setBanner({ kind: 'ok', text: 'Setting restored.' });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
