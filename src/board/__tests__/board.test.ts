import { describe, expect, it } from 'vitest';
import {
  createRegularPolygonPoints,
  getEditableVertices,
  getSegmentExtensions,
  hitTestObject,
  marqueeIntersects,
  mergeSegments,
  normalizeRect,
  projectPointCollinear,
  rotateObjectAround,
  scaleObjectInBounds,
  screenToWorld,
  snapAnglePoint,
  splitLinearObject,
  translateObject,
  updateEditableVertex,
  withSegmentExtensions,
  worldToScreen,
  zoomAtScreenPoint,
} from '../geometry';
import { resolveKeyAction } from '../keyboard';
import { formatKeyEventToCombo } from '../shortcuts';
import { Camera, CircleObj, FreehandObj, PolygonObj, RectangleObj, SegmentObj, TextObj } from '../types';
import { ApiMathRecognizer, LocalMathRecognizer } from '../../services/mathRecognizer';

describe('Coordinate Engine (Screen <-> World)', () => {
  const cam: Camera = { x: 200, y: 150, zoom: 2 };

  it('round-trips worldToScreen and screenToWorld accurately', () => {
    const world = { x: 45, y: -30 };
    const screen = worldToScreen(world, cam);
    expect(screen).toEqual({ x: 290, y: 90 });
    const back = screenToWorld(screen, cam);
    expect(back.x).toBeCloseTo(world.x, 6);
    expect(back.y).toBeCloseTo(world.y, 6);
  });

  it('zoomAtScreenPoint keeps the world point under cursor fixed', () => {
    const cursor = { x: 350, y: 250 };
    const worldBefore = screenToWorld(cursor, cam);
    const nextCam = zoomAtScreenPoint(cam, cursor, 1.5);
    const worldAfter = screenToWorld(cursor, nextCam);
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 6);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 6);
  });
});

describe('4-Quadrant Shapes, Hit-Testing & Transforms', () => {
  it('normalizeRect handles all 4 drag quadrants', () => {
    expect(normalizeRect(10, 20, 50, 70)).toEqual({ x: 10, y: 20, w: 40, h: 50 });
    expect(normalizeRect(50, 70, 10, 20)).toEqual({ x: 10, y: 20, w: 40, h: 50 });
    expect(normalizeRect(50, 20, 10, 70)).toEqual({ x: 10, y: 20, w: 40, h: 50 });
    expect(normalizeRect(10, 70, 50, 20)).toEqual({ x: 10, y: 20, w: 40, h: 50 });
  });

  it('hit-tests hollow rectangle only on border, filled rectangle inside too', () => {
    const hollow: RectangleObj = {
      id: 'r1',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 100,
      h: 80,
      color: '#000',
      width: 2,
    };
    expect(hitTestObject({ x: 50, y: 40 }, hollow, 8)).toBe(false);
    expect(hitTestObject({ x: 50, y: 3 }, hollow, 8)).toBe(true);

    const filled: RectangleObj = { ...hollow, fillColor: '#2563eb22' };
    expect(hitTestObject({ x: 50, y: 40 }, filled, 8)).toBe(true);
  });

  it('hit-tests hollow circle on circumference and text on aligned box', () => {
    const circle: CircleObj = {
      id: 'c1',
      type: 'circle',
      cx: 100,
      cy: 100,
      r: 50,
      color: '#000',
      width: 2,
    };
    expect(hitTestObject({ x: 100, y: 100 }, circle, 8)).toBe(false);
    expect(hitTestObject({ x: 150, y: 100 }, circle, 8)).toBe(true);

    const text: TextObj = {
      id: 't1',
      type: 'text',
      x: 20,
      y: 100,
      text: 'x^2 + y^2',
      fontSize: 20,
      color: '#000',
      width: 1,
    };
    expect(hitTestObject({ x: 40, y: 100 }, text, 8)).toBe(true);
  });

  it('creates regular polygons and edits polygon vertices', () => {
    const pts = createRegularPolygonPoints(0, 0, 100, 6);
    expect(pts).toHaveLength(6);
    const poly: PolygonObj = {
      id: 'p1',
      type: 'polygon',
      points: pts,
      color: '#000',
      width: 2,
    };
    expect(getEditableVertices(poly)).toHaveLength(6);
    const updated = updateEditableVertex(poly, 0, { x: 120, y: -120 }) as PolygonObj;
    expect(updated.points[0]).toEqual({ x: 120, y: -120 });
  });

  it('snaps segment angle to 15-degree increments', () => {
    const snapped = snapAnglePoint({ x: 0, y: 0 }, { x: 98, y: 10 }, 15);
    const deg = (Math.atan2(snapped.y, snapped.x) * 180) / Math.PI;
    expect(Math.round(deg)).toBe(0);

    const snapped45 = snapAnglePoint({ x: 0, y: 0 }, { x: 100, y: 95 }, 15);
    const deg45 = (Math.atan2(snapped45.y, snapped45.x) * 180) / Math.PI;
    expect(Math.round(deg45)).toBe(45);
  });

  it('supports marquee intersect vs enclose and object transforms', () => {
    const seg: SegmentObj = {
      id: 's1',
      type: 'segment',
      kind: 'segment',
      x1: 10,
      y1: 10,
      x2: 90,
      y2: 90,
      color: '#000',
      width: 2,
    };
    expect(marqueeIntersects({ x: 0, y: 0, w: 50, h: 50 }, seg, false)).toBe(true);
    expect(marqueeIntersects({ x: 0, y: 0, w: 50, h: 50 }, seg, true)).toBe(false);

    const moved = translateObject(seg, 15, -5) as SegmentObj;
    expect(moved.x1).toBe(25);
    expect(moved.y1).toBe(5);

    const scaled = scaleObjectInBounds(
      seg,
      { x: 10, y: 10, w: 80, h: 80, cx: 50, cy: 50 },
      { x: 10, y: 10, w: 160, h: 160, cx: 90, cy: 90 }
    ) as SegmentObj;
    expect(scaled.x2).toBe(170);

    const rotated = rotateObjectAround(seg, { x: 50, y: 50 }, Math.PI / 2) as SegmentObj;
    expect(rotated.x1).toBeCloseTo(90, 5);
    expect(rotated.y1).toBeCloseTo(10, 5);
  });
});

describe('Pointer-First Typing & Shortcut Collision Guard', () => {
  const idleCtx = {
    isEditingText: false,
    isModalOpen: false,
    hasSelection: false,
    isDrawingPolygon: false,
    activeElementEditable: false,
  };

  it('spawns inline text on printable characters (Cyrillic, Latin, digits) without switching tools', () => {
    expect(resolveKeyAction({ key: 'а', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }, idleCtx)).toEqual({
      type: 'spawn-text',
      char: 'а',
    });
    expect(resolveKeyAction({ key: 'v', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }, idleCtx)).toEqual({
      type: 'spawn-text',
      char: 'v',
    });
    expect(resolveKeyAction({ key: '2', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }, idleCtx)).toEqual({
      type: 'spawn-text',
      char: '2',
    });
  });

  it('never triggers tool shortcuts while actively editing text', () => {
    const editingCtx = { ...idleCtx, isEditingText: true };
    expect(
      resolveKeyAction({ key: 'r', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false }, editingCtx)
    ).toEqual({ type: 'none' });
    expect(
      resolveKeyAction({ key: 'z', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }, editingCtx)
    ).toEqual({ type: 'none' });
  });

  it('triggers Alt+<key> tool switches and Ctrl+Shift+M for Sigma when idle', () => {
    expect(
      resolveKeyAction({ key: 'r', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false }, idleCtx)
    ).toEqual({ type: 'tool', tool: 'rectangle' });
    expect(
      resolveKeyAction({ key: 'm', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true }, idleCtx)
    ).toEqual({ type: 'math-convert-or-open' });
  });
});

describe('MathRecognizer (Ink-to-Math Sigma)', () => {
  it('recognizes a fraction bar with numerator and denominator strokes offline', async () => {
    const num: FreehandObj = {
      id: 'n1',
      type: 'freehand',
      color: '#000',
      width: 3,
      points: [
        { x: 50, y: 10 },
        { x: 50, y: 35 },
      ],
    };
    const bar: FreehandObj = {
      id: 'b1',
      type: 'freehand',
      color: '#000',
      width: 3,
      points: [
        { x: 20, y: 50 },
        { x: 90, y: 50 },
      ],
    };
    const den: FreehandObj = {
      id: 'd1',
      type: 'freehand',
      color: '#000',
      width: 3,
      points: [
        { x: 40, y: 65 },
        { x: 65, y: 90 },
        { x: 40, y: 90 },
        { x: 65, y: 65 },
      ],
    };

    const rec = new LocalMathRecognizer();
    const res = await rec.recognize([num, bar, den]);
    expect(res.latex).toContain('\\frac');
    expect(res.provider).toBe('local-heuristic');
  });

  it('falls back gracefully in ApiMathRecognizer when no API endpoint is set', async () => {
    const stroke: FreehandObj = {
      id: 's1',
      type: 'freehand',
      color: '#000',
      width: 3,
      points: [
        { x: 10, y: 20 },
        { x: 60, y: 20 },
      ],
    };
    const apiRec = new ApiMathRecognizer();
    const res = await apiRec.recognize([stroke]);
    expect(res.latex).toBe('-');
  });
});

describe('Radial Menu & Custom Shortcuts', () => {
  const idleCtx = {
    isEditingText: false,
    isModalOpen: false,
    hasSelection: false,
    isDrawingPolygon: false,
    activeElementEditable: false,
  };

  it('formats key events to canonical shortcut combos and ignores bare modifiers', () => {
    expect(formatKeyEventToCombo({ key: 'Control', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBeNull();
    expect(formatKeyEventToCombo({ key: 'q', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false })).toBe('Alt+Q');
    expect(formatKeyEventToCombo({ key: 'F2', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false })).toBe('F2');
  });

  it('triggers open-radial-menu and custom tool bindings', () => {
    expect(
      resolveKeyAction(
        { key: 'q', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false },
        idleCtx
      )
    ).toEqual({ type: 'open-radial-menu' });

    expect(
      resolveKeyAction(
        { key: 'F2', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        { ...idleCtx, customBindings: { 'radial-menu': 'F2', 'tool:pen': 'F3' } }
      )
    ).toEqual({ type: 'open-radial-menu' });

    expect(
      resolveKeyAction(
        { key: 'F3', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        { ...idleCtx, customBindings: { 'radial-menu': 'F2', 'tool:pen': 'F3' } }
      )
    ).toEqual({ type: 'tool', tool: 'pen' });
  });
});

describe('Segment Extensions, Collinear Stretch, and Merging', () => {
  const baseSeg: SegmentObj = {
    id: 'seg1',
    type: 'segment',
    kind: 'segment',
    x1: 0,
    y1: 0,
    x2: 100,
    y2: 0,
    color: '#0f172a',
    width: 3,
    showEndpoints: true,
  };

  it('toggles start ray, end ray, and full line extensions with matching hit-testing', () => {
    const startRay = withSegmentExtensions(baseSeg, true, false);
    expect(startRay.kind).toBe('ray');
    expect(getSegmentExtensions(startRay)).toEqual({ extendStart: true, extendEnd: false });
    expect(hitTestObject({ x: -200, y: 0 }, startRay, 4)).toBe(true);
    expect(hitTestObject({ x: 200, y: 0 }, startRay, 4)).toBe(false);

    const endRay = withSegmentExtensions(baseSeg, false, true);
    expect(hitTestObject({ x: -200, y: 0 }, endRay, 4)).toBe(false);
    expect(hitTestObject({ x: 200, y: 0 }, endRay, 4)).toBe(true);

    const fullLine = withSegmentExtensions(baseSeg, true, true);
    expect(fullLine.kind).toBe('line');
    expect(hitTestObject({ x: -200, y: 0 }, fullLine, 4)).toBe(true);
    expect(hitTestObject({ x: 200, y: 0 }, fullLine, 4)).toBe(true);
  });

  it('extends a segment strictly in the same direction with projectPointCollinear', () => {
    const pEnd = projectPointCollinear({ x: 0, y: 0 }, { x: 100, y: 100 }, 'end', { x: 250, y: 150 });
    expect(pEnd.x).toBeCloseTo(200, 5);
    expect(pEnd.y).toBeCloseTo(200, 5);

    const pStart = projectPointCollinear({ x: 0, y: 0 }, { x: 100, y: 0 }, 'start', { x: -50, y: 80 });
    expect(pStart.x).toBeCloseTo(-50, 5);
    expect(pStart.y).toBeCloseTo(0, 5);
  });

  it('merges collinear touching segments into a single SegmentObj and angled segments into a PolylineObj', () => {
    const s1: SegmentObj = { ...baseSeg, id: 'a', x1: 0, y1: 0, x2: 50, y2: 0 };
    const s2: SegmentObj = { ...baseSeg, id: 'b', x1: 52, y1: 0, x2: 120, y2: 0 };
    const mergedCollinear = mergeSegments([s1, s2], 'm1');
    expect(mergedCollinear?.type).toBe('segment');
    if (mergedCollinear?.type === 'segment') {
      expect(mergedCollinear.x1).toBe(0);
      expect(mergedCollinear.x2).toBe(120);
    }

    const s3: SegmentObj = { ...baseSeg, id: 'c', x1: 100, y1: 0, x2: 100, y2: 80 };
    const mergedAngled = mergeSegments([baseSeg, s3], 'm2');
    expect(mergedAngled?.type).toBe('polyline');
    if (mergedAngled?.type === 'polyline') {
      expect(mergedAngled.points).toHaveLength(3);
      expect(mergedAngled.points[2]).toEqual({ x: 100, y: 80 });

      const splitBack = splitLinearObject(mergedAngled, 'sp');
      expect(splitBack).toHaveLength(2);
      expect(splitBack[0].x1).toBe(0);
      expect(splitBack[0].x2).toBe(100);
      expect(splitBack[1].x1).toBe(100);
      expect(splitBack[1].y2).toBe(80);
    }

    const splitSingle = splitLinearObject(baseSeg, 'half');
    expect(splitSingle).toHaveLength(2);
    expect(splitSingle[0].x2).toBe(50);
    expect(splitSingle[1].x1).toBe(50);
  });
});
