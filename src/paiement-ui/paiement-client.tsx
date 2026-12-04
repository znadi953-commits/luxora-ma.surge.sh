"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { refreshMe } from "@/app-shell/session-store";
import type { ActivationResult } from "@/billing/activate";
import { ENTERPRISE_PLANS, computeOrder, type EnterprisePlan } from "@/billing/enterprise-plans";

type GatewayConfigResponse = {
  active: "none" | "stripe" | "cmi" | "both" | "lemonsqueezy" | "paddle";
  gateways: {
    stripe: { ready: boolean; liveMode: boolean; currency: "mad" | "eur" | "usd"; publishableKey: string | null; webhookConfigured: boolean };
    cmi: { ready: boolean; liveMode: boolean; gatewayUrl: string };
  };
  enterprisePlans: (EnterprisePlan & { ready: boolean })[];
  me: { id: string; email: string; name: string; tokens: number; plan: string; planStatus: string | null; planRenewsAt: string | null; role: "user" | "admin" } | null;
  isAdmin: boolean;
};

type AdminBillingPayload = {
  billing: {
    active: "none" | "stripe" | "cmi" | "both" | "lemonsqueezy" | "paddle";
    stripe: { secretKey: string; publishableKey: string; webhookSecret: string; currency: "mad" | "eur" | "usd"; liveMode: boolean; hasSecretKey: boolean; hasWebhookSecret: boolean; isLiveKey: boolean };
    cmi: { merchantId: string; storeKey: string; gatewayUrl: string; shopUrl: string; liveMode: boolean; hasMerchantId: boolean; hasStoreKey: boolean };
  };
  webhooks: {
    stripe: string;
    cmiCallback: string;
    cmiReturnOk: string;
    cmiReturnFail: string;
  };
  recentPayments: {
    id: string;
    email: string | null;
    provider: string;
    kind: string;
    product: string | null;
    amount_cents: number | null;
    currency: string | null;
    tokens: string;
    status: string;
    created_at: string;
  }[];
};

function submitCmiPostForm(gatewayUrl: string, fields: Record<string, string>) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = gatewayUrl;
  form.style.display = "none";
  for (const [key, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

function openPrintableDocument(opts: {
  kind: "FACTURE ACQUITTÉE" | "DEVIS / FACTURE PROFORMA";
  docNumber: string;
  clientName: string;
  clientEmail: string;
  planName: string;
  months: number;
  tokens: number;
  htMad: number;
  tvaMad: number;
  ttcMad: number;
  providerLabel: string;
  paid: boolean;
}) {
  const win = window.open("", "_blank", "width=860,height=920");
  if (!win) return;
  const dateStr = new Date().toLocaleDateString("fr-MA", { day: "2-digit", month: "long", year: "numeric" });
  win.document.write(`<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${opts.docNumber} — Luxora Studio / ChatAgent</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; max-width: 760px; margin: 36px auto; padding: 0 24px; line-height: 1.6; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 18px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 800; background: ${opts.paid ? "#dcfce7" : "#fef3c7"}; color: ${opts.paid ? "#166534" : "#92400e"}; }
    table { width: 100%; border-collapse: collapse; margin-top: 26px; }
    th, td { padding: 12px; border-bottom: 1px solid #e5e7eb; text-align: left; }
    th { background: #f9fafb; font-size: 13px; text-transform: uppercase; color: #4b5563; }
    .totals { margin-top: 22px; margin-left: auto; width: 320px; }
    .totals div { display: flex; justify-content: space-between; padding: 6px 0; }
    .totals .grand { border-top: 2px solid #111827; font-weight: 800; font-size: 18px; padding-top: 10px; margin-top: 6px; }
    .foot { margin-top: 44px; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 14px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:18px;text-align:right">
    <button onclick="window.print()" style="padding:10px 18px;border-radius:8px;border:none;background:#111827;color:#fff;font-weight:700;cursor:pointer">🖨️ Imprimer / Enregistrer en PDF</button>
  </div>
  <div class="top">
    <div>
      <h1 style="margin:0;font-size:24px">LUXORA STUDIO · ChatAgent</h1>
      <p style="margin:4px 0 0;color:#4b5563;font-size:14px">Plateforme SaaS IA Multi-Agents · Casablanca, Maroc</p>
    </div>
    <div style="text-align:right">
      <span class="badge">${opts.kind}</span>
      <p style="margin:8px 0 0;font-weight:700">${opts.docNumber}</p>
      <p style="margin:2px 0 0;font-size:13px;color:#4b5563">Date : ${dateStr}</p>
    </div>
  </div>
  <div style="margin-top:22px;padding:16px;background:#f9fafb;border-radius:10px">
    <div style="font-size:12px;text-transform:uppercase;color:#6b7280;font-weight:700">Facturé à (Entreprise / Client)</div>
    <div style="font-weight:700;font-size:16px;margin-top:4px">${opts.clientName || "Client Entreprise"}</div>
    <div style="color:#374151;font-size:14px">${opts.clientEmail}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Désignation</th>
        <th>Durée</th>
        <th>Jetons IA inclus</th>
        <th style="text-align:right">Montant TTC</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>${opts.planName}</strong><br/><span style="font-size:13px;color:#6b7280">Activation automatique du compte & agents d'entreprise</span></td>
        <td>${opts.months} mois</td>
        <td>${opts.tokens.toLocaleString("fr-MA")}</td>
        <td style="text-align:right;font-weight:700">${opts.ttcMad.toFixed(2)} MAD</td>
      </tr>
    </tbody>
  </table>
  <div class="totals">
    <div><span>Total HT :</span><span>${opts.htMad.toFixed(2)} MAD</span></div>
    <div><span>TVA Maroc (20 %) :</span><span>${opts.tvaMad.toFixed(2)} MAD</span></div>
    <div class="grand"><span>Total TTC :</span><span>${opts.ttcMad.toFixed(2)} MAD</span></div>
  </div>
  <div class="foot">
    Mode de règlement : <strong>${opts.providerLabel}</strong> · Statut : <strong>${opts.paid ? "Payé & Compte activé automatiquement" : "Proforma valable 30 jours"}</strong>.<br/>
    Conformité Loi 09-08 (CNDP Maroc) & AI Act Art. 50.
  </div>
</body>
</html>`);
  win.document.close();
}

export function PaiementClient() {
  const [cfg, setCfg] = useState<GatewayConfigResponse | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("atelier");
  const [months, setMonths] = useState<number>(1);
  const [companyName, setCompanyName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [busyProvider, setBusyProvider] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [statusBanner, setStatusBanner] = useState<{ kind: "ok" | "warn" | "err"; text: string } | null>(null);
  const [activation, setActivation] = useState<ActivationResult | null>(null);

  /* Admin Vault State */
  const [adminData, setAdminData] = useState<AdminBillingPayload | null>(null);
  const [stripeSecretInput, setStripeSecretInput] = useState("");
  const [stripePubInput, setStripePubInput] = useState("");
  const [stripeWhInput, setStripeWhInput] = useState("");
  const [stripeCurrency, setStripeCurrency] = useState<"mad" | "eur" | "usd">("mad");
  const [cmiMerchantInput, setCmiMerchantInput] = useState("");
  const [cmiStoreInput, setCmiStoreInput] = useState("");
  const [cmiLiveMode, setCmiLiveMode] = useState(true);
  const [activeMode, setActiveMode] = useState<"both" | "stripe" | "cmi" | "none">("both");
  const [adminBusy, setAdminBusy] = useState("");
  const [adminMsg, setAdminMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadConfig = useCallback(async () => {
    const res = await fetch("/api/billing/config", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as GatewayConfigResponse;
    setCfg(data);
    if (data.me) {
      setEmail((prev) => prev || data.me?.email || "");
      setCompanyName((prev) => prev || data.me?.name || "");
    }
    if (data.isAdmin) {
      const adm = await fetch("/api/admin/billing", { cache: "no-store" }).catch(() => null);
      if (adm?.ok) {
        const admJson = (await adm.json()) as AdminBillingPayload;
        setAdminData(admJson);
        setStripePubInput(admJson.billing.stripe.publishableKey || "");
        setStripeCurrency(admJson.billing.stripe.currency || "mad");
        setCmiMerchantInput(admJson.billing.cmi.merchantId || "");
        setCmiLiveMode(admJson.billing.cmi.liveMode);
        if (admJson.billing.active === "both" || admJson.billing.active === "stripe" || admJson.billing.active === "cmi" || admJson.billing.active === "none") {
          setActiveMode(admJson.billing.active);
        }
      }
    }
  }, []);

  useEffect(() => {
    void loadConfig();
    const params = new URLSearchParams(window.location.search);
    const planParam = params.get("plan") || params.get("item");
    if (planParam && ENTERPRISE_PLANS.some((p) => p.id === planParam)) {
      setSelectedPlanId(planParam);
    }
    const monthsParam = Number(params.get("months") || 0);
    if ([1, 3, 6, 12].includes(monthsParam)) setMonths(monthsParam);

    const provider = params.get("provider");
    const sessionId = params.get("session_id");
    const status = params.get("status");

    if (provider === "stripe" && sessionId) {
      setStatusBanner({ kind: "warn", text: "Vérification sécurisée de votre transaction Stripe et activation automatique du compte…" });
      fetch(`/api/billing/verify?provider=stripe&session_id=${encodeURIComponent(sessionId)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((res: { ok?: boolean; activation?: ActivationResult; error?: string }) => {
          if (res.ok && res.activation) {
            setActivation(res.activation);
            setStatusBanner({
              kind: "ok",
              text: `Paiement confirmé ! Votre compte (${res.activation.email}) est passé automatiquement au plan ${res.activation.plan.toUpperCase()} avec +${res.activation.invoice.tokensCredited.toLocaleString("fr-MA")} jetons.`,
            });
            void refreshMe(true);
            void loadConfig();
          } else {
            setStatusBanner({ kind: "err", text: res.error || "Impossible de confirmer la session Stripe." });
          }
        })
        .catch(() => setStatusBanner({ kind: "err", text: "Erreur réseau lors de la vérification du paiement." }));
    } else if (provider === "cmi" && status === "success") {
      const inv = params.get("invoice") || "CMI-OK";
      const plan = (params.get("plan") || "atelier").toUpperCase();
      const tok = Number(params.get("tokens") || 200000).toLocaleString("fr-MA");
      setStatusBanner({
        kind: "ok",
        text: `Paiement CMI Maroc 3D Secure approuvé (Facture ${inv}) ! Plan ${plan} activé automatiquement (+${tok} jetons).`,
      });
      void refreshMe(true);
    } else if (status === "failed" || status === "cancelled") {
      const reason = params.get("reason");
      setStatusBanner({
        kind: "warn",
        text: status === "cancelled" ? "Paiement annulé — aucun montant n'a été débité." : `Transaction non aboutie${reason ? ` : ${reason}` : "."}`,
      });
    }
  }, [loadConfig]);

  const plans = cfg?.enterprisePlans ?? ENTERPRISE_PLANS;
  const computed = useMemo(() => computeOrder(selectedPlanId, months) ?? computeOrder("atelier", 1)!, [selectedPlanId, months]);

  const startCheckout = async (provider: "cmi" | "stripe") => {
    setError("");
    setBusyProvider(provider);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item: selectedPlanId,
          months,
          provider,
          email: email.trim(),
          companyName: companyName.trim(),
          ...(cfg?.me ? {} : { password }),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        provider?: string;
        url?: string;
        gatewayUrl?: string;
        fields?: Record<string, string>;
      };
      if (!res.ok) throw new Error(data.error || `Échec d'initialisation (${res.status})`);
      if (data.provider === "stripe" && data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.provider === "cmi" && data.gatewayUrl && data.fields) {
        submitCmiPostForm(data.gatewayUrl, data.fields);
        return;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyProvider("");
    }
  };

  const runAdminAction = async (label: string, payload: Record<string, unknown>, successText: string) => {
    setAdminBusy(label);
    setAdminMsg(null);
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        billing?: AdminBillingPayload["billing"];
        stripeAccount?: { businessName: string; country: string; livemode: boolean };
        cmiTest?: { sampleHash: string; gatewayReady: boolean };
        activation?: ActivationResult;
      };
      if (!res.ok) throw new Error(data.error || `Erreur (${res.status})`);
      if (data.billing && adminData) {
        setAdminData({ ...adminData, billing: data.billing });
      }
      if (data.stripeAccount) {
        setAdminMsg({
          ok: true,
          text: `Connexion Stripe vérifiée : ${data.stripeAccount.businessName} (${data.stripeAccount.country}) · Mode ${data.stripeAccount.livemode ? "LIVE 🟢" : "TEST 🟡"}`,
        });
      } else if (data.cmiTest) {
        setAdminMsg({
          ok: true,
          text: `Signature CMI SHA-512 (ver3) valide : ${data.cmiTest.sampleHash.slice(0, 28)}…`,
        });
      } else if (data.activation) {
        setActivation(data.activation);
        setAdminMsg({
          ok: true,
          text: `Simulation réussie : compte ${data.activation.email} activé sur ${data.activation.plan.toUpperCase()} (+${data.activation.invoice.tokensCredited.toLocaleString("fr-MA")} jetons · Facture ${data.activation.invoice.invoiceNumber}).`,
        });
        void refreshMe(true);
      } else {
        setAdminMsg({ ok: true, text: successText });
      }
      setStripeSecretInput("");
      setStripeWhInput("");
      setCmiStoreInput("");
      await loadConfig();
    } catch (e) {
      setAdminMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setAdminBusy("");
    }
  };

  const saveAdminVault = () =>
    runAdminAction(
      "save",
      {
        action: "save",
        billing: {
          active: activeMode,
          stripe: {
            secretKey: stripeSecretInput,
            publishableKey: stripePubInput,
            webhookSecret: stripeWhInput,
            currency: stripeCurrency,
            liveMode: stripeSecretInput ? stripeSecretInput.startsWith("sk_live_") : adminData?.billing.stripe.liveMode ?? true,
          },
          cmi: {
            merchantId: cmiMerchantInput,
            storeKey: cmiStoreInput,
            liveMode: cmiLiveMode,
          },
          lemonsqueezy: {},
          paddle: {},
        },
      },
      "Clés de paiement chiffrées (AES-256-GCM) et activées immédiatement !",
    );

  const stripeReady = Boolean(cfg?.gateways.stripe.ready);
  const cmiReady = Boolean(cfg?.gateways.cmi.ready);

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 18px 80px", color: "#eef1f6", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      {/* Top navigation */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 22 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 14 }}>
          <Link href="/" style={{ color: "#8ab4ff", textDecoration: "none", fontWeight: 600 }}>← Luxora Studio</Link>
          <span style={{ color: "#475569" }}>·</span>
          <Link href="/plans" style={{ color: "#94a3b8", textDecoration: "none" }}>Plans & Services</Link>
          <span style={{ color: "#475569" }}>·</span>
          <Link href="/chat" style={{ color: "#94a3b8", textDecoration: "none" }}>Ouvrir ChatAgent</Link>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: cmiReady ? "rgba(16,185,129,0.16)" : "rgba(245,158,11,0.14)", color: cmiReady ? "#34d399" : "#fbbf24", border: "1px solid rgba(255,255,255,0.08)" }}>
            🇲🇦 CMI Maroc 3D Secure : {cmiReady ? (cfg?.gateways.cmi.liveMode ? "Actif (Live)" : "Actif (Test)") : "Prêt pour clés CMI"}
          </span>
          <span style={{ padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: stripeReady ? "rgba(16,185,129,0.16)" : "rgba(245,158,11,0.14)", color: stripeReady ? "#34d399" : "#fbbf24", border: "1px solid rgba(255,255,255,0.08)" }}>
            💳 Stripe Direct : {stripeReady ? (cfg?.gateways.stripe.liveMode ? "Actif (LIVE)" : "Actif (TEST)") : "Prêt pour clé sk_live_…"}
          </span>
          <span style={{ padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: "rgba(59,130,246,0.16)", color: "#93c5fd", border: "1px solid rgba(59,130,246,0.3)" }}>
            ⚡ Activation Compte 100% Automatique
          </span>
        </div>
      </div>

      {/* Hero */}
      <header style={{ background: "linear-gradient(135deg, #111827 0%, #0f172a 60%, #1e1b4b 100%)", border: "1px solid #263147", borderRadius: 22, padding: "28px 26px", marginBottom: 26 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: "#ffd166", letterSpacing: 0.6, textTransform: "uppercase" }}>
          الأداء المباشر وتفعيل الحساب أوتوماتيكياً · Paiement Entreprise & Activation Instantanée
        </div>
        <h1 style={{ fontSize: "clamp(26px, 4vw, 36px)", margin: "8px 0 10px", lineHeight: 1.2 }}>
          Abonnez votre entreprise &amp; activez votre compte sans aucune attente
        </h1>
        <p style={{ margin: 0, color: "#94a3b8", maxWidth: 820, lineHeight: 1.7, fontSize: 15 }}>
          Réglez par <strong style={{ color: "#f8fafc" }}>Carte Bancaire Marocaine (CMI 3D Secure)</strong> ou <strong style={{ color: "#f8fafc" }}>Carte Internationale / Apple Pay (Stripe)</strong>.
          Dès validation bancaire, le serveur crédite vos jetons, active votre offre <code style={{ color: "#ffd166" }}>ChatAgent</code> et génère votre facture TTC automatiquement — 24h/24, zéro intervention manuelle.
        </p>
      </header>

      {/* Status / Activation Banner */}
      {statusBanner ? (
        <div
          style={{
            marginBottom: 22,
            padding: "16px 20px",
            borderRadius: 16,
            border: `1px solid ${statusBanner.kind === "ok" ? "#10b981" : statusBanner.kind === "warn" ? "#f59e0b" : "#ef4444"}`,
            background: statusBanner.kind === "ok" ? "rgba(16,185,129,0.12)" : statusBanner.kind === "warn" ? "rgba(245,158,11,0.12)" : "rgba(239,68,68,0.12)",
            color: "#f8fafc",
            fontWeight: 600,
          }}
        >
          {statusBanner.text}
        </div>
      ) : null}

      {/* Instant Receipt Card upon Activation */}
      {activation ? (
        <section style={{ marginBottom: 28, padding: 24, borderRadius: 20, border: "1px solid #10b981", background: "linear-gradient(180deg, rgba(6,78,59,0.35), rgba(15,23,42,0.95))" }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 14 }}>
            <div>
              <span style={{ background: "#10b981", color: "#052e16", fontWeight: 800, fontSize: 12, padding: "4px 10px", borderRadius: 999 }}>
                ✅ COMPTE ACTIVÉ AUTOMATIQUEMENT
              </span>
              <h2 style={{ margin: "10px 0 4px", fontSize: 22 }}>
                Facture {activation.invoice.invoiceNumber} · Plan {activation.plan.toUpperCase()} Actif
              </h2>
              <p style={{ margin: 0, color: "#cbd5e1", fontSize: 14 }}>
                Compte : <strong>{activation.email}</strong> · Nouveau solde : <strong>{activation.tokensBalance.toLocaleString("fr-MA")} jetons</strong>
                {activation.renewsAt ? ` · Valable jusqu'au ${new Date(activation.renewsAt).toLocaleDateString("fr-MA")}` : ""}
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button
                type="button"
                onClick={() =>
                  openPrintableDocument({
                    kind: "FACTURE ACQUITTÉE",
                    docNumber: activation.invoice.invoiceNumber,
                    clientName: activation.invoice.clientName,
                    clientEmail: activation.invoice.clientEmail,
                    planName: `Abonnement Zin ${activation.plan.toUpperCase()}`,
                    months: activation.invoice.months,
                    tokens: activation.invoice.tokensCredited,
                    htMad: activation.invoice.htMad,
                    tvaMad: activation.invoice.tvaMad,
                    ttcMad: activation.invoice.ttcMad,
                    providerLabel: activation.invoice.provider.toUpperCase(),
                    paid: true,
                  })
                }
                style={{ padding: "11px 18px", borderRadius: 12, border: "1px solid #34d399", background: "transparent", color: "#6ee7b7", fontWeight: 700, cursor: "pointer" }}
              >
                🖨️ Facture TTC (PDF)
              </button>
              <Link
                href="/chat"
                style={{ padding: "11px 20px", borderRadius: 12, background: "#10b981", color: "#042f2e", fontWeight: 800, textDecoration: "none" }}
              >
                🚀 Accéder à ChatAgent →
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Duration selector */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 14, marginBottom: 18 }}>
        <h2 style={{ margin: 0, fontSize: 21 }}>1. Choisissez votre formule entreprise</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", background: "#111827", padding: 6, borderRadius: 14, border: "1px solid #1f2937" }}>
          {[
            { m: 1, label: "Mensuel (1 mois)" },
            { m: 3, label: "3 mois (−5 %)" },
            { m: 6, label: "6 mois (−10 %)" },
            { m: 12, label: "Annuel (−15 %)" },
          ].map((d) => (
            <button
              key={d.m}
              type="button"
              onClick={() => setMonths(d.m)}
              style={{
                padding: "8px 14px",
                borderRadius: 10,
                border: "none",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 13,
                background: months === d.m ? "#ffd166" : "transparent",
                color: months === d.m ? "#111827" : "#cbd5e1",
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Plans Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(255px, 1fr))", gap: 16, marginBottom: 30 }}>
        {plans.map((plan) => {
          const active = selectedPlanId === plan.id;
          const isCurrentUserPlan = cfg?.me?.plan === plan.id && cfg?.me?.planStatus === "active";
          return (
            <article
              key={plan.id}
              onClick={() => setSelectedPlanId(plan.id)}
              style={{
                cursor: "pointer",
                borderRadius: 18,
                padding: 22,
                background: active ? "linear-gradient(180deg, #172036 0%, #111827 100%)" : "#11151f",
                border: active ? "2px solid #ffd166" : "1px solid #242c3d",
                position: "relative",
                transition: "transform 0.15s ease",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: plan.popular ? "#ffd166" : "#93c5fd" }}>{plan.badge}</span>
                {isCurrentUserPlan ? (
                  <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 999, background: "rgba(16,185,129,0.2)", color: "#34d399" }}>Votre plan actif</span>
                ) : plan.popular ? (
                  <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 999, background: "#ffd166", color: "#111827" }}>RECOMMANDÉ</span>
                ) : null}
              </div>
              <h3 style={{ margin: "0 0 6px", fontSize: 21 }}>{plan.name}</h3>
              <div style={{ fontSize: 30, fontWeight: 800, color: "#f8fafc" }}>
                {plan.monthlyMad} <span style={{ fontSize: 15, fontWeight: 600, color: "#94a3b8" }}>MAD / mois</span>
              </div>
              <div style={{ fontSize: 13, color: "#94a3b8", marginBottom: 10 }}>
                ≈ {plan.monthlyEur} € · ${plan.monthlyUsd} USD · <strong style={{ color: "#e2e8f0" }}>{plan.agentsLimit}</strong>
              </div>
              <p style={{ fontSize: 13.5, color: "#cbd5e1", margin: "0 0 12px", lineHeight: 1.55 }}>{plan.descriptionDarija}</p>
              <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 13.5, color: "#cbd5e1", lineHeight: 1.75 }}>
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      {/* Checkout & Instant Activation Box */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 22, alignItems: "start", marginBottom: 38 }}>
        {/* Left: Company account identification */}
        <div style={{ background: "#11151f", border: "1px solid #242c3d", borderRadius: 20, padding: 24 }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>2. Compte Entreprise à activer</h2>
          <p style={{ margin: "0 0 18px", fontSize: 14, color: "#94a3b8", lineHeight: 1.6 }}>
            {cfg?.me
              ? `Connecté en tant que ${cfg.me.email} (solde actuel : ${cfg.me.tokens.toLocaleString("fr-MA")} jetons). L'abonnement sera activé immédiatement sur ce compte après paiement.`
              : "Saisissez l'e-mail et un mot de passe : le compte est créé maintenant (ou le compte existant est utilisé après connexion) et activé automatiquement dès le paiement — sans aucun geste manuel."}
          </p>

          <div style={{ display: "grid", gap: 14 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
              Raison sociale / Nom de l&apos;entreprise (pour la facture TTC)
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex : Société Atlas Tech SARL"
                style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid #2e3a52", background: "#0b0e16", color: "#f8fafc", fontSize: 15 }}
              />
            </label>

            <label style={{ display: "grid", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
              E-mail du compte à activer *
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@votre-entreprise.ma"
                autoComplete="email"
                style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid #2e3a52", background: "#0b0e16", color: "#f8fafc", fontSize: 15 }}
              />
            </label>

            {!cfg?.me ? (
              <label style={{ display: "grid", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
                Mot de passe du compte entreprise * <span style={{ fontWeight: 400, color: "#94a3b8" }}>(8 caractères min. — pour vous connecter après paiement)</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choisissez un mot de passe sécurisé"
                  autoComplete="new-password"
                  minLength={8}
                  style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid #2e3a52", background: "#0b0e16", color: "#f8fafc", fontSize: 15 }}
                />
              </label>
            ) : null}
          </div>

          {!cfg?.me ? (
            <p style={{ margin: "10px 2px 0", fontSize: 12.5, color: "#94a3b8", lineHeight: 1.6 }}>
              Si cet e-mail est déjà enregistré, <Link href="/login" style={{ color: "#ffd166", fontWeight: 700 }}>connectez-vous d&apos;abord</Link> — le paiement activera votre compte existant.
            </p>
          ) : null}

          <div style={{ marginTop: 18, padding: 14, borderRadius: 12, background: "rgba(59,130,246,0.08)", border: "1px solid rgba(59,130,246,0.2)", fontSize: 13, color: "#cbd5e1", lineHeight: 1.65 }}>
            <strong>🔄 Ce qui se passe automatiquement après paiement :</strong>
            <ol style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
              <li>Vérification cryptographique (<code>SHA-512</code> CMI ou <code>HMAC-SHA256</code> Stripe).</li>
              <li>Passage immédiat du compte au plan <strong>{computed.name}</strong> (statut <code>active</code>).</li>
              <li>Crédit instantané de <strong>+{computed.totalTokens.toLocaleString("fr-MA")} jetons</strong> + édition de la facture TTC.</li>
            </ol>
          </div>
        </div>

        {/* Right: Accounting summary & payment buttons */}
        <div style={{ background: "#111827", border: "1px solid #2e3a52", borderRadius: 20, padding: 24 }}>
          <h2 style={{ margin: "0 0 14px", fontSize: 20 }}>3. Récapitulatif &amp; Règlement sécurisé</h2>

          <div style={{ display: "grid", gap: 8, fontSize: 14.5, paddingBottom: 14, borderBottom: "1px solid #1f2937" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#94a3b8" }}>Formule sélectionnée</span>
              <strong>{computed.name} ({computed.months} mois)</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#94a3b8" }}>Jetons crédités à l&apos;activation</span>
              <strong style={{ color: "#93c5fd" }}>+{computed.totalTokens.toLocaleString("fr-MA")} jetons</strong>
            </div>
            {computed.discountPct > 0 ? (
              <div style={{ display: "flex", justifyContent: "space-between", color: "#34d399" }}>
                <span>Remise engagement durée</span>
                <strong>−{computed.discountPct} % appliquée</strong>
              </div>
            ) : null}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#94a3b8" }}>Montant HT</span>
              <span>{computed.htMad.toFixed(2)} MAD</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#94a3b8" }}>TVA Maroc (20 %)</span>
              <span>{computed.tvaMad.toFixed(2)} MAD</span>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "14px 0 18px" }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>Total TTC à régler</span>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: "#ffd166" }}>{computed.totalMad.toFixed(2)} MAD</div>
              <div style={{ fontSize: 12.5, color: "#94a3b8" }}>≈ {computed.totalEur.toFixed(2)} € · ${computed.totalUsd.toFixed(2)} USD</div>
            </div>
          </div>

          {error ? (
            <div style={{ marginBottom: 14, padding: "11px 14px", borderRadius: 12, background: "rgba(239,68,68,0.14)", border: "1px solid #ef4444", color: "#fca5a5", fontSize: 13.5 }}>
              {error}
            </div>
          ) : null}

          <div style={{ display: "grid", gap: 10 }}>
            <button
              type="button"
              disabled={busyProvider !== ""}
              onClick={() => void startCheckout("cmi")}
              style={{
                width: "100%",
                padding: "14px 18px",
                borderRadius: 14,
                border: "none",
                background: cmiReady ? "linear-gradient(90deg, #dc2626, #b91c1c)" : "#1f2937",
                color: "#ffffff",
                fontWeight: 800,
                fontSize: 15,
                cursor: busyProvider ? "wait" : "pointer",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>🇲🇦 {busyProvider === "cmi" ? "Redirection CMI 3D Secure…" : "Payer par Carte Marocaine (CMI)"}</span>
              <span style={{ fontSize: 12, opacity: 0.9 }}>{cmiReady ? `${computed.totalMad.toFixed(0)} MAD` : "Configurer clés"}</span>
            </button>

            <button
              type="button"
              disabled={busyProvider !== ""}
              onClick={() => void startCheckout("stripe")}
              style={{
                width: "100%",
                padding: "14px 18px",
                borderRadius: 14,
                border: "none",
                background: stripeReady ? "linear-gradient(90deg, #6366f1, #4f46e5)" : "#1f2937",
                color: "#ffffff",
                fontWeight: 800,
                fontSize: 15,
                cursor: busyProvider ? "wait" : "pointer",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>💳 {busyProvider === "stripe" ? "Ouverture de Stripe Checkout…" : "Payer par Stripe (Visa / Apple Pay)"}</span>
              <span style={{ fontSize: 12, opacity: 0.9 }}>{stripeReady ? "Activation 1s" : "Configurer clés"}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openPrintableDocument({
                  kind: "DEVIS / FACTURE PROFORMA",
                  docNumber: `LUX-PRO-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`,
                  clientName: companyName || "Entreprise",
                  clientEmail: email || "contact@entreprise.ma",
                  planName: `${computed.name} (${computed.months} mois)`,
                  months: computed.months,
                  tokens: computed.totalTokens,
                  htMad: computed.htMad,
                  tvaMad: computed.tvaMad,
                  ttcMad: computed.totalMad,
                  providerLabel: "Virement / CMI / Stripe",
                  paid: false,
                })
              }
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: 12,
                border: "1px solid #334155",
                background: "transparent",
                color: "#e2e8f0",
                fontWeight: 700,
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              📄 Télécharger un Devis / Facture Proforma TTC (PDF)
            </button>
          </div>

          <p style={{ margin: "14px 0 0", fontSize: 12, color: "#64748b", textAlign: "center" }}>
             Paiement chiffré TLS 1.3 · Aucune coordonnée bancaire ne transite par nos serveurs (PCI-DSS Niveau 1).
          </p>
        </div>
      </section>

      {/* Owner Live Keys Vault — ONLY visible to site Admin */}
      {cfg?.isAdmin && adminData ? (
        <section style={{ marginTop: 36, borderRadius: 22, border: "2px solid rgba(255,209,102,0.45)", background: "#0e131f", padding: 26 }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div>
              <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 10px", borderRadius: 999, background: "#ffd166", color: "#111827" }}>
                🔐 ESPACE PROPRIÉTAIRE (VISIBLE UNIQUEMENT PAR VOUS)
              </span>
              <h2 style={{ margin: "8px 0 4px", fontSize: 22 }}>Configuration Directe — Clés Live CMI Maroc &amp; Stripe</h2>
              <p style={{ margin: 0, fontSize: 13.5, color: "#94a3b8" }}>
                Toutes les clés collées ici sont chiffrées en <strong>AES-256-GCM</strong> dans Neon Postgres (ou lues automatiquement depuis Vercel <code>STRIPE_SECRET_KEY</code> / <code>CMI_MERCHANT_ID</code> + <code>CMI_STORE_KEY</code>).
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {(["both", "stripe", "cmi", "none"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setActiveMode(m)}
                  style={{
                    padding: "8px 13px",
                    borderRadius: 10,
                    border: "1px solid #334155",
                    background: activeMode === m ? "#ffd166" : "#161e2e",
                    color: activeMode === m ? "#111827" : "#e2e8f0",
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  {m === "both" ? "CMI + Stripe actifs" : m === "stripe" ? "Stripe seul" : m === "cmi" ? "CMI seul" : "Désactivé"}
                </button>
              ))}
            </div>
          </div>

          {adminMsg ? (
            <div
              style={{
                marginBottom: 18,
                padding: "12px 16px",
                borderRadius: 12,
                border: `1px solid ${adminMsg.ok ? "#10b981" : "#ef4444"}`,
                background: adminMsg.ok ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)",
                color: "#f8fafc",
                fontSize: 14,
              }}
            >
              {adminMsg.text}
            </div>
          ) : null}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
            {/* Stripe Vault */}
            <div style={{ background: "#131b2e", border: "1px solid #26324d", borderRadius: 16, padding: 20, display: "grid", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: 18 }}>💳 Stripe Live / Test Keys</h3>
                <span style={{ fontSize: 12, fontWeight: 700, color: adminData.billing.stripe.hasSecretKey ? "#34d399" : "#fbbf24" }}>
                  {adminData.billing.stripe.hasSecretKey ? `Clé enregistrée (${adminData.billing.stripe.secretKey})` : "Non configurée"}
                </span>
              </div>

              <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
                Stripe Secret Key (sk_live_… ou sk_test_…)
                <input
                  type="password"
                  value={stripeSecretInput}
                  onChange={(e) => setStripeSecretInput(e.target.value)}
                  placeholder={adminData.billing.stripe.hasSecretKey ? "Déjà chiffrée — collez pour remplacer" : "sk_live_51..."}
                  style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #334155", background: "#0b0f19", color: "#f8fafc" }}
                />
              </label>

              <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
                Stripe Publishable Key (pk_live_… optionnelle)
                <input
                  value={stripePubInput}
                  onChange={(e) => setStripePubInput(e.target.value)}
                  placeholder="pk_live_51..."
                  style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #334155", background: "#0b0f19", color: "#f8fafc" }}
                />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
                  Devise Stripe
                  <select
                    value={stripeCurrency}
                    onChange={(e) => setStripeCurrency(e.target.value as "mad" | "eur" | "usd")}
                    style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #334155", background: "#0b0f19", color: "#f8fafc" }}
                  >
                    <option value="mad">MAD (Dirham marocain)</option>
                    <option value="eur">EUR (Euro €)</option>
                    <option value="usd">USD (Dollar $)</option>
                  </select>
                </label>
                <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
                  Webhook Secret (whsec_…)
                  <input
                    type="password"
                    value={stripeWhInput}
                    onChange={(e) => setStripeWhInput(e.target.value)}
                    placeholder={adminData.billing.stripe.hasWebhookSecret ? adminData.billing.stripe.webhookSecret : "Auto-créé en 1 clic"}
                    style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #334155", background: "#0b0f19", color: "#f8fafc" }}
                  />
                </label>
              </div>

              <div style={{ fontSize: 12, color: "#94a3b8", background: "#0b0f19", padding: "8px 10px", borderRadius: 8, overflowWrap: "anywhere" }}>
                Webhook Stripe : <code>{adminData.webhooks.stripe}</code>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button type="button" disabled={adminBusy !== ""} onClick={() => void saveAdminVault()} style={{ padding: "9px 14px", borderRadius: 10, border: "none", background: "#ffd166", color: "#111827", fontWeight: 800, cursor: "pointer", fontSize: 13 }}>
                  💾 Enregistrer
                </button>
                <button type="button" disabled={adminBusy !== ""} onClick={() => void runAdminAction("stripe-test", { action: "stripe-test", secretKey: stripeSecretInput }, "Connexion Stripe OK")} style={{ padding: "9px 14px", borderRadius: 10, border: "1px solid #475569", background: "transparent", color: "#e2e8f0", fontWeight: 700, cursor: "pointer", fontSize: 13 }}>
                  🔌 Tester Stripe
                </button>
                <button type="button" disabled={adminBusy !== ""} onClick={() => void runAdminAction("stripe-wh", { action: "stripe-webhook" }, "Webhook Stripe créé et enregistré automatiquement !")} style={{ padding: "9px 14px", borderRadius: 10, border: "1px solid #6366f1", background: "rgba(99,102,241,0.16)", color: "#c7d2fe", fontWeight: 700, cursor: "pointer", fontSize: 13 }}>
                  ⚡ Créer Webhook 1-Clic
                </button>
              </div>
            </div>

            {/* CMI Maroc Vault */}
            <div style={{ background: "#131b2e", border: "1px solid #26324d", borderRadius: 16, padding: 20, display: "grid", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: 18 }}>🇲🇦 CMI Maroc 3D Secure (SHA-512)</h3>
                <span style={{ fontSize: 12, fontWeight: 700, color: adminData.billing.cmi.hasStoreKey ? "#34d399" : "#fbbf24" }}>
                  {adminData.billing.cmi.hasStoreKey ? "StoreKey chiffrée" : "En attente contrat CMI"}
                </span>
              </div>

              <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
                CMI Merchant ID (clientid)
                <input
                  value={cmiMerchantInput}
                  onChange={(e) => setCmiMerchantInput(e.target.value)}
                  placeholder="600000..."
                  style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #334155", background: "#0b0f19", color: "#f8fafc" }}
                />
              </label>

              <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
                CMI Store Key (Clé secrète SHA-512 ver3)
                <input
                  type="password"
                  value={cmiStoreInput}
                  onChange={(e) => setCmiStoreInput(e.target.value)}
                  placeholder={adminData.billing.cmi.hasStoreKey ? `Chiffrée (${adminData.billing.cmi.storeKey}) — collez pour remplacer` : "Votre StoreKey CMI"}
                  style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #334155", background: "#0b0f19", color: "#f8fafc" }}
                />
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input type="checkbox" checked={cmiLiveMode} onChange={(e) => setCmiLiveMode(e.target.checked)} />
                Mode Production Live (<code>payment.cmi.co.ma</code>) — décocher pour Test (<code>testpayment.cmi.co.ma</code>)
              </label>

              <div style={{ fontSize: 12, color: "#94a3b8", background: "#0b0f19", padding: "8px 10px", borderRadius: 8, overflowWrap: "anywhere" }}>
                Callback CMI Server-to-Server : <code>{adminData.webhooks.cmiCallback}</code>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button type="button" disabled={adminBusy !== ""} onClick={() => void saveAdminVault()} style={{ padding: "9px 14px", borderRadius: 10, border: "none", background: "#ffd166", color: "#111827", fontWeight: 800, cursor: "pointer", fontSize: 13 }}>
                  💾 Enregistrer CMI
                </button>
                <button type="button" disabled={adminBusy !== ""} onClick={() => void runAdminAction("cmi-test", { action: "cmi-test", merchantId: cmiMerchantInput, storeKey: cmiStoreInput }, "Signature CMI OK")} style={{ padding: "9px 14px", borderRadius: 10, border: "1px solid #475569", background: "transparent", color: "#e2e8f0", fontWeight: 700, cursor: "pointer", fontSize: 13 }}>
                  🔐 Vérifier Hash SHA-512
                </button>
              </div>
            </div>
          </div>

          {/* 1-Click E2E Activation Simulator for Owner */}
          <div style={{ marginTop: 18, padding: 16, borderRadius: 14, background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.3)", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div style={{ fontSize: 13.5, color: "#cbd5e1" }}>
              <strong>🧪 Test Propriétaire E2E :</strong> Tester maintenant l&apos;activation automatique réelle en base Postgres (ajout des jetons + activation du plan <strong>{selectedPlanId.toUpperCase()}</strong> + facture TTC) sur <code>{email || cfg.me?.email}</code>.
            </div>
            <button
              type="button"
              disabled={adminBusy !== ""}
              onClick={() =>
                void runAdminAction(
                  "simulate",
                  { action: "simulate-activation", item: selectedPlanId, months, email: email.trim(), companyName: companyName.trim() },
                  "Activation simulée avec succès",
                )
              }
              style={{ padding: "10px 16px", borderRadius: 10, border: "none", background: "#10b981", color: "#042f2e", fontWeight: 800, cursor: "pointer", fontSize: 13 }}
            >
              ⚡ Tester Activation Automatique Maintenant
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
