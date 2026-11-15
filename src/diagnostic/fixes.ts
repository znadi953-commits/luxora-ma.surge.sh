import type { RuleId } from "./types";

/* Agent 3 — la seule partie du rapport qui change quelque chose.
 *
 * Un constat sans correctif est une plainte. Chaque règle qui sort d'agent 2 reçoit ici le texte exact
 * à coller, dans l'endroit où il va : un en-tête, un bloc de serveur, une ligne de template. Les
 * extraits sont volontairement courts et sans dépendance — un correctif qu'on ne peut pas coller en
 * trente secondes ne sera pas appliqué.
 */

export type Snippet = { label: string; code: string };

export const FIXES: Partial<Record<RuleId, Snippet[]>> = {
  csp: [
    {
      label: "Next.js · next.config.ts",
      code: `const csp = [
  "default-src 'self'",
  "img-src 'self' data: https:",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

headers: [{ key: "Content-Security-Policy", value: csp }]`,
    },
    {
      label: "nginx",
      code: `add_header Content-Security-Policy "default-src 'self'; img-src 'self' data: https:; script-src 'self'; frame-ancestors 'none'; base-uri 'self'" always;`,
    },
  ],
  hsts: [
    {
      label: "nginx · HSTS",
      code: `add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;`,
    },
    { label: "Vercel · vercel.json", code: `{ "key": "Strict-Transport-Security", "value": "max-age=31536000; includeSubDomains" }` },
  ],
  frame: [{ label: "nginx · Apache", code: `add_header X-Frame-Options "SAMEORIGIN" always;` }],
  nosniff: [{ label: "nginx · Apache", code: `add_header X-Content-Type-Options "nosniff" always;` }],
  referrer: [{ label: "nginx · Apache", code: `add_header Referrer-Policy "strict-origin-when-cross-origin" always;` }],
  permissions: [
    { label: "nginx · Apache", code: `add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;` },
  ],
  https: [
    {
      label: "nginx · 301",
      code: `server {
  listen 80;
  server_name example.com;
  return 301 https://$host$request_uri;
}`,
    },
  ],
  mixed: [
    {
      label: "HTML",
      code: `<!-- http --> <img src="http://exemple.ma/photo.jpg">
<!-- https --> <img src="https://exemple.ma/photo.jpg">   ou   <img src="/photo.jpg">`,
    },
  ],
  banner: [
    {
      label: "nginx · Apache",
      code: `# nginx
server_tokens off;
# Apache
ServerTokens Prod
ServerSignature Off`,
    },
  ],
  exposed: [
    {
      label: "nginx",
      code: `location ~ /\\.(env|git|svn|hg) { deny all; return 404; }
location ~* \\.(bak|sql|zip|log|old)$ { deny all; return 404; }`,
    },
    {
      label: "checklist",
      code: `# 1. révoquer les secrets présents dans le fichier exposé (clés API, mots de passe)
# 2. changer ce qui a pu être lu, puis vider les caches
# 3. vérifier les journaux d'accès de la période d'exposition`,
    },
  ],
  "securit txt": [
    {
      label: "/.well-known/security.txt",
      code: `Contact: mailto:securite@example.com
Expires: 2027-01-01T00:00:00.000Z
Preferred-Languages: fr, en, ar
Policy: https://example.com/security`,
    },
  ],
  blank: [{ label: "HTML", code: `<a href="https://exemple.ma" target="_blank" rel="noopener noreferrer">…</a>` }],
  "form-target": [
    {
      label: "HTML · API",
      code: `<form method="post" action="/api/demande">
  <input name="email" type="email" required>
  <button>Senden</button>
</form>`,
    },
  ],
  "third-party": [
    { label: "HTML", code: `<script src="https://cdn.exemple.com/lib.js" integrity="sha384-…" crossorigin="anonymous" defer></script>` },
  ],
  emails: [{ label: "HTML", code: `<a href="mailto:contact@example.com">contact (at) example (dot) com</a>` }],
  "img-alt": [{ label: "HTML", code: `<img src="/atelier.jpg" alt="L'atelier de Bab Doukkala, 7 h du matin" loading="lazy">` }],
  "video-track": [
    {
      label: "HTML",
      code: `<video controls>
  <source src="/film.mp4" type="video/mp4">
  <track kind="captions" src="/film.vtt" srclang="fr" label="Français" default>
</video>`,
    },
  ],
  h1: [{ label: "HTML", code: `<h1>Ce que fait réellement votre commerce, en une phrase</h1>` }],
  description: [{ label: "meta description", code: `<meta name="description" content="Ce que vous vendez, à qui, et où — 150 caractères.">` }],
  slow: [
    {
      label: "curl",
      code: `curl -o /dev/null -s -w "dns %{time_namelookup}s · connect %{time_connect}s · ttfb %{time_starttransfer}s · total %{time_total}s\\n" https://example.com/`,
    },
  ],
};
