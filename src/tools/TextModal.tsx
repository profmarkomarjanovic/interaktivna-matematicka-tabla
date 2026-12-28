import React, { useState } from 'react';
import katex from 'katex';
import { Translations } from '../i18n';

interface TextModalProps {
  isKatex: boolean;
  t: Translations;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}

const MATH_SHORTCUTS = [
  { label: '·', insert: ' \\cdot ' },
  { label: ':', insert: ' : ' },
  { label: 'a/b', insert: '\\frac{a}{b}' },
  { label: '√', insert: '\\sqrt{x}' },
  { label: 'x²', insert: 'x^2' },
  { label: 'π', insert: '\\pi' },
  { label: '∠', insert: '\\angle ABC = 60^\\circ' },
  { label: '△', insert: '\\triangle ABC' },
  { label: '⊥', insert: '\\perp' },
  { label: '∥', insert: '\\parallel' },
];

export const TextModal: React.FC<TextModalProps> = ({ isKatex, t, onConfirm, onCancel }) => {
  const [value, setValue] = useState(isKatex ? 'P = a \\cdot b' : '');

  let previewHtml = '';
  if (isKatex && value.trim()) {
    try {
      previewHtml = katex.renderToString(value, { throwOnError: false });
    } catch {
      previewHtml = value;
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5">
        <h3 className="text-base font-bold text-slate-800 mb-2">
          {isKatex ? t.enterLatex : t.enterText}
        </h3>
        {isKatex && (
          <p className="text-xs text-slate-500 mb-3">{t.latexHint}</p>
        )}

        {isKatex && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {MATH_SHORTCUTS.map((sc) => (
              <button
                key={sc.label}
                type="button"
                onClick={() => setValue((prev) => prev + sc.insert)}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 transition"
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}

        <input
          type="text"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && value.trim()) onConfirm(value.trim());
            if (e.key === 'Escape') onCancel();
          }}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm mb-3"
          placeholder={isKatex ? 'npr. c^2 = a^2 + b^2' : '...'}
        />

        {isKatex && previewHtml && (
          <div className="p-3 mb-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-lg overflow-x-auto">
            <span dangerouslySetInnerHTML={{ __html: previewHtml }} />
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={!value.trim()}
            onClick={() => value.trim() && onConfirm(value.trim())}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
          >
            {t.confirm}
          </button>
        </div>
      </div>
    </div>
  );
};
