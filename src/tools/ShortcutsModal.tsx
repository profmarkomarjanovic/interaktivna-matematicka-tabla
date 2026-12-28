import React from 'react';
import { X } from 'lucide-react';
import { Translations } from '../i18n';

interface ShortcutsModalProps {
  t: Translations;
  onClose: () => void;
}

const SHORTCUT_ITEMS = [
  ['Alt + V / Esc', 'Избор (Select)'],
  ['Alt + H / Space', 'Рука / Померање'],
  ['Alt + P', 'Оловка'],
  ['Alt + E', 'Гумица'],
  ['Alt + D', 'Тачка'],
  ['Alt + L', 'Дуж'],
  ['Alt + A', 'Вектор / Стрелица'],
  ['Alt + R', 'Правоугаоник'],
  ['Alt + C', 'Кружница'],
  ['Alt + G', 'Многоугао'],
  ['Alt + T', 'Текст'],
  ['Alt + M / Ctrl+Shift+M', 'Формула Σ / Ink-to-Math'],
  ['Alt + K', 'Лењир'],
  ['Ctrl + Z / Y', 'Опозови / Понови'],
  ['Ctrl + D', 'Дуплирај'],
  ['Ctrl + A', 'Изабери све'],
  ['Ctrl + 1..5', 'Брза промена боје'],
  ['Ctrl + [ / ]', 'Дебљина линије'],
  ['?', 'Прикажи / сакриј пречице'],
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ t, onClose }) => {
  return (
    <div
      className="fixed bottom-14 right-4 z-50 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-2xl p-4 w-80"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
          {t.shortcutsTitle}
        </h4>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="space-y-1 max-h-72 overflow-y-auto text-xs">
        {SHORTCUT_ITEMS.map(([key, desc]) => (
          <div key={key} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
            <span className="text-slate-600">{desc}</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold text-slate-800">
              {key}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
};
