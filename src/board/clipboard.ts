export type PastedTextKind = 'image-url' | 'svg' | 'katex' | 'text';

export interface ClassifiedText {
  kind: PastedTextKind;
  content: string;
}

export type ParsedClipboardPayload =
  | { kind: 'image'; dataUrl: string; width: number; height: number }
  | { kind: 'katex'; latex: string }
  | { kind: 'text'; text: string };

const LATEX_COMMAND_RE =
  /\\(?:frac|dfrac|tfrac|sqrt|int|iint|sum|prod|lim|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|sigma|omega|phi|psi|cdot|times|div|pm|mp|leq|geq|neq|approx|equiv|infty|vec|overline|underline|hat|bar|left|right|begin|end|sin|cos|tan|log|ln)\b/;

const IMAGE_DATA_URL_RE = /^data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i;
const DIRECT_IMAGE_URL_RE =
  /^https?:\/\/\S+\.(?:png|jpe?g|gif|webp|bmp|svg)(?:\?\S*)?$/i;

/**
 * Classifies pasted plain text into image URL, inline SVG, KaTeX formula, or plain text.
 */
export function classifyPastedText(raw: string): ClassifiedText {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { kind: 'text', content: '' };
  }

  if (IMAGE_DATA_URL_RE.test(trimmed) || DIRECT_IMAGE_URL_RE.test(trimmed)) {
    return { kind: 'image-url', content: trimmed };
  }

  const svgMatch = trimmed.match(/<svg[\s\S]*?<\/svg>/i);
  if (svgMatch && trimmed.startsWith('<svg')) {
    return { kind: 'svg', content: svgMatch[0] };
  }

  // Delimited LaTeX: $$...$$, \[...\], \(...\), or single-line $...$
  if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
    return { kind: 'katex', content: trimmed.slice(2, -2).trim() };
  }
  if (trimmed.startsWith('\\[') && trimmed.endsWith('\\]') && trimmed.length > 4) {
    return { kind: 'katex', content: trimmed.slice(2, -2).trim() };
  }
  if (trimmed.startsWith('\\(') && trimmed.endsWith('\\)') && trimmed.length > 4) {
    return { kind: 'katex', content: trimmed.slice(2, -2).trim() };
  }
  if (
    trimmed.startsWith('$') &&
    trimmed.endsWith('$') &&
    trimmed.length > 2 &&
    !trimmed.slice(1, -1).includes('$') &&
    !trimmed.includes('\n')
  ) {
    return { kind: 'katex', content: trimmed.slice(1, -1).trim() };
  }

  if (LATEX_COMMAND_RE.test(trimmed)) {
    return { kind: 'katex', content: trimmed };
  }

  return { kind: 'text', content: raw };
}

/**
 * Extracts an embedded image src or inline SVG from HTML clipboard content.
 */
export function extractImageSrcFromHtml(html: string): { kind: 'image-url' | 'svg'; content: string } | null {
  if (!html) return null;

  const svgMatch = html.match(/<svg[\s\S]*?<\/svg>/i);
  if (svgMatch) {
    return { kind: 'svg', content: svgMatch[0] };
  }

  const imgMatch = html.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
  if (imgMatch && imgMatch[1]) {
    const src = imgMatch[1].trim();
    if (src.startsWith('data:image/') || /^https?:\/\//i.test(src)) {
      return { kind: 'image-url', content: src };
    }
  }

  return null;
}

export function htmlToPlainText(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').trim();
}

export function svgToDataUrl(svg: string): string {
  const withXmlns = svg.includes('xmlns=')
    ? svg
    : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withXmlns)}`;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read blob as data URL'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 320,
        height: img.naturalHeight || 220,
      });
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = dataUrl;
  });
}

/**
 * Scales natural image dimensions down to fit comfortably on the whiteboard while keeping aspect ratio.
 */
export function fitImageToBoard(
  naturalW: number,
  naturalH: number,
  maxDim = 480
): { width: number; height: number } {
  if (naturalW <= 0 || naturalH <= 0) return { width: 320, height: 220 };
  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  return {
    width: Math.max(24, Math.round(naturalW * scale)),
    height: Math.max(24, Math.round(naturalH * scale)),
  };
}

/**
 * Converts a remote image URL or SVG data URL into a PNG data URL when possible
 * so background removal and export work without CORS issues.
 */
async function normalizeImageToDataUrl(src: string): Promise<{ dataUrl: string; width: number; height: number }> {
  const dims = await loadImageDimensions(src);
  const fitted = fitImageToBoard(dims.width, dims.height);

  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg') || src.startsWith('data:image/webp')) {
    return { dataUrl: src, width: fitted.width, height: fitted.height };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = dims.width;
        canvas.height = dims.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: src, width: fitted.width, height: fitted.height });
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: fitted.width,
          height: fitted.height,
        });
      } catch {
        resolve({ dataUrl: src, width: fitted.width, height: fitted.height });
      }
    };
    img.onerror = () => resolve({ dataUrl: src, width: fitted.width, height: fitted.height });
    img.src = src;
  });
}

/**
 * Parses a paste event's DataTransfer into a board-ready payload.
 */
export async function parseClipboardDataTransfer(
  dataTransfer: DataTransfer | null
): Promise<ParsedClipboardPayload | null> {
  if (!dataTransfer) return null;

  // 1. Direct image files / blobs (e.g. Snipping Tool, Copy Image, file copy)
  for (const item of Array.from(dataTransfer.items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) {
        const rawUrl = await blobToDataUrl(file);
        const normalized = await normalizeImageToDataUrl(rawUrl);
        return { kind: 'image', ...normalized };
      }
    }
  }

  for (const file of Array.from(dataTransfer.files)) {
    if (file.type.startsWith('image/')) {
      const rawUrl = await blobToDataUrl(file);
      const normalized = await normalizeImageToDataUrl(rawUrl);
      return { kind: 'image', ...normalized };
    }
  }

  const plainText = dataTransfer.getData('text/plain');
  const html = dataTransfer.getData('text/html');

  // 2. Classified plain text (image URL, SVG, KaTeX, or text)
  if (plainText && plainText.trim()) {
    const classified = classifyPastedText(plainText);
    if (classified.kind === 'image-url') {
      try {
        const normalized = await normalizeImageToDataUrl(classified.content);
        return { kind: 'image', ...normalized };
      } catch {
        // Fallback to text if image URL fails to load
      }
    }
    if (classified.kind === 'svg') {
      const normalized = await normalizeImageToDataUrl(svgToDataUrl(classified.content));
      return { kind: 'image', ...normalized };
    }
    if (classified.kind === 'katex') {
      return { kind: 'katex', latex: classified.content };
    }
    return { kind: 'text', text: classified.content };
  }

  // 3. HTML fallback (e.g. copied image element or formatted text without text/plain)
  if (html) {
    const embedded = extractImageSrcFromHtml(html);
    if (embedded) {
      const src = embedded.kind === 'svg' ? svgToDataUrl(embedded.content) : embedded.content;
      try {
        const normalized = await normalizeImageToDataUrl(src);
        return { kind: 'image', ...normalized };
      } catch {
        // Continue to text fallback
      }
    }
    const extractedText = htmlToPlainText(html);
    if (extractedText) {
      const classified = classifyPastedText(extractedText);
      if (classified.kind === 'katex') {
        return { kind: 'katex', latex: classified.content };
      }
      return { kind: 'text', text: extractedText };
    }
  }

  return null;
}

/**
 * Reads from navigator.clipboard (used when clicking the Paste button in UI).
 */
export async function readNavigatorClipboard(): Promise<ParsedClipboardPayload | null> {
  if (!navigator.clipboard) return null;

  if (typeof navigator.clipboard.read === 'function') {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const rawUrl = await blobToDataUrl(blob);
          const normalized = await normalizeImageToDataUrl(rawUrl);
          return { kind: 'image', ...normalized };
        }
        if (item.types.includes('text/plain')) {
          const blob = await item.getType('text/plain');
          const text = await blob.text();
          if (text.trim()) {
            const classified = classifyPastedText(text);
            if (classified.kind === 'image-url') {
              try {
                const normalized = await normalizeImageToDataUrl(classified.content);
                return { kind: 'image', ...normalized };
              } catch {
                // fallback to text
              }
            }
            if (classified.kind === 'svg') {
              const normalized = await normalizeImageToDataUrl(svgToDataUrl(classified.content));
              return { kind: 'image', ...normalized };
            }
            if (classified.kind === 'katex') {
              return { kind: 'katex', latex: classified.content };
            }
            return { kind: 'text', text: classified.content };
          }
        }
        if (item.types.includes('text/html')) {
          const blob = await item.getType('text/html');
          const html = await blob.text();
          const embedded = extractImageSrcFromHtml(html);
          if (embedded) {
            const src = embedded.kind === 'svg' ? svgToDataUrl(embedded.content) : embedded.content;
            const normalized = await normalizeImageToDataUrl(src);
            return { kind: 'image', ...normalized };
          }
          const extracted = htmlToPlainText(html);
          if (extracted) {
            return { kind: 'text', text: extracted };
          }
        }
      }
    } catch {
      // Fallback to readText below
    }
  }

  if (typeof navigator.clipboard.readText === 'function') {
    const text = await navigator.clipboard.readText();
    if (text.trim()) {
      const classified = classifyPastedText(text);
      if (classified.kind === 'katex') {
        return { kind: 'katex', latex: classified.content };
      }
      return { kind: 'text', text: classified.content };
    }
  }

  return null;
}
