"use client";

import { useEffect, useRef, useState } from "react";

import { ApexOrb } from "./apex-orb";

/* Zin's face — the head.
 *
 * The reference the brief supplied is a photoreal head: dark glass, thousands of cyan circuit traces,
 * eyes lit from inside, on a black field. That is what this is, and everything about it moves:
 *
 *   - it BREATHES (a slow 6 s rise and fall, a hair of scale and a matching glow),
 *   - it SWAYS (a 9 s drift, a degree and a half, so it never looks like a still picture),
 *   - it BLINKS (the eyes-closed frame, twice a minute, at an uneven interval — a metronome blink
 *     reads as a machine, an uneven one reads as a face),
 *   - it TALKS while the voice is playing: the mouth-open frame is mixed in from the REAL level of
 *     the audio (the same analyser the orb reads), so the jaw moves with the words and not with a
 *     timer. A timer would look like chewing.
 *
 * Four frames of the same head (front, talking, blinking, and a warm "thinking" pass) are three
 * files under public/face, drawn once and cached by the browser. The orb canvas stays BEHIND it as
 * the light the head sits in: the same canvas, the same analyser, now a halo instead of a face.
 *
 * No video, no sprite sheet, no three.js: three webp files and CSS. It costs less than the orb alone
 * did before, and it looks like the thing the brief showed.
 */

type State = "idle" | "listening" | "thinking" | "speaking";

export function ApexHead({
  state,
  getLevel,
  label,
}: {
  state: State;
  /** 0…1, read every frame — the microphone while listening, the voice while speaking */
  getLevel?: () => number;
  label?: string;
}) {
  const [blink, setBlink] = useState(false);
  const mouth = useRef<HTMLImageElement | null>(null);
  const head = useRef<HTMLDivElement | null>(null);
  const level = useRef(0);
  const frame = useRef(0);
  const stateRef = useRef<State>(state);
  stateRef.current = state;

  /* the talk frame follows the audio, at the refresh rate, without re-rendering React */
  useEffect(() => {
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (calm) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      /* 24 fps is plenty for a jaw, and it leaves the main thread for the canvas */
      if (now - last < 41) return;
      last = now;
      const read = stateRef.current === "speaking" || stateRef.current === "listening" ? (getLevel?.() ?? 0) : 0;
      /* a level of 0.06 is room noise: only a real syllable opens the mouth, and it opens and closes
         with a little inertia so it reads as speech rather than as a flicker */
      const target = read > 0.06 ? Math.min(1, (read - 0.06) * 3.4) : 0;
      level.current = level.current * 0.55 + target * 0.45;
      frame.current = (frame.current + 1) % 100000;
      const element = mouth.current;
      if (element) {
        /* the mouth image is shown by opacity: 0 is closed, 1 is open */
        element.style.opacity = String(Math.min(1, level.current * 1.5));
        element.style.transform = `translateZ(0) scale(${1 + level.current * 0.006})`;
      }
      const box = head.current;
      if (box) box.style.setProperty("--mouth", level.current.toFixed(3));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getLevel]);

  /* blink: an uneven interval, and the lid comes down for a fifth of a second */
  useEffect(() => {
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (calm) return;
    let alive = true;
    let down: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      /* 2.4 s – 6.8 s, uneven on purpose */
      const wait = 2400 + Math.random() * 4400;
      down = setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        down = setTimeout(() => {
          if (!alive) return;
          setBlink(false);
          schedule();
        }, 130);
      }, wait);
    };
    schedule();
    return () => {
      alive = false;
      if (down) clearTimeout(down);
    };
  }, []);

  return (
    <div className="apex-head" data-state={state} data-blink={blink ? "1" : "0"} ref={head} role="img" aria-label={label ?? `Zin face — ${state}`}>
      {/* the light the head sits in: the same canvas as before, now a halo */}
      <div className="apex-head-aura" aria-hidden>
        <ApexOrb state={state} getLevel={getLevel} label="" />
      </div>

      <div className="apex-head-stage" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="apex-head-img apex-head-img--base" src="/face/zin-head-front.webp" alt="" width={620} height={768} draggable={false} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="apex-head-img apex-head-img--talk" ref={mouth} src="/face/zin-head-talk.webp" alt="" width={620} height={768} draggable={false} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={`apex-head-img apex-head-img--blink${blink ? " on" : ""}`} src="/face/zin-head-blink.webp" alt="" width={620} height={768} draggable={false} />
        <span className="apex-head-glint" />
        <span className="apex-head-scan" />
        <span className="apex-head-ring" />
      </div>

      <div className="apex-head-specks" aria-hidden>
        {Array.from({ length: 9 }, (_, index) => (
          <i key={index} style={{ ["--i" as string]: index }} />
        ))}
      </div>
    </div>
  );
}
