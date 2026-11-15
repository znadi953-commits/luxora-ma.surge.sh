"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { AUTOMATION_COPY } from "@/automation/copy";
import { CANVAS, PIECE_COUNT, RAILS, TOOLS } from "@/automation/flow";

import "./flow-canvas.css";

/* The canvas the screenshots stop short of.
 *
 * n8n, Make and Zapier all draw a workflow the same way: a row of tiles, left to right, each tile one
 * tool, each wire one dependency. That drawing is honest and it is incomplete — nothing in it survives
 * a Tuesday in March. This component mounts the same row in front of the reader, tile by tile, then
 * adds the four rails that run underneath it in production: the error branch, the retry with its key,
 * the alert with its watchdog on silence, the trace with its price.
 *
 * Every tile carries an icon drawn in code — no logo file, no icon package, no external request. Every
 * tile and rail is in the DOM from the first byte; the animation only moves them. A reader with
 * JavaScript off still reads the whole chain, its roles, and which pieces the demo leaves out; that is
 * why the "absent" label is always rendered and only hidden by CSS.
 *
 * The pieces arrive one at a time on purpose: the moment of arrival is the moment each one has to
 * justify itself.
 */

type Mode = "demo" | "prod";

const ICONS: Record<string, React.ReactNode> = {
  whatsapp: (
    <>
      <path d="M4.5 5.2h15v9.6h-9.2L4.5 18.6v-3.8z" />
      <circle cx="8.6" cy="10" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="12" cy="10" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="15.4" cy="10" r="0.85" fill="currentColor" stroke="none" />
    </>
  ),
  drive: (
    <>
      <path d="M12 4.4 20.4 18.8H3.6z" />
      <path d="M8.7 14.2h6.6" />
    </>
  ),
  vision: (
    <>
      <path d="M2.6 12S6.2 6.2 12 6.2 21.4 12 21.4 12 17.8 17.8 12 17.8 2.6 12 2.6 12z" />
      <circle cx="12" cy="12" r="2.7" />
      <path d="M17.6 5.4v2.6h-2.6" />
    </>
  ),
  sheets: (
    <>
      <rect x="3.6" y="4.4" width="16.8" height="15.2" rx="2.2" />
      <path d="M3.6 9.6h16.8M3.6 14.4h16.8M9.4 9.6v10M14.6 9.6v10" />
    </>
  ),
  queue: (
    <>
      <circle cx="10" cy="8.4" r="3.2" />
      <path d="M4.4 19c0-3.1 2.5-5.2 5.6-5.2 1.2 0 2.3.3 3.2.9" />
      <path d="M14.6 17.4l1.9 1.9 3.4-3.7" />
    </>
  ),
  reply: (
    <>
      <path d="M3.4 11.6 20.6 4.4l-6.8 16-2.9-6.1z" />
      <path d="M10.9 14.3 20.6 4.4" />
    </>
  ),
  errors: (
    <>
      <path d="M5.4 4.4v6.1c0 3 1.9 4.4 4.9 4.4h5.4" />
      <path d="M13.2 12.3l2.8 2.6-2.8 2.6" />
      <circle cx="5.4" cy="3.6" r="1.4" />
    </>
  ),
  retry: (
    <>
      <path d="M19.4 12a7.4 7.4 0 1 1-2.4-5.5" />
      <path d="M19.9 3.9v4.2h-4.2" />
      <circle cx="11.4" cy="13" r="1.5" />
      <path d="M12.5 14.1 15 16.6" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4.2a5 5 0 0 1 5 5v3.7l1.7 2.6H5.3L7 12.9V9.2a5 5 0 0 1 5-5z" />
      <path d="M10.1 18.4a2 2 0 0 0 3.8 0" />
    </>
  ),
  trace: (
    <>
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="M6.4 15.2 10 10.4l3.1 2.7 4.9-6" />
    </>
  ),
};

export function FlowCanvas({ lang, mode }: { lang: Lang; mode: Mode }) {
  const copy = AUTOMATION_COPY[lang];
  const digits = useMemo(() => new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-MA"), [lang]);

  const hostRef = useRef<HTMLDivElement | null>(null);
  /* Server-rendered with every piece already in place: a reader with JavaScript off (and a crawler)
     gets the whole chain and the four rails, not an empty canvas. The browser then rewinds to zero and
     builds it again, which is the thing worth watching. */
  const [revealed, setRevealed] = useState(PIECE_COUNT);
  const [run, setRun] = useState(0);
  const [started, setStarted] = useState(false);

  const width = TOOLS.length * CANVAS.pitch - CANVAS.gap;

  const present = useCallback((inDemo: boolean) => mode === "prod" || inDemo, [mode]);

  /* Start when the canvas is actually on screen — an animation that finishes above the fold is a
     static image by the time anyone looks at it. If the browser has no observer, start at once. */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (typeof IntersectionObserver === "undefined") {
      setStarted(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setStarted(true);
            observer.disconnect();
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    const reduced =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setRevealed(0);
    if (reduced) {
      setRevealed(PIECE_COUNT);
      return;
    }
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      setRevealed(count);
      if (count >= PIECE_COUNT) window.clearInterval(timer);
    }, 320);
    return () => window.clearInterval(timer);
  }, [started, mode, run]);

  const nodeOn = (index: number) => revealed > index;
  const railOn = (index: number) => revealed > TOOLS.length + index;

  const liveNodes = TOOLS.filter((tool, index) => nodeOn(index) && present(tool.inDemo)).length;
  const liveRails = RAILS.filter((rail, index) => railOn(index) && present(rail.inDemo)).length;

  return (
    <section className="zf" ref={hostRef} aria-labelledby="zf-title">
      <div className="zf-bar">
        <p className="zf-tally" aria-live="polite">
          {copy.ui.flowTally(digits.format(liveNodes), digits.format(liveRails))}
        </p>
        <button type="button" className="za-cta zf-build" onClick={() => setRun((value) => value + 1)}>
          {revealed === 0 ? copy.ui.flowBuild : copy.ui.flowReplay}
        </button>
      </div>

      <p className="zf-label">{copy.ui.flowNodes}</p>

      <div className="zf-scroll" dir="ltr">
        <div className="zf-row" style={{ width: `${width}px` }}>
          <svg
            className="zf-wires"
            width={width}
            height={CANVAS.top}
            viewBox={`0 0 ${width} ${CANVAS.top}`}
            aria-hidden="true"
            focusable="false"
          >
            {TOOLS.slice(1).map((tool, index) => {
              const x1 = index * CANVAS.pitch + CANVAS.tile;
              const x2 = (index + 1) * CANVAS.pitch;
              const y = CANVAS.top / 2;
              const d = `M${x1} ${y} C${x1 + 24} ${y}, ${x2 - 24} ${y}, ${x2 - 4} ${y}`;
              const live = nodeOn(index + 1);
              const on = present(tool.inDemo);
              return (
                <g key={tool.id} data-live={live} data-on={on}>
                  <path className="zf-wire-base" d={d} />
                  <path className="zf-wire-ink" d={d} pathLength={1} />
                  <path className="zf-wire-pulse" d={d} />
                  <circle className="zf-wire-dot" cx={x2 - 4} cy={y} r={2.6} />
                </g>
              );
            })}
          </svg>

          <ol className="zf-nodes" style={{ gap: `${CANVAS.gap}px` }}>
            {TOOLS.map((tool, index) => {
              const words = copy.tools[tool.id];
              const on = present(tool.inDemo);
              return (
                <li
                  key={tool.id}
                  className="zf-node"
                  style={{ width: `${CANVAS.tile}px` }}
                  data-in={nodeOn(index)}
                  data-on={on}
                  data-tool={tool.id}
                >
                  <span className="zf-tile">
                    <svg viewBox="0 0 24 24" className="zf-icon" aria-hidden="true" focusable="false">
                      {ICONS[tool.id]}
                    </svg>
                    <span className="zf-step">{index + 1}</span>
                  </span>
                  <span className="zf-name">{words.name}</span>
                  <span className="zf-role">{words.role}</span>
                  <span className="zf-absent" data-on={!on}>
                    {copy.ui.absent}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <p className="zf-label">{copy.ui.flowRails}</p>

      <ul className="zf-rails">
        {RAILS.map((rail, index) => {
          const words = copy.rails[rail.id];
          const on = present(rail.inDemo);
          return (
            <li key={rail.id} className="zf-rail" data-in={railOn(index)} data-on={on} data-rail={rail.id}>
              <span className="zf-rail-icon">
                <svg viewBox="0 0 24 24" className="zf-icon" aria-hidden="true" focusable="false">
                  {ICONS[rail.id]}
                </svg>
              </span>
              <span className="zf-rail-text">
                <span className="zf-rail-name">{words.name}</span>
                <span className="zf-rail-line">{words.line}</span>
              </span>
              <span className="zf-absent" data-on={!on}>
                {copy.ui.absent}
              </span>
            </li>
          );
        })}
      </ul>

      <p className="zf-honest">{copy.ui.flowHonest}</p>
      <p className="zf-icons">{copy.ui.flowIcons}</p>
    </section>
  );
}
