/* One source of truth for the site's identity and its canonical origin.
   Server-only by intent: VERCEL_PROJECT_PRODUCTION_URL is not exposed to the
   browser, so importing SITE_URL into a client component would resolve
   differently on each side. Keep this module out of "use client" files. */

function hostOf(value: string): string {
  try {
    return new URL(value.startsWith("http") ? value : `https://${value}`).host.toLowerCase();
  } catch {
    return "";
  }
}

function resolveOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  /* The domain that serves the pages published from the chat. By design it answers 404 for
   * everything else (see the proxy), so it must never become the canonical origin: a canonical that
   * points at a 404 is worse than no canonical, and it was — every page on this site declared one
   * until this check. If the platform hands us that host as the production URL, it is the wrong
   * answer and we do not use it. */
  const sites = process.env.SITES_ORIGIN ? hostOf(process.env.SITES_ORIGIN.trim()) : "";

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) {
    const candidate = `https://${vercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
    if (!sites || hostOf(candidate) !== sites) return candidate;
  }

  /* the per-deployment URL always answers and is never the sites host: a plain canonical beats a
     dead one, and an explicit NEXT_PUBLIC_SITE_URL is the one line that makes it pretty again */
  const deployment = process.env.VERCEL_URL?.trim();
  if (deployment) return `https://${deployment.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

  return "http://localhost:3000";
}

export const SITE_URL = resolveOrigin();

/* Le nom du produit. Le depot l ecrivait « Zin » ; la page /agent rassemble tout le studio en un
   seul agent, donc le nom le dit : « Zin AI Agent ». Le raccourci reste « zin. » dans le logo. */
export const SITE_NAME = "Zin AI Agent";
export const SITE_DESCRIPTOR = "the AI that does more than chat";
export const SITE_TITLE = `${SITE_NAME} — ${SITE_DESCRIPTOR}`;

export const SITE_DESCRIPTION =
  "Zin AI Agent — six capabilities, one agent: it plans, acts with its tools, checks its own work and hands you the result. Chat that sees pictures, images, video, voice-overs, websites and leads. Start with 7,000 free tokens.";

/** Near-black studio ground; also the installed-app and browser-chrome color. */
export const STUDIO_BG = "#0a0a0b";

/* The card built by scripts/build-brand-assets.mjs. It lives in public/ rather
   than as an app/opengraph-image file on purpose: the file convention outranks
   an explicit declaration in its own segment, so the two would disagree about
   the alt text — the root would take it from an opengraph-image.alt.txt while
   every route that overrides `openGraph` took it from here. One asset, one
   declaration, one alt. */
export const OG_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Zin — AI agent, chat, images, video and websites.",
};

/* Next replaces the whole `openGraph` (and `twitter`) object when a route
   defines one, so a route that only wants its own url would silently drop
   og:type, og:site_name, og:locale and the card. Overrides go through here. */
export function openGraphFor({
  path,
  title = SITE_TITLE,
  description = SITE_DESCRIPTION,
}: {
  path: string;
  title?: string;
  description?: string;
}) {
  return {
    type: "website" as const,
    siteName: SITE_NAME,
    locale: "en_US",
    url: path,
    title,
    description,
    images: [OG_IMAGE],
  };
}

export function twitterFor({
  title = SITE_TITLE,
  description = SITE_DESCRIPTION,
}: { title?: string; description?: string } = {}) {
  return {
    card: "summary_large_image" as const,
    title,
    description,
    images: [OG_IMAGE],
  };
}
