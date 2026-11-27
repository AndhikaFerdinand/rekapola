/**
 * RekaPola UI - Toast notifications
 * Polite live region, auto-dismiss after 4 s (non-critical feedback only).
 * Errors use tone 'error' so they are visually distinct, not colour-only (icon + text).
 */

import { icon } from './icons.js';

export class Toaster {
  constructor(regionEl, durationMs = 4000) {
    this.region = regionEl;
    this.durationMs = durationMs;
    this.timer = null;
  }

  show(message, tone = 'info') {
    const iconName = tone === 'error' ? 'triangle-alert' : tone === 'success' ? 'circle-check' : 'info';
    this.region.className = `toast toast-${tone}`;
    this.region.innerHTML = `${icon(iconName)}<span></span>`;
    this.region.querySelector('span').textContent = message;
    this.region.hidden = false;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.region.hidden = true;
    }, this.durationMs);
  }
}
