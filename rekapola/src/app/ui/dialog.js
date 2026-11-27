/**
 * RekaPola UI - Accessible modal dialog controller
 * Built on the native <dialog> element:
 * - showModal() makes background content inert and moves focus inside
 * - Escape closes (native behaviour)
 * - Focus returns to the control that opened the dialog
 * - Primary action shows a busy state while its async handler runs
 */

export class DialogController {
  constructor(dialogEl) {
    this.dialog = dialogEl;
    this.titleEl = dialogEl.querySelector('[data-dialog-title]');
    this.bodyEl = dialogEl.querySelector('[data-dialog-body]');
    this.primaryBtn = dialogEl.querySelector('[data-dialog-primary]');
    this.cancelBtn = dialogEl.querySelector('[data-dialog-cancel]');
    this.opener = null;

    this.cancelBtn.addEventListener('click', () => this.close());
    this.dialog.addEventListener('close', () => {
      if (this.opener && document.contains(this.opener)) {
        this.opener.focus();
      }
      this.opener = null;
    });
    // Click on the backdrop (outside the panel) closes, matching common dialog behaviour
    this.dialog.addEventListener('click', e => {
      if (e.target === this.dialog) this.close();
    });
  }

  /**
   * @param {object} opts
   * @param {string} opts.title
   * @param {string} opts.bodyHtml  Trusted, pre-escaped HTML
   * @param {string} [opts.primaryLabel]  Omit for an informational dialog
   * @param {'primary'|'danger'} [opts.tone]
   * @param {string} [opts.cancelLabel]
   * @param {Function} [opts.onPrimary]  May be async; dialog closes after it resolves
   */
  open({ title, bodyHtml, primaryLabel, tone = 'primary', cancelLabel, onPrimary }) {
    if (!this.dialog.open) {
      this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    this.titleEl.textContent = title;
    this.bodyEl.innerHTML = bodyHtml;
    this.cancelBtn.textContent = cancelLabel || (primaryLabel ? 'Batal' : 'Tutup');

    if (primaryLabel) {
      this.primaryBtn.hidden = false;
      this.primaryBtn.textContent = primaryLabel;
      this.primaryBtn.className = tone === 'danger' ? 'btn btn-danger' : 'btn btn-primary';
      this.primaryBtn.onclick = async () => {
        this.setBusy(true);
        try {
          await onPrimary?.();
        } finally {
          this.setBusy(false);
        }
        if (this.dialog.open) this.close();
      };
    } else {
      this.primaryBtn.hidden = true;
      this.primaryBtn.onclick = null;
    }

    if (!this.dialog.open) this.dialog.showModal();
    // Put focus on the safest control first (cancel), per destructive-action guidance
    (primaryLabel && tone !== 'danger' ? this.primaryBtn : this.cancelBtn).focus();
  }

  setBusy(isBusy) {
    this.primaryBtn.disabled = isBusy;
    this.primaryBtn.setAttribute('aria-busy', String(isBusy));
    this.cancelBtn.disabled = isBusy;
  }

  close() {
    if (this.dialog.open) this.dialog.close();
  }
}
