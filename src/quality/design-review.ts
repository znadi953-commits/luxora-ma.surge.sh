/* Design review — the measurable half of a design opinion.

   The method comes from impeccable (Apache-2.0, © Patrick Bakaus): every model trained on the same
   templates, so a page built by an agent announces itself — one neutral sans everywhere, a
   purple-to-blue gradient doing the work of a decision, cards inside cards, grey text on colour,
   pure black, bounce easing. Those tells are countable, which means they can be reported with a
   number instead of a taste. No rule or line is copied from that project; the counters are written
   here, and they read plain HTML + CSS.

   What this deliberately does not do: judge whether a page is beautiful. It reports facts a person
   can check — contrast ratios, type sizes, how many colours and radii are in play, whether the
   copy is real — and leaves the verdict to the reader. */

export type DesignSeverity = "high" | "medium" | "low";

export type DesignFinding = {
  id: string;
  severity: DesignSeverity;
  title: string;
  evidence: string;
  /** the line in the source the evidence was taken from (0 when the finding counts several) */
  line: number;
  fix: string;
};

export type DesignFacts = {
  fonts: string[];
  colours: string[];
  radii: string[];
  fontSizes: string[];
  words: number;
  inlineStyles: number;
  rules: number;
  contrastPairs: { fg: string; bg: string; ratio: number; sample: string }[];
};

export type DesignReview = {
  ok: true;
  score: number;
  grade: "A" | "B" | "C" | "D";
  findings: DesignFinding[];
  facts: DesignFacts;
  /** what was not looked at, so the score is not mistaken for a full audit */
  limits: string;
};

const WEIGHT: Record<DesignSeverity, number> = { high: 14, medium: 7, low: 3 };

/** WCAG 2.x relative luminance / contrast, computed from a hex or rgb() colour. */
function parseColour(value: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const raw = hex[1]!;
    if (raw.length === 3) {
      return [raw[0]!, raw[1]!, raw[2]!].map((part) => parseInt(part + part, 16)) as [number, number, number];
    }
    return [raw.slice(0, 2), raw.slice(2, 4), raw.slice(4, 6)].map((part) => parseInt(part, 16)) as [number, number, number];
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/i.exec(value.trim());
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number) => {
    const scaled = value / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground: string, background: string): number | null {
  const fg = parseColour(foreground);
  const bg = parseColour(background);
  if (!fg || !bg) return null;
  const a = luminance(fg);
  const b = luminance(bg);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

const NEUTRAL_FONTS = /(^|,)\s*["']?(inter|arial|helvetica|system-ui|-apple-system|roboto|segoe ui|sans-serif)["']?\s*(,|$)/i;
const PURPLE_BLUE = /(purple|violet|indigo|blue|#6[0-9a-f]{2}[0-9a-f]?f|#7[0-9a-f]{5}|#8b5cf6|#6366f1|#3b82f6|#4f46e5|#a855f7)/i;
const BOUNCE = /cubic-bezier\(\s*\.?\d*\.?[6-9]\d*\s*,\s*-\d|cubic-bezier\([^)]*-\d|bounce|elastic|back\.out/i;

/** The 1-based line of the first place a snippet appears; 0 when the finding is a count, not a line. */
function lineOf(html: string, snippet: string): number {
  /* evidence is written as "<the thing> — <where>", so try the whole line, then each side of the
     dash: whatever is found first is the line the reader should look at */
  const candidates = [snippet.trim().slice(0, 60), snippet.split(" — ")[0]!.trim(), snippet.split(" — ").pop()!.trim()]
    .filter((candidate) => candidate.length >= 4)
    .sort((a, b) => b.length - a.length);
  for (const needle of candidates) {
    const at = html.indexOf(needle);
    if (at >= 0) return html.slice(0, at).split("\n").length;
  }
  return 0;
}

export function reviewDesign(html: string): DesignReview {
  /* the line is filled in once, at the end: a rule knows its evidence, the source knows where it is */
  const findings: Omit<DesignFinding, "line">[] = [];
  const add = (finding: Omit<DesignFinding, "line">) => {
    if (!findings.some((existing) => existing.id === finding.id)) findings.push(finding);
  };

  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1] ?? "").join("\n");
  const inline = [...html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((match) => match[1] ?? "");
  const bodies = `${css}\n${inline.join("\n")}`;
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  /* ── facts ── */
  const fonts = [...new Set([...bodies.matchAll(/font-family\s*:\s*([^;}"']+)/gi)].map((match) => (match[1] ?? "").trim()).filter(Boolean))];
  const colours = [
    ...new Set(
      [...bodies.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)].map((match) => (match[0] ?? "").toLowerCase()),
    ),
  ];
  const radii = [...new Set([...bodies.matchAll(/border-radius\s*:\s*([^;}"']+)/gi)].map((match) => (match[1] ?? "").trim()))];
  const fontSizes = [...new Set([...bodies.matchAll(/font-size\s*:\s*([^;}"']+)/gi)].map((match) => (match[1] ?? "").trim()))];
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;

  /* contrast: every rule that sets both a text colour and a background */
  const contrastPairs: DesignFacts["contrastPairs"] = [];
  for (const block of css.split("}")) {
    const fg = /(?:^|[;{\s])color\s*:\s*(#[0-9a-f]{3,8}\b|rgba?\([^)]*\))/i.exec(block)?.[1];
    const bg = /background(?:-color)?\s*:\s*(#[0-9a-f]{3,8}\b|rgba?\([^)]*\))/i.exec(block)?.[1];
    if (!fg || !bg) continue;
    const ratio = contrastRatio(fg, bg);
    if (ratio === null) continue;
    contrastPairs.push({ fg, bg, ratio, sample: block.trim().slice(0, 90) });
  }

  /* ── the tells ── */
  if (fonts.length > 0 && fonts.every((family) => NEUTRAL_FONTS.test(family))) {
    add({
      id: "neutral-font",
      severity: "medium",
      title: "Only the default sans is used",
      evidence: fonts.join(" | ").slice(0, 160),
      fix: "Give the type a point of view: one family with two weights, and make headings differ from body in size and tracking, not only in weight.",
    });
  }
  if (fonts.length >= 4) {
    add({
      id: "font-soup",
      severity: "low",
      title: `${fonts.length} font families`,
      evidence: fonts.join(" | ").slice(0, 160),
      fix: "Two families is already a lot. One family, two weights, is usually stronger.",
    });
  }
  const gradient = [...bodies.matchAll(/(?:linear|radial|conic)-gradient\([^;)]*\)/gi)].map((match) => match[0] ?? "");
  const purpleGradient = gradient.find((value) => PURPLE_BLUE.test(value) && /#[0-9a-f]{6}/i.test(value));
  if (purpleGradient) {
    add({
      id: "purple-gradient",
      severity: "medium",
      title: "A purple-to-blue gradient is doing the decorating",
      evidence: purpleGradient.slice(0, 160),
      fix: "A gradient is a decision, not a default. Use one flat accent colour, and let the layout carry the page.",
    });
  }
  if (/#000(000)?\b/i.test(bodies)) {
    add({
      id: "pure-black",
      severity: "low",
      title: "Pure black is used",
      evidence: (/#000(000)?\b/i.exec(bodies)?.[0] ?? "") + " — " + (bodies.match(/#000(000)?\b/i)?.index ?? 0),
      fix: "Tint it (for example #0a0a0b, or the brand hue at 6% luminance). Pure black on a screen reads as a hole.",
    });
  }
  if (/text-align\s*:\s*center/i.test(css) && (css.match(/text-align\s*:\s*center/gi)?.length ?? 0) >= 4) {
    add({
      id: "centred",
      severity: "low",
      title: "Almost everything is centred",
      evidence: `${css.match(/text-align\s*:\s*center/gi)?.length} centred rules`,
      fix: "Centre one thing per screen — the promise. Align the rest to an edge so the eye has a line to follow.",
    });
  }
  if (BOUNCE.test(css)) {
    add({
      id: "bounce",
      severity: "low",
      title: "Bounce or elastic easing",
      evidence: (BOUNCE.exec(css)?.[0] ?? "").slice(0, 120),
      fix: "Use a short ease-out (120–220 ms). Bounce dates a page faster than any colour.",
    });
  }
  const cardInCard = /class\s*=\s*"[^"]*\bcard\b[^"]*"[^>]*>(?:(?!<\/div\s*>)[\s\S]){0,400}?class\s*=\s*"[^"]*\bcard\b/i.test(html);
  if (cardInCard) {
    add({
      id: "cards-in-cards",
      severity: "medium",
      title: "A card inside a card",
      evidence: "nested element whose class contains \u201ccard\u201d",
      fix: "One surface level. Group with spacing and a hairline; reserve a raised surface for the one thing that matters.",
    });
  }
  for (const pair of contrastPairs) {
    if (pair.ratio < 4.5) {
      add({
        id: `contrast-${pair.fg}-${pair.bg}`,
        severity: pair.ratio < 3 ? "high" : "medium",
        title: `Text contrast ${pair.ratio}:1 is under 4.5:1`,
        evidence: `${pair.fg} on ${pair.bg} — ${pair.sample}`,
        fix: "Darken the text or lighten the surface until it reaches 4.5:1 (3:1 is allowed only for text 24 px and above or 19 px bold).",
      });
    }
  }
  const smallSizes = fontSizes
    .map((size) => ({ size, px: Number((/(\d+(?:\.\d+)?)\s*px/i.exec(size) ?? [])[1] ?? NaN) }))
    .filter((entry) => Number.isFinite(entry.px) && entry.px > 0 && entry.px < 12);
  if (smallSizes.length > 0) {
    add({
      id: "tiny-type",
      severity: "medium",
      title: `Type under 12 px (${smallSizes.map((entry) => entry.size).join(", ").slice(0, 80)})`,
      evidence: smallSizes.map((entry) => entry.px + "px").join(", "),
      fix: "12 px is the floor for anything that must be read; 14–16 px for body. Small type is where a page loses its reader.",
    });
  }
  if (fontSizes.length >= 6) {
    add({
      id: "type-soup",
      severity: "low",
      title: `${fontSizes.length} type sizes`,
      evidence: fontSizes.join(", ").slice(0, 140),
      fix: "Four steps are enough: caption, body, subheading, heading. Everything else is a variation of those.",
    });
  }
  if (colours.length >= 14) {
    add({
      id: "colour-soup",
      severity: "low",
      title: `${colours.length} colours`,
      evidence: colours.slice(0, 12).join(" "),
      fix: "One accent, one neutral ramp, one semantic red. If a colour is not carrying meaning, it is noise.",
    });
  }
  if (radii.length >= 4) {
    add({
      id: "radius-soup",
      severity: "low",
      title: `${radii.length} different corner radii`,
      evidence: radii.join(" | ").slice(0, 140),
      fix: "Pick two: one for surfaces, one for controls. A third only for pill shapes.",
    });
  }
  if (inline.length >= 8) {
    add({
      id: "inline-styles",
      severity: "low",
      title: `${inline.length} inline styles`,
      evidence: inline.slice(0, 3).join(" || ").slice(0, 160),
      fix: "Move them into classes: inline styles are how a design stops being consistent two edits later.",
    });
  }
  if (!/<html[^>]+lang=/i.test(html)) {
    add({
      id: "no-lang",
      severity: "medium",
      title: "The page does not declare its language",
      evidence: "<html> without a lang attribute",
      fix: 'Set lang ("ar", "fr", "en"…) so screen readers and browsers pronounce it correctly.',
    });
  }
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
    add({
      id: "no-viewport",
      severity: "medium",
      title: "No viewport meta tag",
      evidence: "<head> without meta viewport",
      fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> or the page will not fit a phone.',
    });
  }
  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map((match) => match[0]);
  const missingAlt = images.filter((tag) => !/\balt\s*=/i.test(tag));
  if (missingAlt.length) {
    add({
      id: "no-alt",
      severity: "medium",
      title: `${missingAlt.length} image${missingAlt.length > 1 ? "s" : ""} without alt text`,
      evidence: (missingAlt[0] ?? "").slice(0, 140),
      fix: "Every image needs alt — empty alt only when it is decoration.",
    });
  }
  if (words < 40) {
    add({
      id: "no-copy",
      severity: "medium",
      title: `Only ${words} words of real copy`,
      evidence: text.slice(0, 120) || "(no text)",
      fix: "A page is the words. Write the headline, the sub-line, the button and the questions before styling anything.",
    });
  }
  const emoji = (text.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) ?? []).length;
  if (emoji >= 4) {
    add({
      id: "emoji-icons",
      severity: "low",
      title: `${emoji} emoji standing in for icons`,
      evidence: text.slice(0, 100),
      fix: "Draw one icon set in SVG at one stroke weight; emoji change shape on every operating system.",
    });
  }
  if (/#(fff|ffffff)\b/i.test(bodies) && /background\s*:\s*#(fff|ffffff)\b/i.test(bodies)) {
    add({
      id: "pure-white",
      severity: "low",
      title: "Pure white surface",
      evidence: (/#(fff|ffffff)\b/i.exec(bodies)?.[0] ?? "#fff") + " used as a background",
      fix: "Tint the surface toward the brand hue by 2–4%. Pure white next to pure black is a photocopy, not a design.",
    });
  }

  /* ── the three added for the trend of the day (Task 84) ─────────────────────
     hallmark (MIT, © Hassan El Mghari) named the other half of the tell: it is not only how a page
     looks, it is what it says. A model asked to sell something reaches for the same eight phrases,
     and a reader has learned to skip them — so they are counted here as copy, not judged as taste.
     The other two are ours: shadow soup, and a form with no visible focus, which is a real person
     who cannot use a keyboard. */
  const SLOP_COPY =
    /(unlock(?:ing)? the (?:power|potential)|in today'?s (?:fast[- ]paced|digital|competitive)|game[- ]chang(?:er|ing)|revolutioni[sz]e|elevate your|take it to the next level|cutting[- ]edge solutions?|seamless(?:ly)? integrat|world[- ]class solutions?|the future of \w+ is here|empower(?:ing)? your (?:business|team))/gi;
  const slopHits = [...text.matchAll(SLOP_COPY)].map((match) => match[0].toLowerCase());
  if (slopHits.length >= 2) {
    add({
      id: "ai-copy",
      severity: "medium",
      title: `${slopHits.length} phrases every model writes`,
      evidence: [...new Set(slopHits)].slice(0, 4).join(" · ").slice(0, 150),
      fix: "Replace each one with the fact it is hiding: what it does, for whom, how long it takes, what it costs. A sentence a competitor could not paste into their page is the only proof of voice.",
    });
  }

  const shadows = [...new Set([...bodies.matchAll(/box-shadow\s*:\s*([^;}"']+)/gi)].map((match) => (match[1] ?? "").trim().toLowerCase()))];
  if (shadows.length >= 5) {
    add({
      id: "shadow-soup",
      severity: "low",
      title: `${shadows.length} different shadows`,
      evidence: shadows.slice(0, 3).join(" | ").slice(0, 150),
      fix: "Two shadows are enough: one for a card at rest, one for a thing lifted off the page. More than that and depth stops meaning anything.",
    });
  }

  const hasInteractive = /<(input|button|a|select|textarea)\b/i.test(html);
  const hasFocus = /:focus(-visible|-within)?\b/i.test(bodies);
  if (hasInteractive && !hasFocus) {
    add({
      id: "no-focus-style",
      severity: "high",
      title: "Nothing styles :focus",
      evidence: `${(html.match(/<(input|button|a|select|textarea)\b/gi) ?? []).length} interactive elements, no :focus rule`,
      fix: "A keyboard user cannot see where they are. One rule — `:focus-visible { outline: 2px solid <brand>; outline-offset: 2px }` — and the page is usable without a mouse.",
    });
  }

  const penalty = findings.reduce((total, finding) => total + WEIGHT[finding.severity], 0);
  const score = Math.max(0, 100 - penalty);
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 55 ? "C" : "D";

  return {
    ok: true,
    score,
    grade,
    findings: findings.map((finding) => ({ ...finding, line: lineOf(html, finding.evidence) })),
    facts: {
      fonts,
      colours,
      radii,
      fontSizes,
      words,
      inlineStyles: inline.length,
      rules: (css.match(/\}/g) ?? []).length,
      contrastPairs,
    },
    limits:
      "This reads the HTML and CSS it was given: it cannot see hover states, focus rings, a phone screen, an image's contents, or whether the design fits the audience. A high score is not a good design — it is a page that avoided the countable tells.",
  };
}
