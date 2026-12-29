import { toSubscriptText } from './pointLabel';
import { BoardObject, SegmentObj } from './types';

export type VectorLabelMode = 'letter' | 'indexed-seq' | 'indexed-fixed';

export interface VectorNamingConfig {
  mode: VectorLabelMode;
  baseLetter: string;
  fixedIndex: string;
}

export const DEFAULT_VECTOR_NAMING_CONFIG: VectorNamingConfig = {
  mode: 'letter',
  baseLetter: 'a',
  fixedIndex: '1',
};

function makeVectorKey(label?: string, subIndex?: string): string {
  return `${(label ?? '').trim()}__${(subIndex ?? '').trim()}`;
}

export function sanitizeVectorLabel(raw: string): string {
  const cleaned = raw.trim();
  return cleaned ? cleaned.slice(0, 4) : 'a';
}

export function sanitizeVectorSubIndex(raw: string): string {
  return raw.trim().slice(0, 6);
}

export function formatVectorDisplay(label?: string, subIndex?: string): string {
  const base = (label ?? '').trim();
  const idx = (subIndex ?? '').trim();
  if (!base) return '';
  if (!idx) return base;
  return `${base}${toSubscriptText(idx)}`;
}

/**
 * Computes the next available vector label (and optional subscript index)
 * based on the arrows/vectors currently present on the board.
 *
 * Deleting a vector immediately frees its label/index for reuse.
 */
export function getNextVectorLabel(
  objects: BoardObject[],
  config: VectorNamingConfig
): { label: string; subIndex?: string } {
  const usedKeys = new Set<string>();
  for (const obj of objects) {
    if (obj.type === 'segment' && obj.kind === 'arrow' && obj.showVectorLabel && obj.vectorLabel) {
      usedKeys.add(makeVectorKey(obj.vectorLabel, (obj as SegmentObj).vectorSubIndex));
    }
  }

  if (config.mode === 'indexed-seq') {
    const base = sanitizeVectorLabel(config.baseLetter);
    let n = 1;
    while (usedKeys.has(makeVectorKey(base, String(n)))) {
      n += 1;
    }
    return { label: base, subIndex: String(n) };
  }

  if (config.mode === 'indexed-fixed') {
    const idx = sanitizeVectorSubIndex(config.fixedIndex) || '1';
    for (let code = 97; code <= 122; code += 1) {
      const letter = String.fromCharCode(code);
      if (!usedKeys.has(makeVectorKey(letter, idx))) {
        return { label: letter, subIndex: idx };
      }
    }
    let suffix = 2;
    while (true) {
      const extIdx = `${idx}.${suffix}`;
      for (let code = 97; code <= 122; code += 1) {
        const letter = String.fromCharCode(code);
        if (!usedKeys.has(makeVectorKey(letter, extIdx))) {
          return { label: letter, subIndex: extIdx };
        }
      }
      suffix += 1;
    }
  }

  // Default 'letter' mode: a, b, c, ..., z, a1, b1, ...
  for (let code = 97; code <= 122; code += 1) {
    const letter = String.fromCharCode(code);
    if (!usedKeys.has(makeVectorKey(letter))) {
      return { label: letter };
    }
  }
  let suffix = 1;
  while (true) {
    for (let code = 97; code <= 122; code += 1) {
      const letter = String.fromCharCode(code);
      if (!usedKeys.has(makeVectorKey(letter, String(suffix)))) {
        return { label: letter, subIndex: String(suffix) };
      }
    }
    suffix += 1;
  }
}
