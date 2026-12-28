import React from 'react';
import katex from 'katex';
import { worldToScreen } from '../board/geometry';
import { BoardObject, Camera, TextObj } from '../board/types';

interface KatexOverlayProps {
  objects: BoardObject[];
  camera: Camera;
  selectedId: string | null;
}

export const KatexOverlay: React.FC<KatexOverlayProps> = ({ objects, camera, selectedId }) => {
  const textObjects = objects.filter((o): o is TextObj => o.type === 'text');
  if (textObjects.length === 0) return null;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
      {textObjects.map((obj) => {
        const sp = worldToScreen({ x: obj.x, y: obj.y }, camera);
        const isSelected = obj.id === selectedId;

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
              transform: `translate(0, -50%) scale(${camera.zoom})`,
              transformOrigin: 'left center',
              color: obj.color,
              fontSize: `${obj.fontSize}px`,
            }}
            className={`px-1.5 py-0.5 rounded whitespace-nowrap ${
              isSelected ? 'ring-2 ring-blue-500 bg-blue-50/60' : ''
            }`}
          >
            {obj.isKatex ? (
              <span dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <span className="font-medium">{obj.text}</span>
            )}
          </div>
        );
      })}
    </div>
  );
};
