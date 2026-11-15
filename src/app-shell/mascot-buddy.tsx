"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { colourFor } from "@/mascot/palette";
import { STATE_TEXT, stateForEvent, type MascotState } from "@/mascot/states";
import { mascotSvg } from "@/mascot/svg";
import { onAgentSignal, type MascotSignal } from "@/mascot/live";

/* The buddy in the corner.
 *
 * Reference piece, panel 4: the mascot sits on a small pedestal beside a list of tools and shows what
 * each agent is doing. Ours sits in the bottom-left of the chat, takes the colour of the model that is
 * answering, and reads the run out loud — one line, always the last thing that actually happened.
 *
 * Four rules, because a mascot that gets them wrong is worse than no mascot:
 *
 *   · IT NEVER LIES. The face comes from the event, through the same `stateForEvent` the gallery
 *     documents. No random idling, no "dancing" while a tool is failing.
 *   · IT NEVER BECOMES THE CONTENT. 56px, one line of text, collapsible, and it sits over nothing:
 *     it is fixed to the corner with a safe area, and it stops moving entirely under
 *     `prefers-reduced-motion`.
 *   · IT CAN BE TURNED OFF. One click folds it to a dot, and the choice is remembered locally.
 *   · IT IS THE SAME DRAWING as the file and the card — `mascotSvg()` — so a screenshot of the corner
 *     and the asset a client downloads are the same object.
 */

const MUTE_KEY = "zin.mascot.muted";

export function MascotBuddy() {
  const [state, setState] = useState<MascotState>("idle");
  const [line, setLine] = useState("");
  const [colour, setColour] = useState("zin");
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const reset = useRef<number | null>(null);

  useEffect(() => {
    setMuted(window.localStorage.getItem(MUTE_KEY) === "1");
    setReady(true);
  }, []);

  useEffect(() => {
    const stop = onAgentSignal((signal: MascotSignal) => {
      /* the model that answered owns the colour, from the moment it says hello */
      if (signal.type === "model" || signal.type === "route") {
        const name = String((signal as unknown as { provider?: string }).provider ?? "");
        if (name) setColour(name);
      }
      const next = stateForEvent(signal);
      if (!next) return;
      setState(next);
      const said = typeof signal.detail === "string" && signal.detail.trim() ? signal.detail.trim() : typeof signal.note === "string" ? signal.note.trim() : "";
      if (said) setLine(said.slice(0, 64));
      if (next === "done" || next === "error" || next === "party") {
        /* after the end, go back to breathing — but only after the person had time to see it */
        if (reset.current) window.clearTimeout(reset.current);
        reset.current = window.setTimeout(() => {
          setState("idle");
          setLine("");
        }, 6000);
      }
    });
    return () => {
      stop();
      if (reset.current) window.clearTimeout(reset.current);
    };
  }, []);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    window.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  };

  if (!ready) return null;

  if (muted) {
    return (
      <button type="button" className="zn-buddy-dot" onClick={toggle} aria-label="Show the mascot" title="Show the mascot">
        <span style={{ background: colourFor(colour) }} />
      </button>
    );
  }

  return (
    <aside className="zn-buddy" data-state={state} aria-live="polite">
      <button type="button" className="zn-buddy-close" onClick={toggle} aria-label="Hide the mascot" title="Hide the mascot">
        ×
      </button>
      <span className="zn-buddy-body" dangerouslySetInnerHTML={{ __html: mascotSvg({ state, colour, size: 56, label: `Zin: ${STATE_TEXT[state].en}` }) }} />
      <Link className="zn-buddy-text" href="/mascot" title="Ouvrir la page du mascotte — les états, les couleurs, la carte">
        <b>{STATE_TEXT[state].ar}</b>
        <span>{line || STATE_TEXT[state].en}</span>
      </Link>
    </aside>
  );
}
