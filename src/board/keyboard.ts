import { ToolType } from './types';
import { matchesCombo, ShortcutActionId, shortcutActionToTool } from './shortcuts';

export interface KeyAction {
  type:
    | 'tool'
    | 'toggle-ruler'
    | 'undo'
    | 'redo'
    | 'select-all'
    | 'duplicate'
    | 'delete'
    | 'group'
    | 'ungroup'
    | 'nudge'
    | 'color'
    | 'width'
    | 'math-convert-or-open'
    | 'open-radial-menu'
    | 'toggle-shortcuts'
    | 'close-polygon'
    | 'cancel'
    | 'spawn-text'
    | 'none';
  tool?: ToolType;
  dx?: number;
  dy?: number;
  colorIndex?: number;
  widthDelta?: number;
  char?: string;
}

export function isEditableElement(el: EventTarget | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable
  );
}

export function isPrintableTypingKey(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.key === ' ' || e.key === '?') return false;
  // Single Unicode character (covers Latin, Serbian Cyrillic, digits, punctuation, math symbols)
  return Array.from(e.key).length === 1;
}

export function resolveKeyAction(
  e: {
    key: string;
    code?: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
  },
  ctx: {
    isEditingText: boolean;
    isModalOpen: boolean;
    hasSelection: boolean;
    isDrawingPolygon: boolean;
    activeElementEditable: boolean;
    customBindings?: Partial<Record<ShortcutActionId, string>>;
  }
): KeyAction {
  if (ctx.isEditingText || ctx.isModalOpen || ctx.activeElementEditable) {
    return { type: 'none' };
  }

  // Check custom bindings first (including radial menu trigger)
  if (ctx.customBindings) {
    if (matchesCombo(e, ctx.customBindings['radial-menu'])) {
      return { type: 'open-radial-menu' };
    }
    for (const [id, combo] of Object.entries(ctx.customBindings) as Array<[ShortcutActionId, string]>) {
      if (id === 'radial-menu' || !combo) continue;
      if (matchesCombo(e, combo)) {
        if (id === 'math-convert-or-open') return { type: 'math-convert-or-open' };
        if (id === 'toggle-ruler') return { type: 'toggle-ruler' };
        if (id.startsWith('color:')) {
          const idx = Number(id.slice(6));
          if (Number.isInteger(idx) && idx >= 0) return { type: 'color', colorIndex: idx };
        }
        const tool = shortcutActionToTool(id);
        if (tool) return { type: 'tool', tool };
      }
    }
  } else if (e.altKey && e.key.toLowerCase() === 'q') {
    return { type: 'open-radial-menu' };
  }

  const mod = e.ctrlKey || e.metaKey;
  const lower = e.key.toLowerCase();

  // Ctrl/Cmd shortcuts
  if (mod) {
    if (lower === 'z' && !e.shiftKey) return { type: 'undo' };
    if (lower === 'y' || (lower === 'z' && e.shiftKey)) return { type: 'redo' };
    if (lower === 'a') return { type: 'select-all' };
    if (lower === 'd') return { type: 'duplicate' };
    if (lower === 'g' && !e.shiftKey) return { type: 'group' };
    if (lower === 'g' && e.shiftKey) return { type: 'ungroup' };
    if (lower === 'm' && e.shiftKey) return { type: 'math-convert-or-open' };
    if (e.key >= '1' && e.key <= '6') return { type: 'color', colorIndex: Number(e.key) - 1 };
    if (e.key === '[') return { type: 'width', widthDelta: -1 };
    if (e.key === ']') return { type: 'width', widthDelta: 1 };
    return { type: 'none' };
  }

  // Alt+<key> tool switching shortcuts
  if (e.altKey) {
    switch (lower) {
      case 'v':
        return { type: 'tool', tool: 'select' };
      case 'h':
        return { type: 'tool', tool: 'pan' };
      case 'p':
        return { type: 'tool', tool: 'pen' };
      case 'e':
        return { type: 'tool', tool: 'eraser' };
      case 'd':
        return { type: 'tool', tool: 'point' };
      case 'l':
        return { type: 'tool', tool: 'segment' };
      case 'a':
        return { type: 'tool', tool: 'arrow' };
      case 'r':
        return { type: 'tool', tool: 'rectangle' };
      case 'c':
        return { type: 'tool', tool: 'circle' };
      case 'g':
        return { type: 'tool', tool: 'polygon' };
      case 't':
        return { type: 'tool', tool: 'text' };
      case 'm':
        return { type: 'math-convert-or-open' };
      case 'k':
        return { type: 'toggle-ruler' };
    }
    return { type: 'none' };
  }

  // Non-modifier control keys
  if (e.key === 'Escape') {
    if (ctx.isDrawingPolygon) return { type: 'cancel' };
    return { type: 'tool', tool: 'select' };
  }
  if (e.key === 'Enter' && ctx.isDrawingPolygon) {
    return { type: 'close-polygon' };
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.hasSelection) {
    return { type: 'delete' };
  }
  if (ctx.hasSelection && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const step = e.shiftKey ? 10 : 1;
    return {
      type: 'nudge',
      dx: e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
      dy: e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
    };
  }
  if (e.key === '?') {
    return { type: 'toggle-shortcuts' };
  }

  // Pointer-first typing rule: any printable character spawns inline text on canvas!
  if (isPrintableTypingKey(e)) {
    return { type: 'spawn-text', char: e.key };
  }

  return { type: 'none' };
}
