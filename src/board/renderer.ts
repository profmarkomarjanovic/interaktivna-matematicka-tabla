import { formatSrNumber } from '../i18n';
import {
  AlignmentGuide,
  getEditableVertices,
  getSegmentExtendHandles,
  getSegmentExtensions,
  getSelectionBounds,
} from './geometry';
import {
  ArrowHeadStyle,
  BBox,
  BackgroundType,
  BoardObject,
  Camera,
  PointLabelEntry,
  PX_PER_CM,
  PX_PER_MM,
  SegmentObj,
  SnapResult,
  Vec2,
} from './types';
import {
  createLabelPlacementContext,
  getSegmentEndpointPreferredAngles,
  getVertexPreferredAngles,
  LabelPlacementContext,
} from './labelPlacement';
import { computePenStrokeWidth } from './penSettings';

const imageCache = new Map<string, HTMLImageElement>();

function getCachedImage(dataUrl: string, onLoad?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(dataUrl);
  if (existing) {
    return existing.complete ? existing : null;
  }
  const img = new Image();
  img.onload = () => {
    if (onLoad) onLoad();
  };
  img.src = dataUrl;
  imageCache.set(dataUrl, img);
  return null;
}

export function renderBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cam: Camera,
  bg: BackgroundType
) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  if (bg === 'white') return;

  const worldLeft = -cam.x / cam.zoom;
  const worldTop = -cam.y / cam.zoom;
  const worldRight = (width - cam.x) / cam.zoom;
  const worldBottom = (height - cam.y) / cam.zoom;

  const drawGridLines = (step: number, color: string, lineWidth: number) => {
    if (step * cam.zoom < 4) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    const startX = Math.floor(worldLeft / step) * step;
    const startY = Math.floor(worldTop / step) * step;
    for (let x = startX; x <= worldRight; x += step) {
      const sx = x * cam.zoom + cam.x;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let y = startY; y <= worldBottom; y += step) {
      const sy = y * cam.zoom + cam.y;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();
  };

  if (bg === 'millimeter') {
    drawGridLines(PX_PER_MM, 'rgba(22, 163, 74, 0.10)', 0.75);
    drawGridLines(5 * PX_PER_MM, 'rgba(22, 163, 74, 0.22)', 1);
    drawGridLines(PX_PER_CM, 'rgba(21, 128, 61, 0.40)', 1.25);
  } else if (bg === 'grid-5mm') {
    drawGridLines(5 * PX_PER_MM, 'rgba(148, 163, 184, 0.35)', 1);
    drawGridLines(PX_PER_CM, 'rgba(100, 116, 139, 0.45)', 1.2);
  } else if (bg === 'grid-1cm') {
    drawGridLines(PX_PER_CM, 'rgba(148, 163, 184, 0.45)', 1);
  } else if (bg === 'dots') {
    const step = PX_PER_CM;
    if (step * cam.zoom >= 8) {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.55)';
      const startX = Math.floor(worldLeft / step) * step;
      const startY = Math.floor(worldTop / step) * step;
      const r = Math.max(1.2, Math.min(2.2, cam.zoom * 1.5));
      for (let x = startX; x <= worldRight; x += step) {
        for (let y = startY; y <= worldBottom; y += step) {
          const sx = x * cam.zoom + cam.x;
          const sy = y * cam.zoom + cam.y;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (bg === 'coordinate') {
    drawGridLines(PX_PER_CM, 'rgba(148, 163, 184, 0.3)', 1);

    const ox = cam.x;
    const oy = cam.y;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, oy);
    ctx.lineTo(width, oy);
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, height);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(width - 12, oy - 5);
    ctx.lineTo(width - 2, oy);
    ctx.lineTo(width - 12, oy + 5);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ox - 5, 12);
    ctx.lineTo(ox, 2);
    ctx.lineTo(ox + 5, 12);
    ctx.fill();

    ctx.font = '11px Inter, sans-serif';
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const startX = Math.floor(worldLeft / PX_PER_CM);
    const endX = Math.ceil(worldRight / PX_PER_CM);
    for (let i = startX; i <= endX; i++) {
      if (i === 0) continue;
      const sx = i * PX_PER_CM * cam.zoom + cam.x;
      ctx.beginPath();
      ctx.moveTo(sx, oy - 4);
      ctx.lineTo(sx, oy + 4);
      ctx.stroke();
      if (PX_PER_CM * cam.zoom >= 22) {
        ctx.fillText(String(i), sx, oy + 6);
      }
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const startY = Math.floor(worldTop / PX_PER_CM);
    const endY = Math.ceil(worldBottom / PX_PER_CM);
    for (let j = startY; j <= endY; j++) {
      if (j === 0) continue;
      const sy = j * PX_PER_CM * cam.zoom + cam.y;
      ctx.beginPath();
      ctx.moveTo(ox - 4, sy);
      ctx.lineTo(ox + 4, sy);
      ctx.stroke();
      if (PX_PER_CM * cam.zoom >= 22) {
        ctx.fillText(String(-j), ox - 7, sy);
      }
    }

    ctx.fillText('0', ox - 6, oy + 12);
  }
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number
) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - Math.PI / 6), y - size * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x - size * Math.cos(angle + Math.PI / 6), y - size * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

function drawArrowTip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  style: ArrowHeadStyle
) {
  if (style === 'none') return;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (style === 'triangle') {
    drawArrowHead(ctx, x, y, angle, size);
  } else if (style === 'open') {
    ctx.beginPath();
    ctx.moveTo(x - size * Math.cos(angle - Math.PI / 6), y - size * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x, y);
    ctx.lineTo(x - size * Math.cos(angle + Math.PI / 6), y - size * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  } else if (style === 'dot') {
    const r = Math.max(3.5, size * 0.34);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'bar') {
    const half = size * 0.55;
    const px = -Math.sin(angle) * half;
    const py = Math.cos(angle) * half;
    ctx.beginPath();
    ctx.moveTo(x - px, y - py);
    ctx.lineTo(x + px, y + py);
    ctx.stroke();
  } else if (style === 'diamond') {
    const back = size * 1.15;
    const mid = back * 0.5;
    const hw = size * 0.38;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const nx = -uy;
    const ny = ux;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - ux * mid + nx * hw, y - uy * mid + ny * hw);
    ctx.lineTo(x - ux * back, y - uy * back);
    ctx.lineTo(x - ux * mid - nx * hw, y - uy * mid - ny * hw);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawVectorNotation(
  ctx: CanvasRenderingContext2D,
  obj: SegmentObj,
  lx: number,
  ly: number
) {
  const base = (obj.vectorLabel ?? '').trim();
  if (!base) return;
  const sub = (obj.vectorSubIndex ?? '').trim();

  ctx.save();
  ctx.setLineDash([]);
  ctx.fillStyle = obj.color;
  ctx.strokeStyle = obj.color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  ctx.font = 'italic bold 16px Inter, Georgia, serif';
  const baseW = ctx.measureText(base).width;

  let subW = 0;
  if (sub) {
    ctx.font = 'bold 11px Inter, sans-serif';
    subW = ctx.measureText(sub).width + 1;
  }

  const totalW = baseW + subW;
  const startX = lx - totalW / 2;

  ctx.font = 'italic bold 16px Inter, Georgia, serif';
  ctx.fillText(base, startX, ly);

  if (sub) {
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillText(sub, startX + baseW + 1, ly + 4.5);
  }

  // Vector arrow (→) directly above the base letter(s)
  const arrowY = ly - 11.5;
  const ax1 = startX - 1;
  const ax2 = startX + baseW + 2.5;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ax1, arrowY);
  ctx.lineTo(ax2, arrowY);
  ctx.moveTo(ax2 - 3.5, arrowY - 2.6);
  ctx.lineTo(ax2, arrowY);
  ctx.lineTo(ax2 - 3.5, arrowY + 2.6);
  ctx.stroke();

  ctx.restore();
}

function applyStrokeStyle(ctx: CanvasRenderingContext2D, obj: BoardObject) {
  const style = obj.strokeStyle ?? (obj.dashed ? 'dashed' : 'solid');
  if (style === 'dashed') {
    ctx.setLineDash([8, 6]);
  } else if (style === 'dotted') {
    ctx.setLineDash([2, 5]);
  } else {
    ctx.setLineDash([]);
  }
}

let eraseScratchCanvas: HTMLCanvasElement | null = null;

function getEraseScratchCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!eraseScratchCanvas) {
    eraseScratchCanvas = document.createElement('canvas');
  }
  if (eraseScratchCanvas.width !== width || eraseScratchCanvas.height !== height) {
    eraseScratchCanvas.width = Math.max(1, width);
    eraseScratchCanvas.height = Math.max(1, height);
  }
  return eraseScratchCanvas;
}

function measurePointLabelWidth(ctx: CanvasRenderingContext2D, entry: PointLabelEntry): number {
  ctx.save();
  ctx.font = 'bold 15px Inter, sans-serif';
  let w = ctx.measureText(entry.label).width;
  if (entry.subIndex) {
    ctx.font = 'bold 10.5px Inter, sans-serif';
    w += ctx.measureText(entry.subIndex).width + 0.5;
  }
  ctx.restore();
  return w;
}

function drawPointLabelAt(
  ctx: CanvasRenderingContext2D,
  entry: PointLabelEntry,
  cx: number,
  cy: number,
  color: string
) {
  if (!entry.label) return;
  ctx.save();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  ctx.font = 'bold 15px Inter, sans-serif';
  const baseW = ctx.measureText(entry.label).width;
  let subW = 0;
  if (entry.subIndex) {
    ctx.font = 'bold 10.5px Inter, sans-serif';
    subW = ctx.measureText(entry.subIndex).width + 0.5;
  }

  const startX = cx - (baseW + subW) / 2;
  ctx.font = 'bold 15px Inter, sans-serif';
  ctx.fillText(entry.label, startX, cy);
  if (entry.subIndex) {
    ctx.font = 'bold 10.5px Inter, sans-serif';
    ctx.fillText(entry.subIndex, startX + baseW + 0.5, cy + 4);
  }
  ctx.restore();
}

function renderSingleBoardObject(
  ctx: CanvasRenderingContext2D,
  obj: BoardObject,
  cam: Camera,
  selectedSet: Set<string>,
  onImageLoad?: () => void,
  isErasing = false,
  placement?: LabelPlacementContext
) {
  ctx.save();
  ctx.globalAlpha = isErasing ? 0.28 : obj.opacity ?? 1;
  ctx.strokeStyle = obj.color;
  ctx.fillStyle = obj.color;
  ctx.lineWidth = obj.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  applyStrokeStyle(ctx, obj);

    if (obj.type === 'freehand') {
      if (obj.isHighlighter) {
        ctx.globalAlpha = (obj.opacity ?? 1) * 0.34;
        ctx.lineWidth = Math.max(10, obj.width * 3.4);
      }
      if (obj.points.length === 1) {
        ctx.beginPath();
        ctx.arc(obj.points[0].x, obj.points[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.points.length > 1) {
        if (obj.isPenPressure && !obj.isHighlighter) {
          for (let i = 0; i < obj.points.length - 1; i++) {
            const p0 = obj.points[i];
            const p1 = obj.points[i + 1];
            const press = ((p0.pressure ?? 0.5) + (p1.pressure ?? 0.5)) / 2;
            const tiltBoost = ((p0.tiltBoost ?? 0) + (p1.tiltBoost ?? 0)) / 2;
            ctx.lineWidth = computePenStrokeWidth(
              obj.width,
              press,
              obj.minWidthRatio,
              obj.maxWidthRatio,
              tiltBoost
            );
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(obj.points[0].x, obj.points[0].y);
          for (let i = 1; i < obj.points.length - 1; i++) {
            const mx = (obj.points[i].x + obj.points[i + 1].x) / 2;
            const my = (obj.points[i].y + obj.points[i + 1].y) / 2;
            ctx.quadraticCurveTo(obj.points[i].x, obj.points[i].y, mx, my);
          }
          const last = obj.points[obj.points.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.stroke();
        }
      }
    } else if (obj.type === 'point') {
      const r = obj.radius ?? 4.5;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (obj.label) {
        const entry: PointLabelEntry = { label: obj.label, subIndex: obj.subIndex };
        const w = measurePointLabelWidth(ctx, entry);
        const pos = placement
          ? placement.placePointLabel({ x: obj.x, y: obj.y }, w, 15, { minRadius: r + 10 })
          : { x: obj.x + 12, y: obj.y - 12 };
        drawPointLabelAt(ctx, entry, pos.x, pos.y, obj.color);
      }
    } else if (obj.type === 'segment') {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);

      const arrowSize = Math.max(10 / cam.zoom, obj.width * 3.5);
      const startArrowStyle: ArrowHeadStyle =
        obj.kind === 'arrow' ? (obj.startArrow ?? 'none') : 'none';
      const endArrowStyle: ArrowHeadStyle =
        obj.kind === 'arrow' ? (obj.endArrow ?? 'triangle') : 'none';

      let sx = obj.x1;
      let sy = obj.y1;
      let ex = obj.x2;
      let ey = obj.y2;

      const { extendStart, extendEnd } = getSegmentExtensions(obj);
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

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      if (obj.showEndpoints) {
        const dotR = Math.max(3.5, obj.width * 1.35);
        ctx.save();
        ctx.fillStyle = obj.color;
        if (!extendStart && startArrowStyle === 'none') {
          ctx.beginPath();
          ctx.arc(obj.x1, obj.y1, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
        if (!extendEnd && endArrowStyle === 'none') {
          ctx.beginPath();
          ctx.arc(obj.x2, obj.y2, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (obj.kind === 'arrow' && len > 1) {
        if (startArrowStyle !== 'none') {
          drawArrowTip(ctx, obj.x1, obj.y1, angle + Math.PI, arrowSize, startArrowStyle);
        }
        if (endArrowStyle !== 'none') {
          drawArrowTip(ctx, obj.x2, obj.y2, angle, arrowSize, endArrowStyle);
        }
      }

      if (obj.tickMarks && obj.tickMarks > 0 && len > 10) {
        ctx.setLineDash([]);
        const mx = (obj.x1 + obj.x2) / 2;
        const my = (obj.y1 + obj.y2) / 2;
        const nx = -dy / len;
        const ny = dx / len;
        const ux = dx / len;
        const uy = dy / len;
        const spacing = 5;
        const halfTick = 7;
        for (let t = 0; t < obj.tickMarks; t++) {
          const offset = (t - (obj.tickMarks - 1) / 2) * spacing;
          ctx.beginPath();
          ctx.moveTo(mx + ux * offset - nx * halfTick, my + uy * offset - ny * halfTick);
          ctx.lineTo(mx + ux * offset + nx * halfTick, my + uy * offset + ny * halfTick);
          ctx.stroke();
        }
      }

      if (obj.showEndpointLabels && obj.endpointLabels && obj.endpointLabels.length > 0) {
        const dotR = obj.showEndpoints ? Math.max(3.5, obj.width * 1.35) : 3;
        const p1 = { x: obj.x1, y: obj.y1 };
        const p2 = { x: obj.x2, y: obj.y2 };
        if (obj.endpointLabels[0]?.label) {
          const w1 = measurePointLabelWidth(ctx, obj.endpointLabels[0]);
          const pos1 = placement
            ? placement.placePointLabel(p1, w1, 15, {
                preferredAngles: getSegmentEndpointPreferredAngles(p1, p2, extendStart),
                minRadius: dotR + 11,
              })
            : { x: p1.x - 14, y: p1.y - 12 };
          drawPointLabelAt(ctx, obj.endpointLabels[0], pos1.x, pos1.y, obj.color);
        }
        if (obj.endpointLabels[1]?.label) {
          const w2 = measurePointLabelWidth(ctx, obj.endpointLabels[1]);
          const pos2 = placement
            ? placement.placePointLabel(p2, w2, 15, {
                preferredAngles: getSegmentEndpointPreferredAngles(p2, p1, extendEnd),
                minRadius: dotR + 11,
              })
            : { x: p2.x + 14, y: p2.y - 12 };
          drawPointLabelAt(ctx, obj.endpointLabels[1], pos2.x, pos2.y, obj.color);
        }
      }

      if (obj.showLength && len > 1) {
        const cmVal = formatSrNumber(len / PX_PER_CM, 1);
        const text = `${cmVal} cm`;
        ctx.font = '600 13px Inter, sans-serif';
        const tw = ctx.measureText(text).width;
        const pos = placement
          ? placement.placeEdgeLabel({ x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }, tw, 14, {
              offset: Math.max(16, obj.width / 2 + 13),
              preferredSide: 1,
            })
          : {
              x: (obj.x1 + obj.x2) / 2 + (-dy / len) * 16,
              y: (obj.y1 + obj.y2) / 2 + (dx / len) * 16,
            };
        ctx.fillStyle = obj.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, pos.x, pos.y);
      }

      if (obj.kind === 'arrow' && obj.showVectorLabel && obj.vectorLabel && len > 1) {
        const ny = dx / len;
        const preferredSide: 1 | -1 = obj.showLength ? -1 : ny <= 0 ? 1 : -1;
        ctx.save();
        ctx.font = 'italic bold 16px Inter, Georgia, serif';
        let vw = ctx.measureText(obj.vectorLabel.trim()).width;
        if (obj.vectorSubIndex?.trim()) {
          ctx.font = 'bold 11px Inter, sans-serif';
          vw += ctx.measureText(obj.vectorSubIndex.trim()).width + 1;
        }
        ctx.restore();
        const pos = placement
          ? placement.placeEdgeLabel({ x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }, vw, 22, {
              offset: Math.max(20, obj.width / 2 + 16),
              preferredSide,
            })
          : {
              x: (obj.x1 + obj.x2) / 2 + (-dy / len) * 20 * preferredSide,
              y: (obj.y1 + obj.y2) / 2 + (dx / len) * 20 * preferredSide,
            };
        drawVectorNotation(ctx, obj, pos.x, pos.y);
      }
    } else if (obj.type === 'circle') {
      ctx.beginPath();
      const sa = obj.startAngle ?? 0;
      const ea = obj.endAngle ?? Math.PI * 2;
      ctx.arc(obj.cx, obj.cy, obj.r, sa, ea);
      if (obj.fillColor) {
        ctx.fillStyle = obj.fillColor;
        ctx.fill();
      }
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = obj.color;
      ctx.beginPath();
      ctx.arc(obj.cx, obj.cy, 2.5, 0, Math.PI * 2);
      ctx.fill();

      if (obj.showRadius) {
        const rCm = formatSrNumber(obj.r / PX_PER_CM, 1);
        const text = `r = ${rCm} cm`;
        ctx.font = '600 13px Inter, sans-serif';
        const tw = ctx.measureText(text).width;
        const pos = placement
          ? placement.placeCircleRadiusLabel(obj.cx, obj.cy, obj.r, tw, 14)
          : { x: obj.cx + obj.r * 0.4, y: obj.cy - 8 };
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, pos.x, pos.y);
      }
    } else if (obj.type === 'ellipse') {
      ctx.save();
      ctx.translate(obj.cx, obj.cy);
      if (obj.rotation) ctx.rotate(obj.rotation);
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(1, obj.rx), Math.max(1, obj.ry), 0, 0, Math.PI * 2);
      if (obj.fillColor) {
        ctx.fillStyle = obj.fillColor;
        ctx.fill();
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = obj.color;
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (obj.showRadius) {
        const rxCm = formatSrNumber(obj.rx / PX_PER_CM, 1);
        const ryCm = formatSrNumber(obj.ry / PX_PER_CM, 1);
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = obj.color;
        ctx.fillText(`${rxCm} × ${ryCm} cm`, obj.cx + 8, obj.cy - 8);
      }
    } else if (obj.type === 'rectangle') {
      const cx = obj.x + obj.w / 2;
      const cy = obj.y + obj.h / 2;
      ctx.save();
      if (obj.rotation) {
        ctx.translate(cx, cy);
        ctx.rotate(obj.rotation);
        ctx.translate(-cx, -cy);
      }
      ctx.beginPath();
      ctx.rect(obj.x, obj.y, obj.w, obj.h);
      if (obj.fillColor) {
        ctx.fillStyle = obj.fillColor;
        ctx.fill();
      }
      ctx.stroke();
      ctx.restore();

      if (obj.showDimensions && obj.w > 8 && obj.h > 8) {
        const wCm = formatSrNumber(obj.w / PX_PER_CM, 1);
        const hCm = formatSrNumber(obj.h / PX_PER_CM, 1);
        const text = `${wCm} × ${hCm} cm`;
        ctx.font = '600 12px Inter, sans-serif';
        const tw = ctx.measureText(text).width;
        const pos = placement
          ? placement.placeRectLabel(obj, tw, 14)
          : { x: cx, y: obj.y - 10 };
        ctx.fillStyle = obj.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, pos.x, pos.y);
      }
    } else if (obj.type === 'angle') {
      const armLen = obj.r * 1.35;
      // Draw two arms
      ctx.beginPath();
      ctx.moveTo(obj.cx + Math.cos(obj.startAngle) * armLen, obj.cy + Math.sin(obj.startAngle) * armLen);
      ctx.lineTo(obj.cx, obj.cy);
      ctx.lineTo(obj.cx + Math.cos(obj.endAngle) * armLen, obj.cy + Math.sin(obj.endAngle) * armLen);
      ctx.stroke();

      // Draw arc
      ctx.beginPath();
      let diff = obj.endAngle - obj.startAngle;
      while (diff < 0) diff += Math.PI * 2;
      while (diff >= Math.PI * 2) diff -= Math.PI * 2;
      const ccw = diff > Math.PI;
      ctx.arc(obj.cx, obj.cy, obj.r, obj.startAngle, obj.endAngle, ccw);
      ctx.stroke();

      if (obj.showDegrees !== false) {
        const deg = Math.round(((ccw ? Math.PI * 2 - diff : diff) * 180) / Math.PI);
        const midAng = ccw
          ? obj.startAngle - (Math.PI * 2 - diff) / 2
          : obj.startAngle + diff / 2;
        const text = `${deg}°`;
        ctx.font = 'bold 13px Inter, sans-serif';
        const tw = ctx.measureText(text).width;
        const pos = placement
          ? placement.placeAngleLabel(obj, midAng, tw, 14)
          : {
              x: obj.cx + Math.cos(midAng) * (obj.r + 16),
              y: obj.cy + Math.sin(midAng) * (obj.r + 16),
            };
        ctx.fillStyle = obj.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, pos.x, pos.y);
      }
    } else if (obj.type === 'polygon') {
      if (obj.points.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(obj.points[0].x, obj.points[0].y);
        for (let i = 1; i < obj.points.length; i++) {
          ctx.lineTo(obj.points[i].x, obj.points[i].y);
        }
        ctx.closePath();
        if (obj.fillColor) {
          ctx.fillStyle = obj.fillColor;
          ctx.fill();
        }
        ctx.stroke();

        if (obj.showEndpoints) {
          const dotR = Math.max(3.5, obj.width * 1.35);
          ctx.save();
          ctx.fillStyle = obj.color;
          for (const p of obj.points) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        if (obj.showEndpointLabels && obj.vertexLabels && obj.vertexLabels.length > 0) {
          const dotR = obj.showEndpoints ? Math.max(3.5, obj.width * 1.35) : 3;
          for (let i = 0; i < obj.points.length; i++) {
            const entry = obj.vertexLabels[i];
            if (!entry?.label) continue;
            const w = measurePointLabelWidth(ctx, entry);
            const pos = placement
              ? placement.placePointLabel(obj.points[i], w, 15, {
                  preferredAngles: getVertexPreferredAngles(obj.points, i, true),
                  polygonPoints: obj.points,
                  minRadius: dotR + 12,
                })
              : { x: obj.points[i].x + 12, y: obj.points[i].y - 12 };
            drawPointLabelAt(ctx, entry, pos.x, pos.y, obj.color);
          }
        }
      }
    } else if (obj.type === 'polyline') {
      if (obj.points.length >= 2) {
        const pts = obj.points;
        const first = pts[0];
        const second = pts[1];
        const prevLast = pts[pts.length - 2];
        const last = pts[pts.length - 1];

        let startPt = first;
        if (!obj.closed && obj.extendStart) {
          const dx = first.x - second.x;
          const dy = first.y - second.y;
          const len = Math.hypot(dx, dy);
          if (len > 0.1) {
            startPt = { x: first.x + (dx / len) * 5000, y: first.y + (dy / len) * 5000 };
          }
        }

        let endPt = last;
        if (!obj.closed && obj.extendEnd) {
          const dx = last.x - prevLast.x;
          const dy = last.y - prevLast.y;
          const len = Math.hypot(dx, dy);
          if (len > 0.1) {
            endPt = { x: last.x + (dx / len) * 5000, y: last.y + (dy / len) * 5000 };
          }
        }

        ctx.beginPath();
        ctx.moveTo(startPt.x, startPt.y);
        for (let i = 1; i < pts.length - 1; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.lineTo(endPt.x, endPt.y);
        if (obj.closed) ctx.closePath();
        ctx.stroke();

        if (obj.showEndpoints) {
          const dotR = Math.max(3.5, obj.width * 1.35);
          ctx.save();
          ctx.fillStyle = obj.color;
          for (let i = 0; i < pts.length; i++) {
            if (!obj.closed && i === 0 && obj.extendStart) continue;
            if (!obj.closed && i === pts.length - 1 && obj.extendEnd) continue;
            ctx.beginPath();
            ctx.arc(pts[i].x, pts[i].y, dotR, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        if (obj.showEndpointLabels && obj.endpointLabels && obj.endpointLabels.length > 0) {
          const dotR = obj.showEndpoints ? Math.max(3.5, obj.width * 1.35) : 3;
          for (let i = 0; i < pts.length; i++) {
            const entry = obj.endpointLabels[i];
            if (!entry?.label) continue;
            const w = measurePointLabelWidth(ctx, entry);
            const pos = placement
              ? placement.placePointLabel(pts[i], w, 15, {
                  preferredAngles: getVertexPreferredAngles(pts, i, Boolean(obj.closed)),
                  polygonPoints: obj.closed ? pts : undefined,
                  minRadius: dotR + 12,
                })
              : { x: pts[i].x + 12, y: pts[i].y - 12 };
            drawPointLabelAt(ctx, entry, pos.x, pos.y, obj.color);
          }
        }

        if (obj.showLength) {
          const count = obj.closed ? pts.length : pts.length - 1;
          ctx.font = '600 13px Inter, sans-serif';
          ctx.fillStyle = obj.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let i = 0; i < count; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy);
            if (len > 10) {
              const text = `${formatSrNumber(len / PX_PER_CM, 1)} cm`;
              const tw = ctx.measureText(text).width;
              const pos = placement
                ? placement.placeEdgeLabel(a, b, tw, 14, {
                    offset: Math.max(16, obj.width / 2 + 13),
                    polygonPoints: obj.closed ? pts : undefined,
                  })
                : {
                    x: (a.x + b.x) / 2 + (-dy / len) * 16,
                    y: (a.y + b.y) / 2 + (dx / len) * 16,
                  };
              ctx.fillText(text, pos.x, pos.y);
            }
          }
        }
      }
    } else if (obj.type === 'dimension') {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const angle = Math.atan2(dy, dx);

      const ax = obj.x1 + nx * obj.offset;
      const ay = obj.y1 + ny * obj.offset;
      const bx = obj.x2 + nx * obj.offset;
      const by = obj.y2 + ny * obj.offset;

      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(obj.x1, obj.y1);
      ctx.lineTo(ax, ay);
      ctx.moveTo(obj.x2, obj.y2);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      drawArrowHead(ctx, ax, ay, angle + Math.PI, 8);
      drawArrowHead(ctx, bx, by, angle, 8);

      const cmVal = formatSrNumber(len / PX_PER_CM, 1);
      const label = obj.label ? `${obj.label} = ${cmVal} cm` : `${cmVal} cm`;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      ctx.font = '600 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const textW = ctx.measureText(label).width + 10;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - textW / 2, my - 10, textW, 20);
      ctx.fillStyle = obj.color;
      ctx.fillText(label, mx, my);
    } else if (obj.type === 'image') {
      const img = getCachedImage(obj.dataUrl, onImageLoad);
      if (img) {
        ctx.drawImage(img, obj.x, obj.y, obj.imgWidth, obj.imgHeight);
      } else {
        ctx.strokeStyle = '#94a3b8';
        ctx.strokeRect(obj.x, obj.y, obj.imgWidth, obj.imgHeight);
      }
    }

    // Highlight individual point/image if selected
    if (selectedSet.has(obj.id) && obj.type === 'point') {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.5 / cam.zoom;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
}

export function renderBoardObjects(
  ctx: CanvasRenderingContext2D,
  objects: BoardObject[],
  cam: Camera,
  selectedIds: string[] | string | null,
  onImageLoad?: () => void,
  erasingIds?: Set<string>
) {
  const selectedSet = new Set<string>(
    Array.isArray(selectedIds) ? selectedIds : selectedIds ? [selectedIds] : []
  );
  const placement = createLabelPlacementContext(objects);

  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.scale(cam.zoom, cam.zoom);

  for (const obj of objects) {
    if (obj.visible === false) continue;
    const isErasing = erasingIds?.has(obj.id) ?? false;

    if (obj.eraseStrokes && obj.eraseStrokes.length > 0 && ctx.canvas) {
      const scratch = getEraseScratchCanvas(ctx.canvas.width, ctx.canvas.height);
      const offCtx = scratch?.getContext('2d');
      if (scratch && offCtx) {
        offCtx.setTransform(1, 0, 0, 1, 0, 0);
        offCtx.clearRect(0, 0, scratch.width, scratch.height);
        offCtx.setTransform(ctx.getTransform());

        renderSingleBoardObject(offCtx, obj, cam, selectedSet, onImageLoad, isErasing, placement);

        offCtx.save();
        offCtx.globalCompositeOperation = 'destination-out';
        offCtx.strokeStyle = '#000000';
        offCtx.fillStyle = '#000000';
        offCtx.lineCap = 'round';
        offCtx.lineJoin = 'round';
        offCtx.setLineDash([]);
        for (const es of obj.eraseStrokes) {
          if (es.points.length === 0) continue;
          if (es.points.length === 1) {
            offCtx.beginPath();
            offCtx.arc(es.points[0].x, es.points[0].y, es.radius, 0, Math.PI * 2);
            offCtx.fill();
          } else {
            offCtx.lineWidth = es.radius * 2;
            offCtx.beginPath();
            offCtx.moveTo(es.points[0].x, es.points[0].y);
            for (let i = 1; i < es.points.length; i++) {
              offCtx.lineTo(es.points[i].x, es.points[i].y);
            }
            offCtx.stroke();
          }
        }
        offCtx.restore();

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(scratch, 0, 0);
        ctx.restore();
        continue;
      }
    }

    renderSingleBoardObject(ctx, obj, cam, selectedSet, onImageLoad, isErasing, placement);
  }

  ctx.restore();
}

export function renderEraserCursor(
  ctx: CanvasRenderingContext2D,
  worldPt: Vec2,
  eraserSizePx: number,
  cam: Camera
) {
  const sx = worldPt.x * cam.zoom + cam.x;
  const sy = worldPt.y * cam.zoom + cam.y;
  const r = Math.max(3, eraserSizePx / 2);

  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fill();

  // White outer dashed ring for contrast on dark backgrounds
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.stroke();

  // Dark inner dashed ring
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Tiny center dot
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.restore();
}

export type HandleKind =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate'
  | `vertex-${number}`;

export function getBBoxHandles(bounds: BBox, zoom: number): Array<{ kind: HandleKind; pt: Vec2 }> {
  const { x, y, w, h, cx } = bounds;
  const rotOffset = 24 / zoom;
  return [
    { kind: 'nw', pt: { x, y } },
    { kind: 'n', pt: { x: cx, y } },
    { kind: 'ne', pt: { x: x + w, y } },
    { kind: 'e', pt: { x: x + w, y: y + h / 2 } },
    { kind: 'se', pt: { x: x + w, y: y + h } },
    { kind: 's', pt: { x: cx, y: y + h } },
    { kind: 'sw', pt: { x, y: y + h } },
    { kind: 'w', pt: { x, y: y + h / 2 } },
    { kind: 'rotate', pt: { x: cx, y: y - rotOffset } },
  ];
}

export function renderSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  selectedObjects: BoardObject[],
  cam: Camera,
  marquee: { x: number; y: number; w: number; h: number } | null,
  guides: AlignmentGuide[],
  canvasWidth: number,
  canvasHeight: number,
  lassoPts?: Vec2[] | null
) {
  ctx.save();

  // Smart alignment guides
  if (guides.length > 0) {
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const g of guides) {
      ctx.beginPath();
      if (g.axis === 'x') {
        const sx = g.pos * cam.zoom + cam.x;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, canvasHeight);
      } else {
        const sy = g.pos * cam.zoom + cam.y;
        ctx.moveTo(0, sy);
        ctx.lineTo(canvasWidth, sy);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Marquee box
  if (marquee) {
    const sx = marquee.x * cam.zoom + cam.x;
    const sy = marquee.y * cam.zoom + cam.y;
    const sw = marquee.w * cam.zoom;
    const sh = marquee.h * cam.zoom;
    ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.5;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeRect(sx, sy, sw, sh);
  }

  // Lasso selection polygon
  if (lassoPts && lassoPts.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lassoPts[0].x * cam.zoom + cam.x, lassoPts[0].y * cam.zoom + cam.y);
    for (let i = 1; i < lassoPts.length; i++) {
      ctx.lineTo(lassoPts[i].x * cam.zoom + cam.x, lassoPts[i].y * cam.zoom + cam.y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(124, 58, 237, 0.09)';
    ctx.fill();
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 1.75;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
  }

  // Selection bounding box & handles
  const bounds = getSelectionBounds(selectedObjects);
  if (bounds) {
    const sx = bounds.x * cam.zoom + cam.x;
    const sy = bounds.y * cam.zoom + cam.y;
    const sw = bounds.w * cam.zoom;
    const sh = bounds.h * cam.zoom;

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(sx - 4, sy - 4, sw + 8, sh + 8);
    ctx.setLineDash([]);

    // Rotation stem
    const rotHandleY = sy - 24;
    ctx.beginPath();
    ctx.moveTo(sx + sw / 2, sy - 4);
    ctx.lineTo(sx + sw / 2, rotHandleY);
    ctx.stroke();

    // 8 resize handles + rotate handle
    const handles = getBBoxHandles(bounds, cam.zoom);
    for (const h of handles) {
      const hx = h.pt.x * cam.zoom + cam.x;
      const hy = h.pt.y * cam.zoom + cam.y;
      ctx.fillStyle = h.kind === 'rotate' ? '#2563eb' : '#ffffff';
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      if (h.kind === 'rotate') {
        ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.rect(hx - 4, hy - 4, 8, 8);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Vertex / endpoint handles for single segment/polyline/polygon/angle
    if (selectedObjects.length === 1) {
      const single = selectedObjects[0];
      const verts = getEditableVertices(single);
      for (const v of verts) {
        const vx = v.x * cam.zoom + cam.x;
        const vy = v.y * cam.zoom + cam.y;
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(vx, vy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Collinear directional extension handles for segment / open polyline
      const extHandles = getSegmentExtendHandles(single, cam.zoom);
      for (const eh of extHandles) {
        const hx = eh.pt.x * cam.zoom + cam.x;
        const hy = eh.pt.y * cam.zoom + cam.y;
        const ang = Math.atan2(eh.dir.y, eh.dir.x);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(ang);
        ctx.fillStyle = '#2563eb';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

export function renderSnapIndicator(
  ctx: CanvasRenderingContext2D,
  snap: SnapResult,
  cam: Camera
) {
  if (snap.kind === 'none') return;
  const sp = {
    x: snap.point.x * cam.zoom + cam.x,
    y: snap.point.y * cam.zoom + cam.y,
  };
  ctx.save();
  ctx.strokeStyle =
    snap.kind === 'intersection'
      ? '#dc2626'
      : snap.kind === 'ruler'
      ? '#7c3aed'
      : snap.kind === 'midpoint'
      ? '#d97706'
      : '#2563eb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (snap.kind === 'intersection') {
    ctx.moveTo(sp.x - 6, sp.y - 6);
    ctx.lineTo(sp.x + 6, sp.y + 6);
    ctx.moveTo(sp.x + 6, sp.y - 6);
    ctx.lineTo(sp.x - 6, sp.y + 6);
  } else if (snap.kind === 'midpoint') {
    ctx.moveTo(sp.x, sp.y - 6);
    ctx.lineTo(sp.x + 6, sp.y + 5);
    ctx.lineTo(sp.x - 6, sp.y + 5);
    ctx.closePath();
  } else {
    ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
}

export interface LaserTrailPoint {
  x: number;
  y: number;
  time: number;
}

export function renderLaserTrail(
  ctx: CanvasRenderingContext2D,
  points: LaserTrailPoint[],
  laserColor: string,
  cam: Camera,
  now: number,
  lifetimeMs = 1100
) {
  if (points.length === 0) return;
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const baseWidth = 5 / cam.zoom;
  if (points.length > 1) {
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const age = now - p1.time;
      if (age >= lifetimeMs) continue;
      const life = Math.max(0, 1 - age / lifetimeMs);
      const alpha = life * life;

      // Outer glow
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = laserColor;
      ctx.shadowColor = laserColor;
      ctx.shadowBlur = 16;
      ctx.lineWidth = Math.max(1 / cam.zoom, baseWidth * (0.35 + life * 0.9));
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      // Inner bright core
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.shadowBlur = 4;
      ctx.lineWidth = Math.max(0.6 / cam.zoom, baseWidth * 0.35 * life);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // Glowing laser head
  const head = points[points.length - 1];
  const headAge = now - head.time;
  if (headAge < lifetimeMs) {
    const headLife = Math.max(0, 1 - headAge / lifetimeMs);
    ctx.globalAlpha = headLife;
    ctx.fillStyle = laserColor;
    ctx.shadowColor = laserColor;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(head.x, head.y, (6.5 / cam.zoom) * (0.6 + 0.4 * headLife), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(head.x, head.y, (3 / cam.zoom) * (0.6 + 0.4 * headLife), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
