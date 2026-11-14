# RekaPola – Cultural Pattern & Blueprint Studio

> **BudayaGo! 2026 · Subtheme 01 MVP**
> Eksplorasi pola budaya Nusantara dengan algoritma fraktal adaptif, AI Visual Learner, dan cetak biru produksi siap produksi.

## ✨ Fitur

| Fitur | Deskripsi |
|---|---|
| **Pustaka Motif** | 5 motif Nusantara: Songket Lepus, Songket Bungo Cina, Batik Parang Rusak, Batik Kawung, Tenun Ikat Sumba |
| **AI Visual Learner** | Upload gambar → ekstraksi 3 warna dominan, kontur → fractal depth, analisis simetri |
| **Fraktal Adaptif** | Fractal Depth (1-5), 4 symmetry groups, tiling density, scale, rotation |
| **Kanvas Interaktif** | Pilih, seret, putar, zoom, hapus elemen motif individual |
| **Cetak Biru Produk** | Kemeja (5 panel jahit), Tote Bag, Piring Keramik — dengan seam allowance |
| **Color Lock (Pro)** | 3 palet tradisional gratis; color picker bebas + HEX/CMYK untuk Pro |
| **Pakem Budaya** | Validasi otomatis kesesuaian motif sakral terhadap tipe produk |
| **Export PNG** | Blueprint 640×540 lengkap metadata, warna CMYK, dan status pakem |

## 🚀 Menjalankan Lokal

```bash
# Opsi 1: Python
python -m http.server 8000
# Buka http://localhost:8000

# Opsi 2: Node.js (npx)
npx serve .
# Buka URL yang ditampilkan

# Opsi 3: Buka langsung
# Double-click index.html di browser
```

## 🌐 Deploy ke Vercel

```bash
git init
git add .
git commit -m "feat: RekaPola MVP for BudayaGo 2026"
npx vercel --prod
```

Atau push ke GitHub dan hubungkan repositori di [vercel.com/new](https://vercel.com/new) — Vercel akan mendeteksi static site secara otomatis.

## 📁 Struktur Proyek

```
rekapola/
├── index.html      # Single-page application (HTML + CSS + JS)
├── vercel.json     # Clean URLs & security headers
└── README.md       # Dokumentasi ini
```

Zero-dependency. Tidak ada build step. Tidak ada `node_modules`.

## 📝 Lisensi

Dibuat untuk kompetisi BudayaGo! 2026 — Hak cipta motif budaya milik masyarakat adat Nusantara.
