/**
 * RekaPola v1.0 - Color Conversion & Quantization Utilities
 * Pure modular functions for RGB, HEX, CMYK, and perceptual color distance.
 */

export function normalizeHex(hex) {
  if (!hex || typeof hex !== 'string') return '#000000';
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return '#' + clean.split('').map(c => c + c).join('').toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '#' + clean.toLowerCase();
  }
  return '#000000';
}

export function hexToRgb(hex) {
  const norm = normalizeHex(hex);
  return [
    parseInt(norm.slice(1, 3), 16),
    parseInt(norm.slice(3, 5), 16),
    parseInt(norm.slice(5, 7), 16)
  ];
}

export function rgbToHex(r, g, b) {
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [r, g, b].map(v => clamp(v).toString(16).padStart(2, '0')).join('');
}

export function hexToCmyk(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.9999) {
    return { c: 0, m: 0, y: 0, k: 100, formatted: '0/0/0/100' };
  }
  const c = Math.round(((1 - r - k) / (1 - k)) * 100);
  const m = Math.round(((1 - g - k) / (1 - k)) * 100);
  const y = Math.round(((1 - b - k) / (1 - k)) * 100);
  const kPct = Math.round(k * 100);
  return {
    c,
    m,
    y,
    k: kPct,
    formatted: `${c}/${m}/${y}/${kPct}`
  };
}

export function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const brightest = Math.max(l1, l2);
  const darkest = Math.min(l1, l2);
  return Number(((brightest + 0.05) / (darkest + 0.05)).toFixed(2));
}

export function colorDistanceSq(rgb1, rgb2) {
  const dr = rgb1[0] - rgb2[0];
  const dg = rgb1[1] - rgb2[1];
  const db = rgb1[2] - rgb2[2];
  // Redmean weighted Euclidean distance for human perception
  const rmean = (rgb1[0] + rgb2[0]) / 2;
  return (2 + rmean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rmean) / 256) * db * db;
}
