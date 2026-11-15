/* eslint-disable @next/next/no-img-element */
"use client";

import type { ReactNode } from "react";

/* Jmara (l-jmara = the ember) — Zin's fox.
 *
 * Three drawings of the same character, not three characters: sitting (idle, and talking, because
 * a talking fox that changes shape mid-sentence reads as a glitch), with headphones (listening and
 * thinking), waving (when you pet her). The pose is chosen by `pose`, and the motion lives in
 * copilot.css so the whole page keeps one rhythm.
 *
 * The drawings are ours: drawn from the sticker the brief supplied, same animal, same palette —
 * an ember fox with a cream chest and a tail that is mostly cream at the tip. Nothing is copied
 * from anywhere, and nothing is fetched from anywhere.
 */

export type FoxPose = "idle" | "listen" | "think" | "talk" | "pet";

const POSE_FILE: Record<FoxPose, "idle" | "think" | "pet"> = {
  idle: "idle",
  talk: "idle",
  listen: "think",
  think: "think",
  pet: "pet",
};

export function Jmara({ pose = "idle", caption }: { pose?: FoxPose; caption?: ReactNode }) {
  return (
    <div className="cp-fox" data-pose={pose} data-testid="jmara" role="img" aria-label="Jmara, Zin's ember fox">
      <div className="cp-fox-ring" />
      <div className="cp-fox-shadow" />
      <div className="cp-fox-stage">
        <img data-pose="idle" src="/copilot/jmara-sticker.webp" alt="" width={520} height={502} draggable={false} data-active={POSE_FILE[pose] === "idle" ? "1" : "0"} />
        <img data-pose="think" src="/copilot/jmara-headset.webp" alt="" width={520} height={495} draggable={false} />
        <img data-pose="pet" src="/copilot/jmara-wave.webp" alt="" width={520} height={501} draggable={false} />
      </div>
      <i className="cp-fox-spark" />
      <i className="cp-fox-spark" />
      <i className="cp-fox-spark" />
      <i className="cp-fox-spark" />
      {caption ? <div className="cp-fox-caption">{caption}</div> : null}
    </div>
  );
}
