import React from 'react';
import { ScriptType, Translations } from '../i18n';

export type AppletDisplayMode = 'floating' | 'split' | 'embed';

export interface AppletBridge {
  sendImageToBoard: (dataUrl: string, label?: string) => void;
  sendFormulaToBoard: (latex: string) => void;
  sendTextToBoard: (text: string) => void;
}

export interface AppletProps {
  bridge: AppletBridge;
  script: ScriptType;
  t: Translations;
}

export interface AppletDefinition {
  id: string;
  title: Record<ScriptType, string>;
  description: Record<ScriptType, string>;
  category: 'geometry' | 'math' | 'physics' | 'other';
  badge: string;
  supportedModes: AppletDisplayMode[];
  component: React.FC<AppletProps>;
}
