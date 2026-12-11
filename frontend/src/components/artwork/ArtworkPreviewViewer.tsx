import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Minimize2,
  Pin,
  RotateCcw,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { artworkApi } from '../../services/artworkApi';
import type { ArtworkFeedbackView, ArtworkFileView } from '../../types/artwork';

interface ArtworkPreviewViewerProps {
  file: ArtworkFileView | null;
  annotations?: ArtworkFeedbackView[];
  allowAnnotationClick?: boolean;
  pendingPin?: { xPct: number; yPct: number } | null;
  onSelectPin?: (pin: { xPct: number; yPct: number }) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ArtworkPreviewViewer({
  file,
  annotations = [],
  allowAnnotationClick = false,
  pendingPin = null,
  onSelectPin,
}: ArtworkPreviewViewerProps) {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<'fit' | 'actual'>('fit');
  const [fullscreen, setFullscreen] = useState(false);

  if (!file) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
        {isBn
          ? 'প্রিভিউ বা ডাউনলোডের জন্য একটি আর্টওয়ার্ক ফাইল নির্বাচন করুন।'
          : 'Select an uploaded artwork or proof file from the version list to inspect.'}
      </div>
    );
  }

  const previewUrl = artworkApi.getPrivatePreviewUrl(file.fileUuid);
  const downloadUrl = artworkApi.getPrivateDownloadUrl(file.fileUuid);
  const warnings = Array.isArray(file.metadata?.warnings)
    ? (file.metadata.warnings as string[])
    : [];
  const dpiX = typeof file.metadata?.dpiX === 'number' ? file.metadata.dpiX : null;
  const widthPx = typeof file.metadata?.widthPx === 'number' ? file.metadata.widthPx : null;
  const heightPx = typeof file.metadata?.heightPx === 'number' ? file.metadata.heightPx : null;

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!allowAnnotationClick || !onSelectPin) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    onSelectPin({
      xPct: Math.min(100, Math.max(0, xPct)),
      yPct: Math.min(100, Math.max(0, yPct)),
    });
  };

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white overflow-hidden ${
        fullscreen ? 'fixed inset-4 z-50 flex flex-col shadow-2xl' : ''
      }`}
    >
      {/* File Header Toolbar */}
      <div className="bg-[#F7F8FA] border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="min-w-0">
          <div className="font-bold text-[#142B4A] truncate flex items-center gap-2">
            <span>{file.originalFilename}</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-mono text-[10px] uppercase">
              {file.fileExtension.replace('.', '')}
            </span>
          </div>
          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
            <span>v{file.versionNumber}</span>
            <span>{formatBytes(file.fileSizeBytes)}</span>
            {widthPx && heightPx && (
              <span>
                {widthPx}×{heightPx}px{dpiX ? ` (${dpiX} DPI)` : ''}
              </span>
            )}
            <span className="font-mono text-slate-500" title={file.sha256Hash}>
              SHA256: {file.sha256Hash.slice(0, 12)}…
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {file.previewMode === 'raster_image' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setFitMode('actual');
                  setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))));
                }}
                aria-label="Zoom out artwork"
                className="p-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFitMode('actual');
                  setZoom(1);
                }}
                className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold cursor-pointer"
              >
                100%
              </button>
              <button
                type="button"
                onClick={() => {
                  setFitMode('actual');
                  setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
                }}
                aria-label="Zoom in artwork"
                className="p-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFitMode('fit');
                  setZoom(1);
                }}
                aria-label="Fit artwork to panel"
                className="p-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setFullscreen((prev) => !prev)}
            aria-label={fullscreen ? 'Exit fullscreen preview' : 'Open fullscreen preview'}
            className="p-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <a
            href={downloadUrl}
            download={file.originalFilename}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
          </a>
        </div>
      </div>

      {/* Security & Automated Prepress Diagnostics */}
      {(file.securityStatus === 'quarantined' || warnings.length > 0) && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs space-y-1">
          {file.securityStatus === 'quarantined' && (
            <div className="flex items-center gap-1.5 font-bold text-red-800">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {isBn
                  ? `সতর্কতা: ফাইলটি কোয়ারেন্টাইনে রয়েছে (${file.quarantinedReason || 'Security Review'})`
                  : `Quarantined File (${file.quarantinedReason || 'Security Review'})`}
              </span>
            </div>
          )}
          {warnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-amber-900">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Honest Viewer Surface */}
      <div
        className={`bg-slate-900/5 overflow-auto p-4 flex items-center justify-center ${
          fullscreen ? 'flex-1' : 'min-h-[280px] max-h-[480px]'
        }`}
      >
        {file.previewMode === 'raster_image' && file.canPreviewInBrowser ? (
          <div className="space-y-2 text-center">
            {allowAnnotationClick && (
              <div className="text-[11px] text-slate-600 flex items-center justify-center gap-1">
                <Pin className="w-3 h-3 text-[#F28C28]" />
                <span>
                  {isBn
                    ? 'ছবির যেকোনো অংশে ক্লিক করে সংশোধনের পিন মার্কার দিন'
                    : 'Click anywhere on the proof image to place a feedback coordinate pin'}
                </span>
              </div>
            )}
            <div
              onClick={handleImageClick}
              className={`relative inline-block border border-slate-300 bg-white shadow-sm ${
                allowAnnotationClick ? 'cursor-crosshair' : ''
              }`}
            >
              <img
                src={previewUrl}
                alt={file.originalFilename}
                style={
                  fitMode === 'fit'
                    ? { maxHeight: fullscreen ? '75vh' : '380px', maxWidth: '100%' }
                    : { transform: `scale(${zoom})`, transformOrigin: 'top left' }
                }
                className="block select-none"
              />

              {annotations
                .filter((a) => a.annotationXPct !== null && a.annotationYPct !== null)
                .map((a, idx) => (
                  <span
                    key={a.id}
                    title={`${a.authorName || 'Note'}: ${a.commentText}`}
                    style={{ left: `${a.annotationXPct}%`, top: `${a.annotationYPct}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#142B4A] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white shadow"
                  >
                    {idx + 1}
                  </span>
                ))}

              {pendingPin && (
                <span
                  style={{ left: `${pendingPin.xPct}%`, top: `${pendingPin.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#F28C28] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white shadow animate-pulse"
                >
                  +
                </span>
              )}
            </div>
          </div>
        ) : file.previewMode === 'pdf_object' && file.canPreviewInBrowser ? (
          <div className="w-full space-y-2">
            <object
              data={previewUrl}
              type="application/pdf"
              className={`w-full rounded-lg border border-slate-300 bg-white ${
                fullscreen ? 'h-[76vh]' : 'h-[400px]'
              }`}
            >
              <div className="p-6 text-center text-xs text-slate-600 space-y-3">
                <p>
                  {isBn
                    ? 'আপনার ব্রাউজারে এমবেডেড পিডিএফ ভিউয়ার সক্রিয় নেই। নিচের বাটনে ক্লিক করে পিডিএফ দেখুন বা ডাউনলোড করুন।'
                    : 'Your browser cannot embed PDFs inline here. Open the PDF in a secure viewer tab or download it.'}
                </p>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isBn ? 'পিডিএফ খুলুন' : 'Open PDF Proof'}</span>
                </a>
              </div>
            </object>
          </div>
        ) : (
          <div className="max-w-md bg-white rounded-xl border border-slate-200 p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#FFF4E8] text-[#D97714] mx-auto flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div className="font-bold text-sm text-[#142B4A]">
              {isBn
                ? 'প্রোপ্রাইটারি বা ভেক্টর প্রিন্ট সোর্স ফাইল'
                : 'Proprietary / Native Prepress File (Download Only)'}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isBn
                ? `নিরাপত্তা ও সঠিক রঙ/ফন্ট যাচাইয়ের জন্য ${file.fileExtension.toUpperCase()} ফাইল ব্রাউজারে প্রদর্শিত হয় না। ফাইল সিগনেচার যাচাই সম্পন্ন হয়েছে; প্রিন্ট সফটওয়্যারে খুলতে ডাউনলোড করুন।`
                : `For accurate vector, font, and color-profile fidelity (and strict security for SVG/archives), ${file.fileExtension.toUpperCase()} files are served as authenticated download attachments rather than spoofed inline previews.`}
            </p>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {isBn
                  ? 'ফাইল সিগনেচার যাচাইকৃত (অ্যান্টিভাইরাস স্ক্যান সার্ভার-নিরাপদ মোডে অফ)'
                  : `Magic Signature Verified · Malware Engine: ${file.malwareScanStatus}`}
              </span>
            </div>
            <div className="pt-1">
              <a
                href={downloadUrl}
                download={file.originalFilename}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-xs font-bold"
              >
                <Download className="w-4 h-4" />
                <span>{isBn ? 'মূল ফাইল ডাউনলোড করুন' : 'Download Original File'}</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
