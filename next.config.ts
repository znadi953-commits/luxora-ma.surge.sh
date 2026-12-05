import type { NextConfig } from "next";

// Optional (sandbox only): extra origins allowed to reach the dev server when it
// runs behind a remote preview proxy, e.g. DEV_ALLOWED_ORIGINS="*.e2b.app".
// Unset → identical to the upstream empty config.
const devOrigins = (process.env.DEV_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
/* The same list decides who may FRAME the app. On Vercel it is empty and the policy stays
 * "nobody frames this studio"; a sandbox preview is served inside an iframe on another host, and with
 * `frame-ancestors 'self'` plus `X-Frame-Options: SAMEORIGIN` that iframe is refused — a blank
 * rectangle that looks exactly like a broken build. So the two headers follow the one variable,
 * and only when a deployment explicitly names an origin. */
/* `allowedDevOrigins` wants hostnames ("*.e2b.app"); CSP wants a host-source, which also accepts a
   bare host but is clearer with a scheme. Both forms are accepted here. */
const frameAncestors = ["'self'", ...devOrigins.map((origin) => (origin.includes("://") ? origin : `https://${origin}`))];
/** the CSP value: 'self' alone, or 'self' plus the preview hosts a deployment named */
const FRAME_ANCESTORS = frameAncestors.join(" ");
/* the local test rig drives the dev server from 127.0.0.1, which Next 16 blocks by
   default — and a blocked dev origin silently stops React hydrating, so forms do
   native GETs and the page looks broken when it is not */
const localDevOrigins = ["127.0.0.1", "localhost", "[::1]"];

/* The policy the app is built to live inside.
 *
 * `script-src` has to keep 'unsafe-inline' (Next writes its bootstrap inline) and 'unsafe-eval'
 * (the montage, the flow worker and the PDF reader build a function at run time to import a
 * module). Everything else is tight, and those two exceptions cost less than they look: the
 * directives below are the ones that stop the real attacks — nobody frames the studio, nothing
 * loads a plugin, a form cannot post an answer to another site, and a <base> tag cannot be
 * injected to redirect every relative URL. Model-written HTML runs in a sandboxed iframe
 * (srcDoc + sandbox), so it inherits this policy and cannot reach the app's session. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  `frame-ancestors ${FRAME_ANCESTORS}`,
  /* `blob:` is not an allowance for remote code: the video engine (ffmpeg.wasm) is
     fetched from this origin, wrapped in a blob and then dynamically imported by its
     worker. Without it the Montage, Motion and no-GPU clip exports die with
     "Failed to fetch dynamically imported module" — a video that never renders. */
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: https:",
  "worker-src 'self' blob:",
  /* `https:` pour les outils libres intégrés au chat (montage vidéo, audio,
     schémas…) : leur vraie page s'ouvre dans un cadre sandboxé du chat. Sans
     ça, le cadre reste blanc — la politique refusait tout cadre tiers. */
  "frame-src 'self' data: blob: https:",
  "manifest-src 'self'",
  /* `upgrade-insecure-requests` rewrites every http subresource to https, which is right on a
     deployment that has a certificate and fatal on a preview served over plain http: the chunks
     are fetched over a protocol the tunnel does not speak (ERR_SSL_PROTOCOL_ERROR), React never
     hydrates, forms fall back to a native submit that the same policy refuses. It follows the
     same switch as the cookie: a preview that says it is insecure stops upgrading. */
  ...(process.env.ALLOW_INSECURE_COOKIE === "1" ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/* Headers every answer carries. */
const SECURITY_HEADERS = [
  // no MIME sniffing (an uploaded "image" can never run as a script)
  { key: "X-Content-Type-Options", value: "nosniff" },
  /* the app is never framed by another site (the studio frames its own previews) — unless a preview
     deployment named its own host in DEV_ALLOWED_ORIGINS, in which case X-Frame-Options is dropped
     for that deployment (it cannot express a list; CSP frame-ancestors above already does) */
  ...(frameAncestors.length > 1 ? [] : [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]),
  // no camera, microphone or location unless the page itself asks (the voice pages do)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      frameAncestors.length > 1
        ? "camera=(self), microphone=*, geolocation=(self), payment=(self)"
        : "camera=(self), microphone=(self), geolocation=(self), payment=(self)",
  },
  // put real addresses in pages that open our links
  { key: "X-DNS-Prefetch-Control", value: "on" },
  // a window that opens another site does not get a handle back into the studio
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
];

const nextConfig: NextConfig = {
  /* masquer le badge « dev tools » qui recouvrait le bas de l'UI en dev (le footer
     du chat, notemment) — il n'existe qu'en développement, mais il cachait du vrai UI */
  devIndicators: false,
  /* dev server reached through a preview proxy, plus the local test rig */
  allowedDevOrigins: [...new Set([...devOrigins, ...localDevOrigins])],
  /* do not tell the world which framework answers (nobody can fingerprint the version) */
  poweredByHeader: false,
  /* Native converters must stay outside the JS bundle. The explicit trace includes the PDF font,
     CMaps and Office shared library so the same route works in a Vercel serverless function. */
  serverExternalPackages: ["office-oxide", "koffi", "@napi-rs/canvas", "sharp", "pdfjs-dist"],
  outputFileTracingIncludes: {
    "/api/file-agent/convert": [
      "node_modules/office-oxide/**/*",
      "node_modules/koffi/**/*",
      "node_modules/@napi-rs/canvas/**/*",
      "node_modules/pdfjs-dist/cmaps/**/*",
      "node_modules/pdfjs-dist/standard_fonts/**/*",
      "public/fonts/plex-arabic-bold.ttf",
    ],
  },
  /* The addresses people type, guess and link to. A 404 for "pricing" when the prices are on the
     home page is a wasted visit, so the likely guesses are redirected once, permanently. */
  async redirects() {
    return [
      { source: "/pricing", destination: "/plans", permanent: true },
      /* /plans n'est PLUS redirigé (2026-11-30, 0cz142) : c'est devenu LA page unique des
         prix — packs, services et abonnements au même endroit, pour que le client ne se perde pas. */
      { source: "/signin", destination: "/login", permanent: true },
      { source: "/sign-in", destination: "/login", permanent: true },
      { source: "/register", destination: "/signup", permanent: true },
      /* /dashboard n'est plus redirigé vers /home : c'est une vraie page depuis 0cz114. */
      { source: "/app", destination: "/home", permanent: true },
      { source: "/docs", destination: "/support", permanent: false },
      /* T162 — one page per family. Six video tools became six sections of /montage, three chat
         doors became three sections of /chat, and the terminal's two manuals joined it. The old
         addresses are kept as permanent redirects, each to the section it now lives in, so every
         link anyone ever saved still lands on the right place. */
      { source: "/films", destination: "/montage#films", permanent: true },
      { source: "/motion", destination: "/montage#motion", permanent: true },
      { source: "/stock", destination: "/montage#stock", permanent: true },
      { source: "/media", destination: "/montage#banque", permanent: true },
      { source: "/animate", destination: "/montage#camera", permanent: true },
      { source: "/code", destination: "/terminal#console", permanent: true },
      { source: "/commands", destination: "/terminal#commandes", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/(.*)", headers: SECURITY_HEADERS },
      /* the landing page is rebuilt every five minutes; until then every visitor gets the copy at
         the edge, and a proxy in front of it may keep it for the same five minutes (a day of
         stale-while-revalidate means nobody ever waits for the rebuild) */
      {
        source: "/",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" },
          { key: "Vary", value: "Accept-Encoding" },
        ],
      },
      /* /login et /signup sont les mêmes pour tout le monde (le formulaire ne dépend d'aucun compte)
         et ne changent qu'avec le catalogue : le proxy renvoie les comptes déjà connectés vers
         /home, donc le cache ne peut pas servir un formulaire à quelqu'un qui n'en a pas besoin.
         Sans ça, chaque visite payait un rendu serveur avant le premier octet. */
      {
        source: "/login",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" }],
      },
      {
        source: "/signup",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" }],
      },
      // the film styles never change in place
      { source: "/films/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};

export default nextConfig;
