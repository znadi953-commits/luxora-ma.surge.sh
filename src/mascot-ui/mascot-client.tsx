"use client";

import { useEffect, useMemo, useState } from "react";

import { MASCOT_COLOURS, colourFor } from "@/mascot/palette";
import { MASCOT_STATES, MOTION, STATE_TEXT, type MascotState } from "@/mascot/states";
import { mascotSvg } from "@/mascot/svg";
import { Mascot3DStage } from "@/mascot-ui/mascot-3d";

/* /mascot — the character, its states, its colours, and the card.
 *
 * Every drawing on this page is the *same* string the API serves and the chat renders: `mascotSvg()`
 * is called in the browser here, so what you look at is what you download. No preview image that can
 * drift away from the real asset — that is the usual way a mascot page lies.
 *
 * The page has one job per block, in the order a client asks:
 *   1. what is it (the cover),
 *   2. what does it do while the agent runs (the ten states, each with its movement),
 *   3. which colour is mine (one per provider),
 *   4. how do I keep it (SVG file, data URI, the card),
 *   5. what does it refuse to pretend (the checks).
 */

type Props = {
  /** names we can badge, in a stable order, computed on the server */
  names: string[];
};

export function MascotClient({ names }: Props) {
  const [state, setState] = useState<MascotState>("work");
  const [colour, setColour] = useState("zin");
  const [size, setSize] = useState(200);
  const [say, setSay] = useState("Chaque étape se voit, chaque réponse se mesure.");
  const [name, setName] = useState("Zin");
  const [copied, setCopied] = useState("");
  const [check, setCheck] = useState<{ ok: boolean; problems: string[]; payload?: string } | null>(null);

  const hero = useMemo(() => mascotSvg({ state, colour, size }), [state, colour, size]);
  const dataUri = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mascotSvg({ state, colour, size: 120 }))}`, [state, colour]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const verify = async () => {
    const response = await fetch("/api/mascot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ v: 1, name, say, state, colour, at: new Date().toISOString().slice(0, 10) }),
    });
    const data = (await response.json()) as { ok?: boolean; problems?: string[]; payload?: string };
    setCheck({ ok: Boolean(data.ok), problems: data.problems ?? [], payload: data.payload });
  };

  const download = () => {
    const blob = new Blob([hero], { type: "image/svg+xml;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `zin-${state}-${colour.replace("#", "")}.svg`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(`${what} — copied`);
    } catch {
      setCopied("The browser refused the clipboard — select the text instead.");
    }
  };

  const cardHref = `/api/mascot?card=1&name=${encodeURIComponent(name)}&say=${encodeURIComponent(say)}&state=${state}&colour=${encodeURIComponent(colour)}`;

  return (
    <main className="zm-page">
      <header className="zm-head">
        <p className="zm-kicker">le mascotte · a character made of one formula</p>
        <h1>Zin — le Z qui apparaît sur chaque image</h1>
        <p>
          The body is a superellipse: <code>|x/rx|^2.7 + |y/ry|^2.7 = 1</code>. Two is too round, four
          and a half is too square, 2.7 is the cushion. The eyes sit on a sphere, the ring is a
          waistband, and the letter on the chest is a polygon — no image, no font, no animation file.
          One SVG, 4 KB, and it works with the network switched off.
        </p>
      </header>

      {/* 0 ── Scène 3D WebGL Temps Réel (Three.js + Micro Audio + Suivi Souris) */}
      <Mascot3DStage colour={colour} state={state} sayText={say} />

      {/* 1 ── the cover */}
      <section className="zm-hero">
        <div className="zm-stage" dangerouslySetInnerHTML={{ __html: hero }} />
        <div className="zm-hero-side">
          <div className="zm-states" role="tablist" aria-label="States">
            {MASCOT_STATES.map((one) => (
              <button
                key={one}
                type="button"
                role="tab"
                aria-selected={state === one}
                data-on={state === one}
                onClick={() => setState(one)}
                title={MOTION[one].what}
              >
                {STATE_TEXT[one].en}
                <span>{STATE_TEXT[one].ar}</span>
              </button>
            ))}
          </div>
          <p className="zm-motion">
            <b>{MOTION[state].id}</b> · {MOTION[state].ms} ms — {MOTION[state].what}.
          </p>
          <div className="zm-actions">
            <button type="button" onClick={download}>
              Download .svg
            </button>
            <button type="button" onClick={() => void copy(dataUri, "Data URI")}>
              Copy data URI
            </button>
            <button type="button" onClick={() => void copy(hero, "The SVG")}>
              Copy the SVG
            </button>
            <a href={`/api/mascot?state=${state}&colour=${encodeURIComponent(colour)}&size=512`} target="_blank" rel="noopener noreferrer">
              Open the file ↗
            </a>
          </div>
          <label className="zm-size">
            Size
            <input type="range" min={32} max={320} step={8} value={size} onChange={(event) => setSize(Number(event.target.value))} />
            <span>{size}px</span>
          </label>
          {copied ? <p className="zm-copied">{copied}</p> : null}
        </div>
      </section>

      {/* 2 ── the ten states */}
      <section className="zm-block">
        <h2>Chaque état, et son mouvement</h2>
        <p className="zm-sub">
          The face is never a mood we invented: it is folded from the events the agent already streams
          (<code>status</code>, <code>step</code>, <code>result</code>, <code>note</code>, <code>grade</code>,
          <code>error</code>, <code>done</code>). When two arrive at once the more serious one wins — a
          happy face over a failed run is a lie with a smile.
        </p>
        <div className="zm-grid">
          {MASCOT_STATES.map((one) => (
            <button key={one} type="button" className="zm-cell" data-on={state === one} onClick={() => setState(one)}>
              <span dangerouslySetInnerHTML={{ __html: mascotSvg({ state: one, colour, size: 132 }) }} />
              <b>{STATE_TEXT[one].ar}</b>
              <i>{STATE_TEXT[one].en}</i>
              <em>{MOTION[one].id}</em>
            </button>
          ))}
        </div>
      </section>

      {/* 3 ── one colour per model */}
      <section className="zm-block">
        <h2>Chaque modèle, et sa couleur</h2>
        <p className="zm-sub">
          The chest letter takes the colour of whatever answered the run. The run already says which
          model it was, so a screenshot tells you who worked without reading the caption.
        </p>
        <div className="zm-colours">
          {names.map((one) => (
            <button
              key={one}
              type="button"
              data-on={colour === one}
              onClick={() => setColour(one)}
              style={{ borderColor: colour === one ? colourFor(one) : undefined }}
            >
              <span style={{ background: colourFor(one) }} />
              <span dir="ltr">{one}</span>
            </button>
          ))}
          <label className="zm-pick">
            <input type="color" value={colour.startsWith("#") ? colour : colourFor(colour)} onChange={(event) => setColour(event.target.value)} />
            <span>your hex</span>
          </label>
        </div>
        <p className="zm-note">
          Every body is a tint of the hue and the letter is the hue deepened until it clears 4.5:1
          against that body — a letter you cannot read at 28px is a smudge with ambitions.
        </p>
      </section>

      {/* 4 ── the card */}
      <section className="zm-block">
        <h2>La carte — une image, une phrase</h2>
        <p className="zm-sub">
          One line, one state, one colour, and the file comes back ready for a deck, a chat or an
          email. Nothing is stored: the drawing is computed from the link.
        </p>
        <div className="zm-card-form">
          <label>
            nom · name
            <input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            phrase · one line
            <input value={say} maxLength={120} onChange={(event) => setSay(event.target.value)} />
          </label>
          <div className="zm-actions">
            <button type="button" onClick={() => void verify()}>
              Check the card
            </button>
            <a href={cardHref} target="_blank" rel="noopener noreferrer">
              Open the card ↗
            </a>
            <a href={cardHref} download={`zin-card-${state}.svg`}>
              Download .svg
            </a>
            {check?.payload ? (
              <button type="button" onClick={() => void copy(`${window.location.origin}/api/mascot?card=${check.payload}`, "Card link")}>
                Copy the link
              </button>
            ) : null}
          </div>
          {check ? (
            <p className={check.ok ? "zm-ok" : "zm-bad"}>
              {check.ok ? "vérifiée — the card checks out." : `ne vérifie pas — ${check.problems.join(" · ")}`}
            </p>
          ) : null}
        </div>
      </section>

      {/* 5 ── what it refuses */}
      <section className="zm-block zm-honest">
        <h2>Ce qu’il ne fait pas</h2>
        <ul>
          <li>
            <b>No PNG button.</b> Rasterising needs a headless browser or a native library, and that
            would be the heaviest thing on this deployment. Every tool that wants a picture takes an
            SVG.
          </li>
          <li>
            <b>The card is checkable, not signed.</b> Changing one field of a card makes the API refuse
            it; minting your own is still possible, because there is no key on the card. A real
            certificate needs a key pair and a place to check it.
          </li>
          <li>
            <b>Motion stops when asked.</b> <code>prefers-reduced-motion</code> turns every animation
            off, and the face still says what happened, because the state is drawn and not only moved.
          </li>
          <li>
            <b>No logos.</b> The colours are ours, one per model. Copying another company&rsquo;s mark
            onto a mascot is how a nice drawing becomes someone else&rsquo;s lawsuit.
          </li>
        </ul>
      </section>
    </main>
  );
}

/** Every name we can badge — a plain export so the server component can hand it over. */
export const BADGE_NAMES = Object.keys(MASCOT_COLOURS);
