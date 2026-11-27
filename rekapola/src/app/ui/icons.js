/**
 * RekaPola UI - Icon helper
 * Renders references to the inline SVG sprite declared in index.html (Lucide outline set, ISC license).
 * Icons are decorative (aria-hidden) by default; the parent control must carry the accessible name.
 */

export function icon(name, extraClass = '') {
  const cls = extraClass ? `icon ${extraClass}` : 'icon';
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
