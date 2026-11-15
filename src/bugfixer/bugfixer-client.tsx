"use client";

import { useState } from "react";

import type { BugMode } from "@/bugfixer/prompt";
import "@/bugfixer/bugfixer.css";

type Cmd = { command?: string; expected_before?: string; expected_after?: string };
type Finding = { severity?: string; where?: string; problem?: string; why?: string };
type Report = {
  // fixer
  status?: string; reproduction_seen?: string; root_cause?: string; is_hypothesis?: boolean;
  evidence?: string[]; minimal_fix?: string; fix_files?: string[];
  verification_commands?: Cmd[]; fake_fix_warnings?: string[]; risks?: string[]; missing_info?: string[];
  // reviewer
  verdict?: string; cause_explains_failure?: string; cause_or_symptom?: string;
  findings?: Finding[]; checked?: string[]; commands_to_run?: string[]; could_not_verify?: string[];
};

/* Bug Fixer Agent — le pack rendu utilisable sur le web : on colle l'erreur et
   le code, l'agent suit la méthode du pack (orienter, reproduire, cause,
   fix minimal) et rend le rapport structuré. Il n'a ni terminal ni repo ici :
   il ne dit jamais « corrigé » — la preuve se fait avec ses commandes.
   Le Fix Reviewer relit ensuite le fix, sans pouvoir le modifier. */

const SAMPLE_BUG = `Bug: le panier affiche un total faux quand on applique un code promo.

Error (console):
TypeError: Cannot read properties of undefined (reading 'toFixed')
    at CartTotal (src/cart/CartTotal.tsx:18:22)

Code concerné:
\`\`\`tsx
// src/cart/pricing.ts
export function totalWithPromo(items, promo) {
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  if (promo) {
    return subtotal - promo.discount; // promo vient de l'API: { code, percent }
  }
  return subtotal;
}
// src/cart/CartTotal.tsx ligne 18:
const total = totalWithPromo(items, promo);
return <p>{total.toFixed(2)} MAD</p>;
\`\`\`
L'API renvoie le promo sous forme { code: "SOLDES10", percent: 10 }.`;

function List({ items }: { items?: string[] }) {
  if (!items || !items.filter(Boolean).length) return null;
  return <ul>{items.filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

export function BugFixerClient() {
  const [mode, setMode] = useState<BugMode>("fixer");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  async function analyze() {
    if (busy || text.trim().length < 40) return;
    setBusy(true); setError(""); setReport(null);
    try {
      const res = await fetch("/api/bug-fixer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, mode }),
      });
      const data = (await res.json().catch(() => ({}))) as { report?: Report; error?: string };
      if (!res.ok || !data.report) { setError(data.error ?? `Erreur ${res.status}`); return; }
      setReport(data.report);
    } catch {
      setError("Pas de réponse du serveur — réessayez.");
    } finally { setBusy(false); }
  }

  const verdict = report?.verdict ?? "";
  return (
    <div className="zbf">
      <header className="zbf-head">
        <p className="zbf-kicker">🐛 Bug Fixer Agent · Pack développeur</p>
        <h1>Men l-erreur hta l-fix,<br />b la preuve — ماشي b l-khda3.</h1>
        <p className="zbf-sub">Reproduce → root cause → fix minimal → preuve. Collez l&apos;erreur et le code : l&apos;agent suit la méthode du pack et rend un rapport structuré. Ici il n&apos;a <b>ni terminal ni repo</b> : il ne dira jamais « corrigé » — vous prouvez avec ses commandes. L&apos;agent autonome complet tourne dans Claude Code / Cursor (fichiers à télécharger plus bas).</p>
      </header>

      <div className="zbf-modes" role="tablist" aria-label="Mode">
        <button type="button" role="tab" aria-selected={mode === "fixer"} className={mode === "fixer" ? "zbf-mode zbf-mode--on" : "zbf-mode"} onClick={() => { setMode("fixer"); setReport(null); }}>
          🔧 Bug Fixer — analyser un bug
        </button>
        <button type="button" role="tab" aria-selected={mode === "reviewer"} className={mode === "reviewer" ? "zbf-mode zbf-mode--on" : "zbf-mode"} onClick={() => { setMode("reviewer"); setReport(null); }}>
          🔍 Fix Reviewer — relire un fix
        </button>
      </div>

      <div className="zbf-actions">
        <button type="button" className="zbf-chip" onClick={() => setText(SAMPLE_BUG)}>📄 Exemple : total du panier faux + crash</button>
      </div>

      <textarea
        className="zbf-input"
        placeholder={mode === "fixer"
          ? "Collez l'erreur complète (message, stack trace), comment la déclencher, et le code concerné…"
          : "Collez le bug d'origine, le rapport du fix et/ou le diff à relire…"}
        aria-label="Bug ou fix à analyser"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={13}
      />
      <button type="button" className="zbf-analyze" disabled={busy || text.trim().length < 40} onClick={() => void analyze()}>
        {busy ? "Analyse en cours…" : mode === "fixer" ? "🐛 Analyser le bug" : "🔍 Relire le fix"}
      </button>
      {error ? <p className="zbf-error">{error}</p> : null}

      {report && mode === "fixer" && (
        <div className="zbf-report">
          <div className={`zbf-status zbf-status--${report.status ?? ""}`}>
            {report.status === "cause_found" ? "🎯 Cause trouvée — fix proposé, à prouver chez vous" : report.status === "need_more_info" ? "❓ Il manque des informations" : "👀 Non reproductible dans cette session (pas de terminal)"}
            {report.is_hypothesis ? <span> · cause = hypothèse, pas encore prouvée</span> : null}
          </div>
          {report.missing_info && report.missing_info.filter(Boolean).length > 0 && (<>
            <h3>❓ Ce qu&apos;il manque</h3><List items={report.missing_info} />
          </>)}
          <h3>🧭 Root cause</h3>
          <p>{report.root_cause}</p>
          {report.reproduction_seen ? (<><h3>🔁 Reproduction (telle que décrite)</h3><p>{report.reproduction_seen}</p></>) : null}
          {report.evidence && report.evidence.filter(Boolean).length > 0 && (<><h3>📌 Preuves dans ce que vous avez collé</h3><List items={report.evidence} /></>)}
          {report.minimal_fix ? (<>
            <h3>🔧 Fix minimal proposé</h3>
            <pre className="zbf-code">{report.minimal_fix}</pre>
            <List items={report.fix_files} />
          </>) : null}
          {report.verification_commands && report.verification_commands.length > 0 && (<>
            <h3>✅ Preuve : commandes à lancer chez vous</h3>
            <div className="zbf-cmds">
              {report.verification_commands.map((c, i) => (
                <div key={i} className="zbf-cmd">
                  <code>{c.command}</code>
                  {c.expected_before ? <span>Avant : {c.expected_before}</span> : null}
                  {c.expected_after ? <span>Après : {c.expected_after}</span> : null}
                </div>
              ))}
            </div>
          </>)}
          {report.fake_fix_warnings && report.fake_fix_warnings.filter(Boolean).length > 0 && (<><h3>🚫 Faux fixes à éviter ici</h3><List items={report.fake_fix_warnings} /></>)}
          {report.risks && report.risks.filter(Boolean).length > 0 && (<><h3>⚠️ Risques et suites</h3><List items={report.risks} /></>)}
        </div>
      )}

      {report && mode === "reviewer" && (
        <div className="zbf-report">
          <div className={`zbf-status zbf-status--${verdict === "Approve" ? "cause_found" : verdict === "Reject" ? "reject" : "hypo"}`}>
            {verdict === "Approve" ? "✅ Approve" : verdict === "Reject" ? "⛔ Reject" : "📝 Approve with notes"}
          </div>
          {report.cause_explains_failure ? (<><h3>🧭 La cause explique-t-elle l&apos;erreur ?</h3><p>{report.cause_explains_failure}</p></>) : null}
          {report.cause_or_symptom ? (<><h3>🎯 Cause ou symptôme ?</h3><p>{report.cause_or_symptom}</p></>) : null}
          {report.findings && report.findings.length > 0 && (<>
            <h3>🚩 Findings</h3>
            <div className="zbf-cmds">
              {report.findings.map((f, i) => (
                <div key={i} className={`zbf-cmd zbf-cmd--${f.severity === "blocking" ? "block" : "note"}`}>
                  <b>{f.severity === "blocking" ? "⛔ Bloquant" : "📝 Note"}{f.where ? ` — ${f.where}` : ""}</b>
                  <span>{f.problem}</span>
                  {f.why ? <span>{f.why}</span> : null}
                </div>
              ))}
            </div>
          </>)}
          {report.checked && report.checked.filter(Boolean).length > 0 && (<><h3>👀 Ce qui a été vérifié (dans le texte collé)</h3><List items={report.checked} /></>)}
          {report.commands_to_run && report.commands_to_run.filter(Boolean).length > 0 && (<>
            <h3>✅ Commandes à lancer pour prouver</h3>
            <div className="zbf-cmds">{report.commands_to_run.filter(Boolean).map((c, i) => <div key={i} className="zbf-cmd"><code>{c}</code></div>)}</div>
          </>)}
          {report.could_not_verify && report.could_not_verify.filter(Boolean).length > 0 && (<><h3>❔ Non vérifiable ici</h3><List items={report.could_not_verify} /></>)}
        </div>
      )}

      <section className="zbf-pack">
        <h2>📦 L&apos;agent autonome complet (terminal)</h2>
        <p>Sur le web, pas de terminal. Dans <b>Claude Code</b> ou <b>Cursor</b>, les mêmes prompts deviennent des agents qui lisent votre repo, lancent les tests et prouvent le fix :</p>
        <ol>
          <li>Téléchargez les 3 fichiers, mettez <code>bug-fixer.md</code> et <code>fix-reviewer.md</code> dans <code>.claude/agents/</code> de votre repo (ou <code>~/.claude/agents/</code> pour tous vos projets), et <code>settings.json</code> dans <code>.claude/</code> (filet de sécurité : push/reset/clean interdits).</li>
          <li>Redémarrez l&apos;outil, puis : <code>Use the bug-fixer subagent to fix this: …</code> et après le fix : <code>Use the fix-reviewer subagent to review that fix.</code></li>
          <li>Commitez votre travail avant de lancer l&apos;agent — tout ce qu&apos;il change se récupère par git.</li>
        </ol>
        <div className="zbf-downloads">
          <a className="zbf-dl" href="/bug-fixer/bug-fixer.md" download>⬇ bug-fixer.md</a>
          <a className="zbf-dl" href="/bug-fixer/fix-reviewer.md" download>⬇ fix-reviewer.md</a>
          <a className="zbf-dl" href="/bug-fixer/settings.json" download>⬇ settings.json (garde-fous)</a>
        </div>
        <p className="zbf-note">Le reviewer n&apos;a que Read/Grep/Glob/Bash dans le pack : il juge, il ne retouche pas. Après 2 échecs de fix, le fixer rend le code comme il l&apos;a trouvé et explique ce qu&apos;il a écarté.</p>
      </section>
    </div>
  );
}
