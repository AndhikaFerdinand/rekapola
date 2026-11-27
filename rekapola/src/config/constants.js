/**
 * RekaPola v1.0 - Global Constants & Configuration
 * Strictly synchronized with PRD F1-F6 specifications.
 */

export const APP_CONFIG = {
  NAME: 'RekaPola',
  VERSION: '1.0.0-RC',
  SUBTITLE: 'Studio Rekayasa Motif Wastra & Generator Cetak Biru',
  CANVAS_SIZE: 600,
  BLUEPRINT_WIDTH: 760,
  BLUEPRINT_HEIGHT: 480,
  EXPORT_WIDTH_HIRES: 1920,
  EXPORT_HEIGHT_HIRES: 1360,
  EXPORT_WIDTH_PREVIEW: 760,
  EXPORT_HEIGHT_PREVIEW: 580,
  MAX_HISTORY_STEPS: 25,
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024, // 5 MB
  CV_MAX_DIMENSION: 512,             // OffscreenCanvas 512x512 px max
  MAX_RENDER_NODES: 1800,            // Frame rate guard >= 30 FPS
  PRICING: {
    PRO_MONTHLY_IDR: 99000,
    PRO_MONTHLY_CREDITS: 20,
    TOPUP_PACKAGE_IDR: 25000,
    TOPUP_PACKAGE_CREDITS: 15,
    FREE_INITIAL_CREDITS: 3,
    ROYALTY_PER_CREDIT_IDR: 500
  }
};

export const UI_LABELS = {
  EXTRACTOR_TAB: 'Ekstraktor Parameter Visual',
  FRACTAL_SECTION: 'Fraktal Rekursif & Simetri Parametrik',
  EXPORT_PNG_BTN: 'Export Cetak Biru Panel (PNG)',
  CAD_BADGE: 'Segera Hadir (CAD 1:1)',
  CAD_READY_BADGE: 'CAD 1:1 Ready (.DXF / .PDF)'
};

export const TRADITIONAL_PALETTES = {
  sogan: {
    id: 'sogan',
    name: 'Sogan Keraton Klasik',
    tradition: 'BATIK',
    colors: {
      bg: '#2b180a',
      main: '#c48337',
      isen: '#f3dfb6',
      tumpal: '#8c4a19'
    }
  },
  indigo: {
    id: 'indigo',
    name: 'Indigo Pesisir Nusantara',
    tradition: 'BATIK',
    colors: {
      bg: '#101b3d',
      main: '#6c92c9',
      isen: '#efe4bc',
      tumpal: '#35548a'
    }
  },
  sriwijaya: {
    id: 'sriwijaya',
    name: 'Merah-Emas Sriwijaya',
    tradition: 'SONGKET',
    colors: {
      bg: '#590d14',
      main: '#e2a92f',
      isen: '#fff0bd',
      tumpal: '#b37114'
    }
  },
  cirebon: {
    id: 'cirebon',
    name: 'Mega Mendung Cirebon',
    tradition: 'BATIK',
    colors: {
      bg: '#0c2747',
      main: '#2e77bd',
      isen: '#b8e0ff',
      tumpal: '#194e82'
    }
  }
};

export const PRODUCT_TARGETS = [
  { id: 'kemeja_formal', name: 'Kemeja Formal', category: 'GARMENT', isFormal: true },
  { id: 'busana_adat', name: 'Busana Adat & Resmi', category: 'GARMENT', isFormal: true },
  { id: 'tote_bag', name: 'Tote Bag Kasual', category: 'ACCESSORY', isFormal: false },
  { id: 'kemasan', name: 'Kemasan Kriya & Box', category: 'PACKAGING', isFormal: false },
  { id: 'alas_kaki', name: 'Alas Kaki / Sandal', category: 'FOOTWEAR', isFormal: false }
];

export const GARMENT_SIZES = {
  S: {
    code: 'S',
    label: 'Ukuran S (Small)',
    scaleFactor: 0.94,
    accurate: true,
    panels: {
      dada_kiri: { w: 25.4, h: 66.0, neckRx: 7.2, neckRy: 6.5, armRx: 6.8, armRy: 16.5, shoulderDrop: 3.2 },
      dada_kanan: { w: 25.4, h: 66.0, neckRx: 7.2, neckRy: 6.5, armRx: 6.8, armRy: 16.5, shoulderDrop: 3.2 },
      punggung: { w: 50.8, h: 68.0, neckRx: 7.8, neckRy: 2.5, armRx: 6.2, armRy: 16.5, shoulderDrop: 3.2 },
      lengan: { w: 56.4, h: 33.8, capHeight: 11.5 },
      kerah: { w: 37.6, h: 7.5 }
    }
  },
  M: {
    code: 'M',
    label: 'Ukuran M (Standar MVP)',
    scaleFactor: 1.0,
    accurate: true,
    panels: {
      dada_kiri: { w: 27.0, h: 70.0, neckRx: 7.6, neckRy: 7.0, armRx: 7.2, armRy: 17.5, shoulderDrop: 3.5 },
      dada_kanan: { w: 27.0, h: 70.0, neckRx: 7.6, neckRy: 7.0, armRx: 7.2, armRy: 17.5, shoulderDrop: 3.5 },
      punggung: { w: 54.0, h: 72.0, neckRx: 8.2, neckRy: 2.8, armRx: 6.6, armRy: 17.5, shoulderDrop: 3.5 },
      lengan: { w: 60.0, h: 36.0, capHeight: 12.2 },
      kerah: { w: 40.0, h: 8.0 }
    }
  },
  L: {
    code: 'L',
    label: 'Ukuran L (Large)',
    scaleFactor: 1.06,
    accurate: true,
    panels: {
      dada_kiri: { w: 28.6, h: 74.0, neckRx: 8.0, neckRy: 7.4, armRx: 7.6, armRy: 18.5, shoulderDrop: 3.7 },
      dada_kanan: { w: 28.6, h: 74.0, neckRx: 8.0, neckRy: 7.4, armRx: 7.6, armRy: 18.5, shoulderDrop: 3.7 },
      punggung: { w: 57.2, h: 76.0, neckRx: 8.6, neckRy: 3.0, armRx: 7.0, armRy: 18.5, shoulderDrop: 3.7 },
      lengan: { w: 63.6, h: 38.2, capHeight: 12.9 },
      kerah: { w: 42.4, h: 8.5 }
    }
  },
  XL: {
    code: 'XL',
    label: 'Ukuran XL (Extra Large)',
    scaleFactor: 1.12,
    accurate: true,
    panels: {
      dada_kiri: { w: 30.2, h: 78.4, neckRx: 8.5, neckRy: 7.8, armRx: 8.1, armRy: 19.6, shoulderDrop: 4.0 },
      dada_kanan: { w: 30.2, h: 78.4, neckRx: 8.5, neckRy: 7.8, armRx: 8.1, armRy: 19.6, shoulderDrop: 4.0 },
      punggung: { w: 60.5, h: 80.6, neckRx: 9.1, neckRy: 3.2, armRx: 7.4, armRy: 19.6, shoulderDrop: 4.0 },
      lengan: { w: 67.2, h: 40.3, capHeight: 13.6 },
      kerah: { w: 44.8, h: 9.0 }
    }
  },
  XXL: {
    code: 'XXL',
    label: 'Ukuran XXL (Double XL)',
    scaleFactor: 1.18,
    accurate: true,
    panels: {
      dada_kiri: { w: 31.9, h: 82.6, neckRx: 9.0, neckRy: 8.2, armRx: 8.5, armRy: 20.6, shoulderDrop: 4.2 },
      dada_kanan: { w: 31.9, h: 82.6, neckRx: 9.0, neckRy: 8.2, armRx: 8.5, armRy: 20.6, shoulderDrop: 4.2 },
      punggung: { w: 63.7, h: 85.0, neckRx: 9.6, neckRy: 3.4, armRx: 7.8, armRy: 20.6, shoulderDrop: 4.2 },
      lengan: { w: 70.8, h: 42.5, capHeight: 14.3 },
      kerah: { w: 47.2, h: 9.4 }
    }
  }
};

export const SYMMETRY_GROUPS = [
  { id: 'fold2', name: 'Simetri Lipat 2 (Bilateral)', traditionHint: 'BOTH' },
  { id: 'fold4', name: 'Simetri Lipat 4 (Ceplok / Kawung)', traditionHint: 'BATIK' },
  { id: 'radial4', name: 'Rotasi Radial 4', traditionHint: 'BOTH' },
  { id: 'radial6', name: 'Rotasi Radial 6', traditionHint: 'SONGKET' },
  { id: 'radial8', name: 'Rotasi Radial 8 (Roset Bunga)', traditionHint: 'SONGKET' },
  { id: 'glide', name: 'Refleksi Glide (Lereng / Parang Diagonal)', traditionHint: 'BATIK' },
  { id: 'grid', name: 'Grid Pakan-Lungsin (Tenun / Songket)', traditionHint: 'SONGKET' }
];
