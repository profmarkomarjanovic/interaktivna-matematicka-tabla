import { describe, expect, it } from 'vitest';
import {
  classifyPastedText,
  extractImageSrcFromHtml,
  fitImageToBoard,
} from '../clipboard';
import {
  detectDominantBorderColor,
  hexToRgb,
  removeBackgroundFromImageData,
  rgbToHex,
} from '../imageBackground';

describe('smart clipboard classification', () => {
  it('recognizes delimited and raw LaTeX formulas as katex', () => {
    expect(classifyPastedText('$$x^2 + y^2 = r^2$$')).toEqual({
      kind: 'katex',
      content: 'x^2 + y^2 = r^2',
    });
    expect(classifyPastedText('$a \\cdot b$')).toEqual({
      kind: 'katex',
      content: 'a \\cdot b',
    });
    expect(classifyPastedText('\\[\\frac{a}{b}\\]')).toEqual({
      kind: 'katex',
      content: '\\frac{a}{b}',
    });
    expect(classifyPastedText('\\sqrt{x + 1}')).toEqual({
      kind: 'katex',
      content: '\\sqrt{x + 1}',
    });
  });

  it('recognizes image URLs, data URLs, and inline SVG', () => {
    expect(
      classifyPastedText('data:image/png;base64,iVBORw0KGgo=')
    ).toEqual({
      kind: 'image-url',
      content: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(
      classifyPastedText('https://example.com/diagram.png?v=1')
    ).toEqual({
      kind: 'image-url',
      content: 'https://example.com/diagram.png?v=1',
    });
    expect(
      classifyPastedText('<svg width="10" height="10"><circle cx="5" cy="5" r="4"/></svg>')
    ).toEqual({
      kind: 'svg',
      content: '<svg width="10" height="10"><circle cx="5" cy="5" r="4"/></svg>',
    });
  });

  it('treats regular prose and numbers as plain text', () => {
    expect(classifyPastedText('Zadatak 1: Izračunaj površinu trokuta.')).toEqual({
      kind: 'text',
      content: 'Zadatak 1: Izračunaj površinu trokuta.',
    });
  });

  it('extracts image src or SVG from HTML snippets', () => {
    expect(
      extractImageSrcFromHtml('<div><img src="data:image/png;base64,AAAA" alt="x"/></div>')
    ).toEqual({
      kind: 'image-url',
      content: 'data:image/png;base64,AAAA',
    });
    expect(
      extractImageSrcFromHtml('<p><svg viewBox="0 0 10 10"></svg></p>')
    ).toEqual({
      kind: 'svg',
      content: '<svg viewBox="0 0 10 10"></svg>',
    });
  });

  it('scales large images proportionally to fit the board', () => {
    expect(fitImageToBoard(1920, 1080, 480)).toEqual({ width: 480, height: 270 });
    expect(fitImageToBoard(200, 120, 480)).toEqual({ width: 200, height: 120 });
  });
});

describe('image background detection and removal', () => {
  it('converts between hex and rgb accurately', () => {
    expect(hexToRgb('#ffffff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#0f172a')).toEqual({ r: 15, g: 23, b: 42 });
    expect(rgbToHex({ r: 15, g: 23, b: 42 })).toBe('#0f172a');
  });

  it('detects dominant border color and transparency', () => {
    // 4x4 white opaque image with a black center pixel
    const width = 4;
    const height = 4;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
    const centerIdx = (1 * width + 1) * 4;
    data[centerIdx] = 0;
    data[centerIdx + 1] = 0;
    data[centerIdx + 2] = 0;

    const detected = detectDominantBorderColor(data, width, height);
    expect(detected.hex).toBe('#ffffff');
    expect(detected.hasTransparency).toBe(false);
  });

  it('removes matching color globally while keeping foreground pixels', () => {
    // 3x1 image: [white, black, near-white]
    const data = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
      250, 250, 250, 255,
    ]);
    const out = removeBackgroundFromImageData(
      data,
      3,
      1,
      { r: 255, g: 255, b: 255 },
      10,
      'global'
    );
    expect(out[3]).toBe(0); // pure white erased
    expect(out[7]).toBe(255); // black kept
    expect(out[11]).toBe(0); // near-white within tolerance erased
  });

  it('edges mode preserves enclosed interior white pixels', () => {
    // 5x5 image: white border, black ring at (1..3, 1..3), white center at (2, 2)
    const w = 5;
    const h = 5;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const isRing =
          x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
        const c = isRing ? 0 : 255;
        data[idx] = c;
        data[idx + 1] = c;
        data[idx + 2] = c;
        data[idx + 3] = 255;
      }
    }

    const out = removeBackgroundFromImageData(
      data,
      w,
      h,
      { r: 255, g: 255, b: 255 },
      10,
      'edges'
    );

    // Outer corner (0,0) should be transparent
    expect(out[3]).toBe(0);
    // Ring (1,1) should be opaque
    expect(out[(1 * w + 1) * 4 + 3]).toBe(255);
    // Enclosed center (2,2) should remain opaque
    expect(out[(2 * w + 2) * 4 + 3]).toBe(255);
  });
});
