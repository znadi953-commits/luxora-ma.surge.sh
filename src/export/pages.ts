/* A page built here, packed to be put on GitHub Pages.
 *
 * The idea is old and free (jekyll/jekyll and the github/pages-examples collection do it for a
 * living): a site is a folder of plain files, and a host that serves them costs nothing. What Zin
 * was missing was not the builder — it builds pages already — but the *exit*: the folder, with the
 * things a real hosting target expects and a preview never needs.
 *
 * So this module turns one HTML string into a complete static site:
 *   index.html · 404.html · robots.txt · sitemap.xml · site.webmanifest · favicon.svg
 *   .github/workflows/pages.yml · README.md · CNAME.example
 * and packs it into a zip that Windows, macOS and Linux all open.
 *
 * No dependency: the ZIP format's stored (uncompressed) mode is 40 lines, and a 40-line writer is
 * smaller than any library that would do the same thing.
 */

export type BundleFile = { path: string; text: string };

const encoder = new TextEncoder();

/** Escape anything that goes into XML — a title with an & in it must not break the sitemap. */
function xml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** A slug good enough for a folder name and a Pages URL. */
export function slugOf(title: string): string {
  return (
    (title ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "my-site"
  );
}

/** The title a page claims, or a fallback. */
export function titleOf(html: string, fallback = "My site"): string {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, " ").trim();
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1]?.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return (title || heading || fallback).slice(0, 90);
}

/** Every file of the static site, in the order a person would read them. */
export function pagesBundle(html: string, options: { title?: string; description?: string; owner?: string; year?: number } = {}): BundleFile[] {
  const title = (options.title || titleOf(html)).slice(0, 90);
  const description = (options.description || "").slice(0, 200) || `${title} — a page built with Zin.`;
  const year = options.year ?? new Date().getUTCFullYear();
  const slug = slugOf(title);
  const letter = (title.trim()[0] ?? "Z").toUpperCase();

  const page = /<html[\s>]/i.test(html) ? html : `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${xml(title)}</title>\n</head>\n<body>\n${html}\n</body>\n</html>\n`;

  /* a page the browser shows on a missing address: same words, no clutter, one way home */
  const notFound = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found — ${xml(title)}</title>
<meta name="robots" content="noindex">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px;
         font: 16px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
         background: #fbfaf7; color: #14181d; }
  main { max-width: 34rem; }
  h1 { font-size: clamp(2rem, 6vw, 3rem); letter-spacing: -0.03em; margin: 0 0 10px; }
  p { margin: 0 0 20px; color: #4b535b; }
  .code { margin: 0 0 6px; font-size: 13px; letter-spacing: 0.18em; font-weight: 700; color: #8a929c; }
  a { display: inline-block; padding: 11px 18px; border-radius: 10px; background: #14181d;
      color: #fff; text-decoration: none; font-weight: 600; }
  a:focus-visible { outline: 2px solid #14181d; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <p class="code" aria-hidden="true">404</p>
  <h1>This address is empty</h1>
  <p>The page you asked for is not here. It was never published, or it has moved.</p>
  <a href="/">Back to ${xml(title)}</a>
</main>
</body>
</html>
`;

  const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${xml(title)}">
  <rect width="64" height="64" rx="16" fill="#14181d"/>
  <text x="32" y="43" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="32" font-weight="700" fill="#ffffff">${xml(letter)}</text>
</svg>
`;

  const manifest = `${JSON.stringify(
    {
      name: title,
      short_name: title.slice(0, 12),
      description,
      start_url: "/",
      display: "standalone",
      background_color: "#fbfaf7",
      theme_color: "#14181d",
      icons: [{ src: "/favicon.svg", sizes: "any", type: "image/svg+xml" }],
    },
    null,
    2,
  )}\n`;

  const robots = `# ${title}
User-agent: *
Allow: /

Sitemap: /sitemap.xml
`;

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>/</loc>
    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>
    <priority>1.0</priority>
  </url>
</urlset>
`;

  /* The official Pages pipeline: no build step, no key, no branch tricks. */
  const workflow = `name: Publish to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deploy.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: .
      - id: deploy
        uses: actions/deploy-pages@v4
`;

  const readme = `# ${title}

A static site: plain HTML, no build step, no server, no key. ${options.owner ? `Built by ${options.owner} with Zin.` : "Built with Zin."}

## Put it online (GitHub Pages, free)

1. Create a repository on GitHub — public, any name. Do not add a README there; this folder has one.
2. Upload **everything in this folder**, including the hidden \`.github\` folder. On github.com: *Add file → Upload files*, then drag the whole folder in. (With git: \`git init && git add -A && git commit -m "site" && git remote add origin <your repo> && git push -u origin main\`.)
3. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in \`.github/workflows/pages.yml\` does the rest on every push.
4. Wait for the green tick in the **Actions** tab. Your address is \`https://<username>.github.io/<repository>/\`.

## What is in the folder

| File | Why it is there |
|---|---|
| \`index.html\` | the page |
| \`404.html\` | what a visitor sees at a wrong address, with one way back |
| \`robots.txt\` | lets search engines in and points at the sitemap |
| \`sitemap.xml\` | the list of addresses for search engines |
| \`site.webmanifest\` | the name and colour a phone uses when the page is added to the home screen |
| \`favicon.svg\` | the mark in the browser tab |
| \`.github/workflows/pages.yml\` | publishes the folder on every push |
| \`CNAME.example\` | the one file a custom domain needs, filled in as a template |

## Your own domain

The free address (\`<username>.github.io/<repository>/\`) already works and already has HTTPS.

For a domain of your own: copy \`CNAME.example\` to \`CNAME\`, put your domain in it (for example
\`www.example.com\`), point a \`CNAME\` DNS record at \`<username>.github.io\`, and tick *Enforce HTTPS*
in Settings → Pages. A bare domain (\`example.com\`, no \`www\`) needs GitHub's A records instead of a
CNAME — their docs list the four addresses.

A domain is the one part of a site that usually costs money. "Free domain" offers are typically free
for the first year and paid at renewal, and community programmes hand out addresses that last as long
as the project does. Where each kind of thing can run for nothing, with the catch written down:
the **Free stack** page on the site that generated this folder.

---

Generated ${year} by Zin — https://github.com/wide-trace/open-higgsfield
`;

  /* the one file a custom domain needs, shipped as an example so nobody has to guess the format */
  const cname = `# Custom domain (optional).
#
# 1. Rename this file to "CNAME" — no extension, capital letters.
# 2. Replace the line below with your own domain, e.g. www.example.com
# 3. At your DNS provider add a CNAME record: <your domain> -> <username>.github.io
#    (for a bare domain like example.com, GitHub's docs ask for A records instead.)
# 4. In the repository: Settings -> Pages -> tick "Enforce HTTPS" once the certificate is issued.
#
# A free *.github.io address already works without this file. Delete the CNAME file to go back to it.
www.example.com
`;

  return [
    { path: "index.html", text: page },
    { path: "404.html", text: notFound },
    { path: "robots.txt", text: robots },
    { path: "sitemap.xml", text: sitemap },
    { path: "site.webmanifest", text: manifest },
    { path: "favicon.svg", text: favicon },
    { path: ".github/workflows/pages.yml", text: workflow },
    { path: "README.md", text: readme },
    { path: "CNAME.example", text: cname },
    { path: `${slug}.zin.json`, text: `${JSON.stringify({ title, description, generated: new Date().toISOString(), files: 10 }, null, 2)}\n` },
  ];
}

/* ── the zip, written by hand ──────────────────────────────────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosTime(date: Date): { time: number; date: number } {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/**
 * A zip with no compression (mode 0). Valid everywhere, and for a page of text the size difference
 * against deflate is a few kilobytes — not worth a dependency.
 */
export function zipStore(files: BundleFile[], when = new Date()): Uint8Array {
  const { time, date } = dosTime(when);
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.path);
    const data = encoder.encode(file.text);
    const crc = crc32(data);

    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    locals.push(local);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // made by
    cv.setUint16(6, 20, true); // needed
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);

    offset += local.length;
  }

  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of locals) {
    out.set(part, at);
    at += part.length;
  }
  for (const part of centrals) {
    out.set(part, at);
    at += part.length;
  }
  out.set(end, at);
  return out;
}

export function fileNameFor(title: string): string {
  return `${titleOf(`<title>${title}</title>`, "site")}-github-pages.zip`.replace(/[^a-zA-Z0-9._-]+/g, "-").toLowerCase();
}
