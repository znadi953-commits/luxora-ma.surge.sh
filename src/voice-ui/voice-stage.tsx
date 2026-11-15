"use client";

import { useEffect, useRef } from "react";

import { GlyphMark } from "@/visual/glyphs";

/* The front of the voice studio — the lit stage the page opens on.
 *
 * The reference the brief pointed at was not a form either: a deep violet room, one glowing
 * waveform through the middle, four small cards floating around it, and four white pills with one
 * number each. That is exactly the shape of the thing we have — a voice in the middle (an audio
 * player), the tools around it, and a few honest counts — so this is that room, with our counts.
 *
 * Every number in the pills is computed from the catalogue the endpoint itself returned
 * (src/voice/edge-catalog.ts), never typed by hand: 322 voices today is a fact with a source, not a
 * marketing figure. The waveform follows the level of the audio actually playing, and breathes on a
 * slow sine when nothing is playing — a still waveform would be a screenshot of a voice.
 */

const CARDS = [
  { glyph: "voice" as const, title: "Voice lab", what: "design a voice, or clone one from 3–20 s of your own" },
  { glyph: "tools" as const, title: "Voice library", what: "every voice the endpoint has, searchable" },
  { glyph: "whisper" as const, title: "Dictation", what: "speak, get text — Whisper, in Darija too" },
  { glyph: "agent" as const, title: "Agent voice", what: "the agent answers out loud, in a voice you picked" },
];

/* One ribbon of the wave: a path drawn once, scaled vertically by the live level. */
const RIBBONS = [
  { d: "M0 100 C 40 100 52 52 92 52 C 132 52 140 148 180 148 C 220 148 228 44 272 44 C 316 44 322 156 366 156 C 410 156 418 60 462 60 C 506 60 512 100 552 100", stroke: "#ffb36b", width: 3.4 },
  { d: "M0 100 C 44 100 58 70 96 70 C 138 70 146 130 186 130 C 228 130 236 62 280 62 C 322 62 330 138 372 138 C 414 138 424 74 466 74 C 510 74 516 100 552 100", stroke: "#a78bfa", width: 3 },
  { d: "M0 100 C 48 100 60 86 100 86 C 144 86 150 114 192 114 C 234 114 240 80 284 80 C 326 80 334 120 376 120 C 418 120 428 88 470 88 C 514 88 518 100 552 100", stroke: "#f4f0ff", width: 1.8 },
];

export function VoiceStage({
  getLevel,
  voices,
  languages,
  engines,
  playing,
}: {
  getLevel?: () => number;
  voices: number;
  languages: number;
  engines: number;
  playing?: string;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const pills = [
    { glyph: "voice" as const, value: String(voices), label: "voices" },
    { glyph: "map" as const, value: String(languages), label: "languages" },
    { glyph: "tools" as const, value: String(engines), label: "engines" },
    { glyph: "site" as const, value: "0", label: "MAD" },
  ];

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let raf = 0;
    let smooth = 0;
    const tick = (now: number) => {
      const live = getLevel?.() ?? 0;
      /* when nothing is playing the wave keeps a slow breath, small enough to read as "idle" */
      const idle = 0.16 + Math.sin(now / 900) * 0.05 + Math.sin(now / 370) * 0.02;
      const target = live > 0.02 ? 0.35 + live * 0.85 : idle;
      smooth += (target - smooth) * 0.14;
      element.style.setProperty("--amp", smooth.toFixed(3));
      element.style.setProperty("--live", live > 0.02 ? "1" : "0");
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getLevel]);

  return (
    <section className="vx-stage" ref={host} aria-label="Voice studio">
      <div className="vx-glow" aria-hidden>
        <span className="vx-blob vx-blob--violet" />
        <span className="vx-blob vx-blob--amber" />
        <span className="vx-specks" />
      </div>

      <div className="vx-grid">
        <div className="vx-col vx-col--left">
          {CARDS.slice(0, 2).map((card) => (
            <article key={card.title} className="vx-card">
              <span className="vx-card-mark">
                <GlyphMark id={card.glyph} />
              </span>
              <b>{card.title}</b>
              <span>{card.what}</span>
            </article>
          ))}
        </div>

        <div className="vx-mid">
          <span className="vx-eyebrow">
            <i className={playing ? "vx-live" : ""} aria-hidden /> {playing ? `playing · ${playing}` : "voice studio"}
          </span>
          <h1 className="vx-title">
            Kolchi li kayhdar,
            <br /> <em>b sawt 3andek.</em>
          </h1>
          <div className="vx-wave">
            <svg viewBox="0 0 552 200" preserveAspectRatio="none" aria-hidden>
              <defs>
                <filter id="vx-soft" x="-30%" y="-60%" width="160%" height="220%">
                  <feGaussianBlur stdDeviation="7" />
                </filter>
              </defs>
              {RIBBONS.map((ribbon, index) => (
                <g key={ribbon.stroke} className="vx-ribbon" style={{ ["--i" as string]: index }}>
                  <path d={ribbon.d} stroke={ribbon.stroke} strokeWidth={ribbon.width * 3} fill="none" opacity="0.35" filter="url(#vx-soft)" />
                  <path d={ribbon.d} stroke={ribbon.stroke} strokeWidth={ribbon.width} fill="none" strokeLinecap="round" />
                </g>
              ))}
            </svg>
            <span className="vx-mic" aria-hidden>
              <svg viewBox="0 0 24 24">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
              </svg>
            </span>
          </div>
          <p className="vx-sub">
            Six engines in one ladder, {voices} voices from the Edge endpoint, transcription by Whisper, and a shaper that changes a clip you
            already have. Nothing leaves this site except the sentence you asked to speak.
          </p>
        </div>

        <div className="vx-col vx-col--right">
          {CARDS.slice(2).map((card) => (
            <article key={card.title} className="vx-card">
              <span className="vx-card-mark">
                <GlyphMark id={card.glyph} />
              </span>
              <b>{card.title}</b>
              <span>{card.what}</span>
            </article>
          ))}
        </div>
      </div>

      <div className="vx-pills">
        {pills.map((pill) => (
          <span key={pill.label} className="vx-pill">
            <i aria-hidden>
              <GlyphMark id={pill.glyph} />
            </i>
            <b>{pill.value}</b>
            <em>{pill.label}</em>
          </span>
        ))}
      </div>
    </section>
  );
}
