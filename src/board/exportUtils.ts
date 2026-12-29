import { formatSrNumber } from '../i18n';
import { getSegmentExtensions } from './geometry';
import {
  createLabelPlacementContext,
  getSegmentEndpointPreferredAngles,
  getVertexPreferredAngles,
} from './labelPlacement';
import { renderBackground, renderBoardObjects } from './renderer';
import {
  ArrowHeadStyle,
  BackgroundType,
  BoardObject,
  BoardPage,
  Camera,
  PointLabelEntry,
  PX_PER_CM,
} from './types';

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

function svgArrowTip(
  x: number,
  y: number,
  angle: number,
  size: number,
  style: ArrowHeadStyle,
  color: string,
  width: number
): string {
  if (style === 'none') return '';
  if (style === 'triangle') {
    const x1 = x - size * Math.cos(angle - Math.PI / 6);
    const y1 = y - size * Math.sin(angle - Math.PI / 6);
    const x2 = x - size * Math.cos(angle + Math.PI / 6);
    const y2 = y - size * Math.sin(angle + Math.PI / 6);
    return `<polygon points="${x.toFixed(2)},${y.toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}" fill="${color}" />`;
  }
  if (style === 'open') {
    const x1 = x - size * Math.cos(angle - Math.PI / 6);
    const y1 = y - size * Math.sin(angle - Math.PI / 6);
    const x2 = x - size * Math.cos(angle + Math.PI / 6);
    const y2 = y - size * Math.sin(angle + Math.PI / 6);
    return `<polyline points="${x1.toFixed(2)},${y1.toFixed(2)} ${x.toFixed(2)},${y.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" />`;
  }
  if (style === 'dot') {
    const r = Math.max(3.5, size * 0.34);
    return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="${color}" />`;
  }
  if (style === 'bar') {
    const half = size * 0.55;
    const px = -Math.sin(angle) * half;
    const py = Math.cos(angle) * half;
    return `<line x1="${(x - px).toFixed(2)}" y1="${(y - py).toFixed(2)}" x2="${(x + px).toFixed(2)}" y2="${(y + py).toFixed(2)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" />`;
  }
  if (style === 'diamond') {
    const back = size * 1.15;
    const mid = back * 0.5;
    const hw = size * 0.38;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const nx = -uy;
    const ny = ux;
    const p1 = `${(x - ux * mid + nx * hw).toFixed(2)},${(y - uy * mid + ny * hw).toFixed(2)}`;
    const p2 = `${(x - ux * back).toFixed(2)},${(y - uy * back).toFixed(2)}`;
    const p3 = `${(x - ux * mid - nx * hw).toFixed(2)},${(y - uy * mid - ny * hw).toFixed(2)}`;
    return `<polygon points="${x.toFixed(2)},${y.toFixed(2)} ${p1} ${p2} ${p3}" fill="${color}" />`;
  }
  return '';
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function approxPointLabelWidth(entry: PointLabelEntry): number {
  return Math.max(10, entry.label.length * 10 + (entry.subIndex ? entry.subIndex.length * 6.5 : 0));
}

function svgPointLabel(entry: PointLabelEntry, x: number, y: number, color: string): string {
  const subPart = entry.subIndex
    ? `<tspan dy="4" font-size="10.5">${escapeXml(entry.subIndex)}</tspan>`
    : '';
  return `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" fill="${color}" font-family="sans-serif" font-size="15" font-weight="bold" text-anchor="middle" dominant-baseline="central">${escapeXml(entry.label)}${subPart}</text>`;
}

export function buildPageSvgString(
  objects: BoardObject[],
  camera: Camera,
  width: number,
  height: number
): string {
  const placement = createLabelPlacementContext(objects);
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
        const entry: PointLabelEntry = { label: obj.label, subIndex: obj.subIndex };
        const pos = placement.placePointLabel(
          { x: obj.x, y: obj.y },
          approxPointLabelWidth(entry),
          15,
          { minRadius: (obj.radius ?? 4.5) + 10 }
        );
        parts.push(svgPointLabel(entry, pos.x, pos.y, obj.color));
      }
    } else if (obj.type === 'segment') {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const arrowSize = Math.max(10, obj.width * 3.5);
      const startArrowStyle: ArrowHeadStyle =
        obj.kind === 'arrow' ? (obj.startArrow ?? 'none') : 'none';
      const endArrowStyle: ArrowHeadStyle =
        obj.kind === 'arrow' ? (obj.endArrow ?? 'triangle') : 'none';
      const { extendStart, extendEnd } = getSegmentExtensions(obj);
      let sx = obj.x1;
      let sy = obj.y1;
      let ex = obj.x2;
      let ey = obj.y2;
      if (extendStart && len > 0.1) {
        sx = obj.x1 - (dx / len) * 5000;
        sy = obj.y1 - (dy / len) * 5000;
      } else if (
        obj.kind === 'arrow' &&
        (startArrowStyle === 'triangle' || startArrowStyle === 'diamond') &&
        len > arrowSize * 1.5
      ) {
        const trim = arrowSize * 0.45;
        sx = obj.x1 + (dx / len) * trim;
        sy = obj.y1 + (dy / len) * trim;
      }
      if (extendEnd && len > 0.1) {
        ex = obj.x1 + (dx / len) * 5000;
        ey = obj.y1 + (dy / len) * 5000;
      } else if (
        obj.kind === 'arrow' &&
        (endArrowStyle === 'triangle' || endArrowStyle === 'diamond') &&
        len > arrowSize * 1.5
      ) {
        const trim = arrowSize * 0.45;
        ex = obj.x2 - (dx / len) * trim;
        ey = obj.y2 - (dy / len) * trim;
      }
      parts.push(
        `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${obj.color}" stroke-width="${obj.width}" stroke-linecap="round"${dash} />`
      );
      if (obj.showEndpoints) {
        const dotR = Math.max(3.5, obj.width * 1.35);
        if (!extendStart && startArrowStyle === 'none') {
          parts.push(`<circle cx="${obj.x1}" cy="${obj.y1}" r="${dotR}" fill="${obj.color}" />`);
        }
        if (!extendEnd && endArrowStyle === 'none') {
          parts.push(`<circle cx="${obj.x2}" cy="${obj.y2}" r="${dotR}" fill="${obj.color}" />`);
        }
      }
      if (obj.kind === 'arrow' && len > 1) {
        if (startArrowStyle !== 'none') {
          parts.push(svgArrowTip(obj.x1, obj.y1, angle + Math.PI, arrowSize, startArrowStyle, obj.color, obj.width));
        }
        if (endArrowStyle !== 'none') {
          parts.push(svgArrowTip(obj.x2, obj.y2, angle, arrowSize, endArrowStyle, obj.color, obj.width));
        }
      }
      if (obj.showEndpointLabels && obj.endpointLabels && obj.endpointLabels.length > 0) {
        const dotR = obj.showEndpoints ? Math.max(3.5, obj.width * 1.35) : 3;
        const p1 = { x: obj.x1, y: obj.y1 };
        const p2 = { x: obj.x2, y: obj.y2 };
        if (obj.endpointLabels[0]?.label) {
          const pos1 = placement.placePointLabel(p1, approxPointLabelWidth(obj.endpointLabels[0]), 15, {
            preferredAngles: getSegmentEndpointPreferredAngles(p1, p2, extendStart),
            minRadius: dotR + 11,
          });
          parts.push(svgPointLabel(obj.endpointLabels[0], pos1.x, pos1.y, obj.color));
        }
        if (obj.endpointLabels[1]?.label) {
          const pos2 = placement.placePointLabel(p2, approxPointLabelWidth(obj.endpointLabels[1]), 15, {
            preferredAngles: getSegmentEndpointPreferredAngles(p2, p1, extendEnd),
            minRadius: dotR + 11,
          });
          parts.push(svgPointLabel(obj.endpointLabels[1], pos2.x, pos2.y, obj.color));
        }
      }
      if (obj.showLength && len > 1) {
        const cmVal = formatSrNumber(len / PX_PER_CM, 1);
        const text = `${cmVal} cm`;
        const pos = placement.placeEdgeLabel({ x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }, text.length * 7.5, 14, {
          offset: Math.max(16, obj.width / 2 + 13),
          preferredSide: 1,
        });
        parts.push(
          `<text x="${pos.x.toFixed(2)}" y="${pos.y.toFixed(2)}" fill="${obj.color}" font-family="sans-serif" font-size="13" text-anchor="middle" dominant-baseline="central">${text}</text>`
        );
      }
      if (obj.kind === 'arrow' && obj.showVectorLabel && obj.vectorLabel && len > 1) {
        const ny = dx / len;
        const preferredSide: 1 | -1 = obj.showLength ? -1 : ny <= 0 ? 1 : -1;
        const approxW = Math.max(10, obj.vectorLabel.trim().length * 9.5 + (obj.vectorSubIndex?.trim().length ?? 0) * 6);
        const pos = placement.placeEdgeLabel({ x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }, approxW, 22, {
          offset: Math.max(20, obj.width / 2 + 16),
          preferredSide,
        });
        const lx = pos.x;
        const ly = pos.y;
        const base = escapeXml(obj.vectorLabel.trim());
        const sub = obj.vectorSubIndex ? `<tspan dy="4" font-size="11" font-style="normal">${escapeXml(obj.vectorSubIndex.trim())}</tspan>` : '';
        const arrowW = Math.max(10, obj.vectorLabel.trim().length * 9.5);
        parts.push(
          `<text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" fill="${obj.color}" font-family="serif" font-style="italic" font-weight="bold" font-size="16" text-anchor="middle" dominant-baseline="central">${base}${sub}</text>`
        );
        const ax1 = lx - arrowW / 2 - 1;
        const ax2 = lx + arrowW / 2 + 2;
        const ay = ly - 11.5;
        parts.push(
          `<path d="M ${ax1.toFixed(2)} ${ay.toFixed(2)} L ${ax2.toFixed(2)} ${ay.toFixed(2)} M ${(ax2 - 3.5).toFixed(2)} ${(ay - 2.6).toFixed(2)} L ${ax2.toFixed(2)} ${ay.toFixed(2)} L ${(ax2 - 3.5).toFixed(2)} ${(ay + 2.6).toFixed(2)}" fill="none" stroke="${obj.color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />`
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
      if (obj.showEndpointLabels && obj.endpointLabels && obj.endpointLabels.length > 0) {
        const dotR = obj.showEndpoints ? Math.max(3.5, obj.width * 1.35) : 3;
        for (let i = 0; i < obj.points.length; i++) {
          const entry = obj.endpointLabels[i];
          if (!entry?.label) continue;
          const pos = placement.placePointLabel(obj.points[i], approxPointLabelWidth(entry), 15, {
            preferredAngles: getVertexPreferredAngles(obj.points, i, Boolean(obj.closed)),
            polygonPoints: obj.closed ? obj.points : undefined,
            minRadius: dotR + 12,
          });
          parts.push(svgPointLabel(entry, pos.x, pos.y, obj.color));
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
      if (obj.showEndpoints) {
        const dotR = Math.max(3.5, obj.width * 1.35);
        for (const p of obj.points) {
          parts.push(`<circle cx="${p.x}" cy="${p.y}" r="${dotR}" fill="${obj.color}" />`);
        }
      }
      if (obj.showEndpointLabels && obj.vertexLabels && obj.vertexLabels.length > 0) {
        const dotR = obj.showEndpoints ? Math.max(3.5, obj.width * 1.35) : 3;
        for (let i = 0; i < obj.points.length; i++) {
          const entry = obj.vertexLabels[i];
          if (!entry?.label) continue;
          const pos = placement.placePointLabel(obj.points[i], approxPointLabelWidth(entry), 15, {
            preferredAngles: getVertexPreferredAngles(obj.points, i, true),
            polygonPoints: obj.points,
            minRadius: dotR + 12,
          });
          parts.push(svgPointLabel(entry, pos.x, pos.y, obj.color));
        }
      }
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
  return parts.join('\n');
}

export function exportPageToSvg(
  objects: BoardObject[],
  camera: Camera,
  width: number,
  height: number,
  filename = 'matematicka-tabla.svg'
) {
  const svg = buildPageSvgString(objects, camera, width, height);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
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
