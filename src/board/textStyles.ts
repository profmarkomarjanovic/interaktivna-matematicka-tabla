import { TextAlign } from './types';

export interface FontOption {
  id: string;
  label: string;
  family: string;
  category: 'standard' | 'handwriting';
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: 'sans',
    label: 'Inter / Sans',
    family: "'Inter', 'Segoe UI', system-ui, sans-serif",
    category: 'standard',
  },
  {
    id: 'serif',
    label: 'Serif (Georgia)',
    family: "Georgia, 'Times New Roman', serif",
    category: 'standard',
  },
  {
    id: 'mono',
    label: 'Monospace',
    family: "'JetBrains Mono', 'Consolas', monospace",
    category: 'standard',
  },
  {
    id: 'caveat',
    label: 'Caveat (Rukopis)',
    family: "'Caveat', cursive",
    category: 'handwriting',
  },
  {
    id: 'marck',
    label: 'Marck Script (Školski)',
    family: "'Marck Script', cursive",
    category: 'handwriting',
  },
  {
    id: 'bad-script',
    label: 'Bad Script (Olovka)',
    family: "'Bad Script', cursive",
    category: 'handwriting',
  },
  {
    id: 'pangolin',
    label: 'Pangolin (Sveska)',
    family: "'Pangolin', cursive",
    category: 'handwriting',
  },
  {
    id: 'pacifico',
    label: 'Pacifico (Flomaster)',
    family: "'Pacifico', cursive",
    category: 'handwriting',
  },
];

export const TEXT_HIGHLIGHT_COLORS: Array<{ label: string; value: string | undefined }> = [
  { label: 'Bez pozadine', value: undefined },
  { label: 'Žuta', value: '#fef08a' },
  { label: 'Zelena', value: '#bbf7d0' },
  { label: 'Plava', value: '#bfdbfe' },
  { label: 'Roze', value: '#fbcfe8' },
];

export interface TextStyleState {
  fontFamily: string;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  textDecoration: 'none' | 'underline' | 'line-through';
  textAlign: TextAlign;
  color: string;
  backgroundColor?: string;
}

export const DEFAULT_TEXT_STYLE: TextStyleState = {
  fontFamily: FONT_OPTIONS[0].family,
  fontSize: 18,
  fontWeight: 'normal',
  fontStyle: 'normal',
  textDecoration: 'none',
  textAlign: 'left',
  color: '#0f172a',
  backgroundColor: undefined,
};

const TEXT_STYLE_STORAGE_KEY = 'interaktivna-tabla-text-style-v1';

export function loadLastTextStyle(): TextStyleState {
  try {
    const raw = localStorage.getItem(TEXT_STYLE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TEXT_STYLE };
    const parsed = JSON.parse(raw) as Partial<TextStyleState>;
    return {
      ...DEFAULT_TEXT_STYLE,
      ...parsed,
      fontSize:
        typeof parsed.fontSize === 'number' && parsed.fontSize >= 10 && parsed.fontSize <= 96
          ? parsed.fontSize
          : DEFAULT_TEXT_STYLE.fontSize,
    };
  } catch {
    return { ...DEFAULT_TEXT_STYLE };
  }
}

export function saveLastTextStyle(style: TextStyleState): void {
  try {
    localStorage.setItem(TEXT_STYLE_STORAGE_KEY, JSON.stringify(style));
  } catch {
    // ignore storage errors
  }
}
