import React from 'react';
import katex from 'katex';
import { worldToScreen } from '../board/geometry';
import { BoardObject, Camera, TextObj } from '../board/types';

interface KatexOverlayProps {
  objects: BoardObject[];
  camera: Camera;
  selectedIds: string[];
  editingId?: string | null;
}

export const KatexOverlay: React.FC<KatexOverlayProps> = ({
  objects,
  camera,
  selectedIds,
  editingId,
}) => {
  const textObjects = objects.filter(
    (o): o is TextObj => o.type === 'text' && o.visible !== false && o.id !== editingId
  );
  if (textObjects.length === 0) return null;

  const selectedSet = new Set(selectedIds);
  const maskedObjects = textObjects.filter((o) => o.eraseStrokes && o.eraseStrokes.length > 0);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
      {maskedObjects.length > 0 && (
        <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
          <defs>
            {maskedObjects.map((obj) => (
              <mask
                key={obj.id}
                id={`erase-mask-${obj.id}`}
                maskUnits="userSpaceOnUse"
                maskContentUnits="userSpaceOnUse"
                x="-500"
                y="-500"
                width="4000"
                height="4000"
              >
                <rect x="-500" y="-500" width="4000" height="4000" fill="white" />
                {obj.eraseStrokes!.map((es, idx) => {
                  if (es.points.length === 0) return null;
                  if (es.points.length === 1) {
                    return (
                      <circle
                        key={idx}
                        cx={es.points[0].x - obj.x}
                        cy={es.points[0].y - obj.y}
                        r={es.radius}
                        fill="black"
                      />
                    );
                  }
                  const d = es.points
                    .map(
                      (p, pIdx) =>
                        `${pIdx === 0 ? 'M' : 'L'} ${(p.x - obj.x).toFixed(2)} ${(p.y - obj.y).toFixed(2)}`
                    )
                    .join(' ');
                  return (
                    <path
                      key={idx}
                      d={d}
                      fill="none"
                      stroke="black"
                      strokeWidth={es.radius * 2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}
              </mask>
            ))}
          </defs>
        </svg>
      )}
      {textObjects.map((obj) => {
        const sp = worldToScreen({ x: obj.x, y: obj.y }, camera);
        const isSelected = selectedSet.has(obj.id);
        const hasMask = Boolean(obj.eraseStrokes && obj.eraseStrokes.length > 0);

        let html = '';
        if (obj.isKatex) {
          try {
            html = katex.renderToString(obj.text, {
              throwOnError: false,
              displayMode: false,
            });
          } catch {
            html = obj.text;
          }
        }

        return (
          <div
            key={obj.id}
            style={{
              position: 'absolute',
              left: sp.x,
              top: sp.y,
              transform: `scale(${camera.zoom})`,
              transformOrigin: 'top left',
              color: obj.color,
              fontSize: `${obj.fontSize}px`,
              fontFamily: obj.isKatex ? undefined : obj.fontFamily,
              fontWeight: obj.isKatex ? undefined : obj.fontWeight ?? 'normal',
              fontStyle: obj.isKatex ? undefined : obj.fontStyle ?? 'normal',
              textDecoration: obj.isKatex ? undefined : obj.textDecoration ?? 'none',
              textAlign: obj.isKatex ? undefined : obj.textAlign ?? 'left',
              backgroundColor: obj.isKatex ? undefined : obj.backgroundColor,
              lineHeight: obj.isKatex ? undefined : 1.35,
              opacity: obj.opacity ?? 1,
              ...(hasMask
                ? {
                    maskImage: `url(#erase-mask-${obj.id})`,
                    WebkitMaskImage: `url(#erase-mask-${obj.id})`,
                  }
                : {}),
            }}
            className={`px-1.5 py-0.5 rounded ${
              obj.isKatex ? 'whitespace-pre-wrap' : 'whitespace-pre'
            } ${isSelected ? 'ring-2 ring-blue-500 bg-blue-50/60' : ''}`}
          >
            {obj.isKatex ? (
              <span dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <span>{obj.text}</span>
            )}
          </div>
        );
      })}
    </div>
  );
};
