"use client";

import { useRef, useState } from "react";

import { PROFILES, PROFILE_LABELS, type LocativeProfile } from "@/locative/prompt";

import "@/locative/locative.css";

type Turn = { role: "user" | "assistant"; content: string; pending?: boolean };
type Rec = {
  ticket?: boolean; menage?: boolean; paiement?: boolean; escalate?: boolean;
  type?: string; urgence?: string; bien?: string; description?: string; date?: string; heure?: string;
  montant?: string; periode?: string; reason?: string;
};

/* Gestion locative & syndic — la démo : on choisit son profil, on parle comme sur
   WhatsApp, et les confirmations produisent ticket de panne, ménage programmé ou
   paiement enregistré — les mêmes blocs JSON que n8n écrit dans Sheets. */

const WELCOME = "Salam 👋 Ana assistant dyal gestion locative. Ghadi nعاونك: panne, loyer, check-in, ménage wla charges.\n\nChno bghiti daba ?";

const CHIPS = [
  "Ma kaynch l ma f dar, c'est urgent",
  "Bghit nprogrammer ménage bin les invités",
  "Chno howa code dyal l bab l check-in ?",
  "Rappel: l loyer dyal had chahr",
];

function splitRecords(text: string): { clean: string; records: Rec[] } {
  const records: Rec[] = [];
  const clean = text.replace(/\{[^{]*"(?:ticket|menage|paiement|escalate)"[\s\S]*?\}(?=\s*$|\s*\n)/gm, (m) => {
    try {
      const d = JSON.parse(m) as Rec;
      if (d.ticket || d.menage || d.paiement || d.escalate) records.push(d);
      return "";
    } catch { return m; }
  }).trim();
  return { clean, records };
}

export function LocativeClient() {
  const [profile, setProfile] = useState<LocativeProfile>("locataire");
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", content: WELCOME }]);
  const [busy, setBusy] = useState(false);
  const [records, setRecords] = useState<Rec[]>([]);
  const [copied, setCopied] = useState(false);
  const history = useRef<{ role: "user" | "assistant"; content: string }[]>([]);

  async function send(raw?: string) {
    const question = (raw ?? text).trim();
    if (!question || busy) return;
    setText(""); setBusy(true);
    history.current = [...history.current, { role: "user" as const, content: question }].slice(-12);
    setTurns((prev) => [...prev, { role: "user" as const, content: question }, { role: "assistant", content: "…", pending: true }]);
    const patch = (content: string) => setTurns((prev) => prev.map((t) => (t.pending ? { role: "assistant" as const, content } : t)));
    try {
      const res = await fetch("/api/locative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.current, profile }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) { patch(data.error ?? `Erreur ${res.status}`); return; }
      const { clean, records: out } = splitRecords(data.text);
      history.current = [...history.current, { role: "assistant" as const, content: clean }].slice(-12);
      patch(clean || "Tsjjel — chouf l-teht.");
      if (out.length) setRecords((prev) => [...out, ...prev]);
    } catch {
      patch("Pas de réponse du serveur — réessayez.");
    } finally { setBusy(false); }
  }

  return (
    <div className="zlo">
      <header className="zlo-head">
        <p className="zlo-kicker">🏠 Gestion Locative &amp; Syndic</p>
        <h1>Pannes, loyers, check-in —<br />kolchi 3la WhatsApp, b darija.</h1>
        <p className="zlo-sub">Pour propriétaires, conciergeries Airbnb et syndics de résidence : le locataire envoie un message ou un vocal, l&apos;agent ouvre le ticket, alerte l&apos;artisan, rappelle le loyer avec politesse et tient les registres.</p>
      </header>

      <div className="zlo-sectors" role="tablist" aria-label="Profil">
        {PROFILES.map((p) => (
          <button key={p} type="button" role="tab" aria-selected={profile === p} className={profile === p ? "zlo-sector zlo-sector--on" : "zlo-sector"} onClick={() => setProfile(p)}>
            {PROFILE_LABELS[p]}
          </button>
        ))}
      </div>
      <p className="zlo-demo">Démo : loyers, codes de porte et artisans du gestionnaire ne sont pas remplis — l&apos;agent le dit au lieu d&apos;inventer.</p>

      <div className="zlo-chips">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" className="zlo-chip" disabled={busy} onClick={() => void send(chip)}>{chip}</button>
        ))}
      </div>

      <div className="zlo-thread" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "zlo-msg zlo-msg--me" : "zlo-msg zlo-msg--agent"}>
            <b>{t.role === "user" ? "Vous" : "🏠 Assistant locatif"}</b>
            <p>{t.content}</p>
          </div>
        ))}
      </div>

      {records.map((r, i) => (
        <div key={i} className={r.escalate || r.urgence === "haute" ? "zlo-ticket zlo-ticket--urgent" : "zlo-ticket"}>
          {r.ticket && (<><b>🎫 Ticket panne {r.urgence ? `· urgence ${r.urgence}` : ""}</b>
            <dl>{r.type ? <><dt>Type</dt><dd>{r.type}</dd></> : null}{r.bien ? <><dt>Bien</dt><dd>{r.bien}</dd></> : null}{r.description ? <><dt>Description</dt><dd>{r.description}</dd></> : null}</dl></>)}
          {r.menage && (<><b>🧹 Ménage programmé</b>
            <dl>{r.bien ? <><dt>Bien</dt><dd>{r.bien}</dd></> : null}{r.date ? <><dt>Date</dt><dd>{r.date}</dd></> : null}{r.heure ? <><dt>Heure</dt><dd>{r.heure}</dd></> : null}</dl></>)}
          {r.paiement && (<><b>💰 Paiement enregistré</b>
            <dl>{r.bien ? <><dt>Bien</dt><dd>{r.bien}</dd></> : null}{r.montant ? <><dt>Montant</dt><dd>{r.montant}</dd></> : null}{r.periode ? <><dt>Période</dt><dd>{r.periode}</dd></> : null}</dl>
            <p className="zlo-note">La quittance part au locataire depuis ce bloc (n8n).</p></>)}
          {r.escalate && <p className="zlo-note">🚨 Gestionnaire alerté{r.reason ? ` — ${r.reason}` : ""}.</p>}
          <button type="button" className="zlo-copy" onClick={() => { void navigator.clipboard?.writeText(JSON.stringify({ ...r, profile }, null, 2)); setCopied(true); }}>
            {copied ? "Copié ✓" : "📋 Copier"}
          </button>
        </div>
      ))}

      <form className="zlo-bar" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input placeholder="Écrivez comme un locataire, un invité, un résident…" aria-label="Votre message" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Envoyer">↑</button>
      </form>
      <p className="zlo-foot">Sur WhatsApp : le vocal est transcrit, le ticket part à l&apos;artisan, et le propriétaire reçoit le rapport du mois — même prompt, workflow n8n.</p>
    </div>
  );
}
