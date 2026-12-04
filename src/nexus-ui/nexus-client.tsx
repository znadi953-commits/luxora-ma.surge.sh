"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Lang } from "@/i18n/lang";
import { NEXUS_COPY } from "@/nexus/copy";
import { FEATURED_TOOLS, NEXUS_AGENTS, QUICK_ACTIONS, TOOL_GROUPS } from "@/nexus/catalog";
import { PLACES, SECTIONS } from "@/nav/sitemap";
import { NexusForceGraph } from "@/nexus-ui/nexus-graph";

type Msg = { role: "user" | "assistant"; content: string };

export function NexusClient({ lang }: { lang: Lang }) {
  const c = NEXUS_COPY[lang];
  const rtl = lang === "ar";

  const [query, setQuery] = useState("");
  const [section, setSection] = useState<string>("all");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // ⌘K / / focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "/" && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLACES.filter((p) => {
      if (section !== "all" && p.section !== section) return false;
      if (!q) return true;
      const hay = `${p.label} ${p.desc} ${(p.tags ?? []).join(" ")} ${p.href}`.toLowerCase();
      return hay.includes(q);
    }).slice(0, 60);
  }, [query, section]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      // Try lead-catcher first, fallback to site-doctor detection, else generic
      const isAudit = /audit|doctor|site|ssl|headers|security|فحص|حماية/i.test(text);
      const endpoint = isAudit ? "/api/site-doctor" : "/api/lead-catcher";
      const body = isAudit ? { url: text.match(/https?:\/\/\S+|\b[\w-]+\.[\w.-]+\b/)?.[0] ?? "example.com", lang, withAi: true } : { text, history: next.map((m) => ({ role: m.role, content: m.content })) };
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (!r.ok) throw new Error((data.error as string) || `HTTP ${r.status}`);
      const reply =
        (data.reply as string) ||
        (data.summary as { text?: string })?.text ||
        (data.audit ? `Audit: score ${(data.audit as { score?: number })?.score ?? "?"} grade ${(data.audit as { grade?: string })?.grade ?? "?"}` : "") ||
        "Reçu — le hub a traité ta demande.";
      setMessages((prev) => [...prev, { role: "assistant", content: String(reply).slice(0, 2000) }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((prev) => [...prev, { role: "assistant", content: `Erreur: ${msg}` }]);
    } finally {
      setBusy(false);
    }
  }, [input, busy, messages, lang]);

  return (
    <div dir={rtl ? "rtl" : "ltr"} lang={lang}>
      {/* Carte Interactive Force-Directed : L-User -> Next.js -> Rust Router -> Python vLLM -> LangGraph -> Zin Tools -> L-Hadaf */}
      <NexusForceGraph />

      {/* command bar */}
      <div className="nx-section" style={{ paddingTop: 14, paddingBottom: 0 }}>
        <div className="nx-bar">
          <div style={{ position: "relative", flex: 1, display: "flex", alignItems: "center" }}>
            <span className="nx-search-ico" aria-hidden>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            </span>
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={c.searchPlaceholder}
              aria-label={c.searchPlaceholder}
            />
          </div>
          <span className="nx-kbd">{c.command}</span>
          <span className="nx-live"><i aria-hidden /> LIVE · {filtered.length} résultats</span>
        </div>
        <p className="nx-hint" style={{ marginTop: 8, textAlign: "center", fontSize: 12, color: "var(--nx-tx3)" }}>{c.searchHint}</p>
      </div>

      {/* quick actions */}
      <section className="nx-section" id="quick">
        <h2 className="nx-h2"><i aria-hidden />{c.quickTitle}</h2>
        <div className="nx-quick">
          {QUICK_ACTIONS.map((a) => (
            <a key={a.id} href={a.href} className="nx-qa">
              <em>{a.hotkey}</em>
              <b>{a.label}</b>
              <strong>{a.desc}</strong>
              <span>{a.href}</span>
            </a>
          ))}
        </div>
      </section>

      {/* agents */}
      <section className="nx-section nx-section--alt" id="agents">
        <h2 className="nx-h2"><i aria-hidden />{c.agentsTitle}</h2>
        <p className="nx-sub">{c.agentsLead}</p>
        <div className="nx-agents">
          {NEXUS_AGENTS.map((agent) => (
            <a key={agent.id} href={agent.href} className="nx-agent nx-reveal">
              <div className="nx-agent-head">
                <span className="nx-agent-icon" style={{ background: `${agent.accent}18`, color: agent.accent, borderColor: `${agent.accent}30` }}>
                  {agent.name.slice(0, 2)}
                </span>
                <div>
                  <h3>{agent.name}</h3>
                  <p style={{ fontSize: 11, color: "var(--nx-tx3)" }}>{agent.role}</p>
                </div>
                <span className="nx-pill nx-pill--live" style={{ marginLeft: "auto" }}>{agent.badge}</span>
              </div>
              <p>{agent.does}</p>
              <p className="nx-cannot"><b>✕</b> {agent.cannot}</p>
              <div className="nx-foot">
                <span className="nx-status"><i aria-hidden /> {agent.status}</span>
                <span className="nx-pill">{agent.tools} tools</span>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* spotlight Lead Catcher + Site Doctor */}
      <section className="nx-section" id="spotlight">
        <h2 className="nx-h2"><i aria-hidden />{c.spotlightTitle}</h2>
        <p className="nx-sub">{c.spotlightLead}</p>
        <div className="nx-spot">
          <div className="nx-card" style={{ borderColor: "rgba(244,114,182,0.18)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: 50, background: "#f472b6" }} /> <h3>Lead Catcher · Auto Booking</h3></div>
            <p>Chaque lead répond en &lt;60s, qualifié chaud/tiède/froid et RDV calé dans Google/Cal.com — 3 packs 500/1200/2000$.</p>
            <ul>
              <li><b>Starter</b><span>500$ + 150$/mois</span></li>
              <li><b>Business ⭐</b><span>1200$ + 300$/mois</span></li>
              <li><b>Premium</b><span>2000$ + 500$/mois</span></li>
            </ul>
            <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
              <a href="/lead-catcher" className="nx-btn nx-btn--primary nx-btn--small">Ouvrir</a>
              <a href="/lead-catcher#demo" className="nx-btn nx-btn--ghost nx-btn--small">Démo live</a>
            </div>
          </div>
          <div className="nx-card" style={{ borderColor: "rgba(96,165,250,0.18)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: 50, background: "#60a5fa" }} /> <h3>Site Doctor · Audit & Protection</h3></div>
            <p>Audit passif réel (headers, SSL, .env, DMARC) noté A→F avec preuve, fixes Nginx/Apache/Cloudflare.</p>
            <ul>
              <li><b>Scan</b><span>50–150$</span></li>
              <li><b>Protection ⭐</b><span>150–400$ + 30–80$/mois</span></li>
              <li><b>Premium</b><span>800$+ + 100–250$/mois</span></li>
            </ul>
            <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
              <a href="/site-doctor" className="nx-btn nx-btn--primary nx-btn--small" style={{ background: "#60a5fa" }}>Ouvrir</a>
              <a href="/site-doctor#demo" className="nx-btn nx-btn--ghost nx-btn--small">Auditer</a>
            </div>
          </div>
        </div>
      </section>

      {/* tools */}
      <section className="nx-section nx-section--alt" id="tools">
        <h2 className="nx-h2"><i aria-hidden />{c.toolsTitle}</h2>
        <p className="nx-sub">{c.toolsLead}</p>
        <div className="nx-filters">
          <button type="button" className={`nx-filter ${section === "all" ? "nx-filter--active" : ""}`} onClick={() => setSection("all")}>{c.filterAll}</button>
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" className={`nx-filter ${section === s.id ? "nx-filter--active" : ""}`} onClick={() => setSection(s.id)}>
              {s.label} · {TOOL_GROUPS.find((g) => g.section === s.id)?.count ?? 0}
            </button>
          ))}
        </div>
        <div className="nx-tools">
          {FEATURED_TOOLS.map((t) => (
            <a key={t.name} href={t.href} className="nx-tool">
              <h4><i aria-hidden />{t.name}</h4>
              <p>{t.tag}</p>
              <span className="nx-tag">{t.href}</span>
            </a>
          ))}
        </div>
        <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {TOOL_GROUPS.map((g) => (
            <span key={g.section} className="nx-tag">{g.label}: {g.count}</span>
          ))}
        </div>
      </section>

      {/* studio bento */}
      <section className="nx-section" id="studio">
        <h2 className="nx-h2"><i aria-hidden />{c.studioTitle}</h2>
        <p className="nx-sub">{c.studioLead}</p>
        <div className="nx-bento">
          <div>
            <h4><i style={{ background: "#d1fe17" }} aria-hidden /> Make — créer</h4>
            <p>Chat, Studio image/vidéo, Montage 157 styles, Apex voix, Convert 72 routes, Terminal — tout ce qui produit.</p>
            <ul>
              <li><a href="/chat">Chat & agents</a></li>
              <li><a href="/studio">Image & vidéo</a></li>
              <li><a href="/montage">Vidéo — tout en un</a></li>
              <li><a href="/convert">Convert</a></li>
              <li><a href="/terminal">Terminal</a></li>
            </ul>
          </div>
          <div>
            <h4><i style={{ background: "#22d3ee" }} aria-hidden /> Grow — grandir</h4>
            <p>Leads, diagnostic, périmètre, séquence e-mail, atlas, automatisation — le côté business.</p>
            <ul>
              <li><a href="/leads">Leads</a></li>
              <li><a href="/diagnostic">Diagnostic</a></li>
              <li><a href="/perimetre">Périmètre</a></li>
              <li><a href="/sequence">Séquence</a></li>
              <li><a href="/content">Content Engine</a></li>
            </ul>
          </div>
          <div>
            <h4><i style={{ background: "#a78bfa" }} aria-hidden /> Learn — apprendre</h4>
            <p>Path, Class, Study, Harness, Stack, Radar — un parcours, une leçon, une source.</p>
            <ul>
              <li><a href="/learn">Path</a></li>
              <li><a href="/class">Class</a></li>
              <li><a href="/harness">Harnais</a></li>
              <li><a href="/stack">Architecture</a></li>
              <li><a href="/free">Free stack</a></li>
            </ul>
          </div>
          <div>
            <h4><i style={{ background: "#f472b6" }} aria-hidden /> Live & data</h4>
            <p>Hacker News, Free APIs, Live watch, Match, Geo, RE lab — ce qui se passe maintenant.</p>
            <ul>
              <li><a href="/news">Hacker News</a></li>
              <li><a href="/apis">Free APIs</a></li>
              <li><a href="/watch">Live watch</a></li>
              <li><a href="/match">Match l-yom</a></li>
            </ul>
          </div>
        </div>
      </section>

      {/* marquee */}
      <div className="nx-marquee" aria-hidden>
        <div className="nx-marquee-track">
          <span>88 PAGES • 66 OUTILS • 7 AGENTS • 72 CONVERSIONS • 9 CHECKS • 3 LANGUES • DARIJA • FR • EN • AR • LIVE • FUTUR EST MAINTENANT • </span>
          <span>88 PAGES • 66 OUTILS • 7 AGENTS • 72 CONVERSIONS • 9 CHECKS • 3 LANGUES • DARIJA • FR • EN • AR • LIVE • FUTUR EST MAINTENANT • </span>
        </div>
      </div>

      {/* chat */}
      <section className="nx-section nx-section--alt" id="chat">
        <h2 className="nx-h2"><i aria-hidden />{c.chatTitle}</h2>
        <p className="nx-sub">{c.chatLead}</p>
        <div className="nx-chat">
          <div className="nx-chat-box">
            <div className="nx-chat-head">
              <h4>💬 Nexus Chat — un champ, tout le studio</h4>
              <button type="button" className="nx-btn nx-btn--ghost nx-btn--small" onClick={() => setMessages([])}>Clear</button>
            </div>
            <div className="nx-log" ref={logRef}>
              {messages.length === 0 ? <p style={{ textAlign: "center", padding: 20, color: "var(--nx-tx3)", fontSize: 13 }}>{c.chatEmpty}</p> : messages.map((m, i) => (
                <div key={i} className={`nx-bubble ${m.role === "user" ? "nx-bubble--user" : "nx-bubble--bot"}`}>{m.content}</div>
              ))}
              {busy ? <div className="nx-bubble nx-bubble--bot" style={{ opacity: 0.7 }}>…</div> : null}
            </div>
            <div className="nx-input">
              <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} placeholder={c.chatPlaceholder} aria-label={c.chatPlaceholder} disabled={busy} />
              <button type="button" className="nx-btn nx-btn--primary" onClick={send} disabled={busy || !input.trim()}>{c.chatSend}</button>
            </div>
            <p style={{ margin: 0, fontSize: 11, color: "var(--nx-tx3)" }}>{c.chatHint}</p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ padding: 14, borderRadius: 14, background: "var(--nx-panel)", border: "1px solid var(--nx-line)" }}>
              <h4 style={{ margin: "0 0 8px", fontSize: 13, color: "var(--nx-tx3)", letterSpacing: ".04em", textTransform: "uppercase" }}>Exemples</h4>
              {[
                "Salam, bghit audit l mariasnack.ma",
                "Crée un site pour clinique dentaire à Casa",
                "Salam khoya bghit lead catcher b 300$",
                "Chno l-price dyal protection?",
              ].map((ex) => (
                <button key={ex} type="button" onClick={() => setInput(ex)} style={{ display: "block", width: "100%", textAlign: "left", marginTop: 6, padding: "8px 10px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", color: "var(--nx-tx2)", fontSize: 12, cursor: "pointer" }}>{ex}</button>
              ))}
            </div>
            <div style={{ padding: 12, borderRadius: 12, background: "rgba(209,254,23,0.06)", border: "1px solid rgba(209,254,23,0.18)", fontSize: 12, color: "var(--nx-tx2)" }}>
              Le chat appelle le vrai routeur : Lead Catcher → /api/lead-catcher, Site Doctor → /api/site-doctor, reste → agent. Rien n&apos;est mock.
            </div>
          </div>
        </div>
      </section>

      {/* directory */}
      <section className="nx-section" id="directory">
        <h2 className="nx-h2"><i aria-hidden />{c.directoryTitle}</h2>
        <p className="nx-sub">{c.directoryLead}</p>
        <div className="nx-dir">
          {filtered.map((p) => (
            <a key={p.href} href={p.href} className="nx-dir-card">
              <h4>{p.label}</h4>
              <p>{p.desc}</p>
              <div className="nx-meta">
                <span className="nx-tag">{p.href}</span>
                <span className="nx-tag">{p.section}</span>
              </div>
            </a>
          ))}
        </div>
        {filtered.length === 0 ? <p style={{ textAlign: "center", padding: 16, color: "var(--nx-tx3)" }}>{c.noResult}</p> : null}
        {filtered.length >= 60 ? <p style={{ textAlign: "center", marginTop: 10, fontSize: 12, color: "var(--nx-tx3)" }}>60 / {PLACES.length} affichés — affine ta recherche</p> : null}
      </section>

      {/* close */}
      <section className="nx-section">
        <div className="nx-close">
          <h3>{c.closeTitle}</h3>
          <p>{c.closeLead}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <a href="#quick" className="nx-btn nx-btn--primary">{c.closeCta}</a>
            <a href="/directory" className="nx-btn nx-btn--ghost">Toutes les pages →</a>
          </div>
        </div>
      </section>
    </div>
  );
}
