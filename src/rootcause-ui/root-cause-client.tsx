"use client";

import { useMemo, useState } from "react";
import { formatRootCauseReport } from "@/router/root-cause";

/* /root-cause — l'interface web de l'agent Root-Cause Fixer : le visiteur
   décrit le symptôme (ou colle un extrait de log), choisit un exemple ou non,
   et l'analyse déterministe tourne ici même, dans le navigateur. Aucun ordre
   n'est envoyé à une machine : le rapport propose, l'humain dispose. */

const EXAMPLES = [
  { label: "🏭 Industriel", text: "Le moteur principal de la ligne 2 chauffe et vibre depuis ce matin, machine ID-304 à Casablanca, ça sent le chaud" },
  { label: "💻 Code — memory leak", text: "Notre API a une fuite mémoire : la heap monte sans plafonner jusqu'au crash, les sockets restent ouverts" },
  { label: "🏗️ Structure", text: "Vibration anormale dans la dalle du bâtiment B après l'installation d'une nouvelle machine, fissure fine apparue" },
  { label: "🤖 IA — drift", text: "La précision de notre modèle a chuté, dérive constatée : les faux positifs explosent depuis deux semaines" },
];

export function RootCauseClient() {
  const [symptom, setSymptom] = useState(EXAMPLES[0].text);
  const [report, setReport] = useState("");
  const [copied, setCopied] = useState(false);
  const canRun = useMemo(() => symptom.trim().length >= 8, [symptom]);

  function run() { if (canRun) setReport(formatRootCauseReport(symptom.trim())); }
  async function copy() {
    try { await navigator.clipboard.writeText(report); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* presse-papiers indisponible */ }
  }
  function save() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([report], { type: "text/markdown" }));
    a.download = "rapport-cause-racine.md"; a.click(); URL.revokeObjectURL(a.href);
  }

  return (
    <main className="rc">
      <header className="rc-hero">
        <p className="rc-kicker">LUXORA · ROOT-CAUSE FIXER</p>
        <h1>Diagnostic cause racine</h1>
        <p className="rc-sub">Un symptôme. Quatre domaines. Une cause racine — pas un pansement.</p>
        <p className="rc-lead">Décrivez la panne (usine, code, structure ou modèle IA) : l'agent détecte le domaine, classe les causes probables, déroule la chaîne des 5 Pourquoi et propose un correctif. <strong>Rien n'est appliqué tout seul</strong> — sur une machine comme sur un serveur, c'est l'humain qui valide.</p>
      </header>

      <section className="rc-panel">
        <div className="rc-examples" role="group" aria-label="Exemples">
          {EXAMPLES.map((e) => (
            <button key={e.label} onClick={() => { setSymptom(e.text); setReport(""); }}>{e.label}</button>
          ))}
        </div>
        <label className="rc-field">Symptôme (ou extrait de log / code d'alarme)
          <textarea value={symptom} onChange={(e) => setSymptom(e.target.value)} rows={4} maxLength={700} />
        </label>
        <div className="rc-actions">
          <button className="rc-go" onClick={run} disabled={!canRun}>Analyser la cause racine</button>
          {report && <button onClick={copy}>{copied ? "Copié ✓" : "Copier le rapport"}</button>}
          {report && <button onClick={save}>Télécharger (.md)</button>}
        </div>
      </section>

      {report ? (
        <article className="rc-report">
          {report.split("\n").map((line, i) => {
            if (line.startsWith("## ")) return <h2 key={i}>{line.slice(3)}</h2>;
            if (line.startsWith("### ")) return <h3 key={i}>{line.slice(4)}</h3>;
            if (line.startsWith("**") && line.endsWith("**")) return <p key={i}><strong>{line.slice(2, -2)}</strong></p>;
            if (line.startsWith("- ") || /^\d+\. /.test(line)) return <p key={i} className="rc-li">{line}</p>;
            if (line === "---") return <hr key={i} />;
            if (!line.trim()) return null;
            return <p key={i}>{line}</p>;
          })}
        </article>
      ) : (
        <p className="rc-hint">Choisissez un exemple ou décrivez votre panne, puis lancez l'analyse — le rapport s'affiche ici, prêt à copier pour le technicien, le développeur ou l'ingénieur responsable.</p>
      )}

      <footer className="rc-foot">
        Méthode : détection du domaine → causes classées par les mots du signalement → tests qui tranchent → 5 Pourquoi → correctif proposé. Le domaine industriel enchaîne sur le rapport Maintenance complet (sécurité LOTO, ordre de travail, alerte équipe). Limite ferme : aucun ordre automatique à une machine, un serveur ou un modèle en production.
      </footer>
    </main>
  );
}
