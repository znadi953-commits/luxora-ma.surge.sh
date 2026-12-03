"use client";

import { useRef, useState } from "react";

import { SECTORS, SECTOR_LABELS, type Sector } from "@/receptionniste/prompt";
import { AiTransparencyBar, WhatsAppHandoffButton } from "@/handoff/human-handoff";

import "@/receptionniste/receptionniste.css";

type Turn = { role: "user" | "assistant"; content: string; pending?: boolean };
type Booking = { booking?: boolean; escalate?: boolean; service?: string; name?: string; phone?: string; when?: string; reason?: string };

/* La page de la réceptionniste : on choisit le métier, on lui parle comme sur WhatsApp,
   et quand le client confirme, le JSON de réservation devient un ticket de rendez-vous.
   Les rappels 24h/2h et Google Calendar vivent dans le workflow n8n (même prompt). */

const WELCOME =
  "Salam 👋 Ana la réceptionniste. Ghadi nعاونك تحجز rendez-vous wla njawbek 3la ay question.\n\nChno bghiti daba ?";

const CHIPS = [
  "Bghit نحجز rendez-vous",
  "Chno hiya les horaires dyalkom ?",
  "Bghit نبدل le rendez-vous dyali",
  "3ndi وجع بزاف, c'est urgent",
];

function splitOutput(text: string): { clean: string; data: Booking | null } {
  const match = text.match(/\{[\s\S]*"(?:booking|escalate)"[\s\S]*\}/);
  if (!match) return { clean: text, data: null };
  try {
    const data = JSON.parse(match[0]) as Booking;
    if (data.booking || data.escalate) return { clean: text.replace(match[0], "").trim(), data };
  } catch { /* pas un JSON valide : texte tel quel */ }
  return { clean: text, data: null };
}

export function ReceptionnisteClient() {
  const [sector, setSector] = useState<Sector>("dentiste");
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", content: WELCOME }]);
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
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
      const res = await fetch("/api/receptionniste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.current, sector }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        patch(data.error ?? `Ça n'a pas marché (${res.status}). Réessayez.`);
        return;
      }
      const { clean, data: out } = splitOutput(data.text);
      history.current = [...history.current, { role: "assistant" as const, content: clean }].slice(-12);
      patch(clean || "C'est noté — regardez le ticket ci-dessous.");
      if (out) setBooking(out);
    } catch {
      patch("Pas de réponse du serveur — vérifiez la connexion et réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="zrw">
      <header className="zrw-head">
        <p className="zrw-kicker">📅 Réceptionniste WhatsApp</p>
        <h1>Réceptionniste kayجاوب 24/7,<br />w kayحجز les rendez-vous.</h1>
        <p className="zrw-sub">Pour cliniques, dentistes, salons et auto-écoles — réponses en darija (écrit + notes vocales sur WhatsApp), rendez-vous, rappels 24h et 2h, et humain en cas d&apos;urgence. Essayez la démo ici, comme un client.</p>
      </header>

      <div className="zrw-sectors" role="tablist" aria-label="Secteur">
        {SECTORS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={sector === s}
            className={sector === s ? "zrw-sector zrw-sector--on" : "zrw-sector"}
            onClick={() => setSector(s)}
          >
            {SECTOR_LABELS[s]}
          </button>
        ))}
      </div>
      <p className="zrw-demo">Démo : les prix, horaires et adresse du commerce ne sont pas remplis ici — l&apos;agent le dit au lieu d&apos;inventer, et prend le nom et le numéro.</p>

      <div className="zrw-chips">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" className="zrw-chip" disabled={busy} onClick={() => void send(chip)}>{chip}</button>
        ))}
      </div>

      <div style={{ margin: "14px 0 8px" }}>
        <AiTransparencyBar
          channel="receptionniste"
          contextLabel={`Réceptionniste · ${SECTOR_LABELS[sector]}`}
          turns={turns.filter((t) => !t.pending)}
          metadata={{
            Secteur: SECTOR_LABELS[sector],
            Service: booking?.service,
            Nom: booking?.name,
            Téléphone: booking?.phone,
            Créneau: booking?.when,
            Motif: booking?.reason,
          }}
          urgent={Boolean(booking?.escalate)}
        />
      </div>

      <div className="zrw-thread" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "zrw-msg zrw-msg--me" : "zrw-msg zrw-msg--agent"}>
            <b>{t.role === "user" ? "Client" : "📅 Réceptionniste"}</b>
            <p>{t.content}</p>
          </div>
        ))}
      </div>

      {booking?.booking && (
        <div className="zrw-ticket">
          <b>🎫 Rendez-vous noté · {SECTOR_LABELS[sector]}</b>
          <dl>
            {booking.service ? <><dt>Service</dt><dd>{booking.service}</dd></> : null}
            {booking.name ? <><dt>Nom</dt><dd>{booking.name}</dd></> : null}
            {booking.phone ? <><dt>Téléphone</dt><dd>{booking.phone}</dd></> : null}
            {booking.when ? <><dt>Quand</dt><dd>{booking.when}</dd></> : null}
            <dt>Rappels</dt><dd>24h et 2h avant (WhatsApp)</dd>
          </dl>
          <button
            type="button"
            className="zrw-copy"
            onClick={() => {
              void navigator.clipboard?.writeText(JSON.stringify({ ...booking, sector }, null, 2));
              setCopied(true);
            }}
          >
            {copied ? "Copié ✓" : "📋 Copier le rendez-vous"}
          </button>
          <p className="zrw-note">Sur WhatsApp, ce même bloc crée l&apos;événement Google Calendar via n8n et programme les deux rappels.</p>
        </div>
      )}
      {booking?.escalate && (
        <div className="zrw-ticket zrw-ticket--urgent">
          <b>🚨 Transféré à un humain</b>
          {booking.reason ? <p>{booking.reason}</p> : null}
          <p className="zrw-note">L&apos;équipe du commerce prend le relais — en urgence réelle médicale, appelez le 15 (SAMU) ou rendez-vous aux urgences.</p>
          <WhatsAppHandoffButton
            channel="receptionniste"
            contextLabel={`Réceptionniste · ${SECTOR_LABELS[sector]}`}
            turns={turns.filter((t) => !t.pending)}
            metadata={{
              Secteur: SECTOR_LABELS[sector],
              Motif: booking.reason,
              Service: booking.service,
              Nom: booking.name,
              Téléphone: booking.phone,
            }}
            urgent
            variant="banner"
          />
        </div>
      )}

      <form className="zrw-bar" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input
          placeholder="Écrivez comme un client… (darija, français ou anglais)"
          aria-label="Écrivez comme un client"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Envoyer">↑</button>
      </form>
      <p className="zrw-foot">Pack proposé aux commerces : setup + abonnement mensuel (maintenance, WhatsApp, rappels) — le détail commercial se règle avec chaque commerce, rien n&apos;est inventé ici.</p>
    </div>
  );
}
