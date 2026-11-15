"use client";

import { useRef, useState } from "react";

import "@/production/production.css";

type Turn = { role: "user" | "assistant"; content: string; pending?: boolean };
type Record_ = {
  ticket?: boolean; production?: boolean; stock?: boolean; escalate?: boolean;
  machine?: string; probleme?: string; urgence?: string; equipe?: string;
  pieces?: number; rebuts?: number; arrets?: string;
  piece?: string; quantite?: string; note?: string; reason?: string;
};

/* La page de l'agent production : l'ouvrier parle (ici il écrit, sur WhatsApp c'est
   un vocal transcrit), l'agent structure, et la confirmation produit le ticket /
   le log / l'alerte stock — les mêmes blocs JSON que n8n écrit dans Sheets. */

const WELCOME =
  "Salam 👋 Ana agent production w maintenance. Sift panne, chiffres dyal production, wla pièce ghadi tsali — ana ghadi nسجّل kolchi مرتب.\n\nChno 3ndek daba ?";

const CHIPS = [
  "Machine 3 wqfat, kayn skhana f l moteur",
  "Sjjlt 480 pièce had l'équipe, w 12 rebuts",
  "Bqa 2 courroies, khassna ncommandiw",
  "Imta maintenance dyal machine 3 ?",
];

function splitRecords(text: string): { clean: string; records: Record_[] } {
  const records: Record_[] = [];
  const clean = text.replace(/\{[^{]*"(?:ticket|production|stock|escalate)"[\s\S]*?\}(?=\s*$|\s*\n)/gm, (m) => {
    try {
      const data = JSON.parse(m) as Record_;
      if (data.ticket || data.production || data.stock || data.escalate) records.push(data);
      return "";
    } catch {
      return m;
    }
  }).trim();
  return { clean, records };
}

export function ProductionClient() {
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", content: WELCOME }]);
  const [busy, setBusy] = useState(false);
  const [records, setRecords] = useState<Record_[]>([]);
  const [copied, setCopied] = useState(false);
  const history = useRef<{ role: "user" | "assistant"; content: string }[]>([]);

  async function send(raw?: string) {
    const question = (raw ?? text).trim();
    if (!question || busy) return;
    setText("");
    setBusy(true);
    history.current = [...history.current, { role: "user" as const, content: question }].slice(-12);
    setTurns((prev) => [...prev, { role: "user" as const, content: question }, { role: "assistant", content: "…", pending: true }]);
    const patch = (content: string) =>
      setTurns((prev) => prev.map((t) => (t.pending ? { role: "assistant" as const, content } : t)));
    try {
      const res = await fetch("/api/production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.current }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        patch(data.error ?? `Ça n'a pas marché (${res.status}). Réessayez.`);
        return;
      }
      const { clean, records: out } = splitRecords(data.text);
      history.current = [...history.current, { role: "assistant" as const, content: clean }].slice(-12);
      patch(clean || "Tsjjel — chouf l-ticket l-teht.");
      if (out.length) setRecords((prev) => [...out, ...prev]);
    } catch {
      patch("Pas de réponse du serveur — vérifiez la connexion et réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="zpm">
      <header className="zpm-head">
        <p className="zpm-kicker">🏭 Production &amp; Maintenance</p>
        <h1>L&apos;ouvrier kayصيّفت vocal,<br />l&apos;agent kayسجّل w kayنبّه.</h1>
        <p className="zpm-sub">Pour usines et ateliers : déclaration de panne en darija → ticket structuré (machine, problème, urgence, équipe), alerte au technicien, production dans Sheets, rapport quotidien au manager. Essayez ici comme un opérateur.</p>
      </header>

      <p className="zpm-demo">Démo : la liste des machines et le planning de maintenance de l&apos;usine ne sont pas remplis — l&apos;agent le dit au lieu d&apos;inventer.</p>

      <div className="zpm-chips">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" className="zpm-chip" disabled={busy} onClick={() => void send(chip)}>{chip}</button>
        ))}
      </div>

      <div className="zpm-thread" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "zpm-msg zpm-msg--me" : "zpm-msg zpm-msg--agent"}>
            <b>{t.role === "user" ? "Opérateur" : "🏭 Agent production"}</b>
            <p>{t.content}</p>
          </div>
        ))}
      </div>

      {records.map((r, i) => (
        <div key={i} className={r.escalate || r.urgence === "haute" ? "zpm-ticket zpm-ticket--urgent" : "zpm-ticket"}>
          {r.ticket && (
            <>
              <b>🎫 Ticket panne {r.urgence ? `· urgence ${r.urgence}` : ""}</b>
              <dl>
                {r.machine ? <><dt>Machine</dt><dd>{r.machine}</dd></> : null}
                {r.probleme ? <><dt>Problème</dt><dd>{r.probleme}</dd></> : null}
                {r.equipe ? <><dt>Équipe</dt><dd>{r.equipe}</dd></> : null}
              </dl>
            </>
          )}
          {r.production && (
            <>
              <b>📊 Production enregistrée</b>
              <dl>
                {r.equipe ? <><dt>Équipe</dt><dd>{r.equipe}</dd></> : null}
                {typeof r.pieces === "number" ? <><dt>Pièces</dt><dd>{r.pieces}</dd></> : null}
                {typeof r.rebuts === "number" ? <><dt>Rebuts</dt><dd>{r.rebuts}</dd></> : null}
                {r.arrets ? <><dt>Arrêts</dt><dd>{r.arrets}</dd></> : null}
              </dl>
            </>
          )}
          {r.stock && (
            <>
              <b>🔩 Alerte stock</b>
              <dl>
                {r.piece ? <><dt>Pièce</dt><dd>{r.piece}</dd></> : null}
                {r.quantite ? <><dt>Quantité</dt><dd>{r.quantite}</dd></> : null}
                {r.note ? <><dt>Note</dt><dd>{r.note}</dd></> : null}
              </dl>
            </>
          )}
          {r.escalate && <p className="zpm-note">🚨 Technicien alerté{r.reason ? ` — ${r.reason}` : ""}. Si le technicien ne répond pas en 15 min, n8n relance (escalade).</p>}
          <button
            type="button"
            className="zpm-copy"
            onClick={() => {
              void navigator.clipboard?.writeText(JSON.stringify(r, null, 2));
              setCopied(true);
            }}
          >
            {copied ? "Copié ✓" : "📋 Copier"}
          </button>
        </div>
      ))}

      <form className="zpm-bar" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input
          placeholder="Écrivez comme un opérateur… (darija, français ou anglais)"
          aria-label="Écrivez comme un opérateur"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Envoyer">↑</button>
      </form>
      <p className="zpm-foot">Sur WhatsApp : le vocal est transcrit (Whisper), le ticket part au technicien, et le manager reçoit le rapport du jour — même prompt, workflow n8n.</p>
    </div>
  );
}
