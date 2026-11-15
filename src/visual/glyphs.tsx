/* Zin's own marks for the engines, the agents and the tools.
 *
 * The brief asked for icons for "the AI models on the site, the agents and the tools". Two rules
 * shaped every one of these:
 *
 *   1. NOT SOMEBODY ELSE'S LOGO. Google's, OpenAI's, Groq's and ElevenLabs' marks are their
 *      trademarks; pasting them into our page is both a licensing question and a lie about a
 *      partnership. So each engine gets a geometric mark that says what it IS — Gemini a split
 *      facet, Groq a lightning lattice, OpenAI a ringed knot, ElevenLabs a sound column, Edge a
 *      wave, Cloudflare an arrow-shield, Hugging Face a face-plate, Pollinations a bloom — drawn
 *      here, in the site's palette, at one weight and one grid (24 × 24, 1.6 stroke).
 *
 *   2. ONE GRID, ONE WEIGHT. A wall of icons only looks designed if the icons agree on their
 *      geometry: 24-box, 18-unit live area, round caps, and a filled accent that is always a single
 *      element so the eye can find the same rhythm in every tile.
 *
 * Pure SVG, no imports, no fonts — it renders on the server, weighs nothing, and takes its colour
 * from `currentColor`.
 */

export type GlyphId =
  | "gemini"
  | "openai"
  | "groq"
  | "elevenlabs"
  | "edge"
  | "cloudflare"
  | "huggingface"
  | "pollinations"
  | "openrouter"
  | "whisper"
  | "agent"
  | "tools"
  | "search"
  | "image"
  | "video"
  | "site"
  | "voice"
  | "map"
  | "data"
  | "security";

const S = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Glyph({ id, className }: { id: GlyphId; className?: string }) {
  switch (id) {
    /* ── the engines ─────────────────────────────────────────────────── */
    case "gemini":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M12 3c.6 4.3 3.7 7.4 8 8-4.3.6-7.4 3.7-8 8-.6-4.3-3.7-7.4-8-8 4.3-.6 7.4-3.7 8-8Z" {...S} />
          <path d="M18.5 4.5v3M17 6h3" {...S} />
        </svg>
      );
    case "openai":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <circle cx="12" cy="12" r="4.2" {...S} />
          <path d="M12 7.8c2.6-3 6.6-1.3 6.6 2.2 0 2.6-2 4.2-4.4 4.6M12 16.2c-2.6 3-6.6 1.3-6.6-2.2 0-2.6 2-4.2 4.4-4.6" {...S} />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "groq":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M13.5 3 5 13.5h5L9.5 21 19 10.5h-5.2L13.5 3Z" {...S} />
          <circle cx="13.5" cy="4.6" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "elevenlabs":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M7 6v12M10.5 8.5v7M14 5v14M17.5 9.5v5" {...S} />
        </svg>
      );
    case "edge":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M3 14c3.2 0 4-6 7.4-6 3 0 4 3.4 7.4 3.4 1.5 0 2.6-.5 3.2-1.2" {...S} />
          <path d="M3.6 18.5c3.6 0 4.4-3.4 7.8-3.4 3 0 4 2.2 7 2.2" {...S} opacity=".55" />
          <circle cx="17.6" cy="8.6" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      );
    case "cloudflare":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M5 17.5h13.2c.9 0 1.8-.7 1.8-1.8 0-2.4-1.8-4.3-4.1-4.5-.5-2.2-2.4-3.8-4.7-3.8-2.6 0-4.7 2-4.8 4.6C4.1 12.3 3 13.6 3 15c0 1.4 1 2.5 2 2.5Z" {...S} />
          <path d="M9 11.4 12 20" {...S} opacity=".5" />
        </svg>
      );
    case "huggingface":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="4" y="5.5" width="16" height="13" rx="5.5" {...S} />
          <circle cx="9" cy="11" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="11" r="1.2" fill="currentColor" stroke="none" />
          <path d="M9.5 15c1.6 1.1 3.4 1.1 5 0" {...S} />
        </svg>
      );
    case "pollinations":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M12 20V9.5" {...S} />
          <path d="M12 12C12 8.4 9.6 6.5 6.5 6.5c0 3.1 1.9 5.5 5.5 5.5ZM12 10.6c0-3 2-4.6 4.6-4.6 0 2.6-1.6 4.6-4.6 4.6Z" {...S} />
          <circle cx="12" cy="20.4" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "openrouter":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M3 12h4l3-5 4 10 3-5h4" {...S} />
          <circle cx="3.4" cy="12" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="20.6" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "whisper":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M4 11v2M7.2 8.5v7M10.4 6v12M13.6 8v8M16.8 9.5v5M20 11.4v1.2" {...S} />
        </svg>
      );

    /* ── the agents, the tools ───────────────────────────────────────── */
    case "agent":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="4.5" y="8" width="15" height="10.5" rx="3.5" {...S} />
          <path d="M12 4.5V8M9 5.5h6" {...S} />
          <circle cx="9.2" cy="13" r="1.25" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="13" r="1.25" fill="currentColor" stroke="none" />
          <path d="M3 12.5v2.5M21 12.5v2.5" {...S} opacity=".5" />
        </svg>
      );
    case "tools":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M14.5 4.5a4 4 0 0 0 5 5l-9.5 9.5a2.8 2.8 0 0 1-4-4L15.5 5.5" {...S} />
          <circle cx="5.6" cy="18.4" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "search":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <circle cx="10.6" cy="10.6" r="6.1" {...S} />
          <path d="M15.2 15.2 20 20" {...S} />
          <path d="M7.8 10.6h5.6M10.6 7.8v5.6" {...S} opacity=".5" />
        </svg>
      );
    case "image":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="3.5" y="5" width="17" height="14" rx="3" {...S} />
          <circle cx="8.6" cy="10" r="1.4" fill="currentColor" stroke="none" />
          <path d="M4.5 16.5 9.8 12l3.4 3.2 2.6-2.2 3.7 3.5" {...S} />
        </svg>
      );
    case "video":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="3.5" y="6" width="12.5" height="12" rx="3" {...S} />
          <path d="M16 11.2 20.5 8.6v6.8L16 12.8" {...S} />
        </svg>
      );
    case "site":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.6" {...S} />
          <path d="M3.5 9h17M7 6.7h.01M9.6 6.7h.01" {...S} />
          <path d="M7.5 12.5h5M7.5 15.5h8" {...S} opacity=".55" />
        </svg>
      );
    case "voice":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="9.2" y="3.5" width="5.6" height="10" rx="2.8" {...S} />
          <path d="M5.8 11.4a6.2 6.2 0 0 0 12.4 0M12 17.6V20.5M9 20.5h6" {...S} />
        </svg>
      );
    case "map":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M12 21s6.4-6.2 6.4-11A6.4 6.4 0 0 0 5.6 10c0 4.8 6.4 11 6.4 11Z" {...S} />
          <circle cx="12" cy="10" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "data":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <ellipse cx="12" cy="6.4" rx="7" ry="2.6" {...S} />
          <path d="M5 6.4v5.2c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6.4" {...S} />
          <path d="M5 11.6v5.2c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-5.2" {...S} opacity=".6" />
        </svg>
      );
    case "security":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M12 3.2 19 6v6c0 4.3-3 7.4-7 8.8-4-1.4-7-4.5-7-8.8V6l7-2.8Z" {...S} />
          <path d="M9 12.2 11.2 14.4 15.2 9.8" {...S} />
        </svg>
      );
  }
}

export const ENGINE_GLYPHS: { id: GlyphId; name: string; what: string; tone: string }[] = [
  { id: "gemini", name: "Gemini", what: "text · images · prompt", tone: "sky" },
  { id: "openai", name: "OpenAI", what: "GPT · images · whisper · voices", tone: "mint" },
  { id: "groq", name: "Groq", what: "fast text · whisper", tone: "amber" },
  { id: "elevenlabs", name: "ElevenLabs", what: "studio voices", tone: "violet" },
  { id: "edge", name: "Edge neural", what: "read-aloud · Darija", tone: "sky" },
  { id: "cloudflare", name: "Cloudflare", what: "FLUX images", tone: "amber" },
  { id: "huggingface", name: "Hugging Face", what: "FLUX HD · LTX video", tone: "amber" },
  { id: "openrouter", name: "OpenRouter", what: "free models", tone: "violet" },
  { id: "pollinations", name: "Pollinations", what: "keyless images", tone: "mint" },
  { id: "whisper", name: "Whisper", what: "speech to text", tone: "mint" },
];

export const TOOL_GLYPHS: { id: GlyphId; name: string; what: string; href: string; tone: string }[] = [
  { id: "agent", name: "Agent", what: "a task, run step by step", href: "/agent", tone: "sky" },
  { id: "tools", name: "Tools", what: "61 tools, one catalogue", href: "/tools", tone: "mint" },
  { id: "search", name: "Search", what: "the live web, read properly", href: "/chat", tone: "sky" },
  { id: "image", name: "Images", what: "a picture from a sentence", href: "/studio", tone: "amber" },
  { id: "video", name: "Video", what: "clips that move", href: "/motion", tone: "violet" },
  { id: "site", name: "Sites", what: "a page, published", href: "/studio", tone: "mint" },
  { id: "voice", name: "Voice", what: "six engines, one ladder", href: "/voice", tone: "violet" },
  { id: "map", name: "Live watch", what: "what is above you now", href: "/watch", tone: "sky" },
  { id: "data", name: "Leads", what: "real businesses, real phones", href: "/leads", tone: "amber" },
  { id: "security", name: "Audits", what: "SEO and security, measured", href: "/security", tone: "mint" },
];

export function EngineIcon({ id, className }: { id: GlyphId; className?: string }) {
  return (
    <span className={`glyph glyph--${id}${className ? ` ${className}` : ""}`}>
      <Glyph id={id} />
    </span>
  );
}

export function GlyphMark({ id, className }: { id: GlyphId; className?: string }) {
  return <Glyph id={id} className={className} />;
}
