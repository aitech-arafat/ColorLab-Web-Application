import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Table2, BarChart2, X } from 'lucide-react';

export function formatBdt(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return `৳${Number(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function KpiMetricCard({
  label,
  value,
  sublabel,
  deltaPercent,
  icon: Icon,
  onClick,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  deltaPercent?: number | null;
  icon?: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
}) {
  const positive = deltaPercent !== null && deltaPercent !== undefined && deltaPercent >= 0;
  const Wrapper: React.ElementType = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button', onClick } : {})}
      className={`bg-white rounded-xl border border-slate-200 p-4 text-left flex flex-col justify-between gap-2 ${
        onClick ? 'hover:border-[#F28C28] transition-colors cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {Icon ? <Icon className="w-4 h-4 text-slate-400 shrink-0" /> : null}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold text-[#142B4A] tabular-nums tracking-tight">
          {value}
        </span>
        {deltaPercent !== null && deltaPercent !== undefined ? (
          <span
            className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${
              positive ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {positive ? (
              <ArrowUpRight className="w-3.5 h-3.5" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5" />
            )}
            {Math.abs(deltaPercent).toFixed(1)}%
          </span>
        ) : null}
      </div>
      {sublabel ? <span className="text-xs text-slate-500">{sublabel}</span> : null}
    </Wrapper>
  );
}

const TONE_MAP: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  in_progress: 'bg-sky-50 text-sky-700 border-sky-200',
  quoted: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  new: 'bg-amber-50 text-amber-700 border-amber-200',
  contacted: 'bg-sky-50 text-sky-700 border-sky-200',
  qualified: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  urgent: 'bg-rose-50 text-rose-700 border-rose-200',
  overdue: 'bg-rose-50 text-rose-700 border-rose-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  restricted: 'bg-amber-50 text-amber-700 border-amber-200',
  blocked: 'bg-rose-50 text-rose-700 border-rose-200',
  suspended: 'bg-rose-50 text-rose-700 border-rose-200',
  archived: 'bg-slate-100 text-slate-600 border-slate-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function ErpStatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = TONE_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize whitespace-nowrap ${tone}`}
    >
      {label || status.replace(/_/g, ' ')}
    </span>
  );
}

export function ErpEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-slate-50/70 border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-2">
      <div className="text-sm font-semibold text-[#142B4A]">{title}</div>
      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">{description}</p>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

export function ErpBarChart({
  title,
  subtitle,
  data,
  emptyLabel,
  color = '#142B4A',
}: {
  title: string;
  subtitle?: string;
  data: Array<{ label: string; value: number; secondaryLabel?: string }>;
  emptyLabel: string;
  color?: string;
}) {
  const [tableMode, setTableMode] = useState(false);
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <figure className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <figcaption className="text-sm font-bold text-[#142B4A]">{title}</figcaption>
          {subtitle ? <div className="text-xs text-slate-500">{subtitle}</div> : null}
        </div>
        {data.length > 0 ? (
          <button
            type="button"
            onClick={() => setTableMode((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            aria-label={tableMode ? 'Show chart view' : 'Show accessible table view'}
          >
            {tableMode ? <BarChart2 className="w-3.5 h-3.5" /> : <Table2 className="w-3.5 h-3.5" />}
            <span>{tableMode ? 'Chart' : 'Table'}</span>
          </button>
        ) : null}
      </div>

      {data.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500">{emptyLabel}</div>
      ) : tableMode ? (
        <div className="overflow-x-auto max-h-56">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="text-left py-1.5 font-medium">Period / Label</th>
                <th className="text-right py-1.5 font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.label} className="border-b border-slate-100">
                  <td className="py-1.5 text-slate-700">{row.label}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums text-[#142B4A]">
                    {row.secondaryLabel || row.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${Math.max(360, data.length * 36)} 150`}
            className="w-full h-44"
            role="img"
            aria-label={title}
          >
            <line x1="0" y1="122" x2={Math.max(360, data.length * 36)} y2="122" stroke="#E2E8F0" strokeWidth="1" />
            {data.map((d, idx) => {
              const barW = Math.min(26, Math.max(12, Math.floor(280 / Math.max(1, data.length))));
              const gap = Math.max(24, Math.floor(Math.max(340, data.length * 34) / data.length));
              const x = idx * gap + 8;
              const h = Math.round((d.value / maxVal) * 96);
              const y = 122 - h;
              return (
                <g key={d.label}>
                  <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx="3" fill={color} opacity="0.9">
                    <title>{`${d.label}: ${d.secondaryLabel || d.value}`}</title>
                  </rect>
                  <text
                    x={x + barW / 2}
                    y="138"
                    textAnchor="middle"
                    fontSize="9"
                    fill="#64748B"
                  >
                    {d.label.slice(-5)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </figure>
  );
}

export function ErpModal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`bg-white rounded-2xl border border-slate-200 shadow-xl w-full ${maxWidth} max-h-[90vh] flex flex-col`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-[#142B4A]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
