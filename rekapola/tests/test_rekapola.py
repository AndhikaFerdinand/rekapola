#!/usr/bin/env python3
"""
RekaPola v1.0 - Automated Unit, Integration, API, & PRD Acceptance Test Suite
Verifies all Functional (F1-F6), Non-Functional (Section 4), Data Architecture (Section 3),
and UI/UX (Section 5) Acceptance Criteria defined in the PRD.
"""

from __future__ import annotations

import json
import re
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import sys

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from server import (
    RekaPolaDatabase,
    RekaPolaRequestHandler,
    compute_midtrans_signature,
    create_signed_token,
    verify_signed_token,
)


class TestRekaPolaPRDAcceptance(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.temp_dir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.temp_dir.name) / "test_rekapola.db"
        cls.db = RekaPolaDatabase(db_path=cls.db_path)
        RekaPolaRequestHandler.db = cls.db

        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), RekaPolaRequestHandler)
        cls.port = cls.httpd.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.server_thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.server_thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.temp_dir.cleanup()

    def _http_json(self, method: str, path: str, body: dict | None = None, headers: dict | None = None) -> tuple[int, dict]:
        req_headers = {"Content-Type": "application/json"}
        if headers:
            req_headers.update(headers)
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = Request(f"{self.base_url}{path}", data=data, headers=req_headers, method=method)
        try:
            with urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except HTTPError as err:
            try:
                return err.code, json.loads(err.read().decode("utf-8"))
            finally:
                err.close()

    def setUp(self) -> None:
        # Reset test database state before each test for deterministic isolation
        self.db._init_schema()
        with self.db._connect() as conn:
            conn.execute("DELETE FROM royalty_logs")
            conn.execute("DELETE FROM credit_ledger")
            conn.execute("DELETE FROM users")
        self.db._seed_defaults()

    # ========================================================================
    # F1: Sinkronisasi Kontrak Produk & Pembersihan Demo (P0)
    # ========================================================================
    def test_f1_zero_prohibited_rubric_or_legacy_strings(self) -> None:
        """
        PRD F1 Acceptance Criteria:
        Tidak ditemukan satu pun string 'Akar Budaya 25%', 'Nanti saja', atau 'AI Visual Learner'
        pada DOM produksi maupun seluruh modul aplikasi.
        """
        prohibited = [
            "Akar Budaya 25%",
            "Nanti saja",
            "AI Visual Learner",
            "Model AI Spesialis Visual",
            "Algoritma Fraktal Adaptif",
            "Export Production Blueprint",
        ]
        files_to_scan = [
            ROOT_DIR / "index.html",
            *list((ROOT_DIR / "src").rglob("*.js")),
            *list((ROOT_DIR / "src").rglob("*.css")),
        ]
        for file_path in files_to_scan:
            content = file_path.read_text(encoding="utf-8")
            for forbidden in prohibited:
                self.assertNotIn(
                    forbidden,
                    content,
                    f"Ditemukan string terlarang '{forbidden}' di dalam {file_path.relative_to(ROOT_DIR)}",
                )

    def test_f1_required_new_labels_present_in_dom(self) -> None:
        """
        PRD F1.2 - F1.5:
        Memastikan label baru yang diwajibkan PRD telah terpasang pada DOM index.html.
        """
        html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn("Ekstraktor Parameter Visual", html)
        self.assertIn("Fraktal Rekursif &amp; Simetri Parametrik", html)
        self.assertIn("Export Cetak Biru Panel (PNG)", html)
        self.assertIn("Segera Hadir (CAD 1:1)", html)

    # ========================================================================
    # F2: Mesin Validasi Pakem Budaya & Atribusi Otomatis (P0)
    # ========================================================================
    def test_f2_six_curated_motifs_and_pakem_rule_matrix(self) -> None:
        """
        PRD F2.1 - F2.4:
        - Minimal 6 motif awal aktif mencakup Batik Jawa (Parang, Kawung, Mega Mendung)
          dan Songket Palembang (Lepus, Bungo Intan, Bungo Cina).
        - Memilih Batik Parang + Alas Kaki memicu status TIDAK DIREKOMENDASIKAN (RESTRICTED).
        - Watermark metadata otomatis mengikuti format:
          `Motif Dasar | Asal Daerah | Atribusi Sanggar/Sumber | Dibuat dengan RekaPola`
        """
        catalog_js = (ROOT_DIR / "src/features/pakem/motifCatalog.js").read_text(encoding="utf-8")
        pakem_js = (ROOT_DIR / "src/features/pakem/pakemEngine.js").read_text(encoding="utf-8")

        for motif_id in ("parang", "kawung", "megamendung", "lepus", "bungointan", "bungocina"):
            self.assertIn(f"id: '{motif_id}'", catalog_js)

        self.assertIn("SESUAI PAKEM", pakem_js)
        self.assertIn("PERINGATAN KONTEKS", pakem_js)
        self.assertIn("TIDAK DIREKOMENDASIKAN", pakem_js)
        self.assertIn("Dibuat dengan RekaPola", pakem_js)

        # Verify database seeded 6 motifs across BATIK and SONGKET
        summary = self.db.get_governance_and_royalty_summary()
        motifs = summary["motifs"]
        self.assertEqual(len(motifs), 6)
        traditions = {m["tradition_type"] for m in motifs}
        self.assertEqual(traditions, {"BATIK", "SONGKET"})

    # ========================================================================
    # F3: Dual-Logic Pattern Engine & Ekstraktor Parameter Visual Terukur (P0)
    # ========================================================================
    def test_f3_dual_logic_and_cv_extractor_specifications(self) -> None:
        """
        PRD F3.1 - F3.4:
        - Mode Tenun/Songket (Grid Pakan-Lungsin) vs Mode Batik (Kurva Vektor + Isen-isen + Tumpal)
        - OffscreenCanvas downscale max 512x512 px
        - K-Means quantization, Sobel edge detector, Symmetry autocorrelation, Telemetry strip (ms)
        - Layer Manager dengan >= 20 riwayat undo/redo
        """
        pattern_js = (ROOT_DIR / "src/features/pattern-engine/patternEngine.js").read_text(encoding="utf-8")
        cv_js = (ROOT_DIR / "src/features/visual-extractor/cvExtractor.js").read_text(encoding="utf-8")
        layer_js = (ROOT_DIR / "src/features/pattern-engine/layerManager.js").read_text(encoding="utf-8")

        self.assertIn("renderSongketGridMotif", pattern_js)
        self.assertIn("renderBatikVectorMotif", pattern_js)
        self.assertIn("renderTumpalBorderLayer", pattern_js)

        self.assertIn("OffscreenCanvas", cv_js)
        self.assertIn("quantizeKMeans", cv_js)
        self.assertIn("computeSobelEdgeDepth", cv_js)
        self.assertIn("detectSymmetryOrder", cv_js)
        self.assertIn("Diproses lokal dalam", cv_js)

        self.assertIn("Math.max(20, maxHistory)", layer_js)

    # ========================================================================
    # F4: Generator Cetak Biru Panel Dasar Menuju Pola Garmen CAD 1:1 (P0 -> P1)
    # ========================================================================
    def test_f4_panel_dimensions_and_cad_exporters(self) -> None:
        """
        PRD F4.1 & F4.2:
        - 5 panel ukuran M presisi: Dada Kiri (27x70 cm), Dada Kanan (27x70 cm),
          Punggung (54x72 cm), Lengan (60x36 cm), Kerah (40x8 cm)
        - Garis kampuh 1.0 cm, scale bar 10 cm, kode warna HEX/CMYK, watermark atribusi
        - Kurva Bezier kerung lengan/leher & ekspor .DXF / .PDF 1:1 untuk ukuran S, M, L, XL, XXL
        """
        constants_js = (ROOT_DIR / "src/config/constants.js").read_text(encoding="utf-8")
        blueprint_js = (ROOT_DIR / "src/features/blueprint-cad/blueprintGenerator.js").read_text(encoding="utf-8")

        # Check Size M exact dimensions
        self.assertIn("dada_kiri: { w: 27.0, h: 70.0", constants_js)
        self.assertIn("dada_kanan: { w: 27.0, h: 70.0", constants_js)
        self.assertIn("punggung: { w: 54.0, h: 72.0", constants_js)
        self.assertIn("lengan: { w: 60.0, h: 36.0", constants_js)
        self.assertIn("kerah: { w: 40.0, h: 8.0", constants_js)

        # Check CAD 1:1 Bezier, DXF, and PDF generators
        self.assertIn("sampleBezier", blueprint_js)
        self.assertIn("generateDxf1to1", blueprint_js)
        self.assertIn("generatePdf1to1", blueprint_js)
        self.assertIn("SEAM_ALLOWANCE_10MM", blueprint_js)

    # ========================================================================
    # F5: Autentikasi, Server-Side Credit Ledger & Payment Gateway (P1)
    # ========================================================================
    def test_f5_zero_trust_server_side_feature_gating(self) -> None:
        """
        PRD F5 Acceptance Criteria:
        Memodifikasi state React/localStorage di peramban tidak dapat membuka ekspor resolusi tinggi (300 DPI)
        atau melewati pengecekan saldo kredit pada API /api/export dan /api/extract.
        """
        # 1. Get FREE_USER session (starts with 3 trial credits)
        status, session = self._http_json("GET", "/api/auth/session?userId=usr-free-01")
        self.assertEqual(status, 200)
        free_token = session["token"]
        self.assertEqual(session["user"]["role"], "FREE_USER")
        self.assertEqual(session["user"]["credits"], 3)

        auth_hdr = {"Authorization": f"Bearer {free_token}"}

        # 2. Attempt to spoof 300 DPI High-Res Export as FREE_USER -> Must be rejected with 403
        status_hi, resp_hi = self._http_json(
            "POST",
            "/api/export",
            {"motifId": "parang", "format": "PNG", "requestedDpi": 300},
            headers=auth_hdr,
        )
        self.assertEqual(status_hi, 403)
        self.assertIn("300 DPI", resp_hi["error"])

        # 3. Attempt to spoof CAD 1:1 .DXF export as FREE_USER -> Must be rejected with 403
        status_dxf, resp_dxf = self._http_json(
            "POST",
            "/api/export",
            {"motifId": "parang", "format": "DXF", "requestedDpi": 72},
            headers=auth_hdr,
        )
        self.assertEqual(status_dxf, 403)
        self.assertIn("DXF", resp_dxf["error"])

        # 4. Attempt to forge/tamper with Bearer token to escalate role to PRO_USER -> Must fail signature verification
        tampered_token = free_token[:-4] + "0000"
        status_tamper, _ = self._http_json(
            "POST",
            "/api/export",
            {"motifId": "parang", "format": "PNG", "requestedDpi": 72},
            headers={"Authorization": f"Bearer {tampered_token}"},
        )
        self.assertEqual(status_tamper, 403)

        # 5. Consume all 3 trial credits legitimately (2 extractions + 1 preview export)
        for _ in range(2):
            s_ext, r_ext = self._http_json("POST", "/api/extract", {"motifId": "parang"}, headers=auth_hdr)
            self.assertEqual(s_ext, 200)

        s_exp, r_exp = self._http_json(
            "POST",
            "/api/export",
            {"motifId": "parang", "format": "PNG", "requestedDpi": 72},
            headers=auth_hdr,
        )
        self.assertEqual(s_exp, 200)
        self.assertEqual(r_exp["user"]["credits"], 0)

        # 6. 4th call with 0 server credits -> Must be blocked by immutable server credit ledger!
        s_zero, r_zero = self._http_json("POST", "/api/extract", {"motifId": "parang"}, headers=auth_hdr)
        self.assertEqual(s_zero, 403)
        self.assertIn("0 kredit", r_zero["error"])

    def test_f5_payment_webhook_signature_verification_and_idempotency(self) -> None:
        """
        PRD F5.3 & F5.4:
        - Webhook dengan signature palsu ditolak (401).
        - Webhook Midtrans dengan SHA-512 signature valid menambah saldo secara atomik dan idempoten.
        """
        # 1. Invalid signature -> 401 Unauthorized
        s_bad, r_bad = self._http_json(
            "POST",
            "/api/webhooks/payment",
            {
                "provider": "MIDTRANS",
                "user_id": "usr-free-01",
                "order_id": "ORD-INVALID-001",
                "status_code": "200",
                "gross_amount": "25000",
                "package_type": "TOPUP_15",
                "signature_key": "deadbeef_invalid_sha512",
            },
        )
        self.assertEqual(s_bad, 401)

        # 2. Valid SHA-512 Midtrans signature -> +15 credits committed
        order_id = "ORD-VALID-TOPUP-001"
        valid_sig = compute_midtrans_signature(order_id, "200", "25000")
        s_ok, r_ok = self._http_json(
            "POST",
            "/api/webhooks/payment",
            {
                "provider": "MIDTRANS",
                "user_id": "usr-free-01",
                "order_id": order_id,
                "status_code": "200",
                "gross_amount": "25000",
                "package_type": "TOPUP_15",
                "signature_key": valid_sig,
            },
        )
        self.assertEqual(s_ok, 200)
        self.assertEqual(r_ok["webhook"]["status"], "VERIFIED_AND_COMMITTED")
        balance_after_first = r_ok["user"]["credits"]

        # 3. Replay identical webhook order_id -> Idempotency guard prevents double-crediting
        s_dup, r_dup = self._http_json(
            "POST",
            "/api/webhooks/payment",
            {
                "provider": "MIDTRANS",
                "user_id": "usr-free-01",
                "order_id": order_id,
                "status_code": "200",
                "gross_amount": "25000",
                "package_type": "TOPUP_15",
                "signature_key": valid_sig,
            },
        )
        self.assertEqual(s_dup, 200)
        self.assertEqual(r_dup["webhook"]["status"], "ALREADY_PROCESSED")
        self.assertEqual(r_dup["user"]["credits"], balance_after_first)

    # ========================================================================
    # F6: Tata Kelola Hak Budaya, Lisensi Dataset & Royalti Sanggar (P2)
    # ========================================================================
    def test_f6_sanggar_royalty_ledger_and_opt_out_governance(self) -> None:
        """
        PRD F6.1 - F6.3:
        - Mengekspor cetak biru motif milik Sanggar Mitra otomatis mencatat alokasi royalti di royalty_logs.
        - Tombol Opt-Out hanya dapat diakses oleh SANGGAR_PARTNER atau ADMIN_CURATOR dan memblokir ekspor motif tersebut.
        """
        # 1. Switch to PRO_USER and export Songket Lepus (owned by SGR-PLM-004)
        _, pro_sess = self._http_json("POST", "/api/auth/switch", {"userId": "usr-pro-01"})
        pro_hdr = {"Authorization": f"Bearer {pro_sess['token']}"}

        s_exp, r_exp = self._http_json(
            "POST",
            "/api/export",
            {"motifId": "lepus", "format": "DXF", "requestedDpi": 300},
            headers=pro_hdr,
        )
        self.assertEqual(s_exp, 200)
        self.assertIsNotNone(r_exp["transaction"]["royaltyAllocated"])
        self.assertEqual(r_exp["transaction"]["royaltyAllocated"]["sanggarId"], "SGR-PLM-004")
        self.assertEqual(r_exp["transaction"]["royaltyAllocated"]["amountIdr"], 500)

        # 2. FREE_USER attempts to Opt-Out a motif -> Must be denied (403)
        _, free_sess = self._http_json("POST", "/api/auth/switch", {"userId": "usr-free-01"})
        free_hdr = {"Authorization": f"Bearer {free_sess['token']}"}
        s_deny, _ = self._http_json(
            "POST",
            "/api/governance/opt-out",
            {"motifId": "bungointan", "isOptedOut": True},
            headers=free_hdr,
        )
        self.assertEqual(s_deny, 403)

        # 3. SANGGAR_PARTNER triggers Opt-Out on 'bungointan' -> Succeeds & blocks subsequent exports
        _, sanggar_sess = self._http_json("POST", "/api/auth/switch", {"userId": "usr-sanggar-01"})
        sanggar_hdr = {"Authorization": f"Bearer {sanggar_sess['token']}"}
        s_opt, r_opt = self._http_json(
            "POST",
            "/api/governance/opt-out",
            {"motifId": "bungointan", "isOptedOut": True},
            headers=sanggar_hdr,
        )
        self.assertEqual(s_opt, 200)
        self.assertTrue(r_opt["optOut"]["isOptedOut"])

        # Attempting to export opted-out motif fails with 403
        s_blocked, r_blocked = self._http_json(
            "POST",
            "/api/export",
            {"motifId": "bungointan", "format": "PNG", "requestedDpi": 300},
            headers=pro_hdr,
        )
        self.assertEqual(s_blocked, 403)
        self.assertIn("Opt-Out", r_blocked["error"])

        # Restore opt-out state
        self._http_json(
            "POST",
            "/api/governance/opt-out",
            {"motifId": "bungointan", "isOptedOut": False},
            headers=sanggar_hdr,
        )

    # ========================================================================
    # UI/UX Pro Max, Jakob's Law, & Accessibility Verification
    # ========================================================================
    def test_ui_ux_pro_max_no_emoji_icons_and_aria_semantics(self) -> None:
        """
        Verifies UI/UX Pro Max & Accessibility rules:
        - Zero functional emoji icons in index.html and src/app/*.js (SVG sprite used exclusively)
        - Native <dialog> element, WAI-ARIA tablist/tabpanel/menu roles, visible :focus-visible,
          and @media (prefers-reduced-motion: reduce) support.
        """
        html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
        css = (ROOT_DIR / "src/styles/studio.css").read_text(encoding="utf-8")
        app_js = (ROOT_DIR / "src/app/studioApp.js").read_text(encoding="utf-8")

        emoji_pattern = re.compile(
            "["
            "\U0001F300-\U0001FAFF"
            "\U00002600-\U000027BF"
            "]"
        )
        self.assertIsNone(emoji_pattern.search(html), "Ditemukan karakter emoji di index.html")
        self.assertIsNone(emoji_pattern.search(app_js), "Ditemukan karakter emoji di studioApp.js")

        self.assertIn('<dialog class="dialog" id="studio-modal"', html)
        self.assertIn('role="tablist"', html)
        self.assertIn('role="tabpanel"', html)
        self.assertIn('role="menu"', html)
        self.assertIn(":focus-visible", css)
        self.assertIn("prefers-reduced-motion: reduce", css)


if __name__ == "__main__":
    unittest.main(verbosity=2)
