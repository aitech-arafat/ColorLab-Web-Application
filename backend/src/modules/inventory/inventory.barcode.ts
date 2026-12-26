import type { BarcodeLabelPayload } from './inventory.types.js';

// Official ISO/IEC 15417 Code 128 pattern table (indices 0..106)
const CODE128_PATTERNS: readonly string[] = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
];

export function encodeCode128B(text: string): number[] {
  const sanitized = text.replace(/[^\x20-\x7e]/g, '-');
  if (!sanitized) {
    throw new Error('Barcode text must contain printable ASCII characters.');
  }
  const codes: number[] = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < sanitized.length; i++) {
    const val = sanitized.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop
  return codes;
}

export function renderCode128BSvg(
  text: string,
  options?: { moduleWidth?: number; height?: number; quietZone?: number },
): string {
  const mw = options?.moduleWidth ?? 1.8;
  const h = options?.height ?? 44;
  const qz = options?.quietZone ?? 10;
  const codes = encodeCode128B(text);
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = qz;

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let i = 0; i < pattern.length; i++) {
      const widthModules = Number(pattern[i]);
      const pxWidth = widthModules * mw;
      if (i % 2 === 0) {
        bars.push({ x: cursor, w: pxWidth });
      }
      cursor += pxWidth;
    }
  }

  const totalWidth = cursor + qz;
  const rects = bars
    .map((b) => `<rect x="${b.x.toFixed(2)}" y="0" width="${b.w.toFixed(2)}" height="${h}" fill="#142B4A"/>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth.toFixed(2)} ${h}" width="${totalWidth.toFixed(0)}" height="${h}" role="img" aria-label="Code 128 barcode ${escapeXml(text)}"><rect width="${totalWidth.toFixed(2)}" height="${h}" fill="#FFFFFF"/>${rects}</svg>`;
}

// Pure ISO/IEC 18004 Byte-Mode QR Code Encoder (Versions 1..6 ECC-L)
const QR_VERSIONS: Array<{ version: number; size: number; dataCodewords: number; ecCodewords: number; align: number[] }> = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecCodewords: 36, align: [6, 34] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function computeRsEc(data: number[], ecCount: number): number[] {
  let gen = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], factor);
    }
    gen = next;
  }

  const res = new Array<number>(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Precomputed BCH(15,5) format bits for ECC-L (01) and Masks 0..7
const FORMAT_BITS_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

export function buildQrMatrix(text: string): boolean[][] {
  const utf8 = Buffer.from(text, 'utf8');
  // Byte mode overhead: 4 bits mode + 8 bits len + 4 bits terminator = 2 bytes overhead
  const spec = QR_VERSIONS.find((v) => utf8.length + 2 <= v.dataCodewords);
  if (!spec) {
    throw new Error('QR payload exceeds supported Version 6 Byte-mode length (134 bytes).');
  }

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(utf8.length, 8);
  for (const byte of utf8) pushBits(byte, 8);
  const maxBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataBytes.push(b);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataBytes.length < spec.dataCodewords) {
    dataBytes.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // Note: Version 1..5 ECC-L use 1 block; Version 6 ECC-L uses 2 blocks of (68 data, 18 ec)
  let finalBytes: number[] = [];
  if (spec.version === 6) {
    const b1 = dataBytes.slice(0, 68);
    const b2 = dataBytes.slice(68, 136);
    const ec1 = computeRsEc(b1, 18);
    const ec2 = computeRsEc(b2, 18);
    for (let i = 0; i < 68; i++) finalBytes.push(b1[i], b2[i]);
    for (let i = 0; i < 18; i++) finalBytes.push(ec1[i], ec2[i]);
  } else {
    const ec = computeRsEc(dataBytes, spec.ecCodewords);
    finalBytes = [...dataBytes, ...ec];
  }

  const n = spec.size;
  const grid: Array<Array<boolean | null>> = Array.from({ length: n }, () =>
    Array<boolean | null>(n).fill(null),
  );
  const isReserved: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const placeFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        grid[r][c] = inOuter && (onBorder || inInner);
        isReserved[r][c] = true;
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Alignment patterns
  if (spec.align.length >= 2) {
    const center = spec.align[1];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = center + dr;
        const c = center + dc;
        grid[r][c] = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
        isReserved[r][c] = true;
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
    isReserved[6][i] = true;
    isReserved[i][6] = true;
  }

  // Dark module & reserve format area
  grid[n - 8][8] = true;
  isReserved[n - 8][8] = true;
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isReserved[8][i] = true;
      isReserved[i][8] = true;
    }
  }
  for (let i = n - 8; i < n; i++) isReserved[8][i] = true;
  for (let i = n - 7; i < n; i++) isReserved[i][8] = true;

  // Data bit stream
  const bitStream: number[] = [];
  for (const byte of finalBytes) {
    for (let i = 7; i >= 0; i--) bitStream.push((byte >> i) & 1);
  }

  // Mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (isReserved[r][c]) continue;
        const rawBit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
        const masked = (r + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
        grid[r][c] = masked === 1;
      }
    }
    upward = !upward;
  }

  // Write format info for ECC-L + Mask 0
  const fmt = FORMAT_BITS_L[0];
  for (let i = 0; i <= 5; i++) grid[8][i] = Boolean((fmt >> (14 - i)) & 1);
  grid[8][7] = Boolean((fmt >> 8) & 1);
  grid[8][8] = Boolean((fmt >> 7) & 1);
  grid[7][8] = Boolean((fmt >> 6) & 1);
  for (let i = 9; i <= 14; i++) grid[14 - i][8] = Boolean((fmt >> (14 - i)) & 1);

  for (let i = 0; i <= 6; i++) grid[n - 1 - i][8] = Boolean((fmt >> (14 - i)) & 1);
  for (let i = 7; i <= 14; i++) grid[8][n - 15 + i] = Boolean((fmt >> (14 - i)) & 1);

  return grid.map((row) => row.map((v) => Boolean(v)));
}

export function renderQrSvg(text: string, cellSize = 3, quietZone = 2): string {
  const matrix = buildQrMatrix(text);
  const n = matrix.length;
  const total = (n + quietZone * 2) * cellSize;
  const paths: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        paths.push(
          `<rect x="${(c + quietZone) * cellSize}" y="${(r + quietZone) * cellSize}" width="${cellSize}" height="${cellSize}" fill="#142B4A"/>`,
        );
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total}" height="${total}" role="img" aria-label="QR Code"><rect width="${total}" height="${total}" fill="#FFFFFF"/>${paths.join('')}</svg>`;
}

export function renderPrintableBarcodeLabelSvg(payload: BarcodeLabelPayload): string {
  const barcodeSvg = renderCode128BSvg(payload.barcodeValue, { moduleWidth: 1.5, height: 42, quietZone: 8 });
  const qrSvg = renderQrSvg(payload.qrValue, 2, 2);
  const specLine = [
    payload.gsm ? `${payload.gsm} GSM` : null,
    payload.dimensionsText || null,
    payload.warehouseCode ? `WH:${payload.warehouseCode}` : null,
    payload.locationCode ? `BIN:${payload.locationCode}` : null,
    payload.batchNumber ? `LOT:${payload.batchNumber}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 175" width="380" height="175">
  <rect x="1" y="1" width="378" height="173" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
  <text x="14" y="22" font-family="sans-serif" font-size="11" font-weight="bold" fill="#142B4A">COLORLAB PRINTERS — ${escapeXml(payload.itemCode)}</text>
  <text x="14" y="38" font-family="sans-serif" font-size="10" font-weight="600" fill="#334155">${escapeXml(payload.nameEn.slice(0, 42))}</text>
  <text x="14" y="53" font-family="sans-serif" font-size="9" fill="#64748B">SKU: ${escapeXml(payload.sku)}${specLine ? ` · ${escapeXml(specLine.slice(0, 38))}` : ''}</text>
  <g transform="translate(14, 64)">${barcodeSvg}</g>
  <text x="14" y="122" font-family="monospace" font-size="10" fill="#142B4A">${escapeXml(payload.barcodeValue)}</text>
  <g transform="translate(292, 62)">${qrSvg}</g>
  <text x="14" y="156" font-family="sans-serif" font-size="8" fill="#64748B">Scan Code128 or QR for bin stock &amp; batch trace</text>
</svg>`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
