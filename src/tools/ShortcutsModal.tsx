import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_SHORTCUT_SETTINGS,
  formatHoldKeyLabel,
  formatKeyEventToCombo,
  normalizeHoldKeyFromEvent,
  PenButtonAction,
  ShortcutActionId,
  ShortcutSettings,
} from '../board/shortcuts';
import { Translations } from '../i18n';

interface ShortcutsModalProps {
  t: Translations;
  settings: ShortcutSettings;
  onChangeSettings: (next: ShortcutSettings) => void;
  onClose: () => void;
}

const EDITABLE_ACTIONS: Array<{ id: ShortcutActionId; label: string }> = [
  { id: 'radial-menu', label: 'Kružni meni (Brza selekcija)' },
  { id: 'tool:select', label: 'Izbor (Select)' },
  { id: 'tool:pan', label: 'Ruka / Pomeranje' },
  { id: 'tool:pen', label: 'Olovka' },
  { id: 'tool:eraser', label: 'Gumica' },
  { id: 'tool:point', label: 'Tačka' },
  { id: 'tool:segment', label: 'Duž' },
  { id: 'tool:arrow', label: 'Vektor / Strelica' },
  { id: 'tool:rectangle', label: 'Pravougaonik' },
  { id: 'tool:circle', label: 'Kružnica' },
  { id: 'tool:polygon', label: 'Многоугао / Mnogougao' },
  { id: 'tool:text', label: 'Tekst' },
  { id: 'math-convert-or-open', label: 'Formula Σ / Ink-to-Math' },
  { id: 'toggle-ruler', label: 'Lenjir' },
];

const STATIC_SHORTCUTS: Array<[string, string]> = [
  ['Ctrl + Z / Y', 'Opozovi / Ponovi'],
  ['Ctrl + D', 'Dupliraj'],
  ['Ctrl + A', 'Izaberi sve'],
  ['Ctrl + 1..5', 'Brza promena boje'],
  ['Ctrl + [ / ]', 'Debljina linije'],
  ['?', 'Prikaži / sakrij prečice'],
];

const PEN_ACTION_OPTIONS: Array<{ value: PenButtonAction; label: string }> = [
  { value: 'radial-empty', label: 'Kružni meni (prazno)' },
  { value: 'radial-always', label: 'Uvek kružni meni' },
  { value: 'pan', label: 'Pomeranje (Pan)' },
  { value: 'eraser', label: 'Gumica (drži)' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  t,
  settings,
  onChangeSettings,
  onClose,
}) => {
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [recordingHoldKey, setRecordingHoldKey] = useState<boolean>(false);

  useEffect(() => {
    if (!recordingId) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        return;
      }
      const combo = formatKeyEventToCombo(e);
      if (!combo) return;
      onChangeSettings({
        ...settings,
        bindings: {
          ...settings.bindings,
          [recordingId]: combo,
        },
      });
      setRecordingId(null);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [recordingId, settings, onChangeSettings]);

  useEffect(() => {
    if (!recordingHoldKey) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingHoldKey(false);
        return;
      }
      const normalized = normalizeHoldKeyFromEvent(e);
      if (!normalized) return;
      onChangeSettings({
        ...settings,
        eraserHoldKey: normalized,
      });
      setRecordingHoldKey(false);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [recordingHoldKey, settings, onChangeSettings]);

  return (
    <div
      className="fixed bottom-14 right-4 z-50 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-2xl p-4 w-96 max-w-[94vw]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
          {t.shortcutsTitle}
        </h4>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Resetuj podrazumevano"
            onClick={() => {
              setRecordingId(null);
              setRecordingHoldKey(false);
              onChangeSettings({
                bindings: { ...DEFAULT_SHORTCUT_SETTINGS.bindings },
                penButtonAction: DEFAULT_SHORTCUT_SETTINGS.penButtonAction,
                eraserHoldKey: DEFAULT_SHORTCUT_SETTINGS.eraserHoldKey,
              });
            }}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center gap-1 text-[11px] font-medium"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pen / Right-click behavior */}
      <div className="mb-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
        <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
          Dugme na olovci / Desni klik
        </div>
        <div className="grid grid-cols-2 gap-1">
          {PEN_ACTION_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  penButtonAction: opt.value,
                })
              }
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition border ${
                settings.penButtonAction === opt.value
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hold-to-erase key while writing */}
      <div className="mb-3 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-slate-800">
              Brza gumica dok pišeš (drži taster)
            </div>
            <div className="text-[10px] text-slate-500">
              Dok držiš taster vrh olovke briše; kad pustiš, nastavljaš da pišeš.
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRecordingId(null);
                setRecordingHoldKey((v) => !v);
              }}
              className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold transition ${
                recordingHoldKey
                  ? 'bg-amber-600 text-white border-amber-600 animate-pulse'
                  : 'bg-white hover:bg-amber-50 border-amber-300 text-slate-800'
              }`}
            >
              {recordingHoldKey ? 'Pritisni taster...' : formatHoldKeyLabel(settings.eraserHoldKey)}
            </button>
            {settings.eraserHoldKey && (
              <button
                type="button"
                title="Isključi"
                onClick={() => {
                  setRecordingHoldKey(false);
                  onChangeSettings({ ...settings, eraserHoldKey: '' });
                }}
                className="p-1 rounded-lg hover:bg-amber-100 text-slate-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="text-[10px] text-slate-400 mb-1.5">
        Kliknite na prečicu i pritisnite novu kombinaciju tastera (Esc za otkazivanje).
      </div>

      <div className="space-y-1 max-h-64 overflow-y-auto text-xs pr-0.5">
        {EDITABLE_ACTIONS.map(({ id, label }) => {
          const isRecording = recordingId === id;
          const combo = settings.bindings[id];
          return (
            <div
              key={id}
              className={`flex items-center justify-between py-1 border-b border-slate-100 ${
                id === 'radial-menu' ? 'bg-blue-50/60 px-1.5 rounded-lg border-b-0 mb-1' : ''
              }`}
            >
              <span className={id === 'radial-menu' ? 'font-semibold text-blue-800' : 'text-slate-600'}>
                {label}
              </span>
              <button
                type="button"
                onClick={() => setRecordingId(isRecording ? null : id)}
                className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold transition ${
                  isRecording
                    ? 'bg-blue-600 text-white border-blue-600 animate-pulse'
                    : 'bg-slate-100 hover:bg-blue-50 border-slate-200 text-slate-800'
                }`}
              >
                {isRecording ? 'Pritisnite taster...' : combo}
              </button>
            </div>
          );
        })}

        {STATIC_SHORTCUTS.map(([key, desc]) => (
          <div key={key} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
            <span className="text-slate-500">{desc}</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold text-slate-700">
              {key}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
};
