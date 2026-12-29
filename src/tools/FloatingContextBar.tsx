import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Copy, Edit3, Link2, Scissors, Sigma, Trash2, Wand2 } from 'lucide-react';
import { getSegmentExtensions, getSelectionBounds, worldToScreen } from '../board/geometry';
import { DEFAULT_TEXT_STYLE, TextStyleState } from '../board/textStyles';
import {
  formatPointLabelList,
  formatPointLabelToken,
  parsePointLabelList,
  parsePointLabelToken,
  sanitizeBaseLetter,
  sanitizeSubIndex,
} from '../board/pointLabel';
import {
  ArrowHeadStyle,
  BoardObject,
  Camera,
  PointLabelEntry,
  PointObj,
  PolygonObj,
  PolylineObj,
  SegmentObj,
  TextObj,
} from '../board/types';
import { Translations } from '../i18n';
import { ARROW_HEAD_STYLES, ArrowHeadIcon } from './ArrowHeadIcon';
import { SegmentIcon } from './SegmentIcon';
import { TextFormatBar } from './TextFormatBar';

interface FloatingContextBarProps {
  selectedObjects: BoardObject[];
  camera: Camera;
  colors: string[];
  t: Translations;
  onChangeColor: (color: string) => void;
  onChangeWidth: (width: number) => void;
  onToggleDashed: () => void;
  onToggleEndpoints?: () => void;
  onTogglePointNames?: () => void;
  onUpdatePointNames?: (entries: PointLabelEntry[]) => void;
  onToggleExtendStart?: () => void;
  onToggleExtendEnd?: () => void;
  onToggleFullLine?: () => void;
  onMergeSegments?: () => void;
  onSplitSegments?: () => void;
  onChangeTextStyle?: (patch: Partial<TextStyleState>) => void;
  onEditText?: (obj: TextObj) => void;
  onUpdatePointLabel?: (id: string, label: string, subIndex?: string) => void;
  onUpdateArrow?: (
    patch: Partial<Pick<SegmentObj, 'startArrow' | 'endArrow' | 'showVectorLabel' | 'vectorLabel' | 'vectorSubIndex'>>
  ) => void;
  onSwapArrowDirection?: () => void;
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
  onToggleEndpoints,
  onTogglePointNames,
  onUpdatePointNames,
  onToggleExtendStart,
  onToggleExtendEnd,
  onToggleFullLine,
  onMergeSegments,
  onSplitSegments,
  onChangeTextStyle,
  onEditText,
  onUpdatePointLabel,
  onUpdateArrow,
  onSwapArrowDirection,
  onConvertToFormula,
  onRemoveImageBackground,
  onDuplicate,
  onDelete,
}) => {
  const [arrowPicker, setArrowPicker] = useState<'start' | 'end' | null>(null);
  const [pointIndexPickerOpen, setPointIndexPickerOpen] = useState<boolean>(false);
  const [quickBaseLetter, setQuickBaseLetter] = useState<string>('A');
  const [quickFixedIndex, setQuickFixedIndex] = useState<string>('1');
  const [pointListDraft, setPointListDraft] = useState<string>('');
  const [segDraft0, setSegDraft0] = useState<string>('');
  const [segDraft1, setSegDraft1] = useState<string>('');
  const [editingPointInput, setEditingPointInput] = useState<boolean>(false);

  const singleSelectedId = selectedObjects.length === 1 ? selectedObjects[0].id : null;
  const singleSelectedObj = selectedObjects.length === 1 ? selectedObjects[0] : null;
  const serializedShapeLabels =
    singleSelectedObj?.type === 'segment'
      ? JSON.stringify(singleSelectedObj.endpointLabels ?? [])
      : singleSelectedObj?.type === 'polyline'
        ? JSON.stringify(singleSelectedObj.endpointLabels ?? [])
        : singleSelectedObj?.type === 'polygon'
          ? JSON.stringify(singleSelectedObj.vertexLabels ?? [])
          : '';

  useEffect(() => {
    setPointIndexPickerOpen(false);
  }, [singleSelectedId]);

  useEffect(() => {
    if (editingPointInput || !singleSelectedObj) return;
    if (singleSelectedObj.type === 'segment') {
      setSegDraft0(formatPointLabelToken(singleSelectedObj.endpointLabels?.[0] ?? { label: 'A' }));
      setSegDraft1(formatPointLabelToken(singleSelectedObj.endpointLabels?.[1] ?? { label: 'B' }));
    } else if (singleSelectedObj.type === 'polyline') {
      setPointListDraft(formatPointLabelList(singleSelectedObj.endpointLabels ?? []));
    } else if (singleSelectedObj.type === 'polygon') {
      setPointListDraft(formatPointLabelList(singleSelectedObj.vertexLabels ?? []));
    }
  }, [singleSelectedId, serializedShapeLabels, editingPointInput, singleSelectedObj]);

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
  const arrowObjects = selectedObjects.filter(
    (o): o is SegmentObj => o.type === 'segment' && o.kind === 'arrow'
  );
  const isArrowSelection =
    arrowObjects.length > 0 && arrowObjects.length === selectedObjects.length;
  const singleArrow = arrowObjects.length === 1 ? arrowObjects[0] : null;
  const singleLinear =
    selectedObjects.length === 1 &&
    ((selectedObjects[0].type === 'segment' && selectedObjects[0].kind !== 'arrow') ||
      selectedObjects[0].type === 'polyline')
      ? (selectedObjects[0] as SegmentObj | PolylineObj)
      : null;
  const singlePolygon =
    selectedObjects.length === 1 && selectedObjects[0].type === 'polygon'
      ? (selectedObjects[0] as PolygonObj)
      : null;
  const singleLabeledShape =
    selectedObjects.length === 1 &&
    (selectedObjects[0].type === 'segment' ||
      selectedObjects[0].type === 'polyline' ||
      selectedObjects[0].type === 'polygon')
      ? (selectedObjects[0] as SegmentObj | PolylineObj | PolygonObj)
      : null;
  const linearExt = singleLinear
    ? singleLinear.type === 'segment'
      ? getSegmentExtensions(singleLinear)
      : { extendStart: Boolean(singleLinear.extendStart), extendEnd: Boolean(singleLinear.extendEnd) }
    : null;
  const canMergeSegments =
    selectedObjects.length >= 2 &&
    selectedObjects.every(
      (o) => (o.type === 'segment' && o.kind !== 'arrow') || o.type === 'polyline'
    );
  const canSplitSegments =
    selectedObjects.length >= 1 &&
    selectedObjects.every(
      (o) => o.type === 'polyline' || (o.type === 'segment' && o.kind !== 'arrow')
    );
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

          {/* Segment / Polyline / Polygon point names & endpoints */}
          {singleLabeledShape && (onTogglePointNames || (singlePolygon && onToggleEndpoints)) && (
            <div className="flex items-center gap-1 pl-1.5 border-l border-slate-200">
              {singlePolygon && onToggleEndpoints && (
                <button
                  type="button"
                  onClick={onToggleEndpoints}
                  title={t.showEndpoints}
                  className={`px-1.5 py-1 rounded-lg flex items-center justify-center transition ${
                    singlePolygon.showEndpoints
                      ? 'bg-blue-100 text-blue-700'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  <SegmentIcon className="w-3.5 h-3.5" />
                </button>
              )}
              {onTogglePointNames && (
                <button
                  type="button"
                  onClick={onTogglePointNames}
                  title={t.showPointNames}
                  className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    singleLabeledShape.showEndpointLabels
                      ? 'bg-blue-100 text-blue-700'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  A, B
                </button>
              )}
              {singleLabeledShape.showEndpointLabels && onUpdatePointNames && (
                <div className="relative flex items-center gap-1">
                  {singleLabeledShape.type === 'segment' ? (
                    <div className="flex items-center gap-0.5 text-xs">
                      <input
                        type="text"
                        maxLength={8}
                        value={segDraft0}
                        onFocus={() => setEditingPointInput(true)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSegDraft0(val);
                          const parsed = parsePointLabelToken(val);
                          if (parsed.label) {
                            const second = singleLabeledShape.endpointLabels?.[1] ?? { label: 'B' };
                            onUpdatePointNames([parsed, second]);
                          }
                        }}
                        onBlur={() => {
                          setEditingPointInput(false);
                          setSegDraft0(
                            formatPointLabelToken(
                              singleLabeledShape.endpointLabels?.[0] ?? { label: 'A' }
                            )
                          );
                        }}
                        title={t.pointNames}
                        className="w-10 h-6 px-1 text-center font-bold rounded-md border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <span className="text-slate-400">-</span>
                      <input
                        type="text"
                        maxLength={8}
                        value={segDraft1}
                        onFocus={() => setEditingPointInput(true)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSegDraft1(val);
                          const parsed = parsePointLabelToken(val);
                          if (parsed.label) {
                            const firstLbl = singleLabeledShape.endpointLabels?.[0] ?? { label: 'A' };
                            onUpdatePointNames([firstLbl, parsed]);
                          }
                        }}
                        onBlur={() => {
                          setEditingPointInput(false);
                          setSegDraft1(
                            formatPointLabelToken(
                              singleLabeledShape.endpointLabels?.[1] ?? { label: 'B' }
                            )
                          );
                        }}
                        title={t.pointNames}
                        className="w-10 h-6 px-1 text-center font-bold rounded-md border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={pointListDraft}
                      onFocus={() => setEditingPointInput(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPointListDraft(val);
                        const parsed = parsePointLabelList(val);
                        if (parsed.length > 0) {
                          onUpdatePointNames(parsed);
                        }
                      }}
                      onBlur={() => {
                        setEditingPointInput(false);
                        setPointListDraft(
                          formatPointLabelList(
                            singleLabeledShape.type === 'polygon'
                              ? (singleLabeledShape.vertexLabels ?? [])
                              : (singleLabeledShape.endpointLabels ?? [])
                          )
                        );
                      }}
                      placeholder="A, B, C"
                      title={t.pointNames}
                      className="w-32 h-6 px-1.5 text-xs font-bold rounded-md border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => setPointIndexPickerOpen((p) => !p)}
                    title={t.pointIndex}
                    className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      pointIndexPickerOpen
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 hover:bg-blue-100 text-slate-700'
                    }`}
                  >
                    A₁
                  </button>

                  {pointIndexPickerOpen && (() => {
                    const count =
                      singleLabeledShape.type === 'segment'
                        ? 2
                        : singleLabeledShape.points.length;
                    const currentEntries =
                      singleLabeledShape.type === 'polygon'
                        ? (singleLabeledShape.vertexLabels ?? [])
                        : (singleLabeledShape.endpointLabels ?? []);

                    const existingBases = Array.from(
                      { length: count },
                      (_, i) => currentEntries[i]?.label || String.fromCharCode(65 + (i % 26))
                    );
                    const hasDuplicateBases = new Set(existingBases).size < count;
                    const distinctBases = hasDuplicateBases
                      ? Array.from({ length: count }, (_, i) => String.fromCharCode(65 + (i % 26)))
                      : existingBases;

                    const applyLetters = () => {
                      const next: PointLabelEntry[] = distinctBases.map((label) => ({ label }));
                      onUpdatePointNames(next);
                      setPointIndexPickerOpen(false);
                    };

                    const applySeqIndex = (base: string) => {
                      const cleanBase = sanitizeBaseLetter(base);
                      const next: PointLabelEntry[] = Array.from({ length: count }, (_, i) => ({
                        label: cleanBase,
                        subIndex: String(i + 1),
                      }));
                      onUpdatePointNames(next);
                    };

                    const applyFixedIndex = (idx: string) => {
                      const cleanIdx = sanitizeSubIndex(idx) || '1';
                      const next: PointLabelEntry[] = distinctBases.map((label) => ({
                        label,
                        subIndex: cleanIdx,
                      }));
                      onUpdatePointNames(next);
                    };

                    return (
                      <div className="absolute left-0 top-full mt-1.5 p-2 rounded-xl bg-white border border-slate-200 shadow-xl space-y-1.5 z-40 w-56 text-xs">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={applyLetters}
                            className="flex-1 py-1 px-2 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 font-semibold transition"
                          >
                            A, B, C
                          </button>
                          <button
                            type="button"
                            onClick={() => applySeqIndex(quickBaseLetter)}
                            className="flex-1 py-1 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold transition"
                          >
                            {quickBaseLetter}₁, {quickBaseLetter}₂
                          </button>
                          <button
                            type="button"
                            onClick={() => applyFixedIndex(quickFixedIndex)}
                            className="flex-1 py-1 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold transition"
                          >
                            A{quickFixedIndex === "'" ? "'" : '₁'}, B{quickFixedIndex === "'" ? "'" : '₁'}
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                          <span className="text-[11px] font-semibold text-slate-500">
                            {t.pointBaseLetter}:
                          </span>
                          <div className="flex items-center gap-1">
                            {['A', 'B', 'M', 'P'].map((ltr) => (
                              <button
                                key={ltr}
                                type="button"
                                onClick={() => {
                                  setQuickBaseLetter(ltr);
                                  applySeqIndex(ltr);
                                }}
                                className={`w-5 h-5 rounded font-bold text-[11px] ${
                                  quickBaseLetter === ltr
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-blue-100'
                                }`}
                              >
                                {ltr}
                              </button>
                            ))}
                            <input
                              type="text"
                              maxLength={2}
                              value={quickBaseLetter}
                              onChange={(e) => {
                                const val = e.target.value.toUpperCase();
                                setQuickBaseLetter(val);
                                if (val.trim()) applySeqIndex(val);
                              }}
                              className="w-7 h-5 text-center font-bold rounded border border-slate-200 bg-slate-50 text-[11px]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            {t.pointIndex}:
                          </span>
                          <div className="flex items-center gap-1">
                            {['1', '2', '3', "'"].map((idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setQuickFixedIndex(idx);
                                  applyFixedIndex(idx);
                                }}
                                className={`w-5 h-5 rounded font-bold text-[11px] ${
                                  quickFixedIndex === idx
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-blue-100'
                                }`}
                              >
                                {idx}
                              </button>
                            ))}
                            <input
                              type="text"
                              maxLength={6}
                              value={quickFixedIndex}
                              onChange={(e) => {
                                const val = e.target.value;
                                setQuickFixedIndex(val);
                                if (val.trim()) applyFixedIndex(val);
                              }}
                              className="w-7 h-5 text-center font-bold rounded border border-slate-200 bg-slate-50 text-[11px]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Segment / Polyline endpoints & ray/line toggles */}
          {singleLinear && linearExt && (
            <div className="flex items-center gap-0.5 pl-1.5 border-l border-slate-200">
              {onToggleEndpoints && (
                <button
                  type="button"
                  onClick={onToggleEndpoints}
                  title={t.showEndpoints}
                  className={`px-1.5 py-1 rounded-lg flex items-center justify-center transition ${
                    singleLinear.showEndpoints
                      ? 'bg-blue-100 text-blue-700'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  <SegmentIcon className="w-3.5 h-3.5" />
                </button>
              )}
              {(singleLinear.type === 'segment' || !singleLinear.closed) && (
                <>
                  {onToggleExtendStart && (
                    <button
                      type="button"
                      onClick={onToggleExtendStart}
                      title={t.extendStartRay}
                      className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition ${
                        linearExt.extendStart
                          ? 'bg-blue-100 text-blue-700'
                          : 'hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      ←●
                    </button>
                  )}
                  {onToggleExtendEnd && (
                    <button
                      type="button"
                      onClick={onToggleExtendEnd}
                      title={t.extendEndRay}
                      className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition ${
                        linearExt.extendEnd
                          ? 'bg-blue-100 text-blue-700'
                          : 'hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      ●→
                    </button>
                  )}
                  {onToggleFullLine && (
                    <button
                      type="button"
                      onClick={onToggleFullLine}
                      title={t.makeFullLine}
                      className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition ${
                        linearExt.extendStart && linearExt.extendEnd
                          ? 'bg-blue-100 text-blue-700'
                          : 'hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      ↔
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Merge 2+ segments/polylines */}
          {canMergeSegments && onMergeSegments && (
            <button
              type="button"
              onClick={onMergeSegments}
              title={t.mergeSegments}
              className="px-2 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold flex items-center gap-1 transition"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{t.mergeSegments}</span>
            </button>
          )}

          {/* Split polyline into segments or split segment at midpoint */}
          {canSplitSegments && onSplitSegments && (
            <button
              type="button"
              onClick={onSplitSegments}
              title={t.splitSegments}
              className="px-2 py-1 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 text-xs font-semibold flex items-center gap-1 transition"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>{t.splitSegments}</span>
            </button>
          )}

          {/* Arrow / Vector controls */}
          {isArrowSelection && onUpdateArrow && (() => {
            const refArrow = arrowObjects[0];
            const curStart: ArrowHeadStyle = refArrow.startArrow ?? 'none';
            const curEnd: ArrowHeadStyle = refArrow.endArrow ?? 'triangle';
            const styleNames: Record<ArrowHeadStyle, string> = {
              none: t.arrowStyleNone,
              triangle: t.arrowStyleTriangle,
              open: t.arrowStyleOpen,
              dot: t.arrowStyleDot,
              bar: t.arrowStyleBar,
              diamond: t.arrowStyleDiamond,
            };
            return (
              <div className="relative flex items-center gap-1 pl-1.5 border-l border-slate-200">
                <button
                  type="button"
                  onClick={() => setArrowPicker((p) => (p === 'start' ? null : 'start'))}
                  title={`${t.arrowStart}: ${styleNames[curStart]}`}
                  className={`px-1.5 py-1 rounded-lg flex items-center gap-1 text-[11px] font-semibold transition ${
                    arrowPicker === 'start'
                      ? 'bg-blue-100 text-blue-700'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <ArrowHeadIcon style={curStart} direction="left" className="w-5 h-3.5" />
                </button>
                {onSwapArrowDirection && (
                  <button
                    type="button"
                    onClick={onSwapArrowDirection}
                    title={t.arrowSwap}
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 transition"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setArrowPicker((p) => (p === 'end' ? null : 'end'))}
                  title={`${t.arrowEnd}: ${styleNames[curEnd]}`}
                  className={`px-1.5 py-1 rounded-lg flex items-center gap-1 text-[11px] font-semibold transition ${
                    arrowPicker === 'end'
                      ? 'bg-blue-100 text-blue-700'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <ArrowHeadIcon style={curEnd} direction="right" className="w-5 h-3.5" />
                </button>

                {/* Vector notation toggle */}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateArrow({
                      showVectorLabel: !refArrow.showVectorLabel,
                      vectorLabel: refArrow.vectorLabel || 'a',
                    })
                  }
                  title={t.vectorLabelToggle}
                  className={`px-1.5 py-1 rounded-lg text-xs font-serif italic font-bold transition ${
                    refArrow.showVectorLabel
                      ? 'bg-blue-100 text-blue-700'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  v&#x20D7;
                </button>

                {/* Vector label & subscript editor for single selected arrow */}
                {singleArrow && singleArrow.showVectorLabel && (
                  <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 text-xs">
                    <input
                      type="text"
                      maxLength={4}
                      value={singleArrow.vectorLabel ?? ''}
                      onChange={(e) =>
                        onUpdateArrow({ vectorLabel: e.target.value })
                      }
                      placeholder="a"
                      title={t.vectorName}
                      className="w-9 h-6 px-1 text-center font-serif italic font-bold rounded-md border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="text-slate-400 font-bold">_</span>
                    <input
                      type="text"
                      maxLength={6}
                      value={singleArrow.vectorSubIndex ?? ''}
                      onChange={(e) =>
                        onUpdateArrow({ vectorSubIndex: e.target.value || undefined })
                      }
                      placeholder="idx"
                      title={t.vectorIndex}
                      className="w-9 h-6 px-1 text-center font-semibold rounded-md border border-slate-200 bg-slate-50 text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                )}

                {/* Start / End arrowhead style popover */}
                {arrowPicker && (
                  <div className="absolute left-0 top-full mt-1.5 p-1.5 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1 z-40">
                    <span className="text-[10px] font-bold uppercase text-slate-400 px-1">
                      {arrowPicker === 'start' ? t.arrowStart : t.arrowEnd}
                    </span>
                    {ARROW_HEAD_STYLES.map((st) => {
                      const active = (arrowPicker === 'start' ? curStart : curEnd) === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          title={styleNames[st]}
                          onClick={() => {
                            if (arrowPicker === 'start') {
                              onUpdateArrow({ startArrow: st });
                            } else {
                              onUpdateArrow({ endArrow: st });
                            }
                            setArrowPicker(null);
                          }}
                          className={`px-1.5 py-1 rounded-lg transition ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-50 text-slate-700 hover:bg-blue-100'
                          }`}
                        >
                          <ArrowHeadIcon
                            style={st}
                            direction={arrowPicker === 'start' ? 'left' : 'right'}
                            className="w-5 h-3.5"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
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
