"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { SiteMenu } from "@/chat-simple/site-menu";
import { CHAT_PREFILL_KEY } from "@/router-ui/prefill";

type Activity = { id: string; delta: number; balance: number; kind: string; feature: string | null; note: string | null; at: string };

const NAV = [
  { icon: "◈", label: "Dashboard", href: "/dashboard", active: true },
  { icon: "💬", label: "Chat", href: "/chat" },
  { icon: "🤖", label: "Agents", href: "/agents" },
  { icon: "🎨", label: "Studio créatif", href: "/studio" },
  { icon: "🛡️", label: "SENTINEL", href: "/sentinel-service" },
  { icon: "📊", label: "Facturation", href: "/billing" },
  { icon: "🗂️", label: "Tout le site", href: "/directory" },
];

const SHORTCUTS = [
  { icon: "💬", title: "Chat Zin", text: "Questions, sites, images, tableaux…", href: "/chat", cost: "10 / message" },
  { icon: "🌐", title: "Créer un site", text: "Un site ou une app installable, d'un message.", href: "/chat", cost: "150 / site", mode: "site" as const },
  { icon: "🖼️", title: "Image & vidéo", text: "Images HD, clips, films dessinés en code.", href: "/studio", cost: "dès 50" },
  { icon: "🎙️", title: "Voix & réunions", text: "Transcription Whisper/Gemini, notes auto.", href: "/voice", cost: "30 / 1k car." },
];

const PERIODS = [
  { id: "7", label: "1S", days: 7 },
  { id: "30", label: "1M", days: 30 },
  { id: "90", label: "3M", days: 90 },
  { id: "365", label: "1A", days: 365 },
] as const;

function when(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "à l'instant";
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function DashboardClient({ name, email, tokens, plan }: { name: string; email: string; tokens: number | null; plan: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(PERIODS[1]);
  const firstName = name.split(" ")[0];
  const initials = name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  useEffect(() => {
    fetch("/api/account/activity", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { ledger?: Activity[] } | null) => setActivity(data?.ledger ?? []))
      .catch(() => setActivity([]));
  }, []);

  const ask = (event: FormEvent) => {
    event.preventDefault();
    const text = query.trim();
    if (!text) return;
    try {
      sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text, send: true }));
    } catch {
      /* sessionStorage indisponible */
    }
    router.push("/chat");
  };

  /* Consommation par jour sur la période (deltas négatifs = dépenses). */
  const { points, spent } = useMemo(() => {
    const days = period.days;
    const buckets = new Array<number>(days).fill(0);
    let total = 0;
    for (const row of activity ?? []) {
      const age = Math.floor((Date.now() - new Date(row.at).getTime()) / 86_400_000);
      if (age >= 0 && age < days && row.delta < 0) {
        buckets[days - 1 - age] += -row.delta;
        total += -row.delta;
      }
    }
    const max = Math.max(...buckets, 1);
    const width = 720;
    const height = 210;
    const step = width / Math.max(1, days - 1);
    const coords = buckets.map((value, i) => `${(i * step).toFixed(1)},${(height - (value / max) * (height - 26) - 6).toFixed(1)}`);
    return { points: { line: coords.join(" "), area: `0,${height} ${coords.join(" ")} ${width},${height}`, max }, spent: total };
  }, [activity, period]);

  const recent = (activity ?? []).slice(0, 5);

  return (
    <div className="zd-shell">
      <SiteMenu />
      <div className="zd-window">
        <aside className="zd-side">
          <div className="zd-logo">
            <span className="zd-logo-mark" aria-hidden>✺</span>
            <span>Luxora <small>STUDIO</small></span>
          </div>
          <nav className="zd-nav" aria-label="Dashboard">
            {NAV.map((item) => (
              <Link key={item.label} href={item.href} className="zd-nav-item" data-active={item.active ?? false}>
                <span aria-hidden>{item.icon}</span> {item.label}
              </Link>
            ))}
          </nav>
          <div className="zd-side-foot">
            <Link href="/account" className="zd-nav-item"><span aria-hidden>⚙️</span> Paramètres</Link>
            <Link href="/support" className="zd-nav-item"><span aria-hidden>🛟</span> Support</Link>
            <div className="zd-upgrade">
              <b>Plan {plan}</b>
              <p>{tokens === null ? "Compte admin — accès illimité." : "Rechargez vos tokens ou passez à un plan supérieur."}</p>
              <Link href="/billing#plans" className="zd-upgrade-btn">Voir les plans</Link>
            </div>
          </div>
        </aside>

        <main className="zd-main">
          <header className="zd-head">
            <div>
              <h1>Bienvenue, {firstName}</h1>
              <p>Voici l&apos;aperçu de votre studio aujourd&apos;hui.</p>
            </div>
            <div className="zd-head-right">
              <Link href="/account" className="zd-icon-btn" aria-label="Notifications et compte">🔔</Link>
              <Link href="/account" className="zd-user">
                <span className="zd-avatar" aria-hidden>{initials || "Z"}</span>
                <span className="zd-user-meta">
                  <b>{name}</b>
                  <small>{email}</small>
                </span>
              </Link>
            </div>
          </header>

          <form className="zd-ask" onSubmit={ask}>
            <span aria-hidden>✦</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ask Zin anything… (un site, un tableau, une image)" aria-label="Demander à Zin" />
            <button type="submit" aria-label="Envoyer">➤</button>
          </form>

          <div className="zd-grid">
            <section className="zd-card zd-balance-card">
              <div className="zd-card-head">
                <span>Solde de tokens</span>
                <span className="zd-pill">Plan {plan}</span>
              </div>
              <p className="zd-balance">{tokens === null ? "Illimité" : tokens.toLocaleString("fr-FR")}</p>
              <p className="zd-card-sub">{tokens === null ? "Admin — aucune facturation." : "Les tokens n'expirent jamais sur le plan gratuit."}</p>
              <div className="zd-decisions">
                <b>Décisions pilotées par les données</b>
                <p>Demandez à Zin un ROI, une marge ou un plan — chiffres calculés, jamais inventés.</p>
                <button
                  type="button"
                  className="zd-cta"
                  onClick={() => {
                    try {
                      sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text: "Analyse mon activité et dis-moi où partent mes tokens, avec une recommandation chiffrée.", send: true }));
                    } catch { /* sessionStorage indisponible */ }
                    router.push("/chat");
                  }}
                >
                  Explorer avec Zin →
                </button>
              </div>
            </section>

            <section className="zd-card">
              <div className="zd-card-head">
                <span>Activité récente</span>
                <Link href="/account" className="zd-pill zd-pill--link">Tout voir ↗</Link>
              </div>
              {activity === null ? (
                <p className="zd-empty">Chargement…</p>
              ) : recent.length ? (
                <ul className="zd-activity">
                  {recent.map((row) => (
                    <li key={row.id}>
                      <span className="zd-activity-icon" aria-hidden>{row.delta >= 0 ? "⬆️" : "✦"}</span>
                      <span className="zd-activity-main">
                        <b>{row.note || row.feature || row.kind}</b>
                        <small>{when(row.at)}</small>
                      </span>
                      <span className="zd-activity-delta" data-neg={row.delta < 0}>
                        {row.delta >= 0 ? "+" : ""}{row.delta.toLocaleString("fr-FR")}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="zd-empty">Aucune activité pour l&apos;instant — lancez votre première tâche dans le chat. 💬</p>
              )}
            </section>

            <section className="zd-card">
              <div className="zd-card-head">
                <span>Créer en un clic</span>
                <span className="zd-pill">Studio</span>
              </div>
              <div className="zd-shortcuts">
                {SHORTCUTS.map((item) => (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="zd-shortcut"
                    onClick={() => {
                      if (item.mode) {
                        try {
                          sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text: "", mode: item.mode }));
                        } catch { /* sessionStorage indisponible */ }
                      }
                    }}
                  >
                    <span className="zd-shortcut-top">
                      <span aria-hidden>{item.icon}</span>
                      <small>{item.cost}</small>
                    </span>
                    <b>{item.title}</b>
                    <span>{item.text}</span>
                  </Link>
                ))}
              </div>
            </section>
          </div>

          <section className="zd-card zd-chart-card">
            <div className="zd-card-head">
              <span>Performance — tokens consommés</span>
              <span className="zd-periods" role="tablist" aria-label="Période">
                {PERIODS.map((item) => (
                  <button key={item.id} type="button" role="tab" aria-selected={period.id === item.id} data-active={period.id === item.id} onClick={() => setPeriod(item)}>
                    {item.label}
                  </button>
                ))}
              </span>
            </div>
            <p className="zd-chart-total">
              {spent.toLocaleString("fr-FR")} tokens <small>sur {period.days} jours{activity && !activity.length ? " — aucune consommation enregistrée pour l'instant" : ""}</small>
            </p>
            <svg viewBox="0 0 720 210" className="zd-chart" role="img" aria-label="Courbe de consommation de tokens">
              <defs>
                <linearGradient id="zd-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(225,78,218,.45)" />
                  <stop offset="100%" stopColor="rgba(123,63,242,.02)" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((fraction) => (
                <line key={fraction} x1="0" x2="720" y1={210 * fraction} y2={210 * fraction} stroke="rgba(255,255,255,.07)" />
              ))}
              <polygon points={points.area} fill="url(#zd-fill)" />
              <polyline points={points.line} fill="none" stroke="#e879f9" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <div className="zd-chart-axis">
              <span>Il y a {period.days} j</span>
              <span>Aujourd&apos;hui</span>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
