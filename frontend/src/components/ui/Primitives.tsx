import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Database, Info, PackageSearch, X } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-[#F28C28] hover:bg-[#D97714] text-white shadow-xs',
  secondary: 'bg-[#142B4A] hover:bg-[#0F213A] text-white shadow-xs',
  outline: 'bg-white border border-slate-300 hover:border-[#142B4A] text-[#142B4A]',
  ghost: 'bg-transparent hover:bg-slate-100 text-[#142B4A]',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 py-2 text-xs',
  md: 'min-h-[44px] px-5 py-2.5 text-sm',
  lg: 'min-h-[48px] px-6 py-3 text-sm sm:text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...rest}
    />
  );
}

export function SkeletonBox({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`} aria-hidden="true" />;
}

export function ProductCardSkeleton() {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <SkeletonBox className="w-full aspect-[4/3] rounded-none" />
      <div className="p-5 space-y-3">
        <SkeletonBox className="w-28 h-3" />
        <SkeletonBox className="w-3/4 h-5" />
        <SkeletonBox className="w-full h-4" />
        <div className="flex justify-between items-center pt-3 border-t border-slate-100">
          <SkeletonBox className="w-20 h-4" />
          <SkeletonBox className="w-24 h-10" />
        </div>
      </div>
    </div>
  );
}

export function StateNotice({
  tone = 'info',
  title,
  message,
  action,
}: {
  tone?: 'info' | 'empty' | 'error' | 'database' | 'success' | 'warning';
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'success'
        ? CheckCircle2
        : tone === 'warning'
          ? AlertTriangle
          : tone === 'empty'
            ? PackageSearch
            : tone === 'database'
              ? Database
              : Info;

  const toneClasses =
    tone === 'error'
      ? 'border-red-200 bg-red-50/70 text-red-900'
      : tone === 'success'
        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
        : tone === 'warning'
          ? 'border-amber-200 bg-amber-50/70 text-amber-900'
          : 'border-slate-200 bg-white text-[#142B4A]';

  const iconClasses =
    tone === 'error'
      ? 'bg-red-100 text-red-700'
      : tone === 'success'
        ? 'bg-emerald-100 text-emerald-700'
        : tone === 'warning'
          ? 'bg-amber-100 text-amber-700'
          : 'bg-[#FFF4E8] text-[#D97714]';

  return (
    <div className={`rounded-xl border p-6 sm:p-8 flex flex-col sm:flex-row items-start gap-4 ${toneClasses}`}>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconClasses}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 space-y-1.5">
        <h3 className="font-bold text-base">{title}</h3>
        {message && <p className="text-sm text-slate-600 leading-relaxed">{message}</p>}
        {action && <div className="pt-2">{action}</div>}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  side = 'right',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'left' | 'right';
  children: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#0F213A]/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col ${
          side === 'right' ? 'ml-auto' : 'mr-auto'
        }`}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-base text-[#142B4A]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#142B4A] hover:bg-slate-100 cursor-pointer"
            aria-label="Close panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
