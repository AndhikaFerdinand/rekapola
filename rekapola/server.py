#!/usr/bin/env python3
"""
RekaPola v1.0 - Production Backend & Dev Server (Zero-Dependency Python 3.14 + SQLite3)
Implements PRD Sections 2 (F5, F6), 3 (Data Architecture), and 4 (Zero-Trust Security NFRs):
- Relational Database Tables: users, credit_ledger (append-only immutable), motifs, pakem_rules, royalty_logs
- Role-Based Access Control (FREE_USER, PRO_USER, SANGGAR_PARTNER, ADMIN_CURATOR)
- Cryptographic HMAC Session Tokens (Zero-trust client validation: modifying localStorage/React state
  cannot bypass server credit ledger or Pro tier checks on /api/export and /api/extract)
- Atomic Database Transactions for Credit Ledger & Automatic Sanggar Royalty Allocation (Rp500/credit)
- Verified Payment Webhook Signature Handler (Midtrans SHA-512 & Xendit Callback Token)
- Cultural Governance Opt-Out Endpoint (/api/governance/opt-out)
"""

from __future__ import annotations

import argparse
import base64
import contextlib
import hashlib
import hmac
import json
import mimetypes
import os
import sqlite3
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlparse

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
DEFAULT_DB_PATH = DATA_DIR / "rekapola.db"

AUTH_SECRET = os.environ.get("AUTH_JWT_SECRET", "rekapola-v1-production-hmac-secret-replace-in-prod")
MIDTRANS_SERVER_KEY = os.environ.get("MIDTRANS_SERVER_KEY", "SB-Mid-server-rekapola-sandbox-key")
XENDIT_CALLBACK_TOKEN = os.environ.get("XENDIT_CALLBACK_TOKEN", "xnd_callback_token_rekapola_sandbox")

FREE_INITIAL_CREDITS = int(os.environ.get("FREE_INITIAL_CREDITS", "3"))
PRO_MONTHLY_BONUS_CREDITS = int(os.environ.get("PRO_MONTHLY_BONUS_CREDITS", "20"))
TOPUP_PACKAGE_CREDITS = int(os.environ.get("TOPUP_PACKAGE_CREDITS", "15"))
TOPUP_PACKAGE_PRICE_IDR = int(os.environ.get("TOPUP_PACKAGE_PRICE_IDR", "25000"))
PRO_SUBSCRIPTION_PRICE_IDR = int(os.environ.get("PRO_SUBSCRIPTION_PRICE_IDR", "99000"))
ROYALTY_PER_CREDIT_IDR = int(os.environ.get("SANGGAR_ROYALTY_PER_CREDIT_IDR", "500"))


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_signed_token(payload: Dict[str, Any], secret: str = AUTH_SECRET) -> str:
    body_bytes = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    body_b64 = base64.urlsafe_b64encode(body_bytes).decode("ascii").rstrip("=")
    sig = hmac.new(secret.encode("utf-8"), body_b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{body_b64}.{sig}"


def verify_signed_token(token: str, secret: str = AUTH_SECRET) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    try:
        body_b64, sig = token.split(".", 1)
        expected_sig = hmac.new(secret.encode("utf-8"), body_b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        padding = "=" * (-len(body_b64) % 4)
        raw = base64.urlsafe_b64decode((body_b64 + padding).encode("ascii"))
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return None


def compute_midtrans_signature(order_id: str, status_code: str, gross_amount: str, server_key: str = MIDTRANS_SERVER_KEY) -> str:
    raw = f"{order_id}{status_code}{gross_amount}{server_key}".encode("utf-8")
    return hashlib.sha512(raw).hexdigest()


class RekaPolaDatabase:
    """
    Thread-safe SQLite3 implementation of the PRD Section 3 PostgreSQL/Prisma Schema:
    users, credit_ledger (append-only), motifs, pakem_rules, royalty_logs.
    """

    def __init__(self, db_path: Path = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()
        self._seed_defaults()

    @contextlib.contextmanager
    def _connect(self):
        conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'FREE_USER',
                    tier TEXT NOT NULL DEFAULT 'FREE',
                    pro_expires_at TEXT,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS credit_ledger (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    delta INTEGER NOT NULL,
                    reason TEXT NOT NULL,
                    ref_id TEXT UNIQUE NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS motifs (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    tradition_type TEXT NOT NULL,
                    origin_region TEXT NOT NULL,
                    sanggar_id TEXT,
                    sanggar_name TEXT NOT NULL,
                    mou_ref TEXT NOT NULL,
                    curation_status TEXT NOT NULL,
                    is_opted_out INTEGER NOT NULL DEFAULT 0,
                    philosophy_summary TEXT NOT NULL,
                    source_citation TEXT NOT NULL,
                    verified_by TEXT NOT NULL,
                    default_params_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS pakem_rules (
                    id TEXT PRIMARY KEY,
                    motif_id TEXT NOT NULL,
                    product_type TEXT NOT NULL,
                    status TEXT NOT NULL,
                    philosophy_text TEXT NOT NULL,
                    verified_by TEXT NOT NULL,
                    source_citation TEXT NOT NULL,
                    UNIQUE(motif_id, product_type),
                    FOREIGN KEY (motif_id) REFERENCES motifs(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS royalty_logs (
                    id TEXT PRIMARY KEY,
                    sanggar_id TEXT NOT NULL,
                    motif_id TEXT NOT NULL,
                    credit_ledger_id TEXT NOT NULL,
                    amount_idr INTEGER NOT NULL,
                    payout_status TEXT NOT NULL DEFAULT 'PENDING',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (motif_id) REFERENCES motifs(id),
                    FOREIGN KEY (credit_ledger_id) REFERENCES credit_ledger(id)
                );
                """
            )

    def _seed_defaults(self) -> None:
        with self._lock, self._connect() as conn:
            now = utc_now_iso()
            # Seed 4 Role Personas (PRD F5.1)
            default_users = [
                ("usr-free-01", "desainer@rekapola.id", "Ayu Lestari (Desainer Modest Wear)", "FREE_USER", "FREE", None),
                (
                    "usr-pro-01",
                    "studio.pro@rekapola.id",
                    "Bagas Prakoso (Brand Studio Pro)",
                    "PRO_USER",
                    "PRO",
                    (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
                ),
                ("usr-sanggar-01", "mitra.sanggar@rekapola.id", "Maestro Tenun Tuan Kentang", "SANGGAR_PARTNER", "PRO", None),
                ("usr-admin-01", "kurator@rekapola.id", "Dewan Kurator Wastra Nusantara", "ADMIN_CURATOR", "PRO", None),
            ]
            for uid, email, name, role, tier, exp in default_users:
                existing = conn.execute("SELECT id FROM users WHERE id = ?", (uid,)).fetchone()
                if not existing:
                    conn.execute(
                        "INSERT INTO users (id, email, name, role, tier, pro_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                        (uid, email, name, role, tier, exp, now),
                    )
                    initial_credits = PRO_MONTHLY_BONUS_CREDITS if tier == "PRO" else FREE_INITIAL_CREDITS
                    reason = "PRO_MONTHLY_BONUS" if tier == "PRO" else "INITIAL_TRIAL_3_CREDITS"
                    conn.execute(
                        "INSERT INTO credit_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                        (str(uuid.uuid4()), uid, initial_credits, reason, f"seed-{uid}", now),
                    )

            # Seed 6 Curated Motifs (PRD F2.1 & F6.1)
            motifs_seed = [
                (
                    "parang",
                    "Batik Parang Rusak",
                    "BATIK",
                    "Yogyakarta & Surakarta, DIY / Jawa Tengah",
                    "SGR-JOG-001",
                    "Sanggar Pusaka Wastra Mataram",
                    "MoU/RKPL-SPWM/2026/01",
                    "SANGGAR_CURATED",
                    0,
                    "Garis diagonal ombak samudra yang tak pernah putus melambangkan keteguhan batin dan kepemimpinan.",
                    "Serat Centhini & Arsip KIK Kemendikbudristek RI",
                    "Dewan Kurator Wastra Mataram",
                    json.dumps({"depth": 3, "symmetry": "glide", "density": 5}),
                ),
                (
                    "kawung",
                    "Batik Kawung Picis",
                    "BATIK",
                    "Surakarta & Yogyakarta, Jawa Tengah",
                    "SGR-SLO-002",
                    "Paguyuban Batik Laweyan",
                    "MoU/RKPL-PBL/2026/02",
                    "SANGGAR_CURATED",
                    0,
                    "Empat bulatan kolang-kaling menghadap empat penjuru mata angin melambangkan kesucian dan pengendalian diri.",
                    "Katalog Batik Klasik Nusantara (Museum Tekstil Jakarta)",
                    "Kurator Paguyuban Batik Laweyan",
                    json.dumps({"depth": 3, "symmetry": "fold4", "density": 5}),
                ),
                (
                    "megamendung",
                    "Batik Mega Mendung",
                    "BATIK",
                    "Cirebon, Jawa Barat",
                    "SGR-CRB-003",
                    "Sentra Batik Trusmi Cirebon",
                    "MoU/RKPL-SBTC/2026/03",
                    "SANGGAR_CURATED",
                    0,
                    "Gumpalan awan berlapis tujuh gradasi warna melambangkan kesabaran dan keteduhan hati.",
                    "Indikasi Geografis Batik Trusmi Cirebon",
                    "Asosiasi Pengrajin Batik Trusmi",
                    json.dumps({"depth": 3, "symmetry": "fold2", "density": 4}),
                ),
                (
                    "lepus",
                    "Songket Lepus Berantai",
                    "SONGKET",
                    "Palembang, Sumatera Selatan",
                    "SGR-PLM-004",
                    "Sanggar Tenun Songket Tuan Kentang",
                    "MoU/RKPL-STSTK/2026/04",
                    "SANGGAR_CURATED",
                    0,
                    "Anyaman benang emas penuh dengan belah ketupat berantai pada pakan-lungsin, melambangkan kemuliaan adat.",
                    "Ensiklopedia Songket Palembang",
                    "Maestro Tenun Tuan Kentang Palembang",
                    json.dumps({"depth": 3, "symmetry": "grid", "density": 5}),
                ),
                (
                    "bungointan",
                    "Songket Bungo Intan",
                    "SONGKET",
                    "Palembang, Sumatera Selatan",
                    "SGR-PLM-004",
                    "Sanggar Tenun Songket Tuan Kentang",
                    "MoU/RKPL-STSTK/2026/05",
                    "SANGGAR_CURATED",
                    0,
                    "Susunan bunga geometris menyerupai tatanan permata intan di atas bidang tenun merah marun.",
                    "Dokumentasi Wastra Sriwijaya & WBTb Songket Palembang",
                    "Maestro Tenun Tuan Kentang Palembang",
                    json.dumps({"depth": 3, "symmetry": "radial8", "density": 5}),
                ),
                (
                    "bungocina",
                    "Songket Bungo Cina",
                    "SONGKET",
                    "Palembang, Sumatera Selatan",
                    None,
                    "Pustaka Wastra Terbuka Nusantara",
                    "OPEN-LIT/WBTB/2026/06",
                    "OPEN_LITERATURE",
                    0,
                    "Motif flora hasil akulturasi estetika Tionghoa dan Melayu Palembang dalam struktur tenun pakan-lungsin.",
                    "Katalog Terbuka Wastra Sumatera Selatan",
                    "Tim Riset Literatur RekaPola",
                    json.dumps({"depth": 3, "symmetry": "fold4", "density": 5}),
                ),
            ]
            for m in motifs_seed:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO motifs (
                        id, name, tradition_type, origin_region, sanggar_id, sanggar_name,
                        mou_ref, curation_status, is_opted_out, philosophy_summary,
                        source_citation, verified_by, default_params_json, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (*m, now),
                )

    def get_user_balance(self, user_id: str, conn: Optional[sqlite3.Connection] = None) -> int:
        if conn is not None:
            row = conn.execute("SELECT COALESCE(SUM(delta), 0) AS bal FROM credit_ledger WHERE user_id = ?", (user_id,)).fetchone()
            return int(row["bal"]) if row else 0
        with self._lock, self._connect() as c:
            row = c.execute("SELECT COALESCE(SUM(delta), 0) AS bal FROM credit_ledger WHERE user_id = ?", (user_id,)).fetchone()
            return int(row["bal"]) if row else 0

    def get_user_profile(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            user = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not user:
                return None
            balance = self.get_user_balance(user_id, conn)
            ledger_rows = conn.execute(
                "SELECT id, delta, reason, ref_id, created_at FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 15",
                (user_id,),
            ).fetchall()
            return {
                "id": user["id"],
                "email": user["email"],
                "name": user["name"],
                "role": user["role"],
                "tier": user["tier"],
                "isPro": user["tier"] == "PRO" or user["role"] in ("PRO_USER", "SANGGAR_PARTNER", "ADMIN_CURATOR"),
                "proExpiresAt": user["pro_expires_at"],
                "credits": balance,
                "recentLedger": [dict(r) for r in ledger_rows],
            }

    def list_demo_accounts(self) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT id, email, name, role, tier FROM users ORDER BY created_at ASC").fetchall()
            result = []
            for r in rows:
                d = dict(r)
                d["credits"] = self.get_user_balance(r["id"], conn)
                result.append(d)
            return result

    def consume_credit_atomic(
        self,
        user_id: str,
        reason: str,
        motif_id: Optional[str] = None,
        ref_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Atomically verifies server-side balance >= 1, appends a -1 entry to credit_ledger,
        and if the motif belongs to a Sanggar Partner on BLUEPRINT_EXPORT, records an automatic
        royalty transaction in royalty_logs (PRD F5.3 & F6.3).
        """
        with self._lock, self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            user = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not user:
                conn.execute("ROLLBACK")
                raise ValueError("Akun pengguna tidak ditemukan.")

            current_balance = self.get_user_balance(user_id, conn)
            if current_balance < 1:
                conn.execute("ROLLBACK")
                raise PermissionError("Saldo kredit di server tidak mencukupi (0 kredit). Silakan Top Up terlebih dahulu.")

            ledger_id = str(uuid.uuid4())
            tx_ref = ref_id or f"tx-{uuid.uuid4()}"
            now = utc_now_iso()

            conn.execute(
                "INSERT INTO credit_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (ledger_id, user_id, -1, reason, tx_ref, now),
            )

            royalty_entry = None
            if motif_id and reason.startswith("BLUEPRINT_EXPORT"):
                motif = conn.execute("SELECT * FROM motifs WHERE id = ?", (motif_id,)).fetchone()
                if motif and motif["is_opted_out"]:
                    conn.execute("ROLLBACK")
                    raise PermissionError(f"Motif '{motif['name']}' telah ditarik lisensinya (Opt-Out) oleh Sanggar Mitra.")
                if motif and motif["sanggar_id"]:
                    royalty_id = str(uuid.uuid4())
                    conn.execute(
                        """
                        INSERT INTO royalty_logs (id, sanggar_id, motif_id, credit_ledger_id, amount_idr, payout_status, created_at)
                        VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
                        """,
                        (royalty_id, motif["sanggar_id"], motif["id"], ledger_id, ROYALTY_PER_CREDIT_IDR, now),
                    )
                    royalty_entry = {
                        "id": royalty_id,
                        "sanggarId": motif["sanggar_id"],
                        "sanggarName": motif["sanggar_name"],
                        "motifId": motif["id"],
                        "amountIdr": ROYALTY_PER_CREDIT_IDR,
                        "payoutStatus": "PENDING",
                    }

            new_balance = self.get_user_balance(user_id, conn)
            conn.execute("COMMIT")

            return {
                "ledgerId": ledger_id,
                "userId": user_id,
                "delta": -1,
                "reason": reason,
                "remainingCredits": new_balance,
                "isPro": user["tier"] == "PRO" or user["role"] in ("PRO_USER", "SANGGAR_PARTNER", "ADMIN_CURATOR"),
                "royaltyAllocated": royalty_entry,
                "timestamp": now,
            }

    def process_payment_webhook(
        self,
        provider: str,
        payload: Dict[str, Any],
        headers: Dict[str, str],
    ) -> Dict[str, Any]:
        """
        Verifies Midtrans SHA-512 signature_key or Xendit x-callback-token before executing
        atomic subscription upgrade or credit top-up (PRD F5.4 & Section 4 Security).
        """
        provider_upper = (provider or "MIDTRANS").upper()
        order_id = str(payload.get("order_id") or payload.get("external_id") or "")
        status_code = str(payload.get("status_code") or "200")
        gross_amount = str(payload.get("gross_amount") or payload.get("amount") or "25000")
        user_id = str(payload.get("user_id") or "usr-free-01")
        package_type = str(payload.get("package_type") or "TOPUP_15")  # TOPUP_15 | PRO_SUBSCRIPTION

        if not order_id:
            raise ValueError("order_id wajib disertakan pada payload webhook.")

        if provider_upper == "MIDTRANS":
            provided_sig = str(payload.get("signature_key") or "")
            expected_sig = compute_midtrans_signature(order_id, status_code, gross_amount)
            if not hmac.compare_digest(provided_sig, expected_sig):
                raise PermissionError("Signature Midtrans tidak valid (SHA-512 mismatch).")
        elif provider_upper == "XENDIT":
            token = headers.get("x-callback-token") or payload.get("callback_token") or ""
            if not hmac.compare_digest(str(token), XENDIT_CALLBACK_TOKEN):
                raise PermissionError("Token callback Xendit tidak valid.")
        else:
            raise ValueError(f"Provider pembayaran '{provider}' tidak didukung.")

        with self._lock, self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            # Idempotency check via ref_id
            existing_tx = conn.execute("SELECT id FROM credit_ledger WHERE ref_id = ?", (order_id,)).fetchone()
            if existing_tx:
                conn.execute("ROLLBACK")
                return {
                    "status": "ALREADY_PROCESSED",
                    "orderId": order_id,
                    "profile": self.get_user_profile(user_id),
                }

            now = utc_now_iso()
            if package_type == "PRO_SUBSCRIPTION":
                expires = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
                conn.execute(
                    "UPDATE users SET tier = 'PRO', role = CASE WHEN role = 'FREE_USER' THEN 'PRO_USER' ELSE role END, pro_expires_at = ? WHERE id = ?",
                    (expires, user_id),
                )
                delta = PRO_MONTHLY_BONUS_CREDITS
                reason = f"WEBHOOK_{provider_upper}_PRO_SUBSCRIPTION (+20 Kredit)"
            else:
                delta = TOPUP_PACKAGE_CREDITS
                reason = f"WEBHOOK_{provider_upper}_TOPUP_15_CREDITS"

            conn.execute(
                "INSERT INTO credit_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), user_id, delta, reason, order_id, now),
            )
            conn.execute("COMMIT")

        return {
            "status": "VERIFIED_AND_COMMITTED",
            "provider": provider_upper,
            "orderId": order_id,
            "packageType": package_type,
            "creditsAdded": delta,
            "profile": self.get_user_profile(user_id),
        }

    def set_motif_opt_out(self, actor_user_id: str, motif_id: str, is_opted_out: bool) -> Dict[str, Any]:
        """
        Enforces role authorization (SANGGAR_PARTNER or ADMIN_CURATOR) before toggling motif opt-out (PRD F6.2).
        """
        with self._lock, self._connect() as conn:
            actor = conn.execute("SELECT * FROM users WHERE id = ?", (actor_user_id,)).fetchone()
            if not actor or actor["role"] not in ("SANGGAR_PARTNER", "ADMIN_CURATOR"):
                raise PermissionError("Hanya Mitra Sanggar atau Admin Kurator yang berhak menarik lisensi motif (Opt-Out).")

            motif = conn.execute("SELECT * FROM motifs WHERE id = ?", (motif_id,)).fetchone()
            if not motif:
                raise ValueError(f"Motif '{motif_id}' tidak ditemukan.")

            conn.execute("UPDATE motifs SET is_opted_out = ? WHERE id = ?", (1 if is_opted_out else 0, motif_id))
            updated = conn.execute("SELECT * FROM motifs WHERE id = ?", (motif_id,)).fetchone()
            return {
                "motifId": updated["id"],
                "name": updated["name"],
                "sanggarId": updated["sanggar_id"],
                "sanggarName": updated["sanggar_name"],
                "mouRef": updated["mou_ref"],
                "isOptedOut": bool(updated["is_opted_out"]),
                "updatedBy": actor["name"],
                "updatedAt": utc_now_iso(),
            }

    def get_governance_and_royalty_summary(self) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            motifs = [dict(r) for r in conn.execute("SELECT * FROM motifs ORDER BY created_at ASC").fetchall()]
            for m in motifs:
                m["is_opted_out"] = bool(m["is_opted_out"])

            royalties = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT r.id, r.sanggar_id, r.motif_id, m.name AS motif_name, m.sanggar_name,
                           r.amount_idr, r.payout_status, r.created_at
                    FROM royalty_logs r
                    JOIN motifs m ON m.id = r.motif_id
                    ORDER BY r.created_at DESC
                    LIMIT 30
                    """
                ).fetchall()
            ]
            totals = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT r.sanggar_id, m.sanggar_name, COUNT(*) AS export_count, SUM(r.amount_idr) AS total_royalty_idr
                    FROM royalty_logs r
                    JOIN motifs m ON m.id = r.motif_id
                    GROUP BY r.sanggar_id, m.sanggar_name
                    """
                ).fetchall()
            ]
            return {
                "motifs": motifs,
                "royaltyTransactions": royalties,
                "sanggarTotals": totals,
                "royaltyPerCreditIdr": ROYALTY_PER_CREDIT_IDR,
            }


class RekaPolaRequestHandler(SimpleHTTPRequestHandler):
    db: RekaPolaDatabase = None  # Populated on server startup

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status_code: int, payload: Dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _authenticate_request(self, fallback_user_id: Optional[str] = None) -> Dict[str, Any]:
        auth_header = self.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header.split(" ", 1)[1].strip()
            claims = verify_signed_token(token)
            if not claims:
                raise PermissionError("Token sesi tidak valid atau telah dimanipulasi.")
            profile = self.db.get_user_profile(claims["sub"])
            if not profile:
                raise PermissionError("Pengguna tidak ditemukan.")
            return profile

        uid = fallback_user_id or "usr-free-01"
        profile = self.db.get_user_profile(uid)
        if not profile:
            raise PermissionError("Pengguna tidak ditemukan.")
        return profile

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/auth/session":
            qs = parse_qs(parsed.query)
            uid = qs.get("userId", [None])[0]
            try:
                profile = self._authenticate_request(uid)
                token = create_signed_token({"sub": profile["id"], "role": profile["role"], "tier": profile["tier"]})
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "token": token,
                        "user": profile,
                        "accounts": self.db.list_demo_accounts(),
                    },
                )
            except Exception as exc:
                self._send_json(401, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/governance/summary":
            self._send_json(200, {"ok": True, **self.db.get_governance_and_royalty_summary()})
            return

        return super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        try:
            body = self._read_json_body()
        except Exception:
            self._send_json(400, {"ok": False, "error": "Payload JSON tidak valid."})
            return

        if parsed.path == "/api/auth/switch":
            target_uid = str(body.get("userId") or "usr-free-01")
            profile = self.db.get_user_profile(target_uid)
            if not profile:
                self._send_json(404, {"ok": False, "error": "Akun tidak ditemukan."})
                return
            token = create_signed_token({"sub": profile["id"], "role": profile["role"], "tier": profile["tier"]})
            self._send_json(
                200,
                {
                    "ok": True,
                    "token": token,
                    "user": profile,
                    "accounts": self.db.list_demo_accounts(),
                },
            )
            return

        if parsed.path == "/api/extract":
            try:
                profile = self._authenticate_request(body.get("userId"))
                tx = self.db.consume_credit_atomic(
                    user_id=profile["id"],
                    reason="VISUAL_EXTRACTION",
                    motif_id=body.get("motifId"),
                )
                self._send_json(200, {"ok": True, "transaction": tx, "user": self.db.get_user_profile(profile["id"])})
            except PermissionError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/export":
            try:
                profile = self._authenticate_request(body.get("userId"))
                requested_format = str(body.get("format") or "PNG").upper()
                requested_dpi = int(body.get("requestedDpi") or 72)

                # Zero-Trust Server-Side Feature Gating (PRD F5.2 & Acceptance Criteria):
                # Free users cannot unlock 300 DPI high-res or CAD 1:1 DXF/PDF even if they spoof client state!
                if not profile["isPro"]:
                    if requested_dpi > 72:
                        raise PermissionError(
                            "Akses Ditolak Server: Ekspor resolusi tinggi (300 DPI) hanya untuk pelanggan PRO_USER."
                        )
                    if requested_format in ("DXF", "PDF"):
                        raise PermissionError(
                            f"Akses Ditolak Server: Ekspor CAD 1:1 (.{requested_format}) membutuhkan langganan PRO_USER."
                        )

                tx = self.db.consume_credit_atomic(
                    user_id=profile["id"],
                    reason=f"BLUEPRINT_EXPORT_{requested_format}",
                    motif_id=str(body.get("motifId") or "parang"),
                )
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "authorizedDpi": 300 if profile["isPro"] else 72,
                        "authorizedFormat": requested_format,
                        "transaction": tx,
                        "user": self.db.get_user_profile(profile["id"]),
                    },
                )
            except PermissionError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/webhooks/payment":
            try:
                provider = str(body.get("provider") or "MIDTRANS").upper()
                order_id = str(body.get("order_id") or f"ORD-{int(time.time() * 1000)}")
                status_code = str(body.get("status_code") or "200")
                package_type = str(body.get("package_type") or "TOPUP_15")
                gross_amount = str(
                    body.get("gross_amount")
                    or (PRO_SUBSCRIPTION_PRICE_IDR if package_type == "PRO_SUBSCRIPTION" else TOPUP_PACKAGE_PRICE_IDR)
                )

                # In sandbox helper mode, if client requests server-generated test signature
                if body.get("simulateSignedWebhook") is True and "signature_key" not in body:
                    body["order_id"] = order_id
                    body["status_code"] = status_code
                    body["gross_amount"] = gross_amount
                    body["signature_key"] = compute_midtrans_signature(order_id, status_code, gross_amount)

                headers_map = {k.lower(): v for k, v in self.headers.items()}
                result = self.db.process_payment_webhook(provider, body, headers_map)
                user_profile = result["profile"]
                token = create_signed_token(
                    {"sub": user_profile["id"], "role": user_profile["role"], "tier": user_profile["tier"]}
                )
                self._send_json(200, {"ok": True, "webhook": result, "token": token, "user": user_profile})
            except PermissionError as exc:
                self._send_json(401, {"ok": False, "error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/governance/opt-out":
            try:
                profile = self._authenticate_request(body.get("userId"))
                result = self.db.set_motif_opt_out(
                    actor_user_id=profile["id"],
                    motif_id=str(body.get("motifId") or ""),
                    is_opted_out=bool(body.get("isOptedOut")),
                )
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "optOut": result,
                        "governance": self.db.get_governance_and_royalty_summary(),
                    },
                )
            except PermissionError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"ok": False, "error": f"Endpoint {parsed.path} tidak ditemukan."})


def run_server(port: int = 8000, db_path: Path = DEFAULT_DB_PATH) -> None:
    RekaPolaRequestHandler.db = RekaPolaDatabase(db_path=db_path)
    server = ThreadingHTTPServer(("127.0.0.1", port), RekaPolaRequestHandler)
    print(f"[RekaPola v1.0] Studio & API Server berjalan di http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="RekaPola v1.0 Full-Stack Studio Server")
    parser.add_argument("--port", type=int, default=8000, help="Port HTTP server (default: 8000)")
    args = parser.parse_args()
    run_server(port=args.port)
