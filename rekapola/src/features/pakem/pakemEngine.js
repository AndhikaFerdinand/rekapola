/**
 * RekaPola v1.0 - Pakem Rule Engine & Automatic Attribution Service (F2 & F6)
 * Evaluates motif_id x product_type in < 1 ms and returns one of 3 statuses:
 * - SESUAI PAKEM (ALLOWED / Hijau)
 * - PERINGATAN KONTEKS (WARN / Kuning)
 * - TIDAK DIREKOMENDASIKAN (RESTRICTED / Merah)
 */

import { MOTIF_CATALOG } from './motifCatalog.js';
import { PRODUCT_TARGETS } from '../../config/constants.js';

export const PAKEM_STATUS = {
  ALLOWED: {
    code: 'ALLOWED',
    label: 'SESUAI PAKEM',
    colorClass: 'status-allowed',
    hex: '#10b981',
    requiresSoftConfirmation: false
  },
  WARN: {
    code: 'WARN',
    label: 'PERINGATAN KONTEKS',
    colorClass: 'status-warn',
    hex: '#f59e0b',
    requiresSoftConfirmation: false
  },
  RESTRICTED: {
    code: 'RESTRICTED',
    label: 'TIDAK DIREKOMENDASIKAN',
    colorClass: 'status-restricted',
    hex: '#ef4444',
    requiresSoftConfirmation: true
  }
};

/**
 * Explicit motif_id x product_type rule matrix
 */
const RULE_MATRIX = {
  parang: {
    kemeja_formal: {
      status: 'ALLOWED',
      reason: 'Batik Parang selaras digunakan pada kemeja formal dan busana kehormatan sebagai simbol keteguhan kepemimpinan.',
      recommendation: 'Pertahankan arah diagonal lereng 45° menyambung pada pertemuan panel dada kiri dan kanan.'
    },
    busana_adat: {
      status: 'ALLOWED',
      reason: 'Sangat sesuai dengan pakem busana adat dan seremonial resmi.',
      recommendation: 'Padukan dengan palet Sogan Klasik untuk menjaga wibawa tradisional.'
    },
    tote_bag: {
      status: 'WARN',
      reason: 'Motif Parang memiliki nilai historis keraton yang tinggi; penggunaan pada tas kasual harian perlu perhatian khusus.',
      recommendation: 'Gunakan sebagai kriya edisi khusus/koleksi budaya atau pertimbangkan motif Mega Mendung / Kawung untuk produk kasual.'
    },
    kemasan: {
      status: 'WARN',
      reason: 'Penerapan Batik Parang pada kemasan hanya dianjurkan untuk cendera mata diplomatik atau kriya premium yang tidak langsung dibuang.',
      recommendation: 'Sertakan kartu filosofi motif di dalam kemasan agar nilai budaya tetap dihormati.'
    },
    alas_kaki: {
      status: 'RESTRICTED',
      reason: 'Batik Parang merupakan motif sakral/larangan keraton yang melambangkan keluhuran batin. Menempatkannya pada alas kaki merendahkan martabat simbolis adat.',
      recommendation: 'Sangat disarankan mengganti media produk ke Kemeja Formal/Busana Adat, atau beralih ke motif eksploratif non-sakral.'
    }
  },
  kawung: {
    kemeja_formal: {
      status: 'ALLOWED',
      reason: 'Motif Kawung sangat ideal untuk kemeja formal, melambangkan kebijaksanaan dan pengendalian diri.',
      recommendation: 'Pastikan titik pusat ceplok Kawung sejajar secara simetris pada sumbu dada.'
    },
    busana_adat: {
      status: 'ALLOWED',
      reason: 'Selaras dengan pakem busana adat Jawa.',
      recommendation: 'Kombinasikan dengan isen-isen cecek empat di bagian tengah bulatan.'
    },
    tote_bag: {
      status: 'ALLOWED',
      reason: 'Geometri Kawung yang harmonis dan universal dapat diterapkan secara terhormat pada tas kriya modern.',
      recommendation: 'Gunakan kerapatan tiling 4x4 hingga 6x6 agar proporsi ceplok terlihat seimbang.'
    },
    kemasan: {
      status: 'ALLOWED',
      reason: 'Sesuai untuk permukaan kemasan kriya, kotak hadiah, maupun suvenir budaya.',
      recommendation: 'Tambahkan atribusi asal daerah pada sisi bawah kemasan.'
    },
    alas_kaki: {
      status: 'RESTRICTED',
      reason: 'Motif Kawung memiliki filosofi kemurnian hati (papat kiblat lima pancer) dan berakar dari tradisi keraton, sehingga tidak etis ditempatkan pada telapak alas kaki.',
      recommendation: 'Hindari penempatan pada alas kaki; gunakan untuk produk busana atau aksesori kriya atas.'
    }
  },
  megamendung: {
    kemeja_formal: {
      status: 'ALLOWED',
      reason: 'Mega Mendung sangat populer dan sesuai untuk kemeja formal maupun semi-formal modern.',
      recommendation: 'Sejajarkan gelombang awan secara horizontal di sepanjang garis dada.'
    },
    busana_adat: {
      status: 'ALLOWED',
      reason: 'Sesuai untuk busana resmi dan perayaan budaya pesisir.',
      recommendation: 'Pertahankan kontras gradasi warna antara layer latar dan layer kontur awan.'
    },
    tote_bag: {
      status: 'ALLOWED',
      reason: 'Sangat sesuai; karakter pesisir Mega Mendung yang terbuka dan ekspresif cocok untuk produk tote bag & lifestyle.',
      recommendation: 'Eksplorasi skala motif 100%-125% untuk tampilan kontemporer yang tegas.'
    },
    kemasan: {
      status: 'ALLOWED',
      reason: 'Sesuai untuk kemasan produk kreatif dan suvenir khas Nusantara.',
      recommendation: 'Gunakan palet biru Cirebon untuk identitas visual yang kuat.'
    },
    alas_kaki: {
      status: 'WARN',
      reason: 'Meskipun merupakan batik pesisir yang lebih terbuka, motif awan simbol keteduhan sebaiknya tidak diletakkan pada bagian telapak yang terinjak.',
      recommendation: 'Jika tetap digunakan pada alas kaki, batasi hanya sebagai aksen strap/upper luar dan hindari bagian insole.'
    }
  },
  lepus: {
    kemeja_formal: {
      status: 'ALLOWED',
      reason: 'Songket Lepus dapat diterapkan sebagai aksen panel busana formal dan adibusana bernilai tinggi.',
      recommendation: 'Gunakan mode Grid Pakan-Lungsin untuk menjaga keaslian tekstur tenun emas.'
    },
    busana_adat: {
      status: 'ALLOWED',
      reason: 'Sesuai pakem utama; Songket Lepus adalah kain kebesaran adat dan pernikahan Palembang.',
      recommendation: 'Padukan dengan palet Merah-Emas Sriwijaya dan border tumpal di tepi bawah.'
    },
    tote_bag: {
      status: 'WARN',
      reason: 'Songket Lepus adalah kasta tertinggi songket upacara adat Palembang. Penerapan pada tote bag kasual harian mengurangi kesakralan konteksnya.',
      recommendation: 'Ubah konsep menjadi clutch pesta formal/kriya eksklusif, atau gunakan Songket Bungo Cina untuk tote bag harian.'
    },
    kemasan: {
      status: 'WARN',
      reason: 'Motif sakral Songket Lepus kurang tepat untuk kemasan sekali pakai.',
      recommendation: 'Gunakan hanya pada kotak perhiasan atau kemasan pusaka yang dapat disimpan kembali.'
    },
    alas_kaki: {
      status: 'RESTRICTED',
      reason: 'Songket Lepus melambangkan kemuliaan adat Sriwijaya/Palembang dan pantang ditempatkan pada alas kaki harian.',
      recommendation: 'Pilih media Busana Adat atau Kemeja Formal untuk menghormati pakem penenun.'
    }
  },
  bungointan: {
    kemeja_formal: {
      status: 'ALLOWED',
      reason: 'Motif Bungo Intan sangat elegan untuk kemeja formal dan busana resmi.',
      recommendation: 'Gunakan simetri Rotasi Radial 8 untuk menonjolkan kilau geometris intan.'
    },
    busana_adat: {
      status: 'ALLOWED',
      reason: 'Sesuai dengan pakem busana adat Sumatera Selatan.',
      recommendation: 'Pertahankan kerapatan grid pakan-lungsin agar detail kelopak tetap tajam.'
    },
    tote_bag: {
      status: 'WARN',
      reason: 'Songket Bungo Intan lazim dikenakan pada perhelatan resmi; pada tas kasual harian perlu penyesuaian konteks.',
      recommendation: 'Gunakan pada tas tangan formal (evening bag) atau beralih ke motif Bungo Cina.'
    },
    kemasan: {
      status: 'ALLOWED',
      reason: 'Dapat digunakan pada kemasan kriya premium untuk mengangkat estetika lokal.',
      recommendation: 'Cantumkan atribusi Sanggar Tenun Songket pada label kemasan.'
    },
    alas_kaki: {
      status: 'RESTRICTED',
      reason: 'Motif tenun kehormatan adat Palembang tidak direkomendasikan untuk diaplikasikan pada alas kaki.',
      recommendation: 'Arahkan desain ke produk garmen atau kriya tekstil.'
    }
  },
  bungocina: {
    kemeja_formal: {
      status: 'ALLOWED',
      reason: 'Motif Bungo Cina melambangkan keharmonisan budaya dan sangat serasi untuk kemeja formal.',
      recommendation: 'Kombinasikan simetri lipat 4 dengan skala 95%-110%.'
    },
    busana_adat: {
      status: 'ALLOWED',
      reason: 'Sesuai untuk busana perayaan adat dan acara keluarga.',
      recommendation: 'Gunakan benang aksen emas muda pada layer isen-isen.'
    },
    tote_bag: {
      status: 'ALLOWED',
      reason: 'Sesuai pakem; motif flora akulturasi Bungo Cina bersifat luwes untuk produk kriya dan tote bag modern.',
      recommendation: 'Padukan dengan konstruksi kanvas tebal atau tenun ATBM.'
    },
    kemasan: {
      status: 'ALLOWED',
      reason: 'Sangat baik untuk kemasan produk fesyen, kuliner, maupun suvenir budaya.',
      recommendation: 'Sertakan narasi akulturasi budaya Palembang pada kemasan.'
    },
    alas_kaki: {
      status: 'WARN',
      reason: 'Penerapan motif wastra pada alas kaki memerlukan kehati-hatian etis agar tidak terkesan meremehkan kriya tenun.',
      recommendation: 'Batasi hanya pada detail punggung selop tertutup (bukan bagian pijakan telapak).'
    }
  }
};

export class PakemRuleEngine {
  constructor(initialMotifs = MOTIF_CATALOG) {
    this.motifs = initialMotifs.map(m => ({ ...m, defaultParams: { ...m.defaultParams } }));
  }

  getActiveMotifs(traditionFilter = 'ALL') {
    return this.motifs.filter(m => {
      if (m.isOptedOut) return false;
      if (traditionFilter !== 'ALL' && m.traditionType !== traditionFilter) return false;
      return true;
    });
  }

  getAllMotifsForGovernance() {
    return this.motifs.map(m => ({ ...m }));
  }

  getMotifById(motifId) {
    return this.motifs.find(m => m.id === motifId) || this.motifs[0];
  }

  /**
   * Toggle Opt-Out License Mechanism (PRD F6.2)
   * Immediately hides/restores motif from public catalog and excludes from future dataset pipelines.
   */
  setMotifOptOut(motifId, isOptedOut) {
    const motif = this.motifs.find(m => m.id === motifId);
    if (!motif) {
      throw new Error(`Motif '${motifId}' tidak ditemukan.`);
    }
    motif.isOptedOut = Boolean(isOptedOut);
    return {
      motifId: motif.id,
      name: motif.name,
      isOptedOut: motif.isOptedOut,
      sanggarName: motif.sanggarName,
      mouRef: motif.mouRef,
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Real-time Pakem Context Evaluation (PRD F2.2)
   * Executes in < 1 ms (well below the 50 ms PRD threshold).
   */
  evaluate(motifId, productType) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const motif = this.getMotifById(motifId);
    const product = PRODUCT_TARGETS.find(p => p.id === productType) || PRODUCT_TARGETS[0];

    const motifRules = RULE_MATRIX[motif.id] || RULE_MATRIX.parang;
    const rule = motifRules[product.id] || {
      status: 'ALLOWED',
      reason: `${motif.name} selaras diterapkan pada ${product.name}.`,
      recommendation: 'Pastikan proporsi motif sesuai dengan bidang potong produk.'
    };

    const statusMeta = PAKEM_STATUS[rule.status] || PAKEM_STATUS.ALLOWED;
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    return {
      motifId: motif.id,
      motifName: motif.name,
      traditionType: motif.traditionType,
      originRegion: motif.originRegion,
      productType: product.id,
      productName: product.name,
      status: statusMeta.code,
      statusLabel: statusMeta.label,
      colorClass: statusMeta.colorClass,
      statusHex: statusMeta.hex,
      requiresSoftConfirmation: statusMeta.requiresSoftConfirmation,
      reason: rule.reason,
      recommendation: rule.recommendation,
      philosophySummary: motif.philosophySummary,
      sourceCitation: motif.sourceCitation,
      verifiedBy: motif.verifiedBy,
      curationStatus: motif.curationStatus,
      curationBadge: motif.curationBadge,
      sanggarId: motif.sanggarId,
      sanggarName: motif.sanggarName,
      mouRef: motif.mouRef,
      watermarkText: this.buildWatermarkText(motif),
      evaluationTimeMs: Number(Math.max(0.05, t1 - t0).toFixed(2))
    };
  }

  /**
   * Automatic Metadata Watermark Builder (PRD F2.4)
   * Format: Motif Dasar | Asal Daerah | Atribusi Sanggar/Sumber | Dibuat dengan RekaPola
   */
  buildWatermarkText(motifOrId) {
    const motif = typeof motifOrId === 'string' ? this.getMotifById(motifOrId) : motifOrId;
    const attribution = motif.sanggarId
      ? `${motif.sanggarName} (${motif.mouRef})`
      : `${motif.sanggarName} (${motif.curationBadge})`;
    return `${motif.name} | ${motif.originRegion} | ${attribution} | Dibuat dengan RekaPola`;
  }
}
