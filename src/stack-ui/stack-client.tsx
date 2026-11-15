"use client";

import Link from "next/link";
import { useState } from "react";

import { KINDS, LAYERS, STATE_LABEL } from "@/stack/architecture";

/* The architecture page.
 *
 * Two checklists the owner sent, held against this repository. The files map arrives from the server
 * page, which stat()s every path it names — so a row can say "present" only because the file is
 * really there, and a rename that breaks a claim shows up here as a red line instead of a stale
 * sentence.
 *
 * The tone is deliberately the opposite of a landing page: the gaps are printed as loudly as the
 * working parts. An architecture diagram that lists only what you have is a poster; the useful one
 * is a to-do list.
 */

type Files = Record<string, boolean>;

export function StackClient({ files }: { files: Files }) {
  const [tab, setTab] = useState<"layers" | "kinds">("layers");

  const present = Object.values(files).filter(Boolean).length;
  const total = Object.keys(files).length;
  const holes = LAYERS.filter((layer) => layer.state !== "have").length;

  return (
    <main className="st-page">
      <header className="st-head">
        <span className="st-kicker">audited against the repository, not the pitch</span>
        <h1>
          How Zin is <em>actually built</em>
        </h1>
        <p>
          The eight layers of an agent and the eight kinds of model — the two diagrams every AI product posts — held against this codebase.
          {" "}
          <b>
            {present}/{total}
          </b>{" "}
          of the files named below exist right now. {holes} of the eight layers carry a written limit.
        </p>
        <div className="st-seg" role="group" aria-label="Which view">
          <button type="button" aria-pressed={tab === "layers"} onClick={() => setTab("layers")}>
            The 8 layers
          </button>
          <button type="button" aria-pressed={tab === "kinds"} onClick={() => setTab("kinds")}>
            The 8 model kinds
          </button>
        </div>
      </header>

      {tab === "layers" ? (
        <ol className="st-layers">
          {LAYERS.map((layer) => {
            const missingFiles = layer.evidence.filter((item) => !files[item.path]);
            return (
              <li key={layer.id} className="st-layer" data-state={layer.state}>
                <div className="st-layer-n">{layer.index}</div>
                <div className="st-layer-body">
                  <header>
                    <b>{layer.title}</b>
                    <span className="st-state">{STATE_LABEL[layer.state]}</span>
                    {layer.href ? (
                      <Link className="st-open" href={layer.href}>
                        open →
                      </Link>
                    ) : null}
                  </header>
                  <p className="st-means">{layer.means}</p>
                  <p className="st-ours">{layer.ours}</p>
                  <ul className="st-files">
                    {layer.evidence.map((item) => (
                      <li key={item.path} data-ok={files[item.path] ? "1" : "0"}>
                        <i aria-hidden>{files[item.path] ? "✓" : "✕"}</i>
                        <span>{item.label}</span>
                        <code>{item.path}</code>
                      </li>
                    ))}
                  </ul>
                  {layer.missing ? <p className="st-missing">Limit, written down: {layer.missing}</p> : null}
                  {missingFiles.length ? (
                    <p className="st-missing st-missing--bad">
                      {missingFiles.length} file{missingFiles.length > 1 ? "s" : ""} named above no longer exist — this row is out of date and says so.
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="st-kinds">
          {KINDS.map((kind) => (
            <article key={kind.id} className="st-kind" data-state={kind.state}>
              <header>
                <b>{kind.short}</b>
                <span>{kind.name}</span>
                <i>{STATE_LABEL[kind.state]}</i>
              </header>
              <p className="st-kind-is">{kind.is}</p>
              <dl>
                <dt>use it for</dt>
                <dd>{kind.useItFor}</dd>
                <dt>in Zin</dt>
                <dd>{kind.here}</dd>
                <dt>which engine</dt>
                <dd>{kind.zin}</dd>
              </dl>
            </article>
          ))}
        </div>
      )}

      <p className="st-note">
        Where a row says “not here”, it is not a placeholder: research architectures (HLM, LCM) have no product route in this building, and the
        gaps in memory and observability are the two things that would cost real money to close. The audit itself is <code>src/stack/architecture.ts</code>{" "}
        plus the <code>stat()</code> in the page that renders it.
      </p>
    </main>
  );
}
