import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Italic,
  RotateCcw,
  Strikethrough,
  Underline,
} from 'lucide-react';
import {
  DEFAULT_TEXT_STYLE,
  FONT_OPTIONS,
  TEXT_HIGHLIGHT_COLORS,
  TextStyleState,
} from '../board/textStyles';

interface TextFormatBarProps {
  style: TextStyleState;
  colors: string[];
  onChange: (patch: Partial<TextStyleState>) => void;
  onResetDefault?: () => void;
  onFocusBack?: () => void;
}

const FONT_SIZES = [14, 16, 18, 22, 26, 32, 40, 52];

export const TextFormatBar: React.FC<TextFormatBarProps> = ({
  style,
  colors,
  onChange,
  onResetDefault,
  onFocusBack,
}) => {
  const wrap = (fn: () => void) => {
    fn();
    onFocusBack?.();
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="flex flex-wrap items-center gap-1 px-2 py-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl text-xs text-slate-700"
    >
      {/* Font family */}
      <select
        value={style.fontFamily}
        onChange={(e) => wrap(() => onChange({ fontFamily: e.target.value }))}
        title="Font"
        style={{ fontFamily: style.fontFamily }}
        className="h-7 px-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium outline-none max-w-[148px]"
      >
        <optgroup label="Standardni fontovi">
          {FONT_OPTIONS.filter((f) => f.category === 'standard').map((f) => (
            <option key={f.id} value={f.family} style={{ fontFamily: f.family }}>
              {f.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Rukopisni fontovi">
          {FONT_OPTIONS.filter((f) => f.category === 'handwriting').map((f) => (
            <option key={f.id} value={f.family} style={{ fontFamily: f.family }}>
              {f.label}
            </option>
          ))}
        </optgroup>
      </select>

      {/* Font size */}
      <div className="flex items-center border border-slate-200 rounded-lg bg-slate-50 h-7">
        <button
          type="button"
          title="Smanji font"
          onClick={() => wrap(() => onChange({ fontSize: Math.max(10, style.fontSize - 2) }))}
          className="px-1.5 h-full hover:bg-slate-200/70 rounded-l-lg font-bold"
        >
          -
        </button>
        <select
          value={style.fontSize}
          onChange={(e) => wrap(() => onChange({ fontSize: Number(e.target.value) }))}
          title="Veličina slova"
          className="h-full bg-transparent px-0.5 text-[11px] font-semibold outline-none text-center"
        >
          {!FONT_SIZES.includes(style.fontSize) && (
            <option value={style.fontSize}>{style.fontSize}</option>
          )}
          {FONT_SIZES.map((sz) => (
            <option key={sz} value={sz}>
              {sz}
            </option>
          ))}
        </select>
        <button
          type="button"
          title="Povećaj font"
          onClick={() => wrap(() => onChange({ fontSize: Math.min(96, style.fontSize + 2) }))}
          className="px-1.5 h-full hover:bg-slate-200/70 rounded-r-lg font-bold"
        >
          +
        </button>
      </div>

      <div className="w-px h-5 bg-slate-200 mx-0.5" />

      {/* Bold / Italic / Underline / Strikethrough */}
      <button
        type="button"
        title="Podebljano (Ctrl+B)"
        onClick={() =>
          wrap(() =>
            onChange({ fontWeight: style.fontWeight === 'bold' ? 'normal' : 'bold' })
          )
        }
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
          style.fontWeight === 'bold'
            ? 'bg-blue-100 text-blue-700'
            : 'hover:bg-slate-100 text-slate-600'
        }`}
      >
        <Bold className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Kurziv (Ctrl+I)"
        onClick={() =>
          wrap(() =>
            onChange({ fontStyle: style.fontStyle === 'italic' ? 'normal' : 'italic' })
          )
        }
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
          style.fontStyle === 'italic'
            ? 'bg-blue-100 text-blue-700'
            : 'hover:bg-slate-100 text-slate-600'
        }`}
      >
        <Italic className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Podvučeno (Ctrl+U)"
        onClick={() =>
          wrap(() =>
            onChange({
              textDecoration: style.textDecoration === 'underline' ? 'none' : 'underline',
            })
          )
        }
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
          style.textDecoration === 'underline'
            ? 'bg-blue-100 text-blue-700'
            : 'hover:bg-slate-100 text-slate-600'
        }`}
      >
        <Underline className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Precrtano"
        onClick={() =>
          wrap(() =>
            onChange({
              textDecoration: style.textDecoration === 'line-through' ? 'none' : 'line-through',
            })
          )
        }
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
          style.textDecoration === 'line-through'
            ? 'bg-blue-100 text-blue-700'
            : 'hover:bg-slate-100 text-slate-600'
        }`}
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </button>

      <div className="w-px h-5 bg-slate-200 mx-0.5" />

      {/* Alignment */}
      <button
        type="button"
        title="Poravnaj levo"
        onClick={() => wrap(() => onChange({ textAlign: 'left' }))}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
          style.textAlign === 'left'
            ? 'bg-blue-100 text-blue-700'
            : 'hover:bg-slate-100 text-slate-600'
        }`}
      >
        <AlignLeft className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Centriraj"
        onClick={() => wrap(() => onChange({ textAlign: 'center' }))}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
          style.textAlign === 'center'
            ? 'bg-blue-100 text-blue-700'
            : 'hover:bg-slate-100 text-slate-600'
        }`}
      >
        <AlignCenter className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Poravnaj desno"
        onClick={() => wrap(() => onChange({ textAlign: 'right' }))}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
          style.textAlign === 'right'
            ? 'bg-blue-100 text-blue-700'
            : 'hover:bg-slate-100 text-slate-600'
        }`}
      >
        <AlignRight className="w-3.5 h-3.5" />
      </button>

      <div className="w-px h-5 bg-slate-200 mx-0.5" />

      {/* Text color */}
      <div className="flex items-center gap-1 px-0.5">
        {colors.slice(0, 5).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => wrap(() => onChange({ color: c }))}
            style={{ backgroundColor: c }}
            className={`w-4 h-4 rounded-full border transition ${
              style.color === c ? 'border-blue-500 scale-125' : 'border-slate-300'
            }`}
          />
        ))}
      </div>

      {/* Highlight background */}
      <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200">
        <Highlighter className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
        {TEXT_HIGHLIGHT_COLORS.map((hl) => (
          <button
            key={hl.label}
            type="button"
            title={hl.label}
            onClick={() => wrap(() => onChange({ backgroundColor: hl.value }))}
            style={{ backgroundColor: hl.value ?? '#ffffff' }}
            className={`w-4 h-4 rounded border transition ${
              style.backgroundColor === hl.value
                ? 'border-blue-600 scale-120 ring-1 ring-blue-400'
                : 'border-slate-300'
            }`}
          >
            {!hl.value && <span className="block w-full h-px bg-rose-400 -rotate-45 translate-y-[7px]" />}
          </button>
        ))}
      </div>

      {/* Reset to default style */}
      <button
        type="button"
        title="Podrazumevani stil"
        onClick={() =>
          wrap(() => {
            if (onResetDefault) onResetDefault();
            else onChange({ ...DEFAULT_TEXT_STYLE });
          })
        }
        className="ml-0.5 p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
