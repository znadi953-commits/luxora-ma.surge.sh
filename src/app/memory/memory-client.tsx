"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useSession } from "@/app-shell/session-store";

/* /memory — « One memory, one inbox, every model. »
   L'implémentation réelle de Zin : chat_memories, relu à chaque message et
   injecté dans la chaîne du router — les mêmes souvenirs servent Gemini,
   OVHcloud, LLM7 et Pollinations. Cette page lit/écrit la même table via
   /api/memory ; chaque geste (« retiens que … », « oublie tout ») du
   chat reste valable ici. */

type MemoryRow = { id: number; text: string; created_at: string };
type SyncInfo = { memories: MemoryRow[]; cap: number; health: number; models: string[] };

const CATEGORIES: { id: string; label: string; icon: string; re?: RegExp }[] = [
  { id: "all", label: "Tous", icon: "✦" },
  { id: "identity", label: "Identity", icon: "👤", re: /(s['’]appelle|my name|je suis nomm|nomm\w* .*|igem|naam|appeler)/i },
  { id: "company", label: "Company", icon: "🏢", re: /(entreprise|company|compan|boutique|magasin|société|societe|ma bo[iî]te|studio|casablanca|marrakech|tanger|rabat)/i },
  { id: "competitors", label: "Competitors", icon: "⚔️", re: /(concurrent|competit|rival|concurrence)/i },
  { id: "goals", label: "Goals", icon: "🎯", re: /(objectif|goal|cible|ji veux|je veux (lancer|créer)|but de|hedef|هدف|plan de|roadmap)/i },
  { id: "interests", label: "Interests", icon: "❤️", re: /(j['’]aime|j aime|likes|interested in|passion|int[ée]r[êe]t|fan de)/i },
  { id: "style", label: "Writing style", icon: "✍️", re: /(style d['’][ée]criture|writing style|ton |tutoi|vouvoie|formel|casual|concis|style)/i },
  { id: "usertype", label: "User type", icon: "👥", re: /(client(e)?|founder|fondateur|freelanc|agence|agency|d[ée]veloppeur|developer|designer|artisan|commerçant)/i },
  { id: "preferences", label: "Preferences", icon: "🎚️", re: /(pr[ée]f[ée]r|prefer|plut[ôo]t|pr[ée]f[ée]r[ée]|aime mieux|i prefer|favorite)/i },
  { id: "projects", label: "Projects", icon: "📁", re: /(projet|project|machrou3|machine)/i },
  { id: "decisions", label: "Decisions", icon: "📌", re: /(d[ée]cision|decision|d[ée]cid[ée]|decided|قررنا|r9rna|choix|on part sur)/i },
];

function tag(text: string): string {
  for (const cat of CATEGORIES) {
    if (cat.re && cat.re.test(text)) return cat.id;
  }
  return "none";
}

export function MemoryClient() {
  const { me, loaded } = useSession();
  const [info, setInfo] = useState<SyncInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("all");
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [savedPing, setSavedPing] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/memory", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setInfo((await res.json()) as SyncInfo);
      setError(null);
    } catch {
      setError("La mémoire n'a pas pu être chargée.");
    }
  }, []);

  useEffect(() => {
    if (me) void reload();
  }, [me, reload]);

  const counts = useMemo(() => {
    const map = new Map<string, number>(CATEGORIES.map((c) => [c.id, 0]));
    map.set("all", info?.memories.length ?? 0);
    for (const m of info?.memories ?? []) {
      const t = tag(m.text);
      if (t !== "none") map.set(t, (map.get(t) ?? 0) + 1);
    }
    return map;
  }, [info]);

  const shown = useMemo(() => {
    const all = info?.memories ?? [];
    if (category === "all") return all;
    return all.filter((m) => tag(m.text) === category);
  }, [info, category]);

  const health = info?.health ?? 0;
  const healthLabel = health === 0 ? "Vide" : health < 40 ? "Chauffage" : health < 80 ? "En croissance" : "Solide";
  const identity = info?.memories.find((m) => /s['’]appelle|my name|nomm/i.test(m.text))?.text ?? info?.memories[0]?.text ?? "Toi.";
  const modelCount = info?.models.length ?? 0;
  const updatedAt = info?.memories[0] ? new Date(info.memories[0].created_at) : null;

  async function addMemory() {
    const text = draft.trim();
    if (text.length < 3) return;
    setAdding(true);
    try {
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (res.ok) {
        setDraft("");
        setSavedPing(true);
        window.setTimeout(() => setSavedPing(false), 1600);
        await reload();
      }
    } finally {
      setAdding(false);
    }
  }

  async function removeOne(id: number) {
    setInfo((prev) => (prev ? { ...prev, memories: prev.memories.filter((m) => m.id !== id), health: Math.round((Math.max(0, prev.memories.length - 1) / prev.cap) * 100) } : prev));
    await fetch(`/api/memory?id=${id}`, { method: "DELETE" });
    await reload();
  }

  async function forgetAll() {
    if (!confirmAll) {
      setConfirmAll(true);
      window.setTimeout(() => setConfirmAll(false), 3500);
      return;
    }
    await fetch("/api/memory?all=1", { method: "DELETE" });
    setConfirmAll(false);
    await reload();
  }

  if (!loaded) {
    return <main className="mm-shell"><p className="mm-loading">Chargement de la mémoire…</p></main>;
  }
  if (!me) {
    return (
      <main className="mm-shell mm-login">
        <div className="mm-login-card">
          <div className="mm-login-logo" aria-hidden>✺</div>
          <h1>Mémoire personnelle</h1>
          <p>Connectez-vous pour voir ce que Zin retient de vous — partagé avec chaque modèle du router.</p>
          <Link href="/login?next=/memory" className="mm-login-btn">Se connecter</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mm-shell">
      {/* barre latérale légère, façon application */}
      <header className="mm-topbar">
        <Link href="/chat" className="mm-back">← Chat</Link>
        <span className="mm-brand"><span className="mm-brand-glyph" aria-hidden>✺</span> Zin <em>Memory</em></span>
        <span className="mm-live"><span className="mm-live-dot" aria-hidden /> Live</span>
      </header>

      <div className="mm-wrap">
        <section className="mm-core">
          <div className="mm-core-head">
            <div>
              <h1>Mémoire partagée</h1>
              <p>Chaque conversation, chaque modèle — un seul contexte.</p>
            </div>
            {modelCount > 0 ? (
              <span className="mm-sync" title={info?.models.join(" → ")}>● Synchronisée sur {modelCount} modèle{modelCount > 1 ? "s" : ""} du router</span>
            ) : (
              <span className="mm-sync mm-sync--dim">● Via le router Zin</span>
            )}
          </div>

          <div className="mm-canvas">
            <div className="mm-canvas-label">
              <span className="mm-canvas-title">MEMORY CORE</span>
              <span className="mm-canvas-sub">Every memory, one intelligent network</span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/memory-brain.jpg" alt="Carte neurale — la mémoire centrale de votre compte" className="mm-brain" />
            <div className="mm-tooltip" aria-hidden>
              <span className="mm-tooltip-label">contexte</span>
              <span className="mm-tooltip-text">{identity}</span>
            </div>
            <div className="mm-health">
              <span className="mm-health-left"><span className="mm-health-shield" aria-hidden>✦</span> Memory core health · <b>{healthLabel}</b></span>
              <span className="mm-health-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={health} aria-label={`Memory core health ${health}%`}>
                <span className="mm-health-fill" style={{ width: `${health}%` }} />
              </span>
              <span className="mm-health-pct">{health}%</span>
            </div>
          </div>

          <div className="mm-actions">
            <div className="mm-add">
              <input
                type="text"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") void addMemory(); }}
                placeholder="Retenir un fait… (ex. « mon projet s'appelle Atlas »)"
                aria-label="Ajouter à la mémoire"
                maxLength={400}
              />
              <button type="button" onClick={() => void addMemory()} disabled={adding || draft.trim().length < 3}>
                {savedPing ? "✓ Retenu" : adding ? "…" : "+ Retenir"}
              </button>
            </div>
            <button type="button" className={`mm-forget-all${confirmAll ? " mm-forget-all--armed" : ""}`} onClick={() => void forgetAll()}>
              {confirmAll ? "Confirmer — tout oublier ?" : "Oublier tout"}
            </button>
          </div>

          {error ? <p className="mm-error">{error}</p> : null}

          <div className="mm-list">
            {shown.length === 0 ? (
              <div className="mm-empty">
                <p><b>Aucun souvenir ici.</b></p>
                <p>Dites « retiens que … » dans le chat ou ajoutez un fait ci-dessus — il sera lu par <u>chaque modèle</u> de la chaîne, pas seulement celui qui excelle ce mois-ci.</p>
              </div>
            ) : (
              shown.map((m) => (
                <article key={m.id} className="mm-item">
                  <p>{m.text}</p>
                  <div className="mm-item-foot">
                    <time>{new Date(m.created_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}</time>
                    <button type="button" aria-label="Oublier ce souvenir" title="Oublier ce souvenir" onClick={() => void removeOne(m.id)}>×</button>
                  </div>
                </article>
              ))
            )}
          </div>
          <p className="mm-list-meta">{shown.length} souvenir{shown.length > 1 ? "s" : ""} · {info?.memories.length ?? 0}/{info?.cap ?? 20} places · partagées avec tous les modèles</p>
        </section>

        <aside className="mm-cats" aria-label="Catégories de mémoire">
          <h2>Categories <span>{counts.get("all") ?? 0}</span></h2>
          <div className="mm-cat-list">
            {CATEGORIES.map((cat) => (
              <button key={cat.id} type="button" className={`mm-cat${category === cat.id ? " mm-cat--on" : ""}`} onClick={() => setCategory(cat.id)} aria-pressed={category === cat.id}>
                <span className="mm-cat-icon" aria-hidden>{cat.icon}</span>
                <span className="mm-cat-label">{cat.label}</span>
                <span className="mm-cat-count">{counts.get(cat.id) ?? 0}</span>
              </button>
            ))}
          </div>
        </aside>
      </div>
      <footer className="mm-foot">
        <span>Zin Memory — une couche mémoire, tous les modèles.</span>
        <span>{updatedAt ? `Mis à jour ${updatedAt.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Pas encore de souvenir"}</span>
      </footer>
    </main>
  );
}
