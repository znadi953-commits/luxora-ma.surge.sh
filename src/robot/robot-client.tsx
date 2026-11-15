"use client";

import { useRef, useState } from "react";

import "@/robot/robot.css";

type Intent = { goal: string; skill: string; color: string; target: string; count: number; threshold: number; safety_level: string; clarifying_question: string };
type Validation = { ok: boolean; needsConfirmation: boolean; errors: string[]; steps: string[] };

/* Robot Polyvalent — OmniBrain en simulation (Phase 1).
   L'ordre part sur /api/robot : LLM → intention, validateur déterministe → plan.
   « Exécuter » joue le plan ici, sur le convoyeur simulé, étape par étape,
   avec journal — jamais de commande moteur réelle dans cette démo. */

const EXAMPLES = [
  "Hd had l'pièces l7amra mn l convoyeur w 7ettha f l caisse l7mra",
  "Chof wach kayn chi défaut f had l'pièce",
  "3ayet l technicien ila temperature t3ellat mn 80",
  "Bda production dyal 200 pièce w 3lmni mnin tsali",
  "Nadef had l'table",
];

const SCENE = ["red", "blue", "red", "green", "blue", "red", "yellow", "green"];
const COLOR_FR: Record<string, string> = { red: "rouge", blue: "bleue", green: "verte", yellow: "jaune" };

export function RobotClient() {
  const [order, setOrder] = useState("");
  const [busy, setBusy] = useState(false);
  const [intent, setIntent] = useState<Intent | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [sorted, setSorted] = useState<string[]>([]);
  const [defect, setDefect] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  async function analyze(raw?: string) {
    const text = (raw ?? order).trim();
    if (!text || busy) return;
    setBusy(true);
    setIntent(null); setValidation(null); setConfirmed(false); setDefect(null);
    timers.current.forEach(clearTimeout);
    try {
      const res = await fetch("/api/robot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: text }),
      });
      const data = (await res.json().catch(() => ({}))) as { intent?: Intent; validation?: Validation; error?: string };
      if (!res.ok || !data.intent || !data.validation) {
        setLog([`❌ ${data.error ?? `Erreur ${res.status}`}`]);
        return;
      }
      setIntent(data.intent);
      setValidation(data.validation);
      setLog([`🧠 Intention comprise (LLM) → validateur : ${data.validation.ok ? "plan accepté" : data.validation.needsConfirmation ? "confirmation humaine requise" : "refusé"}`]);
    } catch {
      setLog(["❌ Pas de réponse du serveur."]);
    } finally {
      setBusy(false);
    }
  }

  function execute() {
    if (!intent || !validation || running) return;
    setRunning(true);
    setSorted([]); setDefect(null);
    const lines: string[] = [];
    const push = (line: string, at: number) => {
      timers.current.push(setTimeout(() => setLog((prev) => [...prev, line]), at));
    };
    let at = 300;
    validation.steps.forEach((step, i) => { push(`▸ Étape ${i + 1} — ${step}`, at); at += 700; });

    if (intent.skill === "pick_place_sort") {
      const wanted = intent.color && intent.color !== "any" ? intent.color : "red";
      const pieces = SCENE.map((c, i) => ({ c, i })).filter((p) => p.c === wanted);
      pieces.forEach((p) => {
        push(`🤖 Pièce ${COLOR_FR[p.c]} n°${p.i + 1} saisie → caisse ${COLOR_FR[p.c]}`, at); at += 650;
        timers.current.push(setTimeout(() => setSorted((prev) => [...prev, p.c]), at));
      });
      push(`✅ Terminé : ${pieces.length} pièce(s) ${COLOR_FR[wanted]} triée(s). Rapport journalisé.`, at + 300);
    } else if (intent.skill === "inspect") {
      timers.current.push(setTimeout(() => setDefect(2), at));
      push("🔍 Pièce n°3 : défaut suspect détecté (marque de surface) — photo archivée, verdict journalisé.", at + 200);
    } else if (intent.skill === "monitor_alert") {
      push(`🌡️ Lecture capteur : seuil fixé à ${intent.threshold}. Surveillance active — alerte technicien si dépassement.`, at + 200);
    } else if (intent.skill === "production_run") {
      push(`🏭 Production de ${intent.count} pièces lancée (simulation accélérée)…`, at);
      push(`✅ ${intent.count} pièces terminées — notification envoyée au demandeur. Rapport : rebuts et arrêts dans le journal.`, at + 1200);
      at += 600;
    } else if (intent.skill === "clean") {
      push("🧹 Zone nettoyée par passes — contrôle visuel final : propre. Tâche journalisée.", at + 200);
    }
    timers.current.push(setTimeout(() => setRunning(false), at + 900));
    setLog(lines);
  }

  const canRun = Boolean(intent && validation && (validation.ok || (validation.needsConfirmation && confirmed)));

  return (
    <div className="zrb">
      <header className="zrb-head">
        <p className="zrb-kicker">🦾 Robot Polyvalent · OmniBrain</p>
        <h1>Un cerveau, ay machine.<br />L&apos;ordre b darija, l&apos;exécution en sécurité.</h1>
        <p className="zrb-sub">Donnez un ordre en langage naturel : le LLM le comprend, un validateur déterministe (jamais le LLM) autorise le plan, puis l&apos;exécuteur le joue — ici en simulation Phase 1, chez vous sur ROS 2 + votre hardware.</p>
      </header>

      <div className="zrb-chips">
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" className="zrb-chip" disabled={busy} onClick={() => { setOrder(ex); void analyze(ex); }}>{ex}</button>
        ))}
      </div>

      <form className="zrb-bar" onSubmit={(e) => { e.preventDefault(); void analyze(); }}>
        <input placeholder="Écrivez un ordre au robot… (darija, français, anglais, arabe)" aria-label="Ordre au robot" value={order} onChange={(e) => setOrder(e.target.value)} />
        <button type="submit" disabled={busy || !order.trim()}>{busy ? "…" : "Analyser"}</button>
      </form>

      {intent && (
        <div className="zrb-card">
          <b>🧠 Intention (LLM)</b>
          <dl>
            <dt>Objectif</dt><dd>{intent.goal || "—"}</dd>
            <dt>Skill</dt><dd><code>{intent.skill}</code></dd>
            {intent.color ? <><dt>Couleur</dt><dd>{intent.color}</dd></> : null}
            {intent.target ? <><dt>Cible</dt><dd>{intent.target}</dd></> : null}
            {intent.count ? <><dt>Quantité dite</dt><dd>{intent.count}</dd></> : null}
            {intent.threshold ? <><dt>Seuil dit</dt><dd>{intent.threshold}</dd></> : null}
            <dt>Sécurité</dt><dd>{intent.safety_level}</dd>
          </dl>
          {intent.clarifying_question ? <p className="zrb-q">❓ {intent.clarifying_question}</p> : null}
        </div>
      )}

      {validation && (
        <div className={validation.ok ? "zrb-card zrb-card--ok" : "zrb-card zrb-card--warn"}>
          <b>{validation.ok ? "🛡️ Validateur : plan accepté" : validation.needsConfirmation ? "🛡️ Validateur : confirmation humaine requise" : "🛡️ Validateur : refusé"}</b>
          {validation.errors.map((e) => <p key={e} className="zrb-err">{e}</p>)}
          {validation.steps.length > 0 && (
            <ol className="zrb-steps">{validation.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          )}
          {validation.needsConfirmation && !confirmed && (
            <button type="button" className="zrb-confirm" onClick={() => setConfirmed(true)}>✅ Je suis l&apos;opérateur — je confirme l&apos;exécution</button>
          )}
          {canRun && (
            <button type="button" className="zrb-run" disabled={running} onClick={execute}>{running ? "Exécution…" : "▶ Exécuter (simulation)"}</button>
          )}
        </div>
      )}

      <div className="zrb-scene" aria-label="Scène simulée : convoyeur et caisses">
        <div className="zrb-conveyor">
          <span className="zrb-scene-t">Convoyeur</span>
          <div className="zrb-pieces">
            {SCENE.map((c, i) => (
              <span key={i} className={`zrb-piece zrb-piece--${c} ${defect === i ? "zrb-piece--defect" : ""}`} title={`Pièce ${i + 1}`}>{i + 1}</span>
            ))}
          </div>
        </div>
        <div className="zrb-boxes">
          {["red", "blue", "green", "yellow"].map((c) => (
            <div key={c} className={`zrb-box zrb-box--${c}`}>
              <span>Caisse {COLOR_FR[c]}</span>
              <b>{sorted.filter((s) => s === c).length}</b>
            </div>
          ))}
        </div>
      </div>

      {log.length > 0 && (
        <div className="zrb-log" aria-live="polite">
          {log.map((line, i) => <p key={i}>{line}</p>)}
        </div>
      )}

      <section className="zrb-doc">
        <h2>Comment ça s&apos;installe chez un client</h2>
        <ol>
          <li><b>Le cerveau</b> (ce code) : compréhension LLM locale ou cloud, planificateur, validateur de sécurité — aucun accès direct aux moteurs.</li>
          <li><b>Un profil hardware</b> (YAML) par machine : articulations, limites, vitesses, capteurs. Profils d&apos;exemple fournis : bras 6 axes et base mobile.</li>
          <li><b>Un driver HAL</b> par famille : ROS 2, Modbus, OPC UA, MQTT, GPIO/ESP32… Ajouter une machine = un profil + un driver, jamais réécrire le cerveau.</li>
          <li><b>Sécurité d&apos;abord</b> : arrêt d&apos;urgence matériel indépendant, superviseur temps réel, whitelist de commandes, confirmation humaine pour le risque élevé, journal d&apos;audit complet.</li>
        </ol>
        <p className="zrb-dl">
          📦 MVP installable (Python, sans dépendance) : <a href="/robot/omnibrain_mvp.py" download>omnibrain_mvp.py</a> — parseur hors-ligne par mots-clés (étiqueté comme tel), même validateur, simulateur de bras en terminal.
        </p>
        <p className="zrb-note">Phase 1 = simulation (cette page). Phase 2 = bras réel basse coût + caméra. Phase 3 = deuxième machine par simple profil HAL. Rien de physique ne bouge depuis cette démo.</p>
      </section>
    </div>
  );
}
