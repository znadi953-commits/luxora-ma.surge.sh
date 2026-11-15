"use client";

import { useEffect, useRef, useState } from "react";

import type { SiteData } from "@/site-agent/prompt";
import "@/site-agent/site-agent.css";

type Turn = { role: "user" | "assistant"; content: string; pending?: boolean };
type Source = { id: string; kind: "site" | "texte" | "fichier"; label: string; content: string };
type Lead = { name?: string; contact?: string; need?: string };

/* Site Agent — version "apprend de votre contenu" (idée SiteGPT) :
   entraînement multi-sources (URL du site, texte brut, fichiers texte),
   questions rapides, capture de leads, escalade humain. Les sources vivent
   dans le navigateur (localStorage) ; le widget, lui, relit le site public
   à chaque ouverture — donc toujours à jour, sans ré-entraînement manuel. */

const STORE = "site-agent-training-v1";
const MAX_TOTAL = 18_000;
const DEFAULT_PROMPTS = ["Quels sont vos services ?", "Quels sont vos tarifs ?", "Comment vous contacter ?"];

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function splitLead(text: string): { clean: string; lead: Lead | null } {
  let lead: Lead | null = null;
  const clean = text.replace(/\{[^{]*"lead"\s*:\s*true[\s\S]*?\}(?=\s*$|\s*\n)/, (m) => {
    try {
      const d = JSON.parse(m) as Lead & { lead?: boolean };
      if (d.lead) lead = { name: d.name, contact: d.contact, need: d.need };
      return "";
    } catch { return m; }
  }).trim();
  return { clean, lead };
}

export function SiteAgentClient() {
  const [url, setUrl] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [rawText, setRawText] = useState("");
  const [prompts, setPrompts] = useState<string[]>(DEFAULT_PROMPTS);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [copied, setCopied] = useState(false);
  const history = useRef<{ role: "user" | "assistant"; content: string }[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as { sources?: Source[]; prompts?: string[] } | null;
      if (saved?.sources) setSources(saved.sources);
      if (saved?.prompts?.length) setPrompts(saved.prompts);
    } catch { /* premier usage */ }
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify({ sources, prompts })); } catch { /* mode privé */ }
  }, [sources, prompts]);

  const totalChars = sources.reduce((n, s) => n + s.content.length, 0);
  const site: SiteData | null = sources.length
    ? {
        url: sources.find((s) => s.kind === "site")?.label ?? "Contenu personnalisé",
        title: sources.find((s) => s.kind === "site")?.label.replace(/^https?:\/\//, "") ?? "votre contenu",
        content: sources.map((s) => `--- SOURCE: ${s.label} ---\n${s.content}`).join("\n\n").slice(0, MAX_TOTAL),
      }
    : null;

  async function analyze() {
    const target = url.trim();
    if (!target || loading) return;
    setLoading(true); setFetchError("");
    try {
      const res = await fetch("/api/site-agent/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target.includes("://") ? target : `https://${target}` }),
      });
      const data = (await res.json().catch(() => ({}))) as { site?: SiteData; error?: string };
      if (!res.ok || !data.site) { setFetchError(data.error ?? `Erreur ${res.status}`); return; }
      setSources((prev) => [...prev.filter((s) => s.kind !== "site"), { id: uid(), kind: "site", label: data.site!.url, content: data.site!.content }]);
      setTurns([]); history.current = [];
    } catch {
      setFetchError("Pas de réponse du serveur — réessayez.");
    } finally { setLoading(false); }
  }

  function addText() {
    const content = rawText.trim();
    if (content.length < 40) { setFetchError("Collez un texte un peu plus long (vos services, tarifs, FAQ…)."); return; }
    setFetchError("");
    setSources((prev) => [...prev, { id: uid(), kind: "texte", label: `Texte ajouté (${new Date().toLocaleTimeString("fr-FR")})`, content: content.slice(0, 12_000) }]);
    setRawText("");
    setTurns([]); history.current = [];
  }

  async function addFile(file: File) {
    if (!/\.(txt|md|csv|json|html?)$/i.test(file.name)) {
      setFetchError("Fichiers acceptés ici : .txt, .md, .csv, .json, .html (texte). Pour un PDF, collez son texte dans « Texte brut ».");
      return;
    }
    const content = (await file.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (content.length < 40) { setFetchError("Ce fichier ne contient presque pas de texte lisible."); return; }
    setFetchError("");
    setSources((prev) => [...prev, { id: uid(), kind: "fichier", label: file.name, content: content.slice(0, 12_000) }]);
    setTurns([]); history.current = [];
  }

  async function send(raw?: string) {
    const question = (raw ?? text).trim();
    if (!question || busy || !site) return;
    setText(""); setBusy(true);
    history.current = [...history.current, { role: "user" as const, content: question }].slice(-12);
    setTurns((prev) => [...prev, { role: "user" as const, content: question }, { role: "assistant", content: "…", pending: true }]);
    const patch = (content: string) => setTurns((prev) => prev.map((t) => (t.pending ? { role: "assistant" as const, content } : t)));
    try {
      const res = await fetch("/api/site-agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.current, site }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) { patch(data.error ?? `Erreur ${res.status}`); return; }
      const { clean, lead } = splitLead(data.text);
      history.current = [...history.current, { role: "assistant" as const, content: clean }].slice(-12);
      patch(clean || "C'est noté ✓");
      if (lead) setLeads((prev) => [lead, ...prev]);
    } catch {
      patch("Pas de réponse du serveur — réessayez.");
    } finally { setBusy(false); }
  }

  const widgetUrl = sources.find((s) => s.kind === "site")?.label ?? "";
  const snippet = widgetUrl
    ? `<script src="https://luxora-studio-blush.vercel.app/site-agent/zin-site-agent.js" data-site="${widgetUrl}" data-api="https://luxora-studio-blush.vercel.app" data-prompts="${prompts.filter(Boolean).join(" | ")}"></script>`
    : "";

  return (
    <div className="zsa">
      <header className="zsa-head">
        <p className="zsa-kicker">🌐 Site Agent · وكيل الموقع</p>
        <h1>Un ChatGPT expert<br />de votre contenu, sur votre site.</h1>
        <p className="zsa-sub">Entraînez l&apos;agent avec <b>votre contenu</b> — site web, texte, fichiers — puis il répond aux visiteurs 24/7, uniquement à partir de ce qu&apos;il a appris, dans leur langue. Questions rapides, capture de leads, et passage à un humain quand il faut. Ce qui n&apos;est pas dans votre contenu, il le dit au lieu d&apos;inventer.</p>
      </header>

      <section className="zsa-train">
        <h2>🎓 1 · Entraîner avec votre contenu</h2>
        <form className="zsa-urlbar" onSubmit={(e) => { e.preventDefault(); void analyze(); }}>
          <input placeholder="https://votre-site.com" aria-label="Adresse de votre site" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
          <button type="submit" disabled={loading || !url.trim()}>{loading ? "Lecture…" : "🔍 Lire ce site"}</button>
        </form>

        <textarea
          className="zsa-raw"
          rows={4}
          placeholder="…ou collez votre contenu ici : services, tarifs, FAQ, horaires, conditions — tout ce que l'agent doit savoir."
          aria-label="Texte brut d'entraînement"
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
        />
        <div className="zsa-row">
          <button type="button" className="zsa-add" disabled={rawText.trim().length < 40} onClick={addText}>➕ Ajouter ce texte</button>
          <button type="button" className="zsa-add" onClick={() => fileRef.current?.click()}>📄 Ajouter un fichier (.txt, .md, .csv…)</button>
          <input ref={fileRef} type="file" accept=".txt,.md,.csv,.json,.html,.htm" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void addFile(f); }} />
        </div>
        {fetchError ? <p className="zsa-error">{fetchError}</p> : null}

        {sources.length > 0 && (
          <div className="zsa-sources">
            <b>📚 Ce que l&apos;agent a appris ({totalChars.toLocaleString("fr-FR")} caractères{sources.length > 1 ? `, ${sources.length} sources` : ""}) :</b>
            {sources.map((s) => (
              <div key={s.id} className="zsa-source">
                <span>{s.kind === "site" ? "🌐" : s.kind === "fichier" ? "📄" : "✍️"} {s.label} · {s.content.length.toLocaleString("fr-FR")} car.</span>
                <button type="button" aria-label="Retirer cette source" onClick={() => setSources((prev) => prev.filter((x) => x.id !== s.id))}>×</button>
              </div>
            ))}
            <span className="zsa-hint">Limite démo : {MAX_TOTAL.toLocaleString("fr-FR")} caractères envoyés au modèle. En production, tout le contenu est découpé et indexé (recherche par passages), sans limite pratique.</span>
          </div>
        )}

        <h2 className="zsa-train2">⚡ 2 · Questions rapides (une par ligne)</h2>
        <textarea
          className="zsa-raw"
          rows={3}
          aria-label="Questions rapides"
          value={prompts.join("\n")}
          onChange={(e) => setPrompts(e.target.value.split("\n").slice(0, 6))}
        />
      </section>

      <h2 className="zsa-train2">💬 3 · Testez comme un visiteur</h2>
      {!site ? (
        <p className="zsa-foot">Ajoutez d&apos;abord une source ci-dessus (site, texte ou fichier) — l&apos;agent n&apos;a encore rien appris, donc rien à répondre.</p>
      ) : (
        <>
          <div className="zsa-quick">
            {prompts.filter(Boolean).map((q) => (
              <button key={q} type="button" className="zsa-chip" disabled={busy} onClick={() => void send(q)}>{q}</button>
            ))}
            <button type="button" className="zsa-chip zsa-chip--human" disabled={busy} onClick={() => void send("Je veux parler à un humain")}>👤 Parler à un humain</button>
          </div>

          <div className="zsa-thread" aria-live="polite">
            {turns.length === 0 && (
              <div className="zsa-msg zsa-msg--agent">
                <b>✺ Assistant expert</b>
                <p>Salam 👋 Je connais le contenu chargé ci-dessus. Posez-moi une question — ou essayez quelque chose qui n&apos;y est pas : je dois refuser d&apos;inventer.</p>
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={t.role === "user" ? "zsa-msg zsa-msg--me" : "zsa-msg zsa-msg--agent"}>
                <b>{t.role === "user" ? "Visiteur" : "✺ Assistant expert"}</b>
                <p>{t.content}</p>
              </div>
            ))}
          </div>

          {leads.map((l, i) => (
            <div key={i} className="zsa-lead">
              <b>🎯 Lead capturé — à recontacter</b>
              <span>{[l.name, l.contact, l.need].filter(Boolean).join(" · ")}</span>
            </div>
          ))}

          <form className="zsa-bar" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <input placeholder="Question de visiteur… (donnez un nom + téléphone pour tester la capture de lead)" aria-label="Votre question" value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Envoyer">↑</button>
          </form>

          <section className="zsa-install">
            <h2>📦 4 · Installer sur votre site</h2>
            {widgetUrl ? (
              <>
                <p>Collez ce code avant <code>&lt;/body&gt;</code> — le widget relit votre site public à chaque ouverture : <b>toujours à jour, sans ré-entraînement manuel</b>. Les questions rapides ci-dessus sont incluses.</p>
                <pre className="zsa-code">{snippet}</pre>
                <button type="button" className="zsa-copy" onClick={() => { void navigator.clipboard?.writeText(snippet); setCopied(true); }}>
                  {copied ? "Copié ✓" : "📋 Copier le code"}
                </button>{" "}
                <a className="zsa-dl" href="/site-agent/zin-site-agent.js" download>⬇ zin-site-agent.js</a>
              </>
            ) : (
              <p>Ajoutez d&apos;abord votre <b>site</b> comme source (étape 1) pour générer le code du widget — le widget apprend du site public, en direct.</p>
            )}
            <p className="zsa-note">Limites honnêtes : pas de voix (chat texte), les fichiers d&apos;entraînement restent dans ce navigateur (le widget public apprend du site, pas de vos fichiers privés), et les leads capturés ici sont une démo — en production ils partent vers votre CRM/email/WhatsApp.</p>
          </section>
        </>
      )}
    </div>
  );
}
