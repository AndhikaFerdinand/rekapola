/**
 * RekaPola UI - Tabs (WAI-ARIA tabs pattern, automatic activation)
 * ArrowLeft / ArrowRight / Home / End move between tabs; only the active tab is in the Tab order.
 */

export class Tabs {
  constructor(tablistEl, onChange) {
    this.tablist = tablistEl;
    this.onChange = onChange;
    this.tabs = [...tablistEl.querySelectorAll('[role="tab"]')];

    this.tabs.forEach(tab => {
      tab.addEventListener('click', () => this.select(tab.dataset.tab));
      tab.addEventListener('keydown', e => {
        const i = this.tabs.indexOf(tab);
        let next = null;
        if (e.key === 'ArrowRight') next = this.tabs[(i + 1) % this.tabs.length];
        else if (e.key === 'ArrowLeft') next = this.tabs[(i - 1 + this.tabs.length) % this.tabs.length];
        else if (e.key === 'Home') next = this.tabs[0];
        else if (e.key === 'End') next = this.tabs[this.tabs.length - 1];
        if (next) {
          e.preventDefault();
          this.select(next.dataset.tab);
          next.focus();
        }
      });
    });
  }

  select(name) {
    this.tabs.forEach(tab => {
      const active = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      if (panel) panel.hidden = !active;
    });
    this.onChange(name);
  }
}
