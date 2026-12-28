import React from 'react';
import { Columns2, Maximize2, Minimize2, X } from 'lucide-react';
import { ScriptType, Translations } from '../i18n';
import { AppletBridge, AppletDefinition, AppletDisplayMode } from './types';

interface AppletContainerProps {
  applet: AppletDefinition;
  mode: AppletDisplayMode;
  onChangeMode: (mode: AppletDisplayMode) => void;
  onClose: () => void;
  bridge: AppletBridge;
  script: ScriptType;
  t: Translations;
}

export const AppletContainer: React.FC<AppletContainerProps> = ({
  applet,
  mode,
  onChangeMode,
  onClose,
  bridge,
  script,
  t,
}) => {
  const AppletComponent = applet.component;

  const header = (
    <div className="flex items-center justify-between px-3 py-2 bg-slate-900 text-white rounded-t-xl select-none">
      <div className="flex items-center gap-2">
        <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-blue-500/30 text-blue-200">
          {applet.badge}
        </span>
        <span className="text-sm font-semibold">{applet.title[script]}</span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          title={t.openFloating}
          onClick={() => onChangeMode('floating')}
          className={`p-1.5 rounded-lg transition ${
            mode === 'floating' ? 'bg-white/20' : 'hover:bg-white/10'
          }`}
        >
          <Minimize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title={t.openSplit}
          onClick={() => onChangeMode('split')}
          className={`p-1.5 rounded-lg transition ${
            mode === 'split' ? 'bg-white/20' : 'hover:bg-white/10'
          }`}
        >
          <Columns2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title={t.openEmbed}
          onClick={() => onChangeMode('embed')}
          className={`p-1.5 rounded-lg transition ${
            mode === 'embed' ? 'bg-white/20' : 'hover:bg-white/10'
          }`}
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title={t.closeApplet}
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-rose-500/80 transition ml-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  if (mode === 'floating') {
    return (
      <div className="fixed bottom-16 right-4 z-40 w-[400px] max-w-[calc(100vw-2rem)] h-[380px] rounded-xl shadow-2xl border border-slate-300 bg-white flex flex-col overflow-hidden">
        {header}
        <div className="flex-1 overflow-auto">
          <AppletComponent bridge={bridge} script={script} t={t} />
        </div>
      </div>
    );
  }

  if (mode === 'split') {
    return (
      <div className="w-[420px] max-w-[45vw] h-full border-l border-slate-300 bg-white flex flex-col z-30 shadow-xl">
        {header}
        <div className="flex-1 overflow-auto">
          <AppletComponent bridge={bridge} script={script} t={t} />
        </div>
      </div>
    );
  }

  // embed mode (full overlay page)
  return (
    <div className="fixed inset-4 z-40 rounded-xl shadow-2xl border border-slate-300 bg-white flex flex-col overflow-hidden">
      {header}
      <div className="flex-1 overflow-auto">
        <AppletComponent bridge={bridge} script={script} t={t} />
      </div>
    </div>
  );
};
