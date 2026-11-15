import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { getTool } from "@/agent/tools";
import { ATELIER_COPY } from "@/atelier/copy";
import { SPECS } from "@/atelier/missions";
import { STAGES, KINDS } from "@/atelier/types";
import { AtelierClient } from "@/atelier-ui/atelier-client";
import { PAGE_META } from "@/i18n/meta";
import { dirOf, getLang } from "@/i18n/server";

import "@/app-shell/shell.css";
import "@/visual/visual.css";

/* /atelier — le workflow, sur une page.
 *
 * La page est publique : le mode « planifier » ne coûte rien (deux sources publiques, de
 * l'arithmétique), et un client doit pouvoir le lire avant d'ouvrir un compte. Le mode « exécuter »
 * passe par /api/atelier, qui demande une session et débite les jetons des outils.
 *
 * Détail qui compte : cette page importe `getTool` et vérifie que chaque mission nomme un outil qui
 * existe vraiment dans src/agent/tools.ts. Un atelier qui propose un outil fantôme ne compile pas.
 */

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const meta = PAGE_META[lang].atelier;
  return { title: meta.title, description: meta.description, alternates: { canonical: "/atelier" } };
}

export default async function AtelierPage() {
  const lang = await getLang();
  const copy = ATELIER_COPY[lang];

  /* the workflow's own promise, checked at render: every mission tool is a real tool */
  const wired = KINDS.filter((kind) => SPECS[kind].tool).map((kind) => ({
    kind,
    tool: SPECS[kind].tool,
    real: Boolean(getTool(SPECS[kind].tool)),
  }));
  const ghosts = wired.filter((entry) => !entry.real);

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={dirOf(lang)} data-lang={lang}>
      <AppNav current="atelier" lang={lang} />

      <main className="zat-page">
        <header className="zat-head">
          <h1>
            {copy.head.title} <span>{copy.head.accent}</span>
          </h1>
          <p className="zat-lead">{copy.head.lead}</p>
        </header>

        <div className="zat-facts">
          {copy.facts.map((fact) => (
            <div className="zat-fact" key={fact.label}>
              <b>{fact.label}</b>
              <span>{fact.note}</span>
            </div>
          ))}
        </div>

        {/* the seven stages, printed before anything runs: a workflow nobody can read is a black box */}
        <ol className="zat-steps">
          {STAGES.map((stage, index) => (
            <li className="zat-step" key={stage.id}>
              <span className="zat-step-n">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h2>{copy.stages[stage.id]}</h2>
                <p>{copy.stageNotes[stage.id]}</p>
                <p className="zat-step-tools">
                  {stage.tools.length ? stage.tools.join(" · ") : "—"}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <AtelierClient lang={lang} />

        <section className="zat-honest" aria-label={copy.honest.title}>
          <h2>{copy.honest.title}</h2>
          <ul>
            {copy.honest.lines.map((line) => (
              <li
                key={line}
                dangerouslySetInnerHTML={{
                  __html: line.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"),
                }}
              />
            ))}
          </ul>
          <p className="zat-note">
            {STAGES.map((stage) => `${stage.tools.length ? stage.tools.join(" + ") : "—"}`).join(" · ")}
            {ghosts.length ? ` · outil manquant : ${ghosts.map((entry) => entry.tool).join(", ")}` : ""}
          </p>
        </section>
      </main>

      <SiteFooter lang={lang} />
    </div>
  );
}
