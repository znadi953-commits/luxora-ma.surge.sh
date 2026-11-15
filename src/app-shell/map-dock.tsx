"use client";

import Link from "next/link";

import { Icons } from "./icons";
import { CommandPalette } from "./palette";

/* The two pages that bring their own shell — /code (the console) and /os (the desk) — are focused
 * screens with no room for the main bar. But "where is everything?" must still have an answer there,
 * so they get this small dock: the same ⌘K search as every other page, and a button to the map.
 * Same two things, same corner, on both. */

export function MapDock() {
  return (
    <div className="zn-dock">
      <CommandPalette trigger="icon" />
      <Link href="/directory" className="zn-icon-btn" aria-label="Every page, in one place" title="Every page, in one place">
        <Icons.map />
      </Link>
    </div>
  );
}
