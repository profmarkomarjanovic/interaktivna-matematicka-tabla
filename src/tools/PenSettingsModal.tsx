import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Eraser,
  PenTool,
  RotateCcw,
  Sliders,
  Sparkles,
  Usb,
  X,
} from 'lucide-react';
import {
  applyPressureCurve,
  computePenStrokeWidth,
  DEFAULT_PEN_TABLET_SETTINGS,
  PenBarrelAction,
  PenTabletSettings,
  PressureCurvePreset,
  stabilizePoint,
  TABLET_PROFILES,
  TabletProfileId,
} from '../board/penSettings';
import {
  describeHidDevice,
  formatHexId,
  formatHidReportSample,
  HidReportSample,
  HidTabletInfo,
  isWebHidSupported,
  listPermittedHidTablets,
  requestHidTabletDevice,
} from '../board/tabletHid';
import { Vec2 } from '../board/types';

interface PenSettingsModalProps {
  settings: PenTabletSettings;
  baseLineWidth: number;
  penColor: string;
  penDetected: boolean;
  onChangeSettings: (next: PenTabletSettings) => void;
  onClose: () => void;
}

type ModalTab = 'pressure' | 'buttons' | 'telemetry' | 'driver';

interface LiveTelemetry {
  pointerType: string;
  rawPressure: number;
  mappedPressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
  buttons: number;
  coalescedCount: number;
  hz: number;
  pressureVariableSeen: boolean;
  lastUpdated: number;
}

const BARREL_ACTION_OPTIONS: Array<{ value: PenBarrelAction; label: string }> = [
  { value: 'eraser', label: 'Gumica (drži dugme i briši)' },
  { value: 'eraser-toggle', label: 'Prebaci Olovka ↔ Gumica (klik)' },
  { value: 'radial-empty', label: 'Kružni meni (na prazno)' },
  { value: 'radial-always', label: 'Uvek kružni meni' },
  { value: 'pan', label: 'Pomeranje table (Pan)' },
  { value: 'undo', label: 'Opozovi poslednji potez (Undo)' },
  { value: 'select-toggle', label: 'Prebaci Olovka ↔ Izbor' },
  { value: 'none', label: 'Isključeno' },
];

function describePenButtonsMask(mask: number): string {
  if (!mask) return '0 (ništa)';
  const parts: string[] = [];
  if (mask & 1) parts.push('Vrh (1)');
  if (mask & 2) parts.push('Dugme 1 / Desni klik (2)');
  if (mask & 4) parts.push('Dugme 2 / Srednji klik (4)');
  if (mask & 32) parts.push('Gumica (32)');
  return parts.length > 0 ? parts.join(' + ') : `Maska ${mask}`;
}

const CURVE_PRESETS: Array<{ id: PressureCurvePreset; label: string; gamma?: number }> = [
  { id: 'linear', label: 'Linearna', gamma: 1.0 },
  { id: 'soft', label: 'Meka (Soft)', gamma: 0.65 },
  { id: 'firm', label: 'Čvrsta (Firm)', gamma: 1.55 },
  { id: 's-curve', label: 'S-Kriva', gamma: 1.0 },
  { id: 'custom', label: 'Prilagođena' },
];

export const PenSettingsModal: React.FC<PenSettingsModalProps> = ({
  settings,
  baseLineWidth,
  penColor,
  penDetected,
  onChangeSettings,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('pressure');
  const [telemetry, setTelemetry] = useState<LiveTelemetry>({
    pointerType: penDetected ? 'pen' : '—',
    rawPressure: 0,
    mappedPressure: 0,
    tiltX: 0,
    tiltY: 0,
    twist: 0,
    buttons: 0,
    coalescedCount: 1,
    hz: 0,
    pressureVariableSeen: false,
    lastUpdated: 0,
  });

  // WebHID state
  const hidSupported = useMemo(() => isWebHidSupported(), []);
  const [hidDevices, setHidDevices] = useState<HidTabletInfo[]>([]);
  const [hidError, setHidError] = useState<string | null>(null);
  const [hidReports, setHidReports] = useState<HidReportSample[]>([]);
  const activeHidDeviceRef = useRef<any>(null);

  // Test pad canvas refs
  const testCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const testDrawingRef = useRef<boolean>(false);
  const testLastPtRef = useRef<Vec2 | null>(null);
  const testLastPressRef = useRef<number>(0.5);
  const [eventLog, setEventLog] = useState<string[]>([]);
  const rateTimestampsRef = useRef<number[]>([]);

  const update = (patch: Partial<PenTabletSettings>) => {
    onChangeSettings({ ...settings, ...patch });
  };

  // Build SVG path for pressure curve preview
  const curveSvgPath = useMemo(() => {
    const pts: string[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const raw = i / steps;
      const mapped = applyPressureCurve(raw, settings);
      const x = 10 + raw * 140;
      const y = 110 - mapped * 100;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [settings]);

  // Listen to pointer, contextmenu & keyboard events globally while Telemetry tab is open
  useEffect(() => {
    if (tab !== 'telemetry') return;
    const pushLog = (line: string) => {
      const ts = new Date().toLocaleTimeString('sr-RS', { hour12: false });
      setEventLog((prev) => [`[${ts}] ${line}`, ...prev].slice(0, 10));
    };
    const onPointer = (e: PointerEvent) => {
      const now = performance.now();
      const times = rateTimestampsRef.current;
      times.push(now);
      while (times.length > 0 && now - times[0] > 1000) times.shift();

      const coalesced =
        typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents().length || 1 : 1;
      const rawP = e.pointerType === 'pen' ? e.pressure : e.buttons ? 0.5 : 0;
      const mappedP = applyPressureCurve(rawP, settings);
      if (e.type !== 'pointermove' || e.buttons !== 0) {
        pushLog(
          `${e.type} | type=${e.pointerType} | btn=${e.button} | btns=${e.buttons} | p=${rawP.toFixed(2)}`
        );
      }
      setTelemetry((prev) => ({
        pointerType: e.pointerType,
        rawPressure: rawP,
        mappedPressure: mappedP,
        tiltX: e.tiltX ?? 0,
        tiltY: e.tiltY ?? 0,
        twist: e.twist ?? 0,
        buttons: e.buttons,
        coalescedCount: coalesced,
        hz: times.length,
        pressureVariableSeen:
          prev.pressureVariableSeen ||
          (e.pointerType === 'pen' && rawP > 0 && Math.abs(rawP - 0.5) > 0.02),
        lastUpdated: Date.now(),
      }));
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      pushLog(`contextmenu | btn=${e.button} | btns=${e.buttons}`);
    };
    const onAux = (e: MouseEvent) => {
      pushLog(`auxclick | btn=${e.button} | btns=${e.buttons}`);
    };
    const onKey = (e: KeyboardEvent) => {
      pushLog(`keydown | key=${e.key} | code=${e.code}`);
    };
    window.addEventListener('pointermove', onPointer);
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('pointerup', onPointer);
    window.addEventListener('contextmenu', onContext);
    window.addEventListener('auxclick', onAux);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('pointerup', onPointer);
      window.removeEventListener('contextmenu', onContext);
      window.removeEventListener('auxclick', onAux);
      window.removeEventListener('keydown', onKey);
    };
  }, [tab, settings]);

  // Load already-permitted HID devices when Driver tab opens
  useEffect(() => {
    if (tab !== 'driver' || !hidSupported) return;
    let cancelled = false;
    listPermittedHidTablets().then((devs) => {
      if (!cancelled) {
        setHidDevices(devs.map(describeHidDevice));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tab, hidSupported]);

  // Clean up HID listener on unmount
  useEffect(() => {
    return () => {
      const dev = activeHidDeviceRef.current;
      if (dev && dev._tabletReportHandler && dev.removeEventListener) {
        dev.removeEventListener('inputreport', dev._tabletReportHandler);
      }
    };
  }, []);

  const handleConnectWebHid = async () => {
    setHidError(null);
    try {
      const dev = await requestHidTabletDevice();
      if (!dev) return;
      if (activeHidDeviceRef.current && activeHidDeviceRef.current._tabletReportHandler) {
        activeHidDeviceRef.current.removeEventListener?.(
          'inputreport',
          activeHidDeviceRef.current._tabletReportHandler
        );
      }
      const handler = (ev: any) => {
        const sample = formatHidReportSample(ev.reportId ?? 0, ev.data);
        setHidReports((prev) => [sample, ...prev].slice(0, 8));
      };
      (dev as any)._tabletReportHandler = handler;
      dev.addEventListener?.('inputreport', handler);
      activeHidDeviceRef.current = dev;
      const devs = await listPermittedHidTablets();
      setHidDevices(devs.map(describeHidDevice));
    } catch (err: any) {
      setHidError(
        err?.message ||
          'Nije moguće otvoriti WebHID uređaj (OS drajver ili Windows Ink možda drži ekskluzivni pristup).'
      );
    }
  };

  // Test pad drawing handlers
  const handleTestDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    const canvas = testCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const rawP = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5;
    const mappedP = applyPressureCurve(rawP, settings);
    testDrawingRef.current = true;
    testLastPtRef.current = { x, y };
    testLastPressRef.current = mappedP;
    e.currentTarget.setPointerCapture(e.pointerId);

    const ctx = canvas.getContext('2d');
    if (ctx) {
      const w = computePenStrokeWidth(
        baseLineWidth,
        mappedP,
        settings.minWidthRatio,
        settings.maxWidthRatio
      );
      ctx.fillStyle = penColor;
      ctx.beginPath();
      ctx.arc(x, y, w / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const handleTestMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!testDrawingRef.current) return;
    const canvas = testCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();

    const native = e.nativeEvent;
    const events: PointerEvent[] =
      settings.useCoalescedEvents &&
      e.pointerType === 'pen' &&
      typeof native.getCoalescedEvents === 'function'
        ? native.getCoalescedEvents()
        : [native];
    const list = events.length > 0 ? events : [native];

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = penColor;

    for (const ev of list) {
      const rawX = ((ev.clientX - rect.left) / rect.width) * canvas.width;
      const rawY = ((ev.clientY - rect.top) / rect.height) * canvas.height;
      const prevPt = testLastPtRef.current ?? { x: rawX, y: rawY };
      const nextPt = stabilizePoint(prevPt, { x: rawX, y: rawY }, settings.strokeStabilizer);
      const rawP = ev.pointerType === 'pen' ? ev.pressure || 0.5 : 0.5;
      const mappedP = applyPressureCurve(rawP, settings);
      const avgP = (testLastPressRef.current + mappedP) / 2;
      const tiltMag =
        settings.tiltSensitivity > 0
          ? (Math.min(1, Math.hypot(ev.tiltX ?? 0, ev.tiltY ?? 0) / 60) *
              settings.tiltSensitivity) *
            0.5
          : 0;

      ctx.lineWidth = computePenStrokeWidth(
        baseLineWidth,
        avgP,
        settings.minWidthRatio,
        settings.maxWidthRatio,
        tiltMag
      );
      ctx.beginPath();
      ctx.moveTo(prevPt.x, prevPt.y);
      ctx.lineTo(nextPt.x, nextPt.y);
      ctx.stroke();

      testLastPtRef.current = nextPt;
      testLastPressRef.current = mappedP;
    }
  };

  const handleTestUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    testDrawingRef.current = false;
    testLastPtRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const clearTestPad = () => {
    const canvas = testCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const activeProfile = TABLET_PROFILES[settings.tabletProfile];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-3"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-violet-50 via-white to-blue-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-sm">
              <PenTool className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                Tabla za crtanje & Upravljanje olovkom
                {penDetected && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Olovka detektovana
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500">
                Pritisak, kriva osetljivosti, stabilizator, dugmad olovke, Windows Ink & WebHID
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeSettings({ ...DEFAULT_PEN_TABLET_SETTINGS })}
              title="Resetuj podrazumevano"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Zatvori"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50/70 px-3 pt-2 gap-1 overflow-x-auto">
          {(
            [
              { id: 'pressure', label: 'Pritisak i Kriva', icon: Sliders },
              { id: 'buttons', label: 'Dugmad i Ergonomija', icon: Eraser },
              { id: 'telemetry', label: 'Telemetrija uživo', icon: Activity },
              { id: 'driver', label: 'Driver, SDK i WebHID', icon: Cpu },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 rounded-t-xl text-xs font-semibold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
                  active
                    ? 'border-violet-600 text-violet-700 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {tab === 'pressure' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800">Dinamički pritisak olovke</div>
                    <div className="text-[11px] text-slate-500">Menja debljinu linije po sili pritiska</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.pressureEnabled}
                    onChange={(e) => update({ pressureEnabled: e.target.checked })}
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800">Coalesced Events (240Hz+)</div>
                    <div className="text-[11px] text-slate-500">Čita sve međutačke za ultra glatke krive</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.useCoalescedEvents}
                    onChange={(e) => update({ useCoalescedEvents: e.target.checked })}
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>
              </div>

              {/* Curve Graph + Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 p-3.5 rounded-xl border border-slate-200 bg-white">
                <div className="sm:col-span-2 flex flex-col items-center">
                  <div className="text-[11px] font-semibold text-slate-600 mb-1.5 w-full flex justify-between">
                    <span>Kriva pritiska</span>
                    <span className="text-violet-700 font-mono">
                      γ={settings.pressureGamma.toFixed(2)}
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 160 120"
                    className="w-full max-w-[180px] h-[130px] bg-slate-50 rounded-xl border border-slate-200"
                  >
                    {/* Grid */}
                    <line x1="10" y1="110" x2="150" y2="110" stroke="#cbd5e1" strokeWidth="1" />
                    <line x1="10" y1="10" x2="10" y2="110" stroke="#cbd5e1" strokeWidth="1" />
                    <line
                      x1="10"
                      y1="110"
                      x2="150"
                      y2="10"
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <path d={curveSvgPath} fill="none" stroke="#7c3aed" strokeWidth="2.5" />
                  </svg>
                  <div className="flex flex-wrap gap-1 mt-2 justify-center">
                    {CURVE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          update({
                            pressureCurve: preset.id,
                            ...(preset.gamma !== undefined ? { pressureGamma: preset.gamma } : {}),
                          })
                        }
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition ${
                          settings.pressureCurve === preset.id
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-3 space-y-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] font-medium text-slate-700">
                      <span>Osetljivost (Gamma)</span>
                      <span className="font-mono">{settings.pressureGamma.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={2.4}
                      step={0.05}
                      value={settings.pressureGamma}
                      onChange={(e) =>
                        update({
                          pressureCurve: 'custom',
                          pressureGamma: Number(e.target.value),
                        })
                      }
                      className="w-full accent-violet-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Deadzone</span>
                        <span className="font-mono">{Math.round(settings.pressureDeadzone * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.25}
                        step={0.01}
                        value={settings.pressureDeadzone}
                        onChange={(e) => update({ pressureDeadzone: Number(e.target.value) })}
                        className="w-full accent-violet-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Maks. prag</span>
                        <span className="font-mono">{Math.round(settings.pressureMaxCap * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.0}
                        step={0.01}
                        value={settings.pressureMaxCap}
                        onChange={(e) => update({ pressureMaxCap: Number(e.target.value) })}
                        className="w-full accent-violet-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Min. širina</span>
                        <span className="font-mono">{Math.round(settings.minWidthRatio * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        value={settings.minWidthRatio}
                        onChange={(e) => update({ minWidthRatio: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Maks. širina</span>
                        <span className="font-mono">{Math.round(settings.maxWidthRatio * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={1.0}
                        max={2.5}
                        step={0.05}
                        value={settings.maxWidthRatio}
                        onChange={(e) => update({ maxWidthRatio: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Stabilizator poteza</span>
                        <span className="font-mono">{Math.round(settings.strokeStabilizer * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.85}
                        step={0.05}
                        value={settings.strokeStabilizer}
                        onChange={(e) => update({ strokeStabilizer: Number(e.target.value) })}
                        className="w-full accent-emerald-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Nagib (Tilt uticaj)</span>
                        <span className="font-mono">{Math.round(settings.tiltSensitivity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.0}
                        step={0.05}
                        value={settings.tiltSensitivity}
                        onChange={(e) => update({ tiltSensitivity: Number(e.target.value) })}
                        className="w-full accent-emerald-600"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Test Pad */}
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-700">
                    Test polje — probajte olovku odmah ovde
                  </span>
                  <button
                    type="button"
                    onClick={clearTestPad}
                    className="px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-[11px]"
                  >
                    Obriši test
                  </button>
                </div>
                <canvas
                  ref={testCanvasRef}
                  width={560}
                  height={120}
                  onPointerDown={handleTestDown}
                  onPointerMove={handleTestMove}
                  onPointerUp={handleTestUp}
                  onPointerCancel={handleTestUp}
                  style={{ touchAction: 'none' }}
                  className="w-full h-[110px] bg-white rounded-lg border border-slate-200 cursor-crosshair"
                />
              </div>
            </>
          )}

          {tab === 'buttons' && (
            <div className="space-y-3.5">
              {/* Xenx P3 1060 Quick Setup */}
              <div className="p-3.5 rounded-xl border border-violet-200 bg-violet-50/70 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-bold text-violet-950">
                    Brzo podešavanje za Xenx P3 1060 (1. dugme = Gumica)
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        tabletProfile: 'xenx',
                        pressureGamma: TABLET_PROFILES.xenx.recommendedGamma,
                        pressureDeadzone: TABLET_PROFILES.xenx.recommendedDeadzone,
                        barrelButton1Action: 'eraser',
                        barrelButton2Action: 'radial-empty',
                        hardwareEraserEnabled: true,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold transition cursor-pointer"
                  >
                    Primeni Xenx P3 1060 preset
                  </button>
                </div>
                <p className="text-[11px] text-violet-900 leading-relaxed">
                  <strong>Važno za Windows Ink + Chrome/Edge:</strong> Chrome ne registruje{' '}
                  <em>Right Click / Ink Eraser</em> dok olovka lebdi u vazduhu (dugme mora biti
                  držano <strong>pre</strong> dodira vrha o tablu). Za rad <strong>i dok olovka
                  lebdi</strong>, u Windows <strong>Xenx drajveru</strong> podesite dugmad kao
                  prečice sa tastature: <strong>1. dugme → <code className="px-1 bg-white/70 rounded">Ctrl</code></strong>{' '}
                  (drži i briši) ili <strong><code className="px-1 bg-white/70 rounded">Alt+E</code></strong>{' '}
                  (prekidač gumice), a <strong>2. dugme → <code className="px-1 bg-white/70 rounded">Alt+Q</code></strong>{' '}
                  (Kružni meni).
                </p>
              </div>

              {/* Tablet profile */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <label className="block font-semibold text-slate-800">
                  Profil table za crtanje
                </label>
                <select
                  value={settings.tabletProfile}
                  onChange={(e) => {
                    const id = e.target.value as TabletProfileId;
                    const prof = TABLET_PROFILES[id];
                    update({
                      tabletProfile: id,
                      pressureGamma: prof.recommendedGamma,
                      pressureDeadzone: prof.recommendedDeadzone,
                      pressureCurve: prof.recommendedGamma === 1.0 ? 'linear' : 'custom',
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800"
                >
                  {Object.values(TABLET_PROFILES).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.driverName}
                    </option>
                  ))}
                </select>
                <ul className="list-disc pl-4 text-[11px] text-slate-600 space-y-0.5">
                  {activeProfile.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>

              {/* Barrel buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 space-y-1.5">
                  <div className="font-semibold text-slate-800">
                    Primarno dugme na olovci <span className="text-slate-400 font-mono">(buttons=2)</span>
                  </div>
                  <select
                    value={settings.barrelButton1Action}
                    onChange={(e) =>
                      update({ barrelButton1Action: e.target.value as PenBarrelAction })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    {BARREL_ACTION_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 space-y-1.5">
                  <div className="font-semibold text-slate-800">
                    Sekundarno dugme na olovci <span className="text-slate-400 font-mono">(buttons=4)</span>
                  </div>
                  <select
                    value={settings.barrelButton2Action}
                    onChange={(e) =>
                      update({ barrelButton2Action: e.target.value as PenBarrelAction })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    {BARREL_ACTION_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2">
                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800">Hardverska gumica na repu olovke</div>
                    <div className="text-[11px] text-slate-500">
                      Automatski briše kada okrenete olovku (buttons=32 / button=5)
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.hardwareEraserEnabled}
                    onChange={(e) => update({ hardwareEraserEnabled: e.target.checked })}
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800">Precizan kursor olovke (Hover prsten)</div>
                    <div className="text-[11px] text-slate-500">
                      Prikazuje nišan sa trenutnom debljinom vrha dok olovka lebdi iznad table
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.penHoverCursor}
                    onChange={(e) => update({ penHoverCursor: e.target.checked })}
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800">Palm Rejection (Ignoriši dodir prstom)</div>
                    <div className="text-[11px] text-slate-500">
                      Potpuno blokira touch događaje dok pišete olovkom
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.palmRejection}
                    onChange={(e) => update({ palmRejection: e.target.checked })}
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>

                <div className="p-3 rounded-xl border border-slate-200">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                    <span>Pametna pauza dodira odmah posle olovke</span>
                    <span className="font-mono">{settings.smartPalmCooldownMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1500}
                    step={50}
                    value={settings.smartPalmCooldownMs}
                    onChange={(e) => update({ smartPalmCooldownMs: Number(e.target.value) })}
                    className="w-full accent-violet-600"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'telemetry' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-violet-50 border border-violet-200 text-[11px] text-violet-900">
                Pomerajte olovku ili pritisnite vrhom iznad ovog prozora da biste videli sirove
                podatke koje pregledač prima od drajvera (PointerEvent Level 3).
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Tip ulaza</div>
                  <div className="text-sm font-bold text-slate-900 font-mono mt-0.5">
                    {telemetry.pointerType}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Frekvencija</div>
                  <div className="text-sm font-bold text-slate-900 font-mono mt-0.5">
                    {telemetry.hz} Hz
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Coalesced</div>
                  <div className="text-sm font-bold text-slate-900 font-mono mt-0.5">
                    {telemetry.coalescedCount}x / frame
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Dugmad (Buttons)</div>
                  <div className="text-xs font-bold text-slate-900 font-mono mt-0.5 truncate" title={describePenButtonsMask(telemetry.buttons)}>
                    {describePenButtonsMask(telemetry.buttons)}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                    <span>Sirovi pritisak (raw pressure)</span>
                    <span className="font-mono">{(telemetry.rawPressure * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all duration-75"
                      style={{ width: `${Math.min(100, telemetry.rawPressure * 100)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                    <span>Mapirani pritisak (posle krive)</span>
                    <span className="font-mono">{(telemetry.mappedPressure * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-violet-600 transition-all duration-75"
                      style={{ width: `${Math.min(100, telemetry.mappedPressure * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 font-mono">
                    tiltX: {telemetry.tiltX}°
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 font-mono">
                    tiltY: {telemetry.tiltY}°
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 font-mono">
                    twist: {telemetry.twist}°
                  </div>
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border text-[11px] ${
                  telemetry.pressureVariableSeen
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {telemetry.pressureVariableSeen
                  ? 'Varijabilni pritisak je aktivan! Windows Ink / drajver šalje pune nivoe pritiska.'
                  : 'Još nije detektovan varijabilni pritisak. Pritisnite vrhom olovke na ekran/tablu; ako stalno ostaje 50%, uključite "Windows Ink" u drajveru vaše table.'}
              </div>

              {/* Raw event sniffer */}
              <div className="rounded-xl border border-slate-200 bg-slate-900 text-slate-200 p-3 space-y-1">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  <span>Inspektor događaja (pritisnite dugme na olovci)</span>
                  <button
                    type="button"
                    onClick={() => setEventLog([])}
                    className="text-slate-300 hover:text-white underline"
                  >
                    Očisti
                  </button>
                </div>
                <div className="font-mono text-[10px] space-y-0.5 max-h-28 overflow-y-auto text-emerald-300">
                  {eventLog.length === 0 ? (
                    <div className="text-slate-500">Čekam klik dugmeta ili dodir olovke...</div>
                  ) : (
                    eventLog.map((line, i) => <div key={i}>{line}</div>)
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'driver' && (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <Usb className="w-4 h-4 text-violet-600" />
                    WebHID direktna konekcija (Chrome / Edge)
                  </div>
                  <button
                    type="button"
                    disabled={!hidSupported}
                    onClick={handleConnectWebHid}
                    className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-xs font-semibold transition"
                  >
                    Poveži HID tablu
                  </button>
                </div>
                <p className="text-[11px] text-slate-600">
                  WebHID omogućava direktnu inspekciju USB/Bluetooth digitizera (Wacom, Huion,
                  XP-Pen, Xenx, Veikk). Napomena: na Windows-u, ako je aktivan fabrički drajver ili
                  Windows Ink, OS može blokirati čitanje sirovih paketa jer ih već prosleđuje kroz
                  PointerEvent L3 (što je normalno i poželjno za crtanje).
                </p>

                {!hidSupported && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                    Ovaj pregledač ne podržava WebHID API. Koristite Google Chrome ili Microsoft Edge.
                  </div>
                )}

                {hidError && (
                  <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px]">
                    {hidError}
                  </div>
                )}

                {hidDevices.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {hidDevices.map((d, i) => (
                      <div
                        key={`${d.vendorId}-${d.productId}-${i}`}
                        className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-[11px]"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            {d.productName} ({d.vendorName})
                          </div>
                          <div className="text-slate-500 font-mono">
                            VID: {formatHexId(d.vendorId)} · PID: {formatHexId(d.productId)} ·
                            Collections: {d.collectionsCount}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            d.hasDigitizerCollection
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {d.hasDigitizerCollection ? 'Digitizer 0x0D' : 'HID'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {hidReports.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[10px] space-y-0.5 max-h-28 overflow-y-auto">
                    {hidReports.map((r, idx) => (
                      <div key={idx}>
                        [ID {r.reportId}] ({r.byteLength}B) {r.hexBytes}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="font-bold text-slate-800">
                  Arhitektura SDK-a i drajvera u ovoj tabli
                </div>
                <ul className="list-disc pl-4 text-[11px] text-slate-600 space-y-1">
                  <li>
                    <strong>Pointer Events Level 3 + Coalesced Events:</strong> Čita 8.192 nivoa
                    pritiska, nagib (tiltX/Y), rotaciju (twist) i dugmad olovke bez eksternih
                    pluginova.
                  </li>
                  <li>
                    <strong>Windows Ink (Preporučeno za Windows):</strong> Omogućava da Xenx, Wacom,
                    Huion i XP-Pen table rade sa punim pritiskom u Chrome/Edge/Firefox-u.
                  </li>
                  <li>
                    <strong>OpenTabletDriver:</strong> Odlična open-source zamena za fabričke
                    drajvere sa minimalnim kašnjenjem (low-latency) uz Windows Ink output plugin.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
