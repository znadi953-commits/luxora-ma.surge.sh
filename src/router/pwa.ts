import { deflateSync } from "node:zlib";

/* Artifacts → desktop apps (Anthropic, nov. 2026: installer un artefact comme
   app Mac/Windows) — version Zin : toute page publiée /p/<id> devient une PWA
   installable. Manifest, icônes PNG générées ici (aucun asset), service worker
   par page, et un bouton « Installer l'app » injecté dans la page elle-même :
   Chrome/Edge (Windows, Mac, Linux) proposent l'installation native, Safari
   Mac passe par « Ajouter au Dock » (expliqué dans la page). */

export function appNameFromHtml(html: string, id: string): string {
  const title = /<title[^>]*>([^<]{1,80})<\/title>/i.exec(html)?.[1]?.trim();
  return title ? title.replace(/\s+/g, " ") : `App Zin ${id.slice(0, 6)}`;
}

export function manifestFor(name: string, id: string): string {
  return JSON.stringify({
    name,
    short_name: name.slice(0, 24),
    description: `${name} — créée avec Zin, installable sur Windows et Mac.`,
    start_url: `/p/${id}`,
    scope: `/p/${id}`,
    display: "standalone",
    background_color: "#0f172a",
    theme_color: "#0f172a",
    icons: [
      { src: `/api/pwa/${id}/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/api/pwa/${id}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `/api/pwa/${id}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  });
}

export function serviceWorkerFor(id: string): string {
  return `/* Zin installable app — cache de la page /p/${id} pour un lancement hors-ligne. */
const CACHE = "zin-app-${id}-v1";
const PAGE = "/p/${id}";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(PAGE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(PAGE, copy));
        return response;
      })
      .catch(() => caches.match(PAGE)),
  );
});
`;
}

const INSTALL_SCRIPT = (id: string) => `<script>
(function () {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/p/${id}/sw.js").catch(function () {});
  var deferred = null;
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferred = event;
    show();
  });
  window.addEventListener("appinstalled", function () { hide(); });
  function show() {
    if (document.getElementById("zin-install")) return;
    var bar = document.createElement("div");
    bar.id = "zin-install";
    bar.setAttribute("style", "position:fixed;right:16px;bottom:16px;z-index:99999;display:flex;gap:8px;align-items:center;background:#0f172a;color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:8px 8px 8px 16px;font:600 13.5px ui-sans-serif,system-ui,sans-serif;box-shadow:0 14px 36px rgba(2,6,17,.4)");
    bar.innerHTML = "<span>Cette page est une app</span>";
    var button = document.createElement("button");
    button.textContent = "💻 Installer sur PC / Mac";
    button.setAttribute("style", "border:0;border-radius:999px;background:#93c572;color:#22350f;font:800 13px ui-sans-serif,system-ui,sans-serif;padding:9px 14px;cursor:pointer");
    button.onclick = function () {
      if (deferred) { deferred.prompt(); deferred.userChoice.then(hide); return; }
      alert("Pour installer cette app :\\n\\n• Chrome / Edge (Windows ou Mac) : menu ⋮ en haut à droite → « Installer l'application » (ou l'icône d'écran dans la barre d'adresse).\\n• Safari (Mac) : Fichier → « Ajouter au Dock… ».\\n• Firefox : créez un raccourci bureau vers cette page.\\n\\nL'app s'ouvrira ensuite dans sa propre fenêtre, comme un logiciel.");
    };
    var close = document.createElement("button");
    close.textContent = "✕";
    close.setAttribute("aria-label", "Fermer");
    close.setAttribute("style", "border:0;background:transparent;color:#cbd5e1;font-size:13px;cursor:pointer;padding:4px 6px");
    close.onclick = hide;
    bar.appendChild(button);
    bar.appendChild(close);
    document.body.appendChild(bar);
  }
  function hide() { var bar = document.getElementById("zin-install"); if (bar) bar.remove(); }
  /* Sans beforeinstallprompt (Safari, Firefox), montrer quand même la marche à suivre. */
  setTimeout(function () { show(); }, 2500);
})();
</script>`;

export function withInstallableApp(html: string, id: string): string {
  if (html.includes("/api/pwa/")) return html;
  const head = `<link rel="manifest" href="/api/pwa/${id}/manifest.webmanifest">
<meta name="theme-color" content="#0f172a">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${appNameFromHtml(html, id).replace(/"/g, "")}">
<link rel="apple-touch-icon" href="/api/pwa/${id}/icon-192.png">`;
  let out = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (match) => `${match}\n${head}`) : `${head}\n${html}`;
  const script = INSTALL_SCRIPT(id);
  out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${script}</body>`) : `${out}${script}`;
  return out;
}

/* Icône PNG générée au vol : carré vert de la marque, étoile blanche ✺
   (trois traits croisés) dessinée pixel par pixel, encodée en PNG via zlib. */

function crc32(buffer: Buffer): number {
  let table = (crc32 as unknown as { table?: Int32Array }).table;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { table: Int32Array }).table = table;
  }
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = table[(c ^ buffer[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

export function iconPng(size: number): Buffer {
  const rows: Buffer[] = [];
  const center = size / 2;
  const radius = size * 0.21;
  const halfThick = Math.max(2, size * 0.028);
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - center;
      const dy = y - center;
      const distances = [Math.abs(dy), Math.abs(dx), Math.abs(dx - dy) / Math.SQRT2, Math.abs(dx + dy) / Math.SQRT2];
      const inStar = Math.sqrt(dx * dx + dy * dy) < radius && Math.min(...distances) < halfThick;
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      const cornerRadius = size * 0.18;
      const cornerDist = Math.sqrt(Math.max(0, cornerRadius - Math.min(x, size - 1 - x)) ** 2 + Math.max(0, cornerRadius - Math.min(y, size - 1 - y)) ** 2);
      const outside = edge < 0 || (Math.min(x, size - 1 - x) < cornerRadius && Math.min(y, size - 1 - y) < cornerRadius && cornerDist > cornerRadius);
      const offset = 1 + x * 4;
      if (outside) {
        row[offset + 3] = 0;
      } else if (inStar) {
        row[offset] = 255; row[offset + 1] = 255; row[offset + 2] = 255; row[offset + 3] = 255;
      } else {
        const shade = 0.85 + 0.15 * (1 - y / size);
        row[offset] = Math.round(0x5e * shade); row[offset + 1] = Math.round(0x9c * shade); row[offset + 2] = Math.round(0x46 * shade); row[offset + 3] = 255;
      }
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows), { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
