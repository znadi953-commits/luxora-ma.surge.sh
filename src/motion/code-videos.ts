/* "Code videos": motion graphics, explainers, 3D scenes and games written as code (HTML,
   canvas, SVG, Three.js) by an AI model from a prompt — the prompts collected in
   awesome-opus5-5-videos (MIT, https://github.com/yihui-dev/awesome-opus5-5-videos), each
   credited to the creator who shared it. The list lives in public/code-videos.json (built by
   scripts/gen-code-videos.mjs) and is only downloaded when the gallery opens. The chat makes
   one into a "video page" and records it as an MP4 (src/router-ui/recorder.ts). */

export type CodeVideo = {
  /** slug */
  s: string;
  /** title (often empty) */
  t: string;
  /** author handle and profile link */
  a: string;
  au: string;
  /** the creator's original post */
  u: string;
  /** motion | 3d | explainer | interactive */
  c: string;
  /** tech tags: canvas, svg, threejs, shader, gsap, css, audio, playable, particles, pixel, webgl, physics, ai-image */
  g: string[];
  /** the prompt */
  p: string;
  /** 1 when only part of the prompt was shared */
  x: 0 | 1;
  /** poster picture */
  i: string;
  /** a live remake on skillry.dev, if any */
  r: string;
  /** date added (YYYY-MM-DD) */
  d: string;
};

export const CODE_VIDEO_SOURCE = "https://github.com/yihui-dev/awesome-opus5-5-videos";

export const CATEGORIES: { id: string; label: string }[] = [
  { id: "all", label: "All" },
  { id: "motion", label: "Motion graphics" },
  { id: "explainer", label: "Explainers" },
  { id: "3d", label: "3D scenes" },
  { id: "interactive", label: "Games & toys" },
];

export const TECH_TAGS = ["canvas", "threejs", "shader", "svg", "gsap", "particles", "physics", "pixel", "audio"];

export function categoryLabel(id: string): string {
  return CATEGORIES.find((entry) => entry.id === id)?.label ?? id;
}

/** A readable title: the given one, else the prompt's first sentence. */
export function titleOf(video: CodeVideo): string {
  if (video.t) return video.t;
  const text = video.p
    .replace(/<\/?[a-z_-]+>/gi, " ")
    .replace(/[#*`>_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentence = /^(.{12,90}?[.!?])(\s|$)/.exec(text)?.[1] ?? text;
  return sentence.length > 84 ? `${sentence.slice(0, 82).trimEnd()}…` : sentence;
}

/** Prompts with blanks for the user to fill in (<website url>, [your product], {{brand}}) —
    not the <direction>…</direction> sections many prompts are written in. */
export function hasBlanks(prompt: string): boolean {
  return /<[a-z][^<>="'\n]{0,30}\s[^<>="'\n]{1,30}>|<(?:url|link|website|site|brand|product|company|name|topic|logo|handle|app)>|\[(?:your|insert|add|put|enter|brand|company|product|website|url|name)[^\]\n]*\]|\{\{[^}\n]+\}\}/i.test(prompt);
}

export function matches(video: CodeVideo, words: string[]): boolean {
  if (!words.length) return true;
  const haystack = `${video.t} ${video.a} ${video.g.join(" ")} ${video.c} ${video.p}`.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

/** The chat message that makes one prompt into a recordable video page. */
export function videoRequest(video: CodeVideo): string {
  const playable = video.c === "interactive" || video.g.includes("playable");
  const rules = playable
    ? [
        "🎮 Build this as ONE self-contained HTML page (a game or interactive toy):",
        "- full-screen stage that fits a phone and a computer (no scrolling), playable with touch and keyboard, with a short title screen;",
        "- draw the scene on ONE full-window <canvas> (2D canvas, or Three.js for 3D) sized to window.innerWidth × window.innerHeight × devicePixelRatio, so it can also be recorded as a video.",
      ]
    : [
        "🎬 Make this as a video page — ONE self-contained HTML file that plays by itself like a motion-graphics video:",
        "- full-screen stage, no scrolling, no page sections, no buttons; 10–30 seconds, then it loops;",
        "- draw EVERYTHING (shapes, text, numbers, logos) on ONE <canvas> that fills the window — 2D canvas, or Three.js for 3D — sized to window.innerWidth × window.innerHeight × devicePixelRatio and animated from the elapsed time with requestAnimationFrame, so the app can record it as an MP4;",
        "- lay every scene out from the canvas width and height, so it works in 9:16 (Reels) and 16:9.",
      ];
  const partial = video.x ? "\n(Only part of the original prompt was shared — fill in the rest sensibly.)" : "";
  return `${rules.join("\n")}\n\nThe idea${video.a ? ` (shared by @${video.a})` : ""}:\n"""\n${video.p}\n"""${partial}`;
}
