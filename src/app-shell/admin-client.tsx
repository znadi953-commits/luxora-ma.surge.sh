"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { FEATURES, formatTokens, type Pricing } from "@/billing/catalog";

import { Icons } from "./icons";
import { refreshMe, useSession } from "./session-store";

type Tab = "overview" | "users" | "prices" | "payments" | "integrations" | "sites";

type Stats = { users: number; newToday: number; activeToday: number; tokensSpentToday: number; revenueCents30d: number; paying: number };
type PaymentRow = { id: string; email: string | null; provider: string; kind: string; product: string | null; amount: number; currency: string | null; tokens: number; status: string; at: string };
type UserRow = { id: string; email: string; name: string; tokens: number; plan: string; planStatus: string | null; role: "user" | "admin"; createdAt: string; banned: boolean; lastSeenAt: string | null };
type Ledger = { id: string; delta: number; balance: number; kind: string; note: string | null; at: string };
type SiteRow = { id: string; userId: string | null; email: string | null; name: string | null; title: string; bytes: number; disabled: boolean; createdAt: string; url: string };

type MaskedBilling = {
  active: "none" | "stripe" | "cmi" | "both" | "lemonsqueezy" | "paddle";
  stripe?: { secretKey: string; publishableKey: string; webhookSecret: string; currency: "mad" | "eur" | "usd"; liveMode: boolean; hasSecretKey: boolean; hasWebhookSecret: boolean };
  cmi?: { merchantId: string; storeKey: string; gatewayUrl: string; liveMode: boolean; hasMerchantId: boolean; hasStoreKey: boolean };
  lemonsqueezy: { apiKey: string; storeId: string; webhookSecret: string; variants: Record<string, string>; testMode: boolean; hasApiKey: boolean; hasWebhookSecret: boolean };
  paddle: { apiKey: string; clientToken: string; webhookSecret: string; prices: Record<string, string>; sandbox: boolean; hasApiKey: boolean; hasWebhookSecret: boolean };
};

async function api<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data;
}

function when(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/* ───────── claim ───────── */

function Claim() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/claim", { password });
      await refreshMe(true);
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setBusy(false);
    }
  };
  return (
    <main className="zn-page zn-page-narrow">
      <form className="zn-card zn-stack" onSubmit={submit} style={{ maxWidth: 460, margin: "40px auto" }}>
        <div className="zn-modal-icon">
          <Icons.shield />
        </div>
        <h1 className="zn-h2" style={{ margin: 0 }}>
          Admin access
        </h1>
        <p className="zn-muted" style={{ margin: 0 }}>
          This area is for the site owner. Enter the admin password once to make this account an admin.
        </p>
        <input className="zn-input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Admin password" autoComplete="off" />
        {error ? <div className="zn-error">{error}</div> : null}
        <button type="submit" className="zn-btn zn-btn-primary" disabled={busy || !password}>
          {busy ? "Checking…" : "Unlock admin"}
        </button>
      </form>
    </main>
  );
}

/* ───────── overview ───────── */

function Overview({ go }: { go: (tab: Tab) => void }) {
  const [data, setData] = useState<{ stats: Stats; payments: PaymentRow[] } | null>(null);
  const [billing, setBilling] = useState<MaskedBilling | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ stats: Stats; payments: PaymentRow[] }>("/api/admin/stats").then(setData).catch((caught) => setError(String(caught.message ?? caught)));
    api<{ billing: MaskedBilling }>("/api/admin/billing").then((result) => setBilling(result.billing)).catch(() => null);
  }, []);
  const stats = data?.stats;
  const cards = stats
    ? [
        { label: "Users", value: formatTokens(stats.users) },
        { label: "New today", value: formatTokens(stats.newToday) },
        { label: "Active today", value: formatTokens(stats.activeToday) },
        { label: "Tokens used today", value: formatTokens(stats.tokensSpentToday) },
        { label: "Revenue (30 days)", value: `$${(stats.revenueCents30d / 100).toFixed(2)}` },
        { label: "Paying subscribers", value: formatTokens(stats.paying) },
      ]
    : [];
  const paymentsOn = billing && billing.active !== "none";
  return (
    <div className="zn-stack" style={{ gap: 22 }}>
      {error ? <div className="zn-error">{error}</div> : null}
      <div className="zn-grid-3">
        {cards.map((card) => (
          <div className="zn-stat" key={card.label}>
            <small>{card.label}</small>
            <div>{card.value}</div>
          </div>
        ))}
      </div>
      <div className="zn-card">
        <h2 className="zn-h2">Launch checklist</h2>
        <div className="zn-stack" style={{ gap: 10 }}>
          {[
            { ok: true, text: "Database and accounts are working" },
            { ok: Boolean(paymentsOn), text: "Payments connected (Lemon Squeezy or Paddle)", action: () => go("payments") },
            { ok: true, text: "Prices and plans set (you can change them anytime)", action: () => go("prices") },
            { ok: false, text: "Paid AI keys added for heavy use (the free keys have small daily limits shared by everyone)", href: "/router" },
          ].map((item) => (
            <div key={item.text} className="zn-row" style={{ justifyContent: "space-between" }}>
              <span className="zn-row" style={{ gap: 10 }}>
                <span className="zn-tl-state" data-state={item.ok ? "ok" : "fail"} style={item.ok ? undefined : { background: "rgba(255,200,87,.12)", color: "var(--warn)" }}>
                  {item.ok ? <Icons.check /> : <Icons.plus />}
                </span>
                {item.text}
              </span>
              {item.action ? (
                <button type="button" className="zn-btn zn-btn-sm" onClick={item.action}>
                  Open
                </button>
              ) : item.href ? (
                <Link href={item.href} className="zn-btn zn-btn-sm">
                  Open
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      <div>
        <h2 className="zn-h2">Recent payments</h2>
        <div className="zn-table-wrap">
          <table className="zn-table">
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Item</th>
                <th>Provider</th>
                <th className="zn-num">Amount</th>
                <th className="zn-num">Tokens</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(data?.payments ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="zn-faint">
                    No payments yet.
                  </td>
                </tr>
              ) : (
                data!.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{when(payment.at)}</td>
                    <td>{payment.email ?? "—"}</td>
                    <td>{payment.product ?? payment.kind}</td>
                    <td>{payment.provider}</td>
                    <td className="zn-num">{payment.amount ? `${payment.amount.toFixed(2)} ${payment.currency ?? ""}` : "—"}</td>
                    <td className="zn-num">{formatTokens(payment.tokens)}</td>
                    <td>
                      <span className={payment.status === "paid" ? "zn-badge zn-badge-ok" : "zn-badge zn-badge-bad"}>{payment.status}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ───────── users ───────── */

function UserPanel({ id, onChanged, onClose }: { id: string; onChanged: () => void; onClose: () => void }) {
  const [data, setData] = useState<{ user: UserRow; ledger: Ledger[] } | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => {
    api<{ user: UserRow; ledger: Ledger[] }>(`/api/admin/users?id=${encodeURIComponent(id)}`).then(setData).catch((caught) => setMessage({ ok: false, text: String(caught.message) }));
  }, [id]);
  useEffect(load, [load]);
  const act = async (body: Record<string, unknown>, done: string) => {
    setMessage(null);
    try {
      await api("/api/admin/users", { userId: id, ...body });
      setMessage({ ok: true, text: done });
      load();
      onChanged();
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : String(caught) });
    }
  };
  const user = data?.user;
  return (
    <div className="zn-card zn-stack" style={{ position: "sticky", top: 76 }}>
      <div className="zn-row" style={{ justifyContent: "space-between" }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ overflowWrap: "anywhere" }}>{user?.email ?? "…"}</strong>
          <div className="zn-faint" style={{ fontSize: 13 }}>
            {user ? `${user.name || "No name"} · joined ${when(user.createdAt)}` : ""}
          </div>
        </div>
        <button type="button" className="zn-icon-btn" aria-label="Close" onClick={onClose}>
          <Icons.close />
        </button>
      </div>
      {user ? (
        <>
          <div className="zn-row">
            <span className="zn-badge zn-badge-accent">{formatTokens(user.tokens)} tokens</span>
            <span className="zn-badge">{user.plan}</span>
            {user.role === "admin" ? <span className="zn-badge zn-badge-ok">admin</span> : null}
            {user.banned ? <span className="zn-badge zn-badge-bad">banned</span> : null}
          </div>
          <div className="zn-stack" style={{ gap: 8 }}>
            <strong style={{ fontSize: 14 }}>Add or remove tokens</strong>
            <div className="zn-row" style={{ flexWrap: "nowrap" }}>
              <input className="zn-input" style={{ height: 40 }} inputMode="numeric" placeholder="e.g. 7000 or -500" value={amount} onChange={(event) => setAmount(event.target.value)} />
              <input className="zn-input" style={{ height: 40 }} placeholder="Note (optional)" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>
            <div className="zn-row">
              <button type="button" className="zn-btn zn-btn-primary zn-btn-sm" disabled={!Number(amount)} onClick={() => void act({ action: "tokens", amount: Number(amount), note }, "Tokens updated.").then(() => setAmount(""))}>
                Apply
              </button>
              {[7000, 15000, 40000].map((preset) => (
                <button key={preset} type="button" className="zn-btn zn-btn-sm" onClick={() => setAmount(String(preset))}>
                  +{formatTokens(preset)}
                </button>
              ))}
            </div>
          </div>
          <div className="zn-stack" style={{ gap: 8 }}>
            <strong style={{ fontSize: 14 }}>Set a new password</strong>
            <div className="zn-row" style={{ flexWrap: "nowrap" }}>
              <input className="zn-input" style={{ height: 40 }} placeholder="New password (8+ characters)" value={password} onChange={(event) => setPassword(event.target.value)} />
              <button type="button" className="zn-btn zn-btn-sm" disabled={password.length < 8} onClick={() => void act({ action: "password", password }, "Password changed — tell the user the new one.").then(() => setPassword(""))}>
                Save
              </button>
            </div>
          </div>
          <div className="zn-row">
            <button type="button" className="zn-btn zn-btn-sm" onClick={() => void act({ action: "role", role: user.role === "admin" ? "user" : "admin" }, "Role changed.")}>
              {user.role === "admin" ? "Remove admin" : "Make admin"}
            </button>
            <button type="button" className="zn-btn zn-btn-sm" onClick={() => void act({ action: "signout" }, "Signed out everywhere.")}>
              Sign out everywhere
            </button>
            <button type="button" className="zn-btn zn-btn-sm zn-btn-danger" onClick={() => void act({ action: "ban", banned: !user.banned }, user.banned ? "Unbanned." : "Banned.")}>
              {user.banned ? "Unban" : "Ban"}
            </button>
          </div>
          {message ? <div className={message.ok ? "zn-success" : "zn-error"}>{message.text}</div> : null}
          <div>
            <strong style={{ fontSize: 14 }}>Recent activity</strong>
            <div className="zn-activity" style={{ marginTop: 6, maxHeight: 260, overflowY: "auto" }}>
              {(data?.ledger ?? []).map((row) => (
                <div className="zn-activity-row" key={row.id} style={{ fontSize: 13 }}>
                  <span className="zn-grow">{row.note || row.kind}</span>
                  <span className={`zn-num ${row.delta > 0 ? "zn-plus" : "zn-minus"}`}>
                    {row.delta > 0 ? "+" : ""}
                    {row.delta}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Users() {
  const [query, setQuery] = useState("");
  const [data, setData] = useState<{ users: UserRow[]; total: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = useCallback((search: string) => {
    api<{ users: UserRow[]; total: number }>(`/api/admin/users?q=${encodeURIComponent(search)}`).then(setData).catch((caught) => setError(String(caught.message)));
  }, []);
  useEffect(() => load(""), [load]);
  return (
    <div className="zn-stack">
      <form
        className="zn-row"
        style={{ flexWrap: "nowrap" }}
        onSubmit={(event) => {
          event.preventDefault();
          load(query);
        }}
      >
        <input className="zn-input" placeholder="Search by e-mail, name or id" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="submit" className="zn-btn">
          <Icons.search /> Search
        </button>
      </form>
      {error ? <div className="zn-error">{error}</div> : null}
      <div className="zn-faint" style={{ fontSize: 13 }}>
        {data ? `${data.total} users` : "Loading…"}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: selected ? "minmax(0,1.4fr) minmax(300px,1fr)" : "1fr", gap: 16, alignItems: "start" }}>
        <div className="zn-table-wrap">
          <table className="zn-table">
            <thead>
              <tr>
                <th>User</th>
                <th className="zn-num">Tokens</th>
                <th>Plan</th>
                <th>Last seen</th>
              </tr>
            </thead>
            <tbody>
              {(data?.users ?? []).map((user) => (
                <tr key={user.id} onClick={() => setSelected(user.id)} style={{ cursor: "pointer", background: selected === user.id ? "var(--s2)" : undefined }}>
                  <td>
                    <div style={{ overflowWrap: "anywhere" }}>
                      {user.email} {user.role === "admin" ? <span className="zn-badge zn-badge-ok">admin</span> : null} {user.banned ? <span className="zn-badge zn-badge-bad">banned</span> : null}
                    </div>
                    <div className="zn-faint" style={{ fontSize: 12 }}>
                      {user.name || "—"} · joined {when(user.createdAt)}
                    </div>
                  </td>
                  <td className="zn-num">{formatTokens(user.tokens)}</td>
                  <td>{user.plan}</td>
                  <td className="zn-faint">{when(user.lastSeenAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {selected ? <UserPanel id={selected} onChanged={() => load(query)} onClose={() => setSelected(null)} /> : null}
      </div>
    </div>
  );
}

/* ───────── sites publiés ───────── */

function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function Sites() {
  const [data, setData] = useState<{ sites: SiteRow[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    api<{ sites: SiteRow[] }>("/api/admin/sites").then(setData).catch((caught) => setError(String(caught instanceof Error ? caught.message : caught)));
  }, []);
  useEffect(load, [load]);

  const toggle = async (row: SiteRow) => {
    setBusy(row.id);
    setError("");
    try {
      await api("/api/admin/sites", { id: row.id, action: row.disabled ? "enable" : "disable" });
      load();
    } catch (caught) {
      setError(String(caught instanceof Error ? caught.message : caught));
    } finally {
      setBusy(null);
    }
  };

  const sites = data?.sites ?? [];
  const live = sites.filter((site) => !site.disabled).length;
  return (
    <div className="zn-stack">
      <div className="zn-faint" style={{ fontSize: 13 }}>
        المواقع اللي نشراتيها من السيت ({sites.length} — {live} حيين). «أوقف» كيحبس الرابط فورياً (404)؛ «رجع» يرجعه كيف كان.
      </div>
      <div className="zn-error" style={{ fontSize: 12 }}>
        المواقع اللي نشراتيهم قبل هاد التحديث (2026-12-06) ما كاينوش متتبعين هنا — ما نقدرش نوقفهم من هاد اللوحة.
      </div>
      {error ? <div className="zn-error">{error}</div> : null}
      <div className="zn-table-wrap">
        <table className="zn-table">
          <thead>
            <tr>
              <th>الموقع</th>
              <th>الناشر</th>
              <th className="zn-num">الحجم</th>
              <th>التاريخ</th>
              <th>الحالة</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sites.length === 0 ? (
              <tr>
                <td colSpan={6} className="zn-faint" style={{ padding: 24, textAlign: "center" }}>
                  {data ? "ما كاين حتى موقع متتبع دابا — أول نشر من بعد اليوم غيبان هنا." : "Loading…"}
                </td>
              </tr>
            ) : (
              sites.map((site) => (
                <tr key={site.id}>
                  <td>
                    <a href={site.url} target="_blank" rel="noreferrer noopener" style={{ fontWeight: 600 }}>
                      {site.title} ↗
                    </a>
                    <div className="zn-faint" style={{ fontSize: 12 }}>{site.id}</div>
                  </td>
                  <td className="zn-faint" style={{ fontSize: 13 }}>
                    {site.email ?? "—"}
                    {site.name ? <div style={{ fontSize: 12 }}>{site.name}</div> : null}
                  </td>
                  <td className="zn-num">{formatBytes(site.bytes)}</td>
                  <td className="zn-faint">{when(site.createdAt)}</td>
                  <td>{site.disabled ? <span className="zn-badge zn-badge-bad">متوقف</span> : <span className="zn-badge zn-badge-ok">حي</span>}</td>
                  <td>
                    <button type="button" className="zn-btn zn-btn-sm" disabled={busy === site.id} onClick={() => void toggle(site)}>
                      {busy === site.id ? "…" : site.disabled ? "رجع" : "أوقف"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────── prices ───────── */

function Prices() {
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ pricing: Pricing }>("/api/admin/pricing").then((data) => setPricing(data.pricing)).catch((caught) => setMessage({ ok: false, text: String(caught.message) }));
  }, []);
  if (!pricing) return <div className="zn-faint">{message?.text ?? "Loading…"}</div>;
  const save = async (reset = false) => {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{ pricing: Pricing }>("/api/admin/pricing", reset ? { reset: true } : { pricing });
      setPricing(data.pricing);
      setMessage({ ok: true, text: reset ? "Back to the default prices." : "Prices saved — they apply right away." });
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : String(caught) });
    } finally {
      setBusy(false);
    }
  };
  const num = (value: string) => Math.max(0, Number(value) || 0);
  return (
    <div className="zn-stack" style={{ gap: 20 }}>
      <div className="zn-grid-2" style={{ alignItems: "start" }}>
        <div className="zn-card zn-stack">
          <h2 className="zn-h2" style={{ margin: 0 }}>
            Free tokens for new accounts
          </h2>
          <div className="zn-kv">
            <span>Welcome bonus</span>
            <input className="zn-input" inputMode="numeric" value={pricing.signupBonus} onChange={(event) => setPricing({ ...pricing, signupBonus: num(event.target.value) })} />
          </div>
          <h2 className="zn-h2" style={{ margin: "10px 0 0" }}>
            Cost of each action (tokens)
          </h2>
          {FEATURES.map((feature) => (
            <div className="zn-kv" key={feature.id}>
              <span style={{ fontSize: 14 }}>
                {feature.label}
                {feature.unit ? <span className="zn-faint"> · {feature.unit}</span> : null}
              </span>
              <input className="zn-input" inputMode="numeric" value={pricing.costs[feature.id]} onChange={(event) => setPricing({ ...pricing, costs: { ...pricing.costs, [feature.id]: num(event.target.value) } })} />
            </div>
          ))}
        </div>
        <div className="zn-stack">
          <div className="zn-card zn-stack">
            <h2 className="zn-h2" style={{ margin: 0 }}>
              Token packs (one-time)
            </h2>
            {pricing.packs.map((pack, index) => (
              <div key={index} className="zn-grid-3" style={{ gap: 8 }}>
                <label className="zn-label">
                  Name
                  <input className="zn-input" value={pack.name} onChange={(event) => setPricing({ ...pricing, packs: pricing.packs.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)) })} />
                </label>
                <label className="zn-label">
                  Tokens
                  <input className="zn-input" inputMode="numeric" value={pack.tokens} onChange={(event) => setPricing({ ...pricing, packs: pricing.packs.map((item, i) => (i === index ? { ...item, tokens: num(event.target.value) } : item)) })} />
                </label>
                <label className="zn-label">
                  Price ($)
                  <input className="zn-input" inputMode="decimal" value={pack.price} onChange={(event) => setPricing({ ...pricing, packs: pricing.packs.map((item, i) => (i === index ? { ...item, price: num(event.target.value) } : item)) })} />
                </label>
              </div>
            ))}
            <div className="zn-row">
              <button type="button" className="zn-btn zn-btn-sm" onClick={() => setPricing({ ...pricing, packs: [...pricing.packs, { id: `tokens_${Date.now().toString(36)}`, name: "20,000 tokens", tokens: 20000, price: 8 }] })}>
                <Icons.plus /> Add pack
              </button>
              {pricing.packs.length > 1 ? (
                <button type="button" className="zn-btn zn-btn-sm" onClick={() => setPricing({ ...pricing, packs: pricing.packs.slice(0, -1) })}>
                  Remove last
                </button>
              ) : null}
            </div>
          </div>
          <div className="zn-card zn-stack">
            <h2 className="zn-h2" style={{ margin: 0 }}>
              Monthly plans
            </h2>
            {pricing.plans.map((plan, index) => {
              const update = (change: Partial<typeof plan>) => setPricing({ ...pricing, plans: pricing.plans.map((item, i) => (i === index ? { ...item, ...change } : item)) });
              return (
                <div key={index} className="zn-stack" style={{ gap: 8, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
                  <div className="zn-grid-3" style={{ gap: 8 }}>
                    <label className="zn-label">
                      Name
                      <input className="zn-input" value={plan.name} onChange={(event) => update({ name: event.target.value })} />
                    </label>
                    <label className="zn-label">
                      Tokens / month
                      <input className="zn-input" inputMode="numeric" value={plan.tokens} onChange={(event) => update({ tokens: num(event.target.value) })} />
                    </label>
                    <label className="zn-label">
                      Price ($/mo)
                      <input className="zn-input" inputMode="decimal" value={plan.price} onChange={(event) => update({ price: num(event.target.value) })} />
                    </label>
                  </div>
                  <label className="zn-label">
                    Perks (one per line)
                    <textarea className="zn-textarea" style={{ minHeight: 70 }} value={plan.perks.join("\n")} onChange={(event) => update({ perks: event.target.value.split("\n") })} />
                  </label>
                  <label className="zn-check-row">
                    <input type="checkbox" checked={plan.popular === true} onChange={(event) => setPricing({ ...pricing, plans: pricing.plans.map((item, i) => ({ ...item, popular: i === index ? event.target.checked : event.target.checked ? false : item.popular })) })} />
                    Highlight as “Most popular”
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {message ? <div className={message.ok ? "zn-success" : "zn-error"}>{message.text}</div> : null}
      <div className="zn-row">
        <button type="button" className="zn-btn zn-btn-primary" disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : "Save prices"}
        </button>
        <button type="button" className="zn-btn" disabled={busy} onClick={() => void save(true)}>
          Reset to defaults
        </button>
      </div>
      <p className="zn-faint" style={{ fontSize: 13, margin: 0 }}>
        After changing a pack or plan price, update the same price in Lemon Squeezy / Paddle (or press “Create products” again for Paddle).
      </p>
    </div>
  );
}

/* ───────── payments ───────── */

function Payments() {
  const [billing, setBilling] = useState<MaskedBilling | null>(null);
  const [webhooks, setWebhooks] = useState<{ lemonsqueezy: string; paddle: string } | null>(null);
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [variants, setVariants] = useState<{ id: string; name: string; product: string; price: number; interval: string | null }[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    api<{ billing: MaskedBilling; webhooks: { lemonsqueezy: string; paddle: string } }>("/api/admin/billing")
      .then((data) => {
        setBilling(data.billing);
        setWebhooks(data.webhooks);
      })
      .catch((caught) => setMessage({ ok: false, text: String(caught.message) }));
    api<{ pricing: Pricing }>("/api/admin/pricing").then((data) => setPricing(data.pricing)).catch(() => null);
  }, []);

  if (!billing || !pricing) return <div className="zn-faint">{message?.text ?? "Loading…"}</div>;

  const items = [...pricing.packs.map((pack) => ({ id: pack.id, label: `${pack.name} — $${pack.price} one-time`, price: pack.price, monthly: false })), ...pricing.plans.map((plan) => ({ id: plan.id, label: `${plan.name} — $${plan.price}/month`, price: plan.price, monthly: true }))];

  const run = async (label: string, body: Record<string, unknown>, done: string) => {
    setBusy(label);
    setMessage(null);
    try {
      const data = await api<{ billing?: MaskedBilling; stores?: { id: string; name: string }[]; variants?: typeof variants }>("/api/admin/billing", body);
      if (data.billing) setBilling(data.billing);
      if (data.stores) setStores(data.stores);
      if (data.variants) {
        setVariants(data.variants);
        /* match each pack/plan to the variant with the same price and type */
        const map = { ...billing.lemonsqueezy.variants };
        for (const item of items) {
          if (map[item.id]) continue;
          const match = data.variants.find((variant) => Math.abs(variant.price - item.price) < 0.001 && Boolean(variant.interval) === item.monthly);
          if (match) map[item.id] = match.id;
        }
        setBilling((current) => (current ? { ...current, lemonsqueezy: { ...current.lemonsqueezy, variants: map } } : current));
      }
      setMessage({ ok: true, text: done });
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : String(caught) });
    } finally {
      setBusy("");
    }
  };
  const save = (next = billing, text = "Saved.") => run("save", { action: "save", billing: next }, text);
  const ls = billing.lemonsqueezy;
  const pd = billing.paddle;
  const setLs = (change: Partial<MaskedBilling["lemonsqueezy"]>) => setBilling({ ...billing, lemonsqueezy: { ...ls, ...change } });
  const setPd = (change: Partial<MaskedBilling["paddle"]>) => setBilling({ ...billing, paddle: { ...pd, ...change } });

  return (
    <div className="zn-stack" style={{ gap: 20 }}>
      <div className="zn-card zn-stack">
        <h2 className="zn-h2" style={{ margin: 0 }}>
          Payment provider
        </h2>
        <p className="zn-muted" style={{ margin: 0, fontSize: 14 }}>
          Both are “merchants of record”: they take the card / PayPal payment, handle taxes and invoices, and pay you out (PayPal or bank) — they work for sellers in Morocco. Pick one, connect it below, then turn it on.
        </p>
        <div className="zn-row">
          {(["none", "both", "stripe", "cmi", "lemonsqueezy", "paddle"] as const).map((id) => (
            <button key={id} type="button" className={billing.active === id ? "zn-btn zn-btn-primary zn-btn-sm" : "zn-btn zn-btn-sm"} onClick={() => setBilling({ ...billing, active: id })}>
              {id === "none" ? "Off" : id === "both" ? "CMI + Stripe" : id === "stripe" ? "Stripe" : id === "cmi" ? "CMI Maroc" : id === "lemonsqueezy" ? "Lemon Squeezy" : "Paddle"}
            </button>
          ))}
          <button type="button" className="zn-btn zn-btn-sm" disabled={busy !== ""} onClick={() => void save(billing, billing.active === "none" ? "Payments are off." : "Saved — payments are on.")}>
            Save
          </button>
          <a href="/paiement" className="zn-btn zn-btn-sm" style={{ marginInlineStart: "auto" }}>
            🔐 Console Clés Live CMI &amp; Stripe (/paiement) →
          </a>
        </div>
      </div>

      <div className="zn-grid-2" style={{ alignItems: "start" }}>
        <div className="zn-card zn-stack">
          <div className="zn-row" style={{ justifyContent: "space-between" }}>
            <h2 className="zn-h2" style={{ margin: 0 }}>
              Lemon Squeezy
            </h2>
            {billing.active === "lemonsqueezy" ? <span className="zn-badge zn-badge-ok">On</span> : null}
          </div>
          <ol className="zn-steps-list">
            <li>
              Create a store at <a href="https://app.lemonsqueezy.com/register" target="_blank" rel="noreferrer">lemonsqueezy.com</a> and finish the identity check (payouts by PayPal or bank).
            </li>
            <li>Products → add a one-time product for each pack and a subscription product for each plan, with the same prices as on this site.</li>
            <li>Settings → API → create an API key and paste it here, then Save.</li>
            <li>Load stores → pick yours → Load products (they are matched by price) → Save.</li>
            <li>Press “Create webhook”. Then choose Lemon Squeezy above and Save.</li>
          </ol>
          <label className="zn-label">
            API key
            <input className="zn-input" value={ls.apiKey} placeholder={ls.hasApiKey ? "Saved — type to replace" : "eyJ0eXAiOiJKV1Qi…"} onChange={(event) => setLs({ apiKey: event.target.value })} />
          </label>
          <div className="zn-row">
            <button type="button" className="zn-btn zn-btn-sm" disabled={busy !== ""} onClick={() => void save(billing, "Saved.")}>
              Save
            </button>
            <button type="button" className="zn-btn zn-btn-sm" disabled={busy !== "" || !ls.hasApiKey} onClick={() => void run("stores", { action: "ls-stores" }, "Stores loaded.")}>
              Load stores
            </button>
          </div>
          <label className="zn-label">
            Store
            {stores.length ? (
              <select className="zn-select" value={ls.storeId} onChange={(event) => setLs({ storeId: event.target.value })}>
                <option value="">Pick a store</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} (#{store.id})
                  </option>
                ))}
              </select>
            ) : (
              <input className="zn-input" value={ls.storeId} placeholder="Store id (or press Load stores)" onChange={(event) => setLs({ storeId: event.target.value })} />
            )}
          </label>
          <label className="zn-check-row">
            <input type="checkbox" checked={ls.testMode} onChange={(event) => setLs({ testMode: event.target.checked })} />
            Test mode (use Lemon Squeezy test cards)
          </label>
          <div className="zn-row">
            <button type="button" className="zn-btn zn-btn-sm" disabled={busy !== "" || !ls.storeId} onClick={() => void save(billing, "Saved.").then(() => run("variants", { action: "ls-variants" }, "Products loaded — check the matches, then Save."))}>
              Load products
            </button>
          </div>
          {items.map((item) => (
            <label className="zn-label" key={item.id}>
              {item.label}
              {variants.length ? (
                <select className="zn-select" value={ls.variants[item.id] ?? ""} onChange={(event) => setLs({ variants: { ...ls.variants, [item.id]: event.target.value } })}>
                  <option value="">Not linked</option>
                  {variants.map((variant) => (
                    <option key={variant.id} value={variant.id}>
                      {variant.product} · {variant.name} — ${variant.price}
                      {variant.interval ? `/${variant.interval}` : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <input className="zn-input" value={ls.variants[item.id] ?? ""} placeholder="Variant id" onChange={(event) => setLs({ variants: { ...ls.variants, [item.id]: event.target.value } })} />
              )}
            </label>
          ))}
          <div className="zn-label">
            Webhook
            <div className="zn-code">{webhooks?.lemonsqueezy}</div>
          </div>
          <div className="zn-row">
            <button type="button" className="zn-btn zn-btn-sm" disabled={busy !== ""} onClick={() => void save(billing, "Saved.")}>
              Save
            </button>
            <button type="button" className="zn-btn zn-btn-sm zn-btn-primary" disabled={busy !== "" || !ls.hasApiKey || !ls.storeId} onClick={() => void run("webhook", { action: "ls-webhook" }, "Webhook created — payments will add tokens automatically.")}>
              Create webhook
            </button>
            {ls.hasWebhookSecret ? <span className="zn-badge zn-badge-ok">Webhook ready</span> : <span className="zn-badge zn-badge-warn">No webhook yet</span>}
          </div>
        </div>

        <div className="zn-card zn-stack">
          <div className="zn-row" style={{ justifyContent: "space-between" }}>
            <h2 className="zn-h2" style={{ margin: 0 }}>
              Paddle
            </h2>
            {billing.active === "paddle" ? <span className="zn-badge zn-badge-ok">On</span> : null}
          </div>
          <ol className="zn-steps-list">
            <li>
              Sign up at <a href="https://www.paddle.com" target="_blank" rel="noreferrer">paddle.com</a> and get your website approved (your Pricing, Terms, Privacy and Refund pages are ready).
            </li>
            <li>Developer tools → Authentication: create an API key and a client-side token. Paste both, then Save.</li>
            <li>Press “Create products” then “Create webhook”.</li>
            <li>
              Checkout → Checkout settings → Default payment link: <span className="zn-code" style={{ display: "inline", padding: "1px 6px" }}>{webhooks ? new URL(webhooks.paddle).origin : ""}/billing</span>
            </li>
            <li>Choose Paddle above and Save.</li>
          </ol>
          <label className="zn-label">
            API key
            <input className="zn-input" value={pd.apiKey} placeholder={pd.hasApiKey ? "Saved — type to replace" : "pdl_live_apikey_…"} onChange={(event) => setPd({ apiKey: event.target.value })} />
          </label>
          <label className="zn-label">
            Client-side token
            <input className="zn-input" value={pd.clientToken} placeholder="live_…" onChange={(event) => setPd({ clientToken: event.target.value })} />
          </label>
          <label className="zn-check-row">
            <input type="checkbox" checked={pd.sandbox} onChange={(event) => setPd({ sandbox: event.target.checked })} />
            Sandbox (test) account
          </label>
          <div className="zn-row">
            <button type="button" className="zn-btn zn-btn-sm" disabled={busy !== ""} onClick={() => void save(billing, "Saved.")}>
              Save
            </button>
            <button type="button" className="zn-btn zn-btn-sm" disabled={busy !== "" || !pd.hasApiKey} onClick={() => void run("catalog", { action: "paddle-catalog" }, "Products and prices created in Paddle.")}>
              Create products
            </button>
            <button type="button" className="zn-btn zn-btn-sm zn-btn-primary" disabled={busy !== "" || !pd.hasApiKey} onClick={() => void run("webhook", { action: "paddle-webhook" }, "Webhook created — payments will add tokens automatically.")}>
              Create webhook
            </button>
          </div>
          {items.map((item) => (
            <label className="zn-label" key={item.id}>
              {item.label}
              <input className="zn-input" value={pd.prices[item.id] ?? ""} placeholder="pri_… (filled by Create products)" onChange={(event) => setPd({ prices: { ...pd.prices, [item.id]: event.target.value } })} />
            </label>
          ))}
          <div className="zn-label">
            Webhook
            <div className="zn-code">{webhooks?.paddle}</div>
          </div>
          <div className="zn-row">{pd.hasWebhookSecret ? <span className="zn-badge zn-badge-ok">Webhook ready</span> : <span className="zn-badge zn-badge-warn">No webhook yet</span>}</div>
        </div>
      </div>
      {message ? <div className={message.ok ? "zn-success" : "zn-error"}>{message.text}</div> : null}
    </div>
  );
}


/* ───────── integrations (the optional provider keys) ───────── */

type MaskedIntegrations = { transcriptApi: string; hasTranscriptApi: boolean };

function Integrations() {
  const [keys, setKeys] = useState<MaskedIntegrations | null>(null);
  const [fromEnv, setFromEnv] = useState(false);
  const [ready, setReady] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [testUrl, setTestUrl] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    api<{ integrations: MaskedIntegrations; transcriptApiFromEnv: boolean; ready: boolean }>("/api/admin/integrations")
      .then((data) => {
        setKeys(data.integrations);
        setFromEnv(data.transcriptApiFromEnv);
        setReady(data.ready);
      })
      .catch((caught) => setMessage({ ok: false, text: String(caught.message) }));
  }, []);
  useEffect(load, [load]);

  const save = async () => {
    setBusy("save");
    setMessage(null);
    try {
      const data = await api<{ integrations: MaskedIntegrations; ready: boolean }>("/api/admin/integrations", { transcriptApi: keyInput });
      setKeys(data.integrations);
      setReady(data.ready);
      setKeyInput("");
      setMessage({ ok: true, text: data.ready ? "Key saved. The agent can read YouTube transcripts now." : "Saved. Add a key to switch the transcript tool on." });
    } catch (caught) {
      setMessage({ ok: false, text: String(caught instanceof Error ? caught.message : caught) });
    } finally {
      setBusy("");
    }
  };

  const test = async () => {
    setBusy("test");
    setMessage(null);
    try {
      const data = await api<{ ok: boolean; video?: string; words?: number; language?: string; preview?: string }>("/api/admin/integrations", { test: testUrl.trim() || "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
      setMessage({ ok: true, text: `Working. “${data.video ?? "video"}” → ${data.words} words in ${data.language}. ${data.preview ?? ""}` });
    } catch (caught) {
      setMessage({ ok: false, text: String(caught instanceof Error ? caught.message : caught) });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="zn-stack">
      <div className="zn-card zn-stack">
        <h2 className="zn-h2">Integrations</h2>
        <p className="zn-sub">
          Optional keys for services that are not free-and-keyless. Everything the site already does (images, video, chat, classes, SEO, study, the agent) needs none of them.
        </p>
      </div>

      <div className="zn-card zn-stack">
        <div className="zn-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <strong>TranscriptAPI.com</strong>
            <p className="zn-sub" style={{ margin: "4px 0 0" }}>
              YouTube transcripts, search, channel and playlist data. Free tier: 100 credits, no card. {fromEnv ? "A key is also set in the environment (TRANSCRIPT_API_KEY)." : ""}
            </p>
          </div>
          <span className={ready ? "zn-badge zn-badge-ok" : "zn-badge"}>{ready ? "connected" : "not connected"}</span>
        </div>
        <label className="zn-label" htmlFor="transcript-key">
          API key {keys?.hasTranscriptApi ? <em className="zn-faint">(saved: {keys.transcriptApi})</em> : null}
        </label>
        <input
          id="transcript-key"
          className="zn-input"
          type="password"
          value={keyInput}
          onChange={(event) => setKeyInput(event.target.value)}
          placeholder="tap_… (leave empty to clear)"
          autoComplete="off"
        />
        <div className="zn-row">
          <button type="button" className="zn-btn" onClick={save} disabled={busy !== ""}>
            {busy === "save" ? "Saving…" : "Save key"}
          </button>
          <button type="button" className="zn-btn zn-btn-ghost" onClick={test} disabled={busy !== "" || !ready}>
            {busy === "test" ? "Testing…" : "Test with a video"}
          </button>
        </div>
        <label className="zn-label" htmlFor="transcript-test">
          Video to test (optional)
        </label>
        <input
          id="transcript-test"
          className="zn-input"
          value={testUrl}
          onChange={(event) => setTestUrl(event.target.value)}
          placeholder="https://www.youtube.com/watch?v=…"
        />
        {message ? <div className={message.ok ? "zn-success" : "zn-error"}>{message.text}</div> : null}
      </div>

      <SocialSignIn />
    </div>
  );
}

/* ───────── social sign-in (Google · GitHub) ───────── */

type SocialSnapshot = {
  status: { google: boolean; github: boolean; masked: Record<"google" | "github", { clientId: string; hasSecret: boolean }> };
  redirects: Record<string, string>;
  docs: Record<string, { label: string; console: string; scope: string; steps: string[] }>;
};

function SocialSignIn() {
  const [snapshot, setSnapshot] = useState<SocialSnapshot | null>(null);
  const [form, setForm] = useState({ googleId: "", googleSecret: "", githubId: "", githubSecret: "" });
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  const load = useCallback(() => {
    api<SocialSnapshot>("/api/admin/social")
      .then(setSnapshot)
      .catch((caught) => setMessage({ ok: false, text: String(caught instanceof Error ? caught.message : caught) }));
  }, []);
  useEffect(load, [load]);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    const patch: Record<string, { clientId?: string; clientSecret?: string }> = {};
    if (form.googleId || form.googleSecret) patch.google = { clientId: form.googleId, clientSecret: form.googleSecret };
    if (form.githubId || form.githubSecret) patch.github = { clientId: form.githubId, clientSecret: form.githubSecret };
    if (!Object.keys(patch).length) {
      setMessage({ ok: false, text: "Fill at least one client id and secret." });
      setBusy(false);
      return;
    }
    try {
      const data = await api<SocialSnapshot & { ok: boolean }>("/api/admin/social", patch);
      setSnapshot(data);
      setForm({ googleId: "", googleSecret: "", githubId: "", githubSecret: "" });
      const open = ([data.status.google, data.status.github] as boolean[]).filter(Boolean).length;
      setMessage({ ok: true, text: open ? `${open} provider${open > 1 ? "s" : ""} live — the button appears on /login now.` : "Saved. A provider needs both values before its button shows." });
    } catch (caught) {
      setMessage({ ok: false, text: String(caught instanceof Error ? caught.message : caught) });
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      window.setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  const rows = (["google", "github"] as const).map((id) => ({
    id,
    label: snapshot?.docs[id]?.label ?? (id === "google" ? "Google" : "GitHub"),
    console: snapshot?.docs[id]?.console ?? "",
    steps: snapshot?.docs[id]?.steps ?? [],
  }));

  return (
    <div className="zn-card zn-stack">
      <div className="zn-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <strong>Social sign-in</strong>
          <p className="zn-sub" style={{ margin: "4px 0 0" }}>
            Two values per provider, sealed on the server. No key is ever written into the code, so this screen is the only place they live. A provider stays hidden on /login until both values are filled.
          </p>
        </div>
        <span className={snapshot && (snapshot.status.google || snapshot.status.github) ? "zn-badge zn-badge-ok" : "zn-badge"}>
          {snapshot && (snapshot.status.google || snapshot.status.github) ? "connected" : "not connected"}
        </span>
      </div>

      {rows.map((row) => (
        <div key={row.id} className="zn-stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <div className="zn-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <strong>{row.label}</strong>
            <span className={snapshot?.status[row.id] ? "zn-badge zn-badge-ok" : "zn-badge"}>{snapshot?.status[row.id] ? "ready" : "off"}</span>
          </div>
          <code className="zn-code" style={{ display: "block", overflowX: "auto", whiteSpace: "nowrap" }}>
            {snapshot?.redirects[row.id] ?? "…"}
          </code>
          <div className="zn-row">
            <button type="button" className="zn-btn zn-btn-sm zn-btn-ghost" onClick={() => copy(snapshot?.redirects[row.id] ?? "")} disabled={!snapshot}>
              {copied && copied === snapshot?.redirects[row.id] ? "Copied" : "Copy redirect URI"}
            </button>
            {row.console ? (
              <a className="zn-btn zn-btn-sm zn-btn-ghost" href={row.console} target="_blank" rel="noreferrer">
                Open {row.label} console
              </a>
            ) : null}
          </div>
          <ol className="zn-sub" style={{ margin: 0, paddingLeft: 18 }}>
            {row.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <label className="zn-label" htmlFor={`${row.id}-id`}>
            Client ID {snapshot?.status.masked[row.id].clientId ? <em className="zn-faint">(saved: {snapshot.status.masked[row.id].clientId})</em> : null}
          </label>
          <input
            id={`${row.id}-id`}
            className="zn-input"
            value={row.id === "google" ? form.googleId : form.githubId}
            onChange={(event) => setForm((value) => ({ ...value, [row.id === "google" ? "googleId" : "githubId"]: event.target.value }))}
            placeholder={row.id === "google" ? "…apps.googleusercontent.com" : "Iv1.…"}
            autoComplete="off"
            spellCheck={false}
          />
          <label className="zn-label" htmlFor={`${row.id}-secret`}>
            Client secret {snapshot?.status.masked[row.id].hasSecret ? <em className="zn-faint">(saved)</em> : null}
          </label>
          <input
            id={`${row.id}-secret`}
            className="zn-input"
            type="password"
            value={row.id === "google" ? form.googleSecret : form.githubSecret}
            onChange={(event) => setForm((value) => ({ ...value, [row.id === "google" ? "googleSecret" : "githubSecret"]: event.target.value }))}
            placeholder="paste the secret (empty = keep the saved one)"
            autoComplete="off"
          />
        </div>
      ))}

      <div className="zn-row">
        <button type="button" className="zn-btn" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save sign-in keys"}
        </button>
        <Link href="/login" className="zn-btn zn-btn-ghost">
          See the sign-in page
        </Link>
      </div>
      {message ? <div className={message.ok ? "zn-success" : "zn-error"}>{message.text}</div> : null}
    </div>
  );
}

/* ───────── page ───────── */

export function AdminClient() {
  const { me, loaded } = useSession();
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (hash === "users" || hash === "prices" || hash === "payments" || hash === "integrations") setTab(hash);
  }, []);
  const go = (next: Tab) => {
    setTab(next);
    history.replaceState(null, "", `#${next}`);
  };
  if (!loaded) return <main className="zn-page zn-faint">Loading…</main>;
  if (me?.role !== "admin") return <Claim />;
  return (
    <main className="zn-page">
      <h1 className="zn-h1">Admin</h1>
      <p className="zn-sub">Users, prices and payments for your Zin site.</p>
      <div className="zn-tabs" role="tablist">
        {(
          [
            ["overview", "Overview"],
            ["users", "Users"],
            ["prices", "Prices & plans"],
            ["payments", "Payments"],
            ["integrations", "Integrations"],
            ["sites", "Sites publiés"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(id)}>
            {label}
          </button>
        ))}
        <Link href="/router" className="zn-btn zn-btn-sm zn-btn-ghost" style={{ marginLeft: "auto" }}>
          AI providers →
        </Link>
      </div>
      {tab === "overview" ? <Overview go={go} /> : tab === "users" ? <Users /> : tab === "prices" ? <Prices /> : tab === "payments" ? <Payments /> : tab === "sites" ? <Sites /> : <Integrations />}
    </main>
  );
}
