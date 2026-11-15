"use client";

import { useEffect, useRef, useState } from "react";

import { EMPTY_CONFIG, type PersonaConfig } from "@/persona/prompt";
import "@/persona/persona.css";

type Turn = { role: "user" | "assistant"; content: string; pending?: boolean };
type Lead = { lead?: boolean; temperature?: string; budget?: string; objectif?: string; next?: string };

/* Clone Persona — l'utilisateur configure son clone (nom, activité, services,
   exemples de style, lien WhatsApp/Calendly), puis le teste comme un visiteur.
   La config vit dans le navigateur (localStorage), rien n'est stocké serveur.
   Le clone donne de la valeur, qualifie en 2 questions max, et déclenche une
   carte LEAD CHAUD quand objectif + budget sont connus. */

const STORE = "persona-clone-config-v1";

const CHIPS = [
  "Salam, chno les services dyalek ?",
  "Bghit na3ref les prix",
  "Who are you, really?",
  "Ana 3ndi boutique w bghit nzid les ventes, budget dyal 2000 DH",
];

function splitLead(text: string): { clean: string; lead: Lead | null } {
  let lead: Lead | null = null;
  const clean = text.replace(/\{[^{]*"lead"\s*:\s*true[\s\S]*?\}(?=\s*$|\s*\n)/, (m) => {
    try {
      const d = JSON.parse(m) as Lead;
      if (d.lead) lead = d;
      return "";
    } catch { return m; }
  }).trim();
  return { clean, lead };
}

export function PersonaClient() {
  const [cfg, setCfg] = useState<PersonaConfig>(EMPTY_CONFIG);
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const history = useRef<{ role: "user" | "assistant"; content: string }[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as PersonaConfig | null;
      if (saved) setCfg({ ...EMPTY_CONFIG, ...saved });
    } catch { /* config vide */ }
  }, []);

  function save(next: PersonaConfig) {
    setCfg(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* mode privé */ }
  }

  const ready = cfg.name.trim().length > 0;
  const welcome: Turn = {
    role: "assistant",
    content: ready
      ? `Salam 👋 Ana l-clone digital dyal ${cfg.name}. Goul lia chno bghiti, w ghadi njawbek b style dyalo.`
      : "Salam 👋 3mer la config dyal l-clone l-foq (smiyya, activité, services…), men be3d teste-moi comme un visiteur.",
  };
  const shown = turns.length ? turns : [welcome];

  async function send(raw?: string) {
    const question = (raw ?? text).trim();
    if (!question || busy) return;
    setText(""); setBusy(true);
    history.current = [...history.current, { role: "user" as const, content: question }].slice(-12);
    setTurns((prev) => [...(prev.length ? prev : [welcome]), { role: "user" as const, content: question }, { role: "assistant", content: "…", pending: true }]);
    const patch = (content: string) => setTurns((prev) => prev.map((t) => (t.pending ? { role: "assistant" as const, content } : t)));
    try {
      const res = await fetch("/api/persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.current, config: cfg }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) { patch(data.error ?? `Erreur ${res.status}`); return; }
      const { clean, lead } = splitLead(data.text);
      history.current = [...history.current, { role: "assistant" as const, content: clean }].slice(-12);
      patch(clean || "Tsjjel — chouf carte lead l-teht.");
      if (lead) setLeads((prev) => [lead, ...prev]);
    } catch {
      patch("Pas de réponse du serveur — réessayez.");
    } finally { setBusy(false); }
  }

  return (
    <div className="zpc">
      <header className="zpc-head">
        <p className="zpc-kicker">🧬 Clone Persona · SITIN.AI</p>
        <h1>L-clone digital dyalek,<br />kayهضر b style-k w kay-qualifier les leads.</h1>
        <p className="zpc-sub">Configurez votre clone (posts, services, lien), testez-le comme un visiteur : il donne de la valeur, pose <b>2 questions max</b> (objectif, budget), et envoie les leads chauds vers votre WhatsApp/Calendly. S&apos;il lui demande qui il est, il répond honnêtement : clone digital — la personne réelle prend le relais sur le lien.</p>
      </header>

      <section className="zpc-config">
        <h2>⚙️ Config du clone</h2>
        <div className="zpc-grid">
          <label>Nom de la personne
            <input value={cfg.name} onChange={(e) => save({ ...cfg, name: e.target.value })} placeholder="Ex : Yassine El Amrani" />
          </label>
          <label>Activité
            <input value={cfg.activity} onChange={(e) => save({ ...cfg, activity: e.target.value })} placeholder="Ex : coach business, créateur de contenu" />
          </label>
          <label className="zpc-wide">Services / offres (avec prix seulement si vous voulez les afficher)
            <textarea rows={3} value={cfg.services} onChange={(e) => save({ ...cfg, services: e.target.value })} placeholder={"Ex :\n- Coaching 1:1 — sur devis\n- Formation Instagram — 990 DH"} />
          </label>
          <label className="zpc-wide">Exemples de style (collez 2-3 de vos posts/messages — le clone imite le vibe)
            <textarea rows={4} value={cfg.style} onChange={(e) => save({ ...cfg, style: e.target.value })} placeholder={"Ex : « Chouf, l-bezness machi ḥeẓ, howa système. Ila ma 3ndekch système, 3ndek ghir tamara… »"} />
          </label>
          <label className="zpc-wide">Lien leads chauds (WhatsApp ou Calendly)
            <input value={cfg.link} onChange={(e) => save({ ...cfg, link: e.target.value })} placeholder="https://wa.me/2126XXXXXXXX" />
          </label>
        </div>
        {!ready && <p className="zpc-warn">⚠️ Au minimum le nom — sinon le clone répond en mode générique et refuse d&apos;inventer services et prix.</p>}
      </section>

      <div className="zpc-chips">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" className="zpc-chip" disabled={busy} onClick={() => void send(chip)}>{chip}</button>
        ))}
      </div>

      <div className="zpc-thread" aria-live="polite">
        {shown.map((t, i) => (
          <div key={i} className={t.role === "user" ? "zpc-msg zpc-msg--me" : "zpc-msg zpc-msg--clone"}>
            <b>{t.role === "user" ? "Visiteur" : `🧬 Clone${cfg.name ? ` de ${cfg.name}` : ""}`}</b>
            <p>{t.content}</p>
          </div>
        ))}
      </div>

      {leads.map((l, i) => (
        <div key={i} className="zpc-lead">
          <b>🔥 LEAD CHAUD — à rappeler tout de suite</b>
          <dl>
            {l.objectif ? <><dt>Objectif</dt><dd>{l.objectif}</dd></> : null}
            {l.budget ? <><dt>Budget</dt><dd>{l.budget}</dd></> : null}
            {l.next ? <><dt>Prochaine étape</dt><dd>{l.next}</dd></> : null}
          </dl>
          {cfg.link ? <a className="zpc-go" href={cfg.link} target="_blank" rel="noreferrer">Ouvrir le lien de contact →</a> : null}
        </div>
      ))}

      <form className="zpc-bar" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input placeholder="Parlez au clone comme un visiteur Instagram/WhatsApp…" aria-label="Votre message" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Envoyer">↑</button>
      </form>
      <p className="zpc-foot">En vrai déploiement (Instagram/WhatsApp via n8n ou Make) : même config, même prompt, et la carte lead part en notification immédiate. Le clone ne promet que ce qui est dans la config — et ne touche ni argent ni contrats, ça reste à la personne réelle.</p>
    </div>
  );
}
