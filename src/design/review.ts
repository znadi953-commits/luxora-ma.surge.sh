import { askJson } from "@/agent/json";
import type { ChatMessage } from "@/router/engine";

/* A design review that measures before it judges.

   The design briefs in src/skills/library.ts (Apple HIG, Material 3, WCAG 2.2) say what a screen
   must do; this makes them runnable on a real page or a real screenshot. Two halves:

   - MEASURED, on a URL: contrast of the colour pairs the page actually declares (WCAG AA 4.5:1),
     a removed focus ring, text under 12 px, tap-target sizes, reduced-motion, heading order, alt
     text, language. Deterministic, no model, and the numbers are reported as numbers.
   - JUDGED, on a screenshot the user attached: a vision model looks at it against the platform
     brief. It is told to point at what is visible and never invent a measurement it cannot see. */

export type DesignCheck = { id: string; label: string; ok: boolean; detail: string };

export type DesignFinding = { severity: "blocker" | "major" | "minor"; area: string; what: string; fix: string };

export type DesignReview = {
  ok: true;
  target: string;
  platform: string;
  measured: DesignCheck[];
  findings: DesignFinding[];
  quickWins: string[];
  score: number | null;
  text: string;
  sawPicture: boolean;
};

const UA = "Mozilla/5.0 (compatible; ZinDesign/1.0; +https://luxora-studio-blush.vercel.app)";

const PLATFORMS: Record<string, { label: string; brief: string }> = {
  web: {
    label: "Web",
    brief:
      "WCAG 2.2 AA and ordinary web craft: contrast 4.5:1 for body text (3:1 for large text and UI borders), a visible focus ring, 44×44 px touch targets with 8 px between them, readable at 200% zoom and 320 px wide without horizontal scroll, labels on every field, errors next to the field, motion respecting prefers-reduced-motion.",
  },
  ios: {
    label: "iOS",
    brief:
      "Apple Human Interface Guidelines: 44 pt tap targets, a tab bar for 2–5 destinations, the primary action bottom-right, sheets for short tasks with a grabber and a way out, Dynamic Type up to 200% without clipping, semantic colours in Dark Mode, safe areas and the Dynamic Island respected, system font.",
  },
  android: {
    label: "Android",
    brief:
      "Material 3: colour roles (primary / surface / surface-variant / error) rather than raw hex, a large top app bar, one FAB for the main creation, a navigation bar with 3–5 destinations, chips for filters, 48 dp tap targets, an 8 dp spacing grid, tonal elevation, ripple states, edge-to-edge with insets, system back.",
  },
};

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((part) => part + part).join("") : value.slice(0, 6);
  const channels = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16) / 255);
  const [r, g, b] = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, other: string): number {
  const a = luminance(one);
  const b = luminance(other);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return Number(((light + 0.05) / (dark + 0.05)).toFixed(2));
}

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", red: "#ff0000", gray: "#808080", grey: "#808080" };

function asHex(value: string): string | null {
  const named = NAMED[value.trim().toLowerCase()];
  if (named) return named;
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim()) ? value.trim() : null;
}

/** Colour/background pairs declared in the same rule — the ones a browser will actually paint. */
function colourPairs(html: string): { foreground: string; background: string; ratio: number }[] {
  const pairs: { foreground: string; background: string; ratio: number }[] = [];
  const seen = new Set<string>();
  const blocks = html.matchAll(/\{([^{}]{5,600})\}/g);
  for (const block of blocks) {
    const body = block[1];
    const colour = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(body)?.[1]?.trim();
    const background = /(?:^|;)\s*(?:background-color|background)\s*:\s*([^;]+)/i.exec(body)?.[1]?.trim();
    if (!colour || !background) continue;
    const foreground = asHex(colour);
    const behind = asHex(background);
    if (!foreground || !behind) continue;
    const key = `${foreground}-${behind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ foreground, background: behind, ratio: contrast(foreground, behind) });
  }
  return pairs;
}

function measuredChecks(html: string): DesignCheck[] {
  const checks: DesignCheck[] = [];
  const add = (id: string, label: string, ok: boolean, detail: string) => checks.push({ id, label, ok, detail });

  const pairs = colourPairs(html);
  const weak = pairs.filter((pair) => pair.ratio < 4.5).slice(0, 4);
  add(
    "contrast",
    "Text contrast (WCAG AA 4.5:1)",
    pairs.length === 0 || weak.length === 0,
    pairs.length === 0
      ? "No colour/background pair found in the page's own CSS — check the screenshot by eye."
      : weak.length === 0
        ? `${pairs.length} pair(s) checked, all at least 4.5:1 (lowest ${Math.min(...pairs.map((pair) => pair.ratio))}:1).`
        : weak.map((pair) => `${pair.foreground} on ${pair.background} = ${pair.ratio}:1`).join(" · "),
  );

  const killsFocus = /(?::focus[^{}]*\{[^{}]*outline\s*:\s*(?:none|0))/i.test(html) || /outline\s*:\s*none/i.test(html);
  const keepsFocus = /:focus-visible/i.test(html);
  add(
    "focus",
    "Keyboard focus stays visible",
    !killsFocus || keepsFocus,
    killsFocus && !keepsFocus ? "outline:none found with no :focus-visible replacement — keyboard users lose their place." : keepsFocus ? "Uses :focus-visible." : "No outline override found.",
  );

  const tinyFonts = [...html.matchAll(/font-size\s*:\s*(\d{1,2}(?:\.\d+)?)px/gi)].map((match) => Number(match[1])).filter((size) => size > 0 && size < 12);
  add("type", "No text under 12 px", tinyFonts.length === 0, tinyFonts.length ? `${tinyFonts.length} declaration(s) below 12 px (${[...new Set(tinyFonts)].sort((a, b) => a - b).join(", ")} px).` : "Smallest declared size is 12 px or more.");

  const images = html.match(/<img\b[^>]*>/gi) ?? [];
  const noAlt = images.filter((tag) => !/\balt\s*=/i.test(tag)).length;
  add("alt", "Images described", images.length === 0 || noAlt === 0, `${images.length} images, ${noAlt} without alt.`);

  const interactive = (html.match(/<(?:button|a|input|select|textarea)\b/gi) ?? []).length;
  const minSizes = (html.match(/min-(?:height|width)\s*:\s*(?:4[4-9]|[5-9]\d|\d{3,})px/gi) ?? []).length;
  add(
    "targets",
    "Tap targets declared at 44 px+",
    interactive === 0 || minSizes > 0,
    `${interactive} interactive elements, ${minSizes} explicit 44 px+ rule(s). A browser is the only real measure — check on a phone.`,
  );

  const animates = /(?:animation|transition)\s*:|@keyframes/i.test(html);
  const reduced = /prefers-reduced-motion/i.test(html);
  add("motion", "Motion respects prefers-reduced-motion", !animates || reduced, animates && !reduced ? "Animations without a reduced-motion branch." : animates ? "Has a reduced-motion branch." : "No animation found.");

  const order = [...html.matchAll(/<h([1-6])\b/gi)].map((match) => Number(match[1]));
  let skips = 0;
  for (let index = 1; index < order.length; index += 1) if (order[index] - order[index - 1] > 1) skips += 1;
  add("headings", "Heading levels do not skip", skips === 0, skips ? `${skips} jump(s) in the heading order.` : order.length ? "Headings step down one level at a time." : "No headings found.");

  const lang = /<html[^>]+\blang\s*=/i.test(html);
  const viewport = /name=["']viewport["'][^>]*width\s*=\s*device-width/i.test(html);
  add("meta", "Language and mobile viewport", lang && viewport, `${lang ? "lang set" : "no lang"} · ${viewport ? "viewport set" : "no viewport"}`);

  return checks;
}

type Verdict = { score?: unknown; platform_fit?: unknown; findings?: { severity?: unknown; area?: unknown; what?: unknown; fix?: unknown }[]; quick_wins?: unknown };

export async function designReview(input: {
  url?: string;
  image?: string;
  platform?: string;
  context?: string;
  signal?: AbortSignal;
  models?: string[];
}): Promise<DesignReview | { ok: false; error: string }> {
  const platform = PLATFORMS[input.platform ?? "web"] ? (input.platform as string) : "web";
  const brief = PLATFORMS[platform].brief;
  const url = (input.url ?? "").trim();
  const image = (input.image ?? "").trim();
  if (!url && !image) return { ok: false, error: "Give a URL, or attach the screenshot to your message so I can look at it." };

  let measured: DesignCheck[] = [];
  let html = "";
  let target = url ? (/^https?:\/\//i.test(url) ? url : `https://${url}`) : "the screenshot you attached";

  if (url) {
    const response = await fetch(target, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    }).catch(() => null);
    if (!response?.ok) return { ok: false, error: `The page did not open (${response ? `HTTP ${response.status}` : "no answer"}).` };
    html = (await response.text().catch(() => "")).slice(0, 1_500_000);
    if (!/<html|<body/i.test(html)) return { ok: false, error: "That address does not return an HTML page." };
    measured = measuredChecks(html);
    target = response.url || target;
  }

  const failing = measured.filter((check) => !check.ok);
  const prompt: ChatMessage[] = [
    {
      role: "system",
      content:
        `You are reviewing a design against ${PLATFORMS[platform].label}: ${brief}\n\n` +
        `You are given${image ? " a screenshot" : " the page's HTML facts"}${failing.length ? ` and these measured failures: ${failing.map((check) => `${check.label} (${check.detail})`).join("; ")}` : ""}.\n` +
        "Answer with JSON only:\n" +
        '{"score":0-100,"platform_fit":"one sentence on whether it feels native to the platform","findings":[{"severity":"blocker|major|minor","area":"layout|hierarchy|type|colour|copy|controls|platform","what":"what is wrong, said concretely","fix":"the exact change"}],"quick_wins":["3 changes that take under an hour"]}\n' +
        "Rules: 3 to 6 findings, the most damaging first. Only say what you can see or what was measured — never invent a measurement, a font name or a colour you were not given. If you are looking at the HTML facts only, judge structure and copy, and say in platform_fit that the look itself was not seen.",
    },
    {
      role: "user",
      content: `${target}${input.context ? `\n\nWhat it is for: ${input.context}` : ""}${html ? `\n\nHTML facts: ${html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 3_000)}` : ""}`,
      ...(image ? { images: [image] } : {}),
    },
  ];

  const verdict = await askJson<Verdict>(prompt, { temperature: 0.5, maxTokens: 1600, signal: input.signal, models: input.models });

  const findings: DesignFinding[] = (verdict?.findings ?? [])
    .map((finding) => {
      const severity = finding.severity === "blocker" || finding.severity === "major" ? finding.severity : "minor";
      return {
        severity: severity as DesignFinding["severity"],
        area: typeof finding.area === "string" ? finding.area.slice(0, 30) : "general",
        what: typeof finding.what === "string" ? finding.what.slice(0, 400) : "",
        fix: typeof finding.fix === "string" ? finding.fix.slice(0, 400) : "",
      };
    })
    .filter((finding) => finding.what)
    .slice(0, 6);

  const quickWins = Array.isArray(verdict?.quick_wins)
    ? verdict!.quick_wins.map((item) => (typeof item === "string" ? item.slice(0, 240) : "")).filter(Boolean).slice(0, 3)
    : [];

  if (!findings.length && !failing.length) {
    return { ok: false, error: "Nothing came back from the review. Try again, or attach the screenshot with your message." };
  }

  const score = typeof verdict?.score === "number" && verdict.score >= 0 && verdict.score <= 100 ? Math.round(verdict.score) : null;
  const text = [
    `Design review — ${target} (${PLATFORMS[platform].label})${score !== null ? ` · ${score}/100` : ""}`,
    measured.length ? `Measured (${measured.length - failing.length}/${measured.length} passing):\n${measured.map((check) => `- ${check.ok ? "✓" : "✗"} ${check.label}: ${check.detail}`).join("\n")}` : "",
    findings.length ? `Findings:\n${findings.map((finding) => `- [${finding.severity}] ${finding.area}: ${finding.what} → ${finding.fix}`).join("\n")}` : "",
    quickWins.length ? `Under an hour:\n${quickWins.map((win) => `- ${win}`).join("\n")}` : "",
    typeof verdict?.platform_fit === "string" ? `Platform fit: ${verdict.platform_fit}` : "",
    image ? "" : "The look itself was not seen (no screenshot) — ask for one for spacing, alignment and type.",
    "Not legal, medical or business advice; measured values are from the page's own CSS and may differ behind a login or a JavaScript render.",
  ]
    .filter(Boolean)
    .join("\n");

  return { ok: true, target, platform: PLATFORMS[platform].label, measured, findings, quickWins, score, text, sawPicture: Boolean(image) };
}
