import { useState } from 'react';
import { Calculator, Layers, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../../app/AuthContext';
import { useLanguage } from '../../../app/LanguageContext';
import { calculateInternalPrice } from '../../../services/pricingApi';
import type {
  InternalPriceCalculationResult,
  LengthUnit,
  PricingOverviewPayload,
} from '../../../types/pricing';

interface InternalCalculatorPanelProps {
  overview: PricingOverviewPayload;
  products: { id: number; sku: string; slug: string; nameEn: string; nameBn: string }[];
}

export function InternalCalculatorPanel({ overview, products }: InternalCalculatorPanelProps) {
  const { language } = useLanguage();
  const { hasAnyPermission } = useAuth();
  const canViewCosts = hasAnyPermission('pricing.view_costs', 'pricing.manage');
  const canViewMargins = hasAnyPermission('pricing.view_margins', 'pricing.manage');
  const canOverride = hasAnyPermission('pricing.override_price', 'pricing.manage');

  const [productId, setProductId] = useState<string>(products[0]?.id ? String(products[0].id) : '');
  const [quantity, setQuantity] = useState<string>('500');
  const [width, setWidth] = useState<string>('3.5');
  const [height, setHeight] = useState<string>('2.0');
  const [dimensionUnit, setDimensionUnit] = useState<LengthUnit>('in');
  const [pageCount, setPageCount] = useState<string>('');
  const [paperTypeId, setPaperTypeId] = useState<string>(
    overview.paperTypes[0]?.id ? String(overview.paperTypes[0].id) : '',
  );
  const [gsm, setGsm] = useState<string>('300');
  const [machineId, setMachineId] = useState<string>('');
  const [sideMode, setSideMode] = useState<'single_side' | 'double_side'>('double_side');
  const [colorMode, setColorMode] = useState<
    'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk'
  >('full_color_cmyk');
  const [finishingIds, setFinishingIds] = useState<number[]>([]);
  const [isUrgent, setIsUrgent] = useState(false);
  const [includeDesignService, setIncludeDesignService] = useState(false);
  const [manualOverride, setManualOverride] = useState<string>('');
  const [saveSnapshot, setSaveSnapshot] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InternalPriceCalculationResult | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId) {
      setError(
        language === 'bn'
          ? 'ক্যালকুলেশন চালাতে অনুগ্রহ করে একটি পণ্য নির্বাচন করুন।'
          : 'Please select an active catalog product to simulate.',
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await calculateInternalPrice({
        productId: Number(productId),
        quantity: Math.max(1, Number(quantity) || 1),
        width: width ? Number(width) : null,
        height: height ? Number(height) : null,
        dimensionUnit,
        pageCount: pageCount ? Number(pageCount) : null,
        paperTypeId: paperTypeId ? Number(paperTypeId) : null,
        gsm: gsm ? Number(gsm) : null,
        machineId: machineId ? Number(machineId) : null,
        sideMode,
        colorMode,
        finishingOptionIds: finishingIds,
        isUrgent,
        includeDesignService,
        manualPriceOverrideTotal:
          canOverride && manualOverride.trim() !== '' ? Number(manualOverride) : null,
        saveSnapshot,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => void handleRun(e)}
        className="xl:col-span-6 bg-white rounded-xl border border-slate-200 p-5 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Calculator className="w-5 h-5 text-[#F28C28]" />
          <h3 className="font-bold text-[#142B4A]">
            {language === 'bn' ? 'অভ্যন্তরীণ উৎপাদন ও মূল্য ক্যালকুলেটর' : 'Internal Cost & Margin Simulator'}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'পণ্য নির্বাচন' : 'Target Product'}
            </label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {products.length === 0 ? (
                <option value="">
                  {language === 'bn' ? 'কোনো পণ্য পাওয়া যায়নি' : 'No catalog products created yet'}
                </option>
              ) : (
                products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {language === 'bn' ? p.nameBn : p.nameEn}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'পরিমাণ' : 'Quantity'}
            </label>
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'মাপ ইউনিট' : 'Dimension Unit'}
            </label>
            <select
              value={dimensionUnit}
              onChange={(e) => setDimensionUnit(e.target.value as LengthUnit)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="in">Inches (in)</option>
              <option value="mm">Millimeters (mm)</option>
              <option value="cm">Centimeters (cm)</option>
              <option value="ft">Feet (ft)</option>
              <option value="m">Meters (m)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'প্রস্থ' : 'Width'}
            </label>
            <input
              type="number"
              step="any"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'উচ্চতা' : 'Height'}
            </label>
            <input
              type="number"
              step="any"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'কাগজের ধরন' : 'Paper / Material Stock'}
            </label>
            <select
              value={paperTypeId}
              onChange={(e) => setPaperTypeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">—</option>
              {overview.paperTypes.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {language === 'bn' ? pt.nameBn : pt.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GSM</label>
            <input
              type="number"
              value={gsm}
              onChange={(e) => setGsm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'প্রিন্টের পাশ' : 'Printing Side'}
            </label>
            <select
              value={sideMode}
              onChange={(e) => setSideMode(e.target.value as 'single_side' | 'double_side')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="single_side">Single Side</option>
              <option value="double_side">Double Side</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'কালার মোড' : 'Color Mode'}
            </label>
            <select
              value={colorMode}
              onChange={(e) =>
                setColorMode(
                  e.target.value as 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk',
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="full_color_cmyk">Full Color CMYK</option>
              <option value="two_color">2-Color</option>
              <option value="single_color">1-Color</option>
              <option value="black_white">Black & White</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'পৃষ্ঠা সংখ্যা (ঐচ্ছিক)' : 'Page Count (Books/Catalogs)'}
            </label>
            <input
              type="number"
              value={pageCount}
              onChange={(e) => setPageCount(e.target.value)}
              placeholder="e.g. 16"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {language === 'bn' ? 'প্রিন্টিং মেশিন' : 'Press Machine Override'}
            </label>
            <select
              value={machineId}
              onChange={(e) => setMachineId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Rule Default</option>
              {overview.machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.printingTechnology})
                </option>
              ))}
            </select>
          </div>

          {canOverride && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {language === 'bn' ? 'অ্যাডমিন মূল্য সমন্বয় (BDT)' : 'Manual Price Override (৳)'}
              </label>
              <input
                type="number"
                step="0.01"
                value={manualOverride}
                onChange={(e) => setManualOverride(e.target.value)}
                placeholder="Optional override"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-600">
            {language === 'bn' ? 'ফিনিশিং অপশন' : 'Finishing Operations'}
          </div>
          <div className="flex flex-wrap gap-2">
            {overview.finishingOptions.map((opt) => {
              const checked = finishingIds.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className="inline-flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 rounded px-2.5 py-1 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      setFinishingIds((prev) =>
                        e.target.checked ? [...prev, opt.id] : prev.filter((x) => x !== opt.id),
                      );
                    }}
                  />
                  <span>{language === 'bn' ? opt.nameBn : opt.nameEn}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-[#142B4A]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isUrgent}
              onChange={(e) => setIsUrgent(e.target.checked)}
            />
            <span>{language === 'bn' ? 'জরুরি প্রোডাকশন' : 'Urgent Turnaround'}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDesignService}
              onChange={(e) => setIncludeDesignService(e.target.checked)}
            />
            <span>{language === 'bn' ? 'ডিজাইন সেবা যুক্ত' : 'Include Design Service'}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={saveSnapshot}
              onChange={(e) => setSaveSnapshot(e.target.checked)}
            />
            <span>{language === 'bn' ? 'স্ন্যাপশট সংরক্ষণ করুন' : 'Persist Snapshot'}</span>
          </label>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading
            ? language === 'bn'
              ? 'হিসাব চলছে...'
              : 'Calculating...'
            : language === 'bn'
              ? 'উৎপাদন খরচ ও বিক্রয়মূল্য হিসাব করুন'
              : 'Calculate Cost & Selling Breakdown'}
        </button>
      </form>

      <div className="xl:col-span-6 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#F28C28]" />
            <h3 className="font-bold text-[#142B4A]">
              {language === 'bn' ? 'হিসাবকৃত বিশ্লেষণ' : 'Simulation Result'}
            </h3>
          </div>
          {result && (
            <span className="text-xs font-mono uppercase px-2 py-1 rounded bg-slate-100 text-[#142B4A]">
              {result.status}
            </span>
          )}
        </div>

        {!result ? (
          <p className="text-sm text-slate-500">
            {language === 'bn'
              ? 'স্পেসিফিকেশন নির্বাচন করে ফলাফল দেখুন। এই অংশে কেবল অনুমোদিত স্টাফ উৎপাদন খরচ ও মার্জিন দেখতে পারবেন।'
              : 'Run a simulation to inspect sheet imposition, material costs, margins, and final customer BDT totals.'}
          </p>
        ) : result.status !== 'calculated' ? (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 space-y-1">
            <div className="font-bold">{result.reasonCode}</div>
            <p>{language === 'bn' ? result.reasonMessageBn : result.reasonMessageEn}</p>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            {result.belowCostWarning && (
              <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700 font-semibold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Below-cost selling warning: Selling total is lower than total production cost.</span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3">
                <div className="text-slate-500">Unit Price</div>
                <div className="text-base font-bold text-[#142B4A] tabular-nums">
                  ৳{result.unitPrice.toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3">
                <div className="text-slate-500">Subtotal (Pre-Tax)</div>
                <div className="text-base font-bold text-[#142B4A] tabular-nums">
                  ৳{result.subtotal.toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg bg-[#FFF4E8] border border-[#F28C28]/40 p-3">
                <div className="text-slate-600">Customer Total</div>
                <div className="text-base font-bold text-[#142B4A] tabular-nums">
                  ৳{result.estimatedTotal.toFixed(2)}
                </div>
              </div>
            </div>

            {result.internalCostBreakdown?.imposition && (
              <div className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                <div className="font-bold text-[#142B4A]">Sheet Imposition Layout</div>
                <div className="text-slate-600 tabular-nums">
                  {result.internalCostBreakdown.imposition.productsPerSheet} ups ({result.internalCostBreakdown.imposition.orientation}) ·{' '}
                  {result.internalCostBreakdown.imposition.netSheetsRequired} net +{' '}
                  {result.internalCostBreakdown.imposition.wastageSheets} wastage ={' '}
                  <strong>{result.internalCostBreakdown.imposition.totalPhysicalSheets} physical sheets</strong>
                </div>
              </div>
            )}

            {canViewCosts && result.internalCostBreakdown && (
              <div className="rounded-lg border border-slate-200 p-3 text-xs space-y-2">
                <div className="font-bold text-[#142B4A]">Confidential Production Cost Breakdown</div>
                <div className="space-y-1">
                  {result.internalCostBreakdown.components.map((c) => (
                    <div key={c.key} className="flex justify-between gap-2 text-slate-700">
                      <span>{language === 'bn' ? c.labelBn : c.labelEn}</span>
                      <span className="tabular-nums font-medium">৳{c.totalCost.toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="border-t border-slate-200 pt-1.5 flex justify-between font-bold text-[#142B4A]">
                    <span>Total Production Cost</span>
                    <span className="tabular-nums">
                      ৳{(result.internalCostBreakdown.totalProductionCost ?? 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {canViewMargins && result.internalCostBreakdown && (
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded bg-emerald-50 border border-emerald-200 p-2.5">
                  <div className="text-emerald-700">Net Profit</div>
                  <div className="font-bold text-emerald-900 tabular-nums">
                    ৳{(result.internalCostBreakdown.profitAmount ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="rounded bg-emerald-50 border border-emerald-200 p-2.5">
                  <div className="text-emerald-700">Effective Markup</div>
                  <div className="font-bold text-emerald-900 tabular-nums">
                    {(result.internalCostBreakdown.markupPercentEffective ?? 0).toFixed(2)}%
                  </div>
                </div>
                <div className="rounded bg-emerald-50 border border-emerald-200 p-2.5">
                  <div className="text-emerald-700">Gross Margin</div>
                  <div className="font-bold text-emerald-900 tabular-nums">
                    {(result.internalCostBreakdown.grossMarginPercentEffective ?? 0).toFixed(2)}%
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
