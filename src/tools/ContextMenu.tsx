import React from 'react';
import { ArrowDownToLine, ArrowUpToLine, ClipboardPaste, Copy, Link2, Scissors, Sigma, Trash2, Wand2 } from 'lucide-react';
import { Translations } from '../i18n';

interface ContextMenuProps {
  x: number;
  y: number;
  hasInk: boolean;
  hasSingleImage?: boolean;
  canMergeSegments?: boolean;
  canSplitSegments?: boolean;
  hasSelection: boolean;
  t: Translations;
  onConvertToFormula: () => void;
  onRemoveImageBackground?: () => void;
  onMergeSegments?: () => void;
  onSplitSegments?: () => void;
  onPaste?: () => void;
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
  hasSingleImage,
  canMergeSegments,
  canSplitSegments,
  hasSelection,
  t,
  onConvertToFormula,
  onRemoveImageBackground,
  onMergeSegments,
  onSplitSegments,
  onPaste,
  onDuplicate,
  onBringToFront,
  onSendToBack,
  onDelete,
  onClose,
}) => {
  if (!hasSelection && !onPaste) return null;

  return (
    <div
      style={{ position: 'fixed', left: x, top: y, zIndex: 60 }}
      onPointerDown={(e) => e.stopPropagation()}
      className="bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 w-56 text-xs font-medium text-slate-700"
    >
      {!hasSelection && onPaste && (
        <button
          type="button"
          onClick={() => {
            onPaste();
            onClose();
          }}
          className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-100 text-left font-semibold text-slate-700"
        >
          <ClipboardPaste className="w-4 h-4 text-blue-600" />
          <span>{t.pasteFromClipboard}</span>
        </button>
      )}
      {hasSelection && (
        <>
          {hasSingleImage && onRemoveImageBackground && (
            <button
              type="button"
              onClick={() => {
                onRemoveImageBackground();
                onClose();
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-blue-50 text-blue-700 font-semibold text-left"
            >
              <Wand2 className="w-4 h-4" />
              <span>{t.removeBackground}</span>
            </button>
          )}
          {canMergeSegments && onMergeSegments && (
            <button
              type="button"
              onClick={() => {
                onMergeSegments();
                onClose();
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-blue-50 text-blue-700 font-semibold text-left"
            >
              <Link2 className="w-4 h-4" />
              <span>{t.mergeSegments}</span>
            </button>
          )}
          {canSplitSegments && onSplitSegments && (
            <button
              type="button"
              onClick={() => {
                onSplitSegments();
                onClose();
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-amber-50 text-amber-800 font-semibold text-left"
            >
              <Scissors className="w-4 h-4" />
              <span>{t.splitSegments}</span>
            </button>
          )}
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
        </>
      )}
    </div>
  );
};
