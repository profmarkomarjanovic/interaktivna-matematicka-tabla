import React, { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { worldToScreen } from '../board/geometry';
import { Camera } from '../board/types';
import { Translations } from '../i18n';

export interface InlineEditorState {
  id?: string; // present when editing an existing TextObj
  x: number;
  y: number;
  isKatex: boolean;
  initialValue: string;
  color: string;
  fontSize: number;
}

interface InlineTextEditorProps {
  editor: InlineEditorState;
  camera: Camera;
  t: Translations;
  onValueChange?: (value: string) => void;
  onCommit: (value: string) => void;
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
  t,
  onValueChange,
  onCommit,
  onCancel,
}) => {
  const [value, setValue] = useState(editor.initialValue);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onValueChangeRef = useRef(onValueChange);
  onValueChangeRef.current = onValueChange;

  useEffect(() => {
    setValue(editor.initialValue);
    onValueChangeRef.current?.(editor.initialValue);
  }, [editor.initialValue, editor.id, editor.x, editor.y]);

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
    const lines = Math.max(1, value.split('\n').length);
    const maxCols = Math.max(8, ...value.split('\n').map((l) => l.length + 2));
    return (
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
        <textarea
          ref={textareaRef}
          value={value}
          rows={lines}
          cols={Math.min(48, maxCols)}
          onChange={(e) => {
            const next = e.target.value;
            setValue(next);
            onValueChange?.(next);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              if (value.trim()) onCommit(value);
              else onCancel();
            } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              if (value.trim()) onCommit(value);
              else onCancel();
            }
          }}
          style={{
            color: editor.color,
            fontSize: `${editor.fontSize}px`,
            lineHeight: 1.35,
          }}
          className="bg-white/85 backdrop-blur-xs border-2 border-blue-500 rounded-lg px-2 py-1 font-medium outline-none resize-none shadow-md min-w-[110px]"
          placeholder="..."
        />
      </div>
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
