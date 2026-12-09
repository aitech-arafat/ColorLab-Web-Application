import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useLanguage } from '../app/LanguageContext';

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  showStrength?: boolean;
  required?: boolean;
}

export function evaluatePasswordChecks(password: string) {
  return {
    minLength: password.length >= 8,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete = 'current-password',
  showStrength = false,
  required = true,
}: PasswordFieldProps) {
  const { language } = useLanguage();
  const [visible, setVisible] = useState(false);

  const checks = evaluatePasswordChecks(value);
  const score = Object.values(checks).filter(Boolean).length;

  const strengthLabel =
    score <= 2
      ? language === 'en'
        ? 'Weak'
        : 'দুর্বল'
      : score <= 4
        ? language === 'en'
          ? 'Moderate'
          : 'মাঝারি'
        : language === 'en'
          ? 'Strong'
          : 'শক্তিশালী';

  const barColor =
    score <= 2 ? 'bg-red-600' : score <= 4 ? 'bg-[#F28C28]' : 'bg-emerald-600';

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-[#142B4A]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-11 text-sm text-[#142B4A] focus:border-[#142B4A] focus:outline-none focus:ring-2 focus:ring-[#142B4A]/15"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-slate-500 hover:text-[#142B4A] cursor-pointer"
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {showStrength && value.length > 0 && (
        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>{language === 'en' ? 'Password strength' : 'পাসওয়ার্ডের শক্তি'}</span>
            <span className="font-semibold text-[#142B4A]">{strengthLabel}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${barColor}`}
              style={{ width: `${(score / 5) * 100}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
            <span className={checks.minLength ? 'text-emerald-700 font-medium' : ''}>
              {language === 'en' ? '8+ characters' : '৮+ অক্ষর'}
            </span>
            <span className={checks.uppercase ? 'text-emerald-700 font-medium' : ''}>
              {language === 'en' ? 'Uppercase letter' : 'বড় হাতের অক্ষর'}
            </span>
            <span className={checks.lowercase ? 'text-emerald-700 font-medium' : ''}>
              {language === 'en' ? 'Lowercase letter' : 'ছোট হাতের অক্ষর'}
            </span>
            <span className={checks.number ? 'text-emerald-700 font-medium' : ''}>
              {language === 'en' ? 'Number' : 'সংখ্যা'}
            </span>
            <span className={checks.special ? 'text-emerald-700 font-medium' : ''}>
              {language === 'en' ? 'Special symbol' : 'বিশেষ চিহ্ন'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
