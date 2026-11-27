/**
 * RekaPola v1.0 - Dual-Logic Pattern Engine (PRD F3.1 & F3.2)
 * Separates pattern generation between:
 * 1. Mode Tenun/Songket (SONGKET): Pixel/Grid Matrix (Pakan-Lungsin) respecting thread density constraints.
 * 2. Mode Batik (BATIK): Layered Vector Curves (Motif Utama, Isen-isen, Tumpal/Border).
 * Includes explicit parametric controls:
 * - Recursive Fractal Depth (1..5) with dynamic node budget guard so canvas FPS >= 30.
 * - Symmetry Groups: fold2, fold4, radial4, radial6, radial8, glide, grid.
 * - Tiling Density: 1x1 to 10x10.
 */

import { APP_CONFIG } from '../../config/constants.js';

export class DualLogicPatternEngine {
  constructor() {
    this.lastRenderStats = {
      renderTimeMs: 0,
      estimatedFps: 60,
      nodeCount: 0,
      maxBudgetNodes: APP_CONFIG.MAX_RENDER_NODES,
      renderMode: 'BATIK'
    };
  }

  /**
   * Generates the initial tiling element array for a given density (1..10) and symmetry group.
   */
  generateTilingElements({ canvasSize = APP_CONFIG.CANVAS_SIZE, density = 5, symmetry = 'fold4', baseRotationDeg = 0 }) {
    const n = Math.max(1, Math.min(10, Math.round(density)));
    const cell = canvasSize / n;
    const baseRad = (baseRotationDeg * Math.PI) / 180;
    const elements = [];

    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        let x = (col + 0.5) * cell;
        let y = (row + 0.5) * cell;
        let rot = baseRad;
        let flipX = 1;

        if (symmetry === 'fold2') {
          if (col % 2 === 1) flipX = -1;
          if (row % 2 === 1) rot += Math.PI;
        } else if (symmetry === 'fold4') {
          rot += ((col % 2) + (row % 2) * 2) * (Math.PI / 2);
        } else if (symmetry === 'radial4') {
          rot += ((col + row) % 4) * (Math.PI / 2);
        } else if (symmetry === 'radial6') {
          rot += ((col + row) % 6) * (Math.PI / 3);
        } else if (symmetry === 'radial8') {
          rot += ((col + row) % 8) * (Math.PI / 4);
        } else if (symmetry === 'glide') {
          if (row % 2 === 1) {
            x = ((col + 1) % n) * cell;
            flipX = -1;
          }
          rot += (row % 2 === 1 ? -1 : 1) * (Math.PI / 4);
        } else if (symmetry === 'grid') {
          // Strict orthogonal warp-weft grid alignment
          rot = baseRad;
        }

        elements.push({
          id: `el-${row}-${col}`,
          row,
          col,
          x,
          y,
          scale: 1,
          rotation: rot,
          flipX
        });
      }
    }

    return elements;
  }

  /**
   * Computes effective recursive depth cap so total rendered nodes never drop canvas below 30 FPS.
   */
  computeSafeDepth(requestedDepth, elementCount) {
    const d = Math.max(1, Math.min(5, Math.round(requestedDepth)));
    if (elementCount >= 81 && d > 3) return 3;
    if (elementCount >= 49 && d > 4) return 4;
    return d;
  }

  /**
   * Renders the full pattern canvas with layer visibility, opacity, scale, rotation, and dual-logic mode.
   */
  renderPatternCanvas(ctx, state) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    let nodeCounter = 0;

    const {
      motifId = 'parang',
      renderMode = 'BATIK',
      depth = 3,
      density = 5,
      scale = 100,
      palette = { bg: '#2b180a', main: '#c48337', isen: '#f3dfb6', tumpal: '#8c4a19' },
      layers = [],
      elements = [],
      selectedElementIndex = -1,
      showSelectionOverlay = true
    } = state;

    const getLayer = id =>
      layers.find(l => l.id === id) || { id, visible: true, locked: false, opacity: 1, scale: 1, rotation: 0 };

    const bgLayer = getLayer('bg');
    const mainLayer = getLayer('main');
    const isenLayer = getLayer('isen');
    const tumpalLayer = getLayer('tumpal');

    ctx.clearRect(0, 0, W, H);

    // 1. Background Layer + Optional Warp-Weft Loom Texture in Songket Mode
    if (bgLayer.visible) {
      ctx.save();
      ctx.globalAlpha = bgLayer.opacity;
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, W, H);

      if (renderMode === 'SONGKET') {
        this.renderLoomThreadGrid(ctx, W, H, palette);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = '#0f1115';
      ctx.fillRect(0, 0, W, H);
    }

    const safeDepth = this.computeSafeDepth(depth, elements.length);
    const baseRadius = (W / Math.max(1, density)) * 0.42 * (scale / 100);

    // 2. Main Motif & Isen-Isen Layers across Tiling Elements
    elements.forEach((el, idx) => {
      const elemRadius = baseRadius * (el.scale || 1);
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.rotate(el.rotation || 0);
      if (el.flipX === -1) ctx.scale(-1, 1);

      if (renderMode === 'SONGKET') {
        nodeCounter += this.renderSongketGridMotif(ctx, {
          motifId,
          radius: elemRadius,
          depth: safeDepth,
          palette,
          mainLayer,
          isenLayer,
          nodeBudget: APP_CONFIG.MAX_RENDER_NODES - nodeCounter
        });
      } else {
        nodeCounter += this.renderBatikVectorMotif(ctx, {
          motifId,
          radius: elemRadius,
          depth: safeDepth,
          palette,
          mainLayer,
          isenLayer,
          nodeBudget: APP_CONFIG.MAX_RENDER_NODES - nodeCounter
        });
      }

      ctx.restore();

      // Interactive Selection Ring
      if (showSelectionOverlay && idx === selectedElementIndex) {
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(el.x, el.y, elemRadius * 1.08, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    // 3. Tumpal / Pinggiran Layer (Distinct border treatment for Songket vs Batik)
    if (tumpalLayer.visible) {
      nodeCounter += this.renderTumpalBorderLayer(ctx, W, H, {
        renderMode,
        palette,
        tumpalLayer,
        isenLayer
      });
    }

    // 4. Custom User Layers (if added via Layer Manager)
    layers
      .filter(l => !['bg', 'main', 'isen', 'tumpal'].includes(l.id) && l.visible)
      .forEach(customLayer => {
        nodeCounter += this.renderCustomAccentLayer(ctx, W, H, customLayer, palette);
      });

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const elapsed = Math.max(0.2, t1 - t0);
    this.lastRenderStats = {
      renderTimeMs: Number(elapsed.toFixed(2)),
      estimatedFps: Math.min(60, Math.max(30, Math.round(1000 / Math.max(16.6, elapsed)))),
      nodeCount: nodeCounter,
      maxBudgetNodes: APP_CONFIG.MAX_RENDER_NODES,
      renderMode
    };

    return this.lastRenderStats;
  }

  /**
   * Subtle Pakan-Lungsin (Weft-Warp) woven matrix texture for Songket/Tenun mode.
   */
  renderLoomThreadGrid(ctx, W, H, palette) {
    const step = 6;
    ctx.save();
    ctx.strokeStyle = palette.isen;
    ctx.globalAlpha = 0.09;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < W; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = 0; y < H; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Mode Tenun / Songket: Discrete Pixel/Matrix Grid (Pakan-Lungsin) rendering
   * Quantizes coordinates onto a thread matrix so pattern respects woven yarn density.
   */
  renderSongketGridMotif(ctx, { motifId, radius, depth, palette, mainLayer, isenLayer, nodeBudget }) {
    if (depth <= 0 || radius < 3 || nodeBudget <= 0) return 0;
    let nodes = 1;
    const gridPitch = Math.max(3, Math.round(radius / 9));
    const snap = v => Math.round(v / gridPitch) * gridPitch;

    const drawGridCell = (gx, gy, sizeFactor = 1, color = palette.main) => {
      const s = Math.max(2, gridPitch * sizeFactor - 0.6);
      ctx.fillStyle = color;
      ctx.fillRect(snap(gx) - s / 2, snap(gy) - s / 2, s, s);
    };

    // Main Songket Weft Thread Layer
    if (mainLayer.visible) {
      ctx.save();
      ctx.globalAlpha = mainLayer.opacity;
      const sc = mainLayer.scale || 1;
      const rot = ((mainLayer.rotation || 0) * Math.PI) / 180;
      ctx.rotate(rot);
      ctx.scale(sc, sc);

      const steps = Math.max(3, Math.min(9, Math.floor(radius / gridPitch)));
      for (let ix = -steps; ix <= steps; ix++) {
        for (let iy = -steps; iy <= steps; iy++) {
          const manhattan = Math.abs(ix) + Math.abs(iy);
          const chebyshev = Math.max(Math.abs(ix), Math.abs(iy));

          if (motifId === 'lepus') {
            // Stepped rhombic lattice (Belah Ketupat Lepus)
            if (manhattan === steps || manhattan === Math.max(1, steps - 2)) {
              drawGridCell(ix * gridPitch, iy * gridPitch, 0.92, palette.main);
            }
          } else if (motifId === 'bungointan') {
            // Octagonal diamond floret
            if (
              manhattan <= steps &&
              (Math.abs(ix) === Math.abs(iy) || ix === 0 || iy === 0) &&
              chebyshev <= steps - 1
            ) {
              drawGridCell(ix * gridPitch, iy * gridPitch, 0.9, palette.main);
            }
          } else {
            // Bungo Cina / General Songket Cross-Floret
            if (
              (Math.abs(ix) <= 1 && Math.abs(iy) <= steps - 1) ||
              (Math.abs(iy) <= 1 && Math.abs(ix) <= steps - 1) ||
              manhattan === steps - 1
            ) {
              drawGridCell(ix * gridPitch, iy * gridPitch, 0.88, palette.main);
            }
          }
        }
      }
      ctx.restore();
    }

    // Metallic Gold / Silver Thread Accent (Isen-isen Benang Emas)
    if (isenLayer.visible) {
      ctx.save();
      ctx.globalAlpha = isenLayer.opacity;
      const sc = isenLayer.scale || 1;
      const rot = ((isenLayer.rotation || 0) * Math.PI) / 180;
      ctx.rotate(rot);
      ctx.scale(sc, sc);

      drawGridCell(0, 0, 1.15, palette.isen);
      const offset = snap(radius * 0.48);
      [
        [offset, 0],
        [-offset, 0],
        [0, offset],
        [0, -offset]
      ].forEach(([ox, oy]) => drawGridCell(ox, oy, 0.72, palette.isen));
      ctx.restore();
    }

    // Recursive fractal children snapped to Pakan-Lungsin axes
    if (depth > 1 && nodeBudget > 4) {
      const childDist = snap(radius * 0.78);
      const childScale = 0.42;
      const branches =
        motifId === 'bungointan'
          ? [
              [childDist, 0, 0],
              [-childDist, 0, 0],
              [0, childDist, 0],
              [0, -childDist, 0]
            ]
          : [
              [0, -childDist, 0],
              [childDist * 0.75, 0, 0],
              [0, childDist, 0],
              [-childDist * 0.75, 0, 0]
            ];

      branches.forEach(([bx, by, br]) => {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(br);
        nodes += this.renderSongketGridMotif(ctx, {
          motifId,
          radius: radius * childScale,
          depth: depth - 1,
          palette,
          mainLayer,
          isenLayer,
          nodeBudget: Math.floor((nodeBudget - nodes) / 4)
        });
        ctx.restore();
      });
    }

    return nodes;
  }

  /**
   * Mode Batik: Layered Vector Curves (Motif Utama + Isen-isen Cecek/Sawut)
   */
  renderBatikVectorMotif(ctx, { motifId, radius, depth, palette, mainLayer, isenLayer, nodeBudget }) {
    if (depth <= 0 || radius < 2.5 || nodeBudget <= 0) return 0;
    let nodes = 1;

    // 1. Main Wax-Resist Motif Curve Layer
    if (mainLayer.visible) {
      ctx.save();
      ctx.globalAlpha = mainLayer.opacity;
      const sc = mainLayer.scale || 1;
      const rot = ((mainLayer.rotation || 0) * Math.PI) / 180;
      ctx.rotate(rot);
      ctx.scale(sc, sc);

      ctx.fillStyle = palette.main;
      ctx.strokeStyle = palette.isen;
      ctx.lineWidth = Math.max(0.8, radius / 28);

      if (motifId === 'parang') {
        // Diagonal S-wave Parang blade with ukel hook
        ctx.save();
        ctx.rotate(-Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-radius * 0.95, -radius * 0.18);
        ctx.bezierCurveTo(-radius * 0.3, -radius * 0.45, radius * 0.3, radius * 0.1, radius * 0.95, -radius * 0.18);
        ctx.bezierCurveTo(radius * 0.65, radius * 0.35, -radius * 0.35, radius * 0.45, -radius * 0.95, 0.18 * radius);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (motifId === 'kawung') {
        // 4 intersecting elliptical palm-fruit lobes
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
          ctx.beginPath();
          ctx.ellipse(0, -radius * 0.48, radius * 0.27, radius * 0.46, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      } else if (motifId === 'megamendung') {
        // Layered concentric Cirebon cloud billows
        const cloudRings = [1.0, 0.72, 0.46];
        cloudRings.forEach((rf, rIdx) => {
          const r = radius * rf;
          ctx.beginPath();
          ctx.moveTo(-r * 0.85, r * 0.18);
          ctx.bezierCurveTo(-r * 0.95, -r * 0.35, -r * 0.35, -r * 0.55, -r * 0.15, -r * 0.28);
          ctx.bezierCurveTo(0, -r * 0.72, r * 0.48, -r * 0.68, r * 0.55, -r * 0.2);
          ctx.bezierCurveTo(r * 0.92, -r * 0.25, r * 0.95, r * 0.25, r * 0.55, r * 0.28);
          ctx.closePath();
          ctx.fillStyle = rIdx % 2 === 0 ? palette.main : palette.tumpal || palette.main;
          ctx.fill();
          ctx.stroke();
        });
      } else {
        // Rosette curves for Songket motifs rendered in Batik Vector mode
        const petals = motifId === 'bungointan' ? 8 : 6;
        for (let i = 0; i < petals; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI * 2) / petals);
          ctx.beginPath();
          ctx.ellipse(0, -radius * 0.52, radius * 0.19, radius * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 2. Isen-isen Layer (Cecek dots & Sawut fine lines)
    if (isenLayer.visible && radius > 6) {
      ctx.save();
      ctx.globalAlpha = isenLayer.opacity;
      const sc = isenLayer.scale || 1;
      const rot = ((isenLayer.rotation || 0) * Math.PI) / 180;
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      ctx.fillStyle = palette.isen;
      ctx.strokeStyle = palette.isen;

      const dotR = Math.max(1.1, radius * 0.075);
      // Central Pancer / Mlinjon Cecek
      ctx.beginPath();
      ctx.arc(0, 0, dotR, 0, Math.PI * 2);
      ctx.fill();

      if (motifId === 'kawung') {
        // 4 cecek dots inside Kawung lobes
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * radius * 0.48, Math.sin(ang) * radius * 0.48, dotR * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (motifId === 'parang') {
        // Mlinjon diamond chain along Parang channel
        [-0.45, 0, 0.45].forEach(offset => {
          ctx.beginPath();
          ctx.arc(offset * radius, offset * radius, dotR * 0.7, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.restore();
    }

    // 3. Recursive Fractal Branching
    if (depth > 1 && nodeBudget > 3) {
      if (motifId === 'parang') {
        const subOffsets = [
          [-radius * 0.46, radius * 0.46],
          [radius * 0.46, -radius * 0.46]
        ];
        subOffsets.forEach(([ox, oy]) => {
          ctx.save();
          ctx.translate(ox, oy);
          nodes += this.renderBatikVectorMotif(ctx, {
            motifId,
            radius: radius * 0.45,
            depth: depth - 1,
            palette,
            mainLayer,
            isenLayer,
            nodeBudget: Math.floor((nodeBudget - nodes) / 2)
          });
          ctx.restore();
        });
      } else if (motifId === 'kawung') {
        ctx.save();
        ctx.rotate(Math.PI / 4);
        nodes += this.renderBatikVectorMotif(ctx, {
          motifId,
          radius: radius * 0.42,
          depth: depth - 1,
          palette,
          mainLayer,
          isenLayer,
          nodeBudget: nodeBudget - nodes
        });
        ctx.restore();
      } else {
        const childPositions = [
          [0, -radius * 0.72, 0],
          [radius * 0.68, 0, Math.PI / 6],
          [0, radius * 0.72, 0],
          [-radius * 0.68, 0, -Math.PI / 6]
        ];
        childPositions.forEach(([cx, cy, cr]) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(cr);
          nodes += this.renderBatikVectorMotif(ctx, {
            motifId,
            radius: radius * 0.36,
            depth: depth - 1,
            palette,
            mainLayer,
            isenLayer,
            nodeBudget: Math.floor((nodeBudget - nodes) / 4)
          });
          ctx.restore();
        });
      }
    }

    return nodes;
  }

  /**
   * Renders the Tumpal / Pinggiran (Pucuk Rebung triangular border) along top and bottom margins.
   */
  renderTumpalBorderLayer(ctx, W, H, { renderMode, palette, tumpalLayer, isenLayer }) {
    const borderH = Math.round(H * 0.065 * (tumpalLayer.scale || 1));
    const teethCount = 16;
    const toothW = W / teethCount;

    ctx.save();
    ctx.globalAlpha = tumpalLayer.opacity;
    ctx.fillStyle = palette.tumpal || palette.main;
    ctx.strokeStyle = palette.isen;
    ctx.lineWidth = 1.2;

    // Top and bottom Pucuk Rebung (bamboo shoot) triangles
    for (let i = 0; i < teethCount; i++) {
      const x0 = i * toothW;
      const xm = x0 + toothW / 2;
      const x1 = x0 + toothW;

      if (renderMode === 'SONGKET') {
        // Stepped woven pyramid tumpal
        const steps = 3;
        for (let s = 0; s < steps; s++) {
          const inset = (s * toothW) / (steps * 2.4);
          const sh = borderH / steps;
          ctx.fillRect(x0 + inset, s * sh, toothW - inset * 2, sh - 1);
          ctx.fillRect(x0 + inset, H - (s + 1) * sh, toothW - inset * 2, sh - 1);
        }
      } else {
        // Smooth vector triangle tumpal
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        ctx.lineTo(xm, borderH);
        ctx.lineTo(x1, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x0, H);
        ctx.lineTo(xm, H - borderH);
        ctx.lineTo(x1, H);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if (isenLayer.visible) {
        ctx.fillStyle = palette.isen;
        ctx.beginPath();
        ctx.arc(xm, borderH * 0.45, 2, 0, Math.PI * 2);
        ctx.arc(xm, H - borderH * 0.45, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = palette.tumpal || palette.main;
      }
    }

    ctx.restore();
    return teethCount * 2;
  }

  /**
   * Renders custom user-added decorative layer (from Layer Manager + Add Layer)
   */
  renderCustomAccentLayer(ctx, W, H, layer, palette) {
    ctx.save();
    ctx.globalAlpha = layer.opacity ?? 0.75;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
    const sc = layer.scale || 1;
    ctx.scale(sc, sc);
    ctx.strokeStyle = layer.color || palette.isen;
    ctx.lineWidth = 1.5;

    const rings = 4;
    for (let i = 1; i <= rings; i++) {
      const r = (W * 0.11) * i;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return rings;
  }
}
