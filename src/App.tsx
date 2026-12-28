import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Compass,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  Grid,
  Hand,
  Image as ImageIcon,
  Layers,
  Magnet,
  Maximize,
  Minus,
  MousePointer,
  PenTool,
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
  Sparkles,
  Square,
  Triangle,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
  Trash2,
  Sigma,
  Info,
} from 'lucide-react';
import { APPLET_REGISTRY } from './applets/registry';
import { AppletContainer } from './applets/AppletContainer';
import { AppletBridge, AppletDisplayMode } from './applets/types';
import { exportBoardToJson, exportPageToPng, exportPageToSvg } from './board/exportUtils';
import {
  dist,
  hitTestObject,
  screenToWorld,
  smoothFreehandPoints,
  snapPoint,
} from './board/geometry';
import { renderBackground, renderBoardObjects, renderSnapIndicator } from './board/renderer';
import {
  BackgroundType,
  BoardObject,
  BoardPage,
  Camera,
  InstrumentsState,
  PX_PER_CM,
  SnapResult,
  StrokePoint,
  ToolType,
  Vec2,
} from './board/types';
import { formatSrNumber, ScriptType, translations } from './i18n';
import { InstrumentsOverlay } from './tools/InstrumentsOverlay';
import { KatexOverlay } from './tools/KatexOverlay';
import { TextModal } from './tools/TextModal';

const STORAGE_KEY = 'interaktivna-matematicka-tabla-v1';

const COLORS = ['#0f172a', '#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c'];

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

  // Undo / Redo stacks per session
  const [undoStack, setUndoStack] = useState<BoardObject[][]>([]);
  const [redoStack, setRedoStack] = useState<BoardObject[][]>([]);

  // Active tool & styling
  const [tool, setTool] = useState<ToolType>('pen');
  const [color, setColor] = useState<string>('#0f172a');
  const [lineWidth, setLineWidth] = useState<number>(3);
  const [eraserSize, setEraserSize] = useState<number>(18);
  const [dashed, setDashed] = useState<boolean>(false);
  const [showMeasure, setShowMeasure] = useState<boolean>(true);
  const [tickMarks, setTickMarks] = useState<0 | 1 | 2 | 3>(0);
  const [smoothing, setSmoothing] = useState<boolean>(true);

  // Snapping & Ergonomics
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [snapGrid, setSnapGrid] = useState<boolean>(true);
  const [snapNodes, setSnapNodes] = useState<boolean>(true);
  const [palmRejection, setPalmRejection] = useState<boolean>(false);
  const [xenxDetected, setXenxDetected] = useState<boolean>(false);
  const [showCoords, setShowCoords] = useState<boolean>(true);
  const [presentationMode, setPresentationMode] = useState<boolean>(false);
  const [leftOpen, setLeftOpen] = useState<boolean>(true);
  const [rightOpen, setRightOpen] = useState<boolean>(false);

  // Instruments
  const [instruments, setInstruments] = useState<InstrumentsState>(DEFAULT_INSTRUMENTS);

  // Selection & Drawing temp state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverWorld, setHoverWorld] = useState<Vec2>({ x: 0, y: 0 });
  const [currentSnap, setCurrentSnap] = useState<SnapResult>({ point: { x: 0, y: 0 }, kind: 'none' });
  const [draftObject, setDraftObject] = useState<BoardObject | null>(null);
  const [polygonPts, setPolygonPts] = useState<Vec2[]>([]);
  const [textModal, setTextModal] = useState<{ x: number; y: number; isKatex: boolean } | null>(null);
  const [showAbout, setShowAbout] = useState<boolean>(false);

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
  const freehandPointsRef = useRef<StrokePoint[]>([]);
  const isDrawingRef = useRef<boolean>(false);
  const pointCounterRef = useRef<number>(0);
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

  // Keyboard shortcuts (Space for pan, Delete for selected, Ctrl+Z/Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (textModal) return;
      if (e.code === 'Space' && !e.repeat) {
        isSpaceDownRef.current = true;
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId && document.activeElement?.tagName !== 'INPUT') {
          handleDeleteSelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') isSpaceDownRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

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
      setUndoStack((prev) => [...prev.slice(-39), currentPage.objects]);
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

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, currentPage.objects]);
    setUndoStack((u) => u.slice(0, -1));
    updateCurrentPage((p) => ({ ...p, objects: prev }));
    setSelectedId(null);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, currentPage.objects]);
    setRedoStack((r) => r.slice(0, -1));
    updateCurrentPage((p) => ({ ...p, objects: next }));
    setSelectedId(null);
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    commitObjects(currentPage.objects.filter((o) => o.id !== selectedId));
    setSelectedId(null);
  };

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
    renderBoardObjects(ctx, visibleObjects, currentPage.camera, selectedId, drawCanvas);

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
      ctx.restore();
    }

    renderSnapIndicator(ctx, currentSnap, currentPage.camera);
    ctx.restore();
  }, [
    canvasSize,
    currentPage.camera,
    currentPage.background,
    visibleObjects,
    selectedId,
    polygonPts,
    color,
    lineWidth,
    currentSnap,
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

  const eraseAt = (worldPt: Vec2) => {
    const tol = eraserSize / currentPage.camera.zoom;
    const remaining = currentPage.objects.filter((o) => !hitTestObject(worldPt, o, tol));
    if (remaining.length !== currentPage.objects.length) {
      commitObjects(remaining);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Xenx-Tech / Stylus detection & Palm Rejection
    if (e.pointerType === 'pen') {
      if (!xenxDetected) setXenxDetected(true);
    } else if (palmRejection && e.pointerType === 'touch') {
      return;
    }

    const sp = getScreenPoint(e);

    // Middle mouse, Space+drag, or Pan tool, or Pen barrel button (buttons === 2)
    if (
      e.button === 1 ||
      isSpaceDownRef.current ||
      tool === 'pan' ||
      (e.pointerType === 'pen' && e.buttons === 2)
    ) {
      isPanningRef.current = { startScreen: sp, startCam: currentPage.camera };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const rawWorld = screenToWorld(sp, currentPage.camera);

    // Stylus eraser end (buttons === 32 or button === 5)
    if ((e.pointerType === 'pen' && (e.buttons & 32 || e.button === 5)) || tool === 'eraser') {
      isDrawingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      eraseAt(rawWorld);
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

    if (tool === 'select') {
      const tol = 10 / currentPage.camera.zoom;
      const found = [...currentPage.objects].reverse().find((o) => hitTestObject(rawWorld, o, tol));
      setSelectedId(found ? found.id : null);
      return;
    }

    if (tool === 'point') {
      const letter = String.fromCharCode(65 + (pointCounterRef.current % 26));
      pointCounterRef.current += 1;
      const obj: BoardObject = {
        id: `pt-${Date.now()}`,
        type: 'point',
        x: pt.x,
        y: pt.y,
        label: letter,
        color,
        width: lineWidth,
      };
      commitObjects([...currentPage.objects, obj], `${t.point} ${letter}`);
      return;
    }

    if (tool === 'text' || tool === 'katex') {
      setTextModal({ x: pt.x, y: pt.y, isKatex: tool === 'katex' });
      return;
    }

    if (tool === 'polygon') {
      if (polygonPts.length >= 3 && dist(pt, polygonPts[0]) < 15 / currentPage.camera.zoom) {
        const poly: BoardObject = {
          id: `poly-${Date.now()}`,
          type: 'polygon',
          points: polygonPts,
          color,
          width: lineWidth,
          dashed,
        };
        commitObjects([...currentPage.objects, poly], t.polygon);
        setPolygonPts([]);
      } else {
        setPolygonPts((prev) => [...prev, pt]);
      }
      return;
    }

    isDrawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'pen') {
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : undefined;
      freehandPointsRef.current = [{ x: pt.x, y: pt.y, pressure }];
      setDraftObject({
        id: 'draft',
        type: 'freehand',
        points: freehandPointsRef.current,
        color,
        width: lineWidth,
        dashed,
        isPenPressure: e.pointerType === 'pen',
      });
    } else if (tool === 'segment' || tool === 'ray' || tool === 'line' || tool === 'arrow') {
      setDraftObject({
        id: 'draft',
        type: 'segment',
        kind: tool,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        color,
        width: lineWidth,
        dashed,
        showLength: showMeasure && tool === 'segment',
        tickMarks,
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
        showRadius: showMeasure,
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
    if (e.pointerType === 'pen' && !xenxDetected) setXenxDetected(true);
    if (palmRejection && e.pointerType === 'touch') return;

    const sp = getScreenPoint(e);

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

    const snap = snapPoint(rawWorld, currentPage.objects, instruments, {
      enabled: snapEnabled,
      snapGrid,
      snapNodes,
      background: currentPage.background,
      zoom: currentPage.camera.zoom,
    });
    setCurrentSnap(snap);

    if (!isDrawingRef.current) return;

    if ((e.pointerType === 'pen' && (e.buttons & 32)) || tool === 'eraser') {
      eraseAt(rawWorld);
      return;
    }

    const pt = snap.point;

    if (tool === 'pen' && draftObject?.type === 'freehand') {
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : undefined;
      freehandPointsRef.current = [...freehandPointsRef.current, { x: pt.x, y: pt.y, pressure }];
      setDraftObject({
        ...draftObject,
        points: freehandPointsRef.current,
      });
    } else if (draftObject?.type === 'segment') {
      let x2 = pt.x;
      let y2 = pt.y;
      // Lock length if ruler is visible and lockedLengthCm is set
      if (instruments.ruler.visible && instruments.ruler.lockedLengthCm) {
        const targetPx = instruments.ruler.lockedLengthCm * PX_PER_CM;
        const ang = Math.atan2(y2 - draftObject.y1, x2 - draftObject.x1);
        x2 = draftObject.x1 + Math.cos(ang) * targetPx;
        y2 = draftObject.y1 + Math.sin(ang) * targetPx;
      }
      setDraftObject({ ...draftObject, x2, y2 });
    } else if (draftObject?.type === 'circle') {
      setDraftObject({
        ...draftObject,
        r: Math.max(4, dist({ x: draftObject.cx, y: draftObject.cy }, pt)),
      });
    } else if (draftObject?.type === 'dimension') {
      setDraftObject({ ...draftObject, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPanningRef.current) {
      isPanningRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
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

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const sp = getScreenPoint(e as unknown as React.PointerEvent);
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.max(0.25, Math.min(4, currentPage.camera.zoom * factor));
    const worldBefore = screenToWorld(sp, currentPage.camera);
    const newX = sp.x - worldBefore.x * newZoom;
    const newY = sp.y - worldBefore.y * newZoom;
    updateCurrentPage((p) => ({
      ...p,
      camera: { x: newX, y: newY, zoom: newZoom },
    }));
  };

  const zoomBy = (factor: number) => {
    const cx = canvasSize.width / 2;
    const cy = canvasSize.height / 2;
    const newZoom = Math.max(0.25, Math.min(4, currentPage.camera.zoom * factor));
    const worldCenter = screenToWorld({ x: cx, y: cy }, currentPage.camera);
    updateCurrentPage((p) => ({
      ...p,
      camera: {
        x: cx - worldCenter.x * newZoom,
        y: cy - worldCenter.y * newZoom,
        zoom: newZoom,
      },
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
      const obj: BoardObject = {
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
      const obj: BoardObject = {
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
    { id: 'select', label: t.select, icon: <MousePointer className="w-5 h-5" /> },
    { id: 'pan', label: t.pan, icon: <Hand className="w-5 h-5" /> },
    { id: 'pen', label: t.pen, icon: <PenTool className="w-5 h-5" /> },
    { id: 'eraser', label: t.eraser, icon: <Eraser className="w-5 h-5" /> },
    { id: 'point', label: t.point, icon: <Circle className="w-3.5 h-3.5 fill-current" /> },
    { id: 'segment', label: t.segment, icon: <Minus className="w-5 h-5" /> },
    { id: 'ray', label: t.ray, icon: <ArrowRight className="w-5 h-5" /> },
    { id: 'line', label: t.line, icon: <Minus className="w-5 h-5 -rotate-45" /> },
    { id: 'arrow', label: t.arrow, icon: <ArrowRight className="w-5 h-5 -rotate-45" /> },
    { id: 'circle', label: t.circle, icon: <Circle className="w-5 h-5" /> },
    { id: 'polygon', label: t.polygon, icon: <Square className="w-5 h-5" /> },
    { id: 'dimension', label: t.dimension, icon: <Ruler className="w-5 h-5" /> },
    { id: 'text', label: t.text, icon: <Type className="w-5 h-5" /> },
    { id: 'katex', label: t.katex, icon: <Sigma className="w-5 h-5" /> },
  ];

  const coordX = formatSrNumber(hoverWorld.x / PX_PER_CM, 1);
  const coordY = formatSrNumber(-hoverWorld.y / PX_PER_CM, 1);

  return (
    <div className="flex flex-col w-screen h-screen bg-slate-100 text-slate-900 overflow-hidden">
      {/* TOP BAR (hidden in presentation mode) */}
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
              <span
                title={t.xenxPenHint}
                className="ml-2 px-2.5 py-1 rounded-full bg-violet-100 text-violet-800 text-[11px] font-semibold flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {t.xenxPenMode}
              </span>
            )}
          </div>

          {/* Undo / Redo / Clear / Export */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title={t.undo}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center transition"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title={t.redo}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center transition"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            {selectedId && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                title={t.deleteSelected}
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
                }
              }}
              title={t.clearBoard}
              className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-rose-100 hover:text-rose-700 flex items-center gap-1.5 text-xs font-semibold transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden md:inline">{t.clearBoard}</span>
            </button>

            <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

            {/* Background selector */}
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

            {/* Export buttons */}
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

            {/* Cyrillic / Latin toggle */}
            <button
              type="button"
              onClick={() => setScript((s) => (s === 'cyrl' ? 'latn' : 'cyrl'))}
              className="min-h-[40px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
            >
              {script === 'cyrl' ? 'ЋИР / LAT' : 'LAT / ĆIR'}
            </button>

            {/* Presentation mode */}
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
        {/* LEFT SIDEBAR: TOOLS & INSTRUMENTS */}
        {!presentationMode && leftOpen && (
          <aside className="w-64 bg-white border-r border-slate-200 flex flex-col overflow-y-auto shrink-0 z-20 p-3 gap-4">
            {/* Tools Grid */}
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
                      setTool(tb.id);
                      setPolygonPts([]);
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
            </div>

            {/* Colors & Stroke */}
            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t.color} & {t.thickness}
              </div>
              <div className="flex items-center gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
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
                  onClick={() => setShowMeasure((m) => !m)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    showMeasure ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.showMeasure}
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
                  onChange={(e) => setPalmRejection(e.target.checked)}
                  className="accent-violet-600 w-4 h-4"
                />
              </label>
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
            onWheel={handleWheel}
            onContextMenu={(e) => e.preventDefault()}
            className={`w-full h-full block ${
              tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
            }`}
          />

          <KatexOverlay
            objects={visibleObjects}
            camera={currentPage.camera}
            selectedId={selectedId}
          />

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

          {/* Presentation Exit Pill */}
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

        {/* SPLIT / FLOATING / EMBED APPLET */}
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

        {/* RIGHT SIDEBAR: APPLET HUB */}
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
                  setSelectedId(null);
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

      {/* TEXT / KATEX MODAL */}
      {textModal && (
        <TextModal
          isKatex={textModal.isKatex}
          t={t}
          onCancel={() => setTextModal(null)}
          onConfirm={(val) => {
            const obj: BoardObject = {
              id: `txt-${Date.now()}`,
              type: 'text',
              x: textModal.x,
              y: textModal.y,
              text: val,
              fontSize: textModal.isKatex ? 20 : 18,
              isKatex: textModal.isKatex,
              color,
              width: 1,
            };
            commitObjects([...currentPage.objects, obj], textModal.isKatex ? t.katex : t.text);
            setTextModal(null);
          }}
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
