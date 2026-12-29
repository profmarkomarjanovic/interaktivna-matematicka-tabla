import { Vec2 } from './types';

export type PenBarrelAction =
  | 'radial-empty'
  | 'radial-always'
  | 'pan'
  | 'eraser'
  | 'eraser-toggle'
  | 'undo'
  | 'select-toggle'
  | 'none';

export type PressureCurvePreset = 'linear' | 'soft' | 'firm' | 's-curve' | 'custom';

export type TabletProfileId =
  | 'auto'
  | 'xenx'
  | 'wacom'
  | 'huion'
  | 'xp-pen'
  | 'opentabletdriver'
  | 'generic';

export interface TabletProfileInfo {
  id: TabletProfileId;
  name: string;
  driverName: string;
  notes: string[];
  recommendedGamma: number;
  recommendedDeadzone: number;
}

export const TABLET_PROFILES: Record<TabletProfileId, TabletProfileInfo> = {
  auto: {
    id: 'auto',
    name: 'Automatski (Preporučeno)',
    driverName: 'Windows Ink / PointerEvent L3',
    notes: [
      'Koristi standardne browser Pointer Events L3 podatke (pritisak, nagib, rotacija, dugmad).',
      'Uključuje getCoalescedEvents() za 120–240Hz+ glatke linije bez nazubljenosti.',
    ],
    recommendedGamma: 1.0,
    recommendedDeadzone: 0.02,
  },
  xenx: {
    id: 'xenx',
    name: 'Xenx (P3 1060 / X1 / P1)',
    driverName: 'Xenx Tablet Driver + Windows Ink',
    notes: [
      'U Xenx drajveru uključite "Windows Ink" za punih 8.192 nivoa pritiska u browseru.',
      'Za brzo brisanje prvim dugmetom: u Xenx drajveru podesite donje dugme na "Right Click" (šalje buttons=2) ili "Eraser" (buttons=32), a ovde izaberite "Gumica (drži)" ili "Prebaci Olovka ↔ Gumica".',
      'Sekundarno (gornje) dugme u Xenx drajveru podesite na "Middle Click" (buttons=4) za kružni meni ili pomeranje table.',
    ],
    recommendedGamma: 0.9,
    recommendedDeadzone: 0.02,
  },
  wacom: {
    id: 'wacom',
    name: 'Wacom (Intuos / One / Cintiq)',
    driverName: 'Wacom Tablet Properties (Windows Ink)',
    notes: [
      'U Wacom Center → Mapping štiklirajte "Use Windows Ink" za Chrome/Edge.',
      'Podržava i nagib (tiltX/tiltY) i hardversku gumicu na repu olovke (buttons=32).',
    ],
    recommendedGamma: 1.0,
    recommendedDeadzone: 0.01,
  },
  huion: {
    id: 'huion',
    name: 'Huion (Inspiroy / Kamvas)',
    driverName: 'Huion Tablet Driver (Windows Ink)',
    notes: [
      'U Huion drajveru → Stylus Pen aktivirajte "Enable Windows Ink".',
      'Ako linija kasni na početku poteza, smanjite Windows Ink "Press and hold" u Windows podešavanjima.',
    ],
    recommendedGamma: 0.95,
    recommendedDeadzone: 0.03,
  },
  'xp-pen': {
    id: 'xp-pen',
    name: 'XP-Pen (Deco / Artist)',
    driverName: 'Pentablet Driver (Windows Ink)',
    notes: [
      'U XP-Pen Pentablet aplikaciji uključite "Windows Ink" za rad pritiska u pregledaču.',
      'Za 240Hz+ odziv ostavite uključenu opciju "Coalesced Events (Visoka preciznost)".',
    ],
    recommendedGamma: 0.95,
    recommendedDeadzone: 0.02,
  },
  opentabletdriver: {
    id: 'opentabletdriver',
    name: 'OpenTabletDriver (OTD)',
    driverName: 'OpenTabletDriver + WindowsInk / Artist Mode',
    notes: [
      'Deinstalirajte fabrički drajver pre pokretanja OTD-a da ne bi došlo do konflikta.',
      'U OTD izaberite "Windows Ink" output mode (ili VMulti/Artist Mode plugin) za pritisak u browseru.',
    ],
    recommendedGamma: 1.0,
    recommendedDeadzone: 0.01,
  },
  generic: {
    id: 'generic',
    name: 'Generička / Surface / Apple Pencil',
    driverName: 'OS Native Stylus (PointerEvent)',
    notes: [
      'Radi bez dodatnih drajvera na Windows Ink, iPadOS Safari/Chrome i Android uređajima.',
    ],
    recommendedGamma: 1.0,
    recommendedDeadzone: 0.02,
  },
};

export interface PenTabletSettings {
  enabled: boolean;
  tabletProfile: TabletProfileId;
  useCoalescedEvents: boolean;
  pressureEnabled: boolean;
  pressureCurve: PressureCurvePreset;
  pressureGamma: number; // 0.3 .. 2.5
  pressureDeadzone: number; // 0.0 .. 0.25
  pressureMaxCap: number; // 0.5 .. 1.0
  minWidthRatio: number; // 0.1 .. 1.0
  maxWidthRatio: number; // 1.0 .. 2.5
  tiltSensitivity: number; // 0.0 .. 1.0
  strokeStabilizer: number; // 0.0 .. 0.85
  palmRejection: boolean;
  smartPalmCooldownMs: number; // 0 .. 1500
  penHoverCursor: boolean;
  barrelButton1Action: PenBarrelAction;
  barrelButton2Action: PenBarrelAction;
  hardwareEraserEnabled: boolean;
  hoverClickMode: boolean;
}

export const DEFAULT_PEN_TABLET_SETTINGS: PenTabletSettings = {
  enabled: true,
  tabletProfile: 'auto',
  useCoalescedEvents: true,
  pressureEnabled: true,
  pressureCurve: 'linear',
  pressureGamma: 1.0,
  pressureDeadzone: 0.02,
  pressureMaxCap: 0.98,
  minWidthRatio: 0.32,
  maxWidthRatio: 1.65,
  tiltSensitivity: 0.0,
  strokeStabilizer: 0.25,
  palmRejection: false,
  smartPalmCooldownMs: 650,
  penHoverCursor: true,
  barrelButton1Action: 'radial-empty',
  barrelButton2Action: 'pan',
  hardwareEraserEnabled: true,
  hoverClickMode: true,
};

const STORAGE_KEY = 'interaktivna-tabla-pen-settings-v1';

const VALID_BARREL_ACTIONS: Set<PenBarrelAction> = new Set([
  'radial-empty',
  'radial-always',
  'pan',
  'eraser',
  'eraser-toggle',
  'undo',
  'select-toggle',
  'none',
]);

const VALID_CURVES: Set<PressureCurvePreset> = new Set([
  'linear',
  'soft',
  'firm',
  's-curve',
  'custom',
]);

const VALID_PROFILES: Set<TabletProfileId> = new Set([
  'auto',
  'xenx',
  'wacom',
  'huion',
  'xp-pen',
  'opentabletdriver',
  'generic',
]);

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function loadPenTabletSettings(): PenTabletSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PEN_TABLET_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PenTabletSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PEN_TABLET_SETTINGS.enabled,
      tabletProfile:
        parsed.tabletProfile && VALID_PROFILES.has(parsed.tabletProfile)
          ? parsed.tabletProfile
          : DEFAULT_PEN_TABLET_SETTINGS.tabletProfile,
      useCoalescedEvents:
        typeof parsed.useCoalescedEvents === 'boolean'
          ? parsed.useCoalescedEvents
          : DEFAULT_PEN_TABLET_SETTINGS.useCoalescedEvents,
      pressureEnabled:
        typeof parsed.pressureEnabled === 'boolean'
          ? parsed.pressureEnabled
          : DEFAULT_PEN_TABLET_SETTINGS.pressureEnabled,
      pressureCurve:
        parsed.pressureCurve && VALID_CURVES.has(parsed.pressureCurve)
          ? parsed.pressureCurve
          : DEFAULT_PEN_TABLET_SETTINGS.pressureCurve,
      pressureGamma: clamp(
        parsed.pressureGamma ?? DEFAULT_PEN_TABLET_SETTINGS.pressureGamma,
        0.3,
        2.5
      ),
      pressureDeadzone: clamp(
        parsed.pressureDeadzone ?? DEFAULT_PEN_TABLET_SETTINGS.pressureDeadzone,
        0,
        0.25
      ),
      pressureMaxCap: clamp(
        parsed.pressureMaxCap ?? DEFAULT_PEN_TABLET_SETTINGS.pressureMaxCap,
        0.5,
        1.0
      ),
      minWidthRatio: clamp(
        parsed.minWidthRatio ?? DEFAULT_PEN_TABLET_SETTINGS.minWidthRatio,
        0.1,
        1.0
      ),
      maxWidthRatio: clamp(
        parsed.maxWidthRatio ?? DEFAULT_PEN_TABLET_SETTINGS.maxWidthRatio,
        1.0,
        2.5
      ),
      tiltSensitivity: clamp(
        parsed.tiltSensitivity ?? DEFAULT_PEN_TABLET_SETTINGS.tiltSensitivity,
        0,
        1.0
      ),
      strokeStabilizer: clamp(
        parsed.strokeStabilizer ?? DEFAULT_PEN_TABLET_SETTINGS.strokeStabilizer,
        0,
        0.85
      ),
      palmRejection:
        typeof parsed.palmRejection === 'boolean'
          ? parsed.palmRejection
          : DEFAULT_PEN_TABLET_SETTINGS.palmRejection,
      smartPalmCooldownMs: clamp(
        parsed.smartPalmCooldownMs ?? DEFAULT_PEN_TABLET_SETTINGS.smartPalmCooldownMs,
        0,
        1500
      ),
      penHoverCursor:
        typeof parsed.penHoverCursor === 'boolean'
          ? parsed.penHoverCursor
          : DEFAULT_PEN_TABLET_SETTINGS.penHoverCursor,
      barrelButton1Action:
        parsed.barrelButton1Action && VALID_BARREL_ACTIONS.has(parsed.barrelButton1Action)
          ? parsed.barrelButton1Action
          : DEFAULT_PEN_TABLET_SETTINGS.barrelButton1Action,
      barrelButton2Action:
        parsed.barrelButton2Action && VALID_BARREL_ACTIONS.has(parsed.barrelButton2Action)
          ? parsed.barrelButton2Action
          : DEFAULT_PEN_TABLET_SETTINGS.barrelButton2Action,
      hardwareEraserEnabled:
        typeof parsed.hardwareEraserEnabled === 'boolean'
          ? parsed.hardwareEraserEnabled
          : DEFAULT_PEN_TABLET_SETTINGS.hardwareEraserEnabled,
      hoverClickMode:
        typeof parsed.hoverClickMode === 'boolean'
          ? parsed.hoverClickMode
          : DEFAULT_PEN_TABLET_SETTINGS.hoverClickMode,
    };
  } catch {
    return { ...DEFAULT_PEN_TABLET_SETTINGS };
  }
}

export function savePenTabletSettings(settings: PenTabletSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

/**
 * Maps raw hardware pressure [0..1] through deadzone, maxCap, and selected pressure curve.
 */
export function applyPressureCurve(
  rawPressure: number,
  settings: Pick<
    PenTabletSettings,
    'pressureEnabled' | 'pressureCurve' | 'pressureGamma' | 'pressureDeadzone' | 'pressureMaxCap'
  >
): number {
  if (!settings.pressureEnabled) return 0.5;
  const dead = clamp(settings.pressureDeadzone, 0, 0.25);
  const cap = Math.max(dead + 0.1, clamp(settings.pressureMaxCap, 0.5, 1.0));
  const normalized = clamp((rawPressure - dead) / (cap - dead), 0, 1);

  switch (settings.pressureCurve) {
    case 'linear':
      return normalized;
    case 'soft':
      return Math.pow(normalized, 0.65);
    case 'firm':
      return Math.pow(normalized, 1.55);
    case 's-curve':
      // Smoothstep S-curve for controlled thin starts and rich mid-to-high weight
      return normalized * normalized * (3 - 2 * normalized);
    case 'custom':
    default:
      return Math.pow(normalized, clamp(settings.pressureGamma, 0.3, 2.5));
  }
}

/**
 * Computes rendered stroke width in world px from base width, mapped pressure [0..1],
 * min/max ratios, and optional tilt magnitude [0..1].
 */
export function computePenStrokeWidth(
  baseWidth: number,
  mappedPressure: number,
  minWidthRatio = DEFAULT_PEN_TABLET_SETTINGS.minWidthRatio,
  maxWidthRatio = DEFAULT_PEN_TABLET_SETTINGS.maxWidthRatio,
  tiltBoost = 0
): number {
  const minR = clamp(minWidthRatio, 0.1, 1.0);
  const maxR = Math.max(minR, clamp(maxWidthRatio, 0.5, 2.5));
  const p = clamp(mappedPressure, 0, 1);
  const ratio = minR + p * (maxR - minR) + clamp(tiltBoost, 0, 0.8);
  return Math.max(0.6, baseWidth * ratio);
}

/**
 * Real-time exponential moving average (EMA) point stabilizer for jitter-free handwriting.
 * stabilizer = 0 returns `next` directly; higher values smooth rapid micro-jitter.
 */
export function stabilizePoint(prev: Vec2, next: Vec2, stabilizer: number): Vec2 {
  const s = clamp(stabilizer, 0, 0.85);
  if (s <= 0.01) return next;
  // Weight of previous point increases with stabilizer
  const alpha = 1 - s * 0.82; // alpha in [0.303 .. 0.99]
  return {
    x: prev.x + (next.x - prev.x) * alpha,
    y: prev.y + (next.y - prev.y) * alpha,
  };
}
