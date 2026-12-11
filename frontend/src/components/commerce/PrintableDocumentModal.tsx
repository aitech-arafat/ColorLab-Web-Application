import { useRef } from 'react';
import { Printer, X } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';

interface PrintableDocumentModalProps {
  open: boolean;
  title: string;
  htmlContent: string | null;
  loading?: boolean;
  onClose: () => void;
}

export function PrintableDocumentModal({
  open,
  title,
  htmlContent,
  loading,
  onClose,
}: PrintableDocumentModalProps) {
  const { language } = useLanguage();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  if (!open) return null;

  const handlePrint = () => {
    try {
      iframeRef.current?.contentWindow?.focus();
      iframeRef.current?.contentWindow?.print();
    } catch {
      // Fallback handled cleanly by browser print
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl h-[86vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-[#F7F8FA]">
          <h3 className="font-bold text-sm sm:text-base text-[#142B4A] truncate">{title}</h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !htmlContent}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>{language === 'bn' ? 'প্রিন্ট / PDF সংরক্ষণ' : 'Print / Save PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 p-3 overflow-hidden">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-600">
              {language === 'bn' ? 'ডকুমেন্ট প্রস্তুত হচ্ছে...' : 'Preparing printable document...'}
            </div>
          ) : htmlContent ? (
            <iframe
              ref={iframeRef}
              title={title}
              srcDoc={htmlContent}
              className="w-full h-full bg-white rounded-lg border border-slate-200"
            />
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-red-700">
              {language === 'bn' ? 'ডকুমেন্ট লোড করা যায়নি।' : 'Could not load document.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
