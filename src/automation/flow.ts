/* The workflow, piece by piece — the canvas the screenshots leave half-drawn.
 *
 * Every capture sent to us is a single row of tiles: trigger, action, action, post. n8n, Make and
 * Zapier all draw it the same way, and the drawing is honest — it is just incomplete. This file is
 * the row of tiles *and* the four rails that run underneath it in production: the error branch, the
 * retry with its idempotency key, the alert with its watchdog on silence, the trace with its price.
 *
 * The chain is the receipt case, because it is the one case on this page that is fully written down:
 * a photo of a thermal receipt arrives on WhatsApp, is copied to a drive, is read by a vision model
 * that is allowed to answer "I did not read that", becomes one row in a spreadsheet, waits for a
 * person to say yes, and leaves as a reply carrying the same idempotency key it arrived with.
 *
 * Nothing here is a client result and nothing here is a brand logo: the icons are drawn in code, in
 * the same stroke weight as the rest of the page. A tool added here and not named in copy.ts does not
 * compile — that is the only reason the type is this strict.
 */

export type ToolId = "whatsapp" | "drive" | "vision" | "sheets" | "queue" | "reply";

export type Tool = {
  id: ToolId;
  /** false = the tile only exists once the workflow is built for production */
  inDemo: boolean;
};

/** The chain, in the order the tokens travel. */
export const TOOLS: Tool[] = [
  { id: "whatsapp", inDemo: true },
  { id: "drive", inDemo: true },
  { id: "vision", inDemo: true },
  { id: "sheets", inDemo: true },
  { id: "queue", inDemo: false },
  { id: "reply", inDemo: true },
];

export type RailId = "errors" | "retry" | "alert" | "trace";

export type Rail = {
  id: RailId;
  /** the rails are production-only by definition: no capture ever shows one */
  inDemo: boolean;
};

export const RAILS: Rail[] = [
  { id: "errors", inDemo: false },
  { id: "retry", inDemo: false },
  { id: "alert", inDemo: false },
  { id: "trace", inDemo: false },
];

export const TOOL_COUNT = TOOLS.length;
export const RAIL_COUNT = RAILS.length;

/** How many pieces the canvas holds — the number the tally and the audit both read. */
export const PIECE_COUNT = TOOL_COUNT + RAIL_COUNT;

/** Nodes that exist in the naive demo: the rail count is zero there, and the human gate is gone. */
export const DEMO_PIECE_COUNT = TOOLS.filter((tool) => tool.inDemo).length;

/** Geometry shared by the markup, the SVG connectors and the CSS. One pitch, no measurement at runtime. */
export const CANVAS = {
  tile: 132,
  gap: 44,
  pitch: 176,
  top: 56,
} as const;
