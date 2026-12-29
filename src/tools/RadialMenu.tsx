import React, { useEffect } from 'react';
import {
  Copy,
  Redo2,
  Settings,
  Sigma,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { DEFAULT_RADIAL_TOOLS } from '../board/shortcuts';
import { ToolType } from '../board/types';
import { Translations } from '../i18n';
import { ToolIcon } from './ToolIcons';

interface RadialMenuProps {
  x: number;
  y: number;
  activeTool: ToolType;
  selectMode?: 'lasso' | 'rect';
  activeColor: string;
  colors: string[];
  radialTools?: ToolType[];
  hasSelection: boolean;
  hasInkSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  t: Translations;
  onSelectTool: (tool: ToolType) => void;
  onSelectColor: (color: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onConvertToFormula: () => void;
  onOpenShortcuts: () => void;
  onClose: () => void;
}

const TOOL_TITLES: Record<ToolType, string> = {
  select: 'Izbor / Laso',
  pan: 'Ruka / Pomeranje',
  pen: 'Olovka',
  highlighter: 'Marker (Highlighter)',
  laser: 'Laserski pokazivač',
  eraser: 'Gumica',
  point: 'Tačka',
  segment: 'Duž / Prava',
  arrow: 'Vektor / Strelica',
  angle: 'Ugao',
  circle: 'Kružnica',
  ellipse: 'Elipsa',
  rectangle: 'Pravougaonik',
  polygon: 'Mnogougao',
  dimension: 'Kota / Dimenzija',
  text: 'Tekst',
  katex: 'Formula (Σ)',
};

export const RadialMenu: React.FC<RadialMenuProps> = ({
  x,
  y,
  activeTool,
  selectMode = 'lasso',
  activeColor,
  colors,
  radialTools,
  hasSelection,
  hasInkSelection,
  canUndo,
  canRedo,
  t,
  onSelectTool,
  onSelectColor,
  onUndo,
  onRedo,
  onDuplicate,
  onDelete,
  onConvertToFormula,
  onOpenShortcuts,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const tools = radialTools && radialTools.length > 0 ? radialTools : DEFAULT_RADIAL_TOOLS;
  const radius = tools.length > 12 ? 124 : tools.length > 9 ? 110 : 96;
  const pad = radius + 48;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cx = Math.max(pad, Math.min(vw - pad, x));
  const cy = Math.max(pad, Math.min(vh - pad - 42, y));

  return (
    <div
      className="fixed inset-0 z-50"
      onPointerDown={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        style={{ position: 'fixed', left: cx, top: cy }}
        onPointerDown={(e) => e.stopPropagation()}
        className="select-none"
      >
        {/* Subtle radial ring backdrop */}
        <div
          style={{
            width: radius * 2 + 54,
            height: radius * 2 + 54,
            transform: 'translate(-50%, -50%)',
          }}
          className="rounded-full bg-white/85 backdrop-blur-md border border-slate-200/90 shadow-2xl pointer-events-auto"
        />

        {/* Center Hub */}
        <div
          style={{ transform: 'translate(-50%, -50%)' }}
          className="absolute left-0 top-0 flex flex-col items-center gap-1.5"
        >
          {hasSelection ? (
            <div className="flex items-center gap-1 bg-slate-100/95 border border-slate-200 rounded-full p-1 shadow-md">
              {hasInkSelection && (
                <button
                  type="button"
                  title={t.convertToFormula}
                  onClick={() => {
                    onConvertToFormula();
                    onClose();
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center bg-violet-600 text-white hover:bg-violet-700 transition"
                >
                  <Sigma className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                title={t.duplicate}
                onClick={() => {
                  onDuplicate();
                  onClose();
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white text-slate-700 transition"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                title={t.deleteSelected}
                onClick={() => {
                  onDelete();
                  onClose();
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-100 text-rose-600 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                title={t.cancel}
                onClick={onClose}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-slate-200 text-slate-500 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 bg-slate-100/95 border border-slate-200 rounded-full p-1 shadow-md">
              <button
                type="button"
                disabled={!canUndo}
                title={t.undo}
                onClick={() => {
                  onUndo();
                  onClose();
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white text-slate-700 disabled:opacity-35 transition"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                title={t.cancel}
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white text-slate-600 hover:bg-slate-200 shadow-xs transition"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                title={t.redo}
                onClick={() => {
                  onRedo();
                  onClose();
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white text-slate-700 disabled:opacity-35 transition"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Icons-only Radial Tool Buttons */}
        {tools.map((tool, idx) => {
          const angle = (idx / tools.length) * Math.PI * 2 - Math.PI / 2;
          const ix = Math.cos(angle) * radius;
          const iy = Math.sin(angle) * radius;
          const isActive = activeTool === tool;

          return (
            <button
              key={tool}
              type="button"
              title={TOOL_TITLES[tool] ?? tool}
              aria-label={TOOL_TITLES[tool] ?? tool}
              onClick={() => {
                onSelectTool(tool);
                onClose();
              }}
              style={{
                left: ix,
                top: iy,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute w-10 h-10 rounded-full flex items-center justify-center border shadow-md transition-transform hover:scale-112 active:scale-95 ${
                isActive
                  ? 'bg-blue-600 text-white border-blue-700 ring-2 ring-blue-300'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              <ToolIcon tool={tool} selectMode={selectMode} className="w-4.5 h-4.5" />
            </button>
          );
        })}

        {/* Quick Color Strip + Customize Ring Icon */}
        <div
          style={{
            left: 0,
            top: radius + 42,
            transform: 'translate(-50%, 0)',
          }}
          className="absolute flex items-center gap-1.5 bg-white/95 backdrop-blur-md border border-slate-200 rounded-full px-2.5 py-1.5 shadow-lg"
        >
          {colors.slice(0, 6).map((c, idx) => (
            <button
              key={`${c}-${idx}`}
              type="button"
              title={`Boja ${idx + 1}`}
              onClick={() => {
                onSelectColor(c);
                onClose();
              }}
              style={{ backgroundColor: c }}
              className={`w-5 h-5 rounded-full border transition-transform hover:scale-115 ${
                activeColor === c ? 'ring-2 ring-blue-500 ring-offset-1 border-white' : 'border-slate-300'
              }`}
            />
          ))}
          <div className="w-px h-4 bg-slate-200 mx-0.5" />
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShortcuts();
            }}
            title="Prilagodi kružni meni, boje i prečice"
            aria-label="Prilagodi kružni meni, boje i prečice"
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 transition"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
