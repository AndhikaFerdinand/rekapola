/**
 * RekaPola v1.0 - Client Service for Auth, Server-Side Credit Ledger, Payment Webhook, & Cultural Governance
 * Connects to Python/Next API server with automatic offline fallback for pure static file:// or Vercel preview.
 */

import { APP_CONFIG } from '../../config/constants.js';

export class AuthLedgerClient {
  constructor(pakemEngine) {
    this.pakemEngine = pakemEngine;
    this.token = null;
    this.serverOnline = false;
    this.currentUser = {
      id: 'usr-free-01',
      email: 'desainer@rekapola.id',
      name: 'Ayu Lestari (Desainer Modest Wear)',
      role: 'FREE_USER',
      tier: 'FREE',
      isPro: false,
      credits: APP_CONFIG.PRICING.FREE_INITIAL_CREDITS,
      recentLedger: [
        {
          id: 'init-trial',
          delta: APP_CONFIG.PRICING.FREE_INITIAL_CREDITS,
          reason: 'INITIAL_TRIAL_3_CREDITS',
          ref_id: 'seed-usr-free-01',
          created_at: new Date().toISOString()
        }
      ]
    };

    this.accounts = [
      { id: 'usr-free-01', name: 'Ayu Lestari (FREE_USER)', role: 'FREE_USER', tier: 'FREE', credits: 3 },
      { id: 'usr-pro-01', name: 'Bagas Prakoso (PRO_USER)', role: 'PRO_USER', tier: 'PRO', credits: 20 },
      { id: 'usr-sanggar-01', name: 'Maestro Tenun Tuan Kentang (SANGGAR_PARTNER)', role: 'SANGGAR_PARTNER', tier: 'PRO', credits: 20 },
      { id: 'usr-admin-01', name: 'Dewan Kurator Wastra (ADMIN_CURATOR)', role: 'ADMIN_CURATOR', tier: 'PRO', credits: 20 }
    ];

    this.royaltyLogs = [];
  }

  async initSession() {
    try {
      const res = await fetch('/api/auth/session', { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        if (data.ok) {
          this.serverOnline = true;
          this.token = data.token;
          this.currentUser = data.user;
          this.accounts = data.accounts || this.accounts;
          await this.syncGovernanceSummary();
          return this.currentUser;
        }
      }
    } catch (_) {
      this.serverOnline = false;
    }
    return this.currentUser;
  }

  getHeaders() {
    const h = { 'Content-Type': 'application/json' };
    if (this.token) h['Authorization'] = `Bearer ${this.token}`;
    return h;
  }

  async switchAccount(userId) {
    if (this.serverOnline) {
      const res = await fetch('/api/auth/switch', {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal mengganti akun.');
      this.token = data.token;
      this.currentUser = data.user;
      this.accounts = data.accounts || this.accounts;
      return this.currentUser;
    }

    // Fallback when opened via static file://
    const found = this.accounts.find(a => a.id === userId) || this.accounts[0];
    this.currentUser = {
      ...found,
      email: `${found.id}@rekapola.id`,
      isPro: found.tier === 'PRO' || ['PRO_USER', 'SANGGAR_PARTNER', 'ADMIN_CURATOR'].includes(found.role),
      recentLedger: this.currentUser.recentLedger
    };
    return this.currentUser;
  }

  async consumeCreditForExtraction(motifId) {
    if (this.serverOnline) {
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ userId: this.currentUser.id, motifId })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Saldo kredit tidak mencukupi.');
      }
      this.currentUser = data.user;
      return data.transaction;
    }

    if (this.currentUser.credits < 1) {
      throw new Error('Saldo kredit habis (0 kredit). Silakan Top Up terlebih dahulu.');
    }
    this.currentUser.credits -= 1;
    const entry = {
      id: `tx-${Date.now()}`,
      delta: -1,
      reason: 'VISUAL_EXTRACTION',
      ref_id: `ext-${Date.now()}`,
      created_at: new Date().toISOString()
    };
    this.currentUser.recentLedger.unshift(entry);
    return entry;
  }

  async authorizeAndConsumeExport({ motifId, format = 'PNG', requestedDpi = 72 }) {
    if (this.serverOnline) {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          userId: this.currentUser.id,
          motifId,
          format,
          requestedDpi
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Otorisasi ekspor ditolak oleh server.');
      }
      this.currentUser = data.user;
      await this.syncGovernanceSummary();
      return data;
    }

    // Fallback enforcement
    if (!this.currentUser.isPro) {
      if (requestedDpi > 72) {
        throw new Error('Ekspor resolusi tinggi (300 DPI) khusus untuk pelanggan Pro.');
      }
      if (['DXF', 'PDF'].includes(format)) {
        throw new Error(`Ekspor CAD 1:1 (.${format}) membutuhkan langganan Pro.`);
      }
    }
    if (this.currentUser.credits < 1) {
      throw new Error('Saldo kredit habis (0 kredit). Silakan Top Up terlebih dahulu.');
    }

    this.currentUser.credits -= 1;
    const motif = this.pakemEngine.getMotifById(motifId);
    let royaltyAllocated = null;
    if (motif && motif.sanggarId) {
      royaltyAllocated = {
        id: `roy-${Date.now()}`,
        sanggarId: motif.sanggarId,
        sanggarName: motif.sanggarName,
        motifId: motif.id,
        motifName: motif.name,
        amountIdr: APP_CONFIG.PRICING.ROYALTY_PER_CREDIT_IDR,
        payoutStatus: 'PENDING',
        createdAt: new Date().toISOString()
      };
      this.royaltyLogs.unshift(royaltyAllocated);
    }

    return {
      ok: true,
      authorizedDpi: this.currentUser.isPro ? 300 : 72,
      authorizedFormat: format,
      transaction: {
        delta: -1,
        remainingCredits: this.currentUser.credits,
        royaltyAllocated
      }
    };
  }

  async triggerVerifiedPaymentWebhook({ provider = 'MIDTRANS', packageType = 'TOPUP_15' }) {
    const orderId = `RKPL-${provider}-${Date.now()}`;
    const grossAmount =
      packageType === 'PRO_SUBSCRIPTION'
        ? String(APP_CONFIG.PRICING.PRO_MONTHLY_IDR)
        : String(APP_CONFIG.PRICING.TOPUP_PACKAGE_IDR);

    if (this.serverOnline) {
      const res = await fetch('/api/webhooks/payment', {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          provider,
          user_id: this.currentUser.id,
          order_id: orderId,
          status_code: '200',
          gross_amount: grossAmount,
          package_type: packageType,
          simulateSignedWebhook: true
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Verifikasi webhook pembayaran gagal.');
      }
      this.token = data.token;
      this.currentUser = data.user;
      return data.webhook;
    }

    // Fallback offline simulation
    const added =
      packageType === 'PRO_SUBSCRIPTION'
        ? APP_CONFIG.PRICING.PRO_MONTHLY_CREDITS
        : APP_CONFIG.PRICING.TOPUP_PACKAGE_CREDITS;
    this.currentUser.credits += added;
    if (packageType === 'PRO_SUBSCRIPTION') {
      this.currentUser.tier = 'PRO';
      this.currentUser.role = 'PRO_USER';
      this.currentUser.isPro = true;
    }
    this.currentUser.recentLedger.unshift({
      id: orderId,
      delta: added,
      reason: `WEBHOOK_${provider}_${packageType}`,
      ref_id: orderId,
      created_at: new Date().toISOString()
    });
    return {
      status: 'VERIFIED_AND_COMMITTED',
      provider,
      orderId,
      packageType,
      creditsAdded: added
    };
  }

  async syncGovernanceSummary() {
    if (this.serverOnline) {
      const res = await fetch('/api/governance/summary');
      if (res.ok) {
        const data = await res.json();
        if (data.ok) {
          this.royaltyLogs = data.royaltyTransactions || [];
          (data.motifs || []).forEach(m => {
            this.pakemEngine.setMotifOptOut(m.id, Boolean(m.is_opted_out));
          });
          return data;
        }
      }
    }
    return {
      motifs: this.pakemEngine.getAllMotifsForGovernance(),
      royaltyTransactions: this.royaltyLogs
    };
  }

  async toggleMotifOptOut(motifId, isOptedOut) {
    if (this.serverOnline) {
      const res = await fetch('/api/governance/opt-out', {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          userId: this.currentUser.id,
          motifId,
          isOptedOut
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal memperbarui status lisensi Opt-Out.');
      }
      this.pakemEngine.setMotifOptOut(motifId, isOptedOut);
      return data.optOut;
    }

    if (!['SANGGAR_PARTNER', 'ADMIN_CURATOR'].includes(this.currentUser.role)) {
      throw new Error('Hanya role SANGGAR_PARTNER atau ADMIN_CURATOR yang dapat menarik lisensi motif (Opt-Out).');
    }
    return this.pakemEngine.setMotifOptOut(motifId, isOptedOut);
  }
}
