import type { NextConfig } from "next";

// Optional (sandbox only): extra origins allowed to reach the dev server when it
// runs behind a remote preview proxy, e.g. DEV_ALLOWED_ORIGINS="*.e2b.app".
// Unset → identical to the upstream empty config.
const devOrigins = (process.env.DEV_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
/* the local test rig drives the dev server from 127.0.0.1, which Next 16 blocks by
   default — and a blocked dev origin silently stops React hydrating, so forms do
   native GETs and the page looks broken when it is not */
const localDevOrigins = ["127.0.0.1", "localhost", "[::1]"];

/* Headers every answer carries. No CSP: the app shows AI-written HTML in frames and loads
   media from third parties, so a strict policy would break the studio; these are the ones
   that cost nothing and close the classic holes. */
const SECURITY_HEADERS = [
  // no MIME sniffing (an uploaded "image" can never run as a script)
  { key: "X-Content-Type-Options", value: "nosniff" },
  // the app is never framed by another site (the studio frames its own previews)
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // no camera, microphone or location unless the page itself asks (the voice pages do)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(self)" },
  // put real addresses in pages that open our links
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const nextConfig: NextConfig = {
  /* dev server reached through a preview proxy, plus the local test rig */
  allowedDevOrigins: [...new Set([...devOrigins, ...localDevOrigins])],
  async headers() {
    return [
      { source: "/(.*)", headers: SECURITY_HEADERS },
      // the public files of published pages and the film styles never change in place
      { source: "/films/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};

export default nextConfig;
