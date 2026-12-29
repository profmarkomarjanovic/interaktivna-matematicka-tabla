import { describe, expect, it } from 'vitest';
import { eraseFromObjects } from '../eraser';
import { translateObject } from '../geometry';
import { formatHoldKeyLabel, matchesHoldKey, normalizeHoldKeyFromEvent } from '../shortcuts';
import { FreehandObj, ImageObj, RectangleObj, TextObj } from '../types';

describe('partial eraser', () => {
  it('splits a freehand stroke in the middle instead of deleting the whole stroke', () => {
    const stroke: FreehandObj = {
      id: 'fh-1',
      type: 'freehand',
      color: '#0f172a',
      width: 3,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    };

    const { objects, changed } = eraseFromObjects([stroke], { x: 50, y: 0 }, { x: 50, y: 0 }, 10);
    expect(changed).toBe(true);
    expect(objects).toHaveLength(2);
    const left = objects[0] as FreehandObj;
    const right = objects[1] as FreehandObj;
    expect(left.points[0]).toEqual({ x: 0, y: 0 });
    expect(left.points[left.points.length - 1].x).toBeCloseTo(40, 3);
    expect(right.points[0].x).toBeCloseTo(60, 3);
    expect(right.points[right.points.length - 1]).toEqual({ x: 100, y: 0 });
  });

  it('removes a freehand stroke completely when erased end-to-end', () => {
    const stroke: FreehandObj = {
      id: 'fh-2',
      type: 'freehand',
      color: '#0f172a',
      width: 3,
      points: [
        { x: 10, y: 10 },
        { x: 20, y: 10 },
      ],
    };

    const { objects, changed } = eraseFromObjects([stroke], { x: 15, y: 10 }, { x: 15, y: 10 }, 20);
    expect(changed).toBe(true);
    expect(objects).toHaveLength(0);
  });

  it('records partial eraseStrokes on images, rectangles, and text without deleting the object', () => {
    const rect: RectangleObj = {
      id: 'rect-1',
      type: 'rectangle',
      color: '#0f172a',
      width: 2,
      x: 0,
      y: 0,
      w: 100,
      h: 80,
    };
    const img: ImageObj = {
      id: 'img-1',
      type: 'image',
      color: '#0f172a',
      width: 1,
      x: 200,
      y: 0,
      imgWidth: 100,
      imgHeight: 100,
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    };
    const txt: TextObj = {
      id: 'txt-1',
      type: 'text',
      color: '#0f172a',
      width: 1,
      x: 400,
      y: 20,
      text: 'Zapis',
      fontSize: 20,
    };

    // Erase top edge of rect, center of img, and part of text
    const r1 = eraseFromObjects([rect, img, txt], { x: 50, y: 0 }, { x: 60, y: 0 }, 9);
    expect(r1.changed).toBe(true);
    expect(r1.objects).toHaveLength(3);
    expect(r1.objects[0].eraseStrokes).toHaveLength(1);
    expect(r1.objects[1].eraseStrokes).toBeUndefined();

    const r2 = eraseFromObjects(r1.objects, { x: 250, y: 50 }, { x: 260, y: 50 }, 9);
    expect(r2.changed).toBe(true);
    expect(r2.objects[1].eraseStrokes).toHaveLength(1);

    const r3 = eraseFromObjects(r2.objects, { x: 420, y: 30 }, { x: 430, y: 30 }, 9);
    expect(r3.changed).toBe(true);
    expect(r3.objects[2].eraseStrokes).toHaveLength(1);
  });

  it('merges consecutive drag segments into a single eraseStroke and translates with object', () => {
    const rect: RectangleObj = {
      id: 'rect-2',
      type: 'rectangle',
      color: '#0f172a',
      width: 2,
      x: 0,
      y: 0,
      w: 100,
      h: 80,
    };

    const s1 = eraseFromObjects([rect], { x: 10, y: 0 }, { x: 20, y: 0 }, 9);
    const s2 = eraseFromObjects(s1.objects, { x: 20, y: 0 }, { x: 35, y: 0 }, 9);
    expect(s2.objects[0].eraseStrokes).toHaveLength(1);
    expect(s2.objects[0].eraseStrokes![0].points).toEqual([
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 35, y: 0 },
    ]);

    const moved = translateObject(s2.objects[0], 100, 50);
    expect(moved.eraseStrokes![0].points).toEqual([
      { x: 110, y: 50 },
      { x: 120, y: 50 },
      { x: 135, y: 50 },
    ]);
  });
});

describe('hold-to-erase key matching', () => {
  it('matches modifier and letter keys properly', () => {
    expect(matchesHoldKey({ key: 'Control' }, 'Control')).toBe(true);
    expect(matchesHoldKey({ key: 'Shift' }, 'Shift')).toBe(true);
    expect(matchesHoldKey({ key: 'e' }, 'E')).toBe(true);
    expect(matchesHoldKey({ key: ' ', code: 'Space' }, 'Space')).toBe(true);
    expect(normalizeHoldKeyFromEvent({ key: 'e' })).toBe('E');
    expect(formatHoldKeyLabel('Control')).toBe('Ctrl');
  });
});
