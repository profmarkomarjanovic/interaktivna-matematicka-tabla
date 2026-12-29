import { getSegmentExtensions, pointInPolygon, rotatePoint } from './geometry';
import { AngleObj, BoardObject, RectangleObj, Vec2 } from './types';

export interface ObstacleSegment {
  a: Vec2;
  b: Vec2;
  halfWidth: number;
}

export interface ObstacleCircle {
  cx: number;
  cy: number;
  r: number;
  halfWidth: number;
}

export interface BoardObstacles {
  segments: ObstacleSegment[];
  circles: ObstacleCircle[];
}

export interface LabelBox {
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
}

function segmentIntersectsAABB(
  a: Vec2,
  b: Vec2,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): boolean {
  if (
    Math.max(a.x, b.x) < minX ||
    Math.min(a.x, b.x) > maxX ||
    Math.max(a.y, b.y) < minY ||
    Math.min(a.y, b.y) > maxY
  ) {
    return false;
  }

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;

  const checks: Array<[number, number]> = [
    [-dx, a.x - minX],
    [dx, maxX - a.x],
    [-dy, a.y - minY],
    [dy, maxY - a.y],
  ];

  for (let i = 0; i < 4; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }

  return t0 <= t1;
}

function circleRingIntersectsAABB(
  cx: number,
  cy: number,
  r: number,
  pad: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): boolean {
  const px = Math.max(minX, Math.min(cx, maxX));
  const py = Math.max(minY, Math.min(cy, maxY));
  const minD = Math.hypot(cx - px, cy - py);

  const fx = Math.abs(cx - minX) > Math.abs(cx - maxX) ? minX : maxX;
  const fy = Math.abs(cy - minY) > Math.abs(cy - maxY) ? minY : maxY;
  const maxD = Math.hypot(cx - fx, cy - fy);

  return minD <= r + pad && maxD >= r - pad;
}

function boxesOverlap(a: LabelBox, b: LabelBox, pad = 3): boolean {
  return (
    Math.abs(a.cx - b.cx) < a.halfW + b.halfW + pad &&
    Math.abs(a.cy - b.cy) < a.halfH + b.halfH + pad
  );
}

export function extractBoardObstacles(objects: BoardObject[]): BoardObstacles {
  const segments: ObstacleSegment[] = [];
  const circles: ObstacleCircle[] = [];

  for (const obj of objects) {
    if (obj.visible === false) continue;

    if (obj.type === 'segment') {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy);
      const hw = Math.max(1, obj.width / 2);
      const { extendStart, extendEnd } = getSegmentExtensions(obj);
      const a =
        extendStart && len > 0.1
          ? { x: obj.x1 - (dx / len) * 5000, y: obj.y1 - (dy / len) * 5000 }
          : { x: obj.x1, y: obj.y1 };
      const b =
        extendEnd && len > 0.1
          ? { x: obj.x1 + (dx / len) * 5000, y: obj.y1 + (dy / len) * 5000 }
          : { x: obj.x2, y: obj.y2 };
      segments.push({ a, b, halfWidth: hw });

      if (obj.tickMarks && obj.tickMarks > 0 && len > 10) {
        const mx = (obj.x1 + obj.x2) / 2;
        const my = (obj.y1 + obj.y2) / 2;
        const nx = -dy / len;
        const ny = dx / len;
        segments.push({
          a: { x: mx - nx * 8, y: my - ny * 8 },
          b: { x: mx + nx * 8, y: my + ny * 8 },
          halfWidth: 4,
        });
      }
    } else if (obj.type === 'polygon' && obj.points.length >= 2) {
      const hw = Math.max(1, obj.width / 2);
      for (let i = 0; i < obj.points.length; i++) {
        const a = obj.points[i];
        const b = obj.points[(i + 1) % obj.points.length];
        segments.push({ a, b, halfWidth: hw });
      }
    } else if (obj.type === 'polyline' && obj.points.length >= 2) {
      const hw = Math.max(1, obj.width / 2);
      const pts = obj.points;
      for (let i = 0; i < pts.length - 1; i++) {
        let a = pts[i];
        let b = pts[i + 1];
        if (!obj.closed && i === 0 && obj.extendStart) {
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const len = Math.hypot(dx, dy);
          if (len > 0.1) a = { x: a.x + (dx / len) * 5000, y: a.y + (dy / len) * 5000 };
        }
        if (!obj.closed && i === pts.length - 2 && obj.extendEnd) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy);
          if (len > 0.1) b = { x: b.x + (dx / len) * 5000, y: b.y + (dy / len) * 5000 };
        }
        segments.push({ a, b, halfWidth: hw });
      }
      if (obj.closed && pts.length >= 3) {
        segments.push({ a: pts[pts.length - 1], b: pts[0], halfWidth: hw });
      }
    } else if (obj.type === 'rectangle') {
      const hw = Math.max(1, obj.width / 2);
      const cx = obj.x + obj.w / 2;
      const cy = obj.y + obj.h / 2;
      const corners = [
        { x: obj.x, y: obj.y },
        { x: obj.x + obj.w, y: obj.y },
        { x: obj.x + obj.w, y: obj.y + obj.h },
        { x: obj.x, y: obj.y + obj.h },
      ].map((c) => (obj.rotation ? rotatePoint(c, { x: cx, y: cy }, obj.rotation) : c));
      for (let i = 0; i < 4; i++) {
        segments.push({ a: corners[i], b: corners[(i + 1) % 4], halfWidth: hw });
      }
    } else if (obj.type === 'angle') {
      const hw = Math.max(1, obj.width / 2);
      const armLen = obj.r * 1.35;
      segments.push({
        a: { x: obj.cx, y: obj.cy },
        b: {
          x: obj.cx + Math.cos(obj.startAngle) * armLen,
          y: obj.cy + Math.sin(obj.startAngle) * armLen,
        },
        halfWidth: hw,
      });
      segments.push({
        a: { x: obj.cx, y: obj.cy },
        b: {
          x: obj.cx + Math.cos(obj.endAngle) * armLen,
          y: obj.cy + Math.sin(obj.endAngle) * armLen,
        },
        halfWidth: hw,
      });
      circles.push({ cx: obj.cx, cy: obj.cy, r: obj.r, halfWidth: hw });
    } else if (obj.type === 'circle') {
      circles.push({
        cx: obj.cx,
        cy: obj.cy,
        r: obj.r,
        halfWidth: Math.max(1, obj.width / 2),
      });
    } else if (obj.type === 'dimension') {
      segments.push({
        a: { x: obj.x1, y: obj.y1 },
        b: { x: obj.x2, y: obj.y2 },
        halfWidth: 1,
      });
    }
  }

  return { segments, circles };
}

export interface PointLabelPlacementOptions {
  preferredAngles?: number[];
  polygonPoints?: Vec2[];
  minRadius?: number;
  lineMargin?: number;
}

export interface EdgeLabelPlacementOptions {
  offset?: number;
  preferredSide?: 1 | -1;
  polygonPoints?: Vec2[];
  lineMargin?: number;
}

export class LabelPlacementContext {
  private obstacles: BoardObstacles;
  private placedBoxes: LabelBox[] = [];

  constructor(objects: BoardObject[]) {
    this.obstacles = extractBoardObstacles(objects);
  }

  getPlacedBoxes(): readonly LabelBox[] {
    return this.placedBoxes;
  }

  scoreBox(box: LabelBox, lineMargin = 4): number {
    let score = 0;

    for (const seg of this.obstacles.segments) {
      const pad = lineMargin + seg.halfWidth;
      if (
        segmentIntersectsAABB(
          seg.a,
          seg.b,
          box.cx - box.halfW - pad,
          box.cy - box.halfH - pad,
          box.cx + box.halfW + pad,
          box.cy + box.halfH + pad
        )
      ) {
        score += 10000;
      }
    }

    for (const c of this.obstacles.circles) {
      const pad = lineMargin + c.halfWidth;
      if (
        circleRingIntersectsAABB(
          c.cx,
          c.cy,
          c.r,
          pad,
          box.cx - box.halfW,
          box.cy - box.halfH,
          box.cx + box.halfW,
          box.cy + box.halfH
        )
      ) {
        score += 10000;
      }
    }

    for (const other of this.placedBoxes) {
      if (boxesOverlap(box, other, 3)) {
        score += 5000;
      }
    }

    return score;
  }

  placePointLabel(
    pt: Vec2,
    textWidth: number,
    textHeight = 15,
    options: PointLabelPlacementOptions = {}
  ): Vec2 {
    const halfW = Math.max(6, textWidth / 2 + 2);
    const halfH = Math.max(7, textHeight / 2 + 2);
    const minRadius = options.minRadius ?? 14;
    const lineMargin = options.lineMargin ?? 4;

    const defaultAngles = [
      -Math.PI / 4,
      Math.PI / 4,
      (-3 * Math.PI) / 4,
      (3 * Math.PI) / 4,
      -Math.PI / 2,
      Math.PI / 2,
      0,
      Math.PI,
    ];
    const sweepAngles: number[] = [];
    for (let i = 0; i < 12; i++) {
      sweepAngles.push((i * Math.PI) / 6);
    }

    const baseAngles = options.preferredAngles
      ? [...options.preferredAngles, ...sweepAngles]
      : [...defaultAngles, ...sweepAngles];

    const radii = [minRadius, minRadius + 6, minRadius + 13, minRadius + 21];

    let bestBox: LabelBox | null = null;
    let bestScore = Infinity;

    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const r = radii[rIdx];
      for (let aIdx = 0; aIdx < baseAngles.length; aIdx++) {
        const ang = baseAngles[aIdx];
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        // Push outward slightly more horizontally when label is wide
        const cx = pt.x + cos * (r + Math.max(0, halfW - 7) * 0.65);
        const cy = pt.y + sin * r;
        const box: LabelBox = { cx, cy, halfW, halfH };

        let score = this.scoreBox(box, lineMargin);
        if (options.polygonPoints && pointInPolygon({ x: cx, y: cy }, options.polygonPoints)) {
          score += 350;
        }
        score += rIdx * 12 + aIdx * 0.5;

        if (score < bestScore) {
          bestScore = score;
          bestBox = box;
        }
        // Early exit if first ideal candidate has zero penalty
        if (score < 1) {
          this.placedBoxes.push(box);
          return { x: box.cx, y: box.cy };
        }
      }
    }

    const chosen = bestBox ?? { cx: pt.x + 12, cy: pt.y - 12, halfW, halfH };
    this.placedBoxes.push(chosen);
    return { x: chosen.cx, y: chosen.cy };
  }

  placeEdgeLabel(
    a: Vec2,
    b: Vec2,
    textWidth: number,
    textHeight = 14,
    options: EdgeLabelPlacementOptions = {}
  ): Vec2 {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const halfW = Math.max(8, textWidth / 2 + 2);
    const halfH = Math.max(7, textHeight / 2 + 2);
    const baseOffset = options.offset ?? 16;
    const lineMargin = options.lineMargin ?? 4;

    const pref = options.preferredSide ?? 1;
    const sides: Array<1 | -1> = [pref, (-pref) as 1 | -1];
    const offsets = [baseOffset, baseOffset + 8, baseOffset + 16, baseOffset + 24];
    const tShifts = len > 70 ? [0, -0.14, 0.14, -0.26, 0.26] : [0];

    let bestBox: LabelBox | null = null;
    let bestScore = Infinity;

    for (let oIdx = 0; oIdx < offsets.length; oIdx++) {
      const off = offsets[oIdx];
      for (let tIdx = 0; tIdx < tShifts.length; tIdx++) {
        const t = 0.5 + tShifts[tIdx];
        const mx = a.x + dx * t;
        const my = a.y + dy * t;
        for (let sIdx = 0; sIdx < sides.length; sIdx++) {
          const side = sides[sIdx];
          const cx = mx + nx * off * side;
          const cy = my + ny * off * side;
          const box: LabelBox = { cx, cy, halfW, halfH };

          let score = this.scoreBox(box, lineMargin);
          if (options.polygonPoints && pointInPolygon({ x: cx, y: cy }, options.polygonPoints)) {
            score += 300;
          }
          score += oIdx * 15 + tIdx * 8 + sIdx * 2;

          if (score < bestScore) {
            bestScore = score;
            bestBox = box;
          }
          if (score < 1) {
            this.placedBoxes.push(box);
            return { x: box.cx, y: box.cy };
          }
        }
      }
    }

    const chosen = bestBox ?? {
      cx: (a.x + b.x) / 2 + nx * baseOffset * pref,
      cy: (a.y + b.y) / 2 + ny * baseOffset * pref,
      halfW,
      halfH,
    };
    this.placedBoxes.push(chosen);
    return { x: chosen.cx, y: chosen.cy };
  }

  placeCircleRadiusLabel(
    cx: number,
    cy: number,
    r: number,
    textWidth: number,
    textHeight = 14
  ): Vec2 {
    const halfW = Math.max(10, textWidth / 2 + 2);
    const halfH = Math.max(7, textHeight / 2 + 2);
    const candidates: Vec2[] = [
      { x: cx + r * 0.45, y: cy - 12 },
      { x: cx - r * 0.45, y: cy - 12 },
      { x: cx, y: cy - r - 14 },
      { x: cx, y: cy + r + 14 },
      { x: cx + r + halfW + 8, y: cy },
    ];

    let bestBox: LabelBox | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const box: LabelBox = { cx: candidates[i].x, cy: candidates[i].y, halfW, halfH };
      const score = this.scoreBox(box, 4) + i * 2;
      if (score < bestScore) {
        bestScore = score;
        bestBox = box;
      }
      if (score < 1) break;
    }

    const chosen = bestBox ?? { cx: cx + r * 0.45, cy: cy - 12, halfW, halfH };
    this.placedBoxes.push(chosen);
    return { x: chosen.cx, y: chosen.cy };
  }

  placeRectLabel(obj: RectangleObj, textWidth: number, textHeight = 14): Vec2 {
    const halfW = Math.max(10, textWidth / 2 + 2);
    const halfH = Math.max(7, textHeight / 2 + 2);
    const rcx = obj.x + obj.w / 2;
    const rcy = obj.y + obj.h / 2;
    const candidates: Vec2[] = [
      { x: rcx, y: obj.y - 14 },
      { x: rcx, y: obj.y + obj.h + 14 },
      { x: rcx, y: obj.y - 24 },
      { x: rcx, y: rcy },
    ];

    let bestBox: LabelBox | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const pt = obj.rotation ? rotatePoint(candidates[i], { x: rcx, y: rcy }, obj.rotation) : candidates[i];
      const box: LabelBox = { cx: pt.x, cy: pt.y, halfW, halfH };
      const score = this.scoreBox(box, 4) + i * 3;
      if (score < bestScore) {
        bestScore = score;
        bestBox = box;
      }
      if (score < 1) break;
    }

    const chosen = bestBox ?? { cx: rcx, cy: obj.y - 14, halfW, halfH };
    this.placedBoxes.push(chosen);
    return { x: chosen.cx, y: chosen.cy };
  }

  placeAngleLabel(obj: AngleObj, midAng: number, textWidth: number, textHeight = 14): Vec2 {
    const halfW = Math.max(8, textWidth / 2 + 2);
    const halfH = Math.max(7, textHeight / 2 + 2);
    const radii = [obj.r + 16, obj.r + 24, Math.max(12, obj.r * 0.55)];
    const angleOffsets = [0, 0.22, -0.22, 0.45, -0.45];

    let bestBox: LabelBox | null = null;
    let bestScore = Infinity;

    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const rad = radii[rIdx];
      for (let aIdx = 0; aIdx < angleOffsets.length; aIdx++) {
        const ang = midAng + angleOffsets[aIdx];
        const box: LabelBox = {
          cx: obj.cx + Math.cos(ang) * rad,
          cy: obj.cy + Math.sin(ang) * rad,
          halfW,
          halfH,
        };
        const score = this.scoreBox(box, 3) + rIdx * 10 + aIdx * 4;
        if (score < bestScore) {
          bestScore = score;
          bestBox = box;
        }
        if (score < 1) {
          this.placedBoxes.push(box);
          return { x: box.cx, y: box.cy };
        }
      }
    }

    const chosen = bestBox ?? {
      cx: obj.cx + Math.cos(midAng) * (obj.r + 16),
      cy: obj.cy + Math.sin(midAng) * (obj.r + 16),
      halfW,
      halfH,
    };
    this.placedBoxes.push(chosen);
    return { x: chosen.cx, y: chosen.cy };
  }
}

export function createLabelPlacementContext(objects: BoardObject[]): LabelPlacementContext {
  return new LabelPlacementContext(objects);
}

/**
 * Computes preferred outward angles for a vertex in a polygon or polyline.
 */
export function getVertexPreferredAngles(
  points: Vec2[],
  index: number,
  closed: boolean
): number[] {
  const n = points.length;
  if (n < 2) return [-Math.PI / 4];

  const cur = points[index];
  const hasPrev = closed || index > 0;
  const hasNext = closed || index < n - 1;

  if (!hasPrev && hasNext) {
    const next = points[index + 1];
    const ang = Math.atan2(cur.y - next.y, cur.x - next.x);
    return [ang, ang + Math.PI / 4, ang - Math.PI / 4, ang + Math.PI / 2, ang - Math.PI / 2];
  }
  if (hasPrev && !hasNext) {
    const prev = points[index - 1];
    const ang = Math.atan2(cur.y - prev.y, cur.x - prev.x);
    return [ang, ang + Math.PI / 4, ang - Math.PI / 4, ang + Math.PI / 2, ang - Math.PI / 2];
  }

  const prev = points[(index - 1 + n) % n];
  const next = points[(index + 1) % n];
  const d1x = prev.x - cur.x;
  const d1y = prev.y - cur.y;
  const l1 = Math.hypot(d1x, d1y) || 1;
  const d2x = next.x - cur.x;
  const d2y = next.y - cur.y;
  const l2 = Math.hypot(d2x, d2y) || 1;

  let bx = d1x / l1 + d2x / l2;
  let by = d1y / l1 + d2y / l2;
  const bLen = Math.hypot(bx, by);
  if (bLen < 1e-4) {
    bx = -(d2y / l2);
    by = d2x / l2;
  } else {
    bx /= bLen;
    by /= bLen;
  }

  if (closed && pointInPolygon({ x: cur.x + bx * 6, y: cur.y + by * 6 }, points)) {
    bx = -bx;
    by = -by;
  }

  const baseAng = Math.atan2(by, bx);
  return [
    baseAng,
    baseAng + Math.PI / 6,
    baseAng - Math.PI / 6,
    baseAng + Math.PI / 3,
    baseAng - Math.PI / 3,
    baseAng + Math.PI / 2,
    baseAng - Math.PI / 2,
  ];
}

export function getSegmentEndpointPreferredAngles(
  endpoint: Vec2,
  other: Vec2,
  isExtended = false
): number[] {
  const dx = endpoint.x - other.x;
  const dy = endpoint.y - other.y;
  const outAng = Math.atan2(dy, dx);
  if (isExtended) {
    return [
      outAng + Math.PI / 2,
      outAng - Math.PI / 2,
      outAng + Math.PI / 3,
      outAng - Math.PI / 3,
    ];
  }
  return [
    outAng,
    outAng + Math.PI / 4,
    outAng - Math.PI / 4,
    outAng + Math.PI / 2,
    outAng - Math.PI / 2,
  ];
}
