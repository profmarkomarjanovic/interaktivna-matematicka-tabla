import {
  BackgroundType,
  BoardObject,
  Camera,
  InstrumentsState,
  PX_PER_CM,
  PX_PER_MM,
  SnapResult,
  StrokePoint,
  Vec2,
} from './types';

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

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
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
    const height = base * Math.tan(Math.PI / 3); // 30-60-90 triangle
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
      if (obj.type === 'point') {
        const d = dist(worldPt, obj);
        if (d < bestDist) {
          bestDist = d;
          bestResult = { point: { x: obj.x, y: obj.y }, kind: 'endpoint', label: obj.label };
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
      } else if (obj.type === 'polygon') {
        for (let i = 0; i < obj.points.length; i++) {
          const p = obj.points[i];
          const next = obj.points[(i + 1) % obj.points.length];
          segments.push({ a: p, b: next });
          const dp = dist(worldPt, p);
          if (dp < bestDist) {
            bestDist = dp;
            bestResult = { point: p, kind: 'endpoint' };
          }
        }
      }
    }

    // Intersections (limit to reasonable count for 60fps)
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

export function hitTestObject(worldPt: Vec2, obj: BoardObject, tolerance: number): boolean {
  switch (obj.type) {
    case 'point':
      return dist(worldPt, obj) <= tolerance + (obj.radius ?? 5);
    case 'segment': {
      if (obj.kind === 'line') {
        return distToLine(worldPt, { x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }).distance <= tolerance;
      }
      if (obj.kind === 'ray') {
        const res = distToLine(worldPt, { x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 });
        return res.t >= 0 && res.distance <= tolerance;
      }
      return distToSegment(worldPt, { x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }).distance <= tolerance;
    }
    case 'circle': {
      const d = Math.abs(dist(worldPt, { x: obj.cx, y: obj.cy }) - obj.r);
      return d <= tolerance;
    }
    case 'freehand': {
      for (let i = 0; i < obj.points.length - 1; i++) {
        if (distToSegment(worldPt, obj.points[i], obj.points[i + 1]).distance <= tolerance + obj.width / 2) {
          return true;
        }
      }
      return obj.points.length === 1 && dist(worldPt, obj.points[0]) <= tolerance;
    }
    case 'polygon': {
      for (let i = 0; i < obj.points.length; i++) {
        const a = obj.points[i];
        const b = obj.points[(i + 1) % obj.points.length];
        if (distToSegment(worldPt, a, b).distance <= tolerance) return true;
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
      const approxW = Math.max(40, obj.text.length * obj.fontSize * 0.6);
      const approxH = obj.fontSize * 1.6;
      return (
        worldPt.x >= obj.x - 8 &&
        worldPt.x <= obj.x + approxW + 8 &&
        worldPt.y >= obj.y - approxH &&
        worldPt.y <= obj.y + 8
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
