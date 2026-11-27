/**
 * RekaPola v1.0 - Production Studio Controller
 * Integrates modular UI components (DialogController, MenuButton, Tabs, Toaster, SVG Icons)
 * with Jakob's Law conventions, WCAG 2.2 AA accessibility, keyboard shortcuts, and full PRD F1-F6 logic:
 * - Zero emoji icons (100% crisp inline SVG Lucide sprite with proper aria-hidden / aria-label)
 * - Master-Detail Layer Inspector (select layer row -> inspect Opacity, Scale, Rotation below)
 * - Native <dialog> focus trapping, Escape dismissal, and focus restoration
 * - Destructive action confirmation dialog before deleting elements or resetting custom arrangements
 * - Inline form validation & error messages for Visual Extractor uploads
 * - Keyboard shortcuts: Ctrl/Cmd+Z (Undo), Ctrl/Cmd+Shift+Z / Ctrl+Y (Redo), Delete/Backspace (Remove element)
 */

import {
  APP_CONFIG,
  TRADITIONAL_PALETTES,
  SYMMETRY_GROUPS
} from '../config/constants.js';
import { hexToCmyk } from '../utils/colorUtils.js';
import { PakemRuleEngine } from '../features/pakem/pakemEngine.js';
import { DualLogicPatternEngine } from '../features/pattern-engine/patternEngine.js';
import { DEFAULT_LAYERS, LayerHistoryManager } from '../features/pattern-engine/layerManager.js';
import { VisualParameterExtractor } from '../features/visual-extractor/cvExtractor.js';
import { BlueprintGenerator } from '../features/blueprint-cad/blueprintGenerator.js';
import { AuthLedgerClient } from '../features/auth-ledger/authLedgerClient.js';
import { icon, escapeHtml } from './ui/icons.js';
import { DialogController } from './ui/dialog.js';
import { MenuButton } from './ui/menuButton.js';
import { Tabs } from './ui/tabs.js';
import { Toaster } from './ui/toast.js';

const $ = sel => document.querySelector(sel);

class RekaPolaStudioApp {
  constructor() {
    this.pakemEngine = new PakemRuleEngine();
    this.patternEngine = new DualLogicPatternEngine();
    this.historyManager = new LayerHistoryManager(APP_CONFIG.MAX_HISTORY_STEPS);
    this.authClient = new AuthLedgerClient(this.pakemEngine);

    const initialMotif = this.pakemEngine.getMotifById('parang');
    this.state = {
      activeTab: 'canvas', // 'canvas' | 'extractor' | 'blueprint'
      traditionFilter: 'ALL', // 'ALL' | 'BATIK' | 'SONGKET'
      searchQuery: '',
      motifId: initialMotif.id,
      renderMode: initialMotif.traditionType, // 'BATIK' | 'SONGKET'
      depth: initialMotif.defaultParams.depth,
      symmetry: initialMotif.defaultParams.symmetry,
      density: initialMotif.defaultParams.density,
      scale: initialMotif.defaultParams.scale,
      rotation: initialMotif.defaultParams.rotation,
      palette: { ...initialMotif.defaultParams.palette },
      layers: JSON.parse(JSON.stringify(DEFAULT_LAYERS)),
      selectedLayerId: 'main',
      elements: [],
      selectedElementIndex: -1,
      hasCustomElementEdits: false,
      zoomPct: 100,
      productType: 'kemeja_formal',
      sizeCode: 'M',
      patternMode: 'CAD_BEZIER', // 'CAD_BEZIER' | 'BASIC_RECT'
      uploadedImage: null,
      lastCvTelemetry: null,
      pakemDetailsOpen: true
    };

    this.patternCanvas = $('#pattern-canvas');
    this.patternCtx = this.patternCanvas.getContext('2d');
    this.blueprintCanvas = $('#blueprint-canvas');
    this.blueprintCtx = this.blueprintCanvas.getContext('2d');

    this.dialog = new DialogController($('#studio-modal'));
    this.toaster = new Toaster($('#toast'), 4000);
    this.tabs = new Tabs($('#workspace-tabs'), tabName => {
      this.state.activeTab = tabName;
      this.drawCanvases();
    });
    this.exportMenu = new MenuButton(
      $('#export-menu-btn'),
      $('#export-menu'),
      format => this.executeBlueprintExport(format)
    );
  }

  async init() {
    this.bindTopbarEvents();
    this.bindLeftPaneEvents();
    this.bindCenterWorkspaceEvents();
    this.bindRightInspectorEvents();
    this.bindExtractorEvents();
    this.bindKeyboardShortcuts();

    this.regenerateElements(false);
    await this.authClient.initSession();
    this.renderAllUI();
  }

  notify(message, tone = 'info') {
    this.toaster.show(message, tone);
  }

  getSerializableSnapshot() {
    return {
      motifId: this.state.motifId,
      renderMode: this.state.renderMode,
      depth: this.state.depth,
      symmetry: this.state.symmetry,
      density: this.state.density,
      scale: this.state.scale,
      rotation: this.state.rotation,
      palette: { ...this.state.palette },
      layers: JSON.parse(JSON.stringify(this.state.layers)),
      selectedLayerId: this.state.selectedLayerId,
      elements: JSON.parse(JSON.stringify(this.state.elements)),
      hasCustomElementEdits: this.state.hasCustomElementEdits
    };
  }

  applySnapshot(snap) {
    if (!snap) return;
    Object.assign(this.state, {
      motifId: snap.motifId,
      renderMode: snap.renderMode,
      depth: snap.depth,
      symmetry: snap.symmetry,
      density: snap.density,
      scale: snap.scale,
      rotation: snap.rotation,
      palette: { ...snap.palette },
      layers: JSON.parse(JSON.stringify(snap.layers)),
      selectedLayerId: snap.selectedLayerId || 'main',
      elements: JSON.parse(JSON.stringify(snap.elements)),
      hasCustomElementEdits: Boolean(snap.hasCustomElementEdits),
      selectedElementIndex: -1
    });
    this.renderAllUI();
  }

  recordHistory(actionLabel) {
    this.historyManager.recordAction(this.getSerializableSnapshot(), actionLabel);
    this.updateHistoryButtons();
  }

  regenerateElements(record = true) {
    if (record) this.recordHistory('Susun Ulang Tiling & Simetri');
    this.state.elements = this.patternEngine.generateTilingElements({
      canvasSize: APP_CONFIG.CANVAS_SIZE,
      density: this.state.density,
      symmetry: this.state.symmetry,
      baseRotationDeg: this.state.rotation
    });
    this.state.selectedElementIndex = -1;
    this.state.hasCustomElementEdits = false;
    this.drawCanvases();
    this.updateElementToolbarState();
  }

  drawCanvases() {
    const stats = this.patternEngine.renderPatternCanvas(this.patternCtx, this.state);
    BlueprintGenerator.renderBlueprintCanvas(this.blueprintCtx, this.patternCanvas, {
      productType: this.state.productType,
      sizeCode: this.state.sizeCode,
      patternMode: this.state.patternMode
    });
    this.updateTelemetryStrip(stats);
    this.renderPakemCard();
  }

  updateTelemetryStrip(renderStats) {
    const modeName = renderStats.renderMode === 'SONGKET' ? 'Grid Pakan-Lungsin' : 'Vektor Batik';
    $('#telemetry-render').textContent =
      `${modeName} · ${renderStats.renderTimeMs} ms (${renderStats.estimatedFps} FPS) · Node ${renderStats.nodeCount}/${renderStats.maxBudgetNodes}`;

    $('#telemetry-cv').textContent = this.state.lastCvTelemetry
      ? this.state.lastCvTelemetry.summaryText
      : 'Ekstraktor lokal siap (OffscreenCanvas ≤ 512×512 px)';
  }

  renderAllUI() {
    this.renderTopbarAuth();
    this.renderMotifList();
    this.renderLayerManager();
    this.renderInspectorControls();
    this.renderPaletteAndColors();
    this.updateHistoryButtons();
    this.updateElementToolbarState();
    this.drawCanvases();
  }

  renderTopbarAuth() {
    const u = this.authClient.currentUser;
    const roleSelect = $('#account-switcher');
    roleSelect.innerHTML = this.authClient.accounts
      .map(
        acc =>
          `<option value="${escapeHtml(acc.id)}" ${acc.id === u.id ? 'selected' : ''}>${escapeHtml(acc.name)}</option>`
      )
      .join('');

    $('#credit-count').textContent = String(u.credits);
    const planBadge = $('#plan-badge');
    planBadge.textContent = u.isPro ? `PRO · ${u.role}` : 'FREE';
    planBadge.className = u.isPro ? 'badge badge-pro' : 'badge';

    const upgradeBtn = $('#upgrade-btn');
    upgradeBtn.hidden = Boolean(u.isPro);

    // Update CAD menu item badges cleanly based on subscription tier while preserving PRD contract text
    document.querySelectorAll('[data-cad-badge]').forEach(badge => {
      badge.textContent = u.isPro ? 'CAD 1:1 Aktif' : 'Segera Hadir (CAD 1:1)';
    });
  }

  renderMotifList() {
    const query = this.state.searchQuery.trim().toLowerCase();
    const activeMotifs = this.pakemEngine.getActiveMotifs(this.state.traditionFilter).filter(m => {
      if (!query) return true;
      return (
        m.name.toLowerCase().includes(query) ||
        m.originRegion.toLowerCase().includes(query) ||
        m.traditionType.toLowerCase().includes(query)
      );
    });

    $('#motif-count').textContent = `${activeMotifs.length} motif`;

    const listEl = $('#motif-catalog-list');
    if (activeMotifs.length === 0) {
      listEl.innerHTML = `<li class="empty-state">Tidak ada motif yang cocok dengan pencarian "${escapeHtml(this.state.searchQuery)}".</li>`;
      return;
    }

    listEl.innerHTML = activeMotifs
      .map(m => {
        const isCurrent = m.id === this.state.motifId;
        return `
          <li>
            <button class="motif-option" type="button" data-motif-id="${escapeHtml(m.id)}" aria-current="${isCurrent ? 'true' : 'false'}">
              <span class="motif-name">${escapeHtml(m.name)}</span>
              <span class="badge">${escapeHtml(m.traditionType)}</span>
              <span class="motif-meta">${escapeHtml(m.originRegion)} · ${escapeHtml(m.curationBadge)}</span>
            </button>
          </li>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-motif-id]').forEach(btn => {
      btn.onclick = () => {
        const nextMotif = this.pakemEngine.getMotifById(btn.dataset.motifId);
        this.recordHistory(`Pilih Motif ${nextMotif.name}`);
        this.state.motifId = nextMotif.id;
        this.state.renderMode = nextMotif.traditionType;
        this.state.depth = nextMotif.defaultParams.depth;
        this.state.symmetry = nextMotif.defaultParams.symmetry;
        this.state.density = nextMotif.defaultParams.density;
        this.state.scale = nextMotif.defaultParams.scale;
        this.state.rotation = nextMotif.defaultParams.rotation;
        this.state.palette = { ...nextMotif.defaultParams.palette };
        this.regenerateElements(false);
        this.renderAllUI();
        // Close mobile drawer automatically after picking a motif on narrow viewports
        $('#studio').classList.remove('is-drawer-open');
      };
    });
  }

  renderLayerManager() {
    // Ensure selectedLayerId always points to an existing layer
    if (!this.state.layers.some(l => l.id === this.state.selectedLayerId)) {
      this.state.selectedLayerId = this.state.layers[0]?.id || 'main';
    }

    const listEl = $('#layer-manager-list');
    listEl.innerHTML = this.state.layers
      .map(layer => {
        const isSelected = layer.id === this.state.selectedLayerId;
        const rowCls = [
          'layer-row',
          isSelected ? 'is-selected' : '',
          !layer.visible ? 'is-hidden' : ''
        ]
          .filter(Boolean)
          .join(' ');

        return `
          <li class="${rowCls}">
            <button class="btn btn-ghost btn-sm btn-icon" type="button"
              data-layer-vis="${escapeHtml(layer.id)}"
              aria-pressed="${String(layer.visible)}"
              aria-label="${layer.visible ? 'Sembunyikan' : 'Tampilkan'} ${escapeHtml(layer.name)}"
              title="${layer.visible ? 'Sembunyikan layer' : 'Tampilkan layer'}">
              ${icon(layer.visible ? 'eye' : 'eye-off')}
            </button>
            <button class="layer-name" type="button"
              data-layer-select="${escapeHtml(layer.id)}"
              aria-current="${isSelected ? 'true' : 'false'}">
              ${escapeHtml(layer.name)}
            </button>
            <button class="btn btn-ghost btn-sm btn-icon" type="button"
              data-layer-lock="${escapeHtml(layer.id)}"
              aria-pressed="${String(layer.locked)}"
              aria-label="${layer.locked ? 'Buka kunci' : 'Kunci'} ${escapeHtml(layer.name)}"
              title="${layer.locked ? 'Buka kunci layer' : 'Kunci layer'}">
              ${icon(layer.locked ? 'lock' : 'unlock')}
            </button>
          </li>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-layer-select]').forEach(btn => {
      btn.onclick = () => {
        this.state.selectedLayerId = btn.dataset.layerSelect;
        this.renderLayerManager();
      };
    });

    listEl.querySelectorAll('[data-layer-vis]').forEach(btn => {
      btn.onclick = () => {
        const layer = this.state.layers.find(l => l.id === btn.dataset.layerVis);
        if (!layer) return;
        this.recordHistory(`Visibilitas ${layer.name}`);
        layer.visible = !layer.visible;
        this.renderLayerManager();
        this.drawCanvases();
      };
    });

    listEl.querySelectorAll('[data-layer-lock]').forEach(btn => {
      btn.onclick = () => {
        const layer = this.state.layers.find(l => l.id === btn.dataset.layerLock);
        if (!layer) return;
        layer.locked = !layer.locked;
        this.renderLayerManager();
      };
    });

    this.renderSelectedLayerProperties();
  }

  renderSelectedLayerProperties() {
    const propsEl = $('#layer-props');
    const layer = this.state.layers.find(l => l.id === this.state.selectedLayerId);
    if (!layer) {
      propsEl.innerHTML = '';
      return;
    }

    const opPct = Math.round((layer.opacity ?? 1) * 100);
    const scPct = Math.round((layer.scale ?? 1) * 100);
    const rotDeg = Math.round(layer.rotation ?? 0);
    const isCustom = !['bg', 'main', 'isen', 'tumpal'].includes(layer.id);

    propsEl.innerHTML = `
      <div class="section-head" style="min-height:22px;margin-bottom:8px">
        <span class="layer-props-title" style="margin:0">${escapeHtml(layer.name)}</span>
        ${
          isCustom
            ? `<button class="btn btn-ghost btn-sm btn-icon" type="button" id="delete-custom-layer-btn"
                 aria-label="Hapus ${escapeHtml(layer.name)}" title="Hapus layer tambahan" ${layer.locked ? 'disabled' : ''}>
                 ${icon('trash')}
               </button>`
            : `<span class="hint">${layer.locked ? 'Terkunci' : 'Aktif'}</span>`
        }
      </div>
      <div class="field">
        <label class="field-label" for="layer-opacity-slider">
          Opasitas <output class="num" id="layer-opacity-val" for="layer-opacity-slider">${opPct}%</output>
        </label>
        <input type="range" id="layer-opacity-slider" min="10" max="100" value="${opPct}" ${layer.locked ? 'disabled' : ''}>
      </div>
      <div class="field">
        <label class="field-label" for="layer-scale-slider">
          Skala layer <output class="num" id="layer-scale-val" for="layer-scale-slider">${scPct}%</output>
        </label>
        <input type="range" id="layer-scale-slider" min="50" max="150" value="${scPct}" ${layer.locked ? 'disabled' : ''}>
      </div>
      <div class="field" style="margin-bottom:0">
        <label class="field-label" for="layer-rot-slider">
          Rotasi layer <output class="num" id="layer-rot-val" for="layer-rot-slider">${rotDeg}°</output>
        </label>
        <input type="range" id="layer-rot-slider" min="0" max="180" value="${rotDeg}" ${layer.locked ? 'disabled' : ''}>
      </div>
    `;

    const opSlider = $('#layer-opacity-slider');
    const scSlider = $('#layer-scale-slider');
    const rotSlider = $('#layer-rot-slider');

    let recordedThisDrag = false;
    const ensureHistoryOnce = label => {
      if (!recordedThisDrag) {
        this.recordHistory(label);
        recordedThisDrag = true;
      }
    };
    const resetDragGuard = () => {
      recordedThisDrag = false;
    };

    opSlider.oninput = e => {
      if (layer.locked) return;
      ensureHistoryOnce(`Opasitas ${layer.name}`);
      const v = Number(e.target.value);
      layer.opacity = v / 100;
      $('#layer-opacity-val').textContent = `${v}%`;
      this.drawCanvases();
    };
    opSlider.onchange = resetDragGuard;

    scSlider.oninput = e => {
      if (layer.locked) return;
      ensureHistoryOnce(`Skala ${layer.name}`);
      const v = Number(e.target.value);
      layer.scale = v / 100;
      $('#layer-scale-val').textContent = `${v}%`;
      this.drawCanvases();
    };
    scSlider.onchange = resetDragGuard;

    rotSlider.oninput = e => {
      if (layer.locked) return;
      ensureHistoryOnce(`Rotasi ${layer.name}`);
      const v = Number(e.target.value);
      layer.rotation = v;
      $('#layer-rot-val').textContent = `${v}°`;
      this.drawCanvases();
    };
    rotSlider.onchange = resetDragGuard;

    const delLayerBtn = $('#delete-custom-layer-btn');
    if (delLayerBtn) {
      delLayerBtn.onclick = () => {
        this.dialog.open({
          title: `Hapus "${layer.name}"?`,
          bodyHtml: `<p>Layer ornamen tambahan ini akan dihapus dari kanvas. Anda masih dapat membatalkannya melalui <strong>Undo</strong>.</p>`,
          primaryLabel: 'Hapus Layer',
          tone: 'danger',
          cancelLabel: 'Pertahankan',
          onPrimary: () => {
            this.recordHistory(`Hapus ${layer.name}`);
            this.state.layers = this.state.layers.filter(l => l.id !== layer.id);
            this.state.selectedLayerId = 'main';
            this.renderLayerManager();
            this.drawCanvases();
            this.notify(`${layer.name} dihapus`, 'info');
          }
        });
      };
    }
  }

  renderPakemCard() {
    const res = this.pakemEngine.evaluate(this.state.motifId, this.state.productType);
    const card = $('#pakem-status-card');

    // Preserve user's disclosure state across re-renders
    const existingDetails = card.querySelector('details');
    if (existingDetails) {
      this.state.pakemDetailsOpen = existingDetails.open;
    }

    const statusIconName =
      res.status === 'RESTRICTED'
        ? 'octagon-x'
        : res.status === 'WARN'
          ? 'triangle-alert'
          : 'circle-check';

    card.className = `pakem-card ${res.colorClass}`;
    card.innerHTML = `
      <div class="pakem-head">
        ${icon(statusIconName)}
        <span>${escapeHtml(res.statusLabel)}</span>
        <span class="pakem-time">${res.evaluationTimeMs} ms</span>
      </div>
      <p class="pakem-reason">${escapeHtml(res.reason)}</p>
      <p class="pakem-rec"><strong>Saran kurasi:</strong> ${escapeHtml(res.recommendation)}</p>
      <details class="disclosure" ${this.state.pakemDetailsOpen ? 'open' : ''}>
        <summary>
          ${icon('chevron-down')}
          <span>Filosofi, Sumber Literatur &amp; Atribusi</span>
        </summary>
        <p class="meta-philosophy">${escapeHtml(res.philosophySummary)}</p>
        <dl class="meta-list">
          <dt>Motif</dt>
          <dd>${escapeHtml(res.motifName)} <span class="badge">${escapeHtml(res.curationBadge)}</span></dd>
          <dt>Asal</dt>
          <dd>${escapeHtml(res.originRegion)}</dd>
          <dt>Mitra</dt>
          <dd>${escapeHtml(res.sanggarName)} <span class="mono">(${escapeHtml(res.mouRef)})</span></dd>
          <dt>Rujukan</dt>
          <dd>${escapeHtml(res.sourceCitation)}</dd>
          <dt>Watermark</dt>
          <dd class="mono">${escapeHtml(res.watermarkText)}</dd>
        </dl>
      </details>
    `;

    const nextDetails = card.querySelector('details');
    if (nextDetails) {
      nextDetails.addEventListener('toggle', () => {
        this.state.pakemDetailsOpen = nextDetails.open;
      });
    }
  }

  renderInspectorControls() {
    $('#mode-batik-btn').setAttribute('aria-pressed', String(this.state.renderMode === 'BATIK'));
    $('#mode-songket-btn').setAttribute('aria-pressed', String(this.state.renderMode === 'SONGKET'));

    $('#slider-depth').value = this.state.depth;
    $('#val-depth').textContent = String(this.state.depth);

    $('#select-symmetry').value = this.state.symmetry;

    $('#slider-density').value = this.state.density;
    $('#val-density').textContent = `${this.state.density}×${this.state.density}`;

    $('#slider-scale').value = this.state.scale;
    $('#val-scale').textContent = `${this.state.scale}%`;

    $('#slider-rotation').value = this.state.rotation;
    $('#val-rotation').textContent = `${this.state.rotation}°`;

    $('#select-product-target').value = this.state.productType;
    $('#select-garment-size').value = this.state.sizeCode;
    $('#select-pattern-mode').value = this.state.patternMode;
  }

  renderPaletteAndColors() {
    const isPro = this.authClient.currentUser.isPro;
    const palContainer = $('#traditional-palettes');
    palContainer.innerHTML = Object.values(TRADITIONAL_PALETTES)
      .map(
        p => `
          <button class="palette-option" type="button" data-palette-id="${escapeHtml(p.id)}">
            <span class="palette-strip" aria-hidden="true">
              <i style="background:${escapeHtml(p.colors.bg)}"></i>
              <i style="background:${escapeHtml(p.colors.main)}"></i>
              <i style="background:${escapeHtml(p.colors.isen)}"></i>
              <i style="background:${escapeHtml(p.colors.tumpal)}"></i>
            </span>
            <span>${escapeHtml(p.name)}</span>
          </button>
        `
      )
      .join('');

    palContainer.querySelectorAll('[data-palette-id]').forEach(btn => {
      btn.onclick = () => {
        const pal = TRADITIONAL_PALETTES[btn.dataset.paletteId];
        if (!pal) return;
        this.recordHistory(`Palet ${pal.name}`);
        this.state.palette = { ...pal.colors };
        this.updateColorPickersInPlace();
        this.drawCanvases();
      };
    });

    if (!this._colorInputsInitialized) {
      const roles = [
        ['bg', 'Latar Kain'],
        ['main', 'Motif Utama'],
        ['isen', 'Isen-isen / Emas'],
        ['tumpal', 'Tumpal / Pinggiran']
      ];
      $('#color-layer-pickers').innerHTML = roles
        .map(
          ([key, label]) => `
            <div class="color-row">
              <div>
                <label class="color-row-label" for="color-input-${key}">${label}</label>
                <div class="color-row-value" data-color-meta="${key}"></div>
              </div>
              <input type="color" id="color-input-${key}" data-color-input="${key}" aria-label="Warna ${label}">
            </div>
          `
        )
        .join('');

      $('#color-layer-pickers')
        .querySelectorAll('[data-color-input]')
        .forEach(inp => {
          inp.addEventListener('mousedown', e => {
            if (!this.authClient.currentUser.isPro) {
              e.preventDefault();
              this.promptProUpgrade();
            }
          });
          inp.addEventListener('click', e => {
            if (!this.authClient.currentUser.isPro) {
              e.preventDefault();
              this.promptProUpgrade();
            }
          });
          inp.addEventListener('input', () => {
            if (!this.authClient.currentUser.isPro) {
              inp.value = this.state.palette[inp.dataset.colorInput];
              return;
            }
            const k = inp.dataset.colorInput;
            this.state.palette[k] = inp.value;
            const meta = $('#color-layer-pickers').querySelector(`[data-color-meta="${k}"]`);
            if (meta) {
              meta.textContent = `${inp.value.toUpperCase()} · CMYK ${hexToCmyk(inp.value).formatted}`;
            }
            this.drawCanvases();
          });
        });

      this._colorInputsInitialized = true;
    }

    this.updateColorPickersInPlace();
    $('#pro-color-lock').hidden = Boolean(isPro);
  }

  updateColorPickersInPlace() {
    const isPro = this.authClient.currentUser.isPro;
    $('#color-layer-pickers')
      .querySelectorAll('[data-color-input]')
      .forEach(inp => {
        const k = inp.dataset.colorInput;
        inp.value = this.state.palette[k] || '#000000';
      });
    $('#color-layer-pickers')
      .querySelectorAll('[data-color-meta]')
      .forEach(meta => {
        const k = meta.dataset.colorMeta;
        const hex = (this.state.palette[k] || '#000000').toUpperCase();
        meta.textContent = isPro ? `${hex} · CMYK ${hexToCmyk(hex).formatted}` : `${hex} · CMYK Terkunci (Pro)`;
      });
  }

  updateHistoryButtons() {
    const meta = this.historyManager.getHistoryMeta();
    $('#undo-btn').disabled = !meta.canUndo;
    $('#redo-btn').disabled = !meta.canRedo;
    $('#history-counter').textContent = `${meta.undoCount}/${meta.maxHistory}`;
  }

  updateElementToolbarState() {
    const hasSelection = this.state.selectedElementIndex >= 0;
    ['#el-grow-btn', '#el-shrink-btn', '#el-rotate-btn', '#el-delete-btn'].forEach(sel => {
      const btn = $(sel);
      if (btn) btn.disabled = !hasSelection;
    });
    const hint = $('#canvas-hint');
    if (hint) {
      hint.textContent = hasSelection
        ? `Elemen #${this.state.selectedElementIndex + 1} terpilih — seret untuk menggeser, scroll untuk skala, atau tekan Delete untuk menghapus.`
        : 'Klik elemen untuk memilih, seret untuk menggeser, scroll untuk mengubah ukuran.';
    }
  }

  performUndo() {
    const prev = this.historyManager.undo(this.getSerializableSnapshot());
    if (prev) {
      this.applySnapshot(prev);
      this.notify('Perubahan dibatalkan (Undo)', 'info');
    }
  }

  performRedo() {
    const next = this.historyManager.redo(this.getSerializableSnapshot());
    if (next) {
      this.applySnapshot(next);
      this.notify('Perubahan diulangi (Redo)', 'info');
    }
  }

  promptProUpgrade() {
    $('#studio-modal').classList.remove('is-wide');
    this.dialog.open({
      title: 'Upgrade ke RekaPola Pro — Rp99.000/bulan',
      bodyHtml: `
        <p>Aktifkan fitur produksi penuh melalui verifikasi webhook pembayaran server-side:</p>
        <ul>
          <li><strong>Full Color Picker</strong> — spektrum warna HEX bebas &amp; kalkulasi CMYK presisi di seluruh layer.</li>
          <li><strong>Ekspor Resolusi Cetak 300 DPI</strong> (1920×1360 px) lengkap dengan skala referensi 10 cm.</li>
          <li><strong>Pola Garmen Parametrik CAD 1:1 (.DXF &amp; .PDF)</strong> — kurva kerung lengan/leher ukuran S–XXL.</li>
          <li><strong>+20 Kredit Produksi Bulanan</strong> tercatat otomatis pada <code>credit_ledger</code>.</li>
        </ul>
      `,
      primaryLabel: 'Aktifkan Pro (+20 Kredit)',
      cancelLabel: 'Tutup',
      onPrimary: async () => {
        try {
          const wh = await this.authClient.triggerVerifiedPaymentWebhook({
            provider: 'MIDTRANS',
            packageType: 'PRO_SUBSCRIPTION'
          });
          this.renderAllUI();
          this.notify(`Langganan Pro aktif (+${wh.creditsAdded} kredit · ${wh.orderId})`, 'success');
        } catch (err) {
          this.notify(err.message, 'error');
        }
      }
    });
  }

  promptTopUpModal() {
    $('#studio-modal').classList.remove('is-wide');
    this.dialog.open({
      title: 'Top Up Saldo Kredit Produksi',
      bodyHtml: `
        <p>Setiap penambahan dan pemakaian kredit diverifikasi di server menggunakan transaksi atomik pada tabel <code>credit_ledger</code>.</p>
        <div class="spec-box">
          <div>Paket: +15 Kredit Ekstraksi &amp; Ekspor</div>
          <div>Biaya: Rp25.000 (Midtrans SHA-512 Signed Webhook)</div>
          <div>Bagi Hasil Mitra: Rp500 / kredit ekspor motif sanggar</div>
        </div>
      `,
      primaryLabel: 'Top Up +15 Kredit (Rp25.000)',
      cancelLabel: 'Batal',
      onPrimary: async () => {
        try {
          const wh = await this.authClient.triggerVerifiedPaymentWebhook({
            provider: 'MIDTRANS',
            packageType: 'TOPUP_15'
          });
          this.renderAllUI();
          this.notify(`Saldo bertambah +${wh.creditsAdded} kredit (${wh.orderId})`, 'success');
        } catch (err) {
          this.notify(err.message, 'error');
        }
      }
    });
  }

  async openGovernanceModal() {
    const summary = await this.authClient.syncGovernanceSummary();
    const userRole = this.authClient.currentUser.role;
    const canManageOptOut = ['SANGGAR_PARTNER', 'ADMIN_CURATOR'].includes(userRole);

    const motifRows = (summary.motifs || [])
      .map(m => {
        const optedOut = Boolean(m.is_opted_out || m.isOptedOut);
        const mouRef = m.mou_ref || m.mouRef || '-';
        const sanggarName = m.sanggar_name || m.sanggarName || '-';
        return `
          <tr>
            <td>
              <strong>${escapeHtml(m.name)}</strong>
              <span class="cell-sub">${escapeHtml(mouRef)}</span>
            </td>
            <td>${escapeHtml(sanggarName)}</td>
            <td>
              <span class="status-text ${optedOut ? 'is-off' : 'is-active'}">
                ${optedOut ? 'Ditarik (Opt-Out)' : 'Aktif'}
              </span>
            </td>
            <td class="cell-actions">
              <button class="btn btn-sm ${optedOut ? '' : 'btn-danger'}" type="button"
                data-gov-optout="${escapeHtml(m.id)}"
                data-current-opt="${optedOut ? '1' : '0'}"
                ${canManageOptOut ? '' : 'disabled title="Hanya tersedia untuk peran SANGGAR_PARTNER atau ADMIN_CURATOR"'}>
                ${optedOut ? 'Pulihkan Lisensi' : 'Tarik Lisensi'}
              </button>
            </td>
          </tr>
        `;
      })
      .join('');

    const royalties = summary.royaltyTransactions || [];
    const royaltyMarkup =
      royalties.length > 0
        ? `<ul class="ledger-list">
            ${royalties
              .slice(0, 8)
              .map(
                r => `
                  <li>
                    <span><strong>${escapeHtml(r.sanggar_name || r.sanggarName)}</strong> · ${escapeHtml(r.motif_name || r.motifId)}</span>
                    <span class="ledger-amount">+Rp${escapeHtml(r.amount_idr || r.amountIdr)} (${escapeHtml(r.payout_status || r.payoutStatus)})</span>
                  </li>
                `
              )
              .join('')}
           </ul>`
        : `<p class="empty-state" style="border:1px solid var(--border);border-radius:var(--radius-md)">Belum ada transaksi royalti tercatat pada sesi ini. Ekspor cetak biru motif terkurasi sanggar untuk memicu alokasi otomatis.</p>`;

    $('#studio-modal').classList.add('is-wide');
    this.dialog.open({
      title: 'Tata Kelola Hak Budaya, Lisensi MoU & Royalti Sanggar',
      bodyHtml: `
        <p>
          Peran aktif: <strong class="mono">${escapeHtml(userRole)}</strong>.
          ${
            canManageOptOut
              ? 'Anda memiliki wewenang untuk menarik atau memulihkan lisensi motif (Opt-Out).'
              : 'Alihkan akun pada bilah atas ke SANGGAR_PARTNER atau ADMIN_CURATOR untuk mengelola Opt-Out lisensi.'
          }
        </p>
        <div class="table-wrap" style="margin-top:12px">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Motif &amp; Referensi MoU</th>
                <th scope="col">Mitra Sanggar / Sumber</th>
                <th scope="col">Status Lisensi</th>
                <th scope="col" class="cell-actions">Tindakan</th>
              </tr>
            </thead>
            <tbody>${motifRows}</tbody>
          </table>
        </div>
        <h3 class="subhead">Catatan Royalty Ledger (UU No. 28/2014 &amp; PP No. 56/2022)</h3>
        ${royaltyMarkup}
      `,
      cancelLabel: 'Tutup'
    });

    $('#modal-body')
      .querySelectorAll('[data-gov-optout]')
      .forEach(btn => {
        btn.onclick = async () => {
          const motifId = btn.dataset.govOptout;
          const nextOptOut = btn.dataset.currentOpt !== '1';
          btn.disabled = true;
          try {
            const res = await this.authClient.toggleMotifOptOut(motifId, nextOptOut);
            if (nextOptOut && this.state.motifId === motifId) {
              const remaining = this.pakemEngine.getActiveMotifs('ALL');
              if (remaining.length > 0) {
                this.state.motifId = remaining[0].id;
              }
            }
            this.renderAllUI();
            this.notify(
              `${res.name}: ${res.isOptedOut ? 'Lisensi ditarik (Opt-Out)' : 'Lisensi dipulihkan'}`,
              res.isOptedOut ? 'info' : 'success'
            );
            await this.openGovernanceModal();
          } catch (err) {
            btn.disabled = false;
            this.notify(err.message, 'error');
          }
        };
      });
  }

  async executeBlueprintExport(format = 'PNG') {
    const pakemResult = this.pakemEngine.evaluate(this.state.motifId, this.state.productType);

    // Soft confirmation block when Pakem Rule Engine returns TIDAK DIREKOMENDASIKAN (RESTRICTED)
    if (pakemResult.requiresSoftConfirmation && !this._confirmedRestrictedExport) {
      $('#studio-modal').classList.remove('is-wide');
      this.dialog.open({
        title: 'Peringatan Filosofis Pakem Budaya',
        bodyHtml: `
          <p>Penempatan <strong>${escapeHtml(pakemResult.motifName)}</strong> pada <strong>${escapeHtml(pakemResult.productName)}</strong> berstatus <strong style="color:var(--danger)">${escapeHtml(pakemResult.statusLabel)}</strong>.</p>
          <div class="callout">${escapeHtml(pakemResult.reason)}</div>
          <p><strong>Rekomendasi:</strong> ${escapeHtml(pakemResult.recommendation)}</p>
          <p>Tetap lanjutkan ekspor berkas dengan menyertakan blok atribusi budaya?</p>
        `,
        primaryLabel: 'Tetap Ekspor dengan Atribusi',
        tone: 'danger',
        cancelLabel: 'Ubah Produk / Motif',
        onPrimary: async () => {
          this._confirmedRestrictedExport = true;
          try {
            await this.executeBlueprintExport(format);
          } finally {
            this._confirmedRestrictedExport = false;
          }
        }
      });
      return;
    }

    const isPro = this.authClient.currentUser.isPro;
    if ((format === 'DXF' || format === 'PDF') && !isPro) {
      this.promptProUpgrade();
      return;
    }

    const exportBtn = $('#export-png-btn');
    exportBtn.disabled = true;
    exportBtn.setAttribute('aria-busy', 'true');

    try {
      const authRes = await this.authClient.authorizeAndConsumeExport({
        motifId: this.state.motifId,
        format,
        requestedDpi: isPro ? 300 : 72
      });

      const prevSel = this.state.selectedElementIndex;
      this.state.selectedElementIndex = -1;
      this.drawCanvases();

      if (format === 'PNG') {
        const pngOut = BlueprintGenerator.composeExportPngDataUrl(this.blueprintCanvas, {
          isPro: authRes.authorizedDpi === 300,
          pakemResult,
          sizeCode: this.state.sizeCode,
          patternMode: this.state.patternMode,
          palette: this.state.palette,
          symmetry: this.state.symmetry,
          depth: this.state.depth,
          renderMode: this.state.renderMode
        });

        const link = document.createElement('a');
        link.href = pngOut.dataUrl;
        link.download = `rekapola-blueprint-${this.state.motifId}-${this.state.sizeCode}-${pngOut.dpi}dpi.png`;
        link.click();
      } else if (format === 'DXF') {
        const dxfString = BlueprintGenerator.generateDxf1to1({
          sizeCode: this.state.sizeCode,
          pakemResult
        });
        const blob = new Blob([dxfString], { type: 'application/dxf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `rekapola-cad-1to1-${this.state.motifId}-${this.state.sizeCode}.dxf`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } else if (format === 'PDF') {
        const pdfString = BlueprintGenerator.generatePdf1to1({
          sizeCode: this.state.sizeCode,
          pakemResult,
          palette: this.state.palette
        });
        const blob = new Blob([pdfString], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `rekapola-cad-1to1-${this.state.motifId}-${this.state.sizeCode}.pdf`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }

      this.state.selectedElementIndex = prevSel;
      this.renderAllUI();

      const royaltyNote = authRes.transaction?.royaltyAllocated
        ? ` · Royalti +Rp${authRes.transaction.royaltyAllocated.amountIdr} untuk ${authRes.transaction.royaltyAllocated.sanggarName}`
        : '';
      this.notify(`Berkas .${format} berhasil diunduh (−1 kredit${royaltyNote})`, 'success');
    } catch (err) {
      if (String(err.message).toLowerCase().includes('kredit')) {
        this.promptTopUpModal();
      } else {
        this.notify(err.message, 'error');
      }
    } finally {
      exportBtn.disabled = false;
      exportBtn.removeAttribute('aria-busy');
    }
  }

  bindTopbarEvents() {
    const toggleBtn = $('#toggle-library-btn');
    const studioEl = $('#studio');
    const tabletMq = window.matchMedia('(max-width: 1023px)');

    const syncLibraryAria = () => {
      if (tabletMq.matches) {
        toggleBtn.setAttribute('aria-expanded', String(studioEl.classList.contains('is-drawer-open')));
      } else {
        toggleBtn.setAttribute('aria-expanded', String(!studioEl.classList.contains('is-left-collapsed')));
      }
    };
    syncLibraryAria();
    tabletMq.addEventListener('change', syncLibraryAria);

    toggleBtn.onclick = () => {
      if (tabletMq.matches) {
        studioEl.classList.toggle('is-drawer-open');
      } else {
        studioEl.classList.toggle('is-left-collapsed');
      }
      syncLibraryAria();
    };

    const themeBtn = $('#theme-toggle-btn');
    themeBtn.onclick = () => {
      const root = document.documentElement;
      const nextTheme = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', nextTheme);
      const toLight = nextTheme === 'dark';
      themeBtn.innerHTML = icon(toLight ? 'sun' : 'moon');
      themeBtn.setAttribute('aria-label', toLight ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
      themeBtn.setAttribute('title', toLight ? 'Ganti ke tema terang (Alabaster)' : 'Ganti ke tema gelap');
    };

    $('#account-switcher').onchange = async e => {
      try {
        await this.authClient.switchAccount(e.target.value);
        this.renderAllUI();
        this.notify(`Beralih ke akun ${this.authClient.currentUser.name}`, 'info');
      } catch (err) {
        this.notify(err.message, 'error');
      }
    };

    $('#upgrade-btn').onclick = () => this.promptProUpgrade();
    $('#pro-color-unlock-btn').onclick = () => this.promptProUpgrade();
    $('#credit-btn').onclick = () => this.promptTopUpModal();
    $('#governance-btn').onclick = () => this.openGovernanceModal();
    $('#export-png-btn').onclick = () => this.executeBlueprintExport('PNG');
  }

  bindLeftPaneEvents() {
    $('#motif-search').oninput = e => {
      this.state.searchQuery = e.target.value;
      this.renderMotifList();
    };

    document.querySelectorAll('[data-tradition-filter]').forEach(btn => {
      btn.onclick = () => {
        this.state.traditionFilter = btn.dataset.traditionFilter;
        document.querySelectorAll('[data-tradition-filter]').forEach(b => {
          b.setAttribute('aria-pressed', String(b.dataset.traditionFilter === this.state.traditionFilter));
        });
        this.renderMotifList();
      };
    });

    $('#add-custom-layer-btn').onclick = () => {
      this.recordHistory('Tambah Layer Ornamen');
      const idx = this.state.layers.length + 1;
      const newId = `custom-${Date.now()}`;
      this.state.layers.push({
        id: newId,
        name: `Ornamen #${idx}`,
        role: 'CUSTOM',
        visible: true,
        locked: false,
        opacity: 0.7,
        scale: 1.0,
        rotation: 0
      });
      this.state.selectedLayerId = newId;
      this.renderLayerManager();
      this.drawCanvases();
      this.notify(`Layer Ornamen #${idx} ditambahkan`, 'success');
    };
  }

  bindCenterWorkspaceEvents() {
    $('#undo-btn').onclick = () => this.performUndo();
    $('#redo-btn').onclick = () => this.performRedo();

    const setZoom = pct => {
      this.state.zoomPct = Math.max(60, Math.min(160, pct));
      $('#zoom-label').textContent = `${this.state.zoomPct}%`;
      $('#pattern-stage').style.transform = `scale(${this.state.zoomPct / 100})`;
    };
    $('#zoom-in-btn').onclick = () => setZoom(this.state.zoomPct + 15);
    $('#zoom-out-btn').onclick = () => setZoom(this.state.zoomPct - 15);
    $('#zoom-reset-btn').onclick = () => setZoom(100);

    let dragOffset = null;
    const getCanvasCoords = ev => {
      const rect = this.patternCanvas.getBoundingClientRect();
      return [
        ((ev.clientX - rect.left) * APP_CONFIG.CANVAS_SIZE) / rect.width,
        ((ev.clientY - rect.top) * APP_CONFIG.CANVAS_SIZE) / rect.height
      ];
    };

    this.patternCanvas.onpointerdown = ev => {
      const [x, y] = getCanvasCoords(ev);
      this.state.selectedElementIndex = -1;
      const baseR = (APP_CONFIG.CANVAS_SIZE / Math.max(1, this.state.density)) * 0.42 * (this.state.scale / 100);

      for (let i = this.state.elements.length - 1; i >= 0; i--) {
        const el = this.state.elements[i];
        if (Math.hypot(el.x - x, el.y - y) < baseR * (el.scale || 1) * 0.95) {
          this.state.selectedElementIndex = i;
          this.recordHistory('Geser Elemen Motif');
          dragOffset = [x - el.x, y - el.y];
          this.patternCanvas.setPointerCapture(ev.pointerId);
          break;
        }
      }
      this.updateElementToolbarState();
      this.drawCanvases();
    };

    this.patternCanvas.onpointermove = ev => {
      if (!dragOffset || this.state.selectedElementIndex < 0) return;
      const [x, y] = getCanvasCoords(ev);
      const el = this.state.elements[this.state.selectedElementIndex];
      el.x = x - dragOffset[0];
      el.y = y - dragOffset[1];
      this.state.hasCustomElementEdits = true;
      this.drawCanvases();
    };

    this.patternCanvas.onpointerup = () => {
      dragOffset = null;
    };

    this.patternCanvas.onwheel = ev => {
      if (this.state.selectedElementIndex < 0) return;
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.08 : 0.92;
      const el = this.state.elements[this.state.selectedElementIndex];
      el.scale = Math.max(0.25, Math.min(2.4, (el.scale || 1) * factor));
      this.state.hasCustomElementEdits = true;
      this.drawCanvases();
    };

    const scaleSelectedElement = factor => {
      if (this.state.selectedElementIndex < 0) return;
      this.recordHistory('Ubah Ukuran Elemen');
      const el = this.state.elements[this.state.selectedElementIndex];
      el.scale = Math.max(0.25, Math.min(2.4, (el.scale || 1) * factor));
      this.state.hasCustomElementEdits = true;
      this.drawCanvases();
    };

    $('#el-grow-btn').onclick = () => scaleSelectedElement(1.15);
    $('#el-shrink-btn').onclick = () => scaleSelectedElement(0.87);
    $('#el-rotate-btn').onclick = () => {
      if (this.state.selectedElementIndex < 0) return;
      this.recordHistory('Putar Elemen 45°');
      this.state.elements[this.state.selectedElementIndex].rotation += Math.PI / 4;
      this.state.hasCustomElementEdits = true;
      this.drawCanvases();
    };

    $('#el-delete-btn').onclick = () => this.confirmDeleteSelectedElement();

    $('#el-reset-btn').onclick = () => {
      if (!this.state.hasCustomElementEdits) {
        this.regenerateElements(true);
        this.notify('Susunan pola disetel ulang', 'info');
        return;
      }
      $('#studio-modal').classList.remove('is-wide');
      this.dialog.open({
        title: 'Reset susunan elemen pola?',
        bodyHtml: `<p>Seluruh pergeseran, rotasi, dan ukuran elemen individual pada kanvas akan dikembalikan ke tata letak grid simetri awal.</p>`,
        primaryLabel: 'Reset Pola',
        tone: 'danger',
        cancelLabel: 'Batal',
        onPrimary: () => {
          this.regenerateElements(true);
          this.notify('Susunan pola dikembalikan ke awal', 'info');
        }
      });
    };
  }

  confirmDeleteSelectedElement() {
    if (this.state.selectedElementIndex < 0) return;
    const idx = this.state.selectedElementIndex;
    $('#studio-modal').classList.remove('is-wide');
    this.dialog.open({
      title: `Hapus elemen motif #${idx + 1}?`,
      bodyHtml: `<p>Elemen ini akan dihapus dari susunan pola saat ini. Anda dapat mengembalikannya kapan saja menggunakan <strong>Undo (Ctrl+Z)</strong>.</p>`,
      primaryLabel: 'Hapus Elemen',
      tone: 'danger',
      cancelLabel: 'Batal',
      onPrimary: () => {
        this.recordHistory('Hapus Elemen Motif');
        this.state.elements.splice(idx, 1);
        this.state.selectedElementIndex = -1;
        this.state.hasCustomElementEdits = true;
        this.updateElementToolbarState();
        this.drawCanvases();
        this.notify(`Elemen #${idx + 1} dihapus`, 'info');
      }
    });
  }

  bindRightInspectorEvents() {
    $('#mode-batik-btn').onclick = () => {
      if (this.state.renderMode === 'BATIK') return;
      this.recordHistory('Mode Vektor Batik');
      this.state.renderMode = 'BATIK';
      this.renderInspectorControls();
      this.drawCanvases();
    };

    $('#mode-songket-btn').onclick = () => {
      if (this.state.renderMode === 'SONGKET') return;
      this.recordHistory('Mode Grid Tenun');
      this.state.renderMode = 'SONGKET';
      this.renderInspectorControls();
      this.drawCanvases();
    };

    $('#slider-depth').oninput = e => {
      this.state.depth = Number(e.target.value);
      $('#val-depth').textContent = String(this.state.depth);
      this.drawCanvases();
    };

    $('#slider-scale').oninput = e => {
      this.state.scale = Number(e.target.value);
      $('#val-scale').textContent = `${this.state.scale}%`;
      this.drawCanvases();
    };

    $('#slider-rotation').oninput = e => {
      const nextRot = Number(e.target.value);
      const deltaRad = ((nextRot - this.state.rotation) * Math.PI) / 180;
      this.state.elements.forEach(el => {
        el.rotation += deltaRad;
      });
      this.state.rotation = nextRot;
      $('#val-rotation').textContent = `${this.state.rotation}°`;
      this.drawCanvases();
    };

    $('#select-symmetry').onchange = e => {
      this.state.symmetry = e.target.value;
      this.regenerateElements(true);
    };

    $('#slider-density').oninput = e => {
      this.state.density = Number(e.target.value);
      $('#val-density').textContent = `${this.state.density}×${this.state.density}`;
      this.regenerateElements(false);
    };

    $('#select-product-target').onchange = e => {
      this.state.productType = e.target.value;
      this.drawCanvases();
    };

    $('#select-garment-size').onchange = e => {
      this.state.sizeCode = e.target.value;
      this.drawCanvases();
    };

    $('#select-pattern-mode').onchange = e => {
      this.state.patternMode = e.target.value;
      this.drawCanvases();
    };
  }

  setExtractorError(msg) {
    const errEl = $('#cv-error');
    if (!msg) {
      errEl.hidden = true;
      errEl.innerHTML = '';
      return;
    }
    errEl.innerHTML = `${icon('triangle-alert')}<span>${escapeHtml(msg)}</span>`;
    errEl.hidden = false;
  }

  bindExtractorEvents() {
    const dropzone = $('#cv-dropzone');
    const fileInput = $('#cv-file-input');

    const handleSelectedFile = file => {
      this.setExtractorError('');
      try {
        VisualParameterExtractor.validateImageFile(file);
        const img = new Image();
        img.onload = () => {
          this.state.uploadedImage = img;
          $('#cv-dropzone-content').innerHTML = '';
          const preview = document.createElement('img');
          preview.src = img.src;
          preview.alt = `Pratinjau citra ${file.name}`;
          const caption = document.createElement('span');
          caption.className = 'dropzone-title';
          caption.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB · ${img.naturalWidth}×${img.naturalHeight} px)`;
          $('#cv-dropzone-content').append(preview, caption);
        };
        img.onerror = () => {
          this.setExtractorError('Berkas gambar rusak atau tidak dapat dibaca.');
        };
        img.src = URL.createObjectURL(file);
      } catch (err) {
        this.setExtractorError(err.message);
      }
    };

    dropzone.onclick = () => fileInput.click();
    fileInput.onchange = e => {
      if (e.target.files[0]) handleSelectedFile(e.target.files[0]);
    };
    dropzone.ondragover = e => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    };
    dropzone.ondragleave = () => dropzone.classList.remove('is-dragover');
    dropzone.ondrop = e => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      if (e.dataTransfer.files[0]) handleSelectedFile(e.dataTransfer.files[0]);
    };

    $('#cv-load-sample-btn').onclick = () => {
      this.setExtractorError('');
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = 640;
      sampleCanvas.height = 640;
      const sctx = sampleCanvas.getContext('2d');
      this.patternEngine.renderPatternCanvas(sctx, {
        ...this.state,
        showSelectionOverlay: false
      });

      const img = new Image();
      img.onload = () => {
        this.state.uploadedImage = img;
        $('#cv-dropzone-content').innerHTML = '';
        const preview = document.createElement('img');
        preview.src = img.src;
        preview.alt = 'Sampel kain wastra 640x640 piksel';
        const caption = document.createElement('span');
        caption.className = 'dropzone-title';
        caption.textContent = 'Sampel Kain Wastra (640×640 px → OffscreenCanvas 512×512 px)';
        $('#cv-dropzone-content').append(preview, caption);
        this.notify('Sampel kain siap diekstrak', 'info');
      };
      img.src = sampleCanvas.toDataURL('image/png');
    };

    const extractBtn = $('#cv-run-extract-btn');
    extractBtn.onclick = async () => {
      this.setExtractorError('');
      if (!this.state.uploadedImage) {
        this.setExtractorError('Pilih foto kain terlebih dahulu atau klik "Gunakan Sampel Kain" untuk menguji.');
        return;
      }

      const originalText = extractBtn.textContent;
      extractBtn.disabled = true;
      extractBtn.setAttribute('aria-busy', 'true');
      extractBtn.textContent = 'Memproses citra…';

      try {
        await this.authClient.consumeCreditForExtraction(this.state.motifId);
        const buffer = VisualParameterExtractor.rasterizeToWorkingBuffer(
          this.state.uploadedImage,
          APP_CONFIG.CV_MAX_DIMENSION
        );
        const analysis = VisualParameterExtractor.analyzePixelBuffer(
          buffer.rgba,
          buffer.width,
          buffer.height,
          4
        );

        this.recordHistory('Ekstraksi Parameter Visual');
        this.state.palette = { ...analysis.mappedColors };
        this.state.depth = analysis.estimatedDepth;
        this.state.symmetry = analysis.recommendedSymmetry;
        this.state.renderMode = analysis.recommendedMode;
        this.state.lastCvTelemetry = analysis.telemetry;

        this.regenerateElements(false);
        this.renderAllUI();
        this.renderCvResultBoxes(analysis);
        this.notify(`Parameter diekstrak dalam ${analysis.telemetry.processingTimeMs} ms (−1 kredit)`, 'success');
      } catch (err) {
        if (String(err.message).toLowerCase().includes('kredit')) {
          this.promptTopUpModal();
        } else {
          this.setExtractorError(err.message);
        }
      } finally {
        extractBtn.disabled = false;
        extractBtn.removeAttribute('aria-busy');
        extractBtn.textContent = originalText;
      }
    };
  }

  renderCvResultBoxes(analysis) {
    const out = $('#cv-analysis-output');
    out.hidden = false;
    const symName =
      SYMMETRY_GROUPS.find(s => s.id === analysis.recommendedSymmetry)?.name || analysis.recommendedSymmetry;

    out.innerHTML = `
      <p class="cv-telemetry mono">${escapeHtml(analysis.telemetry.summaryText)}</p>
      <div class="cv-grid">
        <div class="cv-cell">
          <div class="cv-cell-label">Palet Dominan (K-Means)</div>
          <div>
            ${analysis.palette
              .map(
                c => `
                  <div class="swatch-line">
                    <span class="swatch" style="background:${escapeHtml(c.hex)}"></span>
                    <span>${escapeHtml(c.hex.toUpperCase())} · CMYK ${escapeHtml(c.cmyk)} (${c.sharePct}%)</span>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>
        <div class="cv-cell">
          <div class="cv-cell-label">Kompleksitas Kontur (Sobel)</div>
          <div class="cv-cell-value num">Depth ${analysis.estimatedDepth}</div>
          <div class="hint num">Kerapatan tepi: ${analysis.edgeDensityPct}%</div>
        </div>
        <div class="cv-cell">
          <div class="cv-cell-label">Orde Simetri Dominan</div>
          <div class="cv-cell-value">${escapeHtml(symName)}</div>
          <div class="hint mono">Mesin: ${escapeHtml(analysis.recommendedMode)}</div>
        </div>
      </div>
    `;
  }

  bindKeyboardShortcuts() {
    window.addEventListener('keydown', e => {
      if (this.dialog.dialog.open) return;
      const tag = document.activeElement?.tagName || '';
      const inEditable = /INPUT|SELECT|TEXTAREA/.test(tag);

      // Ctrl/Cmd + Z (Undo) & Ctrl/Cmd + Shift + Z / Ctrl + Y (Redo)
      if ((e.ctrlKey || e.metaKey) && !inEditable) {
        if (e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) this.performRedo();
          else this.performUndo();
          return;
        }
        if (e.key.toLowerCase() === 'y') {
          e.preventDefault();
          this.performRedo();
          return;
        }
      }

      // Escape closes mobile library drawer if open
      if (e.key === 'Escape' && $('#studio').classList.contains('is-drawer-open')) {
        $('#studio').classList.remove('is-drawer-open');
        $('#toggle-library-btn').setAttribute('aria-expanded', 'false');
        $('#toggle-library-btn').focus();
        return;
      }

      // Delete / Backspace removes selected element on canvas (with confirmation)
      if ((e.key === 'Delete' || e.key === 'Backspace') && !inEditable && this.state.activeTab === 'canvas') {
        if (this.state.selectedElementIndex >= 0) {
          e.preventDefault();
          this.confirmDeleteSelectedElement();
        }
      }
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new RekaPolaStudioApp();
  app.init();
  window.__rekapolaApp = app;
});
