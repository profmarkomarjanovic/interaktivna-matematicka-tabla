import { describe, expect, it } from 'vitest';
import {
  createLabelPlacementContext,
  getSegmentEndpointPreferredAngles,
  getVertexPreferredAngles,
} from '../labelPlacement';
import {
  allocatePointLabels,
  DEFAULT_POINT_NAMING_CONFIG,
  getNextPointLabel,
} from '../pointLabel';
import { BoardObject, PolygonObj, SegmentObj } from '../types';
import { distToSegment, pointInPolygon } from '../geometry';

describe('labelPlacement', () => {
  it('places segment endpoint labels away from a diagonal segment line', () => {
    const seg: SegmentObj = {
      id: 's1',
      type: 'segment',
      kind: 'segment',
      x1: 100,
      y1: 200,
      x2: 200,
      y2: 100,
      color: '#0f172a',
      width: 3,
      showEndpointLabels: true,
      endpointLabels: [{ label: 'A' }, { label: 'B' }],
    };

    const ctx = createLabelPlacementContext([seg]);
    const p1 = { x: seg.x1, y: seg.y1 };
    const p2 = { x: seg.x2, y: seg.y2 };

    const posA = ctx.placePointLabel(p1, 12, 15, {
      preferredAngles: getSegmentEndpointPreferredAngles(p1, p2, false),
      minRadius: 14,
    });
    const posB = ctx.placePointLabel(p2, 12, 15, {
      preferredAngles: getSegmentEndpointPreferredAngles(p2, p1, false),
      minRadius: 14,
    });

    // Neither label center should lie close to the segment itself
    expect(distToSegment(posA, p1, p2).distance).toBeGreaterThan(10);
    expect(distToSegment(posB, p1, p2).distance).toBeGreaterThan(10);
  });

  it('places extended line endpoint labels perpendicular to the line', () => {
    const line: SegmentObj = {
      id: 'l1',
      type: 'segment',
      kind: 'line',
      extendStart: true,
      extendEnd: true,
      x1: 100,
      y1: 100,
      x2: 300,
      y2: 100,
      color: '#0f172a',
      width: 3,
    };

    const ctx = createLabelPlacementContext([line]);
    const p1 = { x: line.x1, y: line.y1 };
    const p2 = { x: line.x2, y: line.y2 };

    const posA = ctx.placePointLabel(p1, 12, 15, {
      preferredAngles: getSegmentEndpointPreferredAngles(p1, p2, true),
      minRadius: 14,
    });
    // Must be offset vertically away from y = 100 so it doesn't sit on the extended line
    expect(Math.abs(posA.y - 100)).toBeGreaterThan(11);
  });

  it('places polygon vertex labels outside the polygon and away from all edges', () => {
    const poly: PolygonObj = {
      id: 'poly1',
      type: 'polygon',
      points: [
        { x: 100, y: 100 },
        { x: 250, y: 100 },
        { x: 175, y: 220 },
      ],
      color: '#0f172a',
      width: 3,
    };

    const ctx = createLabelPlacementContext([poly]);
    for (let i = 0; i < poly.points.length; i++) {
      const pos = ctx.placePointLabel(poly.points[i], 14, 15, {
        preferredAngles: getVertexPreferredAngles(poly.points, i, true),
        polygonPoints: poly.points,
        minRadius: 15,
      });

      expect(pointInPolygon(pos, poly.points)).toBe(false);
      for (let e = 0; e < poly.points.length; e++) {
        const a = poly.points[e];
        const b = poly.points[(e + 1) % poly.points.length];
        expect(distToSegment(pos, a, b).distance).toBeGreaterThan(10);
      }
    }
  });

  it('avoids crossing lines when placing automatic edge labels', () => {
    const seg1: SegmentObj = {
      id: 's1',
      type: 'segment',
      kind: 'segment',
      x1: 100,
      y1: 200,
      x2: 300,
      y2: 200,
      color: '#0f172a',
      width: 3,
      showLength: true,
    };
    // Crossing vertical line right above the midpoint (200, 184)
    const crossing: SegmentObj = {
      id: 's2',
      type: 'segment',
      kind: 'segment',
      x1: 200,
      y1: 140,
      x2: 200,
      y2: 200,
      color: '#0f172a',
      width: 3,
    };

    const ctx = createLabelPlacementContext([seg1, crossing]);
    const pos = ctx.placeEdgeLabel({ x: 100, y: 200 }, { x: 300, y: 200 }, 44, 14, {
      offset: 16,
      preferredSide: 1,
    });

    // Should not overlap either seg1 or crossing
    expect(distToSegment(pos, { x: 100, y: 200 }, { x: 300, y: 200 }).distance).toBeGreaterThan(10);
    expect(distToSegment(pos, { x: 200, y: 140 }, { x: 200, y: 200 }).distance).toBeGreaterThan(10);
  });

  it('allocates distinct labels for segments and polygons and reuses them after deletion', () => {
    const seg: SegmentObj = {
      id: 's1',
      type: 'segment',
      kind: 'segment',
      x1: 0,
      y1: 0,
      x2: 100,
      y2: 0,
      color: '#0f172a',
      width: 3,
      showEndpointLabels: true,
      endpointLabels: allocatePointLabels([], DEFAULT_POINT_NAMING_CONFIG, 2),
    };
    expect(seg.endpointLabels).toEqual([{ label: 'A' }, { label: 'B' }]);

    const objects: BoardObject[] = [seg];
    const polyLabels = allocatePointLabels(objects, DEFAULT_POINT_NAMING_CONFIG, 3);
    expect(polyLabels).toEqual([{ label: 'C' }, { label: 'D' }, { label: 'E' }]);

    // After deleting the segment, A becomes available again
    expect(getNextPointLabel([], DEFAULT_POINT_NAMING_CONFIG)).toEqual({ label: 'A' });
  });
});
