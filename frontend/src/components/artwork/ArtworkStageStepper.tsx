import { AlertTriangle, Check, Lock } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ARTWORK_STAGE_KEYS, type ArtworkStageKey } from '../../types/artwork';

const STAGE_LABELS: Record<ArtworkStageKey, { en: string; bn: string }> = {
  customer_upload: { en: 'Upload / Brief', bn: 'আপলোড / ব্রিফ' },
  designer_review: { en: 'Prepress Review', bn: 'প্রি-প্রেস রিভিউ' },
  design_revision: { en: 'Revision', bn: 'সংশোধন' },
  customer_preview: { en: 'Proof Ready', bn: 'প্রুফ প্রস্তুত' },
  customer_approval: { en: 'Customer Approved', bn: 'গ্রাহক অনুমোদিত' },
  production_approval: { en: 'Production Ready', bn: 'প্রোডাকশনের জন্য প্রস্তুত' },
};

interface ArtworkStageStepperProps {
  currentStageKey: ArtworkStageKey;
  isOnHold?: boolean;
  isProductionReady?: boolean;
}

export function ArtworkStageStepper({
  currentStageKey,
  isOnHold,
  isProductionReady,
}: ArtworkStageStepperProps) {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const currentIdx = ARTWORK_STAGE_KEYS.indexOf(currentStageKey);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-bold text-[#142B4A]">
          {isBn ? 'আর্টওয়ার্ক ওয়ার্কফ্লো ধাপ (৬ ধাপ)' : '6-Stage Commercial Artwork Pipeline'}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isOnHold && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-800 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              {isBn ? 'হোল্ড অবস্থায় আছে' : 'On Hold'}
            </span>
          )}
          {isProductionReady && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
              <Lock className="w-3.5 h-3.5" />
              {isBn ? 'প্রোডাকশন রিলিজড' : 'Production Released'}
            </span>
          )}
        </div>
      </div>

      <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {ARTWORK_STAGE_KEYS.map((stage, idx) => {
          const isCompleted = idx < currentIdx || (stage === 'production_approval' && isProductionReady);
          const isCurrent = stage === currentStageKey;
          const label = STAGE_LABELS[stage];
          return (
            <li
              key={stage}
              className={`rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                isCurrent
                  ? 'bg-[#FFF4E8] border-[#F28C28] text-[#142B4A] font-bold'
                  : isCompleted
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <span className="font-mono text-[10px] opacity-75">0{idx + 1}</span>
                {isCompleted ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : isCurrent ? (
                  <span className="w-2 h-2 rounded-full bg-[#F28C28]" />
                ) : null}
              </div>
              <div className="leading-tight truncate">{isBn ? label.bn : label.en}</div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
