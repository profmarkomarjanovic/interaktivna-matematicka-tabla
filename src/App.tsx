import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Compass,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  Grid,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Magnet,
  Maximize,
  Play,
  Pause,
  Plus,
  Presentation,
  Redo2,
  RotateCcw,
  Ruler,
  Shapes,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Triangle,
  Undo2,
  Upload,
  Wand2,
  ZoomIn,
  ZoomOut,
  Trash2,
  Info,
} from 'lucide-react';
import { APPLET_REGISTRY } from './applets/registry';
import { AppletContainer } from './applets/AppletContainer';
import { AppletBridge, AppletDisplayMode } from './applets/types';
import { exportBoardToJson, exportPageToPng, exportPageToSvg } from './board/exportUtils';
import {
  ParsedClipboardPayload,
  parseClipboardDataTransfer,
  readNavigatorClipboard,
} from './board/clipboard';
import { analyzeImageBackground } from './board/imageBackground';
import {
  AlignmentGuide,
  computeAlignmentGuides,
  createRegularPolygonPoints,
  dist,
  getEditableVertices,
  getSegmentExtendHandles,
  getSegmentExtensions,
  getSelectionBounds,
  hitTestObject,
  lassoIntersects,
  marqueeIntersects,
  mergeSegments,
  normalizeRect,
  projectPointCollinear,
  rotateObjectAround,
  scaleObjectInBounds,
  screenToWorld,
  smoothFreehandPoints,
  snapAnglePoint,
  snapPoint,
  splitLinearObject,
  translateObject,
  updateEditableVertex,
  withSegmentExtensions,
  worldToScreen,
  zoomAtScreenPoint,
} from './board/geometry';
import { eraseFromObjects } from './board/eraser';
import {
  DEFAULT_POINT_NAMING_CONFIG,
  formatPointDisplay,
  allocatePointLabels,
  getNextPointLabel,
  PointNamingConfig,
  sanitizeBaseLetter,
  sanitizeSubIndex,
} from './board/pointLabel';
import {
  DEFAULT_VECTOR_NAMING_CONFIG,
  formatVectorDisplay,
  getNextVectorLabel,
  sanitizeVectorLabel,
  sanitizeVectorSubIndex,
  VectorNamingConfig,
} from './board/vectorLabel';
import { ARROW_HEAD_STYLES, ArrowHeadIcon } from './tools/ArrowHeadIcon';
import { isEditableElement, resolveKeyAction } from './board/keyboard';
import {
  getBBoxHandles,
  HandleKind,
  LaserTrailPoint,
  renderBackground,
  renderBoardObjects,
  renderEraserCursor,
  renderLaserTrail,
  renderSelectionOverlay,
  renderSnapIndicator,
} from './board/renderer';
import {
  ArrowHeadStyle,
  BBox,
  BackgroundType,
  BoardObject,
  BoardPage,
  Camera,
  FreehandObj,
  ImageBgRemovalSettings,
  ImageObj,
  InstrumentsState,
  PolygonMode,
  PX_PER_CM,
  SnapResult,
  StrokePoint,
  TextObj,
  PolylineObj,
  SegmentObj,
  ToolType,
  Vec2,
} from './board/types';
import { formatSrNumber, ScriptType, translations } from './i18n';
import { defaultMathRecognizer } from './services/mathRecognizer';
import {
  DEFAULT_CUSTOM_COLORS,
  formatHoldKeyLabel,
  isModifierHoldKey,
  loadShortcutSettings,
  matchesHoldKey,
  saveShortcutSettings,
  ShortcutSettings,
} from './board/shortcuts';
import {
  loadLastTextStyle,
  saveLastTextStyle,
  TextStyleState,
} from './board/textStyles';
import { ContextMenu } from './tools/ContextMenu';
import { FloatingContextBar } from './tools/FloatingContextBar';
import { ImageBgRemovalModal } from './tools/ImageBgRemovalModal';
import { InlineEditorState, InlineTextEditor } from './tools/InlineTextEditor';
import { InstrumentsOverlay } from './tools/InstrumentsOverlay';
import { KatexOverlay } from './tools/KatexOverlay';
import {
  applyPressureCurve,
  loadPenTabletSettings,
  PenBarrelAction,
  PenTabletSettings,
  savePenTabletSettings,
  stabilizePoint,
} from './board/penSettings';
import { PenSettingsModal } from './tools/PenSettingsModal';
import { RadialMenu } from './tools/RadialMenu';
import { ShortcutsModal } from './tools/ShortcutsModal';
import { ToolIcon } from './tools/ToolIcons';

const STORAGE_KEY = 'interaktivna-matematicka-tabla-v1';

function createDefaultPage(index: number, script: ScriptType): BoardPage {
  return {
    id: `page-${Date.now()}-${index}`,
    name: `${script === 'cyrl' ? 'Страна' : 'Strana'} ${index}`,
    objects: [],
    background: 'grid-1cm',
    camera: { x: 480, y: 340, zoom: 1 },
    steps: [],
  };
}

const DEFAULT_INSTRUMENTS: InstrumentsState = {
  ruler: { visible: false, x: -160, y: -40, angle: 0, lengthCm: 15, lockedLengthCm: null },
  triangle45: { visible: false, x: -80, y: 60, angle: 0, sizeCm: 8 },
  triangle90: { visible: false, x: 120, y: 60, angle: 0, sizeCm: 7 },
  compass: { visible: false, cx: 0, cy: 0, radiusPx: 120, angle: -0.4 },
  protractor: { visible: false, cx: 0, cy: 100, angle: 0, radiusPx: 130 },
};

type SelectDragState =
  | {
      kind: 'move';
      startWorld: Vec2;
      initialObjects: BoardObject[];
      initialBounds: BBox;
    }
  | {
      kind: 'resize';
      handle: HandleKind;
      initialBounds: BBox;
      initialObjects: BoardObject[];
    }
  | {
      kind: 'rotate';
      center: Vec2;
      startAngle: number;
      initialObjects: BoardObject[];
    }
  | {
      kind: 'vertex';
      objectId: string;
      vertexIndex: number;
      initialObject: BoardObject;
    }
  | {
      kind: 'extend-collinear';
      objectId: string;
      end: 'start' | 'end';
      initialObject: BoardObject;
    }
  | {
      kind: 'marquee';
      startWorld: Vec2;
      currentWorld: Vec2;
    }
  | {
      kind: 'lasso';
      points: Vec2[];
    };

export function App() {
  const [script, setScript] = useState<ScriptType>('cyrl');
  const t = translations[script];

  const [pages, setPages] = useState<BoardPage[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [createDefaultPage(1, 'cyrl')];
  });
  const [activePageId, setActivePageId] = useState<string>(() => pages[0].id);

  const currentPage = useMemo(
    () => pages.find((p) => p.id === activePageId) ?? pages[0],
    [pages, activePageId]
  );

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<BoardObject[][]>([]);
  const [redoStack, setRedoStack] = useState<BoardObject[][]>([]);

  // Active tool & styling
  const [tool, setTool] = useState<ToolType>('pen');
  const [color, setColor] = useState<string>('#0f172a');
  const [lineWidth, setLineWidth] = useState<number>(3);
  const [eraserSize, setEraserSize] = useState<number>(18);
  const [dashed, setDashed] = useState<boolean>(false);
  const [fillShape, setFillShape] = useState<boolean>(false);
  const [showMeasure, setShowMeasure] = useState<boolean>(true);
  const [showSegmentEndpoints, setShowSegmentEndpoints] = useState<boolean>(true);
  const [showObjectPointNames, setShowObjectPointNames] = useState<boolean>(false);
  const [segmentDrawKind, setSegmentDrawKind] = useState<'segment' | 'ray' | 'line'>('segment');
  const [arrowStartHead, setArrowStartHead] = useState<ArrowHeadStyle>('none');
  const [arrowEndHead, setArrowEndHead] = useState<ArrowHeadStyle>('triangle');
  const [arrowShowVectorLabel, setArrowShowVectorLabel] = useState<boolean>(true);
  const [vectorNamingConfig, setVectorNamingConfig] = useState<VectorNamingConfig>(
    DEFAULT_VECTOR_NAMING_CONFIG
  );
  const [tickMarks, setTickMarks] = useState<0 | 1 | 2 | 3>(0);
  const [smoothing, setSmoothing] = useState<boolean>(true);
  const [polygonMode, setPolygonMode] = useState<PolygonMode>('freehand');
  const [polygonSides, setPolygonSides] = useState<number>(5);
  const [pointNamingConfig, setPointNamingConfig] = useState<PointNamingConfig>(
    DEFAULT_POINT_NAMING_CONFIG
  );

  // Snapping & Ergonomics
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [snapGrid, setSnapGrid] = useState<boolean>(true);
  const [snapNodes, setSnapNodes] = useState<boolean>(true);
  const [palmRejection, setPalmRejection] = useState<boolean>(() => loadPenTabletSettings().palmRejection);
  const [penSettings, setPenSettings] = useState<PenTabletSettings>(() => loadPenTabletSettings());
  const [showPenSettings, setShowPenSettings] = useState<boolean>(false);
  const [isPenHovering, setIsPenHovering] = useState<boolean>(false);
  const [penHoverScreenPos, setPenHoverScreenPos] = useState<Vec2 | null>(null);
  const lastPenTimestampRef = useRef<number>(0);
  const prevPenButtonsRef = useRef<number>(0);
  const suppressNextContextMenuUntilRef = useRef<number>(0);
  const penBarrelEraseHoldRef = useRef<boolean>(false);
  const [isPenBarrelEraseHold, setIsPenBarrelEraseHold] = useState<boolean>(false);
  const [xenxDetected, setXenxDetected] = useState<boolean>(false);
  const [showCoords, setShowCoords] = useState<boolean>(true);
  const [presentationMode, setPresentationMode] = useState<boolean>(false);
  const [leftOpen, setLeftOpen] = useState<boolean>(true);
  const [rightOpen, setRightOpen] = useState<boolean>(false);

  // Instruments
  const [instruments, setInstruments] = useState<InstrumentsState>(DEFAULT_INSTRUMENTS);

  // Selection, Eraser preview, Inline Editor & Context Menu
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [erasingIds, setErasingIds] = useState<Set<string>>(new Set());
  const [hoverWorld, setHoverWorld] = useState<Vec2>({ x: 0, y: 0 });
  const [hasPointerHovered, setHasPointerHovered] = useState<boolean>(false);
  const [currentSnap, setCurrentSnap] = useState<SnapResult>({ point: { x: 0, y: 0 }, kind: 'none' });
  const [draftObject, setDraftObject] = useState<BoardObject | null>(null);
  const [polygonPts, setPolygonPts] = useState<Vec2[]>([]);
  const [inlineEditor, setInlineEditor] = useState<InlineEditorState | null>(null);
  const inlineEditorValueRef = useRef<string>('');
  const [lastTextStyle, setLastTextStyle] = useState<TextStyleState>(() => loadLastTextStyle());
  const inlineEditorStyleRef = useRef<TextStyleState>(lastTextStyle);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [radialMenu, setRadialMenu] = useState<{ x: number; y: number } | null>(null);
  const [shortcutSettings, setShortcutSettings] = useState<ShortcutSettings>(() => loadShortcutSettings());
  const activePalette = useMemo(
    () =>
      shortcutSettings.customColors?.length >= 6
        ? shortcutSettings.customColors
        : DEFAULT_CUSTOM_COLORS,
    [shortcutSettings.customColors]
  );
  const [laserColor, setLaserColor] = useState<string>('#ef4444');
  const laserTrailRef = useRef<LaserTrailPoint[]>([]);
  const laserAnimFrameRef = useRef<number | null>(null);
  const [laserTick, setLaserTick] = useState<number>(0);
  const startLaserLoop = useCallback(() => {
    if (laserAnimFrameRef.current !== null) return;
    const step = () => {
      const now = performance.now();
      laserTrailRef.current = laserTrailRef.current.filter((p) => now - p.time < 1100);
      setLaserTick((t) => (t + 1) % 1000000);
      if (laserTrailRef.current.length > 0) {
        laserAnimFrameRef.current = requestAnimationFrame(step);
      } else {
        laserAnimFrameRef.current = null;
      }
    };
    laserAnimFrameRef.current = requestAnimationFrame(step);
  }, []);
  const holdToolSessionRef = useRef<{
    targetTool: ToolType;
    key: string;
    code: string;
    startTime: number;
    usedPointer: boolean;
    returnTool: ToolType;
  } | null>(null);
  const [holdToolActive, setHoldToolActive] = useState<ToolType | null>(null);
  const lastPointerClientRef = useRef<Vec2>({
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 400,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 300,
  });

  const handleChangeShortcutSettings = useCallback((next: ShortcutSettings) => {
    setShortcutSettings(next);
    saveShortcutSettings(next);
    if (
      next.penButtonAction === 'radial-empty' ||
      next.penButtonAction === 'radial-always' ||
      next.penButtonAction === 'pan' ||
      next.penButtonAction === 'eraser'
    ) {
      setPenSettings((prev) => {
        if (prev.barrelButton1Action === next.penButtonAction) return prev;
        const updated = { ...prev, barrelButton1Action: next.penButtonAction };
        savePenTabletSettings(updated);
        return updated;
      });
    }
  }, []);

  const handleChangePenSettings = useCallback((next: PenTabletSettings) => {
    setPenSettings(next);
    savePenTabletSettings(next);
    setPalmRejection(next.palmRejection);
    if (
      next.barrelButton1Action === 'radial-empty' ||
      next.barrelButton1Action === 'radial-always' ||
      next.barrelButton1Action === 'pan' ||
      next.barrelButton1Action === 'eraser'
    ) {
      const b1 = next.barrelButton1Action;
      setShortcutSettings((prev) => {
        if (prev.penButtonAction === b1) return prev;
        const updated = { ...prev, penButtonAction: b1 };
        saveShortcutSettings(updated);
        return updated;
      });
    }
  }, []);

  useEffect(() => {
    inlineEditorValueRef.current = inlineEditor ? inlineEditor.initialValue : '';
  }, [inlineEditor]);

  const handleInlineValueChange = useCallback((val: string) => {
    inlineEditorValueRef.current = val;
  }, []);

  const handleInlineStyleChange = useCallback((style: TextStyleState) => {
    inlineEditorStyleRef.current = style;
  }, []);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [showAbout, setShowAbout] = useState<boolean>(false);
  const [convertingBounds, setConvertingBounds] = useState<BBox | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);
  const [marqueeRect, setMarqueeRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [lassoPoints, setLassoPoints] = useState<Vec2[] | null>(null);
  const [selectMode, setSelectMode] = useState<'lasso' | 'rect'>('lasso');
  const [isSpaceHeld, setIsSpaceHeld] = useState<boolean>(false);
  const [isEraseHold, setIsEraseHold] = useState<boolean>(false);
  const [bgRemovalImageId, setBgRemovalImageId] = useState<string | null>(null);
  const [pasteToast, setPasteToast] = useState<{ message: string; imageId?: string } | null>(null);
  const pasteToastTimerRef = useRef<number | null>(null);

  // Construction steps
  const [recordSteps, setRecordSteps] = useState<boolean>(true);
  const [playbackIndex, setPlaybackIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Applets
  const [activeAppletId, setActiveAppletId] = useState<string | null>(null);
  const [appletMode, setAppletMode] = useState<AppletDisplayMode>('floating');

  // Canvas & interaction refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 1200, height: 800 });
  const isPanningRef = useRef<{ startScreen: Vec2; startCam: Camera } | null>(null);
  const isSpaceDownRef = useRef<boolean>(false);
  const isEraseHoldRef = useRef<boolean>(false);
  const eraseSessionRef = useRef<{
    initialObjects: BoardObject[];
    liveObjects: BoardObject[];
    lastWorld: Vec2;
    changed: boolean;
  } | null>(null);
  const freehandPointsRef = useRef<StrokePoint[]>([]);
  const isDrawingRef = useRef<boolean>(false);
  const drawOriginRef = useRef<Vec2>({ x: 0, y: 0 });
  const selectDragRef = useRef<SelectDragState | null>(null);
  const erasingIdsRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pages));
    } catch {
      // ignore quota errors
    }
  }, [pages]);

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setCanvasSize({ width: Math.max(100, width), height: Math.max(100, height) });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || playbackIndex === null) return;
    if (playbackIndex >= currentPage.objects.length) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setPlaybackIndex((prev) => (prev !== null ? prev + 1 : null));
    }, 900);
    return () => clearTimeout(timer);
  }, [isPlaying, playbackIndex, currentPage.objects.length]);

  const updateCurrentPage = useCallback(
    (updater: (page: BoardPage) => BoardPage) => {
      setPages((prev) => prev.map((p) => (p.id === currentPage.id ? updater(p) : p)));
    },
    [currentPage.id]
  );

  const commitObjects = useCallback(
    (newObjects: BoardObject[], stepLabel?: string) => {
      setUndoStack((prev) => [...prev.slice(-49), currentPage.objects]);
      setRedoStack([]);
      updateCurrentPage((page) => {
        const nextSteps = [...page.steps];
        if (recordSteps && stepLabel && newObjects.length > page.objects.length) {
          const added = newObjects[newObjects.length - 1];
          nextSteps.push({
            id: `step-${Date.now()}`,
            objectId: added.id,
            label: stepLabel,
            timestamp: Date.now(),
          });
        }
        return { ...page, objects: newObjects, steps: nextSteps };
      });
    },
    [currentPage.objects, recordSteps, updateCurrentPage]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, currentPage.objects]);
    setUndoStack((u) => u.slice(0, -1));
    updateCurrentPage((p) => ({ ...p, objects: prev }));
    setSelectedIds([]);
  }, [undoStack, currentPage.objects, updateCurrentPage]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, currentPage.objects]);
    setRedoStack((r) => r.slice(0, -1));
    updateCurrentPage((p) => ({ ...p, objects: next }));
    setSelectedIds([]);
  }, [redoStack, currentPage.objects, updateCurrentPage]);

  const selectedObjects = useMemo(
    () => currentPage.objects.filter((o) => selectedIds.includes(o.id)),
    [currentPage.objects, selectedIds]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    commitObjects(currentPage.objects.filter((o) => !set.has(o.id)));
    setSelectedIds([]);
  }, [selectedIds, currentPage.objects, commitObjects]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedObjects.length === 0) return;
    const now = Date.now();
    const clones = selectedObjects.map((o, idx) => ({
      ...translateObject(o, 24, 24),
      id: `${o.type}-${now}-${idx}`,
    }));
    commitObjects([...currentPage.objects, ...clones], t.duplicate);
    setSelectedIds(clones.map((c) => c.id));
  }, [selectedObjects, currentPage.objects, commitObjects, t.duplicate]);

  const handleCommitInlineEditor = useCallback(
    (val: string, styleOverride?: TextStyleState) => {
      if (!inlineEditor) return;
      const trimmed = val.trim();
      const style = styleOverride ?? inlineEditorStyleRef.current;
      const styleFields = inlineEditor.isKatex
        ? {}
        : {
            fontSize: style.fontSize,
            fontFamily: style.fontFamily,
            fontWeight: style.fontWeight,
            fontStyle: style.fontStyle,
            textDecoration: style.textDecoration,
            textAlign: style.textAlign,
            color: style.color,
            backgroundColor: style.backgroundColor,
          };

      if (!inlineEditor.isKatex && trimmed) {
        setLastTextStyle(style);
        saveLastTextStyle(style);
      }

      if (inlineEditor.id) {
        if (!trimmed) {
          commitObjects(currentPage.objects.filter((o) => o.id !== inlineEditor.id));
        } else {
          commitObjects(
            currentPage.objects.map((o) =>
              o.id === inlineEditor.id && o.type === 'text'
                ? { ...o, text: trimmed, ...styleFields }
                : o
            )
          );
        }
      } else if (trimmed) {
        const obj: TextObj = {
          id: `txt-${Date.now()}`,
          type: 'text',
          x: inlineEditor.x,
          y: inlineEditor.y,
          text: trimmed,
          fontSize: inlineEditor.isKatex ? inlineEditor.fontSize : style.fontSize,
          isKatex: inlineEditor.isKatex,
          color: inlineEditor.isKatex ? inlineEditor.color : style.color,
          ...styleFields,
          width: 1,
        };
        commitObjects([...currentPage.objects, obj], inlineEditor.isKatex ? t.katex : t.text);
        setSelectedIds([obj.id]);
      }
      setInlineEditor(null);
    },
    [inlineEditor, currentPage.objects, commitObjects, t.katex, t.text]
  );

  // Switch tool lifecycle: commits any active inline editor & resets transient handles
  const switchTool = useCallback(
    (nextTool: ToolType) => {
      if (inlineEditor) {
        handleCommitInlineEditor(inlineEditorValueRef.current, inlineEditorStyleRef.current);
      }
      setPolygonPts([]);
      setDraftObject(null);
      setMarqueeRect(null);
      setAlignmentGuides([]);
      setContextMenu(null);
      setTool(nextTool);
    },
    [inlineEditor, handleCommitInlineEditor]
  );

  // Ink-to-Math (Sigma) conversion flow
  const handleConvertToFormula = useCallback(async () => {
    const inkStrokes = selectedObjects.filter((o): o is FreehandObj => o.type === 'freehand');
    if (inkStrokes.length === 0) {
      // Open inline formula editor at hover or viewport center
      const anchor = hasPointerHovered
        ? hoverWorld
        : screenToWorld({ x: canvasSize.width / 2, y: canvasSize.height / 2 }, currentPage.camera);
      setInlineEditor({
        x: anchor.x,
        y: anchor.y,
        isKatex: true,
        initialValue: '',
        color,
        fontSize: 22,
      });
      return;
    }

    const bounds = getSelectionBounds(inkStrokes);
    if (!bounds) return;
    setConvertingBounds(bounds);

    try {
      const result = await defaultMathRecognizer.recognize(inkStrokes);
      const strokeIds = new Set(inkStrokes.map((s) => s.id));
      const newFormula: TextObj = {
        id: `katex-${Date.now()}`,
        type: 'text',
        x: bounds.x,
        y: bounds.cy,
        text: result.latex,
        fontSize: Math.max(18, Math.min(44, Math.round(bounds.h * 0.55))),
        isKatex: true,
        color: inkStrokes[0].color,
        width: 1,
        sourceStrokeIds: inkStrokes.map((s) => s.id),
      };
      const remaining = currentPage.objects.filter((o) => !strokeIds.has(o.id));
      commitObjects([...remaining, newFormula], t.katex);
      setSelectedIds([newFormula.id]);
    } finally {
      setConvertingBounds(null);
    }
  }, [
    selectedObjects,
    hasPointerHovered,
    hoverWorld,
    canvasSize,
    currentPage.camera,
    currentPage.objects,
    color,
    commitObjects,
    t.katex,
  ]);

  const closePolygon = useCallback(() => {
    if (polygonPts.length >= 3) {
      const vertexLabels = showObjectPointNames
        ? allocatePointLabels(currentPage.objects, pointNamingConfig, polygonPts.length)
        : undefined;
      const poly: BoardObject = {
        id: `poly-${Date.now()}`,
        type: 'polygon',
        points: polygonPts,
        color,
        width: lineWidth,
        dashed,
        fillColor: fillShape ? `${color}22` : undefined,
        showEndpoints: showSegmentEndpoints,
        ...(showObjectPointNames ? { showEndpointLabels: true, vertexLabels } : {}),
      };
      commitObjects([...currentPage.objects, poly], t.polygon);
    }
    setPolygonPts([]);
  }, [polygonPts, color, lineWidth, dashed, fillShape, showSegmentEndpoints, showObjectPointNames, pointNamingConfig, currentPage.objects, commitObjects, t.polygon]);

  // Keyboard shortcuts & Pointer-first typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !inlineEditor && !isEditableElement(document.activeElement)) {
        isSpaceDownRef.current = true;
        setIsSpaceHeld(true);
        return;
      }

      if (
        !e.repeat &&
        !inlineEditor &&
        !showAbout &&
        !showShortcuts &&
        !isEditableElement(document.activeElement) &&
        shortcutSettings.eraserHoldKey &&
        matchesHoldKey(e, shortcutSettings.eraserHoldKey) &&
        (isModifierHoldKey(shortcutSettings.eraserHoldKey) || tool === 'pen' || tool === 'eraser')
      ) {
        if (!isModifierHoldKey(shortcutSettings.eraserHoldKey)) {
          e.preventDefault();
        }
        isEraseHoldRef.current = true;
        setIsEraseHold(true);
        return;
      }

      const action = resolveKeyAction(e, {
        isEditingText: Boolean(inlineEditor),
        isModalOpen: showAbout || showShortcuts || showPenSettings,
        hasSelection: selectedIds.length > 0,
        isDrawingPolygon: polygonPts.length > 0,
        activeElementEditable: isEditableElement(document.activeElement),
        customBindings: shortcutSettings.bindings,
      });

      if (action.type === 'none') return;

      if (action.type === 'spawn-text' && action.char) {
        e.preventDefault();
        const anchor = hasPointerHovered
          ? hoverWorld
          : screenToWorld({ x: canvasSize.width / 2, y: canvasSize.height / 2 }, currentPage.camera);
        setInlineEditor({
          x: anchor.x,
          y: anchor.y,
          isKatex: false,
          initialValue: action.char,
          color: lastTextStyle.color,
          fontSize: lastTextStyle.fontSize,
          fontFamily: lastTextStyle.fontFamily,
          fontWeight: lastTextStyle.fontWeight,
          fontStyle: lastTextStyle.fontStyle,
          textDecoration: lastTextStyle.textDecoration,
          textAlign: lastTextStyle.textAlign,
          backgroundColor: lastTextStyle.backgroundColor,
        });
        return;
      }

      e.preventDefault();
      switch (action.type) {
        case 'tool':
          if (action.tool) {
            if (tool === 'pen' && action.tool !== 'pen' && !holdToolSessionRef.current) {
              holdToolSessionRef.current = {
                targetTool: action.tool,
                key: e.key,
                code: e.code,
                startTime: Date.now(),
                usedPointer: false,
                returnTool: 'pen',
              };
              setHoldToolActive(action.tool);
            }
            switchTool(action.tool);
          }
          break;
        case 'toggle-ruler':
          setInstruments((prev) => ({
            ...prev,
            ruler: { ...prev.ruler, visible: !prev.ruler.visible },
          }));
          break;
        case 'undo':
          handleUndo();
          break;
        case 'redo':
          handleRedo();
          break;
        case 'select-all':
          setSelectedIds(currentPage.objects.map((o) => o.id));
          switchTool('select');
          break;
        case 'duplicate':
          handleDuplicateSelected();
          break;
        case 'delete':
          handleDeleteSelected();
          break;
        case 'group': {
          if (selectedIds.length >= 2) {
            const gid = `grp-${Date.now()}`;
            const set = new Set(selectedIds);
            commitObjects(
              currentPage.objects.map((o) => (set.has(o.id) ? { ...o, groupId: gid } : o))
            );
          }
          break;
        }
        case 'ungroup': {
          if (selectedIds.length > 0) {
            const set = new Set(selectedIds);
            commitObjects(
              currentPage.objects.map((o) => (set.has(o.id) ? { ...o, groupId: undefined } : o))
            );
          }
          break;
        }
        case 'nudge': {
          const dx = action.dx ?? 0;
          const dy = action.dy ?? 0;
          const set = new Set(selectedIds);
          commitObjects(
            currentPage.objects.map((o) => (set.has(o.id) ? translateObject(o, dx, dy) : o))
          );
          break;
        }
        case 'color': {
          const idx = action.colorIndex ?? 0;
          if (activePalette[idx]) {
            setColor(activePalette[idx]);
            if (tool === 'laser') setLaserColor(activePalette[idx]);
          }
          break;
        }
        case 'width':
          setLineWidth((w) => Math.max(1, Math.min(12, w + (action.widthDelta ?? 0))));
          break;
        case 'math-convert-or-open':
          void handleConvertToFormula();
          break;
        case 'open-radial-menu':
          setContextMenu(null);
          setRadialMenu((prev) =>
            prev ? null : { x: lastPointerClientRef.current.x, y: lastPointerClientRef.current.y }
          );
          break;
        case 'toggle-shortcuts':
          setShowShortcuts((s) => !s);
          break;
        case 'close-polygon':
          closePolygon();
          break;
        case 'cancel':
          setPolygonPts([]);
          break;
      }
    };

    const finalizeInProgressOnHoldRelease = () => {
      if (eraseSessionRef.current) {
        const session = eraseSessionRef.current;
        eraseSessionRef.current = null;
        isDrawingRef.current = false;
        if (session.changed) {
          setUndoStack((prev) => [...prev.slice(-49), session.initialObjects]);
          setRedoStack([]);
        }
      }
      if (selectDragRef.current) {
        const drag = selectDragRef.current;
        selectDragRef.current = null;
        setAlignmentGuides([]);
        if (drag.kind === 'lasso' && drag.points.length >= 3) {
          const hits = currentPage.objects
            .filter((o) => lassoIntersects(drag.points, o))
            .map((o) => o.id);
          setSelectedIds(hits);
        }
        setLassoPoints(null);
        setMarqueeRect(null);
      }
      if (isPanningRef.current) {
        isPanningRef.current = null;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpaceDownRef.current = false;
        setIsSpaceHeld(false);
      }
      if (shortcutSettings.eraserHoldKey && matchesHoldKey(e, shortcutSettings.eraserHoldKey)) {
        isEraseHoldRef.current = false;
        setIsEraseHold(false);
        finalizeInProgressOnHoldRelease();
      }
      const hold = holdToolSessionRef.current;
      if (hold) {
        const releasedMatch =
          e.key.toLowerCase() === hold.key.toLowerCase() ||
          e.code === hold.code ||
          e.key === 'Alt' ||
          e.key === 'Control' ||
          e.key === 'Shift' ||
          e.key === 'Meta';
        if (releasedMatch) {
          holdToolSessionRef.current = null;
          setHoldToolActive(null);
          if (hold.usedPointer || Date.now() - hold.startTime >= 180) {
            finalizeInProgressOnHoldRelease();
            switchTool(hold.returnTool);
          }
        }
      }
    };

    const onBlur = () => {
      isSpaceDownRef.current = false;
      setIsSpaceHeld(false);
      isEraseHoldRef.current = false;
      setIsEraseHold(false);
      if (holdToolSessionRef.current) {
        const ret = holdToolSessionRef.current.returnTool;
        holdToolSessionRef.current = null;
        setHoldToolActive(null);
        finalizeInProgressOnHoldRelease();
        switchTool(ret);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    inlineEditor,
    showAbout,
    showShortcuts,
    tool,
    shortcutSettings.bindings,
    shortcutSettings.eraserHoldKey,
    selectedIds,
    polygonPts.length,
    hasPointerHovered,
    hoverWorld,
    canvasSize,
    currentPage.camera,
    currentPage.objects,
    color,
    lastTextStyle,
    switchTool,
    handleUndo,
    handleRedo,
    handleDuplicateSelected,
    handleDeleteSelected,
    commitObjects,
    handleConvertToFormula,
    closePolygon,
  ]);

  const showPasteToast = useCallback((message: string, imageId?: string) => {
    setPasteToast({ message, imageId });
    if (pasteToastTimerRef.current !== null) {
      window.clearTimeout(pasteToastTimerRef.current);
    }
    pasteToastTimerRef.current = window.setTimeout(() => {
      setPasteToast(null);
    }, 5500);
  }, []);

  const insertClipboardPayload = useCallback(
    (payload: ParsedClipboardPayload | null, notifyIfEmpty = false) => {
      if (!payload) {
        if (notifyIfEmpty) showPasteToast(t.pasteEmpty);
        return;
      }

      const anchor = hasPointerHovered
        ? hoverWorld
        : screenToWorld(
            { x: canvasSize.width / 2, y: canvasSize.height / 2 },
            currentPage.camera
          );

      if (payload.kind === 'image') {
        const imgObj: ImageObj = {
          id: `img-${Date.now()}`,
          type: 'image',
          x: anchor.x - payload.width / 2,
          y: anchor.y - payload.height / 2,
          imgWidth: payload.width,
          imgHeight: payload.height,
          dataUrl: payload.dataUrl,
          originalDataUrl: payload.dataUrl,
          color,
          width: 1,
        };
        commitObjects([...currentPage.objects, imgObj], t.pasteImageAdded);
        setSelectedIds([imgObj.id]);
        switchTool('select');

        void analyzeImageBackground(payload.dataUrl)
          .then(({ hasTransparency }) => {
            showPasteToast(t.pasteImageAdded, hasTransparency ? undefined : imgObj.id);
          })
          .catch(() => {
            showPasteToast(t.pasteImageAdded, imgObj.id);
          });
        return;
      }

      if (payload.kind === 'katex') {
        const obj: TextObj = {
          id: `katex-${Date.now()}`,
          type: 'text',
          x: anchor.x,
          y: anchor.y,
          text: payload.latex,
          fontSize: 20,
          isKatex: true,
          color,
          width: 1,
        };
        commitObjects([...currentPage.objects, obj], t.pasteFormulaAdded);
        setSelectedIds([obj.id]);
        switchTool('select');
        showPasteToast(t.pasteFormulaAdded);
        return;
      }

      const obj: TextObj = {
        id: `txt-${Date.now()}`,
        type: 'text',
        x: anchor.x,
        y: anchor.y,
        text: payload.text,
        fontSize: 18,
        isKatex: false,
        color,
        width: 1,
      };
      commitObjects([...currentPage.objects, obj], t.pasteTextAdded);
      setSelectedIds([obj.id]);
      switchTool('select');
      showPasteToast(t.pasteTextAdded);
    },
    [
      hasPointerHovered,
      hoverWorld,
      canvasSize,
      currentPage.camera,
      currentPage.objects,
      color,
      commitObjects,
      switchTool,
      showPasteToast,
      t,
    ]
  );

  const handlePasteFromClipboardButton = useCallback(async () => {
    const payload = await readNavigatorClipboard();
    insertClipboardPayload(payload, true);
  }, [insertClipboardPayload]);

  // Global Ctrl+V / Cmd+V smart paste listener
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (
        inlineEditor ||
        showAbout ||
        showShortcuts ||
        bgRemovalImageId ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }
      if (!e.clipboardData) return;
      e.preventDefault();
      void parseClipboardDataTransfer(e.clipboardData).then((payload) => {
        insertClipboardPayload(payload, false);
      });
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [inlineEditor, showAbout, showShortcuts, bgRemovalImageId, insertClipboardPayload]);

  const visibleObjects = useMemo(() => {
    const base =
      playbackIndex !== null
        ? currentPage.objects.slice(0, playbackIndex)
        : currentPage.objects;
    return draftObject ? [...base, draftObject] : base;
  }, [currentPage.objects, playbackIndex, draftObject]);

  // Render canvas loop
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(canvasSize.width * dpr);
    const targetH = Math.floor(canvasSize.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    renderBackground(ctx, canvasSize.width, canvasSize.height, currentPage.camera, currentPage.background);
    renderBoardObjects(
      ctx,
      visibleObjects,
      currentPage.camera,
      selectedIds,
      drawCanvas,
      erasingIds
    );

    if (tool === 'select') {
      renderSelectionOverlay(
        ctx,
        selectedObjects,
        currentPage.camera,
        marqueeRect,
        alignmentGuides,
        canvasSize.width,
        canvasSize.height,
        lassoPoints
      );
    }

    // Polygon in-progress preview
    if (polygonPts.length > 0) {
      ctx.save();
      ctx.translate(currentPage.camera.x, currentPage.camera.y);
      ctx.scale(currentPage.camera.zoom, currentPage.camera.zoom);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(polygonPts[0].x, polygonPts[0].y);
      for (let i = 1; i < polygonPts.length; i++) {
        ctx.lineTo(polygonPts[i].x, polygonPts[i].y);
      }
      ctx.lineTo(currentSnap.point.x, currentSnap.point.y);
      ctx.stroke();

      // Highlight first vertex when >= 3 points to show close target
      if (polygonPts.length >= 3) {
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(polygonPts[0].x, polygonPts[0].y, 6 / currentPage.camera.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    renderSnapIndicator(ctx, currentSnap, currentPage.camera);

    const isEraserVisible =
      (tool === 'eraser' || isEraseHold || isPenBarrelEraseHold) &&
      hasPointerHovered &&
      !isSpaceHeld &&
      !isPanningRef.current;
    if (isEraserVisible) {
      renderEraserCursor(ctx, hoverWorld, eraserSize, currentPage.camera);
    }

    if (laserTrailRef.current.length > 0) {
      renderLaserTrail(
        ctx,
        laserTrailRef.current,
        laserColor,
        currentPage.camera,
        performance.now()
      );
    }

    ctx.restore();
  }, [
    canvasSize,
    currentPage.camera,
    currentPage.background,
    visibleObjects,
    selectedIds,
    selectedObjects,
    erasingIds,
    tool,
    isEraseHold,
    isPenBarrelEraseHold,
    isSpaceHeld,
    hasPointerHovered,
    hoverWorld,
    eraserSize,
    lassoPoints,
    marqueeRect,
    alignmentGuides,
    polygonPts,
    color,
    lineWidth,
    currentSnap,
    laserColor,
    laserTick,
  ]);

  useEffect(() => {
    const raf = requestAnimationFrame(drawCanvas);
    return () => cancelAnimationFrame(raf);
  }, [drawCanvas]);

  const getScreenPoint = (e: React.PointerEvent): Vec2 => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return {
      x: e.clientX - (rect?.left ?? 0),
      y: e.clientY - (rect?.top ?? 0),
    };
  };

  const startEraseSession = (worldPt: Vec2) => {
    const radius = Math.max(2, eraserSize / 2 / currentPage.camera.zoom);
    const { objects: nextObjs, changed } = eraseFromObjects(
      currentPage.objects,
      worldPt,
      worldPt,
      radius
    );
    eraseSessionRef.current = {
      initialObjects: currentPage.objects,
      liveObjects: nextObjs,
      lastWorld: worldPt,
      changed,
    };
    if (changed) {
      updateCurrentPage((p) => ({ ...p, objects: nextObjs }));
    }
  };

  const continueEraseSession = (worldPt: Vec2) => {
    const session = eraseSessionRef.current;
    if (!session) return;
    const radius = Math.max(2, eraserSize / 2 / currentPage.camera.zoom);
    const { objects: nextObjs, changed } = eraseFromObjects(
      session.liveObjects,
      session.lastWorld,
      worldPt,
      radius
    );
    session.lastWorld = worldPt;
    if (changed) {
      session.liveObjects = nextObjs;
      session.changed = true;
      updateCurrentPage((p) => ({ ...p, objects: nextObjs }));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    lastPointerClientRef.current = { x: e.clientX, y: e.clientY };
    if (holdToolSessionRef.current) {
      holdToolSessionRef.current.usedPointer = true;
    }
    setContextMenu(null);
    setRadialMenu(null);

    if (e.pointerType === 'pen') {
      lastPenTimestampRef.current = Date.now();
      if (!xenxDetected) setXenxDetected(true);
      setIsPenHovering(true);
      setPenHoverScreenPos(getScreenPoint(e));
    } else {
      setIsPenHovering(false);
      if (
        e.pointerType === 'touch' &&
        (palmRejection ||
          penSettings.palmRejection ||
          (penSettings.smartPalmCooldownMs > 0 &&
            Date.now() - lastPenTimestampRef.current < penSettings.smartPalmCooldownMs))
      ) {
        return;
      }
    }

    const sp = getScreenPoint(e);

    // Commit active inline editor if clicking outside it
    if (inlineEditor) {
      handleCommitInlineEditor(inlineEditorValueRef.current, inlineEditorStyleRef.current);
      return;
    }

    const triggerPenBarrelAction = (
      action: PenBarrelAction,
      fromPointerDown: boolean
    ): boolean => {
      if (action === 'none') return false;
      if (action === 'radial-always') {
        setContextMenu(null);
        setRadialMenu({ x: e.clientX, y: e.clientY });
        return true;
      }
      if (action === 'radial-empty') {
        if (selectedIds.length > 0) {
          setRadialMenu(null);
          setContextMenu({ x: e.clientX, y: e.clientY });
        } else {
          setContextMenu(null);
          setRadialMenu({ x: e.clientX, y: e.clientY });
        }
        return true;
      }
      if (action === 'eraser-toggle') {
        setTool((prev) => (prev === 'eraser' ? 'pen' : 'eraser'));
        return true;
      }
      if (action === 'eraser') {
        penBarrelEraseHoldRef.current = true;
        setIsPenBarrelEraseHold(true);
        if (fromPointerDown || (e.buttons & 1)) {
          const rawWorld = screenToWorld(sp, currentPage.camera);
          setHoverWorld(rawWorld);
          setHasPointerHovered(true);
          isDrawingRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          startEraseSession(rawWorld);
        }
        return true;
      }
      if (action === 'undo') {
        handleUndo();
        return true;
      }
      if (action === 'select-toggle') {
        setTool((prev) => (prev === 'select' ? 'pen' : 'select'));
        return true;
      }
      if (action === 'pan') {
        isPanningRef.current = { startScreen: sp, startCam: currentPage.camera };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return true;
      }
      return false;
    };

    // Pen barrel button 1 (buttons & 2 / button===2) and barrel button 2 (buttons & 4 / button===1)
    // Note: some Windows tablet drivers (e.g. Xenx) emit Right/Middle clicks as pointerType='mouse' right after pen move.
    const isPenOrRecentPenMouse =
      e.pointerType === 'pen' ||
      (e.pointerType === 'mouse' && Date.now() - lastPenTimestampRef.current < 800);

    if (isPenOrRecentPenMouse) {
      const prevButtons = prevPenButtonsRef.current;
      prevPenButtonsRef.current = e.buttons;
      const b1Down = (e.buttons & 2) !== 0 || e.button === 2;
      const b2Down = (e.buttons & 4) !== 0 || e.button === 1;
      if (b1Down) {
        if (triggerPenBarrelAction(penSettings.barrelButton1Action, true)) {
          suppressNextContextMenuUntilRef.current = Date.now() + 450;
          return;
        }
      }
      if (b2Down) {
        if (triggerPenBarrelAction(penSettings.barrelButton2Action, true)) {
          suppressNextContextMenuUntilRef.current = Date.now() + 450;
          return;
        }
      }
      // If barrel eraser hold is active while hovering and tip touches down
      if (penBarrelEraseHoldRef.current && (e.buttons & 1) && (prevButtons & 6) !== 0) {
        const rawWorld = screenToWorld(sp, currentPage.camera);
        isDrawingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        startEraseSession(rawWorld);
        return;
      }
    }

    // Panning: Middle mouse, Space+drag, or Pan tool
    if (
      e.button === 1 ||
      isSpaceDownRef.current ||
      tool === 'pan'
    ) {
      isPanningRef.current = { startScreen: sp, startCam: currentPage.camera };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button === 2) return; // Right click handled by onContextMenu

    const rawWorld = screenToWorld(sp, currentPage.camera);
    setHoverWorld(rawWorld);
    setHasPointerHovered(true);

    // Eraser (tool, hold-to-erase key, pen barrel erase hold, or hardware pen eraser)
    if (
      (penSettings.hardwareEraserEnabled &&
        (e.pointerType === 'pen' || (e.pointerType as string) === 'eraser') &&
        ((e.buttons & 32) !== 0 || e.button === 5 || (e.pointerType as string) === 'eraser')) ||
      (isPenOrRecentPenMouse && penBarrelEraseHoldRef.current) ||
      tool === 'eraser' ||
      isEraseHoldRef.current
    ) {
      isDrawingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      startEraseSession(rawWorld);
      return;
    }

    const snap = snapPoint(rawWorld, currentPage.objects, instruments, {
      enabled: snapEnabled,
      snapGrid,
      snapNodes,
      background: currentPage.background,
      zoom: currentPage.camera.zoom,
    });
    const pt = snap.point;

    // SELECT TOOL
    if (tool === 'select') {
      const handleTol = 10 / currentPage.camera.zoom;

      // 1. Check editable vertex handles for single selected object
      if (selectedObjects.length === 1) {
        const verts = getEditableVertices(selectedObjects[0]);
        for (let i = 0; i < verts.length; i++) {
          if (dist(rawWorld, verts[i]) <= handleTol) {
            selectDragRef.current = {
              kind: 'vertex',
              objectId: selectedObjects[0].id,
              vertexIndex: i,
              initialObject: selectedObjects[0],
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
        // 1b. Check collinear directional extend handles for segment / open polyline
        const extHandles = getSegmentExtendHandles(selectedObjects[0], currentPage.camera.zoom);
        for (const eh of extHandles) {
          if (dist(rawWorld, eh.pt) <= handleTol) {
            selectDragRef.current = {
              kind: 'extend-collinear',
              objectId: selectedObjects[0].id,
              end: eh.end,
              initialObject: selectedObjects[0],
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
      }

      // 2. Check bbox resize & rotate handles
      const selBounds = getSelectionBounds(selectedObjects);
      if (selBounds) {
        const handles = getBBoxHandles(selBounds, currentPage.camera.zoom);
        for (const h of handles) {
          if (dist(rawWorld, h.pt) <= handleTol) {
            if (h.kind === 'rotate') {
              selectDragRef.current = {
                kind: 'rotate',
                center: { x: selBounds.cx, y: selBounds.cy },
                startAngle: Math.atan2(rawWorld.y - selBounds.cy, rawWorld.x - selBounds.cx),
                initialObjects: selectedObjects,
              };
            } else {
              selectDragRef.current = {
                kind: 'resize',
                handle: h.kind,
                initialBounds: selBounds,
                initialObjects: selectedObjects,
              };
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
      }

      // 3. Hit-test objects
      const tol = 10 / currentPage.camera.zoom;
      const found = [...currentPage.objects].reverse().find((o) => hitTestObject(rawWorld, o, tol));
      if (found) {
        const groupIds = found.groupId
          ? currentPage.objects.filter((o) => o.groupId === found.groupId).map((o) => o.id)
          : [found.id];

        let nextIds: string[];
        if (e.shiftKey) {
          const exists = selectedIds.includes(found.id);
          nextIds = exists
            ? selectedIds.filter((id) => !groupIds.includes(id))
            : Array.from(new Set([...selectedIds, ...groupIds]));
        } else if (selectedIds.includes(found.id)) {
          nextIds = selectedIds;
        } else {
          nextIds = groupIds;
        }
        setSelectedIds(nextIds);

        const movingObjs = currentPage.objects.filter((o) => nextIds.includes(o.id));
        const initBounds = getSelectionBounds(movingObjs);
        if (initBounds) {
          selectDragRef.current = {
            kind: 'move',
            startWorld: rawWorld,
            initialObjects: movingObjs,
            initialBounds: initBounds,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      } else {
        if (!e.shiftKey) setSelectedIds([]);
        if (selectMode === 'lasso') {
          selectDragRef.current = {
            kind: 'lasso',
            points: [rawWorld],
          };
          setLassoPoints([rawWorld]);
        } else {
          selectDragRef.current = {
            kind: 'marquee',
            startWorld: rawWorld,
            currentWorld: rawWorld,
          };
        }
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    if (tool === 'point') {
      const { label, subIndex } = getNextPointLabel(currentPage.objects, pointNamingConfig);
      const display = formatPointDisplay(label, subIndex);
      const obj: BoardObject = {
        id: `pt-${Date.now()}`,
        type: 'point',
        x: pt.x,
        y: pt.y,
        label,
        ...(subIndex ? { subIndex } : {}),
        color,
        width: lineWidth,
      };
      commitObjects([...currentPage.objects, obj], `${t.point} ${display}`);
      return;
    }

    if (tool === 'text' || tool === 'katex') {
      const isK = tool === 'katex';
      setInlineEditor({
        x: pt.x,
        y: pt.y,
        isKatex: isK,
        initialValue: '',
        color: isK ? color : lastTextStyle.color,
        fontSize: isK ? 22 : lastTextStyle.fontSize,
        fontFamily: isK ? undefined : lastTextStyle.fontFamily,
        fontWeight: isK ? undefined : lastTextStyle.fontWeight,
        fontStyle: isK ? undefined : lastTextStyle.fontStyle,
        textDecoration: isK ? undefined : lastTextStyle.textDecoration,
        textAlign: isK ? undefined : lastTextStyle.textAlign,
        backgroundColor: isK ? undefined : lastTextStyle.backgroundColor,
      });
      return;
    }

    if (tool === 'polygon' && polygonMode === 'freehand') {
      if (polygonPts.length >= 3 && dist(pt, polygonPts[0]) < 15 / currentPage.camera.zoom) {
        closePolygon();
      } else {
        setPolygonPts((prev) => [...prev, pt]);
      }
      return;
    }

    isDrawingRef.current = true;
    drawOriginRef.current = pt;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'laser') {
      laserTrailRef.current = [
        ...laserTrailRef.current.filter((p) => performance.now() - p.time < 1100),
        { x: rawWorld.x, y: rawWorld.y, time: performance.now() },
      ];
      startLaserLoop();
      return;
    }

    if (tool === 'pen' || tool === 'highlighter') {
      const isHighlight = tool === 'highlighter';
      const isPenPressureActive =
        !isHighlight && e.pointerType === 'pen' && penSettings.pressureEnabled;
      const mappedPressure = isPenPressureActive
        ? applyPressureCurve(e.pressure || 0.5, penSettings)
        : undefined;
      const tiltBoost =
        isPenPressureActive && penSettings.tiltSensitivity > 0
          ? Math.min(1, Math.hypot(e.tiltX ?? 0, e.tiltY ?? 0) / 60) *
            penSettings.tiltSensitivity *
            0.5
          : 0;
      freehandPointsRef.current = [
        {
          x: pt.x,
          y: pt.y,
          pressure: mappedPressure,
          ...(tiltBoost > 0 ? { tiltBoost } : {}),
        },
      ];
      setDraftObject({
        id: 'draft',
        type: 'freehand',
        points: freehandPointsRef.current,
        color,
        width: lineWidth,
        dashed: isHighlight ? false : dashed,
        isPenPressure: isPenPressureActive,
        ...(isHighlight ? { isHighlighter: true } : {}),
        ...(isPenPressureActive
          ? {
              minWidthRatio: penSettings.minWidthRatio,
              maxWidthRatio: penSettings.maxWidthRatio,
            }
          : {}),
      });
    } else if (tool === 'segment' || tool === 'arrow') {
      const kind = tool === 'arrow' ? 'arrow' : segmentDrawKind;
      const nextVec =
        kind === 'arrow' && arrowShowVectorLabel
          ? getNextVectorLabel(currentPage.objects, vectorNamingConfig)
          : null;
      const endpointLabels =
        kind !== 'arrow' && showObjectPointNames
          ? allocatePointLabels(currentPage.objects, pointNamingConfig, 2)
          : undefined;
      setDraftObject({
        id: 'draft',
        type: 'segment',
        kind,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        color,
        width: lineWidth,
        dashed,
        showLength: showMeasure && kind === 'segment',
        showEndpoints: (kind === 'segment' || kind === 'ray') ? showSegmentEndpoints : false,
        ...(kind !== 'arrow' && showObjectPointNames
          ? { showEndpointLabels: true, endpointLabels }
          : {}),
        extendStart: kind === 'line',
        extendEnd: kind === 'ray' || kind === 'line',
        tickMarks,
        ...(kind === 'arrow'
          ? {
              startArrow: arrowStartHead,
              endArrow: arrowEndHead,
              showVectorLabel: arrowShowVectorLabel,
              vectorLabel: nextVec?.label,
              vectorSubIndex: nextVec?.subIndex,
            }
          : {}),
      });
    } else if (tool === 'circle') {
      setDraftObject({
        id: 'draft',
        type: 'circle',
        cx: pt.x,
        cy: pt.y,
        r: 1,
        color,
        width: lineWidth,
        dashed,
        fillColor: fillShape ? `${color}22` : undefined,
        showRadius: showMeasure,
      });
    } else if (tool === 'ellipse') {
      setDraftObject({
        id: 'draft',
        type: 'ellipse',
        cx: pt.x,
        cy: pt.y,
        rx: 1,
        ry: 1,
        color,
        width: lineWidth,
        dashed,
        fillColor: fillShape ? `${color}22` : undefined,
        showRadius: showMeasure,
      });
    } else if (tool === 'rectangle') {
      setDraftObject({
        id: 'draft',
        type: 'rectangle',
        x: pt.x,
        y: pt.y,
        w: 1,
        h: 1,
        color,
        width: lineWidth,
        dashed,
        fillColor: fillShape ? `${color}22` : undefined,
        showDimensions: showMeasure,
      });
    } else if (tool === 'angle') {
      setDraftObject({
        id: 'draft',
        type: 'angle',
        cx: pt.x,
        cy: pt.y,
        r: 44,
        startAngle: 0,
        endAngle: -Math.PI / 4,
        color,
        width: lineWidth,
        dashed,
        showDegrees: true,
      });
    } else if (tool === 'polygon' && polygonMode === 'regular') {
      const vertexLabels = showObjectPointNames
        ? allocatePointLabels(currentPage.objects, pointNamingConfig, polygonSides)
        : undefined;
      setDraftObject({
        id: 'draft',
        type: 'polygon',
        points: createRegularPolygonPoints(pt.x, pt.y, 10, polygonSides),
        color,
        width: lineWidth,
        dashed,
        fillColor: fillShape ? `${color}22` : undefined,
        showEndpoints: showSegmentEndpoints,
        ...(showObjectPointNames ? { showEndpointLabels: true, vertexLabels } : {}),
      });
    } else if (tool === 'dimension') {
      setDraftObject({
        id: 'draft',
        type: 'dimension',
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        offset: -28,
        color,
        width: 1.5,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    lastPointerClientRef.current = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'pen') {
      lastPenTimestampRef.current = Date.now();
      if (!xenxDetected) setXenxDetected(true);
      setIsPenHovering(true);
      setPenHoverScreenPos(getScreenPoint(e));
    } else {
      setIsPenHovering(false);
      if (
        e.pointerType === 'touch' &&
        (palmRejection ||
          penSettings.palmRejection ||
          (penSettings.smartPalmCooldownMs > 0 &&
            Date.now() - lastPenTimestampRef.current < penSettings.smartPalmCooldownMs))
      ) {
        return;
      }
    }

    const sp = getScreenPoint(e);

    // Deterministic barrel-button edge detection for hovering/moving pen (Windows Ink)
    if (e.pointerType === 'pen') {
      const prevButtons = prevPenButtonsRef.current;
      const curButtons = e.buttons;
      if (curButtons !== prevButtons) {
        prevPenButtonsRef.current = curButtons;
        const b1Pressed = (curButtons & 2) !== 0 && (prevButtons & 2) === 0;
        const b2Pressed = (curButtons & 4) !== 0 && (prevButtons & 4) === 0;
        const b1Released = (curButtons & 2) === 0 && (prevButtons & 2) !== 0;
        const b2Released = (curButtons & 4) === 0 && (prevButtons & 4) !== 0;

        const handleHoverBarrelPress = (action: PenBarrelAction) => {
          if (action === 'radial-always') {
            setContextMenu(null);
            setRadialMenu({ x: e.clientX, y: e.clientY });
          } else if (action === 'radial-empty') {
            if (selectedIds.length > 0) {
              setRadialMenu(null);
              setContextMenu({ x: e.clientX, y: e.clientY });
            } else {
              setContextMenu(null);
              setRadialMenu({ x: e.clientX, y: e.clientY });
            }
          } else if (action === 'eraser-toggle') {
            setTool((prev) => (prev === 'eraser' ? 'pen' : 'eraser'));
          } else if (action === 'eraser') {
            penBarrelEraseHoldRef.current = true;
            setIsPenBarrelEraseHold(true);
            if ((curButtons & 1) !== 0 && !eraseSessionRef.current) {
              const w = screenToWorld(sp, currentPage.camera);
              isDrawingRef.current = true;
              startEraseSession(w);
            }
          } else if (action === 'undo') {
            handleUndo();
          } else if (action === 'select-toggle') {
            setTool((prev) => (prev === 'select' ? 'pen' : 'select'));
          } else if (action === 'pan') {
            isPanningRef.current = { startScreen: sp, startCam: currentPage.camera };
          }
        };

        if (b1Pressed) {
          suppressNextContextMenuUntilRef.current = Date.now() + 450;
          handleHoverBarrelPress(penSettings.barrelButton1Action);
        }
        if (b2Pressed) {
          suppressNextContextMenuUntilRef.current = Date.now() + 450;
          handleHoverBarrelPress(penSettings.barrelButton2Action);
        }

        if (
          (b1Released && penSettings.barrelButton1Action === 'eraser') ||
          (b2Released && penSettings.barrelButton2Action === 'eraser')
        ) {
          const stillHeld =
            ((curButtons & 2) !== 0 && penSettings.barrelButton1Action === 'eraser') ||
            ((curButtons & 4) !== 0 && penSettings.barrelButton2Action === 'eraser');
          if (!stillHeld) {
            penBarrelEraseHoldRef.current = false;
            setIsPenBarrelEraseHold(false);
            if (eraseSessionRef.current) {
              const session = eraseSessionRef.current;
              eraseSessionRef.current = null;
              isDrawingRef.current = false;
              if (session.changed) {
                setUndoStack((prev) => [...prev.slice(-49), session.initialObjects]);
                setRedoStack([]);
              }
            }
          }
        }

        if (
          (b1Released && penSettings.barrelButton1Action === 'pan') ||
          (b2Released && penSettings.barrelButton2Action === 'pan')
        ) {
          isPanningRef.current = null;
        }
      }
    }

    if (isPanningRef.current) {
      const dx = sp.x - isPanningRef.current.startScreen.x;
      const dy = sp.y - isPanningRef.current.startScreen.y;
      const startCam = isPanningRef.current.startCam;
      updateCurrentPage((p) => ({
        ...p,
        camera: { ...startCam, x: startCam.x + dx, y: startCam.y + dy },
      }));
      return;
    }

    const rawWorld = screenToWorld(sp, currentPage.camera);
    setHoverWorld(rawWorld);
    setHasPointerHovered(true);

    // Handle Select drags
    if (tool === 'select' && selectDragRef.current) {
      const drag = selectDragRef.current;
      if (drag.kind === 'marquee') {
        drag.currentWorld = rawWorld;
        setMarqueeRect(normalizeRect(drag.startWorld.x, drag.startWorld.y, rawWorld.x, rawWorld.y));
        return;
      }

      if (drag.kind === 'lasso') {
        const last = drag.points[drag.points.length - 1];
        if (!last || dist(last, rawWorld) >= 3 / currentPage.camera.zoom) {
          drag.points.push(rawWorld);
          setLassoPoints([...drag.points]);
        }
        return;
      }

      if (drag.kind === 'move') {
        let dx = rawWorld.x - drag.startWorld.x;
        let dy = rawWorld.y - drag.startWorld.y;
        const movedBounds: BBox = {
          ...drag.initialBounds,
          x: drag.initialBounds.x + dx,
          y: drag.initialBounds.y + dy,
          cx: drag.initialBounds.cx + dx,
          cy: drag.initialBounds.cy + dy,
        };
        const movingSet = new Set(drag.initialObjects.map((o) => o.id));
        const others = currentPage.objects.filter((o) => !movingSet.has(o.id));
        const snapRes = computeAlignmentGuides(movedBounds, others, 6 / currentPage.camera.zoom);
        dx += snapRes.dx;
        dy += snapRes.dy;
        setAlignmentGuides(snapRes.guides);

        const updatedMap = new Map(
          drag.initialObjects.map((o) => [o.id, translateObject(o, dx, dy)])
        );
        updateCurrentPage((p) => ({
          ...p,
          objects: p.objects.map((o) => updatedMap.get(o.id) ?? o),
        }));
        return;
      }

      if (drag.kind === 'resize') {
        const ob = drag.initialBounds;
        let x1 = ob.x;
        let y1 = ob.y;
        let x2 = ob.x + ob.w;
        let y2 = ob.y + ob.h;
        if (drag.handle.includes('w')) x1 = rawWorld.x;
        if (drag.handle.includes('e')) x2 = rawWorld.x;
        if (drag.handle.includes('n')) y1 = rawWorld.y;
        if (drag.handle.includes('s')) y2 = rawWorld.y;

        if (e.shiftKey && ob.w > 0 && ob.h > 0) {
          const ratio = ob.w / ob.h;
          const nw = Math.abs(x2 - x1);
          const nh = nw / ratio;
          if (drag.handle.includes('n')) y1 = y2 - nh;
          else y2 = y1 + nh;
        }

        const norm = normalizeRect(x1, y1, x2, y2);
        const newB: BBox = {
          ...norm,
          w: Math.max(8, norm.w),
          h: Math.max(8, norm.h),
          cx: norm.x + Math.max(8, norm.w) / 2,
          cy: norm.y + Math.max(8, norm.h) / 2,
        };
        const updatedMap = new Map(
          drag.initialObjects.map((o) => [o.id, scaleObjectInBounds(o, ob, newB)])
        );
        updateCurrentPage((p) => ({
          ...p,
          objects: p.objects.map((o) => updatedMap.get(o.id) ?? o),
        }));
        return;
      }

      if (drag.kind === 'rotate') {
        let dAng = Math.atan2(rawWorld.y - drag.center.y, rawWorld.x - drag.center.x) - drag.startAngle;
        if (e.shiftKey) {
          const step = (15 * Math.PI) / 180;
          dAng = Math.round(dAng / step) * step;
        }
        const updatedMap = new Map(
          drag.initialObjects.map((o) => [o.id, rotateObjectAround(o, drag.center, dAng)])
        );
        updateCurrentPage((p) => ({
          ...p,
          objects: p.objects.map((o) => updatedMap.get(o.id) ?? o),
        }));
        return;
      }

      if (drag.kind === 'vertex') {
        const snapV = snapPoint(rawWorld, currentPage.objects, instruments, {
          enabled: snapEnabled,
          snapGrid,
          snapNodes,
          background: currentPage.background,
          zoom: currentPage.camera.zoom,
        });
        const updated = updateEditableVertex(drag.initialObject, drag.vertexIndex, snapV.point);
        updateCurrentPage((p) => ({
          ...p,
          objects: p.objects.map((o) => (o.id === drag.objectId ? updated : o)),
        }));
        return;
      }

      if (drag.kind === 'extend-collinear') {
        const init = drag.initialObject;
        let updated: BoardObject = init;
        if (init.type === 'segment') {
          const newPt = projectPointCollinear(
            { x: init.x1, y: init.y1 },
            { x: init.x2, y: init.y2 },
            drag.end,
            rawWorld
          );
          updated =
            drag.end === 'start'
              ? { ...init, x1: newPt.x, y1: newPt.y }
              : { ...init, x2: newPt.x, y2: newPt.y };
        } else if (init.type === 'polyline' && init.points.length >= 2) {
          const pts = init.points;
          if (drag.end === 'start') {
            const newPt = projectPointCollinear(pts[0], pts[1], 'start', rawWorld);
            updated = { ...init, points: [newPt, ...pts.slice(1)] };
          } else {
            const n = pts.length;
            const newPt = projectPointCollinear(pts[n - 2], pts[n - 1], 'end', rawWorld);
            updated = { ...init, points: [...pts.slice(0, -1), newPt] };
          }
        }
        updateCurrentPage((p) => ({
          ...p,
          objects: p.objects.map((o) => (o.id === drag.objectId ? updated : o)),
        }));
        return;
      }
    }

    const snap = snapPoint(rawWorld, currentPage.objects, instruments, {
      enabled: snapEnabled,
      snapGrid,
      snapNodes,
      background: currentPage.background,
      zoom: currentPage.camera.zoom,
    });
    setCurrentSnap(snap);

    if (!isDrawingRef.current) return;

    if (eraseSessionRef.current) {
      continueEraseSession(rawWorld);
      return;
    }

    const pt = snap.point;
    const origin = drawOriginRef.current;

    if (tool === 'laser') {
      const now = performance.now();
      laserTrailRef.current = [
        ...laserTrailRef.current.filter((p) => now - p.time < 1100),
        { x: rawWorld.x, y: rawWorld.y, time: now },
      ];
      startLaserLoop();
      return;
    }

    if ((tool === 'pen' || tool === 'highlighter') && draftObject?.type === 'freehand') {
      const native = e.nativeEvent;
      const coalesced =
        e.pointerType === 'pen' &&
        penSettings.useCoalescedEvents &&
        typeof native.getCoalescedEvents === 'function'
          ? native.getCoalescedEvents()
          : null;
      const eventsToProcess: Array<{
        clientX: number;
        clientY: number;
        pressure: number;
        tiltX?: number;
        tiltY?: number;
      }> =
        coalesced && coalesced.length > 0
          ? coalesced
          : [
              {
                clientX: e.clientX,
                clientY: e.clientY,
                pressure: e.pressure,
                tiltX: e.tiltX,
                tiltY: e.tiltY,
              },
            ];

      const canvasRect = canvasRef.current?.getBoundingClientRect();
      let nextPts = freehandPointsRef.current;

      for (const ev of eventsToProcess) {
        const spEv: Vec2 = canvasRect
          ? { x: ev.clientX - canvasRect.left, y: ev.clientY - canvasRect.top }
          : sp;
        const worldEv = screenToWorld(spEv, currentPage.camera);
        const targetPt =
          eventsToProcess.length === 1 && snapEnabled ? pt : worldEv;
        const prevPt = nextPts[nextPts.length - 1];
        const stabilized =
          prevPt && e.pointerType === 'pen' && penSettings.strokeStabilizer > 0
            ? stabilizePoint(prevPt, targetPt, penSettings.strokeStabilizer)
            : targetPt;
        const isPenPress = e.pointerType === 'pen' && penSettings.pressureEnabled;
        const mappedPressure = isPenPress
          ? applyPressureCurve(ev.pressure || 0.5, penSettings)
          : undefined;
        const tiltBoost =
          isPenPress && penSettings.tiltSensitivity > 0
            ? Math.min(1, Math.hypot(ev.tiltX ?? 0, ev.tiltY ?? 0) / 60) *
              penSettings.tiltSensitivity *
              0.5
            : 0;
        nextPts = [
          ...nextPts,
          {
            x: stabilized.x,
            y: stabilized.y,
            pressure: mappedPressure,
            ...(tiltBoost > 0 ? { tiltBoost } : {}),
          },
        ];
      }

      freehandPointsRef.current = nextPts;
      setDraftObject({
        ...draftObject,
        points: freehandPointsRef.current,
      });
    } else if (draftObject?.type === 'segment') {
      let targetPt = e.shiftKey ? snapAnglePoint({ x: draftObject.x1, y: draftObject.y1 }, pt, 15) : pt;
      let x2 = targetPt.x;
      let y2 = targetPt.y;
      if (instruments.ruler.visible && instruments.ruler.lockedLengthCm) {
        const targetPx = instruments.ruler.lockedLengthCm * PX_PER_CM;
        const ang = Math.atan2(y2 - draftObject.y1, x2 - draftObject.x1);
        x2 = draftObject.x1 + Math.cos(ang) * targetPx;
        y2 = draftObject.y1 + Math.sin(ang) * targetPx;
      }
      setDraftObject({ ...draftObject, x2, y2 });
    } else if (draftObject?.type === 'circle') {
      if (e.altKey) {
        const norm = normalizeRect(origin.x, origin.y, pt.x, pt.y);
        const r = Math.max(4, Math.min(norm.w, norm.h) / 2);
        setDraftObject({
          ...draftObject,
          cx: norm.x + norm.w / 2,
          cy: norm.y + norm.h / 2,
          r,
        });
      } else {
        setDraftObject({
          ...draftObject,
          r: Math.max(4, dist(origin, pt)),
        });
      }
    } else if (draftObject?.type === 'ellipse') {
      const dx = Math.abs(pt.x - origin.x);
      const dy = e.shiftKey ? dx : Math.abs(pt.y - origin.y);
      setDraftObject({
        ...draftObject,
        rx: Math.max(4, dx),
        ry: Math.max(4, dy),
      });
    } else if (draftObject?.type === 'rectangle') {
      let x1 = origin.x;
      let y1 = origin.y;
      let x2 = pt.x;
      let y2 = pt.y;
      if (e.shiftKey) {
        const side = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
        x2 = x1 + Math.sign(x2 - x1 || 1) * side;
        y2 = y1 + Math.sign(y2 - y1 || 1) * side;
      }
      if (e.altKey) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        x1 = origin.x - dx;
        y1 = origin.y - dy;
      }
      const norm = normalizeRect(x1, y1, x2, y2);
      setDraftObject({ ...draftObject, ...norm });
    } else if (draftObject?.type === 'angle') {
      const r = Math.max(24, Math.min(90, dist(origin, pt) * 0.5));
      const ang = Math.atan2(pt.y - origin.y, pt.x - origin.x);
      setDraftObject({ ...draftObject, r, endAngle: ang });
    } else if (draftObject?.type === 'polygon' && polygonMode === 'regular') {
      const r = Math.max(8, dist(origin, pt));
      const startAng = Math.atan2(pt.y - origin.y, pt.x - origin.x);
      setDraftObject({
        ...draftObject,
        points: createRegularPolygonPoints(origin.x, origin.y, r, polygonSides, startAng),
      });
    } else if (draftObject?.type === 'dimension') {
      setDraftObject({ ...draftObject, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      e.pointerType === 'pen' ||
      (e.pointerType === 'mouse' && Date.now() - lastPenTimestampRef.current < 800)
    ) {
      prevPenButtonsRef.current = e.buttons;
      const stillBarrelEraser =
        ((e.buttons & 2) !== 0 && penSettings.barrelButton1Action === 'eraser') ||
        ((e.buttons & 4) !== 0 && penSettings.barrelButton2Action === 'eraser');
      if (!stillBarrelEraser && penBarrelEraseHoldRef.current) {
        penBarrelEraseHoldRef.current = false;
        setIsPenBarrelEraseHold(false);
      }
    }
    if (isPanningRef.current) {
      isPanningRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    if (tool === 'select' && selectDragRef.current) {
      const drag = selectDragRef.current;
      selectDragRef.current = null;
      setAlignmentGuides([]);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      if (drag.kind === 'marquee') {
        const rect = normalizeRect(
          drag.startWorld.x,
          drag.startWorld.y,
          drag.currentWorld.x,
          drag.currentWorld.y
        );
        if (rect.w > 4 || rect.h > 4) {
          const encloseOnly = drag.currentWorld.x < drag.startWorld.x;
          const hits = currentPage.objects
            .filter((o) => marqueeIntersects(rect, o, encloseOnly))
            .map((o) => o.id);
          setSelectedIds(e.shiftKey ? Array.from(new Set([...selectedIds, ...hits])) : hits);
        }
        setMarqueeRect(null);
      } else if (drag.kind === 'lasso') {
        if (drag.points.length >= 3) {
          const hits = currentPage.objects
            .filter((o) => lassoIntersects(drag.points, o))
            .map((o) => o.id);
          setSelectedIds(e.shiftKey ? Array.from(new Set([...selectedIds, ...hits])) : hits);
        }
        setLassoPoints(null);
      } else {
        // Commit transformed objects to Undo history cleanly
        const prevMap = new Map(
          (drag.kind === 'vertex' || drag.kind === 'extend-collinear'
            ? [drag.initialObject]
            : drag.initialObjects
          ).map((o) => [o.id, o])
        );
        const beforeObjects = currentPage.objects.map((o) => prevMap.get(o.id) ?? o);
        setUndoStack((u) => [...u.slice(-49), beforeObjects]);
        setRedoStack([]);
      }
      return;
    }

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // Commit partial erase session as a single undo step
    if (eraseSessionRef.current) {
      const session = eraseSessionRef.current;
      eraseSessionRef.current = null;
      if (session.changed) {
        setUndoStack((prev) => [...prev.slice(-49), session.initialObjects]);
        setRedoStack([]);
      }
      return;
    }

    if (erasingIdsRef.current.size > 0) {
      const toDelete = new Set(erasingIdsRef.current);
      erasingIdsRef.current = new Set();
      setErasingIds(new Set());
      commitObjects(currentPage.objects.filter((o) => !toDelete.has(o.id)));
      return;
    }

    if (draftObject) {
      if (draftObject.type === 'freehand') {
        const pts = smoothing
          ? smoothFreehandPoints(freehandPointsRef.current, 2)
          : freehandPointsRef.current;
        const finalObj: BoardObject = {
          ...draftObject,
          id: `fh-${Date.now()}`,
          points: pts,
        };
        commitObjects([...currentPage.objects, finalObj], t.pen);
      } else if (draftObject.type === 'segment') {
        if (dist({ x: draftObject.x1, y: draftObject.y1 }, { x: draftObject.x2, y: draftObject.y2 }) > 3) {
          commitObjects(
            [...currentPage.objects, { ...draftObject, id: `seg-${Date.now()}` }],
            t[draftObject.kind]
          );
        }
      } else if (draftObject.type === 'circle') {
        if (draftObject.r > 5) {
          commitObjects(
            [...currentPage.objects, { ...draftObject, id: `circ-${Date.now()}` }],
            t.circle
          );
        }
      } else if (draftObject.type === 'ellipse') {
        if (draftObject.rx > 5 || draftObject.ry > 5) {
          commitObjects(
            [...currentPage.objects, { ...draftObject, id: `ell-${Date.now()}` }],
            t.ellipse
          );
        }
      } else if (draftObject.type === 'rectangle') {
        if (draftObject.w > 4 && draftObject.h > 4) {
          commitObjects(
            [...currentPage.objects, { ...draftObject, id: `rect-${Date.now()}` }],
            t.rectangle
          );
        }
      } else if (draftObject.type === 'angle') {
        commitObjects(
          [...currentPage.objects, { ...draftObject, id: `ang-${Date.now()}` }],
          t.angleTool
        );
      } else if (draftObject.type === 'polygon') {
        commitObjects(
          [...currentPage.objects, { ...draftObject, id: `poly-${Date.now()}` }],
          t.polygon
        );
      } else if (draftObject.type === 'dimension') {
        if (dist({ x: draftObject.x1, y: draftObject.y1 }, { x: draftObject.x2, y: draftObject.y2 }) > 10) {
          commitObjects(
            [...currentPage.objects, { ...draftObject, id: `dim-${Date.now()}` }],
            t.dimension
          );
        }
      }
      setDraftObject(null);
      freehandPointsRef.current = [];
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === 'polygon' && polygonMode === 'freehand' && polygonPts.length >= 3) {
      closePolygon();
      return;
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    const sp = { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
    const worldPt = screenToWorld(sp, currentPage.camera);
    const tol = 12 / currentPage.camera.zoom;
    const hit = [...currentPage.objects]
      .reverse()
      .find((o): o is TextObj => o.type === 'text' && hitTestObject(worldPt, o, tol));

    if (hit) {
      setInlineEditor({
        id: hit.id,
        x: hit.x,
        y: hit.y,
        isKatex: Boolean(hit.isKatex),
        initialValue: hit.text,
        color: hit.color,
        fontSize: hit.fontSize,
        fontFamily: hit.fontFamily,
        fontWeight: hit.fontWeight,
        fontStyle: hit.fontStyle,
        textDecoration: hit.textDecoration,
        textAlign: hit.textAlign,
        backgroundColor: hit.backgroundColor,
      });
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const sp = getScreenPoint(e as unknown as React.PointerEvent);
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    updateCurrentPage((p) => ({
      ...p,
      camera: zoomAtScreenPoint(p.camera, sp, factor),
    }));
  };

  const zoomBy = (factor: number) => {
    const center = { x: canvasSize.width / 2, y: canvasSize.height / 2 };
    updateCurrentPage((p) => ({
      ...p,
      camera: zoomAtScreenPoint(p.camera, center, factor),
    }));
  };

  const fitToScreen = () => {
    updateCurrentPage((p) => ({
      ...p,
      camera: { x: canvasSize.width / 2, y: canvasSize.height / 2, zoom: 1 },
    }));
  };

  // Applet bridge
  const appletBridge: AppletBridge = {
    sendImageToBoard: (dataUrl, label) => {
      const center = screenToWorld(
        { x: canvasSize.width / 2, y: canvasSize.height / 2 },
        currentPage.camera
      );
      const imgObj: BoardObject = {
        id: `img-${Date.now()}`,
        type: 'image',
        x: center.x - 160,
        y: center.y - 110,
        imgWidth: 320,
        imgHeight: 220,
        dataUrl,
        color,
        width: 1,
        label,
      };
      commitObjects([...currentPage.objects, imgObj], label ?? t.applets);
    },
    sendFormulaToBoard: (latex) => {
      const center = screenToWorld(
        { x: canvasSize.width / 2, y: canvasSize.height / 2 },
        currentPage.camera
      );
      const obj: TextObj = {
        id: `katex-${Date.now()}`,
        type: 'text',
        x: center.x,
        y: center.y,
        text: latex,
        fontSize: 20,
        isKatex: true,
        color,
        width: 1,
      };
      commitObjects([...currentPage.objects, obj], t.katex);
    },
    sendTextToBoard: (text) => {
      const center = screenToWorld(
        { x: canvasSize.width / 2, y: canvasSize.height / 2 },
        currentPage.camera
      );
      const obj: TextObj = {
        id: `txt-${Date.now()}`,
        type: 'text',
        x: center.x,
        y: center.y,
        text,
        fontSize: 18,
        isKatex: false,
        color,
        width: 1,
      };
      commitObjects([...currentPage.objects, obj], t.text);
    },
  };

  const activeApplet = APPLET_REGISTRY.find((a) => a.id === activeAppletId) ?? null;

  const toolButtons: Array<{ id: ToolType; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: t.select, icon: <ToolIcon tool="select" selectMode={selectMode} className="w-5 h-5" /> },
    { id: 'pan', label: t.pan, icon: <ToolIcon tool="pan" className="w-5 h-5" /> },
    { id: 'pen', label: t.pen, icon: <ToolIcon tool="pen" className="w-5 h-5" /> },
    { id: 'highlighter', label: 'Marker (Highlighter)', icon: <ToolIcon tool="highlighter" className="w-5 h-5" /> },
    { id: 'laser', label: 'Laserski pokazivač', icon: <ToolIcon tool="laser" className="w-5 h-5" /> },
    { id: 'eraser', label: t.eraser, icon: <ToolIcon tool="eraser" className="w-5 h-5" /> },
    { id: 'point', label: t.point, icon: <ToolIcon tool="point" className="w-5 h-5" /> },
    {
      id: 'segment',
      label: `${t.segment} / ${t.ray} / ${t.line}`,
      icon: <ToolIcon tool="segment" className="w-5 h-5" />,
    },
    { id: 'arrow', label: t.arrow, icon: <ToolIcon tool="arrow" className="w-5 h-5" /> },
    { id: 'angle', label: t.angleTool, icon: <ToolIcon tool="angle" className="w-5 h-5" /> },
    { id: 'circle', label: t.circle, icon: <ToolIcon tool="circle" className="w-5 h-5" /> },
    { id: 'ellipse', label: t.ellipse, icon: <ToolIcon tool="ellipse" className="w-5 h-5" /> },
    { id: 'rectangle', label: t.rectangle, icon: <ToolIcon tool="rectangle" className="w-5 h-5" /> },
    { id: 'polygon', label: t.polygon, icon: <ToolIcon tool="polygon" className="w-5 h-5" /> },
    { id: 'dimension', label: t.dimension, icon: <ToolIcon tool="dimension" className="w-5 h-5" /> },
    { id: 'text', label: t.text, icon: <ToolIcon tool="text" className="w-5 h-5" /> },
    { id: 'katex', label: t.katex, icon: <ToolIcon tool="katex" className="w-5 h-5" /> },
  ];

  const coordX = formatSrNumber(hoverWorld.x / PX_PER_CM, 1);
  const coordY = formatSrNumber(-hoverWorld.y / PX_PER_CM, 1);

  return (
    <div className="flex flex-col w-screen h-screen bg-slate-100 text-slate-900 overflow-hidden">
      {/* TOP BAR */}
      {!presentationMode && (
        <header className="h-14 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 z-30 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs">
              ∑
            </div>
            <div className="leading-tight hidden sm:block">
              <div className="font-bold text-sm text-slate-900">{t.appTitle}</div>
              <div className="text-[11px] text-slate-500">{t.appSubtitle}</div>
            </div>
            {xenxDetected && (
              <button
                type="button"
                onClick={() => setShowPenSettings(true)}
                title={t.xenxPenHint}
                className="ml-2 px-2.5 py-1 rounded-full bg-violet-100 hover:bg-violet-200 text-violet-800 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {t.xenxPenMode}
              </button>
            )}
          </div>

          {/* Undo / Redo / Clear / Export */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title={`${t.undo} (Ctrl+Z)`}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center transition"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title={`${t.redo} (Ctrl+Y)`}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center transition"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handlePasteFromClipboardButton()}
              title={t.pasteFromClipboard}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition"
            >
              <ClipboardPaste className="w-4 h-4" />
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                title={`${t.deleteSelected} (Del)`}
                className="min-h-[40px] px-3 rounded-xl bg-rose-100 text-rose-700 hover:bg-rose-200 flex items-center gap-1.5 text-xs font-semibold transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (window.confirm(t.clearConfirm)) {
                  commitObjects([]);
                  updateCurrentPage((p) => ({ ...p, steps: [] }));
                  setSelectedIds([]);
                }
              }}
              title={t.clearBoard}
              className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-rose-100 hover:text-rose-700 flex items-center gap-1.5 text-xs font-semibold transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden md:inline">{t.clearBoard}</span>
            </button>

            <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

            <select
              value={currentPage.background}
              onChange={(e) =>
                updateCurrentPage((p) => ({ ...p, background: e.target.value as BackgroundType }))
              }
              aria-label={t.background}
              className="h-10 px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="white">{t.bgWhite}</option>
              <option value="grid-1cm">{t.bgGrid1cm}</option>
              <option value="grid-5mm">{t.bgGrid5mm}</option>
              <option value="millimeter">{t.bgMillimeter}</option>
              <option value="dots">{t.bgDots}</option>
              <option value="coordinate">{t.bgCoordinate}</option>
            </select>

            <button
              type="button"
              onClick={() =>
                exportPageToPng(
                  currentPage.objects,
                  currentPage.camera,
                  currentPage.background,
                  canvasSize.width,
                  canvasSize.height
                )
              }
              title={t.exportPng}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1 transition"
            >
              <ImageIcon className="w-4 h-4" />
              <span className="hidden lg:inline">PNG</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportPageToSvg(currentPage.objects, currentPage.camera, canvasSize.width, canvasSize.height)
              }
              title={t.exportSvg}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1 transition"
            >
              <Download className="w-4 h-4" />
              <span className="hidden lg:inline">SVG</span>
            </button>
            <button
              type="button"
              onClick={() => exportBoardToJson(pages)}
              title={t.exportJson}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1 transition"
            >
              <FileJson className="w-4 h-4" />
              <span className="hidden lg:inline">JSON</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={t.importJson}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1 transition"
            >
              <Upload className="w-4 h-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  try {
                    const parsed = JSON.parse(String(reader.result));
                    if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
                      setPages(parsed.pages);
                      setActivePageId(parsed.pages[0].id);
                    }
                  } catch {
                    // ignore invalid file
                  }
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />

            <div className="h-6 w-px bg-slate-200 mx-1" />

            <button
              type="button"
              onClick={() => setScript((s) => (s === 'cyrl' ? 'latn' : 'cyrl'))}
              className="min-h-[40px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
            >
              {script === 'cyrl' ? 'ЋИР / LAT' : 'LAT / ĆIR'}
            </button>

            <button
              type="button"
              onClick={() => setPresentationMode(true)}
              title={t.presentationMode}
              className="min-h-[40px] px-3 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 flex items-center gap-1.5 transition"
            >
              <Presentation className="w-4 h-4" />
              <span className="hidden xl:inline">{t.presentationMode}</span>
            </button>

            <button
              type="button"
              onClick={() => setRightOpen((o) => !o)}
              title={t.appletHub}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                rightOpen ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <Shapes className="w-4 h-4" />
              <span className="hidden md:inline">{t.applets}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPenSettings(true)}
              title={t.penTabletHint}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                showPenSettings
                  ? 'bg-violet-600 text-white'
                  : 'bg-violet-50 text-violet-700 hover:bg-violet-100'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span className="hidden lg:inline">{t.penTabletSettings}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowShortcuts((s) => !s)}
              title={`${t.shortcutsTitle} (?)`}
              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition ${
                showShortcuts ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 hover:bg-slate-200'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowAbout(true)}
              title={t.aboutApp}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* MAIN BODY */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* LEFT SIDEBAR: АЛАТИ */}
        {!presentationMode && leftOpen && (
          <aside className="w-64 bg-white border-r border-slate-200 flex flex-col overflow-y-auto shrink-0 z-20 p-3 gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                {t.tools}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {toolButtons.map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    title={tb.label}
                    onClick={() => {
                      if (tb.id === 'katex' && selectedObjects.some((o) => o.type === 'freehand')) {
                        void handleConvertToFormula();
                      } else {
                        switchTool(tb.id);
                      }
                    }}
                    className={`min-h-[44px] rounded-xl flex items-center justify-center transition ${
                      tool === tb.id
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tb.icon}
                  </button>
                ))}
              </div>

              {/* Segment Mode Quick-Pick (Duž / Poluprava / Prava) */}
              {tool === 'segment' && (
                <div className="mt-2.5 p-2 rounded-xl bg-blue-50 border border-blue-200 space-y-1.5 text-xs">
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => setSegmentDrawKind('segment')}
                      className={`py-1.5 px-1 rounded-lg font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                        segmentDrawKind === 'segment'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-700 hover:bg-blue-100'
                      }`}
                    >
                      <span className="text-[11px] leading-none">●—●</span>
                      <span className="text-[10px] leading-none">{t.segment.split(' ')[0]}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSegmentDrawKind('ray')}
                      className={`py-1.5 px-1 rounded-lg font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                        segmentDrawKind === 'ray'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-700 hover:bg-blue-100'
                      }`}
                    >
                      <span className="text-[11px] leading-none">●→</span>
                      <span className="text-[10px] leading-none">{t.ray}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSegmentDrawKind('line')}
                      className={`py-1.5 px-1 rounded-lg font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                        segmentDrawKind === 'line'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-700 hover:bg-blue-100'
                      }`}
                    >
                      <span className="text-[11px] leading-none">↔</span>
                      <span className="text-[10px] leading-none">{t.line}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Arrow & Vector Options when Arrow tool is active */}
              {tool === 'arrow' && (() => {
                const nextVec = getNextVectorLabel(currentPage.objects, vectorNamingConfig);
                const nextVecDisplay = formatVectorDisplay(nextVec.label, nextVec.subIndex);
                const styleNames: Record<ArrowHeadStyle, string> = {
                  none: t.arrowStyleNone,
                  triangle: t.arrowStyleTriangle,
                  open: t.arrowStyleOpen,
                  dot: t.arrowStyleDot,
                  bar: t.arrowStyleBar,
                  diamond: t.arrowStyleDiamond,
                };
                return (
                  <div className="mt-2.5 p-2.5 rounded-xl bg-blue-50 border border-blue-200 space-y-2 text-xs">
                    {/* Start arrowhead */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-blue-900">{t.arrowStart}:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const prevStart = arrowStartHead;
                            setArrowStartHead(arrowEndHead);
                            setArrowEndHead(prevStart);
                          }}
                          title={t.arrowSwap}
                          className="px-1.5 py-0.5 rounded-md bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 text-[10px] font-bold transition"
                        >
                          ⇄ {t.arrowSwap}
                        </button>
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {ARROW_HEAD_STYLES.map((st) => (
                          <button
                            key={`start-${st}`}
                            type="button"
                            title={`${t.arrowStart}: ${styleNames[st]}`}
                            onClick={() => setArrowStartHead(st)}
                            className={`h-7 rounded-lg flex items-center justify-center transition ${
                              arrowStartHead === st
                                ? 'bg-blue-600 text-white'
                                : 'bg-white text-slate-700 hover:bg-blue-100'
                            }`}
                          >
                            <ArrowHeadIcon style={st} direction="left" className="w-5 h-3.5" />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* End arrowhead */}
                    <div className="space-y-1">
                      <span className="font-semibold text-blue-900 block">{t.arrowEnd}:</span>
                      <div className="grid grid-cols-6 gap-1">
                        {ARROW_HEAD_STYLES.map((st) => (
                          <button
                            key={`end-${st}`}
                            type="button"
                            title={`${t.arrowEnd}: ${styleNames[st]}`}
                            onClick={() => setArrowEndHead(st)}
                            className={`h-7 rounded-lg flex items-center justify-center transition ${
                              arrowEndHead === st
                                ? 'bg-blue-600 text-white'
                                : 'bg-white text-slate-700 hover:bg-blue-100'
                            }`}
                          >
                            <ArrowHeadIcon style={st} direction="right" className="w-5 h-3.5" />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Vector notation toggle & naming */}
                    <div className="pt-1.5 border-t border-blue-200/70 space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => setArrowShowVectorLabel((v) => !v)}
                          className={`flex-1 py-1 px-2 rounded-lg font-semibold flex items-center justify-between transition ${
                            arrowShowVectorLabel
                              ? 'bg-blue-600 text-white'
                              : 'bg-white text-slate-700 hover:bg-blue-100/60'
                          }`}
                        >
                          <span>{t.vectorLabelToggle}</span>
                          <span className="font-serif italic font-bold">v&#x20D7;</span>
                        </button>
                        {arrowShowVectorLabel && (
                          <span
                            title={t.vectorNext}
                            className="px-2 py-1 rounded-lg bg-white border border-blue-200 font-serif italic font-bold text-blue-700"
                          >
                            {nextVecDisplay}&#x20D7;
                          </span>
                        )}
                      </div>

                      {arrowShowVectorLabel && (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setVectorNamingConfig((prev) => ({ ...prev, mode: 'letter' }))
                              }
                              className={`py-1 px-1 rounded-lg font-semibold text-[10px] transition ${
                                vectorNamingConfig.mode === 'letter'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-700 hover:bg-blue-100/60'
                              }`}
                            >
                              a, b, c
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setVectorNamingConfig((prev) => ({ ...prev, mode: 'indexed-seq' }))
                              }
                              className={`py-1 px-1 rounded-lg font-semibold text-[10px] transition ${
                                vectorNamingConfig.mode === 'indexed-seq'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-700 hover:bg-blue-100/60'
                              }`}
                            >
                              a₁, a₂…
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setVectorNamingConfig((prev) => ({ ...prev, mode: 'indexed-fixed' }))
                              }
                              className={`py-1 px-1 rounded-lg font-semibold text-[10px] transition ${
                                vectorNamingConfig.mode === 'indexed-fixed'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-700 hover:bg-blue-100/60'
                              }`}
                            >
                              a₁, b₁…
                            </button>
                          </div>

                          {vectorNamingConfig.mode === 'indexed-seq' && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-blue-900">{t.pointBaseLetter}:</span>
                              <input
                                type="text"
                                maxLength={4}
                                value={vectorNamingConfig.baseLetter}
                                onChange={(e) =>
                                  setVectorNamingConfig((prev) => ({
                                    ...prev,
                                    baseLetter: e.target.value,
                                  }))
                                }
                                onBlur={() =>
                                  setVectorNamingConfig((prev) => ({
                                    ...prev,
                                    baseLetter: sanitizeVectorLabel(prev.baseLetter),
                                  }))
                                }
                                className="w-12 h-6 px-1.5 text-center font-serif italic font-bold rounded-md border border-blue-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          )}

                          {vectorNamingConfig.mode === 'indexed-fixed' && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-blue-900">{t.pointIndex}:</span>
                              <input
                                type="text"
                                maxLength={6}
                                value={vectorNamingConfig.fixedIndex}
                                onChange={(e) =>
                                  setVectorNamingConfig((prev) => ({
                                    ...prev,
                                    fixedIndex: e.target.value,
                                  }))
                                }
                                onBlur={() =>
                                  setVectorNamingConfig((prev) => ({
                                    ...prev,
                                    fixedIndex: sanitizeVectorSubIndex(prev.fixedIndex) || '1',
                                  }))
                                }
                                className="w-12 h-6 px-1.5 text-center font-bold rounded-md border border-blue-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Laser Pointer Color when Laser tool is active */}
              {tool === 'laser' && (
                <div className="mt-2.5 p-2 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-rose-900">Boja lasera (Glow)</span>
                    <input
                      type="color"
                      value={laserColor}
                      onChange={(e) => setLaserColor(e.target.value)}
                      className="w-6 h-6 rounded border border-rose-300 cursor-pointer bg-transparent p-0"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    {['#ef4444', '#22c55e', '#3b82f6', '#eab308', '#ec4899', '#8b5cf6'].map((lc) => (
                      <button
                        key={lc}
                        type="button"
                        onClick={() => setLaserColor(lc)}
                        style={{ backgroundColor: lc }}
                        className={`w-5 h-5 rounded-full border ${
                          laserColor === lc ? 'ring-2 ring-rose-500 border-white' : 'border-white/70'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Select Mode Quick-Pick (Lasso vs Rectangle) */}
              {tool === 'select' && (
                <div className="mt-2.5 p-2 rounded-xl bg-violet-50 border border-violet-200 space-y-1.5 text-xs">
                  <div className="text-[11px] font-semibold text-violet-900">
                    Način selekcije
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectMode('lasso')}
                      className={`flex-1 py-1 rounded-lg font-semibold transition ${
                        selectMode === 'lasso'
                          ? 'bg-violet-600 text-white'
                          : 'bg-white text-slate-700 hover:bg-violet-100'
                      }`}
                    >
                      Laso
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectMode('rect')}
                      className={`flex-1 py-1 rounded-lg font-semibold transition ${
                        selectMode === 'rect'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-700 hover:bg-blue-50'
                      }`}
                    >
                      Pravougaonik
                    </button>
                  </div>
                </div>
              )}

              {/* Polygon Mode Quick-Pick when Polygon tool is active */}
              {tool === 'polygon' && (
                <div className="mt-2.5 p-2 rounded-xl bg-blue-50 border border-blue-200 space-y-2 text-xs">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPolygonMode('freehand');
                        setPolygonPts([]);
                      }}
                      className={`flex-1 py-1 rounded-lg font-semibold transition ${
                        polygonMode === 'freehand'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-700'
                      }`}
                    >
                      {t.polygonFreehand}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPolygonMode('regular');
                        setPolygonPts([]);
                      }}
                      className={`flex-1 py-1 rounded-lg font-semibold transition ${
                        polygonMode === 'regular'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-700'
                      }`}
                    >
                      {t.polygonRegular}
                    </button>
                  </div>
                  {polygonMode === 'regular' && (
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-blue-900">{t.polygonSides}:</span>
                      <div className="flex gap-1">
                        {[3, 4, 5, 6, 8].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setPolygonSides(n)}
                            className={`w-6 h-6 rounded-md font-bold ${
                              polygonSides === n
                                ? 'bg-blue-600 text-white'
                                : 'bg-white text-slate-700 border border-blue-200'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Point Naming & Index Options when Point tool is active, or Segment/Polygon with point names */}
              {(tool === 'point' ||
                ((tool === 'segment' || tool === 'polygon') && showObjectPointNames)) &&
                (() => {
                const nextPt = getNextPointLabel(currentPage.objects, pointNamingConfig);
                const nextDisplay = formatPointDisplay(nextPt.label, nextPt.subIndex);
                return (
                  <div className="mt-2.5 p-2.5 rounded-xl bg-blue-50 border border-blue-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-blue-900">{t.pointNext}:</span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 font-bold text-blue-700">
                        {nextDisplay}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPointNamingConfig((prev) => ({ ...prev, mode: 'letter' }))
                        }
                        className={`py-1 px-2 rounded-lg font-semibold text-left transition ${
                          pointNamingConfig.mode === 'letter'
                            ? 'bg-blue-600 text-white'
                            : 'bg-white text-slate-700 hover:bg-blue-100/60'
                        }`}
                      >
                        {t.pointModeLetter}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPointNamingConfig((prev) => ({ ...prev, mode: 'indexed-seq' }))
                        }
                        className={`py-1 px-2 rounded-lg font-semibold text-left transition ${
                          pointNamingConfig.mode === 'indexed-seq'
                            ? 'bg-blue-600 text-white'
                            : 'bg-white text-slate-700 hover:bg-blue-100/60'
                        }`}
                      >
                        {t.pointModeIndexedSeq}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPointNamingConfig((prev) => ({ ...prev, mode: 'indexed-fixed' }))
                        }
                        className={`py-1 px-2 rounded-lg font-semibold text-left transition ${
                          pointNamingConfig.mode === 'indexed-fixed'
                            ? 'bg-blue-600 text-white'
                            : 'bg-white text-slate-700 hover:bg-blue-100/60'
                        }`}
                      >
                        {t.pointModeIndexedFixed}
                      </button>
                    </div>

                    {pointNamingConfig.mode === 'indexed-seq' && (
                      <div className="space-y-1.5 pt-1 border-t border-blue-200/70">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-blue-900">{t.pointBaseLetter}:</span>
                          <input
                            type="text"
                            maxLength={2}
                            value={pointNamingConfig.baseLetter}
                            onChange={(e) =>
                              setPointNamingConfig((prev) => ({
                                ...prev,
                                baseLetter: e.target.value.toUpperCase(),
                              }))
                            }
                            onBlur={() =>
                              setPointNamingConfig((prev) => ({
                                ...prev,
                                baseLetter: sanitizeBaseLetter(prev.baseLetter),
                              }))
                            }
                            className="w-12 h-6 px-1.5 text-center font-bold rounded-md border border-blue-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {['A', 'B', 'C', 'M', 'P', 'T'].map((ltr) => (
                            <button
                              key={ltr}
                              type="button"
                              onClick={() =>
                                setPointNamingConfig((prev) => ({ ...prev, baseLetter: ltr }))
                              }
                              className={`w-6 h-6 rounded-md font-bold transition ${
                                pointNamingConfig.baseLetter === ltr
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-700 border border-blue-200'
                              }`}
                            >
                              {ltr}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {pointNamingConfig.mode === 'indexed-fixed' && (
                      <div className="space-y-1.5 pt-1 border-t border-blue-200/70">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-blue-900">{t.pointIndex}:</span>
                          <input
                            type="text"
                            maxLength={6}
                            value={pointNamingConfig.fixedIndex}
                            onChange={(e) =>
                              setPointNamingConfig((prev) => ({
                                ...prev,
                                fixedIndex: e.target.value,
                              }))
                            }
                            onBlur={() =>
                              setPointNamingConfig((prev) => ({
                                ...prev,
                                fixedIndex: sanitizeSubIndex(prev.fixedIndex) || '1',
                              }))
                            }
                            className="w-14 h-6 px-1.5 text-center font-bold rounded-md border border-blue-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {['1', '2', '3', '0', "'"].map((idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                setPointNamingConfig((prev) => ({ ...prev, fixedIndex: idx }))
                              }
                              className={`w-6 h-6 rounded-md font-bold transition ${
                                pointNamingConfig.fixedIndex === idx
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-700 border border-blue-200'
                              }`}
                            >
                              {idx}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Colors & Stroke */}
            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t.color} & {t.thickness}
              </div>
              <div className="flex items-center gap-2">
                {activePalette.map((c, idx) => (
                  <button
                    key={`${c}-${idx}`}
                    type="button"
                    title={`${shortcutSettings.bindings[`color:${idx}` as keyof typeof shortcutSettings.bindings] ?? ''} (${c})`}
                    onClick={() => {
                      setColor(c);
                      if (tool === 'laser') setLaserColor(c);
                    }}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      color === c ? 'border-blue-500 scale-110 ring-2 ring-blue-200' : 'border-white shadow-xs'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>{tool === 'eraser' ? t.eraserSize : t.thickness}</span>
                <span className="font-bold">{tool === 'eraser' ? eraserSize : lineWidth} px</span>
              </div>
              <input
                type="range"
                min={tool === 'eraser' ? 8 : 1}
                max={tool === 'eraser' ? 48 : 12}
                value={tool === 'eraser' ? eraserSize : lineWidth}
                onChange={(e) =>
                  tool === 'eraser'
                    ? setEraserSize(Number(e.target.value))
                    : setLineWidth(Number(e.target.value))
                }
                className="w-full accent-blue-600"
              />

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setDashed((d) => !d)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    dashed ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.dashedLine}
                </button>
                <button
                  type="button"
                  onClick={() => setFillShape((f) => !f)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    fillShape ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.fillShape}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMeasure((m) => !m)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    showMeasure ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.showMeasure}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSegmentEndpoints((s) => !s)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    showSegmentEndpoints ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.showEndpoints}
                </button>
                <button
                  type="button"
                  onClick={() => setShowObjectPointNames((s) => !s)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    showObjectPointNames ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.showPointNames}
                </button>
                <button
                  type="button"
                  onClick={() => setTickMarks((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    tickMarks > 0 ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.tickMarks}: {tickMarks}
                </button>
              </div>
            </div>

            {/* Physical Instruments */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t.instruments}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  title={`${t.ruler} (Alt+K)`}
                  onClick={() =>
                    setInstruments((prev) => ({
                      ...prev,
                      ruler: { ...prev.ruler, visible: !prev.ruler.visible },
                    }))
                  }
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                    instruments.ruler.visible
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Ruler className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.ruler}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setInstruments((prev) => ({
                      ...prev,
                      compass: { ...prev.compass, visible: !prev.compass.visible },
                    }))
                  }
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                    instruments.compass.visible
                      ? 'bg-blue-100 text-blue-900 border border-blue-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Compass className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.compass}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setInstruments((prev) => ({
                      ...prev,
                      triangle45: { ...prev.triangle45, visible: !prev.triangle45.visible },
                    }))
                  }
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                    instruments.triangle45.visible
                      ? 'bg-sky-100 text-sky-900 border border-sky-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Triangle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.triangle45}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setInstruments((prev) => ({
                      ...prev,
                      triangle90: { ...prev.triangle90, visible: !prev.triangle90.visible },
                    }))
                  }
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                    instruments.triangle90.visible
                      ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Triangle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.triangle90}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setInstruments((prev) => ({
                      ...prev,
                      protractor: { ...prev.protractor, visible: !prev.protractor.visible },
                    }))
                  }
                  className={`col-span-2 min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    instruments.protractor.visible
                      ? 'bg-teal-100 text-teal-900 border border-teal-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>{t.protractor}</span>
                </button>
              </div>

              {instruments.ruler.visible && (
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-900">{t.lockLength}:</span>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    step={0.5}
                    placeholder="cm"
                    value={instruments.ruler.lockedLengthCm ?? ''}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : null;
                      setInstruments((prev) => ({
                        ...prev,
                        ruler: { ...prev.ruler, lockedLengthCm: val },
                      }));
                    }}
                    className="w-16 px-2 py-1 rounded-lg border border-amber-300 bg-white text-center font-bold"
                  />
                </div>
              )}
            </div>

            {/* Snap & Pen Options */}
            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t.snapEnabled}
              </div>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Magnet className="w-3.5 h-3.5 text-blue-600" />
                  {t.snapNodes}
                </span>
                <input
                  type="checkbox"
                  checked={snapEnabled && snapNodes}
                  onChange={(e) => {
                    setSnapEnabled(true);
                    setSnapNodes(e.target.checked);
                  }}
                  className="accent-blue-600 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Grid className="w-3.5 h-3.5 text-blue-600" />
                  {t.snapGrid}
                </span>
                <input
                  type="checkbox"
                  checked={snapEnabled && snapGrid}
                  onChange={(e) => {
                    setSnapEnabled(true);
                    setSnapGrid(e.target.checked);
                  }}
                  className="accent-blue-600 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-medium text-slate-700">{t.smoothing}</span>
                <input
                  type="checkbox"
                  checked={smoothing}
                  onChange={(e) => setSmoothing(e.target.checked)}
                  className="accent-blue-600 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-medium text-slate-700">{t.palmRejection}</span>
                <input
                  type="checkbox"
                  checked={palmRejection}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPalmRejection(checked);
                    handleChangePenSettings({ ...penSettings, palmRejection: checked });
                  }}
                  className="accent-violet-600 w-4 h-4"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowPenSettings(true)}
                className="w-full py-1.5 px-2.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition"
              >
                <Sliders className="w-3.5 h-3.5" />
                {t.penTabletSettings}
              </button>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-medium text-slate-700">{t.showCoords}</span>
                <input
                  type="checkbox"
                  checked={showCoords}
                  onChange={(e) => setShowCoords(e.target.checked)}
                  className="accent-blue-600 w-4 h-4"
                />
              </label>
            </div>

            {/* Construction Steps Playback */}
            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {t.stepsTitle}
                </span>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordSteps}
                    onChange={(e) => setRecordSteps(e.target.checked)}
                    className="accent-rose-600"
                  />
                  <span className="text-[11px] font-semibold text-rose-600">{t.recordSteps}</span>
                </label>
              </div>
              {currentPage.objects.length === 0 ? (
                <p className="text-[11px] text-slate-400">{t.noSteps}</p>
              ) : (
                <div className="flex items-center justify-between gap-1 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    title={t.resetSteps}
                    onClick={() => {
                      setIsPlaying(false);
                      setPlaybackIndex(0);
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-200"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={t.prevStep}
                    onClick={() => {
                      setIsPlaying(false);
                      setPlaybackIndex((p) =>
                        p === null ? Math.max(0, currentPage.objects.length - 1) : Math.max(0, p - 1)
                      );
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-200"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isPlaying ? t.pauseSteps : t.playSteps}
                    onClick={() => {
                      if (isPlaying) {
                        setIsPlaying(false);
                      } else {
                        if (playbackIndex === null || playbackIndex >= currentPage.objects.length) {
                          setPlaybackIndex(0);
                        }
                        setIsPlaying(true);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    title={t.nextStep}
                    onClick={() => {
                      setIsPlaying(false);
                      setPlaybackIndex((p) =>
                        p === null
                          ? currentPage.objects.length
                          : Math.min(currentPage.objects.length, p + 1)
                      );
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-200"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Prikaži sve"
                    onClick={() => {
                      setIsPlaying(false);
                      setPlaybackIndex(null);
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-200"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {playbackIndex !== null && (
                <div className="text-[11px] font-semibold text-blue-700 text-center">
                  {t.stepOf}: {playbackIndex} / {currentPage.objects.length}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* COLLAPSE LEFT SIDEBAR BUTTON */}
        {!presentationMode && (
          <button
            type="button"
            onClick={() => setLeftOpen((o) => !o)}
            className="absolute top-3 left-2 z-30 w-8 h-8 rounded-full bg-white border border-slate-200 shadow-md flex items-center justify-center hover:bg-slate-50 transition"
            style={{ left: leftOpen ? '15.2rem' : '0.5rem' }}
          >
            {leftOpen ? <EyeOff className="w-4 h-4 text-slate-600" /> : <Eye className="w-4 h-4 text-slate-600" />}
          </button>
        )}

        {/* CENTER WHITEBOARD CANVAS */}
        <main ref={containerRef} className="relative flex-1 h-full overflow-hidden bg-white">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              setHasPointerHovered(false);
              setIsPenHovering(false);
            }}
            onDoubleClick={handleDoubleClick}
            onWheel={handleWheel}
            onContextMenu={(e) => {
              e.preventDefault();
              // Already handled by PointerDown/PointerMove edge detection
              if (Date.now() < suppressNextContextMenuUntilRef.current) {
                return;
              }
              // Fallback if driver sent only contextmenu without pointerdown/buttons=2
              if (isPenHovering || Date.now() - lastPenTimestampRef.current < 800) {
                const act = penSettings.barrelButton1Action;
                if (act === 'eraser-toggle') {
                  setTool((prev) => (prev === 'eraser' ? 'pen' : 'eraser'));
                  return;
                }
                if (act === 'undo') {
                  handleUndo();
                  return;
                }
                if (act === 'select-toggle') {
                  setTool((prev) => (prev === 'select' ? 'pen' : 'select'));
                  return;
                }
                if (act === 'eraser' || act === 'pan' || act === 'none') {
                  return;
                }
                if (act === 'radial-always') {
                  setContextMenu(null);
                  setRadialMenu({ x: e.clientX, y: e.clientY });
                  return;
                }
                if (selectedIds.length > 0) {
                  setRadialMenu(null);
                  setContextMenu({ x: e.clientX, y: e.clientY });
                } else {
                  setContextMenu(null);
                  setRadialMenu({ x: e.clientX, y: e.clientY });
                }
                return;
              }
              if (shortcutSettings.penButtonAction === 'eraser') return;
              if (shortcutSettings.penButtonAction === 'radial-always') {
                setContextMenu(null);
                setRadialMenu({ x: e.clientX, y: e.clientY });
              } else if (selectedIds.length > 0) {
                setRadialMenu(null);
                setContextMenu({ x: e.clientX, y: e.clientY });
              } else if (shortcutSettings.penButtonAction === 'radial-empty') {
                setContextMenu(null);
                setRadialMenu({ x: e.clientX, y: e.clientY });
              }
            }}
            className={`w-full h-full block ${
              isSpaceHeld || tool === 'pan'
                ? 'cursor-grab active:cursor-grabbing'
                : tool === 'eraser' || isEraseHold || isPenBarrelEraseHold
                ? 'cursor-none'
                : tool === 'select'
                ? 'cursor-default'
                : 'cursor-crosshair'
            }`}
          />

          {penSettings.penHoverCursor &&
            isPenHovering &&
            penHoverScreenPos &&
            tool === 'pen' &&
            !isEraseHold &&
            !isPenBarrelEraseHold && (
              <div
                className="pointer-events-none absolute z-30 rounded-full border border-violet-600/80 shadow-xs"
                style={{
                  left: penHoverScreenPos.x,
                  top: penHoverScreenPos.y,
                  width: Math.max(8, lineWidth * currentPage.camera.zoom),
                  height: Math.max(8, lineWidth * currentPage.camera.zoom),
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: `${color}22`,
                }}
              />
            )}

          {(isEraseHold || isPenBarrelEraseHold || holdToolActive) && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-semibold shadow-md backdrop-blur-xs flex items-center gap-1.5">
              <Eraser className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {isPenBarrelEraseHold ? (
                  'Gumica aktivna (dugme na olovci)'
                ) : holdToolActive ? (
                  `Privremeni alat: ${holdToolActive} — pusti taster za pisanje`
                ) : (
                  <>
                    Gumica aktivna — pusti{' '}
                    <kbd className="px-1 py-0.5 rounded bg-white/15 font-mono">
                      {formatHoldKeyLabel(shortcutSettings.eraserHoldKey)}
                    </kbd>{' '}
                    za pisanje
                  </>
                )}
              </span>
            </div>
          )}

          <KatexOverlay
            objects={visibleObjects}
            camera={currentPage.camera}
            selectedIds={selectedIds}
            editingId={inlineEditor?.id}
          />

          {/* Shimmer overlay during Ink-to-Math recognition */}
          {convertingBounds && (() => {
            const tl = worldToScreen({ x: convertingBounds.x, y: convertingBounds.y }, currentPage.camera);
            return (
              <div
                style={{
                  position: 'absolute',
                  left: tl.x - 8,
                  top: tl.y - 8,
                  width: Math.max(80, convertingBounds.w * currentPage.camera.zoom + 16),
                  height: Math.max(40, convertingBounds.h * currentPage.camera.zoom + 16),
                  zIndex: 45,
                }}
                className="rounded-xl bg-violet-500/15 border-2 border-violet-500 animate-pulse flex items-center justify-center pointer-events-none"
              >
                <span className="px-2.5 py-1 rounded-full bg-violet-600 text-white text-xs font-semibold shadow-sm">
                  {t.recognizingFormula}
                </span>
              </div>
            );
          })()}

          {/* Inline Text / Formula Editor (Zero-Modal) */}
          {inlineEditor && (
            <InlineTextEditor
              editor={inlineEditor}
              camera={currentPage.camera}
              colors={activePalette}
              t={t}
              onValueChange={handleInlineValueChange}
              onStyleChange={handleInlineStyleChange}
              onCommit={handleCommitInlineEditor}
              onCancel={() => setInlineEditor(null)}
            />
          )}

          {/* Floating Quick-Action Pill */}
          {tool === 'select' && !inlineEditor && (
            <FloatingContextBar
              selectedObjects={selectedObjects}
              camera={currentPage.camera}
              colors={activePalette}
              t={t}
              onChangeColor={(c) => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => (set.has(o.id) ? { ...o, color: c } : o))
                );
              }}
              onChangeTextStyle={(patch) => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) =>
                    set.has(o.id) && o.type === 'text' && !o.isKatex ? { ...o, ...patch } : o
                  )
                );
                const nextLast = { ...lastTextStyle, ...patch };
                setLastTextStyle(nextLast);
                saveLastTextStyle(nextLast);
              }}
              onEditText={(obj) => {
                setInlineEditor({
                  id: obj.id,
                  x: obj.x,
                  y: obj.y,
                  isKatex: Boolean(obj.isKatex),
                  initialValue: obj.text,
                  color: obj.color,
                  fontSize: obj.fontSize,
                  fontFamily: obj.fontFamily,
                  fontWeight: obj.fontWeight,
                  fontStyle: obj.fontStyle,
                  textDecoration: obj.textDecoration,
                  textAlign: obj.textAlign,
                  backgroundColor: obj.backgroundColor,
                });
              }}
              onUpdatePointLabel={(id, label, subIndex) => {
                commitObjects(
                  currentPage.objects.map((o) =>
                    o.id === id && o.type === 'point'
                      ? { ...o, label, subIndex: subIndex?.trim() || undefined }
                      : o
                  )
                );
              }}
              onUpdateArrow={(patch) => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) =>
                    set.has(o.id) && o.type === 'segment' && o.kind === 'arrow'
                      ? { ...o, ...patch }
                      : o
                  )
                );
              }}
              onSwapArrowDirection={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) =>
                    set.has(o.id) && o.type === 'segment' && o.kind === 'arrow'
                      ? {
                          ...o,
                          x1: o.x2,
                          y1: o.y2,
                          x2: o.x1,
                          y2: o.y1,
                        }
                      : o
                  )
                );
              }}
              onChangeWidth={(w) => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => (set.has(o.id) ? { ...o, width: w } : o))
                );
              }}
              onChangeOpacity={(opacity) => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => (set.has(o.id) ? { ...o, opacity } : o))
                );
              }}
              onToggleFill={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => {
                    if (!set.has(o.id)) return o;
                    if (
                      o.type === 'rectangle' ||
                      o.type === 'circle' ||
                      o.type === 'ellipse' ||
                      o.type === 'polygon'
                    ) {
                      return { ...o, fillColor: o.fillColor ? undefined : `${o.color}22` };
                    }
                    return o;
                  })
                );
              }}
              onToggleLock={() => {
                const set = new Set(selectedIds);
                const allLocked = selectedObjects.every((o) => Boolean(o.locked));
                commitObjects(
                  currentPage.objects.map((o) =>
                    set.has(o.id) ? { ...o, locked: !allLocked } : o
                  )
                );
              }}
              onBringToFront={() => {
                const set = new Set(selectedIds);
                const rest = currentPage.objects.filter((o) => !set.has(o.id));
                const sel = currentPage.objects.filter((o) => set.has(o.id));
                commitObjects([...rest, ...sel]);
              }}
              onSendToBack={() => {
                const set = new Set(selectedIds);
                const sel = currentPage.objects.filter((o) => set.has(o.id));
                const rest = currentPage.objects.filter((o) => !set.has(o.id));
                commitObjects([...sel, ...rest]);
              }}
              onChangeKatexSize={(delta) => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) =>
                    set.has(o.id) && o.type === 'text' && o.isKatex
                      ? { ...o, fontSize: Math.max(12, Math.min(72, o.fontSize + delta)) }
                      : o
                  )
                );
              }}
              onToggleDashed={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => (set.has(o.id) ? { ...o, dashed: !o.dashed } : o))
                );
              }}
              onToggleEndpoints={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) =>
                    set.has(o.id) &&
                    (o.type === 'segment' || o.type === 'polyline' || o.type === 'polygon')
                      ? { ...o, showEndpoints: !o.showEndpoints }
                      : o
                  )
                );
              }}
              onTogglePointNames={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => {
                    if (!set.has(o.id)) return o;
                    if (o.type === 'segment') {
                      const nextShow = !o.showEndpointLabels;
                      const endpointLabels =
                        nextShow && (!o.endpointLabels || o.endpointLabels.length === 0)
                          ? allocatePointLabels(currentPage.objects, pointNamingConfig, 2)
                          : o.endpointLabels;
                      return { ...o, showEndpointLabels: nextShow, endpointLabels };
                    }
                    if (o.type === 'polyline') {
                      const nextShow = !o.showEndpointLabels;
                      const endpointLabels =
                        nextShow && (!o.endpointLabels || o.endpointLabels.length === 0)
                          ? allocatePointLabels(
                              currentPage.objects,
                              pointNamingConfig,
                              o.points.length
                            )
                          : o.endpointLabels;
                      return { ...o, showEndpointLabels: nextShow, endpointLabels };
                    }
                    if (o.type === 'polygon') {
                      const nextShow = !o.showEndpointLabels;
                      const vertexLabels =
                        nextShow && (!o.vertexLabels || o.vertexLabels.length === 0)
                          ? allocatePointLabels(
                              currentPage.objects,
                              pointNamingConfig,
                              o.points.length
                            )
                          : o.vertexLabels;
                      return { ...o, showEndpointLabels: nextShow, vertexLabels };
                    }
                    return o;
                  })
                );
              }}
              onUpdatePointNames={(entries) => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => {
                    if (!set.has(o.id)) return o;
                    if (o.type === 'segment' || o.type === 'polyline') {
                      return { ...o, showEndpointLabels: true, endpointLabels: entries };
                    }
                    if (o.type === 'polygon') {
                      return { ...o, showEndpointLabels: true, vertexLabels: entries };
                    }
                    return o;
                  })
                );
              }}
              onToggleExtendStart={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => {
                    if (!set.has(o.id)) return o;
                    if (o.type === 'segment') {
                      const ext = getSegmentExtensions(o);
                      return withSegmentExtensions(o, !ext.extendStart, ext.extendEnd);
                    }
                    if (o.type === 'polyline') {
                      return { ...o, extendStart: !o.extendStart };
                    }
                    return o;
                  })
                );
              }}
              onToggleExtendEnd={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => {
                    if (!set.has(o.id)) return o;
                    if (o.type === 'segment') {
                      const ext = getSegmentExtensions(o);
                      return withSegmentExtensions(o, ext.extendStart, !ext.extendEnd);
                    }
                    if (o.type === 'polyline') {
                      return { ...o, extendEnd: !o.extendEnd };
                    }
                    return o;
                  })
                );
              }}
              onToggleFullLine={() => {
                const set = new Set(selectedIds);
                commitObjects(
                  currentPage.objects.map((o) => {
                    if (!set.has(o.id)) return o;
                    if (o.type === 'segment') {
                      const ext = getSegmentExtensions(o);
                      const both = ext.extendStart && ext.extendEnd;
                      return withSegmentExtensions(o, !both, !both);
                    }
                    if (o.type === 'polyline') {
                      const both = Boolean(o.extendStart && o.extendEnd);
                      return { ...o, extendStart: !both, extendEnd: !both };
                    }
                    return o;
                  })
                );
              }}
              onMergeSegments={() => {
                const linear = selectedObjects.filter(
                  (o): o is SegmentObj | PolylineObj =>
                    (o.type === 'segment' && o.kind !== 'arrow') || o.type === 'polyline'
                );
                if (linear.length < 2) return;
                const merged = mergeSegments(linear, `poly-${Date.now()}`);
                if (!merged) return;
                const removeSet = new Set(linear.map((l) => l.id));
                const next = currentPage.objects.filter((o) => !removeSet.has(o.id));
                next.push(merged);
                commitObjects(next);
                setSelectedIds([merged.id]);
              }}
              onSplitSegments={() => {
                const targets = selectedObjects.filter(
                  (o): o is SegmentObj | PolylineObj =>
                    o.type === 'polyline' || (o.type === 'segment' && o.kind !== 'arrow')
                );
                if (targets.length === 0) return;
                const replaceMap = new Map<string, SegmentObj[]>();
                const newIds: string[] = [];
                targets.forEach((item, idx) => {
                  const pieces = splitLinearObject(item, `seg-${Date.now()}-${idx}`);
                  replaceMap.set(item.id, pieces);
                  pieces.forEach((p) => newIds.push(p.id));
                });
                const next = currentPage.objects.flatMap((o) => replaceMap.get(o.id) ?? [o]);
                commitObjects(next);
                setSelectedIds(newIds);
              }}
              onConvertToFormula={() => void handleConvertToFormula()}
              onRemoveImageBackground={() => {
                if (selectedObjects.length === 1 && selectedObjects[0].type === 'image') {
                  setBgRemovalImageId(selectedObjects[0].id);
                }
              }}
              onDuplicate={handleDuplicateSelected}
              onDelete={handleDeleteSelected}
            />
          )}

          {/* Radial Quick-Selection Menu (Pen button / Right-click / Shortcut) */}
          {radialMenu && (
            <RadialMenu
              x={radialMenu.x}
              y={radialMenu.y}
              activeTool={tool}
              selectMode={selectMode}
              activeColor={color}
              colors={activePalette}
              radialTools={shortcutSettings.radialTools}
              hasSelection={selectedIds.length > 0}
              hasInkSelection={selectedObjects.some((o) => o.type === 'freehand')}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              t={t}
              onSelectTool={switchTool}
              onSelectColor={setColor}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onDuplicate={handleDuplicateSelected}
              onDelete={handleDeleteSelected}
              onConvertToFormula={() => void handleConvertToFormula()}
              onOpenShortcuts={() => setShowShortcuts(true)}
              onClose={() => setRadialMenu(null)}
            />
          )}

          {/* Right-Click Context Menu */}
          {contextMenu && (
            <ContextMenu
              x={contextMenu.x}
              y={contextMenu.y}
              hasInk={selectedObjects.some((o) => o.type === 'freehand')}
              hasSingleImage={selectedObjects.length === 1 && selectedObjects[0].type === 'image'}
              canMergeSegments={
                selectedObjects.length >= 2 &&
                selectedObjects.every(
                  (o) => (o.type === 'segment' && o.kind !== 'arrow') || o.type === 'polyline'
                )
              }
              canSplitSegments={
                selectedObjects.length >= 1 &&
                selectedObjects.every(
                  (o) => o.type === 'polyline' || (o.type === 'segment' && o.kind !== 'arrow')
                )
              }
              hasSelection={selectedIds.length > 0}
              t={t}
              onMergeSegments={() => {
                const linear = selectedObjects.filter(
                  (o): o is SegmentObj | PolylineObj =>
                    (o.type === 'segment' && o.kind !== 'arrow') || o.type === 'polyline'
                );
                if (linear.length < 2) return;
                const merged = mergeSegments(linear, `poly-${Date.now()}`);
                if (!merged) return;
                const removeSet = new Set(linear.map((l) => l.id));
                const next = currentPage.objects.filter((o) => !removeSet.has(o.id));
                next.push(merged);
                commitObjects(next);
                setSelectedIds([merged.id]);
              }}
              onSplitSegments={() => {
                const targets = selectedObjects.filter(
                  (o): o is SegmentObj | PolylineObj =>
                    o.type === 'polyline' || (o.type === 'segment' && o.kind !== 'arrow')
                );
                if (targets.length === 0) return;
                const replaceMap = new Map<string, SegmentObj[]>();
                const newIds: string[] = [];
                targets.forEach((item, idx) => {
                  const pieces = splitLinearObject(item, `seg-${Date.now()}-${idx}`);
                  replaceMap.set(item.id, pieces);
                  pieces.forEach((p) => newIds.push(p.id));
                });
                const next = currentPage.objects.flatMap((o) => replaceMap.get(o.id) ?? [o]);
                commitObjects(next);
                setSelectedIds(newIds);
              }}
              onConvertToFormula={() => void handleConvertToFormula()}
              onRemoveImageBackground={() => {
                if (selectedObjects.length === 1 && selectedObjects[0].type === 'image') {
                  setBgRemovalImageId(selectedObjects[0].id);
                }
              }}
              onPaste={() => void handlePasteFromClipboardButton()}
              onDuplicate={handleDuplicateSelected}
              onBringToFront={() => {
                const set = new Set(selectedIds);
                const rest = currentPage.objects.filter((o) => !set.has(o.id));
                const sel = currentPage.objects.filter((o) => set.has(o.id));
                commitObjects([...rest, ...sel]);
              }}
              onSendToBack={() => {
                const set = new Set(selectedIds);
                const rest = currentPage.objects.filter((o) => !set.has(o.id));
                const sel = currentPage.objects.filter((o) => set.has(o.id));
                commitObjects([...sel, ...rest]);
              }}
              onDelete={handleDeleteSelected}
              onClose={() => setContextMenu(null)}
            />
          )}

          <InstrumentsOverlay
            instruments={instruments}
            setInstruments={setInstruments}
            camera={currentPage.camera}
            t={t}
            onDrawCompassArc={(cx, cy, r, sa, ea) => {
              const arcObj: BoardObject = {
                id: `arc-${Date.now()}`,
                type: 'circle',
                cx,
                cy,
                r,
                startAngle: sa,
                endAngle: ea,
                color,
                width: lineWidth,
                dashed,
              };
              commitObjects([...currentPage.objects, arcObj], t.drawArc);
            }}
            onDrawCompassCircle={(cx, cy, r) => {
              const circObj: BoardObject = {
                id: `circ-${Date.now()}`,
                type: 'circle',
                cx,
                cy,
                r,
                color,
                width: lineWidth,
                dashed,
                showRadius: showMeasure,
              };
              commitObjects([...currentPage.objects, circObj], t.drawFullCircle);
            }}
            onDrawProtractorAngle={(cx, cy, baseAngle, targetDeg) => {
              const rad = baseAngle - (targetDeg * Math.PI) / 180;
              const len = 4.5 * PX_PER_CM;
              const segObj: BoardObject = {
                id: `ang-${Date.now()}`,
                type: 'segment',
                kind: 'ray',
                x1: cx,
                y1: cy,
                x2: cx + Math.cos(rad) * len,
                y2: cy + Math.sin(rad) * len,
                color,
                width: lineWidth,
                dashed,
              };
              const txtObj: BoardObject = {
                id: `angt-${Date.now() + 1}`,
                type: 'text',
                x: cx + Math.cos(rad) * (len * 0.45),
                y: cy + Math.sin(rad) * (len * 0.45) - 12,
                text: `${targetDeg}°`,
                fontSize: 15,
                color,
                width: 1,
              };
              commitObjects([...currentPage.objects, segObj, txtObj], `${t.angle} ${targetDeg}°`);
            }}
            onTransferRadiusRequest={() => {
              const lastSeg = [...currentPage.objects]
                .reverse()
                .find((o): o is Extract<BoardObject, { type: 'segment' }> => o.type === 'segment');
              if (lastSeg) {
                const r = dist({ x: lastSeg.x1, y: lastSeg.y1 }, { x: lastSeg.x2, y: lastSeg.y2 });
                setInstruments((prev) => ({
                  ...prev,
                  compass: { ...prev.compass, radiusPx: Math.max(20, r) },
                }));
              }
            }}
          />

          {/* Live Coordinates & Zoom HUD */}
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 pointer-events-none">
            {showCoords && (
              <div className="px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-xs border border-slate-200 shadow-xs text-xs font-mono font-semibold text-slate-700">
                x: {coordX} cm | y: {coordY} cm
              </div>
            )}
          </div>

          <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-white/90 backdrop-blur-xs border border-slate-200 rounded-xl p-1 shadow-sm">
            <button
              type="button"
              onClick={() => zoomBy(0.85)}
              title={t.zoomOut}
              className="p-2 rounded-lg hover:bg-slate-100"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-bold text-slate-700">
              {Math.round(currentPage.camera.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomBy(1.15)}
              title={t.zoomIn}
              className="p-2 rounded-lg hover:bg-slate-100"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={fitToScreen}
              title={t.fitToScreen}
              className="p-2 rounded-lg hover:bg-slate-100"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>

          {presentationMode && (
            <button
              type="button"
              onClick={() => setPresentationMode(false)}
              className="fixed top-3 right-3 z-50 px-4 py-2 rounded-xl bg-slate-900/85 text-white text-xs font-semibold shadow-lg hover:bg-slate-900 transition"
            >
              {t.exitPresentation}
            </button>
          )}
        </main>

        {activeApplet && (
          <AppletContainer
            applet={activeApplet}
            mode={appletMode}
            onChangeMode={setAppletMode}
            onClose={() => setActiveAppletId(null)}
            bridge={appletBridge}
            script={script}
            t={t}
          />
        )}

        {!presentationMode && rightOpen && (
          <aside className="w-72 bg-white border-l border-slate-200 flex flex-col overflow-y-auto shrink-0 z-20 p-3 gap-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t.appletHub}
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-bold">
                Modular
              </span>
            </div>

            {APPLET_REGISTRY.map((app) => (
              <div
                key={app.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-indigo-300 transition space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">{app.title[script]}</span>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-100 text-indigo-700">
                    {app.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{app.description[script]}</p>
                <div className="flex gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAppletId(app.id);
                      setAppletMode('floating');
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition"
                  >
                    {t.openFloating}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAppletId(app.id);
                      setAppletMode('split');
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition"
                  >
                    {t.openSplit}
                  </button>
                </div>
              </div>
            ))}
          </aside>
        )}
      </div>

      {/* BOTTOM PAGES & CREATOR FOOTER */}
      {!presentationMode && (
        <footer className="h-10 px-3 bg-white border-t border-slate-200 flex items-center justify-between text-xs shrink-0 z-30">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {pages.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActivePageId(p.id);
                  setSelectedIds([]);
                  setPlaybackIndex(null);
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold transition whitespace-nowrap ${
                  p.id === currentPage.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.page} {idx + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                const np = createDefaultPage(pages.length + 1, script);
                setPages((prev) => [...prev, np]);
                setActivePageId(np.id);
              }}
              title={t.addPage}
              className="p-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {pages.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const rest = pages.filter((p) => p.id !== currentPage.id);
                  setPages(rest);
                  setActivePageId(rest[0].id);
                }}
                title={t.deletePage}
                className="p-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-slate-500">
            <span className="hidden md:inline text-[11px] text-emerald-600 font-medium">
              {t.savedLocally}
            </span>
            <span className="font-semibold text-slate-700">{t.creatorCredit}</span>
          </div>
        </footer>
      )}

      {/* PASTE TOAST */}
      {pasteToast && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-slate-900/95 text-white text-xs font-medium shadow-xl border border-slate-700/80 backdrop-blur-md">
          <span>{pasteToast.message}</span>
          {pasteToast.imageId && (
            <button
              type="button"
              onClick={() => {
                setBgRemovalImageId(pasteToast.imageId!);
                setPasteToast(null);
              }}
              className="px-2.5 py-1 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-semibold flex items-center gap-1 transition"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{t.removeBackground}</span>
            </button>
          )}
        </div>
      )}

      {/* IMAGE BACKGROUND REMOVAL MODAL */}
      {(() => {
        const targetImg = bgRemovalImageId
          ? currentPage.objects.find(
              (o): o is ImageObj => o.id === bgRemovalImageId && o.type === 'image'
            )
          : null;
        if (!targetImg) return null;
        return (
          <ImageBgRemovalModal
            image={targetImg}
            t={t}
            onApply={(newDataUrl, settings: ImageBgRemovalSettings) => {
              commitObjects(
                currentPage.objects.map((o) =>
                  o.id === targetImg.id && o.type === 'image'
                    ? {
                        ...o,
                        originalDataUrl: o.originalDataUrl ?? o.dataUrl,
                        dataUrl: newDataUrl,
                        bgRemoval: settings,
                      }
                    : o
                ),
                t.removeBackground
              );
              setBgRemovalImageId(null);
            }}
            onRestoreOriginal={() => {
              if (!targetImg.originalDataUrl) {
                setBgRemovalImageId(null);
                return;
              }
              commitObjects(
                currentPage.objects.map((o) =>
                  o.id === targetImg.id && o.type === 'image'
                    ? {
                        ...o,
                        dataUrl: o.originalDataUrl ?? o.dataUrl,
                        bgRemoval: undefined,
                      }
                    : o
                ),
                t.bgRestoreOriginal
              );
              setBgRemovalImageId(null);
            }}
            onClose={() => setBgRemovalImageId(null)}
          />
        );
      })()}

      {/* PEN & TABLET MANAGEMENT MODAL */}
      {showPenSettings && (
        <PenSettingsModal
          settings={penSettings}
          baseLineWidth={lineWidth}
          penColor={color}
          penDetected={xenxDetected}
          onChangeSettings={handleChangePenSettings}
          onClose={() => setShowPenSettings(false)}
        />
      )}

      {/* SHORTCUTS CHEAT-SHEET */}
      {showShortcuts && (
        <ShortcutsModal
          t={t}
          settings={shortcutSettings}
          onChangeSettings={handleChangeShortcutSettings}
          onClose={() => setShowShortcuts(false)}
        />
      )}

      {/* ABOUT MODAL */}
      {showAbout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-3">
            <h3 className="text-lg font-bold text-slate-900">{t.appTitle}</h3>
            <p className="text-sm text-slate-600">{t.appSubtitle}</p>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div className="font-semibold">{t.xenxPenMode}</div>
              <div>{t.xenxPenHint}</div>
            </div>
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1">
              <div className="font-bold text-slate-800">{t.creatorCredit}</div>
              <div className="text-slate-500">{t.architectCredit}</div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowAbout(false)}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
              >
                {t.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
