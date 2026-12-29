import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Copy,
  Edit3,
  Link2,
  Lock,
  PaintBucket,
  Scissors,
  Sigma,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react';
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
  onChangeOpacity?: (opacity: number) => void;
  onToggleFill?: () => void;
  onToggleLock?: () => void;
  onBringToFront?: () => void;
  onSendToBack?: () => void;
  onChangeKatexSize?: (delta: number) => void;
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

export function computeNonOverlappingBarPosition(
  objRect: { left: number; top: number; right: number; bottom: number },
  barSize: { width: number; height: number },
  containerSize: { width: number; height: number }
): { left: number; top: number } {
  const pad = 10;
  const topGap = 28; // leave room for rotation stem above selection
  const sideGap = 14;
  const maxLeft = Math.max(pad, containerSize.width - barSize.width - pad);
  const maxTop = Math.max(pad, containerSize.height - barSize.height - pad);
  const clampX = (x: number) => Math.max(pad, Math.min(maxLeft, x));
  const clampY = (y: number) => Math.max(pad, Math.min(maxTop, y));

  const centerX = (objRect.left + objRect.right) / 2 - barSize.width / 2;

  // 1. Try ABOVE the selected object
  const aboveTop = objRect.top - barSize.height - topGap;
  if (aboveTop >= pad) {
    return { left: clampX(centerX), top: aboveTop };
  }

  // 2. Try BELOW the selected object
  const belowTop = objRect.bottom + sideGap;
  if (belowTop + barSize.height <= containerSize.height - pad) {
    return { left: clampX(centerX), top: belowTop };
  }

  // 3. Try RIGHT of the selected object
  const rightLeft = objRect.right + sideGap;
  if (rightLeft + barSize.width <= containerSize.width - pad) {
    return { left: rightLeft, top: clampY(objRect.top) };
  }

  // 4. Try LEFT of the selected object
  const leftX = objRect.left - barSize.width - sideGap;
  if (leftX >= pad) {
    return { left: leftX, top: clampY(objRect.top) };
  }

  // 5. Fallback for huge objects filling the entire viewport: place at bottom or top edge
  const spaceAbove = objRect.top;
  const spaceBelow = containerSize.height - objRect.bottom;
  return {
    left: clampX(centerX),
    top: spaceBelow >= spaceAbove ? maxTop : pad,
  };
}

export const FloatingContextBar: React.FC<FloatingContextBarProps> = ({
  selectedObjects,
  camera,
  colors,
  t,
  onChangeColor,
  onChangeWidth,
  onChangeOpacity,
  onToggleFill,
  onToggleLock,
  onBringToFront,
  onSendToBack,
  onChangeKatexSize,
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
  const barRef = useRef<HTMLDivElement | null>(null);
  const [barSize, setBarSize] = useState<{ width: number; height: number }>({
    width: 480,
    height: 46,
  });
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth - 260 : 900,
    height: typeof window !== 'undefined' ? window.innerHeight - 80 : 680,
  });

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

  const bounds = getSelectionBounds(selectedObjects);
  const boundsKey = bounds
    ? `${Math.round(bounds.x)},${Math.round(bounds.y)},${Math.round(bounds.w)},${Math.round(bounds.h)},${camera.x.toFixed(1)},${camera.y.toFixed(1)},${camera.zoom.toFixed(2)},${selectedObjects.length}`
    : '';

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const parent = el.offsetParent as HTMLElement | null;
    const pw = parent ? parent.clientWidth : window.innerWidth;
    const ph = parent ? parent.clientHeight : window.innerHeight;
    setBarSize((prev) =>
      Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
        ? { width: rect.width, height: rect.height }
        : prev
    );
    setContainerSize((prev) =>
      prev.width !== pw || prev.height !== ph ? { width: pw, height: ph } : prev
    );
  }, [boundsKey, arrowPicker, pointIndexPickerOpen]);

  if (selectedObjects.length === 0) return null;
  if (!bounds) return null;

  const sTopLeft = worldToScreen({ x: bounds.x, y: bounds.y }, camera);
  const sBotRight = worldToScreen({ x: bounds.x + bounds.w, y: bounds.y + bounds.h }, camera);
  const hasInk = selectedObjects.some((o) => o.type === 'freehand');
  const isSingleImage = selectedObjects.length === 1 && selectedObjects[0].type === 'image';
  const isClosedShape = selectedObjects.some(
    (o) =>
      o.type === 'rectangle' ||
      o.type === 'circle' ||
      o.type === 'ellipse' ||
      o.type === 'polygon'
  );
  const hasFill = selectedObjects.some(
    (o) =>
      (o.type === 'rectangle' ||
        o.type === 'circle' ||
        o.type === 'ellipse' ||
        o.type === 'polygon') &&
      Boolean(o.fillColor)
  );
  const isLocked = selectedObjects.every((o) => Boolean(o.locked));
  const katexObjects = selectedObjects.filter(
    (o): o is TextObj => o.type === 'text' && Boolean(o.isKatex)
  );
  const isSingleKatex = katexObjects.length === 1 && selectedObjects.length === 1;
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

  const { left, top } = computeNonOverlappingBarPosition(
    {
      left: sTopLeft.x,
      top: sTopLeft.y,
      right: sBotRight.x,
      bottom: sBotRight.y,
    },
    barSize,
    containerSize
  );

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
        ref={barRef}
        style={{
          position: 'absolute',
          left,
          top,
          zIndex: 35,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex items-center gap-1.5 flex-wrap max-w-[92vw]"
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
      ref={barRef}
      style={{
        position: 'absolute',
        left,
        top,
        zIndex: 35,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="flex items-center flex-wrap gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg max-w-[90vw]"
    >
      {!isSingleImage && (
        <>
          {/* Color dots + custom color picker */}
          <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
            {colors.slice(0, 6).map((c) => (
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
            <input
              type="color"
              value={first.color.startsWith('#') ? first.color : '#0f172a'}
              onChange={(e) => onChangeColor(e.target.value)}
              title="Izaberi proizvoljnu boju"
              className="w-5 h-5 rounded-full border border-slate-300 cursor-pointer bg-transparent p-0"
            />
          </div>

          {/* Stroke width slider */}
          {!isSingleKatex && (
            <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200 text-[10px] font-semibold text-slate-600">
              <input
                type="range"
                min={1}
                max={12}
                value={first.width}
                onChange={(e) => onChangeWidth(Number(e.target.value))}
                title={`${t.thickness}: ${first.width}px`}
                className="w-14 accent-blue-600 cursor-pointer"
              />
              <span className="w-6 text-right font-mono">{first.width}px</span>
            </div>
          )}

          {/* Opacity slider */}
          {onChangeOpacity && (
            <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200 text-[10px] font-semibold text-slate-600">
              <span className="text-slate-400">α</span>
              <input
                type="range"
                min={15}
                max={100}
                step={5}
                value={Math.round((first.opacity ?? 1) * 100)}
                onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
                title={`Providnost: ${Math.round((first.opacity ?? 1) * 100)}%`}
                className="w-12 accent-violet-600 cursor-pointer"
              />
            </div>
          )}

          {/* Dash toggle */}
          {!isSingleKatex && (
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
          )}

          {/* Fill toggle for closed shapes */}
          {isClosedShape && onToggleFill && (
            <button
              type="button"
              onClick={onToggleFill}
              title={t.fillShape}
              className={`p-1.5 rounded-lg transition ${
                hasFill ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-600'
              }`}
            >
              <PaintBucket className="w-3.5 h-3.5" />
            </button>
          )}

          {/* KaTeX formula edit & size */}
          {isSingleKatex && (
            <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
              {onEditText && (
                <button
                  type="button"
                  onClick={() => onEditText(katexObjects[0])}
                  title="Izmeni formulu"
                  className="p-1.5 rounded-lg hover:bg-violet-50 text-violet-700 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
              {onChangeKatexSize && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeKatexSize(-2)}
                    title="Smanji formulu"
                    className="px-1.5 py-0.5 rounded-md hover:bg-slate-100 text-xs font-bold text-slate-700"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeKatexSize(2)}
                    title="Povećaj formulu"
                    className="px-1.5 py-0.5 rounded-md hover:bg-slate-100 text-xs font-bold text-slate-700"
                  >
                    A+
                  </button>
                </>
              )}
            </div>
          )}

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

      {/* Z-Order & Lock */}
      {(onBringToFront || onSendToBack || onToggleLock) && (
        <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200">
          {onBringToFront && (
            <button
              type="button"
              onClick={onBringToFront}
              title="Pošalji napred"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          )}
          {onSendToBack && (
            <button
              type="button"
              onClick={onSendToBack}
              title="Pošalji nazad"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          )}
          {onToggleLock && (
            <button
              type="button"
              onClick={onToggleLock}
              title={isLocked ? 'Otključaj' : 'Zaključaj'}
              className={`p-1.5 rounded-lg transition ${
                isLocked ? 'bg-amber-100 text-amber-700' : 'hover:bg-slate-100 text-slate-600'
              }`}
            >
              {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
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
