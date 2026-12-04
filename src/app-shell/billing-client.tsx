"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { FEATURES, formatPrice, formatTokens, type Feature } from "@/billing/catalog";

import { Icons } from "./icons";
import { refreshMe, useSession } from "./session-store";

type Item = { id: string; name: string; tokens: number; price: number; ready: boolean; popular?: boolean; perks?: string[] };
type Config = { active: "none" | "stripe" | "cmi" | "both" | "lemonsqueezy" | "paddle"; paddle: { clientToken: string; sandbox: boolean } | null; packs: Item[]; plans: Item[]; costs: Record<Feature, number>; signupBonus: number };
type Ledger = { id: string; delta: number; balance: number; kind: string; feature: string | null; note: string | null; at: string };
type Payment = { id: string; kind: string; product: string | null; amount: number; currency: string | null; tokens: number; status: string; at: string };

type PaddleGlobal = {
  Environment: { set: (env: string) => void };
  Initialize: (options: { token: string; eventCallback?: (event: { name?: string }) => void }) => void;
  Checkout: { open: (options: Record<string, unknown>) => void };
};

declare global {
  interface Window {
    Paddle?: PaddleGlobal;
  }
}

let paddleReady: Promise<PaddleGlobal> | null = null;

function loadPaddle(token: string, sandbox: boolean, onDone: () => void): Promise<PaddleGlobal> {
  paddleReady ??= new Promise<PaddleGlobal>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.async = true;
    script.onload = () => {
      const paddle = window.Paddle;
      if (!paddle) return reject(new Error("Paddle did not load"));
      if (sandbox) paddle.Environment.set("sandbox");
      paddle.Initialize({
        token,
        eventCallback: (event) => {
          if (event?.name === "checkout.completed") onDone();
        },
      });
      resolve(paddle);
    };
    script.onerror = () => reject(new Error("Could not load the payment window. Check your connection or ad-blocker."));
    document.head.appendChild(script);
  });
  return paddleReady;
}

function date(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function BillingClient() {
  const { me } = useSession();
  const [config, setConfig] = useState<Config | null>(null);
  const [ledger, setLedger] = useState<Ledger[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [portal, setPortal] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [paidNote, setPaidNote] = useState("");

  const loadActivity = useCallback(async () => {
    const response = await fetch("/api/account/activity", { cache: "no-store" }).catch(() => null);
    const data = response?.ok ? ((await response.json()) as { ledger: Ledger[]; payments: Payment[]; portalUrl: string | null }) : null;
    if (data) {
      setLedger(data.ledger);
      setPayments(data.payments);
      setPortal(data.portalUrl);
    }
  }, []);

  const paymentDone = useCallback(() => {
    setPaidNote("Payment received — your tokens are being added. This takes a few seconds.");
    let tries = 0;
    const timer = window.setInterval(() => {
      tries++;
      void refreshMe(true);
      void loadActivity();
      if (tries >= 10) window.clearInterval(timer);
    }, 3000);
  }, [loadActivity]);

  useEffect(() => {
    fetch("/api/billing/config", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: Config) => {
        setConfig(data);
        const params = new URLSearchParams(window.location.search);
        if (data.active === "paddle" && data.paddle && params.get("_ptxn")) void loadPaddle(data.paddle.clientToken, data.paddle.sandbox, paymentDone);
      })
      .catch(() => setError("Could not load prices. Refresh the page."));
    void loadActivity();
    if (new URLSearchParams(window.location.search).get("paid")) paymentDone();
  }, [loadActivity, paymentDone]);

  const buy = async (item: Item) => {
    setError("");
    setBusy(item.id);
    try {
      const response = await fetch("/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ item: item.id }) });
      const data = (await response.json().catch(() => ({}))) as { error?: string; provider?: string; url?: string; gatewayUrl?: string; fields?: Record<string, string>; transactionId?: string; clientToken?: string; sandbox?: boolean };
      if (!response.ok) throw new Error(data.error ?? `Checkout failed (${response.status})`);
      if ((data.provider === "stripe" || data.provider === "lemonsqueezy") && data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.provider === "cmi" && data.gatewayUrl && data.fields) {
        const form = document.createElement("form");
        form.method = "POST";
        form.action = data.gatewayUrl;
        form.style.display = "none";
        for (const [k, v] of Object.entries(data.fields)) {
          const inp = document.createElement("input");
          inp.type = "hidden";
          inp.name = k;
          inp.value = v;
          form.appendChild(inp);
        }
        document.body.appendChild(form);
        form.submit();
        return;
      }
      if (data.provider === "paddle" && data.transactionId && data.clientToken) {
        const paddle = await loadPaddle(data.clientToken, data.sandbox === true, paymentDone);
        paddle.Checkout.open({ transactionId: data.transactionId, settings: { displayMode: "overlay", theme: "dark", successUrl: `${window.location.origin}/billing?paid=${item.id}` } });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("");
    }
  };

  const admin = me?.role === "admin";
  const notReady = config && config.active === "none";
  const activePlan = me && me.plan !== "free" ? config?.plans.find((plan) => plan.id === me.plan) : undefined;

  return (
    <main className="zn-page">
      <h1 className="zn-h1">Tokens &amp; plans</h1>
      <p className="zn-sub">Top up anytime or save with a monthly plan. Failed jobs are always refunded.</p>

      <div className="zn-card" style={{ marginBottom: 18, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, borderColor: "rgba(99,102,241,.45)" }}>
        <div>
          <strong>🇲🇦 Paiement Entreprise Maroc &amp; International (CMI 3D Secure / Stripe Direct)</strong>
          <div className="zn-muted" style={{ fontSize: 13.5 }}>
            Offres en Dirhams (MAD), remise multi-mois, facture TTC 20 % et activation automatique du compte.
          </div>
        </div>
        <Link href="/paiement" className="zn-btn zn-btn-primary zn-btn-sm">
          Ouvrir /paiement →
        </Link>
      </div>

      {paidNote ? <div className="zn-success" style={{ marginBottom: 18 }}>{paidNote}</div> : null}
      {error ? <div className="zn-error" style={{ marginBottom: 18 }}>{error}</div> : null}
      {notReady ? (
        <div className="zn-card" style={{ marginBottom: 18, borderColor: "rgba(255,200,87,.3)" }}>
          <strong>Payments are being set up.</strong>{" "}
          <span className="zn-muted">
            {admin ? (
              <>
                Connect <strong>CMI Maroc / Stripe Live Keys</strong> in <Link href="/paiement" style={{ color: "var(--accent)" }}>/paiement (Vault Propriétaire)</Link> or Lemon Squeezy / Paddle in <Link href="/admin#payments" style={{ color: "var(--accent)" }}>Admin → Payments</Link>.
              </>
            ) : (
              "Buying tokens opens very soon. Meanwhile, enjoy your free tokens."
            )}
          </span>
        </div>
      ) : null}

      <div className="zn-balance" style={{ marginBottom: 30 }}>
        <div>
          <div className="zn-balance-label">Current balance</div>
          <div className="zn-balance-num">{me ? (admin ? "Unlimited" : formatTokens(me.tokens)) : "—"}</div>
        </div>
        <span className="zn-nav-spacer" />
        <div style={{ textAlign: "right" }}>
          <div className="zn-balance-label">Plan</div>
          <div style={{ fontWeight: 700, fontSize: 18 }}>{activePlan ? activePlan.name : me?.plan && me.plan !== "free" ? me.plan : "Free"}</div>
          {me?.planStatus && me.plan !== "free" ? (
            <div className="zn-faint" style={{ fontSize: 13 }}>
              {me.planStatus}
              {me.planRenewsAt ? ` · renews ${new Date(me.planRenewsAt).toLocaleDateString("en-GB")}` : ""}
            </div>
          ) : null}
          {portal ? (
            <a href={portal} target="_blank" rel="noreferrer" className="zn-btn zn-btn-sm" style={{ marginTop: 8 }}>
              Manage subscription
            </a>
          ) : null}
        </div>
      </div>

      <h2 className="zn-h2" id="packs">
        Top up
      </h2>
      <div className="zn-grid-3" style={{ marginBottom: 34 }}>
        {(config?.packs ?? []).map((pack) => (
          <div className="zn-price" key={pack.id}>
            <div className="zn-price-top">
              <h3>{pack.name}</h3>
              <span className="zn-badge">One-time</span>
            </div>
            <div className="zn-price-amount">{formatPrice(pack.price)}</div>
            <div className="zn-price-tokens">{formatTokens(pack.tokens)} tokens · never expire</div>
            <button type="button" className="zn-btn zn-btn-primary" disabled={!pack.ready || busy !== ""} onClick={() => void buy(pack)}>
              {busy === pack.id ? "Opening checkout…" : pack.ready ? `Buy for ${formatPrice(pack.price)}` : "Coming soon"}
            </button>
          </div>
        ))}
      </div>

      <h2 className="zn-h2" id="plans">
        Monthly plans
      </h2>
      <div className="zn-grid-3" style={{ marginBottom: 34 }}>
        {(config?.plans ?? []).map((plan) => {
          const current = me?.plan === plan.id && me.planStatus !== "expired";
          return (
            <div className="zn-price" key={plan.id} data-popular={plan.popular === true}>
              <div className="zn-price-top">
                <h3>{plan.name}</h3>
                {current ? <span className="zn-badge zn-badge-ok">Your plan</span> : plan.popular ? <span className="zn-badge zn-badge-accent">Most popular</span> : null}
              </div>
              <div className="zn-price-amount">
                {formatPrice(plan.price)}
                <small>/month</small>
              </div>
              <div className="zn-price-tokens">{formatTokens(plan.tokens)} tokens every month</div>
              <ul>
                {(plan.perks ?? []).map((perk) => (
                  <li key={perk}>
                    <span className="zn-check">
                      <Icons.check />
                    </span>
                    {perk}
                  </li>
                ))}
              </ul>
              <button type="button" className={plan.popular ? "zn-btn zn-btn-primary" : "zn-btn"} disabled={!plan.ready || busy !== "" || current} onClick={() => void buy(plan)}>
                {current ? "Current plan" : busy === plan.id ? "Opening checkout…" : plan.ready ? `Subscribe — ${formatPrice(plan.price)}/mo` : "Coming soon"}
              </button>
            </div>
          );
        })}
      </div>

      <div className="zn-grid-2" style={{ alignItems: "start" }}>
        <div>
          <h2 className="zn-h2">What things cost</h2>
          <div className="zn-table-wrap">
            <table className="zn-table">
              <tbody>
                {FEATURES.filter((feature) => (config?.costs?.[feature.id] ?? 0) > 0).map((feature) => (
                  <tr key={feature.id}>
                    <td>
                      {feature.label}
                      {feature.unit ? <span className="zn-faint"> · {feature.unit}</span> : null}
                    </td>
                    <td className="zn-num">{formatTokens(config?.costs?.[feature.id] ?? 0)}</td>
                  </tr>
                ))}
                <tr>
                  <td>Video editor, Motion, page recording</td>
                  <td className="zn-num">Free</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <h2 className="zn-h2" id="history">
            Activity
          </h2>
          <div className="zn-table-wrap" style={{ maxHeight: 520, overflowY: "auto" }}>
            <table className="zn-table">
              <thead>
                <tr>
                  <th>What</th>
                  <th className="zn-num">Tokens</th>
                </tr>
              </thead>
              <tbody>
                {ledger.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="zn-faint">
                      No activity yet.
                    </td>
                  </tr>
                ) : (
                  ledger.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div style={{ overflowWrap: "anywhere" }}>{row.note || row.kind}</div>
                        <div className="zn-faint" style={{ fontSize: 12 }}>
                          {date(row.at)} · balance {formatTokens(row.balance)}
                        </div>
                      </td>
                      <td className={`zn-num ${row.delta > 0 ? "zn-plus" : "zn-minus"}`}>
                        {row.delta > 0 ? "+" : ""}
                        {row.delta.toLocaleString("en-US")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {payments.length ? (
            <>
              <h2 className="zn-h2" style={{ marginTop: 24 }}>
                Payments
              </h2>
              <div className="zn-table-wrap">
                <table className="zn-table">
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          {payment.product ?? payment.kind}
                          <div className="zn-faint" style={{ fontSize: 12 }}>
                            {date(payment.at)}
                          </div>
                        </td>
                        <td className="zn-num">
                          {payment.amount ? `${payment.amount.toFixed(2)} ${payment.currency ?? ""}` : "—"}
                          <div>
                            <span className={payment.status === "paid" ? "zn-badge zn-badge-ok" : "zn-badge zn-badge-bad"}>{payment.status}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      </div>
      <p className="zn-faint" style={{ fontSize: 13, marginTop: 30 }}>
        Payments are processed by our payment partner (merchant of record), who handles checkout, taxes and invoices. See our <Link href="/terms">Terms</Link> and <Link href="/refunds">Refund policy</Link>.
      </p>
    </main>
  );
}
