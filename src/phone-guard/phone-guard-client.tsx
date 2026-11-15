"use client";

import { useRef, useState } from "react";

import "@/phone-guard/phone-guard.css";

type Turn = { role: "user" | "assistant"; content: string; pending?: boolean };
type Ticket = { escalate?: boolean; urgency?: string; device?: string; issue?: string; name?: string; phone?: string; city?: string };

/* Phone Guard — la page de l'agent sécurité téléphone.
   Chaque message part sur /api/phone-guard (routeChatComplete) ; le bloc JSON
   d'escalade, quand l'agent l'émet, est retiré du texte et montré comme ticket. */

const WELCOME =
  "Salam 👋 Ana Phone Guard, ghadi nعاونك bchwiya. Awel haja: ma عمرك tصيّفت liya mot de passe, code SMS (OTP) wla numéro de carte — ana ma ghadi nطلبهومش منك أبداً.\n\nChno waقع l téléphone dyalek ?";

const CHIPS = [
  "Téléphone dyali kaybane mpirater (applications ghariba, batterie katkhwed بسرعة)",
  "WhatsApp dyali tdخل ليه شي واحد آخر",
  "Téléphone tسرق liya wla ضاع",
  "وصلني SMS مشبوه فيه lien dyal la livraison",
  "Bghit nحمي téléphone dyali (prévention)",
];

function splitTicket(text: string): { clean: string; ticket: Ticket | null } {
  const match = text.match(/\{[\s\S]*"escalate"[\s\S]*\}/);
  if (!match) return { clean: text, ticket: null };
  try {
    const ticket = JSON.parse(match[0]) as Ticket;
    if (ticket.escalate) return { clean: text.replace(match[0], "").trim(), ticket };
  } catch { /* pas un JSON valide : on laisse le texte tel quel */ }
  return { clean: text, ticket: null };
}

export function PhoneGuardClient() {
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", content: WELCOME }]);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [copied, setCopied] = useState(false);
  const history = useRef<{ role: "user" | "assistant"; content: string }[]>([]);

  async function send(raw?: string) {
    const question = (raw ?? text).trim();
    if (!question || busy) return;
    setText("");
    setBusy(true);
    history.current = [...history.current, { role: "user" as const, content: question }].slice(-10);
    setTurns((prev) => [...prev, { role: "user" as const, content: question }, { role: "assistant", content: "…", pending: true }]);
    const patch = (content: string) =>
      setTurns((prev) => prev.map((t) => (t.pending ? { role: "assistant" as const, content } : t)));
    try {
      const res = await fetch("/api/phone-guard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.current }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        patch(data.error ?? `Ça n'a pas marché (${res.status}). Réessayez.`);
        return;
      }
      const { clean, ticket: found } = splitTicket(data.text);
      history.current = [...history.current, { role: "assistant" as const, content: clean }].slice(-10);
      patch(clean || "Ghadi nkammel mعak — chوف ticket l-teht.");
      if (found) setTicket(found);
    } catch {
      patch("Pas de réponse du serveur — vérifiez la connexion et réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="zpg">
      <header className="zpg-head">
        <p className="zpg-kicker">🛡️ Phone Guard</p>
        <h1>Téléphone mpirater ? Compte مسروق ?<br />Parlez, on règle ça bchwiya.</h1>
        <p className="zpg-sub">Support sécurité téléphone — Darija, français ou anglais. Jamais de mot de passe, jamais de code SMS : si quelqu&apos;un vous les demande, c&apos;est une arnaque.</p>
      </header>

      <div className="zpg-chips">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" className="zpg-chip" disabled={busy} onClick={() => void send(chip)}>{chip}</button>
        ))}
      </div>

      <div className="zpg-thread" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "zpg-msg zpg-msg--me" : "zpg-msg zpg-msg--agent"}>
            <b>{t.role === "user" ? "Vous" : "🛡️ Phone Guard"}</b>
            <p>{t.content}</p>
          </div>
        ))}
      </div>

      {ticket && (
        <div className="zpg-ticket">
          <b>🎫 Ticket technicien {ticket.urgency ? `· ${ticket.urgency}` : ""}</b>
          <dl>
            {ticket.device ? <><dt>Appareil</dt><dd>{ticket.device}</dd></> : null}
            {ticket.issue ? <><dt>Problème</dt><dd>{ticket.issue}</dd></> : null}
            {ticket.name ? <><dt>Nom</dt><dd>{ticket.name}</dd></> : null}
            {ticket.phone ? <><dt>Téléphone</dt><dd>{ticket.phone}</dd></> : null}
            {ticket.city ? <><dt>Ville</dt><dd>{ticket.city}</dd></> : null}
          </dl>
          <button
            type="button"
            className="zpg-copy"
            onClick={() => {
              void navigator.clipboard?.writeText(JSON.stringify({ ...ticket, escalate: true }, null, 2));
              setCopied(true);
            }}
          >
            {copied ? "Copié ✓" : "📋 Copier le ticket"}
          </button>
          <p className="zpg-ticket-note">Ce ticket est prêt à transmettre au technicien (le workflow n8n Phone Guard l&apos;enregistre automatiquement quand il est branché).</p>
        </div>
      )}

      <form className="zpg-bar" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input
          placeholder="Écrivez votre problème… (Darija, français ou anglais)"
          aria-label="Écrivez votre problème"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Envoyer">↑</button>
      </form>
      <p className="zpg-foot">Urgence (argent retiré, compte utilisé par un autre, téléphone volé) : mode avion, changez les mots de passe depuis un AUTRE appareil sûr, appelez la banque, puis revenez ici.</p>
    </div>
  );
}
