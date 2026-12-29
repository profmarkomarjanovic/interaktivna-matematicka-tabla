import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POINT_NAMING_CONFIG,
  formatPointDisplay,
  getNextPointLabel,
} from '../pointLabel';
import { BoardObject, PointObj } from '../types';

function makePoint(id: string, label: string, subIndex?: string): PointObj {
  return {
    id,
    type: 'point',
    x: 100,
    y: 100,
    label,
    ...(subIndex ? { subIndex } : {}),
    color: '#0f172a',
    width: 3,
  };
}

describe('pointLabel', () => {
  it('assigns A, B, C sequentially in default letter mode', () => {
    const objects: BoardObject[] = [];
    expect(getNextPointLabel(objects, DEFAULT_POINT_NAMING_CONFIG)).toEqual({ label: 'A' });

    objects.push(makePoint('1', 'A'));
    expect(getNextPointLabel(objects, DEFAULT_POINT_NAMING_CONFIG)).toEqual({ label: 'B' });

    objects.push(makePoint('2', 'B'));
    expect(getNextPointLabel(objects, DEFAULT_POINT_NAMING_CONFIG)).toEqual({ label: 'C' });
  });

  it('reuses a deleted point letter immediately', () => {
    const objects: BoardObject[] = [
      makePoint('1', 'A'),
      makePoint('2', 'B'),
      makePoint('3', 'C'),
    ];
    // Delete B
    const afterDelete = objects.filter((o) => o.id !== '2');
    expect(getNextPointLabel(afterDelete, DEFAULT_POINT_NAMING_CONFIG)).toEqual({ label: 'B' });

    // Re-add B, next should be D
    afterDelete.push(makePoint('4', 'B'));
    expect(getNextPointLabel(afterDelete, DEFAULT_POINT_NAMING_CONFIG)).toEqual({ label: 'D' });
  });

  it('starts over from A when the board is cleared', () => {
    const cleared: BoardObject[] = [];
    expect(getNextPointLabel(cleared, DEFAULT_POINT_NAMING_CONFIG)).toEqual({ label: 'A' });
    expect(
      getNextPointLabel(cleared, { mode: 'indexed-seq', baseLetter: 'M', fixedIndex: '1' })
    ).toEqual({ label: 'M', subIndex: '1' });
  });

  it('falls back to indexed labels when all 26 letters A-Z are used', () => {
    const all26: BoardObject[] = Array.from({ length: 26 }, (_, i) =>
      makePoint(`p-${i}`, String.fromCharCode(65 + i))
    );
    expect(getNextPointLabel(all26, DEFAULT_POINT_NAMING_CONFIG)).toEqual({
      label: 'A',
      subIndex: '1',
    });
  });

  it('assigns and reuses sequential indices in indexed-seq mode', () => {
    const config = { mode: 'indexed-seq' as const, baseLetter: 'A', fixedIndex: '1' };
    const objects: BoardObject[] = [
      makePoint('1', 'A', '1'),
      makePoint('2', 'A', '2'),
      makePoint('3', 'A', '3'),
    ];

    expect(getNextPointLabel(objects, config)).toEqual({ label: 'A', subIndex: '4' });

    // Delete A_2 -> next should be A_2
    const withoutA2 = objects.filter((o) => o.id !== '2');
    expect(getNextPointLabel(withoutA2, config)).toEqual({ label: 'A', subIndex: '2' });
  });

  it('assigns and reuses letters with fixed index in indexed-fixed mode', () => {
    const config = { mode: 'indexed-fixed' as const, baseLetter: 'A', fixedIndex: '1' };
    const objects: BoardObject[] = [
      makePoint('1', 'A', '1'),
      makePoint('2', 'B', '1'),
    ];

    expect(getNextPointLabel(objects, config)).toEqual({ label: 'C', subIndex: '1' });

    // Delete A_1 -> next should be A_1
    const withoutA1 = objects.filter((o) => o.id !== '1');
    expect(getNextPointLabel(withoutA1, config)).toEqual({ label: 'A', subIndex: '1' });
  });

  it('formats subscript display cleanly', () => {
    expect(formatPointDisplay('A')).toBe('A');
    expect(formatPointDisplay('A', '1')).toBe('A₁');
    expect(formatPointDisplay('M', '12')).toBe('M₁₂');
    expect(formatPointDisplay('A', "'")).toBe("A'");
  });
});
