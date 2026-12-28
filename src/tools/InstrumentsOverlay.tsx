import React, { useRef, useState } from 'react';
import { distToLine, screenToWorld, worldToScreen } from '../board/geometry';
import { Camera, InstrumentsState, PX_PER_CM, Vec2 } from '../board/types';
import { formatSrNumber, Translations } from '../i18n';

interface InstrumentsOverlayProps {
  instruments: InstrumentsState;
  setInstruments: React.Dispatch<React.SetStateAction<InstrumentsState>>;
  camera: Camera;
  t: Translations;
  onDrawCompassArc: (cx: number, cy: number, r: number, startAngle: number, endAngle: number) => void;
  onDrawCompassCircle: (cx: number, cy: number, r: number) => void;
  onDrawProtractorAngle: (cx: number, cy: number, baseAngle: number, targetDeg: number) => void;
  onTransferRadiusRequest: () => void;
}

type DragMode =
  | { kind: 'ruler-move'; offset: Vec2 }
  | { kind: 'ruler-rotate' }
  | { kind: 'tri45-move'; offset: Vec2 }
  | { kind: 'tri45-rotate' }
  | { kind: 'tri90-move'; offset: Vec2 }
  | { kind: 'tri90-rotate' }
  | { kind: 'compass-move'; offset: Vec2 }
  | { kind: 'compass-radius' }
  | { kind: 'compass-draw'; startAngle: number; currentAngle: number }
  | { kind: 'protractor-move'; offset: Vec2 }
  | { kind: 'protractor-rotate' };

export const InstrumentsOverlay: React.FC<InstrumentsOverlayProps> = ({
  instruments,
  setInstruments,
  camera,
  t,
  onDrawCompassArc,
  onDrawCompassCircle,
  onDrawProtractorAngle,
  onTransferRadiusRequest,
}) => {
  const [drag, setDrag] = useState<DragMode | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const getWorldPos = (e: React.PointerEvent): Vec2 => {
    const rect = svgRef.current?.getBoundingClientRect();
    const sx = e.clientX - (rect?.left ?? 0);
    const sy = e.clientY - (rect?.top ?? 0);
    return screenToWorld({ x: sx, y: sy }, camera);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const wp = getWorldPos(e);

    if (drag.kind === 'ruler-move') {
      setInstruments((prev) => ({
        ...prev,
        ruler: { ...prev.ruler, x: wp.x - drag.offset.x, y: wp.y - drag.offset.y },
      }));
    } else if (drag.kind === 'ruler-rotate') {
      setInstruments((prev) => {
        let ang = Math.atan2(wp.y - prev.ruler.y, wp.x - prev.ruler.x);
        if (e.shiftKey) {
          const deg = Math.round((ang * 180) / Math.PI / 15) * 15;
          ang = (deg * Math.PI) / 180;
        }
        return { ...prev, ruler: { ...prev.ruler, angle: ang } };
      });
    } else if (drag.kind === 'tri45-move' || drag.kind === 'tri90-move') {
      const key = drag.kind === 'tri45-move' ? 'triangle45' : 'triangle90';
      setInstruments((prev) => {
        let nx = wp.x - drag.offset.x;
        let ny = wp.y - drag.offset.y;
        let nAngle = prev[key].angle;

        // Magnetic slide along ruler edge if ruler is visible
        if (prev.ruler.visible) {
          const r = prev.ruler;
          const len = r.lengthCm * PX_PER_CM;
          const ra = { x: r.x, y: r.y };
          const rb = { x: r.x + Math.cos(r.angle) * len, y: r.y + Math.sin(r.angle) * len };
          const { distance, closest, t: param } = distToLine({ x: nx, y: ny }, ra, rb);
          if (distance < 22 / camera.zoom && param >= -0.1 && param <= 1.1) {
            nx = closest.x;
            ny = closest.y;
            nAngle = r.angle;
          }
        }
        return { ...prev, [key]: { ...prev[key], x: nx, y: ny, angle: nAngle } };
      });
    } else if (drag.kind === 'tri45-rotate' || drag.kind === 'tri90-rotate') {
      const key = drag.kind === 'tri45-rotate' ? 'triangle45' : 'triangle90';
      setInstruments((prev) => {
        let ang = Math.atan2(wp.y - prev[key].y, wp.x - prev[key].x);
        if (e.shiftKey) {
          const deg = Math.round((ang * 180) / Math.PI / 15) * 15;
          ang = (deg * Math.PI) / 180;
        }
        return { ...prev, [key]: { ...prev[key], angle: ang } };
      });
    } else if (drag.kind === 'compass-move') {
      setInstruments((prev) => ({
        ...prev,
        compass: { ...prev.compass, cx: wp.x - drag.offset.x, cy: wp.y - drag.offset.y },
      }));
    } else if (drag.kind === 'compass-radius') {
      setInstruments((prev) => {
        const r = Math.max(20, Math.hypot(wp.x - prev.compass.cx, wp.y - prev.compass.cy));
        const ang = Math.atan2(wp.y - prev.compass.cy, wp.x - prev.compass.cx);
        return { ...prev, compass: { ...prev.compass, radiusPx: r, angle: ang } };
      });
    } else if (drag.kind === 'compass-draw') {
      const ang = Math.atan2(wp.y - instruments.compass.cy, wp.x - instruments.compass.cx);
      setDrag({ ...drag, currentAngle: ang });
      setInstruments((prev) => ({ ...prev, compass: { ...prev.compass, angle: ang } }));
    } else if (drag.kind === 'protractor-move') {
      setInstruments((prev) => ({
        ...prev,
        protractor: { ...prev.protractor, cx: wp.x - drag.offset.x, cy: wp.y - drag.offset.y },
      }));
    } else if (drag.kind === 'protractor-rotate') {
      setInstruments((prev) => {
        let ang = Math.atan2(wp.y - prev.protractor.cy, wp.x - prev.protractor.cx);
        if (e.shiftKey) {
          const deg = Math.round((ang * 180) / Math.PI / 15) * 15;
          ang = (deg * Math.PI) / 180;
        }
        return { ...prev, protractor: { ...prev.protractor, angle: ang } };
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    if (drag.kind === 'compass-draw') {
      const diff = Math.abs(drag.currentAngle - drag.startAngle);
      if (diff > 0.04) {
        let sa = drag.startAngle;
        let ea = drag.currentAngle;
        // Draw shortest arc or full direction
        if (ea < sa) {
          const tmp = sa;
          sa = ea;
          ea = tmp;
        }
        onDrawCompassArc(
          instruments.compass.cx,
          instruments.compass.cy,
          instruments.compass.radiusPx,
          sa,
          ea
        );
      }
    }
    try {
      (e.target as Element).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDrag(null);
  };

  const startDrag = (mode: DragMode, e: React.PointerEvent) => {
    e.stopPropagation();
    try {
      (e.target as Element).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDrag(mode);
  };

  const { ruler, triangle45, triangle90, compass, protractor } = instruments;

  return (
    <svg
      ref={svgRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* RULER */}
      {ruler.visible && (() => {
        const origin = worldToScreen({ x: ruler.x, y: ruler.y }, camera);
        const lenPx = ruler.lengthCm * PX_PER_CM * camera.zoom;
        const heightPx = 56 * Math.max(0.7, Math.min(1.3, camera.zoom));
        const deg = Math.round((ruler.angle * 180) / Math.PI);
        const ticks: React.ReactNode[] = [];
        const totalMm = ruler.lengthCm * 10;
        for (let mm = 0; mm <= totalMm; mm++) {
          const x = (mm / 10) * PX_PER_CM * camera.zoom;
          const isCm = mm % 10 === 0;
          const isHalf = mm % 5 === 0;
          const th = isCm ? 16 : isHalf ? 11 : 6;
          ticks.push(
            <line
              key={mm}
              x1={x}
              y1={0}
              x2={x}
              y2={th}
              stroke="#78350f"
              strokeWidth={isCm ? 1.5 : 0.8}
            />
          );
          if (isCm && mm / 10 < ruler.lengthCm) {
            ticks.push(
              <text
                key={`t-${mm}`}
                x={x + 2}
                y={28}
                fontSize={10}
                fontWeight="600"
                fill="#78350f"
              >
                {mm / 10}
              </text>
            );
          }
        }

        return (
          <g
            transform={`translate(${origin.x}, ${origin.y}) rotate(${(ruler.angle * 180) / Math.PI})`}
            className="pointer-events-auto cursor-move"
          >
            <rect
              x={0}
              y={0}
              width={lenPx}
              height={heightPx}
              rx={4}
              fill="rgba(254, 243, 199, 0.84)"
              stroke="#b45309"
              strokeWidth={1.8}
              onPointerDown={(e) => {
                const wp = getWorldPos(e);
                startDrag({ kind: 'ruler-move', offset: { x: wp.x - ruler.x, y: wp.y - ruler.y } }, e);
              }}
            />
            {ticks}
            <text x={lenPx / 2} y={heightPx - 10} textAnchor="middle" fontSize={11} fill="#92400e" fontWeight="600">
              {t.ruler} ({deg}°)
            </text>
            {/* Rotate handle */}
            <circle
              cx={lenPx - 14}
              cy={heightPx / 2}
              r={10}
              fill="#f59e0b"
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-grab"
              onPointerDown={(e) => startDrag({ kind: 'ruler-rotate' }, e)}
            />
          </g>
        );
      })()}

      {/* TRIANGLE 45 */}
      {triangle45.visible && (() => {
        const origin = worldToScreen({ x: triangle45.x, y: triangle45.y }, camera);
        const leg = triangle45.sizeCm * PX_PER_CM * camera.zoom;
        const inner = leg * 0.22;
        const deg = Math.round((triangle45.angle * 180) / Math.PI);
        return (
          <g
            transform={`translate(${origin.x}, ${origin.y}) rotate(${(triangle45.angle * 180) / Math.PI})`}
            className="pointer-events-auto cursor-move"
          >
            <path
              d={`M 0 0 L ${leg} 0 L 0 ${leg} Z M ${inner} ${inner} L ${leg - inner * 2.2} ${inner} L ${inner} ${leg - inner * 2.2} Z`}
              fillRule="evenodd"
              fill="rgba(186, 230, 253, 0.72)"
              stroke="#0284c7"
              strokeWidth={2}
              onPointerDown={(e) => {
                const wp = getWorldPos(e);
                startDrag(
                  { kind: 'tri45-move', offset: { x: wp.x - triangle45.x, y: wp.y - triangle45.y } },
                  e
                );
              }}
            />
            <text x={leg * 0.22} y={leg * 0.16} fontSize={11} fontWeight="700" fill="#0369a1">
              45° ({deg}°)
            </text>
            <circle
              cx={leg - 18}
              cy={12}
              r={9}
              fill="#0284c7"
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-grab"
              onPointerDown={(e) => startDrag({ kind: 'tri45-rotate' }, e)}
            />
          </g>
        );
      })()}

      {/* TRIANGLE 30-60-90 */}
      {triangle90.visible && (() => {
        const origin = worldToScreen({ x: triangle90.x, y: triangle90.y }, camera);
        const base = triangle90.sizeCm * PX_PER_CM * camera.zoom;
        const height = base * Math.tan(Math.PI / 3);
        const inner = base * 0.2;
        const deg = Math.round((triangle90.angle * 180) / Math.PI);
        return (
          <g
            transform={`translate(${origin.x}, ${origin.y}) rotate(${(triangle90.angle * 180) / Math.PI})`}
            className="pointer-events-auto cursor-move"
          >
            <path
              d={`M 0 0 L ${base} 0 L 0 ${height} Z M ${inner} ${inner} L ${base - inner * 2} ${inner} L ${inner} ${height - inner * 2.5} Z`}
              fillRule="evenodd"
              fill="rgba(199, 210, 254, 0.72)"
              stroke="#4f46e5"
              strokeWidth={2}
              onPointerDown={(e) => {
                const wp = getWorldPos(e);
                startDrag(
                  { kind: 'tri90-move', offset: { x: wp.x - triangle90.x, y: wp.y - triangle90.y } },
                  e
                );
              }}
            />
            <text x={base * 0.22} y={base * 0.16} fontSize={11} fontWeight="700" fill="#3730a3">
              30°/60° ({deg}°)
            </text>
            <circle
              cx={base - 18}
              cy={12}
              r={9}
              fill="#4f46e5"
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-grab"
              onPointerDown={(e) => startDrag({ kind: 'tri90-rotate' }, e)}
            />
          </g>
        );
      })()}

      {/* PROTRACTOR */}
      {protractor.visible && (() => {
        const c = worldToScreen({ x: protractor.cx, y: protractor.cy }, camera);
        const r = protractor.radiusPx * camera.zoom;
        const ticks: React.ReactNode[] = [];
        for (let deg = 0; deg <= 180; deg += 5) {
          const rad = (-deg * Math.PI) / 180;
          const isMajor = deg % 30 === 0;
          const isMid = deg % 10 === 0;
          const innerR = r - (isMajor ? 16 : isMid ? 11 : 6);
          ticks.push(
            <line
              key={deg}
              x1={Math.cos(rad) * innerR}
              y1={Math.sin(rad) * innerR}
              x2={Math.cos(rad) * r}
              y2={Math.sin(rad) * r}
              stroke="#0f766e"
              strokeWidth={isMajor ? 1.5 : 0.8}
            />
          );
          if (isMajor) {
            ticks.push(
              <text
                key={`pt-${deg}`}
                x={Math.cos(rad) * (r - 26)}
                y={Math.sin(rad) * (r - 26)}
                fontSize={9}
                fontWeight="700"
                fill="#115e59"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {deg}°
              </text>
            );
          }
        }

        const presets = [30, 45, 60, 90, 120];
        return (
          <g
            transform={`translate(${c.x}, ${c.y}) rotate(${(protractor.angle * 180) / Math.PI})`}
            className="pointer-events-auto"
          >
            <path
              d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0 Z`}
              fill="rgba(204, 251, 241, 0.72)"
              stroke="#0d9488"
              strokeWidth={2}
              className="cursor-move"
              onPointerDown={(e) => {
                const wp = getWorldPos(e);
                startDrag(
                  {
                    kind: 'protractor-move',
                    offset: { x: wp.x - protractor.cx, y: wp.y - protractor.cy },
                  },
                  e
                );
              }}
            />
            {ticks}
            {/* Center crosshair */}
            <circle cx={0} cy={0} r={5} fill="#0d9488" />
            {/* Rotate handle */}
            <circle
              cx={r - 12}
              cy={-12}
              r={9}
              fill="#0d9488"
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-grab"
              onPointerDown={(e) => startDrag({ kind: 'protractor-rotate' }, e)}
            />
            {/* Quick angle preset pills */}
            {presets.map((deg, idx) => (
              <g
                key={deg}
                transform={`translate(${-80 + idx * 40}, 20)`}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  onDrawProtractorAngle(protractor.cx, protractor.cy, protractor.angle, deg);
                }}
              >
                <rect x={-16} y={-10} width={32} height={20} rx={6} fill="#0f766e" />
                <text x={0} y={4} textAnchor="middle" fontSize={10} fill="#ffffff" fontWeight="600">
                  {deg}°
                </text>
              </g>
            ))}
          </g>
        );
      })()}

      {/* COMPASS */}
      {compass.visible && (() => {
        const c = worldToScreen({ x: compass.cx, y: compass.cy }, camera);
        const r = compass.radiusPx * camera.zoom;
        const px = c.x + Math.cos(compass.angle) * r;
        const py = c.y + Math.sin(compass.angle) * r;
        const midX = (c.x + px) / 2 + Math.sin(compass.angle) * 55;
        const midY = (c.y + py) / 2 - Math.cos(compass.angle) * 55;
        const rCm = formatSrNumber(compass.radiusPx / PX_PER_CM, 1);

        return (
          <g className="pointer-events-auto">
            {/* Live graphite arc preview while dragging */}
            {drag?.kind === 'compass-draw' && (
              <circle
                cx={c.x}
                cy={c.y}
                r={r}
                fill="none"
                stroke="#2563eb"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
            )}

            {/* Compass legs */}
            <line x1={c.x} y1={c.y} x2={midX} y2={midY} stroke="#334155" strokeWidth={5} strokeLinecap="round" />
            <line x1={px} y1={py} x2={midX} y2={midY} stroke="#334155" strokeWidth={5} strokeLinecap="round" />
            <circle cx={midX} cy={midY} r={8} fill="#475569" stroke="#ffffff" strokeWidth={2} />

            {/* Needle pivot */}
            <circle
              cx={c.x}
              cy={c.y}
              r={10}
              fill="#dc2626"
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-move"
              onPointerDown={(e) => {
                const wp = getWorldPos(e);
                startDrag(
                  { kind: 'compass-move', offset: { x: wp.x - compass.cx, y: wp.y - compass.cy } },
                  e
                );
              }}
            />

            {/* Pencil tip (drag to draw arc!) */}
            <circle
              cx={px}
              cy={py}
              r={11}
              fill="#2563eb"
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-crosshair"
              onPointerDown={(e) =>
                startDrag({ kind: 'compass-draw', startAngle: compass.angle, currentAngle: compass.angle }, e)
              }
            />

            {/* Radius resize handle slightly inside pencil tip */}
            <circle
              cx={c.x + Math.cos(compass.angle) * (r * 0.65)}
              cy={c.y + Math.sin(compass.angle) * (r * 0.65)}
              r={8}
              fill="#f59e0b"
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-ew-resize"
              onPointerDown={(e) => startDrag({ kind: 'compass-radius' }, e)}
            />

            {/* Radius badge & quick actions */}
            <g transform={`translate(${midX}, ${midY - 26})`}>
              <rect x={-48} y={-12} width={96} height={22} rx={6} fill="#1e293b" />
              <text x={0} y={3} textAnchor="middle" fontSize={11} fill="#ffffff" fontWeight="600">
                r = {rCm} {t.cm}
              </text>
            </g>

            {/* Full circle & Transfer radius buttons */}
            <g
              transform={`translate(${c.x - 42}, ${c.y + 28})`}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onDrawCompassCircle(compass.cx, compass.cy, compass.radiusPx);
              }}
            >
              <rect x={-36} y={-11} width={72} height={22} rx={6} fill="#2563eb" />
              <text x={0} y={3} textAnchor="middle" fontSize={10} fill="#ffffff" fontWeight="600">
                {t.drawFullCircle}
              </text>
            </g>
            <g
              transform={`translate(${c.x + 48}, ${c.y + 28})`}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onTransferRadiusRequest();
              }}
            >
              <rect x={-46} y={-11} width={92} height={22} rx={6} fill="#0f766e" />
              <text x={0} y={3} textAnchor="middle" fontSize={10} fill="#ffffff" fontWeight="600">
                {t.transferRadius}
              </text>
            </g>
          </g>
        );
      })()}
    </svg>
  );
};
