"use client";

import { useState } from "react";

import "./loader.css";

/* The ring loader, drawn the way the reference did it: one circle, one arc, CSS only.
 *
 * It is a component because it is used: the twelve captures of the tour are lazy images on a slow
 * connection, and a card that is empty for a second looks broken. The ring fills that second and
 * disappears when the picture arrives — and if the picture fails, it is replaced by the path, not by
 * an empty box.
 *
 * No canvas, no script loop, no library: a border with one transparent side, turning.
 */

export function RingLoader({ size = 28, label }: { size?: number; label?: string }) {
  return (
    <span className="ring-loader" style={{ ["--ring" as string]: `${size}px` }} role="status" aria-label={label ?? "chargement"}>
      <span className="ring-loader-arc" aria-hidden />
    </span>
  );
}

/** One capture of the tour: the ring until it is decoded, the picture once it is. */
export function ShotImage({
  src,
  alt,
  width,
  height,
  priority = false,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  priority?: boolean;
}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <span className="shot" data-state={state}>
      {state === "loading" ? <RingLoader label={alt} /> : null}
      {state !== "failed" ? (
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
        />
      ) : (
        <span className="shot-failed">{alt}</span>
      )}
    </span>
  );
}
