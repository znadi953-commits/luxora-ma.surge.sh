"use client";

import { ChromeSphere } from "./hud";
import { EngineIcon, type GlyphId } from "./glyphs";

/* The hall both audits are staged in.
 *
 * The reference the brief pointed at did not look like a form: it was a dark hall, one chrome
 * sphere standing in the middle of it, a word set enormous in lime, four numbers on thin plates,
 * and a row of capability tiles under them. So both /seo and /security open the same way — the
 * subject is the site that is about to be measured, the sphere is the machine looking at it, and
 * the four plates are the only numbers we are sure of before anything has been run.
 *
 * The numbers passed in are honest: `dash` means "not measured yet", never a zero dressed up as a
 * result.
 */

export type HallPlate = { label: string; value: string; note?: string; tone?: "lime" | "plain" | "amber" };
export type HallCap = { id: GlyphId; title: string; what: string };

export function AuditHall({
  tag,
  kicker,
  title,
  accent,
  blurb,
  plates,
  caps,
  children,
}: {
  tag: string;
  kicker: string;
  title: string;
  accent: string;
  blurb: React.ReactNode;
  plates: HallPlate[];
  caps: HallCap[];
  children?: React.ReactNode;
}) {
  return (
    <section className="au-hall">
      <div className="au-bar">
        <span className="au-brand">
          <i aria-hidden />
          ZIN
        </span>
        <span className="au-tag">{tag}</span>
        <span className="au-spacer" />
        <span className="au-live">
          <i aria-hidden />
          live · measured on the spot
        </span>
      </div>

      <div className="au-stage">
        <div className="au-copy">
          <span className="au-kicker">{kicker}</span>
          <h1 className="au-title">
            {title} <em>{accent}</em>
          </h1>
          <p className="au-blurb">{blurb}</p>
          <div className="au-plates">
            {plates.map((plate) => (
              <div key={plate.label} className="au-plate" data-tone={plate.tone ?? "plain"}>
                <span>{plate.label}</span>
                <b>{plate.value}</b>
                {plate.note ? <i>{plate.note}</i> : null}
              </div>
            ))}
          </div>
        </div>
        <div className="au-sphere">
          <ChromeSphere size={210} label={tag} />
          <div className="au-rings" aria-hidden>
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>

      {children}

      <div className="au-caps">
        <b className="au-caps-title">What it looks at</b>
        <div className="au-cap-grid">
          {caps.map((cap) => (
            <div key={cap.title} className="au-cap">
              <EngineIcon id={cap.id} />
              <div>
                <b>{cap.title}</b>
                <span>{cap.what}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
