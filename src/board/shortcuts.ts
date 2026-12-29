import { ToolType } from './types';

export type PenButtonAction = 'radial-empty' | 'radial-always' | 'pan' | 'eraser';

export type ShortcutActionId =
  | 'radial-menu'
  | 'tool:select'
  | 'tool:pan'
  | 'tool:pen'
  | 'tool:eraser'
  | 'tool:point'
  | 'tool:segment'
  | 'tool:arrow'
  | 'tool:rectangle'
  | 'tool:circle'
  | 'tool:polygon'
  | 'tool:text'
  | 'math-convert-or-open'
  | 'toggle-ruler';

export interface ShortcutSettings {
  bindings: Record<ShortcutActionId, string>;
  penButtonAction: PenButtonAction;
  eraserHoldKey: string;
}

export const DEFAULT_SHORTCUT_BINDINGS: Record<ShortcutActionId, string> = {
  'radial-menu': 'Alt+Q',
  'tool:select': 'Alt+V',
  'tool:pan': 'Alt+H',
  'tool:pen': 'Alt+P',
  'tool:eraser': 'Alt+E',
  'tool:point': 'Alt+D',
  'tool:segment': 'Alt+L',
  'tool:arrow': 'Alt+A',
  'tool:rectangle': 'Alt+R',
  'tool:circle': 'Alt+C',
  'tool:polygon': 'Alt+G',
  'tool:text': 'Alt+T',
  'math-convert-or-open': 'Alt+M',
  'toggle-ruler': 'Alt+K',
};

export const DEFAULT_SHORTCUT_SETTINGS: ShortcutSettings = {
  bindings: { ...DEFAULT_SHORTCUT_BINDINGS },
  penButtonAction: 'radial-empty',
  eraserHoldKey: 'Control',
};

const STORAGE_KEY = 'interaktivna-tabla-shortcuts-v1';

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'AltGraph']);

function normalizeKeyName(key: string): string {
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  return key;
}

export function isModifierHoldKey(holdKey: string): boolean {
  const k = holdKey.trim().toLowerCase();
  return k === 'control' || k === 'ctrl' || k === 'shift' || k === 'alt' || k === 'meta';
}

export function normalizeHoldKeyFromEvent(e: { key: string; code?: string }): string | null {
  if (!e.key || e.key === 'Escape' || e.key === 'Dead' || e.key === 'Unidentified') return null;
  if (e.key === ' ') return 'Space';
  if (e.key.length === 1) return e.key.toUpperCase();
  return e.key;
}

export function matchesHoldKey(
  e: { key: string; code?: string },
  holdKey: string | undefined
): boolean {
  if (!holdKey) return false;
  const target = holdKey.trim().toLowerCase();
  if (!target) return false;
  const pressed = (e.key === ' ' ? 'space' : e.key).toLowerCase();
  if (target === 'ctrl' || target === 'control') {
    return pressed === 'control';
  }
  if (target === 'space') {
    return pressed === 'space' || e.code === 'Space';
  }
  return pressed === target;
}

export function formatHoldKeyLabel(holdKey: string | undefined): string {
  if (!holdKey) return 'Isključeno';
  const k = holdKey.trim();
  if (k === 'Control') return 'Ctrl';
  return k;
}

export function formatKeyEventToCombo(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): string | null {
  if (!e.key || MODIFIER_KEYS.has(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(normalizeKeyName(e.key));
  return parts.join('+');
}

export function matchesCombo(
  e: {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
  },
  combo: string | undefined
): boolean {
  if (!combo) return false;
  const pressed = formatKeyEventToCombo(e);
  if (!pressed) return false;
  return pressed.toLowerCase() === combo.trim().toLowerCase();
}

export function shortcutActionToTool(id: ShortcutActionId): ToolType | null {
  if (!id.startsWith('tool:')) return null;
  return id.slice(5) as ToolType;
}

export function loadShortcutSettings(): ShortcutSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        bindings: { ...DEFAULT_SHORTCUT_BINDINGS },
        penButtonAction: 'radial-empty',
        eraserHoldKey: DEFAULT_SHORTCUT_SETTINGS.eraserHoldKey,
      };
    }
    const parsed = JSON.parse(raw) as Partial<ShortcutSettings>;
    return {
      bindings: {
        ...DEFAULT_SHORTCUT_BINDINGS,
        ...(parsed.bindings ?? {}),
      },
      penButtonAction:
        parsed.penButtonAction === 'radial-always' ||
        parsed.penButtonAction === 'pan' ||
        parsed.penButtonAction === 'eraser' ||
        parsed.penButtonAction === 'radial-empty'
          ? parsed.penButtonAction
          : 'radial-empty',
      eraserHoldKey:
        typeof parsed.eraserHoldKey === 'string'
          ? parsed.eraserHoldKey
          : DEFAULT_SHORTCUT_SETTINGS.eraserHoldKey,
    };
  } catch {
    return {
      bindings: { ...DEFAULT_SHORTCUT_BINDINGS },
      penButtonAction: 'radial-empty',
      eraserHoldKey: DEFAULT_SHORTCUT_SETTINGS.eraserHoldKey,
    };
  }
}

export function saveShortcutSettings(settings: ShortcutSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
