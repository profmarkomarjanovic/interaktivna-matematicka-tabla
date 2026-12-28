import React from 'react';
import { ArrowDownToLine, ArrowUpToLine, Copy, Sigma, Trash2 } from 'lucide-react';
import { Translations } from '../i18n';

interface ContextMenuProps {
  x: number;
  y: number;
  hasInk: boolean;
  hasSelection: boolean;
  t: Translations;
  onConvertToFormula: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  hasInk,
  hasSelection,
  t,
  onConvertToFormula,
  onDuplicate,
  onBringToFront,
  onSendToBack,
  onDelete,
  onClose,
}) => {
  if (!hasSelection) return null;

  return (
    <div
      style={{ position: 'fixed', left: x, top: y, zIndex: 60 }}
      onPointerDown={(e) => e.stopPropagation()}
      className="bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 w-52 text-xs font-medium text-slate-700"
    >
      {hasInk && (
        <button
          type="button"
          onClick={() => {
            onConvertToFormula();
            onClose();
          }}
          className="w-full px-3 py-2 flex items-center gap-2 hover:bg-violet-50 text-violet-700 font-semibold text-left"
        >
          <Sigma className="w-4 h-4" />
          <span>{t.convertToFormula}</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          onDuplicate();
          onClose();
        }}
        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-100 text-left"
      >
        <Copy className="w-4 h-4" />
        <span>{t.duplicate} (Ctrl+D)</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onBringToFront();
          onClose();
        }}
        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-100 text-left"
      >
        <ArrowUpToLine className="w-4 h-4" />
        <span>{t.bringToFront}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onSendToBack();
          onClose();
        }}
        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-100 text-left"
      >
        <ArrowDownToLine className="w-4 h-4" />
        <span>{t.sendToBack}</span>
      </button>
      <div className="my-1 border-t border-slate-100" />
      <button
        type="button"
        onClick={() => {
          onDelete();
          onClose();
        }}
        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-rose-50 text-rose-600 text-left"
      >
        <Trash2 className="w-4 h-4" />
        <span>{t.deleteSelected} (Del)</span>
      </button>
    </div>
  );
};
