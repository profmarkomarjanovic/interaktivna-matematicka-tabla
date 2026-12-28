import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { formatSrNumber } from '../i18n';
import { AppletProps } from './types';

function evalSimpleMath(expr: string, xVal: number): number | null {
  try {
    const cleaned = expr
      .replace(/,/g, '.')
      .replace(/·/g, '*')
      .replace(/:/g, '/')
      .replace(/\^/g, '**')
      .replace(/\bsin\b/g, 'Math.sin')
      .replace(/\bcos\b/g, 'Math.cos')
      .replace(/\bsqrt\b/g, 'Math.sqrt')
      .replace(/\babs\b/g, 'Math.abs')
      .replace(/\bpi\b/gi, 'Math.PI');
    if (/[^0-9xX+\-*/().\sMathsincoqrtabpPI]/.test(cleaned)) return null;
    // eslint-disable-next-line no-new-func
    const fn = new Function('x', `return (${cleaned});`);
    const res = fn(xVal);
    return typeof res === 'number' && Number.isFinite(res) ? res : null;
  } catch {
    return null;
  }
}

export const FunctionCalcApplet: React.FC<AppletProps> = ({ bridge, script, t }) => {
  const [expr, setExpr] = useState('0.5*x^2 - 2');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const scale = 24;
    const ox = w / 2;
    const oy = h / 2;

    // Grid
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = ox % scale; x < w; x += scale) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = oy % scale; y < h; y += scale) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, oy);
    ctx.lineTo(w, oy);
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, h);
    ctx.stroke();

    // Plot
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let started = false;
    for (let sx = 0; sx <= w; sx += 2) {
      const x = (sx - ox) / scale;
      const y = evalSimpleMath(expr, x);
      if (y === null || Math.abs(y) > 20) {
        started = false;
        continue;
      }
      const sy = oy - y * scale;
      if (!started) {
        ctx.moveTo(sx, sy);
        started = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();
  }, [expr]);

  const samples = [-2, -1, 0, 1, 2].map((x) => {
    const y = evalSimpleMath(expr, x);
    return { x, y: y !== null ? formatSrNumber(y, 2) : '—' };
  });

  const labelFn = script === 'cyrl' ? 'Функција y =' : 'Funkcija y =';

  return (
    <div className="flex flex-col h-full gap-3 p-3 bg-white">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">{labelFn}</span>
        <input
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          className="flex-1 px-2.5 py-1.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="0.5*x^2 - 2"
        />
        <button
          type="button"
          onClick={() => {
            if (canvasRef.current) {
              bridge.sendImageToBoard(canvasRef.current.toDataURL('image/png'), `y = ${expr}`);
            }
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          {t.sendToBoard}
        </button>
      </div>

      <div className="flex-1 min-h-[190px] rounded-xl overflow-hidden border border-slate-200">
        <canvas ref={canvasRef} width={360} height={210} className="w-full h-full object-contain" />
      </div>

      <div className="grid grid-cols-5 gap-1 text-center text-xs bg-slate-50 p-2 rounded-lg border border-slate-200">
        {samples.map((s) => (
          <div key={s.x}>
            <div className="text-slate-400 font-medium">x = {s.x}</div>
            <div className="font-bold text-slate-800">{s.y}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
