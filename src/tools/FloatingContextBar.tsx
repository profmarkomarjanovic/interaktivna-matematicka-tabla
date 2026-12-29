import React from 'react';
import { Copy, Edit3, Sigma, Trash2, Wand2 } from 'lucide-react';
import { getSelectionBounds, worldToScreen } from '../board/geometry';
import { DEFAULT_TEXT_STYLE, TextStyleState } from '../board/textStyles';
import { BoardObject, Camera, PointObj, TextObj } from '../board/types';
import { Translations } from '../i18n';
import { TextFormatBar } from './TextFormatBar';

interface FloatingContextBarProps {
  selectedObjects: BoardObject[];
  camera: Camera;
  colors: string[];
  t: Translations;
  onChangeColor: (color: string) => void;
  onChangeWidth: (width: number) => void;
  onToggleDashed: () => void;
  onChangeTextStyle?: (patch: Partial<TextStyleState>) => void;
  onEditText?: (obj: TextObj) => void;
  onUpdatePointLabel?: (id: string, label: string, subIndex?: string) => void;
  onConvertToFormula: () => void;
  onRemoveImageBackground?: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const FloatingContextBar: React.FC<FloatingContextBarProps> = ({
  selectedObjects,
  camera,
  colors,
  t,
  onChangeColor,
  onChangeWidth,
  onToggleDashed,
  onChangeTextStyle,
  onEditText,
  onUpdatePointLabel,
  onConvertToFormula,
  onRemoveImageBackground,
  onDuplicate,
  onDelete,
}) => {
  if (selectedObjects.length === 0) return null;
  const bounds = getSelectionBounds(selectedObjects);
  if (!bounds) return null;

  const topLeft = worldToScreen({ x: bounds.cx, y: bounds.y }, camera);
  const hasInk = selectedObjects.some((o) => o.type === 'freehand');
  const isSingleImage = selectedObjects.length === 1 && selectedObjects[0].type === 'image';
  const singlePoint =
    selectedObjects.length === 1 && selectedObjects[0].type === 'point'
      ? (selectedObjects[0] as PointObj)
      : null;
  const plainTextObjects = selectedObjects.filter(
    (o): o is TextObj => o.type === 'text' && !o.isKatex
  );
  const isPlainTextSelection =
    plainTextObjects.length > 0 && plainTextObjects.length === selectedObjects.length;
  const first = selectedObjects[0];

  const top = Math.max(12, topLeft.y - 68);
  const left = Math.max(isPlainTextSelection ? 280 : 180, topLeft.x);

  if (isPlainTextSelection && onChangeTextStyle) {
    const firstText = plainTextObjects[0];
    const currentStyle: TextStyleState = {
      fontFamily: firstText.fontFamily ?? DEFAULT_TEXT_STYLE.fontFamily,
      fontSize: firstText.fontSize,
      fontWeight: firstText.fontWeight ?? DEFAULT_TEXT_STYLE.fontWeight,
      fontStyle: firstText.fontStyle ?? DEFAULT_TEXT_STYLE.fontStyle,
      textDecoration: firstText.textDecoration ?? DEFAULT_TEXT_STYLE.textDecoration,
      textAlign: firstText.textAlign ?? DEFAULT_TEXT_STYLE.textAlign,
      color: firstText.color,
      backgroundColor: firstText.backgroundColor,
    };

    return (
      <div
        style={{
          position: 'absolute',
          left,
          top,
          transform: 'translateX(-50%)',
          zIndex: 35,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex items-center gap-1.5"
      >
        <TextFormatBar
          style={currentStyle}
          colors={colors}
          onChange={onChangeTextStyle}
          onResetDefault={() => onChangeTextStyle({ ...DEFAULT_TEXT_STYLE })}
        />
        <div className="flex items-center gap-1 px-1.5 py-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl">
          {plainTextObjects.length === 1 && onEditText && (
            <button
              type="button"
              onClick={() => onEditText(firstText)}
              title="Izmeni tekst"
              className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onDuplicate}
            title={t.duplicate}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title={t.deleteSelected}
            className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        transform: 'translateX(-50%)',
        zIndex: 35,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg"
    >
      {!isSingleImage && (
        <>
          {/* Color dots */}
          <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
            {colors.slice(0, 5).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChangeColor(c)}
                style={{ backgroundColor: c }}
                className={`w-4 h-4 rounded-full border transition ${
                  first.color === c ? 'border-blue-500 scale-125' : 'border-slate-200'
                }`}
              />
            ))}
          </div>

          {/* Stroke width quick step */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-200">
            {[2, 4, 6].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onChangeWidth(w)}
                className={`w-6 h-6 rounded-lg flex items-center justify-center transition ${
                  first.width === w ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  style={{ width: w + 2, height: w + 2 }}
                  className="rounded-full bg-current block"
                />
              </button>
            ))}
          </div>

          {/* Dash toggle */}
          <button
            type="button"
            onClick={onToggleDashed}
            title={t.dashedLine}
            className={`px-2 py-1 rounded-lg text-xs font-bold transition ${
              first.dashed ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-600'
            }`}
          >
            ---
          </button>
        </>
      )}

      {/* Point label & subscript editor */}
      {singlePoint && onUpdatePointLabel && (
        <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200 text-xs">
          <input
            type="text"
            maxLength={2}
            value={singlePoint.label ?? ''}
            onChange={(e) =>
              onUpdatePointLabel(
                singlePoint.id,
                e.target.value.toUpperCase(),
                singlePoint.subIndex
              )
            }
            placeholder="A"
            title={t.pointBaseLetter}
            className="w-8 h-6 px-1 text-center font-bold rounded-md border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <span className="text-slate-400 font-bold">_</span>
          <input
            type="text"
            maxLength={6}
            value={singlePoint.subIndex ?? ''}
            onChange={(e) =>
              onUpdatePointLabel(
                singlePoint.id,
                singlePoint.label ?? 'A',
                e.target.value || undefined
              )
            }
            placeholder="idx"
            title={t.pointIndex}
            className="w-10 h-6 px-1 text-center font-semibold rounded-md border border-slate-200 bg-slate-50 text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      )}

      {/* Remove Image Background */}
      {isSingleImage && onRemoveImageBackground && (
        <button
          type="button"
          onClick={onRemoveImageBackground}
          title={t.removeBackground}
          className="px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold flex items-center gap-1.5 transition"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{t.removeBackground}</span>
        </button>
      )}

      {/* Ink-to-Math Sigma button */}
      {hasInk && (
        <button
          type="button"
          onClick={onConvertToFormula}
          title={t.convertToFormula}
          className="px-2.5 py-1 rounded-lg bg-violet-600 text-white hover:bg-violet-700 text-xs font-bold flex items-center gap-1 transition"
        >
          <Sigma className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Duplicate */}
      <button
        type="button"
        onClick={onDuplicate}
        title={t.duplicate}
        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition"
      >
        <Copy className="w-3.5 h-3.5" />
      </button>

      {/* Delete */}
      <button
        type="button"
        onClick={onDelete}
        title={t.deleteSelected}
        className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 transition"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
