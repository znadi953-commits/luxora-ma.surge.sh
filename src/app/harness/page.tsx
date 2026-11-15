import { existsSync } from "node:fs";
import path from "node:path";

import type { Metadata } from "next";
import Link from "next/link";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { LAYERS, NOT_COPIED, TOOK } from "@/harness/layers";
import { pickTools } from "@/agent/toolpick";
import { TOOLS } from "@/agent/tools";
import { libraryStats } from "@/mind/library";

import "@/app-shell/shell.css";
import "@/harness-ui/harness.css";

export const metadata: Metadata = {
  title: "Harness — how Claude is built, and how this is",
  description:
    "The layers inside Claude's harness — instructions, skills, tool search, hooks, subagents, compaction — laid next to the files in this repository that do the same thing, with the number that proves it.",
  robots: { index: false, follow: false },
};

/* Two questions this page has to answer without lying:
 *
 *   is the file really there?   existsSync, on the server, per row. A missing file prints as missing.
 *   does the number hold?       the tool saving is measured by running pickTools on a real question,
 *                               and the library counts come from the corpus itself.
 *
 * The point is the comparison, not the praise: three rows below say "partial" and name what is not
 * there, because a page that claimed all eight would be the exact thing this studio is against. */

const SAMPLE = "Comment construire le site d’un petit restaurant à Casablanca ?";

const VERDICT: Record<string, { label: string; tone: string }> = {
  same: { label: "here", tone: "ok" },
  partial: { label: "partial", tone: "warn" },
  missing: { label: "not here", tone: "off" },
};

function Diagram({ rows }: { rows: { id: string; tone: string }[] }) {
  const tone = (id: string) => rows.find((row) => row.id === id)?.tone ?? "off";
  return (
    <svg className="hz-diagram" viewBox="0 0 920 430" role="img" aria-label="How a request is assembled, in Claude and here">
      <defs>
        <marker id="hz-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#7d8587" />
        </marker>
      </defs>

      {/* the person */}
      <rect x="12" y="150" width="112" height="86" rx="12" className="hz-box hz-person" />
      <text x="68" y="185" className="hz-t hz-mid">la personne</text>
      <text x="68" y="207" className="hz-s hz-mid">question</text>

      {/* context assembly */}
      <rect x="160" y="34" width="196" height="318" rx="14" className="hz-box hz-group" />
      <text x="258" y="60" className="hz-t hz-mid">le contexte</text>
      {[
        ["instructions", "mémoire + règles", 78],
        ["skills", "méthodes (48)", 128],
        ["toolsearch", "outils : liste courte", 178],
        ["compaction", "découpe du contexte", 228],
        ["hooks", "portes strictes", 278],
      ].map(([id, label, y]) => (
        <g key={String(id)}>
          <rect x="176" y={Number(y)} width="164" height="38" rx="9" className={`hz-box hz-${tone(String(id))}`} />
          <text x="258" y={Number(y) + 24} className="hz-s hz-mid">{label}</text>
        </g>
      ))}

      {/* the model */}
      <rect x="392" y="140" width="126" height="104" rx="12" className="hz-box hz-model" />
      <text x="455" y="180" className="hz-t hz-mid">le modèle</text>
      <text x="455" y="202" className="hz-s hz-mid">6 gratuits</text>

      {/* the loop */}
      <rect x="556" y="96" width="168" height="192" rx="14" className="hz-box hz-group" />
      <text x="640" y="122" className="hz-t hz-mid">la boucle</text>
      {[
        ["tool", "outil", 140],
        ["subagents", "équipe / étape", 190],
        ["verification", "vérification", 240],
      ].map(([id, label, y]) => (
        <g key={String(id)}>
          <rect x="572" y={Number(y)} width="136" height="36" rx="9" className={`hz-box hz-${tone(String(id))}`} />
          <text x="640" y={Number(y) + 23} className="hz-s hz-mid">{label}</text>
        </g>
      ))}

      {/* the answer */}
      <rect x="758" y="132" width="150" height="120" rx="12" className="hz-box hz-out" />
      <text x="833" y="172" className="hz-t hz-mid">la réponse</text>
      <text x="833" y="194" className="hz-s hz-mid">+ trace</text>
      <text x="833" y="216" className="hz-s hz-mid">/runs · /review</text>

      {/* wires */}
      <path d="M124 193 H158" className="hz-wire" markerEnd="url(#hz-arrow)" />
      <path d="M356 193 H390" className="hz-wire" markerEnd="url(#hz-arrow)" />
      <path d="M518 193 H554" className="hz-wire" markerEnd="url(#hz-arrow)" />
      <path d="M724 193 H756" className="hz-wire" markerEnd="url(#hz-arrow)" />
      <path d="M640 96 C700 44, 760 60, 833 130" className="hz-wire hz-dash" markerEnd="url(#hz-arrow)" />
      <path d="M258 34 C420 6, 700 20, 833 128" className="hz-wire hz-dash" markerEnd="url(#hz-arrow)" />
      <text x="470" y="392" className="hz-s hz-mid hz-legend">
        pointillés = lu une fois au montage du contexte · trait plein = le trajet de la demande
      </text>
    </svg>
  );
}

export default function HarnessPage() {
  const root = process.cwd();
  const here: Record<string, boolean> = {};
  for (const layer of LAYERS) for (const file of layer.files) here[file] = existsSync(path.join(root, file));

  const stats = libraryStats();
  const picked = pickTools(SAMPLE, TOOLS);
  const fullChars = TOOLS.map((tool) => `- ${tool.name} ${tool.signature}\n  ${tool.description}`).join("\n").length;
  const savedPct = Math.round((1 - picked.block.length / fullChars) * 100);
  const rows = LAYERS.map((layer) => ({ id: layer.id, tone: VERDICT[layer.verdict]!.tone }));
  /* two different counts, kept apart on purpose: every file a row names is in the repository, and a
     smaller number of rows is actually complete. The gap between them is the honest part. */
  const filesFound = LAYERS.filter((layer) => layer.files.every((file) => here[file])).length;
  const complete = LAYERS.filter((layer) => layer.verdict === "same").length;
  const gaps = LAYERS.length - complete;

  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="harness" />
      <main className="hz">
        <header className="hz-hero">
          <p className="hz-kicker">le harnais · how an agent is put together</p>
          <h1>
            Vous avez vu comment Claude est construit, <em>voici comment ce studio l’est</em>.
          </h1>
          <p>
            Pas une copie — les mêmes idées, posées sur un serveur gratuit et sans bureaucratie. Chaque ligne
            ci-dessous : comment Claude le fait, où c’est dans ce code, et quel chiffre le montre. Tous les
            fichiers sont vérifiés sur le serveur ({filesFound}/{LAYERS.length} lignes ont leurs fichiers), les
            chiffres sont calculés depuis le code — et {complete} lignes sont complètes, {gaps} gardent un
            manque écrit noir sur blanc.
          </p>
          <div className="hz-stats">
            <div><b>{TOOLS.length}</b><span>outils avec signature</span></div>
            <div><b>{stats.total}</b><span>documents dans la bibliothèque</span></div>
            <div><b>{savedPct}%</b><span>gagnés sur la description des outils</span></div>
            <div><b>{complete}/{LAYERS.length}</b><span>couches complètes</span></div>
            <div><b>{gaps}</b><span>avec un manque (écrit)</span></div>
          </div>
        </header>

        <section className="hz-figure">
          <Diagram rows={rows} />
          <p className="hz-caption">
            À gauche, le contexte : ce qui entre à chaque demande. À droite, la boucle : ce qui se passe une
            fois le modèle a décidé. La différence entre Claude et ce studio n’est pas dans la forme, elle est
            dans <b>qui écrit chaque couche</b> — et {gaps} couches ne sont pas complètes, c’est écrit plus bas
            sans détour, l’une d’elles n’existe pas du tout.
          </p>
        </section>

        <section className="hz-table-wrap">
          <table className="hz-table">
            <thead>
              <tr>
                <th>La couche</th>
                <th>Claude</th>
                <th>Ici</th>
                <th>État</th>
              </tr>
            </thead>
            <tbody>
              {LAYERS.map((layer) => {
                const verdict = VERDICT[layer.verdict]!;
                return (
                  <tr key={layer.id}>
                    <th scope="row">{layer.what}</th>
                    <td>{layer.claude}</td>
                    <td>
                      {layer.ours}
                      <div className="hz-files">
                        {layer.files.map((file) => (
                          <code key={file} className={here[file] ? "on" : "off"}>
                            {file}
                          </code>
                        ))}
                      </div>
                      <p className="hz-note">{layer.note}</p>
                    </td>
                    <td>
                      <span className={`hz-pill hz-${verdict.tone}`}>{verdict.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="hz-took">
          <h2>Ce qui a changé dans ce code à cause de cette lecture</h2>
          <div className="hz-cards">
            {TOOK.map((item) => (
              <article key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.what}</p>
                <b>{item.proof}</b>
              </article>
            ))}
          </div>
          <p className="hz-measure">
            La mesure : « {SAMPLE} » → <code>{picked.listed.length}</code> outils avec leur signature
            complète, <code>{picked.hidden.length}</code> en nom seul. La description des outils dans la
            demande : <code>{fullChars.toLocaleString("en-US")}</code> caractères avant,
            <code>{picked.block.length.toLocaleString("en-US")}</code> maintenant.
          </p>
        </section>

        <section className="hz-not">
          <h2>Ce qu’on n’a pas pris, et pourquoi</h2>
          <ul>
            {NOT_COPIED.map((item) => (
              <li key={item.title}>
                <b>{item.title}</b>
                <span>{item.why}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="hz-more">
          <Link href="/brain">La bibliothèque /brain</Link> — le même index que lit l’agent ·{" "}
          <Link href="/stack">Les huit couches /stack</Link> · <Link href="/skills">Les méthodes /skills</Link> ·{" "}
          <Link href="/runs">Ce que l’agent a fait /runs</Link>
        </p>
      </main>
    </div>
  );
}
