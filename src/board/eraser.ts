import { dist, distToSegment, hitTestObject } from './geometry';
import { BoardObject, EraseStroke, FreehandObj, StrokePoint, Vec2 } from './types';

function lerpStrokePoint(a: StrokePoint, b: StrokePoint, t: number): StrokePoint {
  const pressure =
    a.pressure !== undefined && b.pressure !== undefined
      ? a.pressure + (b.pressure - a.pressure) * t
      : a.pressure ?? b.pressure;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    ...(pressure !== undefined ? { pressure } : {}),
  };
}

/**
 * Clips a list of polyline chains against a single circle (center, radius),
 * returning only the portions outside the circle.
 */
function clipChainsByCircle(
  chains: StrokePoint[][],
  center: Vec2,
  radius: number
): { chains: StrokePoint[][]; modified: boolean } {
  const r2 = radius * radius;
  const result: StrokePoint[][] = [];
  let modified = false;

  for (const chain of chains) {
    if (chain.length === 0) continue;
    if (chain.length === 1) {
      if (dist(chain[0], center) > radius) {
        result.push(chain);
      } else {
        modified = true;
      }
      continue;
    }

    let current: StrokePoint[] = [];

    for (let i = 0; i < chain.length - 1; i++) {
      const p0 = chain[i];
      const p1 = chain[i + 1];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const fx = p0.x - center.x;
      const fy = p0.y - center.y;

      const A = dx * dx + dy * dy;
      const B = 2 * (fx * dx + fy * dy);
      const C = fx * fx + fy * fy - r2;

      if (A < 1e-9) {
        if (C > 0) {
          if (current.length === 0) current.push(p0);
          current.push(p1);
        } else {
          modified = true;
          if (current.length >= 2) result.push(current);
          current = [];
        }
        continue;
      }

      const disc = B * B - 4 * A * C;
      if (disc <= 0) {
        // Entire segment is outside (or tangent)
        if (current.length === 0) current.push(p0);
        current.push(p1);
        continue;
      }

      const sqrtDisc = Math.sqrt(disc);
      const t1 = (-B - sqrtDisc) / (2 * A);
      const t2 = (-B + sqrtDisc) / (2 * A);

      // Entire segment is inside the circle
      if (t1 <= 0 && t2 >= 1) {
        modified = true;
        if (current.length >= 2) result.push(current);
        current = [];
        continue;
      }

      // Entire segment is outside [0, 1]
      if (t2 <= 0 || t1 >= 1) {
        if (current.length === 0) current.push(p0);
        current.push(p1);
        continue;
      }

      modified = true;

      // Portion before t1: [0, min(1, t1)]
      if (t1 > 1e-4) {
        const endPt = lerpStrokePoint(p0, p1, Math.min(1, t1));
        if (current.length === 0) current.push(p0);
        current.push(endPt);
      }

      // Close current chain at the entry into the circle
      if (current.length >= 2) {
        result.push(current);
      }
      current = [];

      // Portion after t2: [max(0, t2), 1]
      if (t2 < 1 - 1e-4) {
        const startPt = lerpStrokePoint(p0, p1, Math.max(0, t2));
        current = [startPt, p1];
      }
    }

    if (current.length >= 2) {
      result.push(current);
    }
  }

  return { chains: result, modified };
}

/**
 * Splits/clips a FreehandObj against an eraser capsule from `a` to `b` with `radius`.
 */
export function eraseFreehandBySegment(
  obj: FreehandObj,
  a: Vec2,
  b: Vec2,
  radius: number,
  idSeed: string
): { pieces: FreehandObj[]; changed: boolean } {
  const segLen = dist(a, b);
  const step = Math.max(1, radius * 0.35);
  const steps = Math.max(1, Math.ceil(segLen / step));

  let chains: StrokePoint[][] = [obj.points];
  let anyModified = false;

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 0 : s / steps;
    const center = {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
    const { chains: nextChains, modified } = clipChainsByCircle(chains, center, radius);
    if (modified) anyModified = true;
    chains = nextChains;
    if (chains.length === 0) break;
  }

  if (!anyModified) {
    return { pieces: [obj], changed: false };
  }

  const pieces: FreehandObj[] = chains.map((pts, idx) => ({
    ...obj,
    id: chains.length === 1 && idx === 0 ? obj.id : `${obj.id}-${idSeed}-${idx}`,
    points: pts,
  }));

  return { pieces, changed: true };
}

function capsuleHitsObject(a: Vec2, b: Vec2, radius: number, obj: BoardObject): boolean {
  const segLen = dist(a, b);
  const step = Math.max(2, radius * 0.5);
  const steps = Math.max(1, Math.ceil(segLen / step));
  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 0 : s / steps;
    const pt = {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
    if (hitTestObject(pt, obj, radius)) {
      return true;
    }
  }
  return false;
}

function appendEraseStroke(
  existing: EraseStroke[] | undefined,
  a: Vec2,
  b: Vec2,
  radius: number
): EraseStroke[] {
  const list = existing ? [...existing] : [];
  const last = list[list.length - 1];
  if (last && Math.abs(last.radius - radius) < 1e-3 && last.points.length > 0) {
    const lastPt = last.points[last.points.length - 1];
    if (Math.hypot(lastPt.x - a.x, lastPt.y - a.y) < 1e-2) {
      list[list.length - 1] = {
        ...last,
        points: [...last.points, b],
      };
      return list;
    }
  }
  const pts = Math.hypot(b.x - a.x, b.y - a.y) < 1e-4 ? [a] : [a, b];
  list.push({ points: pts, radius });
  return list;
}

/**
 * Applies a real partial eraser along segment [a, b] with world-space `radius`
 * to all objects on the board.
 * - Freehand strokes are split/clipped cleanly at the eraser boundary.
 * - Points are deleted when hit.
 * - Shapes, text, and images record partial `eraseStrokes` masks so only the erased part disappears.
 */
export function eraseFromObjects(
  objects: BoardObject[],
  a: Vec2,
  b: Vec2,
  radius: number
): { objects: BoardObject[]; changed: boolean } {
  let changed = false;
  const next: BoardObject[] = [];
  const idSeed = `e${Date.now().toString(36)}`;

  for (const obj of objects) {
    if (obj.visible === false || obj.locked) {
      next.push(obj);
      continue;
    }

    if (obj.type === 'freehand') {
      const { pieces, changed: fhChanged } = eraseFreehandBySegment(obj, a, b, radius, idSeed);
      if (fhChanged) changed = true;
      next.push(...pieces);
      continue;
    }

    if (obj.type === 'point') {
      const r = obj.radius ?? 4.5;
      if (distToSegment({ x: obj.x, y: obj.y }, a, b).distance <= radius + r) {
        changed = true;
        continue;
      }
      next.push(obj);
      continue;
    }

    if (capsuleHitsObject(a, b, radius, obj)) {
      changed = true;
      next.push({
        ...obj,
        eraseStrokes: appendEraseStroke(obj.eraseStrokes, a, b, radius),
      });
      continue;
    }

    next.push(obj);
  }

  return { objects: next, changed };
}
