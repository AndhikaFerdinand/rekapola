/**
 * RekaPola v1.0 - Curated Nusantara Motif Catalog (F2 & F6)
 * Includes 6+ core motifs across 2 distinct traditions:
 * - Batik Jawa (Parang Rusak, Kawung, Mega Mendung) -> Rintang Warna (Utama, Isen-isen, Tumpal)
 * - Songket Palembang (Lepus, Bungo Intan, Bungo Cina) -> Grid Pakan-Lungsin
 * Includes complete cultural governance metadata (UU No. 28/2014 & PP No. 56/2022).
 */

export const MOTIF_CATALOG = [
  {
    id: 'parang',
    name: 'Batik Parang Rusak',
    traditionType: 'BATIK',
    originRegion: 'Yogyakarta & Surakarta, DIY / Jawa Tengah',
    sanggarId: 'SGR-JOG-001',
    sanggarName: 'Sanggar Pusaka Wastra Mataram',
    mouRef: 'MoU/RKPL-SPWM/2026/01',
    curationStatus: 'SANGGAR_CURATED',
    curationBadge: 'Terkurasi Sanggar',
    isOptedOut: false,
    philosophySummary:
      'Garis diagonal ombak samudra yang tak pernah putus melambangkan keteguhan batin, kesinambungan perjuangan melawan hawa nafsu, dan kepemimpinan yang adil. Secara historis termasuk motif Larangan Keraton.',
    sourceCitation: 'Serat Centhini & Arsip KIK (Komunal Ekspresi Budaya Tradisional) Kemendikbudristek RI',
    verifiedBy: 'Dewan Kurator Wastra Mataram',
    defaultParams: {
      depth: 3,
      symmetry: 'glide',
      density: 5,
      scale: 100,
      rotation: 0,
      palette: {
        bg: '#2b180a',
        main: '#c48337',
        isen: '#f3dfb6',
        tumpal: '#8c4a19'
      }
    }
  },
  {
    id: 'kawung',
    name: 'Batik Kawung Picis',
    traditionType: 'BATIK',
    originRegion: 'Surakarta & Yogyakarta, Jawa Tengah',
    sanggarId: 'SGR-SLO-002',
    sanggarName: 'Paguyuban Batik Laweyan',
    mouRef: 'MoU/RKPL-PBL/2026/02',
    curationStatus: 'SANGGAR_CURATED',
    curationBadge: 'Terkurasi Sanggar',
    isOptedOut: false,
    philosophySummary:
      'Empat bulatan lonjong menyerupai buah aren (kolang-kaling) yang tersusun simetris menghadap empat penjuru mata angin (papat kiblat lima pancer). Melambangkan kemurnian hati, pengendalian diri, dan keseimbangan kosmis.',
    sourceCitation: 'Katalog Batik Klasik Nusantara (Museum Tekstil Jakarta, 2019)',
    verifiedBy: 'Kurator Paguyuban Batik Laweyan',
    defaultParams: {
      depth: 3,
      symmetry: 'fold4',
      density: 5,
      scale: 100,
      rotation: 0,
      palette: {
        bg: '#23160c',
        main: '#b8762e',
        isen: '#efe0be',
        tumpal: '#784212'
      }
    }
  },
  {
    id: 'megamendung',
    name: 'Batik Mega Mendung',
    traditionType: 'BATIK',
    originRegion: 'Cirebon, Jawa Barat',
    sanggarId: 'SGR-CRB-003',
    sanggarName: 'Sentra Batik Trusmi Cirebon',
    mouRef: 'MoU/RKPL-SBTC/2026/03',
    curationStatus: 'SANGGAR_CURATED',
    curationBadge: 'Terkurasi Sanggar',
    isOptedOut: false,
    philosophySummary:
      'Gumpalan awan berlapis tujuh gradasi warna yang membawa hujan pemberi kehidupan. Melambangkan kesabaran, keteduhan hati dalam menahan amarah, dan keterbukaan akulturasi budaya pesisir.',
    sourceCitation: 'Indikasi Geografis Batik Trusmi Cirebon & Direktori Warisan Budaya Takbenda Indonesia',
    verifiedBy: 'Asosiasi Pengrajin Batik Trusmi',
    defaultParams: {
      depth: 3,
      symmetry: 'fold2',
      density: 4,
      scale: 105,
      rotation: 0,
      palette: {
        bg: '#0c2747',
        main: '#2e77bd',
        isen: '#b8e0ff',
        tumpal: '#194e82'
      }
    }
  },
  {
    id: 'lepus',
    name: 'Songket Lepus Berantai',
    traditionType: 'SONGKET',
    originRegion: 'Palembang, Sumatera Selatan',
    sanggarId: 'SGR-PLM-004',
    sanggarName: 'Sanggar Tenun Songket Tuan Kentang',
    mouRef: 'MoU/RKPL-STSTK/2026/04',
    curationStatus: 'SANGGAR_CURATED',
    curationBadge: 'Terkurasi Sanggar',
    isOptedOut: false,
    philosophySummary:
      'Anyaman benang emas penuh (lepus) dengan struktur belah ketupat berantai pada pakan dan lungsin. Merupakan kasta tertinggi Songket Palembang yang melambangkan kemuliaan, kemakmuran, dan ikatan persaudaraan.',
    sourceCitation: 'Ensiklopedia Songket Palembang (Dinas Kebudayaan Sumatera Selatan)',
    verifiedBy: 'Maestro Tenun Tuan Kentang Palembang',
    defaultParams: {
      depth: 3,
      symmetry: 'grid',
      density: 5,
      scale: 100,
      rotation: 0,
      palette: {
        bg: '#590d14',
        main: '#e2a92f',
        isen: '#fff0bd',
        tumpal: '#b37114'
      }
    }
  },
  {
    id: 'bungointan',
    name: 'Songket Bungo Intan',
    traditionType: 'SONGKET',
    originRegion: 'Palembang, Sumatera Selatan',
    sanggarId: 'SGR-PLM-004',
    sanggarName: 'Sanggar Tenun Songket Tuan Kentang',
    mouRef: 'MoU/RKPL-STSTK/2026/05',
    curationStatus: 'SANGGAR_CURATED',
    curationBadge: 'Terkurasi Sanggar',
    isOptedOut: false,
    philosophySummary:
      'Susunan bunga geometris berkilau menyerupai tatanan permata intan di atas bidang tenun merah marun. Melambangkan keanggunan, ketelitian budi pekerti, serta kehormatan keluarga dalam perhelatan adat.',
    sourceCitation: 'Dokumentasi Wastra Sriwijaya & WBTb Songket Palembang',
    verifiedBy: 'Maestro Tenun Tuan Kentang Palembang',
    defaultParams: {
      depth: 3,
      symmetry: 'radial8',
      density: 5,
      scale: 100,
      rotation: 0,
      palette: {
        bg: '#4a0b12',
        main: '#d99b26',
        isen: '#fae7b5',
        tumpal: '#9e5d10'
      }
    }
  },
  {
    id: 'bungocina',
    name: 'Songket Bungo Cina',
    traditionType: 'SONGKET',
    originRegion: 'Palembang, Sumatera Selatan',
    sanggarId: null,
    sanggarName: 'Pustaka Wastra Terbuka Nusantara',
    mouRef: 'OPEN-LIT/WBTB/2026/06',
    curationStatus: 'OPEN_LITERATURE',
    curationBadge: 'Literatur Terbuka',
    isOptedOut: false,
    philosophySummary:
      'Motif flora hasil akulturasi estetika Tionghoa dan Melayu Palembang dalam struktur tenun pakan-lungsin. Melambangkan kerukunan lintas budaya, keramahan, dan harapan akan keberuntungan.',
    sourceCitation: 'Katalog Terbuka Wastra Sumatera Selatan (Domain Publik Kebudayaan)',
    verifiedBy: 'Tim Riset Literatur RekaPola',
    defaultParams: {
      depth: 3,
      symmetry: 'fold4',
      density: 5,
      scale: 100,
      rotation: 0,
      palette: {
        bg: '#66121a',
        main: '#e8ae38',
        isen: '#fff2c2',
        tumpal: '#b87618'
      }
    }
  }
];
