import { BoardObject, PointObj } from './types';

export type PointLabelMode = 'letter' | 'indexed-seq' | 'indexed-fixed';

export interface PointNamingConfig {
  mode: PointLabelMode;
  baseLetter: string;
  fixedIndex: string;
}

export const DEFAULT_POINT_NAMING_CONFIG: PointNamingConfig = {
  mode: 'letter',
  baseLetter: 'A',
  fixedIndex: '1',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
};

export function toSubscriptText(value: string): string {
  return value
    .split('')
    .map((ch) => SUBSCRIPT_MAP[ch] ?? ch)
    .join('');
}

export function formatPointDisplay(label?: string, subIndex?: string): string {
  const base = (label ?? '').trim();
  const idx = (subIndex ?? '').trim();
  if (!base) return '';
  if (!idx) return base;
  return `${base}${toSubscriptText(idx)}`;
}

function makePointKey(label?: string, subIndex?: string): string {
  return `${(label ?? '').trim()}__${(subIndex ?? '').trim()}`;
}

export function sanitizeBaseLetter(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  return cleaned ? cleaned.slice(0, 2) : 'A';
}

export function sanitizeSubIndex(raw: string): string {
  return raw.trim().slice(0, 6);
}

/**
 * Computes the next available point label (and optional subscript index)
 * based on the points currently present on the board.
 *
 * Because it inspects `objects` directly:
 * - Deleting any point immediately frees its letter/index for reuse.
 * - Clearing the board (`objects = []`) resets naming back to the start.
 */
export function getNextPointLabel(
  objects: BoardObject[],
  config: PointNamingConfig
): { label: string; subIndex?: string } {
  const usedKeys = new Set<string>();
  for (const obj of objects) {
    if (obj.type === 'point' && obj.label) {
      usedKeys.add(makePointKey(obj.label, (obj as PointObj).subIndex));
    }
  }

  if (config.mode === 'indexed-seq') {
    const base = sanitizeBaseLetter(config.baseLetter);
    let n = 1;
    while (usedKeys.has(makePointKey(base, String(n)))) {
      n += 1;
    }
    return { label: base, subIndex: String(n) };
  }

  if (config.mode === 'indexed-fixed') {
    const idx = sanitizeSubIndex(config.fixedIndex) || '1';
    for (let code = 65; code <= 90; code += 1) {
      const letter = String.fromCharCode(code);
      if (!usedKeys.has(makePointKey(letter, idx))) {
        return { label: letter, subIndex: idx };
      }
    }
    let suffix = 2;
    while (true) {
      const extIdx = `${idx}.${suffix}`;
      for (let code = 65; code <= 90; code += 1) {
        const letter = String.fromCharCode(code);
        if (!usedKeys.has(makePointKey(letter, extIdx))) {
          return { label: letter, subIndex: extIdx };
        }
      }
      suffix += 1;
    }
  }

  // Default 'letter' mode: A..Z, then fallback to A_1..Z_1, A_2..Z_2, ...
  for (let code = 65; code <= 90; code += 1) {
    const letter = String.fromCharCode(code);
    if (!usedKeys.has(makePointKey(letter, undefined))) {
      return { label: letter };
    }
  }

  let n = 1;
  while (true) {
    const idx = String(n);
    for (let code = 65; code <= 90; code += 1) {
      const letter = String.fromCharCode(code);
      if (!usedKeys.has(makePointKey(letter, idx))) {
        return { label: letter, subIndex: idx };
      }
    }
    n += 1;
  }
}
