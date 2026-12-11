import path from 'node:path';
import type {
  ArtworkRequirementsSnapshot,
  AutomatedFileInspectionResult,
  CheckOutcome,
  PrepressCheckItem,
} from './artwork.types.js';

export const ALLOWED_ARTWORK_EXTENSIONS = new Set([
  '.pdf',
  '.ai',
  '.eps',
  '.psd',
  '.cdr',
  '.tif',
  '.tiff',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.svg',
  '.zip',
]);

export const FORBIDDEN_EXECUTABLE_EXTENSIONS = new Set([
  '.exe',
  '.dll',
  '.bat',
  '.cmd',
  '.sh',
  '.ps1',
  '.msi',
  '.vbs',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.phtml',
  '.jsp',
  '.asp',
  '.aspx',
  '.html',
  '.htm',
  '.xhtml',
  '.scr',
  '.com',
  '.jar',
]);

const FORBIDDEN_BINARY_HEADERS = [
  /^MZ/, // Windows PE executable
  /^\x7fELF/, // Linux ELF executable
  /^#!/, // Shell/interpreter script
  /<\?php/i,
  /<!doctype\s+html/i,
  /<html[\s>]/i,
  /<script[\s>]/i,
];

const DANGEROUS_SVG_PATTERNS = [
  /<script[\s>]/i,
  /\bon[a-z]+\s*=/i,
  /javascript:/i,
  /vbscript:/i,
  /data:text\/html/i,
  /<foreignObject[\s>]/i,
  /<iframe[\s>]/i,
  /<object[\s>]/i,
  /<embed[\s>]/i,
];

export const ALL_18_PREPRESS_CHECK_CATALOG: {
  key: string;
  labelEn: string;
  labelBn: string;
  mandatory: boolean;
}[] = [
  { key: 'file_integrity', labelEn: 'File Integrity & Signature', labelBn: 'ফাইলের অখণ্ডতা ও সিগনেচার', mandatory: true },
  { key: 'finished_dimensions', labelEn: 'Finished Trim Dimensions', labelBn: 'চূড়ান্ত কাটিং মাপ', mandatory: true },
  { key: 'document_dimensions', labelEn: 'Document Canvas Dimensions', labelBn: 'ডকুমেন্ট ক্যানভাস মাপ', mandatory: true },
  { key: 'bleed', labelEn: 'Bleed Margin Verification (e.g. 3mm)', labelBn: 'ব্লিড মার্জিন যাচাই (যেমন ৩ মিমি)', mandatory: true },
  { key: 'safe_area', labelEn: 'Safe Area / Text Margin', labelBn: 'নিরাপদ টেক্সট মার্জিন', mandatory: true },
  { key: 'image_resolution', labelEn: 'Image Resolution (DPI)', labelBn: 'ইমেজ রেজোলিউশন (ডিপিআই)', mandatory: true },
  { key: 'color_mode', labelEn: 'Color Mode (CMYK / Spot / Grayscale)', labelBn: 'কালার মোড (CMYK / স্পট / সাদাকালো)', mandatory: true },
  { key: 'page_count', labelEn: 'Page Count Match', labelBn: 'পৃষ্ঠা সংখ্যা মিল', mandatory: false },
  { key: 'printing_sides', labelEn: 'Single / Double Side Alignment', labelBn: 'একপাশ / দুইপাশ প্রিন্ট বিন্যাস', mandatory: true },
  { key: 'font_embedding', labelEn: 'Fonts Embedded or Outlined / Curves', labelBn: 'ফন্ট এমবেডেড বা আউটলাইন', mandatory: true },
  { key: 'missing_fonts', labelEn: 'No Missing Fonts', labelBn: 'কোনো ফন্ট অনুপস্থিত নেই', mandatory: true },
  { key: 'linked_images', labelEn: 'Linked Raster Assets Present', labelBn: 'লিঙ্কড ইমেজ যুক্ত আছে', mandatory: false },
  { key: 'transparency', labelEn: 'Transparency Flattening Check', labelBn: 'ট্রান্সপারেন্সি যাচাই', mandatory: false },
  { key: 'overprint', labelEn: 'Overprint / Knockout Settings', labelBn: 'ওভারপ্রিন্ট / নকআউট সেটিংস', mandatory: false },
  { key: 'spot_colors', labelEn: 'Spot / Pantone Color Separation', labelBn: 'স্পট কালার সেপারেশন', mandatory: false },
  { key: 'dieline', labelEn: 'Dieline / Crease / Fold Guides', labelBn: 'ডাই-লাইন ও ক্রিজ গাইড', mandatory: false },
  { key: 'orientation', labelEn: 'Page Orientation & Back-Turn', labelBn: 'পৃষ্ঠার দিক ও উল্টানো বিন্যাস', mandatory: true },
  { key: 'finishing_compatibility', labelEn: 'Finishing & Binding Compatibility', labelBn: 'ফিনিশিং ও বাঁধাই উপযোগিতা', mandatory: true },
];

export function sanitizeAndValidateOriginalFilename(rawName: string): {
  safeOriginalName: string;
  extension: string;
} {
  const base = path.basename(String(rawName || '').replace(/\0/g, '').trim());
  if (!base || base === '.' || base === '..') {
    throw new Error('INVALID_FILENAME: Filename cannot be empty.');
  }

  // Strip unsafe control characters and path separators
  const cleaned = base.replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, '_');
  const lower = cleaned.toLowerCase();
  const ext = path.extname(lower);

  if (!ext || !ALLOWED_ARTWORK_EXTENSIONS.has(ext)) {
    throw new Error(
      `UNSUPPORTED_EXTENSION: File extension "${ext || '(none)'}" is not permitted for artwork upload.`,
    );
  }

  // Reject dangerous double extensions such as design.pdf.exe or card.exe.pdf
  const segments = lower.split('.');
  for (let i = 1; i < segments.length; i += 1) {
    const segExt = `.${segments[i]}`;
    if (FORBIDDEN_EXECUTABLE_EXTENSIONS.has(segExt)) {
      throw new Error(
        `DANGEROUS_DOUBLE_EXTENSION: Executable or active segment "${segExt}" is strictly prohibited.`,
      );
    }
  }

  return {
    safeOriginalName: cleaned.slice(0, 240),
    extension: ext,
  };
}

function parseJpegInfo(buf: Buffer): {
  width: number;
  height: number;
  dpiX: number | null;
  dpiY: number | null;
} | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
    return null;
  }
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let offset = 2;

  while (offset + 3 < buf.length) {
    if (buf[offset] !== 0xff) break;
    while (offset < buf.length && buf[offset] === 0xff) offset += 1;
    if (offset >= buf.length) break;
    const marker = buf[offset];
    offset += 1;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) continue;
    if (offset + 1 >= buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;

    // JFIF APP0 density check
    if (marker === 0xe0 && segLen >= 16) {
      const id = buf.subarray(offset + 2, offset + 7).toString('ascii');
      if (id === 'JFIF\0') {
        const units = buf[offset + 9];
        const xDen = buf.readUInt16BE(offset + 10);
        const yDen = buf.readUInt16BE(offset + 12);
        if (units === 1 && xDen > 0 && yDen > 0) {
          dpiX = xDen;
          dpiY = yDen;
        } else if (units === 2 && xDen > 0 && yDen > 0) {
          dpiX = Math.round(xDen * 2.54);
          dpiY = Math.round(yDen * 2.54);
        }
      }
    }

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segLen >= 7 && offset + 6 < buf.length) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      if (width > 0 && height > 0) {
        return { width, height, dpiX, dpiY };
      }
    }
    offset += segLen;
  }
  return null;
}

function parsePngInfo(buf: Buffer): {
  width: number;
  height: number;
  dpiX: number | null;
  dpiY: number | null;
} | null {
  if (buf.length < 24) return null;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(sig)) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;

  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width <= 0 || height <= 0) return null;

  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let pos = 8;
  while (pos + 12 <= buf.length) {
    const chunkLen = buf.readUInt32BE(pos);
    const chunkType = buf.subarray(pos + 4, pos + 8).toString('ascii');
    if (chunkType === 'pHYs' && chunkLen === 9 && pos + 17 <= buf.length) {
      const pxPerUnitX = buf.readUInt32BE(pos + 8);
      const pxPerUnitY = buf.readUInt32BE(pos + 12);
      const unitSpec = buf[pos + 16];
      if (unitSpec === 1 && pxPerUnitX > 0 && pxPerUnitY > 0) {
        dpiX = Math.round(pxPerUnitX / 39.3701);
        dpiY = Math.round(pxPerUnitY / 39.3701);
      }
      break;
    }
    if (chunkType === 'IDAT' || chunkType === 'IEND') break;
    pos += 12 + chunkLen;
  }

  return { width, height, dpiX, dpiY };
}

function parseWebpDims(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (buf.subarray(8, 12).toString('ascii') !== 'WEBP') return null;
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return w > 0 && h > 0 ? { width: w, height: h } : null;
  }
  if (chunk === 'VP8L' && buf[20] === 0x2f) {
    const w = 1 + (((buf[22] & 0x3f) << 8) | buf[21]);
    const h = 1 + (((buf[24] & 0x0f) << 10) | (buf[23] << 2) | ((buf[22] & 0xc0) >> 6));
    return w > 0 && h > 0 ? { width: w, height: h } : null;
  }
  if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    const w = buf.readUInt16LE(26) & 0x3fff;
    const h = buf.readUInt16LE(28) & 0x3fff;
    return w > 0 && h > 0 ? { width: w, height: h } : null;
  }
  return null;
}

function inspectPdfHeaderBuffer(buf: Buffer): {
  pdfVersion: string | null;
  estimatedPages: number | null;
} {
  const head = buf.subarray(0, Math.min(buf.length, 64)).toString('ascii');
  const vMatch = head.match(/^%PDF-(\d+\.\d+)/);
  const pdfVersion = vMatch ? vMatch[1] : null;
  // Heuristic scan of up to first/last 64KB of text objects for /Count N in /Pages dictionary
  const sample = buf.subarray(0, Math.min(buf.length, 65536)).toString('latin1');
  const countMatches = [...sample.matchAll(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)/g)];
  let estimatedPages: number | null = null;
  if (countMatches.length > 0) {
    const counts = countMatches.map((m) => Number(m[1])).filter((n) => n > 0 && Number.isFinite(n));
    if (counts.length > 0) estimatedPages = Math.max(...counts);
  }
  return { pdfVersion, estimatedPages };
}

export function inspectArtworkBufferAndRunPrepress(params: {
  originalFilename: string;
  buffer: Buffer;
  requirements?: Partial<ArtworkRequirementsSnapshot> | null;
}): AutomatedFileInspectionResult {
  if (!Buffer.isBuffer(params.buffer) || params.buffer.length < 4) {
    throw new Error('CORRUPTED_OR_EMPTY_FILE: Uploaded file is empty or too short.');
  }

  const { extension } = sanitizeAndValidateOriginalFilename(params.originalFilename);
  const headText = params.buffer.subarray(0, Math.min(1024, params.buffer.length)).toString('utf8');

  if (extension !== '.svg') {
    for (const pattern of FORBIDDEN_BINARY_HEADERS) {
      if (pattern.test(headText)) {
        throw new Error(
          'FORBIDDEN_ACTIVE_CONTENT: Executable, script, or HTML payload detected inside uploaded file.',
        );
      }
    }
  }

  const hex4 = params.buffer.subarray(0, 4).toString('hex').toUpperCase();
  const ascii4 = params.buffer.subarray(0, 4).toString('ascii');
  const ascii12 = params.buffer.subarray(0, Math.min(12, params.buffer.length)).toString('ascii');

  let detectedMimeType = 'application/octet-stream';
  let canPreviewInBrowser = false;
  let previewMode: AutomatedFileInspectionResult['previewMode'] = 'download_only';
  let widthPx: number | null = null;
  let heightPx: number | null = null;
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let estimatedPdfPages: number | null = null;
  let pdfVersion: string | null = null;
  const warnings: string[] = [];

  if (extension === '.jpg' || extension === '.jpeg') {
    const info = parseJpegInfo(params.buffer);
    if (!info) throw new Error('INVALID_FILE_SIGNATURE: File does not match a valid JPEG image.');
    detectedMimeType = 'image/jpeg';
    canPreviewInBrowser = true;
    previewMode = 'raster_image';
    widthPx = info.width;
    heightPx = info.height;
    dpiX = info.dpiX;
    dpiY = info.dpiY;
  } else if (extension === '.png') {
    const info = parsePngInfo(params.buffer);
    if (!info) throw new Error('INVALID_FILE_SIGNATURE: File does not match a valid PNG image.');
    detectedMimeType = 'image/png';
    canPreviewInBrowser = true;
    previewMode = 'raster_image';
    widthPx = info.width;
    heightPx = info.height;
    dpiX = info.dpiX;
    dpiY = info.dpiY;
  } else if (extension === '.webp') {
    const info = parseWebpDims(params.buffer);
    if (!info) throw new Error('INVALID_FILE_SIGNATURE: File does not match a valid WebP image.');
    detectedMimeType = 'image/webp';
    canPreviewInBrowser = true;
    previewMode = 'raster_image';
    widthPx = info.width;
    heightPx = info.height;
  } else if (extension === '.pdf') {
    if (ascii4 !== '%PDF') {
      throw new Error('INVALID_FILE_SIGNATURE: File does not start with %PDF header.');
    }
    const pdfMeta = inspectPdfHeaderBuffer(params.buffer);
    detectedMimeType = 'application/pdf';
    canPreviewInBrowser = true;
    previewMode = 'pdf_object';
    pdfVersion = pdfMeta.pdfVersion;
    estimatedPdfPages = pdfMeta.estimatedPages;
    warnings.push(
      'Automated PDF inspection verifies header signature only; fonts, bleed, CMYK, and overprint require manual prepress review.',
    );
  } else if (extension === '.ai') {
    if (ascii4 === '%PDF') {
      const pdfMeta = inspectPdfHeaderBuffer(params.buffer);
      detectedMimeType = 'application/illustrator';
      pdfVersion = pdfMeta.pdfVersion;
      estimatedPdfPages = pdfMeta.estimatedPages;
    } else if (ascii4.startsWith('%!PS')) {
      detectedMimeType = 'application/postscript';
    } else {
      throw new Error('INVALID_FILE_SIGNATURE: File does not match a valid Adobe Illustrator (.ai) signature.');
    }
    warnings.push('Proprietary AI format cannot be rendered natively in browser; manual prepress opening required.');
  } else if (extension === '.eps') {
    if (!ascii4.startsWith('%!PS') && hex4 !== 'C5D0D3C6') {
      throw new Error('INVALID_FILE_SIGNATURE: File does not match a valid EPS signature.');
    }
    detectedMimeType = 'application/postscript';
    warnings.push('EPS format is served as download-only and requires manual prepress verification.');
  } else if (extension === '.psd') {
    if (ascii4 !== '8BPS') {
      throw new Error('INVALID_FILE_SIGNATURE: File does not match Adobe Photoshop (8BPS) signature.');
    }
    detectedMimeType = 'image/vnd.adobe.photoshop';
    warnings.push('PSD source file is download-only; layers, fonts, and CMYK profile require manual prepress check.');
  } else if (extension === '.tif' || extension === '.tiff') {
    if (hex4 !== '49492A00' && hex4 !== '4D4D002A') {
      throw new Error('INVALID_FILE_SIGNATURE: File does not match valid TIFF byte-order header.');
    }
    detectedMimeType = 'image/tiff';
    warnings.push('TIFF files require download for color & layer inspection in prepress software.');
  } else if (extension === '.cdr') {
    const isRiffCdr = ascii4 === 'RIFF' && ascii12.slice(8, 11).toUpperCase() === 'CDR';
    const isZipCdr = hex4 === '504B0304';
    if (!isRiffCdr && !isZipCdr) {
      throw new Error('INVALID_FILE_SIGNATURE: File does not match CorelDRAW (RIFF/CDR or ZIP) container signature.');
    }
    detectedMimeType = 'application/vnd.corel-draw';
    warnings.push('CorelDRAW (.cdr) files are download-only and require manual prepress opening.');
  } else if (extension === '.zip') {
    if (hex4 !== '504B0304' && hex4 !== '504B0506') {
      throw new Error('INVALID_FILE_SIGNATURE: File does not match valid ZIP archive signature.');
    }
    detectedMimeType = 'application/zip';
    warnings.push('ZIP archives are never auto-extracted; inspect contents manually before production.');
  } else if (extension === '.svg') {
    const fullText = params.buffer.toString('utf8');
    if (!/<svg[\s>]/i.test(fullText)) {
      throw new Error('INVALID_FILE_SIGNATURE: File does not contain valid SVG root markup.');
    }
    for (const pat of DANGEROUS_SVG_PATTERNS) {
      if (pat.test(fullText)) {
        throw new Error(
          'UNSAFE_SVG_ACTIVE_CONTENT: SVG contains forbidden script, event handler, or external active URI.',
        );
      }
    }
    detectedMimeType = 'image/svg+xml';
    canPreviewInBrowser = false; // Never execute SVG inline on application origin
    previewMode = 'download_only';
    warnings.push('SVG files are always served as download attachments (never rendered inline) for XSS protection.');
  }

  // Honest automated prepress checks vs unverified checks
  const automatedChecks: PrepressCheckItem[] = [
    {
      checkKey: 'file_integrity',
      labelEn: 'File Integrity & Magic Signature',
      labelBn: 'ফাইলের অখণ্ডতা ও সিগনেচার',
      verificationMode: 'automated',
      mandatory: true,
      outcome: 'passed',
      measuredValue: `${extension.toUpperCase()} (${detectedMimeType})`,
      notes: 'Binary header matched declared extension; executable payloads absent.',
    },
  ];

  // Check raster pixel dimensions against finished dimensions * required DPI if applicable
  const reqW = params.requirements?.finishedWidthInch ?? null;
  const reqH = params.requirements?.finishedHeightInch ?? null;
  const reqDpi = params.requirements?.requiredResolutionDpi ?? 300;
  let resolutionOutcome: CheckOutcome = 'unverified';
  let resolutionMeasured: string | null = null;

  if (widthPx !== null && heightPx !== null) {
    resolutionMeasured = `${widthPx}x${heightPx}px${dpiX ? ` (${dpiX} DPI header)` : ''}`;
    if (reqW && reqH && reqW > 0 && reqH > 0) {
      const targetW = Math.round(reqW * reqDpi);
      const targetH = Math.round(reqH * reqDpi);
      if (widthPx >= targetW && heightPx >= targetH) {
        resolutionOutcome = 'passed';
      } else if (widthPx >= Math.round(targetW * 0.6) && heightPx >= Math.round(targetH * 0.6)) {
        resolutionOutcome = 'warning';
        warnings.push(
          `Raster resolution (${widthPx}x${heightPx}px) is below recommended ${reqDpi} DPI target (${targetW}x${targetH}px) for ${reqW}x${reqH} in.`,
        );
      } else {
        resolutionOutcome = 'failed';
        warnings.push(
          `Low raster resolution (${widthPx}x${heightPx}px) for ${reqW}x${reqH} in print; ${targetW}x${targetH}px recommended.`,
        );
      }
    } else if (dpiX !== null) {
      resolutionOutcome = dpiX >= reqDpi ? 'passed' : 'warning';
    } else {
      resolutionOutcome = 'warning';
    }
    automatedChecks.push({
      checkKey: 'image_resolution',
      labelEn: 'Raster Pixel & Density Inspection',
      labelBn: 'ইমেজ রেজোলিউশন পরীক্ষা',
      verificationMode: 'automated',
      mandatory: true,
      outcome: resolutionOutcome,
      measuredValue: resolutionMeasured,
      notes: 'Measured directly from image container headers.',
    });
  }

  if (estimatedPdfPages !== null) {
    const reqPages = params.requirements?.pageCount ?? null;
    const pageOutcome: CheckOutcome =
      reqPages && estimatedPdfPages !== reqPages ? 'warning' : 'passed';
    if (pageOutcome === 'warning') {
      warnings.push(
        `Heuristic PDF page count (${estimatedPdfPages}) differs from ordered page count (${reqPages}). Verify manually.`,
      );
    }
    automatedChecks.push({
      checkKey: 'page_count',
      labelEn: 'Estimated PDF Page Count',
      labelBn: 'আনুমানিক পিডিএফ পৃষ্ঠা সংখ্যা',
      verificationMode: 'automated',
      mandatory: false,
      outcome: pageOutcome,
      measuredValue: `${estimatedPdfPages} pages (heuristic)`,
      notes: 'Parsed from PDF /Pages /Count object; confirm manually in prepress.',
    });
  }

  // Remaining checks honestly flagged as 'unverified' requiring manual prepress staff inspection
  const coveredKeys = new Set(automatedChecks.map((c) => c.checkKey));
  const unverifiedChecks: PrepressCheckItem[] = ALL_18_PREPRESS_CHECK_CATALOG.filter(
    (c) => !coveredKeys.has(c.key),
  ).map((c) => ({
    checkKey: c.key,
    labelEn: c.labelEn,
    labelBn: c.labelBn,
    verificationMode: 'manual',
    mandatory: c.mandatory,
    outcome: 'unverified',
    measuredValue: null,
    notes: 'Manual prepress inspection required.',
  }));

  return {
    extension,
    detectedMimeType,
    canPreviewInBrowser,
    previewMode,
    widthPx,
    heightPx,
    dpiX,
    dpiY,
    estimatedPdfPages,
    pdfVersion,
    validationStatus: warnings.length > 0 ? 'warning' : 'valid_signature',
    securityStatus: 'verified_safe',
    malwareScanStatus: 'not_scanned', // Honest: antivirus engine unavailable in cPanel Node.js
    warnings,
    automatedChecks,
    unverifiedChecks,
  };
}
