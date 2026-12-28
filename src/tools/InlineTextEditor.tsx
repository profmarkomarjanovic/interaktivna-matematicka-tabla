import React, { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { worldToScreen } from '../board/geometry';
import { DEFAULT_TEXT_STYLE, TextStyleState } from '../board/textStyles';
import { Camera, TextAlign } from '../board/types';
import { Translations } from '../i18n';
import { TextFormatBar } from './TextFormatBar';

export interface InlineEditorState {
  id?: string; // present when editing an existing TextObj
  x: number;
  y: number;
  isKatex: boolean;
  initialValue: string;
  color: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'line-through';
  textAlign?: TextAlign;
  backgroundColor?: string;
}

interface InlineTextEditorProps {
  editor: InlineEditorState;
  camera: Camera;
  colors: string[];
  t: Translations;
  onValueChange?: (value: string) => void;
  onStyleChange?: (style: TextStyleState) => void;
  onCommit: (value: string, style?: TextStyleState) => void;
  onCancel: () => void;
}

const MATH_QUICK_INSERT = [
  { label: '·', insert: ' \\cdot ' },
  { label: ':', insert: ' : ' },
  { label: 'a/b', insert: '\\frac{a}{b}' },
  { label: '√', insert: '\\sqrt{x}' },
  { label: 'x²', insert: 'x^2' },
  { label: 'xₙ', insert: 'x_n' },
  { label: '{', insert: '\\begin{cases} a \\\\ b \\end{cases}' },
  { label: '∠', insert: '\\angle ' },
  { label: 'π', insert: '\\pi' },
  { label: '°', insert: '^\\circ' },
  { label: '±', insert: '\\pm ' },
  { label: '≤', insert: '\\le ' },
  { label: '≥', insert: '\\ge ' },
  { label: '≠', insert: '\\ne ' },
];

export const InlineTextEditor: React.FC<InlineTextEditorProps> = ({
  editor,
  camera,
  colors,
  t,
  onValueChange,
  onStyleChange,
  onCommit,
  onCancel,
}) => {
  const [value, setValue] = useState(editor.initialValue);
  const [textStyle, setTextStyle] = useState<TextStyleState>(() => ({
    fontFamily: editor.fontFamily ?? DEFAULT_TEXT_STYLE.fontFamily,
    fontSize: editor.fontSize,
    fontWeight: editor.fontWeight ?? DEFAULT_TEXT_STYLE.fontWeight,
    fontStyle: editor.fontStyle ?? DEFAULT_TEXT_STYLE.fontStyle,
    textDecoration: editor.textDecoration ?? DEFAULT_TEXT_STYLE.textDecoration,
    textAlign: editor.textAlign ?? DEFAULT_TEXT_STYLE.textAlign,
    color: editor.color,
    backgroundColor: editor.backgroundColor,
  }));
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onValueChangeRef = useRef(onValueChange);
  onValueChangeRef.current = onValueChange;
  const onStyleChangeRef = useRef(onStyleChange);
  onStyleChangeRef.current = onStyleChange;

  useEffect(() => {
    setValue(editor.initialValue);
    onValueChangeRef.current?.(editor.initialValue);
  }, [editor.initialValue, editor.id, editor.x, editor.y]);

  useEffect(() => {
    const nextStyle: TextStyleState = {
      fontFamily: editor.fontFamily ?? DEFAULT_TEXT_STYLE.fontFamily,
      fontSize: editor.fontSize,
      fontWeight: editor.fontWeight ?? DEFAULT_TEXT_STYLE.fontWeight,
      fontStyle: editor.fontStyle ?? DEFAULT_TEXT_STYLE.fontStyle,
      textDecoration: editor.textDecoration ?? DEFAULT_TEXT_STYLE.textDecoration,
      textAlign: editor.textAlign ?? DEFAULT_TEXT_STYLE.textAlign,
      color: editor.color,
      backgroundColor: editor.backgroundColor,
    };
    setTextStyle(nextStyle);
    onStyleChangeRef.current?.(nextStyle);
  }, [
    editor.id,
    editor.x,
    editor.y,
    editor.fontFamily,
    editor.fontSize,
    editor.fontWeight,
    editor.fontStyle,
    editor.textDecoration,
    editor.textAlign,
    editor.color,
    editor.backgroundColor,
  ]);

  const updateTextStyle = (patch: Partial<TextStyleState>) => {
    setTextStyle((prev) => {
      const next = { ...prev, ...patch };
      onStyleChangeRef.current?.(next);
      return next;
    });
  };

  useEffect(() => {
    const el = editor.isKatex ? inputRef.current : textareaRef.current;
    if (el) {
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [editor.isKatex, editor.id, editor.x, editor.y]);

  const sp = worldToScreen({ x: editor.x, y: editor.y }, camera);

  let previewHtml = '';
  if (editor.isKatex && value.trim()) {
    try {
      previewHtml = katex.renderToString(value, { throwOnError: false });
    } catch {
      previewHtml = value;
    }
  }

  if (!editor.isKatex) {
    const toolbarLeft = Math.max(12, Math.min(typeof window !== 'undefined' ? window.innerWidth - 520 : sp.x, sp.x));
    const toolbarTop = Math.max(12, sp.y - 46);
    const sharedTextStyle: React.CSSProperties = {
      fontSize: `${textStyle.fontSize}px`,
      fontFamily: textStyle.fontFamily,
      fontWeight: textStyle.fontWeight,
      fontStyle: textStyle.fontStyle,
      textDecoration: textStyle.textDecoration,
      textAlign: textStyle.textAlign,
      lineHeight: 1.35,
    };
    return (
      <>
        {/* Word-style formatting bar above the active text editor */}
        <div
          style={{
            position: 'absolute',
            left: toolbarLeft,
            top: toolbarTop,
            zIndex: 45,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <TextFormatBar
            style={textStyle}
            colors={colors}
            onChange={updateTextStyle}
            onResetDefault={() => updateTextStyle({ ...DEFAULT_TEXT_STYLE })}
            onFocusBack={() => textareaRef.current?.focus()}
          />
        </div>

        <div
          style={{
            position: 'absolute',
            left: sp.x,
            top: sp.y,
            transform: `scale(${camera.zoom})`,
            transformOrigin: 'top left',
            zIndex: 40,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="inline-grid relative">
            {/* Mirror sizer: expands box automatically in width and height without wrapping or clipping */}
            <div
              aria-hidden="true"
              style={{
                ...sharedTextStyle,
                gridArea: '1 / 1',
                whiteSpace: 'pre',
              }}
              className="invisible px-2 py-1 border-2 border-transparent min-w-[120px]"
            >
              {value + (value.endsWith('\n') || value === '' ? '\u200b' : '') + '  '}
            </div>

            <textarea
              ref={textareaRef}
              value={value}
              wrap="off"
              onChange={(e) => {
                const next = e.target.value;
                setValue(next);
                onValueChange?.(next);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if ((e.ctrlKey || e.metaKey) && !e.altKey) {
                  const lower = e.key.toLowerCase();
                  if (lower === 'b') {
                    e.preventDefault();
                    updateTextStyle({ fontWeight: textStyle.fontWeight === 'bold' ? 'normal' : 'bold' });
                    return;
                  }
                  if (lower === 'i') {
                    e.preventDefault();
                    updateTextStyle({ fontStyle: textStyle.fontStyle === 'italic' ? 'normal' : 'italic' });
                    return;
                  }
                  if (lower === 'u') {
                    e.preventDefault();
                    updateTextStyle({
                      textDecoration: textStyle.textDecoration === 'underline' ? 'none' : 'underline',
                    });
                    return;
                  }
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  if (value.trim()) onCommit(value, textStyle);
                  else onCancel();
                } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  if (value.trim()) onCommit(value, textStyle);
                  else onCancel();
                }
              }}
              style={{
                ...sharedTextStyle,
                gridArea: '1 / 1',
                color: textStyle.color,
                backgroundColor: textStyle.backgroundColor ?? 'rgba(255,255,255,0.88)',
                whiteSpace: 'pre',
              }}
              className="w-full h-full overflow-hidden backdrop-blur-xs border-2 border-blue-500 rounded-lg px-2 py-1 outline-none resize-none shadow-md min-w-[120px]"
              placeholder="..."
            />
          </div>
        </div>
      </>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: Math.max(12, sp.x),
        top: Math.max(12, sp.y),
        transform: 'translate(0, -50%)',
        zIndex: 40,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="bg-white/95 backdrop-blur-md border border-blue-300 rounded-2xl shadow-xl p-3 w-[360px] max-w-[92vw]"
    >
      <div className="flex flex-wrap gap-1 mb-2">
        {MATH_QUICK_INSERT.map((sc) => (
          <button
            key={sc.label}
            type="button"
            onClick={() => {
              setValue((prev) => {
                const next = prev + sc.insert;
                onValueChange?.(next);
                return next;
              });
              inputRef.current?.focus();
            }}
            className="px-2 py-0.5 text-xs font-semibold rounded-md bg-slate-100 hover:bg-blue-100 text-slate-700 transition"
          >
            {sc.label}
          </button>
        ))}
      </div>

      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          onValueChange?.(next);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            if (value.trim()) onCommit(value.trim());
            else onCancel();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            if (value.trim()) onCommit(value.trim());
            else onCancel();
          }
        }}
        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-mono"
        placeholder="npr. c^2 = a^2 + b^2"
      />

      {previewHtml && (
        <div className="mt-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-center text-base overflow-x-auto">
          <span dangerouslySetInnerHTML={{ __html: previewHtml }} />
        </div>
      )}

      <div className="flex items-center justify-between mt-2 text-[11px] text-slate-400">
        <span>Enter = {t.confirm} · Esc = {t.cancel}</span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={!value.trim()}
            onClick={() => value.trim() && onCommit(value.trim())}
            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-40"
          >
            {t.confirm}
          </button>
        </div>
      </div>
    </div>
  );
};
