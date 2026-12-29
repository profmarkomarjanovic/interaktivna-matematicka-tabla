import { describe, expect, it } from 'vitest';
import { buildPageSvgString } from '../exportUtils';
import { BoardObject, SegmentObj } from '../types';
import {
  DEFAULT_VECTOR_NAMING_CONFIG,
  formatVectorDisplay,
  getNextVectorLabel,
} from '../vectorLabel';

function makeArrow(
  id: string,
  overrides: Partial<SegmentObj> = {}
): SegmentObj {
  return {
    id,
    type: 'segment',
    kind: 'arrow',
    x1: 0,
    y1: 0,
    x2: 100,
    y2: 0,
    color: '#0f172a',
    width: 3,
    startArrow: 'none',
    endArrow: 'triangle',
    showVectorLabel: true,
    ...overrides,
  };
}

describe('vectorLabel', () => {
  it('assigns sequential lowercase letters a, b, c and reuses deleted letters', () => {
    const objs: BoardObject[] = [
      makeArrow('1', { vectorLabel: 'a' }),
      makeArrow('2', { vectorLabel: 'c' }),
    ];
    expect(getNextVectorLabel(objs, DEFAULT_VECTOR_NAMING_CONFIG)).toEqual({ label: 'b' });
  });

  it('ignores arrows with showVectorLabel=false when computing next label', () => {
    const objs: BoardObject[] = [
      makeArrow('1', { showVectorLabel: false, vectorLabel: 'a' }),
    ];
    expect(getNextVectorLabel(objs, DEFAULT_VECTOR_NAMING_CONFIG)).toEqual({ label: 'a' });
  });

  it('supports indexed-seq mode (v₁, v₂, ...)', () => {
    const objs: BoardObject[] = [
      makeArrow('1', { vectorLabel: 'v', vectorSubIndex: '1' }),
    ];
    expect(
      getNextVectorLabel(objs, {
        mode: 'indexed-seq',
        baseLetter: 'v',
        fixedIndex: '1',
      })
    ).toEqual({ label: 'v', subIndex: '2' });
  });

  it('supports indexed-fixed mode (a₁, b₁, ...) and formats subscript display', () => {
    const objs: BoardObject[] = [
      makeArrow('1', { vectorLabel: 'a', vectorSubIndex: '1' }),
    ];
    const next = getNextVectorLabel(objs, {
      mode: 'indexed-fixed',
      baseLetter: 'a',
      fixedIndex: '1',
    });
    expect(next).toEqual({ label: 'b', subIndex: '1' });
    expect(formatVectorDisplay(next.label, next.subIndex)).toBe('b₁');
  });
});

describe('arrow SVG export', () => {
  it('exports start/end arrowheads and vector notation into SVG', () => {
    const arrow = makeArrow('a1', {
      x1: 20,
      y1: 50,
      x2: 140,
      y2: 50,
      startArrow: 'dot',
      endArrow: 'diamond',
      showVectorLabel: true,
      vectorLabel: 'F',
      vectorSubIndex: '1',
    });
    const svg = buildPageSvgString([arrow], { x: 0, y: 0, zoom: 1 }, 300, 200);
    expect(svg).toContain('<circle');
    expect(svg).toContain('<polygon');
    expect(svg).toContain('>F<tspan');
    expect(svg).toContain('<path');
  });
});
