import { describe, expect, it } from 'vitest';
import {
  applyPressureCurve,
  computePenStrokeWidth,
  DEFAULT_PEN_TABLET_SETTINGS,
  stabilizePoint,
} from '../penSettings';
import { lassoIntersects, pointInPolygon } from '../geometry';
import { BoardObject } from '../types';

describe('penSettings', () => {
  it('applies deadzone and maxCap before linear mapping', () => {
    const settings = {
      ...DEFAULT_PEN_TABLET_SETTINGS,
      pressureEnabled: true,
      pressureCurve: 'linear' as const,
      pressureDeadzone: 0.1,
      pressureMaxCap: 0.9,
    };
    expect(applyPressureCurve(0.05, settings)).toBe(0);
    expect(applyPressureCurve(0.1, settings)).toBe(0);
    expect(applyPressureCurve(0.5, settings)).toBeCloseTo(0.5, 4);
    expect(applyPressureCurve(0.9, settings)).toBe(1);
    expect(applyPressureCurve(1.0, settings)).toBe(1);
  });

  it('returns 0.5 when pressureEnabled is false', () => {
    expect(
      applyPressureCurve(0.9, {
        ...DEFAULT_PEN_TABLET_SETTINGS,
        pressureEnabled: false,
      })
    ).toBe(0.5);
  });

  it('shapes soft, firm, and s-curve pressure responses', () => {
    const base = {
      ...DEFAULT_PEN_TABLET_SETTINGS,
      pressureDeadzone: 0,
      pressureMaxCap: 1.0,
    };
    const soft = applyPressureCurve(0.5, { ...base, pressureCurve: 'soft' });
    const firm = applyPressureCurve(0.5, { ...base, pressureCurve: 'firm' });
    const scurveLow = applyPressureCurve(0.25, { ...base, pressureCurve: 's-curve' });
    const scurveHigh = applyPressureCurve(0.75, { ...base, pressureCurve: 's-curve' });

    expect(soft).toBeGreaterThan(0.5);
    expect(firm).toBeLessThan(0.5);
    expect(scurveLow).toBeLessThan(0.25);
    expect(scurveHigh).toBeGreaterThan(0.75);
  });

  it('computes stroke width within min/max ratios and tilt boost', () => {
    const wMin = computePenStrokeWidth(4, 0, 0.25, 1.75, 0);
    const wMax = computePenStrokeWidth(4, 1, 0.25, 1.75, 0);
    const wTilt = computePenStrokeWidth(4, 1, 0.25, 1.75, 0.25);

    expect(wMin).toBeCloseTo(1.0, 4);
    expect(wMax).toBeCloseTo(7.0, 4);
    expect(wTilt).toBeCloseTo(8.0, 4);
  });

  it('stabilizes noisy points proportionally to stabilizer strength', () => {
    const prev = { x: 10, y: 10 };
    const next = { x: 20, y: 30 };

    expect(stabilizePoint(prev, next, 0)).toEqual(next);
    const smoothed = stabilizePoint(prev, next, 0.5);
    expect(smoothed.x).toBeGreaterThan(10);
    expect(smoothed.x).toBeLessThan(20);
    expect(smoothed.y).toBeGreaterThan(10);
    expect(smoothed.y).toBeLessThan(30);
  });

  it('selects objects inside a freehand lasso polygon', () => {
    const lasso = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(pointInPolygon({ x: 50, y: 50 }, lasso)).toBe(true);
    expect(pointInPolygon({ x: 150, y: 50 }, lasso)).toBe(false);

    const insideStroke: BoardObject = {
      id: 'f1',
      type: 'freehand',
      color: '#000',
      width: 2,
      points: [
        { x: 20, y: 20 },
        { x: 60, y: 60 },
      ],
    };
    const outsidePoint: BoardObject = {
      id: 'p1',
      type: 'point',
      color: '#000',
      width: 2,
      x: 200,
      y: 200,
    };

    expect(lassoIntersects(lasso, insideStroke)).toBe(true);
    expect(lassoIntersects(lasso, outsidePoint)).toBe(false);
  });
});
