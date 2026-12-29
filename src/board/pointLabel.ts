import { BoardObject, PointLabelEntry, PointObj } from './types';

export type { PointLabelEntry };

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
  config: PointNamingConfig,
  extraUsedKeys?: Set<string>
): { label: string; subIndex?: string } {
  const usedKeys = new Set<string>(extraUsedKeys);
  for (const obj of objects) {
    if (obj.type === 'point' && obj.label) {
      usedKeys.add(makePointKey(obj.label, (obj as PointObj).subIndex));
    } else if (obj.type === 'segment' && obj.showEndpointLabels && obj.endpointLabels) {
      for (const entry of obj.endpointLabels) {
        if (entry.label) usedKeys.add(makePointKey(entry.label, entry.subIndex));
      }
    } else if (obj.type === 'polyline' && obj.showEndpointLabels && obj.endpointLabels) {
      for (const entry of obj.endpointLabels) {
        if (entry.label) usedKeys.add(makePointKey(entry.label, entry.subIndex));
      }
    } else if (obj.type === 'polygon' && obj.showEndpointLabels && obj.vertexLabels) {
      for (const entry of obj.vertexLabels) {
        if (entry.label) usedKeys.add(makePointKey(entry.label, entry.subIndex));
      }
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

/**
 * Allocates `count` distinct point labels sequentially without colliding
 * with existing points or labeled vertices/endpoints on the board.
 */
export function allocatePointLabels(
  objects: BoardObject[],
  config: PointNamingConfig,
  count: number
): PointLabelEntry[] {
  const result: PointLabelEntry[] = [];
  const extraUsed = new Set<string>();
  for (let i = 0; i < count; i++) {
    const next = getNextPointLabel(objects, config, extraUsed);
    result.push(next);
    extraUsed.add(makePointKey(next.label, next.subIndex));
  }
  return result;
}

const REVERSE_SUBSCRIPT_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(SUBSCRIPT_MAP).map(([k, v]) => [v, k])
);

export function normalizeSubscriptChars(raw: string): string {
  return raw
    .split('')
    .map((ch) => REVERSE_SUBSCRIPT_MAP[ch] ?? ch)
    .join('');
}

/**
 * Parses a token like "A", "A_1", or "A₁" into a PointLabelEntry.
 */
export function parsePointLabelToken(raw: string): PointLabelEntry {
  const trimmed = normalizeSubscriptChars(raw.trim());
  if (!trimmed) return { label: '' };
  const underscoreIdx = trimmed.indexOf('_');
  if (underscoreIdx !== -1) {
    const label = trimmed.slice(0, underscoreIdx).trim().toUpperCase().slice(0, 2);
    const sub = trimmed.slice(underscoreIdx + 1).trim().slice(0, 6);
    return sub ? { label, subIndex: sub } : { label };
  }
  const match = trimmed.match(/^([A-Za-zА-Яа-яЉЊЋЂЏЈљњћђџј]{1,2})(\d+|')$/);
  if (match) {
    return { label: match[1].toUpperCase(), subIndex: match[2] };
  }
  return { label: trimmed.toUpperCase().slice(0, 2) };
}

export function formatPointLabelToken(entry: PointLabelEntry): string {
  return formatPointDisplay(entry.label, entry.subIndex);
}

export function parsePointLabelList(raw: string): PointLabelEntry[] {
  return raw
    .split(',')
    .map((part) => parsePointLabelToken(part))
    .filter((entry) => entry.label.length > 0);
}

export function formatPointLabelList(entries: PointLabelEntry[]): string {
  return entries.map((e) => formatPointLabelToken(e)).join(', ');
}
