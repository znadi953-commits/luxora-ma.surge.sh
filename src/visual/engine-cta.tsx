import Link from "next/link";

import { ENGINE_GLYPHS, EngineIcon, TOOL_GLYPHS } from "./glyphs";
import { MapStage } from "./hud";

import "./visual.css";

/* The CTA band — the answer to "what is actually in here", drawn as an instrument panel.
 *
 * The reference for this block was a floating HUD over a dark map: small plates with one fact each,
 * a live dot, a route between two points. That is what a site with ten engines, an agent and sixty-
 * one tools actually needs at the bottom of its front page — not another paragraph, but the
 * inventory, as tiles you can read in four seconds and click into.
 *
 * Two rows, because they are two different things: the ENGINES (what does the work) and the TOOLS
 * (what you get out of it). Each tile carries its own mark, drawn in this repo (src/visual/glyphs),
 * its name, and one line about what it does — no "learn more", no dead space.
 */

const PINS = [
  { x: 96, y: 74, label: "Casablanca", accent: true },
  { x: 168, y: 58, label: "Paris" },
  { x: 214, y: 92, label: "Dubai" },
  { x: 262, y: 66, label: "Tokyo" },
  { x: 74, y: 96, label: "Dakar" },
];

const ROUTES = [
  { from: [96, 74] as [number, number], to: [168, 58] as [number, number] },
  { from: [96, 74] as [number, number], to: [214, 92] as [number, number], blue: true },
  { from: [96, 74] as [number, number], to: [74, 96] as [number, number], blue: true },
  { from: [214, 92] as [number, number], to: [262, 66] as [number, number] },
];

export function EngineCta() {
  return (
    <section className="vz cta" aria-label="Everything that runs inside Zin">
      <div className="vz-stage" aria-hidden>
        <MapStage pins={PINS} routes={ROUTES} />
      </div>

      <div className="cta-in">
        <div className="cta-head">
          <span className="cta-kicker">
            <i className="vz-dot" /> the inventory · 10 engines · 61 tools · 1 agent
          </span>
          <h2>
            Kolchi li kaykhdem hna,
            <br />
            <em>au même endroit.</em>
          </h2>
          <p>
            Ten engines do the work — text, images, video, six kinds of voice, speech to text — and sixty-one tools turn them into a page, a
            list of clients, a clip or a number you can act on. Nothing below is a partner logo we are borrowing: every mark is drawn in this
            repo, and every tile opens the thing it names.
          </p>

          <div className="cta-plates">
            <div className="cta-plate">
              <span className="cta-plate-n">10</span>
              <span className="cta-plate-l">engines wired</span>
            </div>
            <div className="cta-plate">
              <span className="cta-plate-n">61</span>
              <span className="cta-plate-l">tools</span>
            </div>
            <div className="cta-plate">
              <span className="cta-plate-n">6</span>
              <span className="cta-plate-l">voice rungs</span>
            </div>
            <div className="cta-plate cta-plate--live">
              <span className="cta-plate-n">0</span>
              <span className="cta-plate-l">MAD to start</span>
            </div>
          </div>

          <div className="cta-actions">
            <Link href="/agent" className="cta-btn cta-btn--solid">
              Parler à Zin →
            </Link>
            <Link href="/tools" className="cta-btn">
              Chuf 61 tools
            </Link>
            <Link href="/free" className="cta-btn cta-btn--quiet">
              Fin kaykhdem majjani
            </Link>
          </div>
        </div>

        <div className="cta-wall">
          <div className="cta-row-label">
            <b>engines</b>
            <span>what does the work</span>
          </div>
          <div className="cta-grid">
            {ENGINE_GLYPHS.map((row) => (
              <div className="cta-tile" key={row.id} title={`${row.name} — ${row.what}`}>
                <EngineIcon id={row.id} />
                <span className="cta-tile-name">{row.name}</span>
                <span className="cta-tile-what">{row.what}</span>
              </div>
            ))}
          </div>

          <div className="cta-row-label">
            <b>agents &amp; tools</b>
            <span>what you get out of it</span>
          </div>
          <div className="cta-grid">
            {TOOL_GLYPHS.map((row) => (
              <Link className="cta-tile cta-tile--link" key={row.id} href={row.href} title={`${row.name} — ${row.what}`}>
                <EngineIcon id={row.id} />
                <span className="cta-tile-name">{row.name}</span>
                <span className="cta-tile-what">{row.what}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
