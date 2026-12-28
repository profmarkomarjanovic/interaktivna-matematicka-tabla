import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { AppletProps } from './types';

type Shape3D = 'cube' | 'pyramid' | 'prism';

interface Pt3 {
  x: number;
  y: number;
  z: number;
}

const SHAPES: Record<Shape3D, { vertices: Pt3[]; edges: [number, number][] }> = {
  cube: {
    vertices: [
      { x: -1, y: -1, z: -1 },
      { x: 1, y: -1, z: -1 },
      { x: 1, y: 1, z: -1 },
      { x: -1, y: 1, z: -1 },
      { x: -1, y: -1, z: 1 },
      { x: 1, y: -1, z: 1 },
      { x: 1, y: 1, z: 1 },
      { x: -1, y: 1, z: 1 },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ],
  },
  pyramid: {
    vertices: [
      { x: -1, y: 1, z: -1 },
      { x: 1, y: 1, z: -1 },
      { x: 1, y: 1, z: 1 },
      { x: -1, y: 1, z: 1 },
      { x: 0, y: -1.3, z: 0 },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [0, 4], [1, 4], [2, 4], [3, 4],
    ],
  },
  prism: {
    vertices: [
      { x: -1, y: 1, z: -0.8 },
      { x: 1, y: 1, z: -0.8 },
      { x: 0, y: 1, z: 1.0 },
      { x: -1, y: -1, z: -0.8 },
      { x: 1, y: -1, z: -0.8 },
      { x: 0, y: -1, z: 1.0 },
    ],
    edges: [
      [0, 1], [1, 2], [2, 0],
      [3, 4], [4, 5], [5, 3],
      [0, 3], [1, 4], [2, 5],
    ],
  },
};

export const Geometry3DApplet: React.FC<AppletProps> = ({ bridge, script, t }) => {
  const [shape, setShape] = useState<Shape3D>('cube');
  const [rot, setRot] = useState({ x: 0.45, y: 0.6 });
  const dragging = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    const { vertices, edges } = SHAPES[shape];
    const cosX = Math.cos(rot.x);
    const sinX = Math.sin(rot.x);
    const cosY = Math.cos(rot.y);
    const sinY = Math.sin(rot.y);

    const projected = vertices.map((v) => {
      // Rotate Y then X
      const x1 = v.x * cosY - v.z * sinY;
      const z1 = v.x * sinY + v.z * cosY;
      const y2 = v.y * cosX - z1 * sinX;
      const z2 = v.y * sinX + z1 * cosX;
      const scale = 180 / (4 + z2);
      return {
        x: w / 2 + x1 * scale,
        y: h / 2 + y2 * scale,
        z: z2,
      };
    });

    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (const [i, j] of edges) {
      const a = projected[i];
      const b = projected[j];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.fillStyle = '#dc2626';
    for (const p of projected) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [shape, rot]);

  const labels =
    script === 'cyrl'
      ? { cube: 'Коцка', pyramid: 'Пирамида', prism: 'Призма', hint: 'Превуците да ротирате тело' }
      : { cube: 'Kocka', pyramid: 'Piramida', prism: 'Prizma', hint: 'Prevucite da rotirate telo' };

  return (
    <div className="flex flex-col h-full gap-3 p-3 bg-white">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5">
          {(['cube', 'pyramid', 'prism'] as Shape3D[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setShape(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                shape === s
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {labels[s]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            if (canvasRef.current) {
              bridge.sendImageToBoard(canvasRef.current.toDataURL('image/png'), labels[shape]);
            }
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
        >
          <Send className="w-3.5 h-3.5" />
          {t.sendToBoard}
        </button>
      </div>

      <div className="relative flex-1 min-h-[220px] rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={360}
          height={240}
          className="w-full h-full object-contain cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            dragging.current = { x: e.clientX, y: e.clientY };
            (e.target as Element).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragging.current) return;
            const dx = e.clientX - dragging.current.x;
            const dy = e.clientY - dragging.current.y;
            dragging.current = { x: e.clientX, y: e.clientY };
            setRot((prev) => ({ x: prev.x + dy * 0.01, y: prev.y + dx * 0.01 }));
          }}
          onPointerUp={() => {
            dragging.current = null;
          }}
        />
        <span className="absolute bottom-2 left-3 text-[11px] text-slate-500 pointer-events-none">
          {labels.hint}
        </span>
      </div>
    </div>
  );
};
