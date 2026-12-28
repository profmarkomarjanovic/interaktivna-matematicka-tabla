import { BBox, FreehandObj, Vec2 } from '../board/types';
import { getObjectBounds } from '../board/geometry';

export interface MathRecognitionResult {
  latex: string;
  confidence: number;
  provider: 'local-heuristic' | 'api';
}

export interface MathRecognizer {
  recognize(strokes: FreehandObj[]): Promise<MathRecognitionResult>;
}

interface StrokeFeature {
  stroke: FreehandObj;
  bounds: BBox;
  aspect: number;
  isHorizontal: boolean;
  isVertical: boolean;
  isDot: boolean;
  isClosed: boolean;
  pathLen: number;
}

function extractFeatures(stroke: FreehandObj): StrokeFeature {
  const bounds = getObjectBounds(stroke);
  const pts = stroke.points;
  let pathLen = 0;
  for (let i = 1; i < pts.length; i++) {
    pathLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const startEndDist =
    pts.length > 1 ? Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y) : 0;
  const diag = Math.hypot(bounds.w, bounds.h);
  const aspect = bounds.w / Math.max(1, bounds.h);
  const isDot = bounds.w < 14 && bounds.h < 14 && pathLen < 28;
  const isHorizontal = !isDot && aspect > 2.4 && bounds.h < 26;
  const isVertical = !isDot && aspect < 0.42 && bounds.w < 26;
  const isClosed = !isDot && pts.length > 5 && startEndDist < Math.max(18, diag * 0.32);

  return {
    stroke,
    bounds,
    aspect,
    isHorizontal,
    isVertical,
    isDot,
    isClosed,
    pathLen,
  };
}

function boxesOverlapX(a: BBox, b: BBox, pad = 6): boolean {
  return a.x - pad <= b.x + b.w && a.x + a.w + pad >= b.x;
}

function classifySingleOrPair(group: StrokeFeature[]): string {
  if (group.length === 0) return '';
  if (group.length === 2) {
    const [a, b] = group;
    // Equals sign: two stacked horizontal bars
    if (a.isHorizontal && b.isHorizontal && boxesOverlapX(a.bounds, b.bounds)) {
      return '=';
    }
    // Plus sign: horizontal + vertical intersecting
    if (
      (a.isHorizontal && b.isVertical) ||
      (a.isVertical && b.isHorizontal)
    ) {
      return '+';
    }
    // X or ×: two diagonal strokes crossing
    if (!a.isHorizontal && !a.isVertical && !b.isHorizontal && !b.isVertical) {
      return 'x';
    }
    // Division colon ':'
    if (a.isDot && b.isDot) {
      return ':';
    }
  }

  const f = group[0];
  if (f.isDot) return '\\cdot';
  if (f.isHorizontal) return '-';
  if (f.isVertical) return '1';
  if (f.isClosed) {
    return f.aspect > 0.75 && f.aspect < 1.35 ? '0' : 'a';
  }

  // Check if stroke looks like a square root (goes down-up-right)
  const pts = f.stroke.points;
  if (pts.length >= 4) {
    let maxYIdx = 0;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].y > pts[maxYIdx].y) maxYIdx = i;
    }
    const last = pts[pts.length - 1];
    if (maxYIdx > 0 && maxYIdx < pts.length - 1 && last.x > pts[0].x + f.bounds.w * 0.5 && last.y < pts[maxYIdx].y - f.bounds.h * 0.4) {
      return '\\sqrt{x}';
    }
  }

  // Fallback heuristics for single-stroke digits/variables
  if (f.aspect > 0.85 && f.aspect < 1.4 && f.pathLen > f.bounds.w * 2.2) {
    return '2';
  }
  return 'x';
}

function groupIntoTokens(features: StrokeFeature[]): string {
  if (features.length === 0) return '';

  // Check for fraction bar: a wide horizontal stroke with strokes both above and below it
  const sortedByWidth = [...features].sort((a, b) => b.bounds.w - a.bounds.w);
  for (const candidate of sortedByWidth) {
    if (candidate.isHorizontal && candidate.bounds.w >= 36) {
      const above = features.filter(
        (f) => f !== candidate && f.bounds.cy < candidate.bounds.y && boxesOverlapX(f.bounds, candidate.bounds, 10)
      );
      const below = features.filter(
        (f) => f !== candidate && f.bounds.cy > candidate.bounds.y + candidate.bounds.h && boxesOverlapX(f.bounds, candidate.bounds, 10)
      );
      if (above.length > 0 && below.length > 0) {
        const rest = features.filter((f) => f !== candidate && !above.includes(f) && !below.includes(f));
        const fracLatex = `\\frac{${groupIntoTokens(above)}}{${groupIntoTokens(below)}}`;
        if (rest.length === 0) return fracLatex;
        const leftRest = rest.filter((f) => f.bounds.cx < candidate.bounds.x);
        const rightRest = rest.filter((f) => f.bounds.cx > candidate.bounds.x + candidate.bounds.w);
        return [
          leftRest.length ? groupIntoTokens(leftRest) : '',
          fracLatex,
          rightRest.length ? groupIntoTokens(rightRest) : '',
        ]
          .filter(Boolean)
          .join(' ');
      }
    }
  }

  // Sort left-to-right and cluster overlapping x-ranges into symbols
  const ordered = [...features].sort((a, b) => a.bounds.x - b.bounds.x);
  const clusters: StrokeFeature[][] = [];
  for (const f of ordered) {
    const last = clusters[clusters.length - 1];
    if (
      last &&
      last.length < 2 &&
      last.some((prev) => boxesOverlapX(prev.bounds, f.bounds, 4))
    ) {
      last.push(f);
    } else {
      clusters.push([f]);
    }
  }

  const tokens: string[] = [];
  for (let i = 0; i < clusters.length; i++) {
    const sym = classifySingleOrPair(clusters[i]);
    if (i > 0) {
      const prevBox = clusters[i - 1][0].bounds;
      const currBox = clusters[i][0].bounds;
      // Superscript detection (smaller & higher than previous symbol)
      if (
        currBox.h < prevBox.h * 0.72 &&
        currBox.cy < prevBox.y + prevBox.h * 0.35 &&
        sym !== '=' &&
        sym !== '+' &&
        sym !== '-'
      ) {
        tokens[tokens.length - 1] = `${tokens[tokens.length - 1]}^{${sym}}`;
        continue;
      }
      // Subscript detection
      if (
        currBox.h < prevBox.h * 0.72 &&
        currBox.cy > prevBox.y + prevBox.h * 0.65 &&
        sym !== '=' &&
        sym !== '+' &&
        sym !== '-'
      ) {
        tokens[tokens.length - 1] = `${tokens[tokens.length - 1]}_{${sym}}`;
        continue;
      }
    }
    tokens.push(sym);
  }

  return tokens.join(' ').replace(/\s+/g, ' ').trim();
}

export class LocalMathRecognizer implements MathRecognizer {
  async recognize(strokes: FreehandObj[]): Promise<MathRecognitionResult> {
    if (strokes.length === 0) {
      return { latex: '', confidence: 0, provider: 'local-heuristic' };
    }
    const features = strokes.map(extractFeatures);
    const latex = groupIntoTokens(features) || 'x';
    return {
      latex,
      confidence: 0.72,
      provider: 'local-heuristic',
    };
  }
}

export class ApiMathRecognizer implements MathRecognizer {
  private fallback = new LocalMathRecognizer();

  async recognize(strokes: FreehandObj[]): Promise<MathRecognitionResult> {
    const endpoint =
      typeof import.meta !== 'undefined'
        ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_MATH_OCR_ENDPOINT
        : undefined;

    if (!endpoint) {
      return this.fallback.recognize(strokes);
    }

    try {
      const payload = {
        strokes: strokes.map((s) => ({
          points: s.points.map((p: Vec2) => [Math.round(p.x), Math.round(p.y)]),
        })),
      };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { latex?: string; confidence?: number };
      if (data.latex && data.latex.trim()) {
        return {
          latex: data.latex.trim(),
          confidence: data.confidence ?? 0.9,
          provider: 'api',
        };
      }
    } catch {
      // Graceful fallback to local recognizer
    }

    return this.fallback.recognize(strokes);
  }
}

export const defaultMathRecognizer: MathRecognizer = new ApiMathRecognizer();
