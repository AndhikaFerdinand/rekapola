/**
 * RekaPola UI - Menu button (WAI-ARIA menu button pattern)
 * - Enter / Space / ArrowDown open and focus the first item
 * - ArrowUp / ArrowDown / Home / End move between items
 * - Escape and outside click close and return focus to the trigger
 */

export class MenuButton {
  constructor(triggerEl, menuEl, onSelect) {
    this.trigger = triggerEl;
    this.menu = menuEl;
    this.onSelect = onSelect;

    this.trigger.setAttribute('aria-haspopup', 'menu');
    this.trigger.setAttribute('aria-expanded', 'false');

    this.trigger.addEventListener('click', () => (this.isOpen() ? this.close() : this.open(0)));
    this.trigger.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.open(0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.open(-1);
      }
    });

    this.menu.addEventListener('keydown', e => this.handleMenuKey(e));
    this.menu.addEventListener('click', e => {
      const item = e.target.closest('[role="menuitem"]');
      if (!item || item.getAttribute('aria-disabled') === 'true') return;
      this.close(true);
      this.onSelect(item.dataset.value);
    });

    document.addEventListener('pointerdown', e => {
      if (this.isOpen() && !this.menu.contains(e.target) && !this.trigger.contains(e.target)) {
        this.close(false);
      }
    });
  }

  items() {
    return [...this.menu.querySelectorAll('[role="menuitem"]')];
  }

  isOpen() {
    return !this.menu.hidden;
  }

  open(index) {
    this.menu.hidden = false;
    this.trigger.setAttribute('aria-expanded', 'true');
    const list = this.items();
    const target = index < 0 ? list[list.length - 1] : list[index];
    target?.focus();
  }

  close(returnFocus = true) {
    this.menu.hidden = true;
    this.trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) this.trigger.focus();
  }

  handleMenuKey(e) {
    const list = this.items();
    const idx = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      list[(idx + 1) % list.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      list[(idx - 1 + list.length) % list.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      list[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      list[list.length - 1].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.close(true);
    } else if (e.key === 'Tab') {
      this.close(false);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      document.activeElement?.click();
    }
  }
}
