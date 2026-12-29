import { formatSrNumber } from '../i18n';
import { getSegmentExtensions } from './geometry';
import { renderBackground, renderBoardObjects } from './renderer';
import { BackgroundType, BoardObject, BoardPage, Camera, PX_PER_CM } from './types';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportPageToPng(
  objects: BoardObject[],
  camera: Camera,
  background: BackgroundType,
  width: number,
  height: number,
  filename = 'matematicka-tabla.png'
) {
  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);
  renderBackground(ctx, width, height, camera, background);
  renderBoardObjects(ctx, objects, camera, null);

  canvas.toBlob((blob) => {
    if (blob) triggerDownload(blob, filename);
  }, 'image/png');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportPageToSvg(
  objects: BoardObject[],
  camera: Camera,
  width: number,
  height: number,
  filename = 'matematicka-tabla.svg'
) {
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
  );
  parts.push(`<rect width="100%" height="100%" fill="#ffffff" />`);
  parts.push(`<g transform="translate(${camera.x},${camera.y}) scale(${camera.zoom})">`);

  for (const obj of objects) {
    const dash = obj.dashed ? ' stroke-dasharray="8 6"' : '';
    if (obj.type === 'freehand' && obj.points.length > 0) {
      const d = obj.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ');
      parts.push(
        `<path d="${d}" fill="none" stroke="${obj.color}" stroke-width="${obj.width}" stroke-linecap="round" stroke-linejoin="round"${dash} />`
      );
    } else if (obj.type === 'point') {
      parts.push(
        `<circle cx="${obj.x}" cy="${obj.y}" r="${obj.radius ?? 4.5}" fill="${obj.color}" />`
      );
      if (obj.label) {
        const subPart = obj.subIndex
          ? `<tspan dy="4" font-size="10.5">${escapeXml(obj.subIndex)}</tspan>`
          : '';
        parts.push(
          `<text x="${obj.x + 8}" y="${obj.y - 8}" fill="${obj.color}" font-family="sans-serif" font-size="15" font-weight="bold">${escapeXml(obj.label)}${subPart}</text>`
        );
      }
    } else if (obj.type === 'segment') {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy);
      const { extendStart, extendEnd } = getSegmentExtensions(obj);
      let sx = obj.x1;
      let sy = obj.y1;
      let ex = obj.x2;
      let ey = obj.y2;
      if (extendStart && len > 0.1) {
        sx = obj.x1 - (dx / len) * 5000;
        sy = obj.y1 - (dy / len) * 5000;
      }
      if (extendEnd && len > 0.1) {
        ex = obj.x1 + (dx / len) * 5000;
        ey = obj.y1 + (dy / len) * 5000;
      }
      parts.push(
        `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${obj.color}" stroke-width="${obj.width}" stroke-linecap="round"${dash} />`
      );
      if (obj.showEndpoints) {
        const dotR = Math.max(3.5, obj.width * 1.35);
        if (!extendStart) {
          parts.push(`<circle cx="${obj.x1}" cy="${obj.y1}" r="${dotR}" fill="${obj.color}" />`);
        }
        if (!extendEnd && obj.kind !== 'arrow') {
          parts.push(`<circle cx="${obj.x2}" cy="${obj.y2}" r="${dotR}" fill="${obj.color}" />`);
        }
      }
      if (obj.showLength) {
        const cmVal = formatSrNumber(len / PX_PER_CM, 1);
        const mx = (obj.x1 + obj.x2) / 2;
        const my = (obj.y1 + obj.y2) / 2 - 12;
        parts.push(
          `<text x="${mx}" y="${my}" fill="${obj.color}" font-family="sans-serif" font-size="13" text-anchor="middle">${cmVal} cm</text>`
        );
      }
    } else if (obj.type === 'polyline' && obj.points.length >= 2) {
      const pts = obj.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      parts.push(
        obj.closed
          ? `<polygon points="${pts}" fill="none" stroke="${obj.color}" stroke-width="${obj.width}"${dash} />`
          : `<polyline points="${pts}" fill="none" stroke="${obj.color}" stroke-width="${obj.width}" stroke-linecap="round" stroke-linejoin="round"${dash} />`
      );
      if (obj.showEndpoints) {
        const dotR = Math.max(3.5, obj.width * 1.35);
        for (const p of obj.points) {
          parts.push(`<circle cx="${p.x}" cy="${p.y}" r="${dotR}" fill="${obj.color}" />`);
        }
      }
    } else if (obj.type === 'circle') {
      parts.push(
        `<circle cx="${obj.cx}" cy="${obj.cy}" r="${obj.r}" fill="${obj.fillColor ?? 'none'}" stroke="${obj.color}" stroke-width="${obj.width}"${dash} />`
      );
    } else if (obj.type === 'ellipse') {
      parts.push(
        `<ellipse cx="${obj.cx}" cy="${obj.cy}" rx="${obj.rx}" ry="${obj.ry}" fill="${obj.fillColor ?? 'none'}" stroke="${obj.color}" stroke-width="${obj.width}"${dash} />`
      );
    } else if (obj.type === 'rectangle') {
      parts.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.w}" height="${obj.h}" fill="${obj.fillColor ?? 'none'}" stroke="${obj.color}" stroke-width="${obj.width}"${dash} />`
      );
    } else if (obj.type === 'polygon' && obj.points.length >= 2) {
      const pts = obj.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      parts.push(
        `<polygon points="${pts}" fill="${obj.fillColor ?? 'none'}" stroke="${obj.color}" stroke-width="${obj.width}"${dash} />`
      );
    } else if (obj.type === 'text') {
      const ff = escapeXml(obj.fontFamily ?? 'sans-serif');
      const fw = obj.fontWeight ?? 'normal';
      const fs = obj.fontStyle ?? 'normal';
      const td = obj.textDecoration ?? 'none';
      parts.push(
        `<text x="${obj.x}" y="${obj.y + obj.fontSize}" fill="${obj.color}" font-family="${ff}" font-size="${obj.fontSize}" font-weight="${fw}" font-style="${fs}" text-decoration="${td}">${escapeXml(obj.text)}</text>`
      );
    } else if (obj.type === 'image') {
      parts.push(
        `<image href="${obj.dataUrl}" x="${obj.x}" y="${obj.y}" width="${obj.imgWidth}" height="${obj.imgHeight}" />`
      );
    }
  }

  parts.push(`</g></svg>`);
  const blob = new Blob([parts.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, filename);
}

export function exportBoardToJson(pages: BoardPage[], filename = 'matematicka-tabla.json') {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    pages,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, filename);
}
