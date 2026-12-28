import { formatSrNumber } from '../i18n';
import {
  BackgroundType,
  BoardObject,
  Camera,
  PX_PER_CM,
  PX_PER_MM,
  SnapResult,
} from './types';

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
    if (step * cam.zoom < 4) return; // Skip too dense lines when zoomed out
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

    // Axes through world origin (0, 0)
    const ox = cam.x;
    const oy = cam.y;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // X axis
    ctx.moveTo(0, oy);
    ctx.lineTo(width, oy);
    // Y axis
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, height);
    ctx.stroke();

    // Axis arrows
    ctx.fillStyle = '#1e293b';
    // X arrow
    ctx.beginPath();
    ctx.moveTo(width - 12, oy - 5);
    ctx.lineTo(width - 2, oy);
    ctx.lineTo(width - 12, oy + 5);
    ctx.fill();
    // Y arrow
    ctx.beginPath();
    ctx.moveTo(ox - 5, 12);
    ctx.lineTo(ox, 2);
    ctx.lineTo(ox + 5, 12);
    ctx.fill();

    // Tick numbers in 1 cm units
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

    // Origin label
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

export function renderBoardObjects(
  ctx: CanvasRenderingContext2D,
  objects: BoardObject[],
  cam: Camera,
  selectedId: string | null,
  onImageLoad?: () => void
) {
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.scale(cam.zoom, cam.zoom);

  for (const obj of objects) {
    const isSelected = obj.id === selectedId;
    ctx.save();
    ctx.strokeStyle = obj.color;
    ctx.fillStyle = obj.color;
    ctx.lineWidth = obj.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (obj.dashed) {
      ctx.setLineDash([8, 6]);
    }

    if (obj.type === 'freehand') {
      if (obj.points.length === 1) {
        ctx.beginPath();
        ctx.arc(obj.points[0].x, obj.points[0].y, obj.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.points.length > 1) {
        if (obj.isPenPressure) {
          // Variable width segments for Xenx-Tech / Wacom stylus pressure
          for (let i = 0; i < obj.points.length - 1; i++) {
            const p0 = obj.points[i];
            const p1 = obj.points[i + 1];
            const press = ((p0.pressure ?? 0.5) + (p1.pressure ?? 0.5)) / 2;
            ctx.lineWidth = Math.max(0.8, obj.width * (0.35 + press * 1.35));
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
        ctx.font = 'bold 15px Inter, sans-serif';
        ctx.fillText(obj.label, obj.x + 8, obj.y - 8);
      }
    } else if (obj.type === 'segment') {
      const dx = obj.x2 - obj.x1;
      const dy = obj.y2 - obj.y1;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);

      let sx = obj.x1;
      let sy = obj.y1;
      let ex = obj.x2;
      let ey = obj.y2;

      if (obj.kind === 'ray' && len > 0.1) {
        ex = obj.x1 + (dx / len) * 5000;
        ey = obj.y1 + (dy / len) * 5000;
      } else if (obj.kind === 'line' && len > 0.1) {
        sx = obj.x1 - (dx / len) * 5000;
        sy = obj.y1 - (dy / len) * 5000;
        ex = obj.x1 + (dx / len) * 5000;
        ey = obj.y1 + (dy / len) * 5000;
      }

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      if (obj.kind === 'arrow' && len > 1) {
        ctx.setLineDash([]);
        drawArrowHead(ctx, obj.x2, obj.y2, angle, Math.max(10, obj.width * 3.5));
      }

      // Tick marks for congruence (oznake jednakosti)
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

      // Length label in cm
      if (obj.showLength && len > 1) {
        const mx = (obj.x1 + obj.x2) / 2;
        const my = (obj.y1 + obj.y2) / 2;
        const nx = -dy / len;
        const ny = dx / len;
        const cmVal = formatSrNumber(len / PX_PER_CM, 1);
        ctx.font = '600 13px Inter, sans-serif';
        ctx.fillStyle = obj.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${cmVal} cm`, mx + nx * 16, my + ny * 16);
      }
    } else if (obj.type === 'circle') {
      ctx.beginPath();
      const sa = obj.startAngle ?? 0;
      const ea = obj.endAngle ?? Math.PI * 2;
      ctx.arc(obj.cx, obj.cy, obj.r, sa, ea);
      ctx.stroke();

      // Center dot
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(obj.cx, obj.cy, 2.5, 0, Math.PI * 2);
      ctx.fill();

      if (obj.showRadius) {
        const rCm = formatSrNumber(obj.r / PX_PER_CM, 1);
        ctx.font = '600 13px Inter, sans-serif';
        ctx.fillText(`r = ${rCm} cm`, obj.cx + obj.r * 0.4, obj.cy - 8);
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

      // Extension lines
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(obj.x1, obj.y1);
      ctx.lineTo(ax, ay);
      ctx.moveTo(obj.x2, obj.y2);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Main dimension line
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

    if (isSelected) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.5 / cam.zoom;
      if (obj.type === 'point') {
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obj.type === 'circle') {
        ctx.beginPath();
        ctx.arc(obj.cx, obj.cy, obj.r + 5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obj.type === 'image') {
        ctx.strokeRect(obj.x - 4, obj.y - 4, obj.imgWidth + 8, obj.imgHeight + 8);
      }
    }

    ctx.restore();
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
