import {
  BBox,
  BackgroundType,
  BoardObject,
  Camera,
  InstrumentsState,
  PX_PER_CM,
  PX_PER_MM,
  PolylineObj,
  SegmentObj,
  SnapResult,
  StrokePoint,
  Vec2,
} from './types';
import { formatPointDisplay } from './pointLabel';

export function worldToScreen(pt: Vec2, cam: Camera): Vec2 {
  return {
    x: pt.x * cam.zoom + cam.x,
    y: pt.y * cam.zoom + cam.y,
  };
}

export function screenToWorld(pt: Vec2, cam: Camera): Vec2 {
  return {
    x: (pt.x - cam.x) / cam.zoom,
    y: (pt.y - cam.y) / cam.zoom,
  };
}

export function zoomAtScreenPoint(
  cam: Camera,
  screenPt: Vec2,
  factor: number,
  minZoom = 0.25,
  maxZoom = 4
): Camera {
  const newZoom = Math.max(minZoom, Math.min(maxZoom, cam.zoom * factor));
  const worldBefore = screenToWorld(screenPt, cam);
  return {
    x: screenPt.x - worldBefore.x * newZoom,
    y: screenPt.y - worldBefore.y * newZoom,
    zoom: newZoom,
  };
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function rotatePoint(pt: Vec2, center: Vec2, angle: number): Vec2 {
  if (Math.abs(angle) < 1e-9) return pt;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = pt.x - center.x;
  const dy = pt.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function normalizeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

export function snapAnglePoint(origin: Vec2, target: Vec2, stepDeg = 15): Vec2 {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) return target;
  const stepRad = (stepDeg * Math.PI) / 180;
  const snappedAngle = Math.round(Math.atan2(dy, dx) / stepRad) * stepRad;
  return {
    x: origin.x + Math.cos(snappedAngle) * r,
    y: origin.y + Math.sin(snappedAngle) * r,
  };
}

export function createRegularPolygonPoints(
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  startAngle = -Math.PI / 2
): Vec2[] {
  const n = Math.max(3, Math.round(sides));
  const pts: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = startAngle + (i * 2 * Math.PI) / n;
    pts.push({
      x: cx + Math.cos(a) * radius,
      y: cy + Math.sin(a) * radius,
    });
  }
  return pts;
}

export function pointInPolygon(pt: Vec2, polygon: Vec2[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): { distance: number; closest: Vec2 } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { distance: dist(p, a), closest: a };
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const closest = { x: a.x + t * dx, y: a.y + t * dy };
  return { distance: dist(p, closest), closest };
}

export function distToLine(p: Vec2, a: Vec2, b: Vec2): { distance: number; closest: Vec2; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { distance: dist(p, a), closest: a, t: 0 };
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  const closest = { x: a.x + t * dx, y: a.y + t * dy };
  return { distance: dist(p, closest), closest, t };
}

export function segmentIntersection(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): Vec2 | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom;
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom;
  if (t >= -0.001 && t <= 1.001 && u >= -0.001 && u <= 1.001) {
    return { x: a1.x + t * dax, y: a1.y + t * day };
  }
  return null;
}

export function circleCircleIntersections(
  c1: Vec2,
  r1: number,
  c2: Vec2,
  r2: number
): Vec2[] {
  const d = dist(c1, c2);
  if (d > r1 + r2 + 1e-4 || d < Math.abs(r1 - r2) - 1e-4 || d < 1e-6) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const hSq = Math.max(0, r1 * r1 - a * a);
  const h = Math.sqrt(hSq);
  const xm = c1.x + (a * (c2.x - c1.x)) / d;
  const ym = c1.y + (a * (c2.y - c1.y)) / d;
  const rx = -(c2.y - c1.y) * (h / d);
  const ry = (c2.x - c1.x) * (h / d);
  if (h < 1e-4) return [{ x: xm, y: ym }];
  return [
    { x: xm + rx, y: ym + ry },
    { x: xm - rx, y: ym - ry },
  ];
}

export function segmentCircleIntersections(
  p1: Vec2,
  p2: Vec2,
  c: Vec2,
  r: number
): Vec2[] {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const fx = p1.x - c.x;
  const fy = p1.y - c.y;
  const a = dx * dx + dy * dy;
  if (a < 1e-6) return [];
  const b = 2 * (fx * dx + fy * dy);
  const cc = fx * fx + fy * fy - r * r;
  let disc = b * b - 4 * a * cc;
  if (disc < -1e-4) return [];
  disc = Math.max(0, disc);
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b - sqrtD) / (2 * a);
  const t2 = (-b + sqrtD) / (2 * a);
  const res: Vec2[] = [];
  if (t1 >= -0.001 && t1 <= 1.001) res.push({ x: p1.x + t1 * dx, y: p1.y + t1 * dy });
  if (Math.abs(t2 - t1) > 1e-4 && t2 >= -0.001 && t2 <= 1.001) {
    res.push({ x: p1.x + t2 * dx, y: p1.y + t2 * dy });
  }
  return res;
}

export interface SnapOptions {
  enabled: boolean;
  snapGrid: boolean;
  snapNodes: boolean;
  background: BackgroundType;
  zoom: number;
}

/** Returns the drawing edges of visible instruments (ruler, triangles) in world coordinates. */
export function getInstrumentEdges(instruments: InstrumentsState): Array<{ a: Vec2; b: Vec2; kind: string }> {
  const edges: Array<{ a: Vec2; b: Vec2; kind: string }> = [];

  if (instruments.ruler.visible) {
    const { x, y, angle, lengthCm } = instruments.ruler;
    const len = lengthCm * PX_PER_CM;
    edges.push({
      a: { x, y },
      b: { x: x + Math.cos(angle) * len, y: y + Math.sin(angle) * len },
      kind: 'ruler',
    });
  }

  if (instruments.triangle45.visible) {
    const { x, y, angle, sizeCm } = instruments.triangle45;
    const leg = sizeCm * PX_PER_CM;
    const p0 = { x, y };
    const p1 = { x: x + Math.cos(angle) * leg, y: y + Math.sin(angle) * leg };
    const p2 = {
      x: x + Math.cos(angle + Math.PI / 2) * leg,
      y: y + Math.sin(angle + Math.PI / 2) * leg,
    };
    edges.push({ a: p0, b: p1, kind: 'triangle' });
    edges.push({ a: p0, b: p2, kind: 'triangle' });
    edges.push({ a: p1, b: p2, kind: 'triangle' });
  }

  if (instruments.triangle90.visible) {
    const { x, y, angle, sizeCm } = instruments.triangle90;
    const base = sizeCm * PX_PER_CM;
    const height = base * Math.tan(Math.PI / 3);
    const p0 = { x, y };
    const p1 = { x: x + Math.cos(angle) * base, y: y + Math.sin(angle) * base };
    const p2 = {
      x: x + Math.cos(angle + Math.PI / 2) * height,
      y: y + Math.sin(angle + Math.PI / 2) * height,
    };
    edges.push({ a: p0, b: p1, kind: 'triangle' });
    edges.push({ a: p0, b: p2, kind: 'triangle' });
    edges.push({ a: p1, b: p2, kind: 'triangle' });
  }

  return edges;
}

export function snapPoint(
  worldPt: Vec2,
  objects: BoardObject[],
  instruments: InstrumentsState,
  options: SnapOptions
): SnapResult {
  const threshold = 14 / options.zoom;

  // 1. Instrument edge snap (ruler / triangles)
  const edges = getInstrumentEdges(instruments);
  for (const edge of edges) {
    const { distance, closest } = distToSegment(worldPt, edge.a, edge.b);
    if (distance < threshold * 1.15) {
      return { point: closest, kind: 'ruler' };
    }
  }

  if (!options.enabled) {
    return { point: worldPt, kind: 'none' };
  }

  // 2. Node, midpoint, and intersection snap
  if (options.snapNodes) {
    let bestDist = threshold;
    let bestResult: SnapResult | null = null;

    const segments: Array<{ a: Vec2; b: Vec2 }> = [];
    const circles: Array<{ c: Vec2; r: number }> = [];

    for (const obj of objects) {
      if (obj.visible === false) continue;
      if (obj.type === 'point') {
        const d = dist(worldPt, obj);
        if (d < bestDist) {
          bestDist = d;
          bestResult = {
            point: { x: obj.x, y: obj.y },
            kind: 'endpoint',
            label: formatPointDisplay(obj.label, obj.subIndex),
          };
        }
      } else if (obj.type === 'segment') {
        const a = { x: obj.x1, y: obj.y1 };
        const b = { x: obj.x2, y: obj.y2 };
        segments.push({ a, b });

        const da = dist(worldPt, a);
        if (da < bestDist) {
          bestDist = da;
          bestResult = { point: a, kind: 'endpoint' };
        }
        const db = dist(worldPt, b);
        if (db < bestDist) {
          bestDist = db;
          bestResult = { point: b, kind: 'endpoint' };
        }
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dm = dist(worldPt, mid);
        if (dm < bestDist) {
          bestDist = dm;
          bestResult = { point: mid, kind: 'midpoint' };
        }
      } else if (obj.type === 'circle') {
        const c = { x: obj.cx, y: obj.cy };
        circles.push({ c, r: obj.r });
        const dc = dist(worldPt, c);
        if (dc < bestDist) {
          bestDist = dc;
          bestResult = { point: c, kind: 'endpoint' };
        }
      } else if (obj.type === 'rectangle') {
        const corners = [
          { x: obj.x, y: obj.y },
          { x: obj.x + obj.w, y: obj.y },
          { x: obj.x + obj.w, y: obj.y + obj.h },
          { x: obj.x, y: obj.y + obj.h },
        ];
        for (let i = 0; i < 4; i++) {
          const p = corners[i];
          const next = corners[(i + 1) % 4];
          segments.push({ a: p, b: next });
          const dp = dist(worldPt, p);
          if (dp < bestDist) {
            bestDist = dp;
            bestResult = { point: p, kind: 'endpoint' };
          }
        }
      } else if (obj.type === 'polygon' || obj.type === 'polyline') {
        const count = obj.type === 'polygon' || obj.closed ? obj.points.length : obj.points.length - 1;
        for (let i = 0; i < count; i++) {
          const p = obj.points[i];
          const next = obj.points[(i + 1) % obj.points.length];
          segments.push({ a: p, b: next });
          const dp = dist(worldPt, p);
          if (dp < bestDist) {
            bestDist = dp;
            bestResult = { point: p, kind: 'endpoint' };
          }
        }
        if (obj.type === 'polyline' && !obj.closed && obj.points.length > 0) {
          const last = obj.points[obj.points.length - 1];
          const dl = dist(worldPt, last);
          if (dl < bestDist) {
            bestDist = dl;
            bestResult = { point: last, kind: 'endpoint' };
          }
        }
      }
    }

    if (segments.length + circles.length <= 60) {
      for (let i = 0; i < segments.length; i++) {
        for (let j = i + 1; j < segments.length; j++) {
          const ix = segmentIntersection(segments[i].a, segments[i].b, segments[j].a, segments[j].b);
          if (ix) {
            const d = dist(worldPt, ix);
            if (d < bestDist) {
              bestDist = d;
              bestResult = { point: ix, kind: 'intersection' };
            }
          }
        }
        for (const circ of circles) {
          const ixs = segmentCircleIntersections(segments[i].a, segments[i].b, circ.c, circ.r);
          for (const ix of ixs) {
            const d = dist(worldPt, ix);
            if (d < bestDist) {
              bestDist = d;
              bestResult = { point: ix, kind: 'intersection' };
            }
          }
        }
      }
      for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
          const ixs = circleCircleIntersections(circles[i].c, circles[i].r, circles[j].c, circles[j].r);
          for (const ix of ixs) {
            const d = dist(worldPt, ix);
            if (d < bestDist) {
              bestDist = d;
              bestResult = { point: ix, kind: 'intersection' };
            }
          }
        }
      }
    }

    if (bestResult) return bestResult;
  }

  // 3. Grid snap
  if (options.snapGrid) {
    const step =
      options.background === 'grid-5mm' || options.background === 'millimeter'
        ? 5 * PX_PER_MM
        : PX_PER_CM;
    const gx = Math.round(worldPt.x / step) * step;
    const gy = Math.round(worldPt.y / step) * step;
    if (dist(worldPt, { x: gx, y: gy }) < threshold * 1.1) {
      return { point: { x: gx, y: gy }, kind: 'grid' };
    }
  }

  return { point: worldPt, kind: 'none' };
}

function normalizeAngle(a: number): number {
  let res = a % (Math.PI * 2);
  if (res < 0) res += Math.PI * 2;
  return res;
}

function isAngleInArc(angle: number, start: number, end: number): boolean {
  const a = normalizeAngle(angle);
  const s = normalizeAngle(start);
  const e = normalizeAngle(end);
  if (s <= e) return a >= s - 0.08 && a <= e + 0.08;
  return a >= s - 0.08 || a <= e + 0.08;
}

export function getObjectBounds(obj: BoardObject): BBox {
  switch (obj.type) {
    case 'point': {
      const r = obj.radius ?? 5;
      return { x: obj.x - r, y: obj.y - r, w: r * 2, h: r * 2, cx: obj.x, cy: obj.y };
    }
    case 'segment': {
      const x = Math.min(obj.x1, obj.x2);
      const y = Math.min(obj.y1, obj.y2);
      const w = Math.max(2, Math.abs(obj.x2 - obj.x1));
      const h = Math.max(2, Math.abs(obj.y2 - obj.y1));
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    case 'circle':
      return {
        x: obj.cx - obj.r,
        y: obj.cy - obj.r,
        w: obj.r * 2,
        h: obj.r * 2,
        cx: obj.cx,
        cy: obj.cy,
      };
    case 'ellipse':
      return {
        x: obj.cx - obj.rx,
        y: obj.cy - obj.ry,
        w: obj.rx * 2,
        h: obj.ry * 2,
        cx: obj.cx,
        cy: obj.cy,
      };
    case 'rectangle':
      return {
        x: obj.x,
        y: obj.y,
        w: obj.w,
        h: obj.h,
        cx: obj.x + obj.w / 2,
        cy: obj.y + obj.h / 2,
      };
    case 'angle':
      return {
        x: obj.cx - obj.r,
        y: obj.cy - obj.r,
        w: obj.r * 2,
        h: obj.r * 2,
        cx: obj.cx,
        cy: obj.cy,
      };
    case 'polygon':
    case 'polyline': {
      if (obj.points.length === 0) return { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 };
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of obj.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const w = Math.max(2, maxX - minX);
      const h = Math.max(2, maxY - minY);
      return { x: minX, y: minY, w, h, cx: minX + w / 2, cy: minY + h / 2 };
    }
    case 'freehand': {
      if (obj.points.length === 0) return { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 };
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of obj.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const w = Math.max(2, maxX - minX);
      const h = Math.max(2, maxY - minY);
      return { x: minX, y: minY, w, h, cx: minX + w / 2, cy: minY + h / 2 };
    }
    case 'dimension': {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const pts = [
        { x: obj.x1, y: obj.y1 },
        { x: obj.x2, y: obj.y2 },
        { x: obj.x1 + nx * obj.offset, y: obj.y1 + ny * obj.offset },
        { x: obj.x2 + nx * obj.offset, y: obj.y2 + ny * obj.offset },
      ];
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const maxX = Math.max(...xs);
      const maxY = Math.max(...ys);
      const w = Math.max(2, maxX - minX);
      const h = Math.max(2, maxY - minY);
      return { x: minX, y: minY, w, h, cx: minX + w / 2, cy: minY + h / 2 };
    }
    case 'text': {
      const lines = obj.text.split('\n');
      let w = 44;
      if (!obj.isKatex && typeof document !== 'undefined') {
        const canvas =
          (getObjectBounds as unknown as { _measureCanvas?: HTMLCanvasElement })._measureCanvas ??
          document.createElement('canvas');
        (getObjectBounds as unknown as { _measureCanvas?: HTMLCanvasElement })._measureCanvas = canvas;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const style = obj.fontStyle ?? 'normal';
          const weight = obj.fontWeight ?? 'normal';
          const family = obj.fontFamily ?? "'Inter', 'Segoe UI', system-ui, sans-serif";
          ctx.font = `${style} ${weight} ${obj.fontSize}px ${family}`;
          const maxLineW = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
          // Match KatexOverlay px-1.5 (12px)
          w = Math.max(32, Math.ceil(maxLineW) + 14);
        } else {
          const maxChars = Math.max(1, ...lines.map((l) => l.length));
          w = Math.max(44, maxChars * obj.fontSize * 0.58);
        }
      } else {
        const maxChars = Math.max(1, ...lines.map((l) => l.length));
        w = Math.max(44, maxChars * obj.fontSize * (obj.isKatex ? 0.65 : 0.58));
      }
      const lineH = obj.isKatex ? obj.fontSize * 1.45 : obj.fontSize * 1.35;
      const h = Math.max(24, Math.ceil(lines.length * lineH) + 6);
      // KatexOverlay renders at (x, y) anchored at top-left
      return {
        x: obj.x,
        y: obj.y,
        w,
        h,
        cx: obj.x + w / 2,
        cy: obj.y + h / 2,
      };
    }
    case 'image':
      return {
        x: obj.x,
        y: obj.y,
        w: obj.imgWidth,
        h: obj.imgHeight,
        cx: obj.x + obj.imgWidth / 2,
        cy: obj.y + obj.imgHeight / 2,
      };
  }
}

export function getSelectionBounds(objects: BoardObject[]): BBox | null {
  if (objects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const obj of objects) {
    const b = getObjectBounds(obj);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.w > maxX) maxX = b.x + b.w;
    if (b.y + b.h > maxY) maxY = b.y + b.h;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  return { x: minX, y: minY, w, h, cx: minX + w / 2, cy: minY + h / 2 };
}

export function hitTestObject(worldPt: Vec2, obj: BoardObject, tolerance: number): boolean {
  if (obj.visible === false) return false;
  switch (obj.type) {
    case 'point':
      return dist(worldPt, obj) <= tolerance + (obj.radius ?? 5);
    case 'segment': {
      const { extendStart, extendEnd } = getSegmentExtensions(obj);
      const a = { x: obj.x1, y: obj.y1 };
      const b = { x: obj.x2, y: obj.y2 };
      if (extendStart && extendEnd) {
        return distToLine(worldPt, a, b).distance <= tolerance;
      }
      if (!extendStart && extendEnd) {
        const res = distToLine(worldPt, a, b);
        return res.t >= -0.02 && res.distance <= tolerance;
      }
      if (extendStart && !extendEnd) {
        const res = distToLine(worldPt, a, b);
        return res.t <= 1.02 && res.distance <= tolerance;
      }
      return distToSegment(worldPt, a, b).distance <= tolerance;
    }
    case 'circle': {
      const dToCenter = dist(worldPt, { x: obj.cx, y: obj.cy });
      if (obj.fillColor && dToCenter <= obj.r) return true;
      const borderHit = Math.abs(dToCenter - obj.r) <= tolerance;
      if (!borderHit) return false;
      if (obj.startAngle !== undefined && obj.endAngle !== undefined) {
        const ang = Math.atan2(worldPt.y - obj.cy, worldPt.x - obj.cx);
        return isAngleInArc(ang, obj.startAngle, obj.endAngle);
      }
      return true;
    }
    case 'ellipse': {
      const localPt = obj.rotation
        ? rotatePoint(worldPt, { x: obj.cx, y: obj.cy }, -obj.rotation)
        : worldPt;
      const rx = Math.max(1, obj.rx);
      const ry = Math.max(1, obj.ry);
      const norm = ((localPt.x - obj.cx) ** 2) / (rx ** 2) + ((localPt.y - obj.cy) ** 2) / (ry ** 2);
      if (obj.fillColor && norm <= 1) return true;
      // Approximate distance to ellipse boundary
      const sqrtNorm = Math.sqrt(norm);
      if (sqrtNorm < 1e-6) return false;
      const approxDist = Math.abs(sqrtNorm - 1) * Math.min(rx, ry);
      return approxDist <= tolerance;
    }
    case 'rectangle': {
      const cx = obj.x + obj.w / 2;
      const cy = obj.y + obj.h / 2;
      const localPt = obj.rotation ? rotatePoint(worldPt, { x: cx, y: cy }, -obj.rotation) : worldPt;
      if (
        obj.fillColor &&
        localPt.x >= obj.x &&
        localPt.x <= obj.x + obj.w &&
        localPt.y >= obj.y &&
        localPt.y <= obj.y + obj.h
      ) {
        return true;
      }
      const corners = [
        { x: obj.x, y: obj.y },
        { x: obj.x + obj.w, y: obj.y },
        { x: obj.x + obj.w, y: obj.y + obj.h },
        { x: obj.x, y: obj.y + obj.h },
      ];
      for (let i = 0; i < 4; i++) {
        if (distToSegment(localPt, corners[i], corners[(i + 1) % 4]).distance <= tolerance) {
          return true;
        }
      }
      return false;
    }
    case 'angle': {
      const dToCenter = dist(worldPt, { x: obj.cx, y: obj.cy });
      const ang = Math.atan2(worldPt.y - obj.cy, worldPt.x - obj.cx);
      if (Math.abs(dToCenter - obj.r) <= tolerance && isAngleInArc(ang, obj.startAngle, obj.endAngle)) {
        return true;
      }
      const p1 = { x: obj.cx + Math.cos(obj.startAngle) * obj.r * 1.3, y: obj.cy + Math.sin(obj.startAngle) * obj.r * 1.3 };
      const p2 = { x: obj.cx + Math.cos(obj.endAngle) * obj.r * 1.3, y: obj.cy + Math.sin(obj.endAngle) * obj.r * 1.3 };
      return (
        distToSegment(worldPt, { x: obj.cx, y: obj.cy }, p1).distance <= tolerance ||
        distToSegment(worldPt, { x: obj.cx, y: obj.cy }, p2).distance <= tolerance
      );
    }
    case 'freehand': {
      for (let i = 0; i < obj.points.length - 1; i++) {
        if (distToSegment(worldPt, obj.points[i], obj.points[i + 1]).distance <= tolerance + obj.width / 2) {
          return true;
        }
      }
      return obj.points.length === 1 && dist(worldPt, obj.points[0]) <= tolerance + obj.width / 2;
    }
    case 'polygon': {
      if (obj.fillColor && pointInPolygon(worldPt, obj.points)) return true;
      for (let i = 0; i < obj.points.length; i++) {
        const a = obj.points[i];
        const b = obj.points[(i + 1) % obj.points.length];
        if (distToSegment(worldPt, a, b).distance <= tolerance) return true;
      }
      return false;
    }
    case 'polyline': {
      if (obj.points.length < 2) return false;
      const count = obj.closed ? obj.points.length : obj.points.length - 1;
      for (let i = 0; i < count; i++) {
        const a = obj.points[i];
        const b = obj.points[(i + 1) % obj.points.length];
        if (!obj.closed && i === 0 && obj.extendStart) {
          const res = distToLine(worldPt, a, b);
          if (res.t <= 1.02 && res.distance <= tolerance) return true;
        } else if (!obj.closed && i === count - 1 && obj.extendEnd) {
          const res = distToLine(worldPt, a, b);
          if (res.t >= -0.02 && res.distance <= tolerance) return true;
        } else if (distToSegment(worldPt, a, b).distance <= tolerance) {
          return true;
        }
      }
      return false;
    }
    case 'dimension': {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const a = { x: obj.x1 + nx * obj.offset, y: obj.y1 + ny * obj.offset };
      const b = { x: obj.x2 + nx * obj.offset, y: obj.y2 + ny * obj.offset };
      return distToSegment(worldPt, a, b).distance <= tolerance + 8;
    }
    case 'text': {
      const b = getObjectBounds(obj);
      return (
        worldPt.x >= b.x - tolerance &&
        worldPt.x <= b.x + b.w + tolerance &&
        worldPt.y >= b.y - tolerance &&
        worldPt.y <= b.y + b.h + tolerance
      );
    }
    case 'image':
      return (
        worldPt.x >= obj.x &&
        worldPt.x <= obj.x + obj.imgWidth &&
        worldPt.y >= obj.y &&
        worldPt.y <= obj.y + obj.imgHeight
      );
  }
}

export function marqueeIntersects(
  rect: { x: number; y: number; w: number; h: number },
  obj: BoardObject,
  encloseOnly = false
): boolean {
  if (obj.visible === false) return false;
  const b = getObjectBounds(obj);
  if (encloseOnly) {
    return (
      b.x >= rect.x &&
      b.y >= rect.y &&
      b.x + b.w <= rect.x + rect.w &&
      b.y + b.h <= rect.y + rect.h
    );
  }
  return !(
    b.x + b.w < rect.x ||
    b.x > rect.x + rect.w ||
    b.y + b.h < rect.y ||
    b.y > rect.y + rect.h
  );
}

function getObjectLassoSamplePoints(obj: BoardObject): Vec2[] {
  const b = getObjectBounds(obj);
  const center = { x: b.cx, y: b.cy };
  switch (obj.type) {
    case 'point':
      return [{ x: obj.x, y: obj.y }];
    case 'segment':
    case 'dimension':
      return [
        { x: obj.x1, y: obj.y1 },
        { x: (obj.x1 + obj.x2) / 2, y: (obj.y1 + obj.y2) / 2 },
        { x: obj.x2, y: obj.y2 },
      ];
    case 'freehand': {
      const step = Math.max(1, Math.floor(obj.points.length / 24));
      const pts: Vec2[] = [];
      for (let i = 0; i < obj.points.length; i += step) {
        pts.push({ x: obj.points[i].x, y: obj.points[i].y });
      }
      if (obj.points.length > 0) {
        const last = obj.points[obj.points.length - 1];
        pts.push({ x: last.x, y: last.y });
      }
      return pts;
    }
    case 'polyline':
    case 'polygon':
      return [...obj.points, center];
    case 'circle':
      return [
        center,
        { x: obj.cx + obj.r, y: obj.cy },
        { x: obj.cx - obj.r, y: obj.cy },
        { x: obj.cx, y: obj.cy + obj.r },
        { x: obj.cx, y: obj.cy - obj.r },
      ];
    case 'ellipse':
      return [
        center,
        { x: obj.cx + obj.rx, y: obj.cy },
        { x: obj.cx - obj.rx, y: obj.cy },
        { x: obj.cx, y: obj.cy + obj.ry },
        { x: obj.cx, y: obj.cy - obj.ry },
      ];
    case 'rectangle':
    case 'image':
    case 'text':
    case 'angle':
      return [
        center,
        { x: b.x, y: b.y },
        { x: b.x + b.w, y: b.y },
        { x: b.x + b.w, y: b.y + b.h },
        { x: b.x, y: b.y + b.h },
      ];
  }
}

export function lassoIntersects(lassoPts: Vec2[], obj: BoardObject): boolean {
  if (obj.visible === false || lassoPts.length < 3) return false;
  // Quick bounding-box reject
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of lassoPts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const b = getObjectBounds(obj);
  if (b.x + b.w < minX || b.x > maxX || b.y + b.h < minY || b.y > maxY) {
    return false;
  }
  const samples = getObjectLassoSamplePoints(obj);
  if (samples.some((pt) => pointInPolygon(pt, lassoPts))) {
    return true;
  }
  // Handle case where a small lasso is drawn entirely inside a large object's bounds
  return lassoPts.some(
    (lp) => lp.x >= b.x && lp.x <= b.x + b.w && lp.y >= b.y && lp.y <= b.y + b.h
  );
}

export function translateObject(obj: BoardObject, dx: number, dy: number): BoardObject {
  const eraseStrokes = obj.eraseStrokes?.map((es) => ({
    ...es,
    points: es.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  }));
  const base = eraseStrokes ? { ...obj, eraseStrokes } : obj;

  switch (base.type) {
    case 'point':
    case 'text':
    case 'image':
      return { ...base, x: base.x + dx, y: base.y + dy };
    case 'rectangle':
      return { ...base, x: base.x + dx, y: base.y + dy };
    case 'circle':
    case 'ellipse':
    case 'angle':
      return { ...base, cx: base.cx + dx, cy: base.cy + dy };
    case 'segment':
    case 'dimension':
      return { ...base, x1: base.x1 + dx, y1: base.y1 + dy, x2: base.x2 + dx, y2: base.y2 + dy };
    case 'polygon':
    case 'polyline':
      return { ...base, points: base.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
    case 'freehand':
      return { ...base, points: base.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) };
  }
}

export function scaleObjectInBounds(
  obj: BoardObject,
  oldB: BBox,
  newB: BBox
): BoardObject {
  const sx = oldB.w > 1e-4 ? newB.w / oldB.w : 1;
  const sy = oldB.h > 1e-4 ? newB.h / oldB.h : 1;
  const mapX = (x: number) => newB.x + (x - oldB.x) * sx;
  const mapY = (y: number) => newB.y + (y - oldB.y) * sy;

  switch (obj.type) {
    case 'point':
      return { ...obj, x: mapX(obj.x), y: mapY(obj.y) };
    case 'rectangle':
      return {
        ...obj,
        x: mapX(obj.x),
        y: mapY(obj.y),
        w: Math.max(4, obj.w * sx),
        h: Math.max(4, obj.h * sy),
      };
    case 'circle':
      return {
        ...obj,
        cx: mapX(obj.cx),
        cy: mapY(obj.cy),
        r: Math.max(4, obj.r * ((sx + sy) / 2)),
      };
    case 'ellipse':
      return {
        ...obj,
        cx: mapX(obj.cx),
        cy: mapY(obj.cy),
        rx: Math.max(4, obj.rx * sx),
        ry: Math.max(4, obj.ry * sy),
      };
    case 'angle':
      return {
        ...obj,
        cx: mapX(obj.cx),
        cy: mapY(obj.cy),
        r: Math.max(10, obj.r * ((sx + sy) / 2)),
      };
    case 'segment':
    case 'dimension':
      return {
        ...obj,
        x1: mapX(obj.x1),
        y1: mapY(obj.y1),
        x2: mapX(obj.x2),
        y2: mapY(obj.y2),
      };
    case 'polygon':
    case 'polyline':
      return {
        ...obj,
        points: obj.points.map((p) => ({ x: mapX(p.x), y: mapY(p.y) })),
      };
    case 'freehand':
      return {
        ...obj,
        points: obj.points.map((p) => ({ ...p, x: mapX(p.x), y: mapY(p.y) })),
      };
    case 'text': {
      const factor = Math.abs(sy - 1) >= Math.abs(sx - 1) ? sy : sx;
      return {
        ...obj,
        x: mapX(obj.x),
        y: mapY(obj.y),
        fontSize: Math.max(10, Math.min(96, Math.round(obj.fontSize * Math.max(0.5, factor)))),
      };
    }
    case 'image':
      return {
        ...obj,
        x: mapX(obj.x),
        y: mapY(obj.y),
        imgWidth: Math.max(16, obj.imgWidth * sx),
        imgHeight: Math.max(16, obj.imgHeight * sy),
      };
  }
}

export function rotateObjectAround(obj: BoardObject, center: Vec2, dAngle: number): BoardObject {
  switch (obj.type) {
    case 'rectangle':
    case 'ellipse':
      return { ...obj, rotation: (obj.rotation ?? 0) + dAngle };
    case 'segment': {
      const p1 = rotatePoint({ x: obj.x1, y: obj.y1 }, center, dAngle);
      const p2 = rotatePoint({ x: obj.x2, y: obj.y2 }, center, dAngle);
      return { ...obj, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    }
    case 'polygon':
    case 'polyline':
      return { ...obj, points: obj.points.map((p) => rotatePoint(p, center, dAngle)) };
    case 'freehand':
      return {
        ...obj,
        points: obj.points.map((p) => {
          const rp = rotatePoint(p, center, dAngle);
          return { ...p, x: rp.x, y: rp.y };
        }),
      };
    case 'angle':
      return { ...obj, startAngle: obj.startAngle + dAngle, endAngle: obj.endAngle + dAngle };
    default:
      return obj;
  }
}

export function getEditableVertices(obj: BoardObject): Vec2[] {
  if (obj.type === 'segment') {
    return [
      { x: obj.x1, y: obj.y1 },
      { x: obj.x2, y: obj.y2 },
    ];
  }
  if (obj.type === 'polygon' || obj.type === 'polyline') {
    return obj.points;
  }
  if (obj.type === 'angle') {
    return [
      { x: obj.cx + Math.cos(obj.startAngle) * obj.r, y: obj.cy + Math.sin(obj.startAngle) * obj.r },
      { x: obj.cx + Math.cos(obj.endAngle) * obj.r, y: obj.cy + Math.sin(obj.endAngle) * obj.r },
    ];
  }
  return [];
}

export function updateEditableVertex(obj: BoardObject, index: number, pt: Vec2): BoardObject {
  if (obj.type === 'segment') {
    if (index === 0) return { ...obj, x1: pt.x, y1: pt.y };
    return { ...obj, x2: pt.x, y2: pt.y };
  }
  if (obj.type === 'polygon' || obj.type === 'polyline') {
    const next = obj.points.map((p, i) => (i === index ? pt : p));
    return { ...obj, points: next };
  }
  if (obj.type === 'angle') {
    const ang = Math.atan2(pt.y - obj.cy, pt.x - obj.cx);
    if (index === 0) return { ...obj, startAngle: ang };
    return { ...obj, endAngle: ang };
  }
  return obj;
}

export interface AlignmentGuide {
  axis: 'x' | 'y';
  pos: number;
}

export function computeAlignmentGuides(
  movingBounds: BBox,
  otherObjects: BoardObject[],
  threshold: number
): { dx: number; dy: number; guides: AlignmentGuide[] } {
  let bestDx = 0;
  let bestDy = 0;
  let minDx = threshold;
  let minDy = threshold;
  const guides: AlignmentGuide[] = [];

  const mXs = [movingBounds.x, movingBounds.cx, movingBounds.x + movingBounds.w];
  const mYs = [movingBounds.y, movingBounds.cy, movingBounds.y + movingBounds.h];

  let snapXVal: number | null = null;
  let snapYVal: number | null = null;

  for (const obj of otherObjects) {
    if (obj.visible === false) continue;
    const b = getObjectBounds(obj);
    const oXs = [b.x, b.cx, b.x + b.w];
    const oYs = [b.y, b.cy, b.y + b.h];

    for (const mx of mXs) {
      for (const ox of oXs) {
        const d = Math.abs(ox - mx);
        if (d < minDx) {
          minDx = d;
          bestDx = ox - mx;
          snapXVal = ox;
        }
      }
    }
    for (const my of mYs) {
      for (const oy of oYs) {
        const d = Math.abs(oy - my);
        if (d < minDy) {
          minDy = d;
          bestDy = oy - my;
          snapYVal = oy;
        }
      }
    }
  }

  if (snapXVal !== null) guides.push({ axis: 'x', pos: snapXVal });
  if (snapYVal !== null) guides.push({ axis: 'y', pos: snapYVal });

  return { dx: bestDx, dy: bestDy, guides };
}

/** Smooths freehand points using simple moving average while preserving endpoints & pressure. */
export function smoothFreehandPoints(points: StrokePoint[], iterations = 2): StrokePoint[] {
  if (points.length <= 2) return points;
  let current = points;
  for (let iter = 0; iter < iterations; iter++) {
    const next: StrokePoint[] = [current[0]];
    for (let i = 1; i < current.length - 1; i++) {
      next.push({
        x: current[i - 1].x * 0.25 + current[i].x * 0.5 + current[i + 1].x * 0.25,
        y: current[i - 1].y * 0.25 + current[i].y * 0.5 + current[i + 1].y * 0.25,
        pressure: current[i].pressure,
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

/** Resolves whether start and end sides of a SegmentObj extend infinitely. */
export function getSegmentExtensions(
  obj: Pick<SegmentObj, 'kind' | 'extendStart' | 'extendEnd'>
): { extendStart: boolean; extendEnd: boolean } {
  if (obj.kind === 'line') return { extendStart: true, extendEnd: true };
  if (obj.kind === 'arrow') return { extendStart: false, extendEnd: false };
  if (obj.kind === 'ray') {
    const hasExplicit = obj.extendStart !== undefined || obj.extendEnd !== undefined;
    return hasExplicit
      ? { extendStart: Boolean(obj.extendStart), extendEnd: Boolean(obj.extendEnd) }
      : { extendStart: false, extendEnd: true };
  }
  return { extendStart: Boolean(obj.extendStart), extendEnd: Boolean(obj.extendEnd) };
}

/** Returns an updated SegmentObj with the specified start/end infinite extensions. */
export function withSegmentExtensions(
  obj: SegmentObj,
  extendStart: boolean,
  extendEnd: boolean
): SegmentObj {
  if (obj.kind === 'arrow') {
    return { ...obj, extendStart: false, extendEnd: false };
  }
  const kind: SegmentObj['kind'] =
    extendStart && extendEnd ? 'line' : extendStart || extendEnd ? 'ray' : 'segment';
  return { ...obj, kind, extendStart, extendEnd };
}

/**
 * Returns world-space directional extend handles for a selected segment or open polyline.
 * Dragging these handles extends/shortens the segment strictly along its existing direction.
 */
export function getSegmentExtendHandles(
  obj: BoardObject,
  zoom: number
): Array<{ end: 'start' | 'end'; pt: Vec2; dir: Vec2 }> {
  const offset = 22 / Math.max(0.2, zoom);
  const handles: Array<{ end: 'start' | 'end'; pt: Vec2; dir: Vec2 }> = [];

  if (obj.type === 'segment') {
    const dx = obj.x2 - obj.x1;
    const dy = obj.y2 - obj.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return handles;
    const ux = dx / len;
    const uy = dy / len;
    const { extendStart, extendEnd } = getSegmentExtensions(obj);
    if (!extendStart) {
      handles.push({
        end: 'start',
        pt: { x: obj.x1 - ux * offset, y: obj.y1 - uy * offset },
        dir: { x: -ux, y: -uy },
      });
    }
    if (!extendEnd) {
      handles.push({
        end: 'end',
        pt: { x: obj.x2 + ux * offset, y: obj.y2 + uy * offset },
        dir: { x: ux, y: uy },
      });
    }
    return handles;
  }

  if (obj.type === 'polyline' && !obj.closed && obj.points.length >= 2) {
    const p0 = obj.points[0];
    const p1 = obj.points[1];
    const d0 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    if (d0 >= 1 && !obj.extendStart) {
      const ux = (p0.x - p1.x) / d0;
      const uy = (p0.y - p1.y) / d0;
      handles.push({
        end: 'start',
        pt: { x: p0.x + ux * offset, y: p0.y + uy * offset },
        dir: { x: ux, y: uy },
      });
    }
    const pn1 = obj.points[obj.points.length - 2];
    const pn = obj.points[obj.points.length - 1];
    const dn = Math.hypot(pn.x - pn1.x, pn.y - pn1.y);
    if (dn >= 1 && !obj.extendEnd) {
      const ux = (pn.x - pn1.x) / dn;
      const uy = (pn.y - pn1.y) / dn;
      handles.push({
        end: 'end',
        pt: { x: pn.x + ux * offset, y: pn.y + uy * offset },
        dir: { x: ux, y: uy },
      });
    }
  }

  return handles;
}

/** Projects `target` onto the line defined by `a -> b`, clamping to keep minimum length. */
export function projectPointCollinear(
  a: Vec2,
  b: Vec2,
  end: 'start' | 'end',
  target: Vec2,
  minLen = 8
): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return end === 'start' ? a : b;
  const ux = dx / len;
  const uy = dy / len;

  if (end === 'end') {
    const t = Math.max(minLen, (target.x - a.x) * ux + (target.y - a.y) * uy);
    return { x: a.x + ux * t, y: a.y + uy * t };
  }
  const t = Math.max(minLen, (b.x - target.x) * ux + (b.y - target.y) * uy);
  return { x: b.x - ux * t, y: b.y - uy * t };
}

/**
 * Merges 2+ segments and/or polylines into a single unified object
 * (a single SegmentObj if collinear, or a PolylineObj otherwise).
 */
export function mergeSegments(
  items: Array<SegmentObj | PolylineObj>,
  newId: string
): SegmentObj | PolylineObj | null {
  if (items.length < 2) return null;

  const chains: Vec2[][] = items.map((item) => {
    if (item.type === 'segment') {
      return [
        { x: item.x1, y: item.y1 },
        { x: item.x2, y: item.y2 },
      ];
    }
    const pts = item.points.map((p) => ({ x: p.x, y: p.y }));
    if (item.closed && pts.length >= 2) {
      pts.push({ x: pts[0].x, y: pts[0].y });
    }
    return pts;
  });

  const remaining = chains.slice(1);
  let merged = [...chains[0]];
  const snapTol = 16;

  while (remaining.length > 0) {
    const head = merged[0];
    const tail = merged[merged.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    let mode: 'tail-start' | 'tail-end' | 'head-end' | 'head-start' = 'tail-start';

    for (let i = 0; i < remaining.length; i++) {
      const c = remaining[i];
      const cStart = c[0];
      const cEnd = c[c.length - 1];

      const dTailStart = dist(tail, cStart);
      if (dTailStart < bestDist) {
        bestDist = dTailStart;
        bestIdx = i;
        mode = 'tail-start';
      }
      const dTailEnd = dist(tail, cEnd);
      if (dTailEnd < bestDist) {
        bestDist = dTailEnd;
        bestIdx = i;
        mode = 'tail-end';
      }
      const dHeadEnd = dist(head, cEnd);
      if (dHeadEnd < bestDist) {
        bestDist = dHeadEnd;
        bestIdx = i;
        mode = 'head-end';
      }
      const dHeadStart = dist(head, cStart);
      if (dHeadStart < bestDist) {
        bestDist = dHeadStart;
        bestIdx = i;
        mode = 'head-start';
      }
    }

    const chosen = remaining.splice(bestIdx, 1)[0];
    if (mode === 'tail-start') {
      if (bestDist <= snapTol) {
        merged = [...merged, ...chosen.slice(1)];
      } else {
        merged = [...merged, ...chosen];
      }
    } else if (mode === 'tail-end') {
      const rev = [...chosen].reverse();
      if (bestDist <= snapTol) {
        merged = [...merged, ...rev.slice(1)];
      } else {
        merged = [...merged, ...rev];
      }
    } else if (mode === 'head-end') {
      if (bestDist <= snapTol) {
        merged = [...chosen.slice(0, -1), ...merged];
      } else {
        merged = [...chosen, ...merged];
      }
    } else {
      const rev = [...chosen].reverse();
      if (bestDist <= snapTol) {
        merged = [...rev.slice(0, -1), ...merged];
      } else {
        merged = [...rev, ...merged];
      }
    }
  }

  // Simplify collinear intermediate points where B lies on segment AC
  const simplified: Vec2[] = [];
  for (const pt of merged) {
    if (simplified.length >= 2) {
      const a = simplified[simplified.length - 2];
      const b = simplified[simplified.length - 1];
      const res = distToLine(b, a, pt);
      if (res.distance < 1.5 && res.t >= -0.05 && res.t <= 1.05) {
        simplified[simplified.length - 1] = pt;
        continue;
      }
    }
    simplified.push(pt);
  }

  const first = items[0];
  const baseProps = {
    id: newId,
    color: first.color,
    width: first.width,
    dashed: first.dashed,
    strokeStyle: first.strokeStyle,
    opacity: first.opacity,
    showEndpoints: items.some((it) => it.showEndpoints),
    showLength: items.some((it) => it.showLength),
  };

  if (simplified.length === 2) {
    return {
      ...baseProps,
      type: 'segment',
      kind: 'segment',
      x1: simplified[0].x,
      y1: simplified[0].y,
      x2: simplified[1].x,
      y2: simplified[1].y,
    };
  }

  let closed = false;
  if (simplified.length >= 4 && dist(simplified[0], simplified[simplified.length - 1]) <= 12) {
    simplified.pop();
    closed = true;
  }

  return {
    ...baseProps,
    type: 'polyline',
    points: simplified,
    closed,
  };
}

/**
 * Splits a PolylineObj into individual SegmentObj items, or splits a single
 * SegmentObj at its midpoint into two SegmentObj items.
 */
export function splitLinearObject(
  obj: SegmentObj | PolylineObj,
  idPrefix: string
): SegmentObj[] {
  const baseProps = {
    color: obj.color,
    width: obj.width,
    dashed: obj.dashed,
    strokeStyle: obj.strokeStyle,
    opacity: obj.opacity,
    showEndpoints: obj.showEndpoints,
    showLength: obj.showLength,
  };

  if (obj.type === 'segment') {
    const mx = (obj.x1 + obj.x2) / 2;
    const my = (obj.y1 + obj.y2) / 2;
    const { extendStart, extendEnd } = getSegmentExtensions(obj);
    const first = withSegmentExtensions(
      {
        ...baseProps,
        id: `${idPrefix}-0`,
        type: 'segment',
        kind: 'segment',
        x1: obj.x1,
        y1: obj.y1,
        x2: mx,
        y2: my,
        tickMarks: obj.tickMarks,
      },
      extendStart,
      false
    );
    const second = withSegmentExtensions(
      {
        ...baseProps,
        id: `${idPrefix}-1`,
        type: 'segment',
        kind: 'segment',
        x1: mx,
        y1: my,
        x2: obj.x2,
        y2: obj.y2,
        tickMarks: obj.tickMarks,
      },
      false,
      extendEnd
    );
    return [first, second];
  }

  const pts = obj.points;
  if (pts.length < 2) return [];
  const count = obj.closed ? pts.length : pts.length - 1;
  const result: SegmentObj[] = [];

  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const extStart = !obj.closed && i === 0 && Boolean(obj.extendStart);
    const extEnd = !obj.closed && i === count - 1 && Boolean(obj.extendEnd);
    result.push(
      withSegmentExtensions(
        {
          ...baseProps,
          id: `${idPrefix}-${i}`,
          type: 'segment',
          kind: 'segment',
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
        },
        extStart,
        extEnd
      )
    );
  }

  return result;
}
