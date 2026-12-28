import { BgRemovalMode, ImageBgRemovalSettings } from './types';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const MAX_RGB_DIST = Math.sqrt(255 * 255 * 3); // ~441.673

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r: r || 0, g: g || 0, b: b || 0 };
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 255, g: 255, b: 255 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function colorDistance(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Samples border pixels (and 4 corners) to detect the dominant background color
 * and whether the image already has meaningful border transparency.
 */
export function detectDominantBorderColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { hex: string; hasTransparency: boolean } {
  if (width <= 0 || height <= 0) {
    return { hex: '#ffffff', hasTransparency: false };
  }

  let totalBorder = 0;
  let transparentBorder = 0;
  const buckets = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();

  const samplePixel = (x: number, y: number, weight = 1) => {
    const idx = (y * width + x) * 4;
    const a = data[idx + 3];
    totalBorder += weight;
    if (a < 235) {
      transparentBorder += weight;
      return;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    // Quantize into 16-unit buckets to group near-identical compression artifacts
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += weight;
      existing.rSum += r * weight;
      existing.gSum += g * weight;
      existing.bSum += b * weight;
    } else {
      buckets.set(key, { count: weight, rSum: r * weight, gSum: g * weight, bSum: b * weight });
    }
  };

  const stepX = Math.max(1, Math.floor(width / 80));
  const stepY = Math.max(1, Math.floor(height / 80));

  for (let x = 0; x < width; x += stepX) {
    samplePixel(x, 0, 1);
    if (height > 1) samplePixel(x, height - 1, 1);
  }
  for (let y = 1; y < height - 1; y += stepY) {
    samplePixel(0, y, 1);
    if (width > 1) samplePixel(width - 1, y, 1);
  }

  // Give corners extra weight
  samplePixel(0, 0, 4);
  samplePixel(width - 1, 0, 4);
  samplePixel(0, height - 1, 4);
  samplePixel(width - 1, height - 1, 4);

  const hasTransparency = totalBorder > 0 && transparentBorder / totalBorder > 0.15;

  let best: { count: number; rSum: number; gSum: number; bSum: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) {
      best = bucket;
    }
  }

  if (!best || best.count === 0) {
    return { hex: '#ffffff', hasTransparency };
  }

  return {
    hex: rgbToHex({
      r: best.rSum / best.count,
      g: best.gSum / best.count,
      b: best.bSum / best.count,
    }),
    hasTransparency,
  };
}

/**
 * Pure pixel-level background removal with smooth anti-aliased edge feathering.
 * - 'global': removes matching color anywhere in the image (ideal for text/diagrams with enclosed letters like O, A, 8).
 * - 'edges': flood-fills from the 4 outer edges only (preserves interior regions of the same color).
 */
export function removeBackgroundFromImageData(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  target: RgbColor,
  tolerance: number,
  mode: BgRemovalMode
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(source);
  const clampedTol = Math.max(0, Math.min(100, tolerance));
  const maxDist = (clampedTol / 100) * MAX_RGB_DIST;
  const featherBand = Math.max(6, maxDist * 0.25);
  const outerDist = maxDist + featherBand;

  const computeAlpha = (dist: number, origAlpha: number): number => {
    if (dist <= maxDist) return 0;
    if (dist < outerDist) {
      const ratio = (dist - maxDist) / featherBand;
      return Math.round(origAlpha * ratio);
    }
    return origAlpha;
  };

  if (mode === 'global') {
    for (let i = 0; i < out.length; i += 4) {
      const a = out[i + 3];
      if (a === 0) continue;
      const dist = colorDistance({ r: out[i], g: out[i + 1], b: out[i + 2] }, target);
      if (dist < outerDist) {
        out[i + 3] = computeAlpha(dist, a);
      }
    }
    return out;
  }

  // 'edges' mode: iterative BFS flood-fill from image borders
  const totalPixels = width * height;
  if (totalPixels === 0) return out;

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    const pIdx = y * width + x;
    if (visited[pIdx]) return;
    const i = pIdx * 4;
    const a = out[i + 3];
    const dist = a === 0 ? 0 : colorDistance({ r: out[i], g: out[i + 1], b: out[i + 2] }, target);
    if (dist < outerDist) {
      visited[pIdx] = 1;
      queue[tail++] = pIdx;
    }
  };

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0);
    if (height > 1) tryEnqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    tryEnqueue(0, y);
    if (width > 1) tryEnqueue(width - 1, y);
  }

  while (head < tail) {
    const pIdx = queue[head++];
    const i = pIdx * 4;
    const a = out[i + 3];
    if (a > 0) {
      const dist = colorDistance({ r: out[i], g: out[i + 1], b: out[i + 2] }, target);
      out[i + 3] = computeAlpha(dist, a);
      // Only propagate through core-matching pixels, not feather-edge pixels
      if (dist > maxDist) continue;
    }

    const x = pIdx % width;
    const y = (pIdx - x) / width;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x + 1 < width) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y + 1 < height) tryEnqueue(x, y + 1);
  }

  return out;
}

function loadImageToCanvas(
  dataUrl: string
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; imageData: ImageData }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not acquire 2D context'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      resolve({ canvas, ctx, imageData });
    };
    img.onerror = () => reject(new Error('Failed to load image for processing'));
    img.src = dataUrl;
  });
}

export async function analyzeImageBackground(
  dataUrl: string
): Promise<{ hex: string; hasTransparency: boolean }> {
  const { imageData } = await loadImageToCanvas(dataUrl);
  return detectDominantBorderColor(imageData.data, imageData.width, imageData.height);
}

export async function processImageBackgroundRemoval(
  dataUrl: string,
  settings: ImageBgRemovalSettings
): Promise<string> {
  const { canvas, ctx, imageData } = await loadImageToCanvas(dataUrl);
  const target = hexToRgb(settings.color);
  const processed = removeBackgroundFromImageData(
    imageData.data,
    imageData.width,
    imageData.height,
    target,
    settings.tolerance,
    settings.mode
  );
  const nextData = new ImageData(new Uint8ClampedArray(processed), imageData.width, imageData.height);
  ctx.putImageData(nextData, 0, 0);
  return canvas.toDataURL('image/png');
}
