"use client";

/* The workflow editor's icon set — every glyph drawn here, in one visual language:
 * a 24-unit box, 1.7 stroke, round caps, no fills except where a dot reads better.
 *
 * Why its own file: a node editor lives or dies on its icons. Emoji (what this page used before)
 * render differently on every phone and carry no meaning at 16 px; a borrowed brand logo (a mail
 * envelope in Google's colours, a Slack pinwheel) is somebody else's trademark. These are ours:
 * one grid, one weight, one corner radius, so forty nodes still look like one product.
 */

type IconProps = { size?: number; className?: string };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export type GlyphName =
  | "input"
  | "llm"
  | "web"
  | "knowledge"
  | "code"
  | "if"
  | "template"
  | "image"
  | "output"
  | "mail"
  | "filter"
  | "spark"
  | "edit"
  | "model"
  | "parser"
  | "draft"
  | "bell"
  | "plus"
  | "search"
  | "select"
  | "pan"
  | "layout"
  | "magic"
  | "zoomIn"
  | "zoomOut"
  | "fit"
  | "play"
  | "stop"
  | "check"
  | "warn"
  | "clock"
  | "trash"
  | "copy"
  | "chevron"
  | "download"
  | "upload"
  | "book"
  | "gauge"
  | "facebook"
  | "telegram"
  | "x"
  | "instagram";

export function Glyph({ name, size = 20, className }: IconProps & { name: GlyphName }) {
  const p = { ...base(size), className };
  switch (name) {
    case "input":
      return (
        <svg {...p}>
          <path d="M4 7h9M4 12h6M4 17h9" />
          <path d="M17 9v6l3-3-3-3" />
        </svg>
      );
    case "llm":
    case "spark":
      return (
        <svg {...p}>
          <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5 10.1 12.8 4.5 10.9 10.1 9Z" />
          <path d="M18.5 16.5v3M17 18h3" />
        </svg>
      );
    case "web":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.2" />
          <path d="M3.8 12h16.4M12 3.8c2.6 2.4 2.6 13.9 0 16.4M12 3.8c-2.6 2.4-2.6 13.9 0 16.4" />
        </svg>
      );
    case "knowledge":
    case "book":
      return (
        <svg {...p}>
          <path d="M4 5.5A2 2 0 0 1 6 3.5h5v16H6a2 2 0 0 0-2 2Z" />
          <path d="M20 5.5a2 2 0 0 0-2-2h-5v16h5a2 2 0 0 1 2 2Z" />
        </svg>
      );
    case "code":
      return (
        <svg {...p}>
          <path d="M9 7 4.5 12 9 17M15 7l4.5 5L15 17" />
        </svg>
      );
    case "if":
      return (
        <svg {...p}>
          <path d="M12 4v5" />
          <path d="M12 9 6.5 14v6M12 9l5.5 5v6" />
          <circle cx="12" cy="4" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case "template":
      return (
        <svg {...p}>
          <rect x="3.6" y="4.5" width="16.8" height="15" rx="2.4" />
          <path d="M3.6 9.4h16.8M9.2 9.4v10.1" />
        </svg>
      );
    case "image":
      return (
        <svg {...p}>
          <rect x="3.6" y="4.8" width="16.8" height="14.4" rx="2.4" />
          <circle cx="9" cy="10" r="1.6" />
          <path d="m4.6 17.4 4.2-4 3 2.6 3.2-3.4 4.4 4.8" />
        </svg>
      );
    case "output":
    case "check":
      return (
        <svg {...p}>
          <path d="m4.5 12.6 4.6 4.6L19.5 6.6" />
        </svg>
      );
    case "mail":
      return (
        <svg {...p}>
          <rect x="3" y="5.4" width="18" height="13.2" rx="2.6" />
          <path d="m4.2 7 7.8 6 7.8-6" />
        </svg>
      );
    case "filter":
      return (
        <svg {...p}>
          <path d="M20 5H4l6.2 7.4V19l3.6-2.2v-4.4Z" />
        </svg>
      );
    case "edit":
      return (
        <svg {...p}>
          <path d="M4 20h4.2L20 8.2a2.1 2.1 0 0 0-3-3L5.2 17Z" />
          <path d="M15.6 6.6 18.4 9.4" />
        </svg>
      );
    case "model":
      return (
        <svg {...p}>
          <path d="M2.6 12c2.6-4.6 6-7 9.4-7s6.8 2.4 9.4 7c-2.6 4.6-6 7-9.4 7s-6.8-2.4-9.4-7Z" />
          <circle cx="12" cy="12" r="2.6" />
        </svg>
      );
    case "parser":
      return (
        <svg {...p}>
          <path d="M12 3.6v3.2M12 17.2v3.2M3.6 12h3.2M17.2 12h3.2M6.5 6.5l2.2 2.2M15.3 15.3l2.2 2.2M17.5 6.5l-2.2 2.2M8.7 15.3l-2.2 2.2" />
          <circle cx="12" cy="12" r="2.4" />
        </svg>
      );
    case "draft":
      return (
        <svg {...p}>
          <path d="M6 3.6h8l4.4 4.4v12.4H6Z" />
          <path d="M14 3.6V8h4.4M8.8 12.4h6.4M8.8 16h4.4" />
        </svg>
      );
    case "bell":
      return (
        <svg {...p}>
          <path d="M6.4 10a5.6 5.6 0 0 1 11.2 0c0 4 1.6 5.4 1.6 5.4H4.8S6.4 14 6.4 10Z" />
          <path d="M10.2 18.6a2 2 0 0 0 3.6 0" />
        </svg>
      );
    case "plus":
      return (
        <svg {...p}>
          <path d="M12 5.5v13M5.5 12h13" />
        </svg>
      );
    case "search":
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="6.4" />
          <path d="m16 16 4 4" />
        </svg>
      );
    case "select":
      return (
        <svg {...p}>
          <path d="M6 3.5 18.5 12 13 13.4 10.6 19Z" />
        </svg>
      );
    case "pan":
      return (
        <svg {...p}>
          <path d="M12 3.5v17M3.5 12h17M9.4 6.1 12 3.5l2.6 2.6M9.4 17.9 12 20.5l2.6-2.6M6.1 9.4 3.5 12l2.6 2.6M17.9 9.4 20.5 12l-2.6 2.6" />
        </svg>
      );
    case "layout":
      return (
        <svg {...p}>
          <rect x="3.6" y="4.4" width="6.4" height="15.2" rx="1.8" />
          <rect x="13.6" y="4.4" width="6.8" height="6.6" rx="1.8" />
          <rect x="13.6" y="13.4" width="6.8" height="6.2" rx="1.8" />
        </svg>
      );
    case "magic":
      return (
        <svg {...p}>
          <path d="m5 19 9.4-9.4M16.4 5.2l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1Z" />
          <path d="M5.6 5.2 6.3 7l1.8.7-1.8.7-.7 1.8-.7-1.8L3.1 7.7 4.9 7Z" />
        </svg>
      );
    case "zoomIn":
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="6.4" />
          <path d="m16 16 4 4M11 8.4v5.2M8.4 11h5.2" />
        </svg>
      );
    case "zoomOut":
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="6.4" />
          <path d="m16 16 4 4M8.4 11h5.2" />
        </svg>
      );
    case "fit":
      return (
        <svg {...p}>
          <path d="M9 4.4H4.4V9M15 4.4h4.6V9M9 19.6H4.4V15M15 19.6h4.6V15" />
        </svg>
      );
    case "play":
      return (
        <svg {...p}>
          <path d="M8 5.4 18.4 12 8 18.6Z" />
        </svg>
      );
    case "stop":
      return (
        <svg {...p}>
          <rect x="6.4" y="6.4" width="11.2" height="11.2" rx="2" />
        </svg>
      );
    case "warn":
      return (
        <svg {...p}>
          <path d="M12 4.2 21 19.4H3Z" />
          <path d="M12 9.6v4.2M12 16.6h.01" />
        </svg>
      );
    case "clock":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.2" />
          <path d="M12 7.6V12l3 1.9" />
        </svg>
      );
    case "trash":
      return (
        <svg {...p}>
          <path d="M4.6 7h14.8M9.4 7V4.8h5.2V7M6.6 7l.8 12.2h9.2L17.4 7" />
        </svg>
      );
    case "copy":
      return (
        <svg {...p}>
          <rect x="8.4" y="8.4" width="11.2" height="11.2" rx="2.2" />
          <path d="M15.6 5.6H6.6a2 2 0 0 0-2 2v9" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...p}>
          <path d="m7 10 5 5 5-5" />
        </svg>
      );
    case "download":
      return (
        <svg {...p}>
          <path d="M12 4.4v10M7.8 10.4 12 14.6l4.2-4.2M4.6 19.4h14.8" />
        </svg>
      );
    case "upload":
      return (
        <svg {...p}>
          <path d="M12 15V5M7.8 9.2 12 5l4.2 4.2M4.6 19.4h14.8" />
        </svg>
      );
    /* ── the networks ──────────────────────────────────────────────────
       Four marks a client recognises at 16 px without reading the label: Meta's f, Telegram's
       paper plane, X's crossing strokes, Instagram's rounded camera. Drawn on the same 24-unit
       grid as the rest of the set, in currentColor, so a node keeps the board's language instead of
       dropping a multicoloured sticker on it. */
    case "facebook":
      return (
        <svg {...p}>
          <rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" />
          <path d="M14.9 8.2h-1.3c-.9 0-1.5.6-1.5 1.6v1.5h2.6l-.4 2.5h-2.2v5.4" />
        </svg>
      );
    case "telegram":
      return (
        <svg {...p}>
          <path d="M20.6 4.4 2.9 11.1c-.7.3-.7 1.2 0 1.4l3.9 1.3 1.5 4.6c.2.6 1 .8 1.4.3l2.1-2.4 3.8 2.8c.6.4 1.4.1 1.6-.6l3.6-12.9c.2-.8-.6-1.5-1.2-1.2Z" />
          <path d="m7.1 13.8 10.2-6.4-8 7.5" />
        </svg>
      );
    case "x":
      return (
        <svg {...p}>
          <path d="M4.4 4.4h3.3l5.1 6.8 5.4-6.8h1.9l-6.5 8.1 6.9 9.1h-3.3l-5.4-7.2-5.7 7.2H4.2l6.9-8.6Z" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...p}>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="5.2" />
          <circle cx="12" cy="12" r="4.1" />
          <circle cx="17.1" cy="6.9" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "gauge":
      return (
        <svg {...p}>
          <path d="M4.2 17.4a8.4 8.4 0 1 1 15.6 0" />
          <path d="m12 13.4 3.6-3.2" />
          <circle cx="12" cy="14.4" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
  }
}

/** The icon a workflow step of each kind wears. */
export const STEP_GLYPH: Record<string, GlyphName> = {
  input: "input",
  llm: "llm",
  web: "web",
  knowledge: "knowledge",
  code: "code",
  if: "if",
  template: "template",
  image: "image",
  output: "output",
  facebook: "facebook",
  telegram: "telegram",
  x: "x",
  instagram: "instagram",
};
