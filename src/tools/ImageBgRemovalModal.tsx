import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pipette, RotateCcw, Sparkles, Wand2, X } from 'lucide-react';
import {
  analyzeImageBackground,
  processImageBackgroundRemoval,
  rgbToHex,
} from '../board/imageBackground';
import { BgRemovalMode, ImageBgRemovalSettings, ImageObj } from '../board/types';
import { Translations } from '../i18n';

interface ImageBgRemovalModalProps {
  image: ImageObj;
  t: Translations;
  onApply: (dataUrl: string, settings: ImageBgRemovalSettings) => void;
  onRestoreOriginal: () => void;
  onClose: () => void;
}

const PRESET_COLORS = ['#ffffff', '#f8fafc', '#e2e8f0', '#000000', '#1e293b'];

export const ImageBgRemovalModal: React.FC<ImageBgRemovalModalProps> = ({
  image,
  t,
  onApply,
  onRestoreOriginal,
  onClose,
}) => {
  const sourceUrl = image.originalDataUrl ?? image.dataUrl;

  const [color, setColor] = useState<string>(image.bgRemoval?.color ?? '#ffffff');
  const [tolerance, setTolerance] = useState<number>(image.bgRemoval?.tolerance ?? 18);
  const [mode, setMode] = useState<BgRemovalMode>(image.bgRemoval?.mode ?? 'global');
  const [previewUrl, setPreviewUrl] = useState<string>(image.dataUrl);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Offscreen canvas holding the original image for eyedropper pixel sampling
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  // Load original image into an offscreen canvas + auto-detect color if no prior settings
  useEffect(() => {
    let cancelled = false;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        originalCanvasRef.current = canvas;
      }
    };
    img.src = sourceUrl;

    if (!image.bgRemoval) {
      void analyzeImageBackground(sourceUrl)
        .then((res) => {
          if (!cancelled) setColor(res.hex);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [sourceUrl, image.bgRemoval]);

  // Debounced live preview
  useEffect(() => {
    let cancelled = false;
    setIsProcessing(true);
    const timer = window.setTimeout(() => {
      void processImageBackgroundRemoval(sourceUrl, { color, tolerance, mode })
        .then((resultUrl) => {
          if (!cancelled) {
            setPreviewUrl(resultUrl);
            setIsProcessing(false);
          }
        })
        .catch(() => {
          if (!cancelled) setIsProcessing(false);
        });
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceUrl, color, tolerance, mode]);

  const handleAutoDetect = useCallback(async () => {
    try {
      const res = await analyzeImageBackground(sourceUrl);
      setColor(res.hex);
    } catch {
      // Ignore
    }
  }, [sourceUrl]);

  const handlePreviewClick = (e: React.MouseEvent<HTMLImageElement>) => {
    const imgEl = previewImgRef.current;
    const origCanvas = originalCanvasRef.current;
    if (!imgEl || !origCanvas) return;

    const rect = imgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.min(
      origCanvas.width - 1,
      Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * origCanvas.width))
    );
    const py = Math.min(
      origCanvas.height - 1,
      Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * origCanvas.height))
    );

    const ctx = origCanvas.getContext('2d');
    if (!ctx) return;
    const pixel = ctx.getImageData(px, py, 1, 1).data;
    setColor(rgbToHex({ r: pixel[0], g: pixel[1], b: pixel[2] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
            <Wand2 className="w-4 h-4 text-blue-600" />
            <span>{t.bgRemovalTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preview area with transparency checkerboard */}
        <div className="p-4 flex flex-col gap-3 overflow-y-auto">
          <div
            className="relative rounded-xl border border-slate-200 flex items-center justify-center p-3 min-h-[220px] max-h-[340px] overflow-hidden"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              backgroundColor: '#ffffff',
            }}
          >
            <img
              ref={previewImgRef}
              src={previewUrl}
              alt="Preview"
              onClick={handlePreviewClick}
              className="max-w-full max-h-[300px] object-contain cursor-crosshair select-none shadow-xs"
              title={t.bgPickFromImage}
            />
            {isProcessing && (
              <div className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-white/90 border border-slate-200 text-[11px] text-slate-600 font-medium shadow-xs">
                ...
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Pipette className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>{t.bgPickFromImage}</span>
          </div>

          {/* Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* Target Color */}
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">{t.bgColorToRemove}</span>
                <button
                  type="button"
                  onClick={() => void handleAutoDetect()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  <Sparkles className="w-3 h-3" />
                  {t.bgAutoDetect}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
                />
                <div className="flex items-center gap-1.5">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full border transition ${
                        color.toLowerCase() === c ? 'border-blue-600 scale-110 ring-2 ring-blue-200' : 'border-slate-300'
                      }`}
                      title={c}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Tolerance & Mode */}
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>{t.bgTolerance}</span>
                <span className="text-blue-600 font-bold">{tolerance}%</span>
              </div>
              <input
                type="range"
                min={2}
                max={65}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('global')}
                  className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold transition border ${
                    mode === 'global'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t.bgModeGlobal}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('edges')}
                  className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold transition border ${
                    mode === 'edges'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t.bgModeEdges}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50/70">
          <div>
            {image.originalDataUrl && (
              <button
                type="button"
                onClick={onRestoreOriginal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200/70 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t.bgRestoreOriginal}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={() => onApply(previewUrl, { color, tolerance, mode })}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-xs transition"
            >
              {t.bgApply}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
