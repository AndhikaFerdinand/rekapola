/**
 * RekaPola v1.0 - Canvas Layer & Undo/Redo History Manager (PRD F3.4)
 * Supports:
 * - Add custom layer, Toggle visibility, Toggle lock, Adjust opacity (0..1), Scale (50%..150%), Rotate (0..360 deg)
 * - Undo / Redo stack with minimum 20+ action history entries (configured to 25)
 */

import { APP_CONFIG } from '../../config/constants.js';

export const DEFAULT_LAYERS = [
  { id: 'bg', name: 'Layer Latar Kain', role: 'BG', visible: true, locked: false, opacity: 1.0, scale: 1.0, rotation: 0 },
  { id: 'main', name: 'Layer Motif Utama', role: 'MAIN', visible: true, locked: false, opacity: 1.0, scale: 1.0, rotation: 0 },
  { id: 'isen', name: 'Layer Isen-isen / Pakan Emas', role: 'ISEN', visible: true, locked: false, opacity: 1.0, scale: 1.0, rotation: 0 },
  { id: 'tumpal', name: 'Layer Tumpal / Pinggiran', role: 'TUMPAL', visible: true, locked: false, opacity: 0.92, scale: 1.0, rotation: 0 }
];

export class LayerHistoryManager {
  constructor(maxHistory = APP_CONFIG.MAX_HISTORY_STEPS) {
    this.maxHistory = Math.max(20, maxHistory);
    this.undoStack = [];
    this.redoStack = [];
  }

  cloneSnapshot(snapshot) {
    return JSON.parse(JSON.stringify(snapshot));
  }

  /**
   * Pushes a state snapshot before a mutating action.
   */
  recordAction(currentSnapshot, actionLabel = 'Perubahan Kanvas') {
    const entry = {
      label: actionLabel,
      timestamp: Date.now(),
      state: this.cloneSnapshot(currentSnapshot)
    };
    this.undoStack.push(entry);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    return this.getHistoryMeta();
  }

  undo(currentSnapshot) {
    if (this.undoStack.length === 0) return null;
    const prevEntry = this.undoStack.pop();
    this.redoStack.push({
      label: prevEntry.label,
      timestamp: Date.now(),
      state: this.cloneSnapshot(currentSnapshot)
    });
    return prevEntry.state;
  }

  redo(currentSnapshot) {
    if (this.redoStack.length === 0) return null;
    const nextEntry = this.redoStack.pop();
    this.undoStack.push({
      label: nextEntry.label,
      timestamp: Date.now(),
      state: this.cloneSnapshot(currentSnapshot)
    });
    return nextEntry.state;
  }

  getHistoryMeta() {
    return {
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      undoCount: this.undoStack.length,
      redoCount: this.redoStack.length,
      maxHistory: this.maxHistory,
      lastAction: this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1].label : null
    };
  }
}
