import type { ReactNode } from "react";
import Link from "next/link";

/* HubPage — one page, several rooms.
 *
 * The studio had grown a page per tool: /films, /motion, /stock, /media, /animate beside /montage,
 * and /agent and /agents beside /chat. A visitor looking for "a video" or "the agent" had to know
 * which door held it. This shell is the answer: one page per family of work, a strip of anchors at
 * the top, every tool mounted underneath in its own section, and a link that lands on the section
 * (`/montage#films`).
 *
 * A server component on purpose: no state, no tab that hides half the page from a crawler, no
 * JavaScript needed to switch sections. The anchors are real links — the page can be linked to at a
 * section, printed, and searched in the browser's own find bar.
 */

export type HubPageSection = {
  id: string;
  label: string;
  title: string;
  lead: string;
  /** which shell's variables the mounted tool expects (`zn` = the studio, `rt` = the editors) */
  shell?: "zn" | "rt";
  /** the tool itself */
  body: ReactNode;
  /** an optional line under the section, for the honest limit */
  note?: string;
};

export function HubPage({
  kicker,
  title,
  lead,
  sections,
  offer,
}: {
  kicker: string;
  title: string;
  lead: string;
  sections: HubPageSection[];
  offer?: { line: string; href: string; label: string };
}) {
  return (
    <main className="hub-page">
      <header className="hub-head">
        <p className="hub-kicker">{kicker}</p>
        <h1>{title}</h1>
        <p className="hub-lead">{lead}</p>
      </header>

      <nav className="hub-strip" aria-label="Sections de cette page">
        {sections.map((section, index) => (
          <a key={section.id} href={`#${section.id}`} className="hub-pill">
            <b>{index + 1}</b>
            {section.label}
          </a>
        ))}
      </nav>

      {sections.map((section, index) => (
        <section key={section.id} id={section.id} className="hub-section">
          <div className="hub-section-head">
            <span className="hub-n">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <h2>{section.title}</h2>
              <p>{section.lead}</p>
            </div>
          </div>
          <div className={`hub-mount ${section.shell === "rt" ? "rt" : "zn"}`}>{section.body}</div>
          {section.note ? <p className="hub-note">{section.note}</p> : null}
        </section>
      ))}

      {offer ? (
        <div className="hub-offer">
          <p>{offer.line}</p>
          <Link className="hub-cta" href={offer.href}>
            {offer.label}
          </Link>
        </div>
      ) : null}
    </main>
  );
}
