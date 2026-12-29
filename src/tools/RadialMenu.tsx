import React, { useEffect } from 'react';
import {
  ArrowUpRight,
  Circle,
  Copy,
  Eraser,
  Hand,
  MousePointer2,
  Pen,
  Redo2,
  Sigma,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { ToolType } from '../board/types';
import { Translations } from '../i18n';
import { SegmentIcon } from './SegmentIcon';

interface RadialMenuProps {
  x: number;
  y: number;
  activeTool: ToolType;
  activeColor: string;
  colors: string[];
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

interface RadialToolItem {
  tool: ToolType;
  label: string;
  icon: React.ReactNode;
}

export const RadialMenu: React.FC<RadialMenuProps> = ({
  x,
  y,
  activeTool,
  activeColor,
  colors,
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

  const items: RadialToolItem[] = [
    { tool: 'select', label: t.select.split(' ')[0], icon: <MousePointer2 className="w-4 h-4" /> },
    { tool: 'pen', label: t.pen.split(' ')[0], icon: <Pen className="w-4 h-4" /> },
    { tool: 'eraser', label: t.eraser.split(' ')[0], icon: <Eraser className="w-4 h-4" /> },
    { tool: 'segment', label: t.segment.split(' ')[0], icon: <SegmentIcon className="w-4 h-4" /> },
    { tool: 'arrow', label: t.arrow.split(' ')[0], icon: <ArrowUpRight className="w-4 h-4" /> },
    { tool: 'rectangle', label: t.rectangle.split(' ')[0], icon: <Square className="w-4 h-4" /> },
    { tool: 'circle', label: t.circle.split(' ')[0], icon: <Circle className="w-4 h-4" /> },
    { tool: 'text', label: t.text.split(' ')[0], icon: <Type className="w-4 h-4" /> },
    { tool: 'katex', label: 'Σ', icon: <Sigma className="w-4 h-4" /> },
    { tool: 'pan', label: t.pan.split(' ')[0], icon: <Hand className="w-4 h-4" /> },
  ];

  const radius = 104;
  const pad = radius + 48;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cx = Math.max(pad, Math.min(vw - pad, x));
  const cy = Math.max(pad, Math.min(vh - pad - 36, y));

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
            width: radius * 2 + 56,
            height: radius * 2 + 56,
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

        {/* Radial Tool Buttons */}
        {items.map((item, idx) => {
          const angle = (idx / items.length) * Math.PI * 2 - Math.PI / 2;
          const ix = Math.cos(angle) * radius;
          const iy = Math.sin(angle) * radius;
          const isActive = activeTool === item.tool;

          return (
            <button
              key={item.tool}
              type="button"
              title={item.label}
              onClick={() => {
                onSelectTool(item.tool);
                onClose();
              }}
              style={{
                left: ix,
                top: iy,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute w-11 h-11 rounded-full flex flex-col items-center justify-center gap-0.5 border shadow-md transition-transform hover:scale-110 active:scale-95 ${
                isActive
                  ? 'bg-blue-600 text-white border-blue-700 ring-2 ring-blue-300'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              {item.icon}
              <span className="text-[9px] font-semibold leading-none max-w-[38px] truncate">
                {item.label}
              </span>
            </button>
          );
        })}

        {/* Quick Color Strip + Shortcut Settings link below ring */}
        <div
          style={{
            left: 0,
            top: radius + 44,
            transform: 'translate(-50%, 0)',
          }}
          className="absolute flex items-center gap-1.5 bg-white/95 backdrop-blur-md border border-slate-200 rounded-full px-2.5 py-1.5 shadow-lg"
        >
          {colors.slice(0, 6).map((c) => (
            <button
              key={c}
              type="button"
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
            title={t.shortcutsTitle}
            className="px-2 py-0.5 rounded-full text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition whitespace-nowrap"
          >
            ⚙ {t.shortcutsTitle.split(' ')[0]}
          </button>
        </div>
      </div>
    </div>
  );
};
