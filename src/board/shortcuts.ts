import { ToolType } from './types';

export type PenButtonAction = 'radial-empty' | 'radial-always' | 'pan';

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
};

const STORAGE_KEY = 'interaktivna-tabla-shortcuts-v1';

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'AltGraph']);

function normalizeKeyName(key: string): string {
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  return key;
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
    if (!raw) return { bindings: { ...DEFAULT_SHORTCUT_BINDINGS }, penButtonAction: 'radial-empty' };
    const parsed = JSON.parse(raw) as Partial<ShortcutSettings>;
    return {
      bindings: {
        ...DEFAULT_SHORTCUT_BINDINGS,
        ...(parsed.bindings ?? {}),
      },
      penButtonAction:
        parsed.penButtonAction === 'radial-always' ||
        parsed.penButtonAction === 'pan' ||
        parsed.penButtonAction === 'radial-empty'
          ? parsed.penButtonAction
          : 'radial-empty',
    };
  } catch {
    return { bindings: { ...DEFAULT_SHORTCUT_BINDINGS }, penButtonAction: 'radial-empty' };
  }
}

export function saveShortcutSettings(settings: ShortcutSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
