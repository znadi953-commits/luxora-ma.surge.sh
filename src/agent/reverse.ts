/* Zin Agent — reverse engineering of a whole target, not just one file.

   `reverse_engineering` reads one artefact (a build, an APK, a bundle). This module reads the
   target the way an analyst does when they are handed a site or an app: what it is made of,
   what it talks to, what it leaks, what is public that should not be.

   Everything here is passive and public: the pages anyone can load, the public files
   (robots.txt, sitemap.xml, security.txt, a manifest), the response headers. Nothing is
   brute-forced, nothing is exploited, no private path is guessed. */

import { analyseJavaScript } from "@/rea/javascript";
import { runReaCommand } from "@/rea/tools";

const UA = "Mozilla/5.0 (compatible; ZinAgent/1.0; +https://luxora-studio-blush.vercel.app)";
const MAX_HTML = 1_500_000;
const MAX_JS_FILES = 5;
const MAX_JS_BYTES = 1_200_000;

const BINARY_EXT = /\.(apk|aab|ipa|exe|dll|sys|elf|so|bin|wasm|zip|jar|dex|pcap|pcapng|msi|dmg|img|pdf|docx?|xlsx?|pptx?|pyc|class)$/i;
const JS_EXT = /\.(js|mjs|cjs|jsx|ts|tsx)$/i;

export type ReverseResult = { ok: boolean; host: string; headline: string; text: string };

const PRIVATE = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]|metadata\.|metadata\.google\.internal)/i;

function normalise(input: string): URL {
  const raw = input.trim().replace(/^<|>$/g, "");
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? new URL(raw) : new URL(`https://${raw}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http:// and https:// targets work.");
  if (PRIVATE.test(url.hostname)) throw new Error("That host is private — I only read public addresses.");
  return url;
}

async function grab(url: string, limit: number, timeout = 9000): Promise<{ body: string; head: Headers; status: number; finalUrl: string; bytes: number } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
      headers: { "user-agent": UA, accept: "*/*", "accept-language": "en,fr;q=0.8,ar;q=0.7" },
    });
    const reader = response.body?.getReader();
    let bytes = 0;
    const chunks: Uint8Array[] = [];
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        bytes += value.byteLength;
        chunks.push(value);
        if (bytes >= limit) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
    }
    const merged = new Uint8Array(Math.min(bytes, limit));
    let offset = 0;
    for (const chunk of chunks) {
      const room = merged.length - offset;
      if (room <= 0) break;
      merged.set(chunk.subarray(0, room), offset);
      offset += Math.min(chunk.byteLength, room);
    }
    return {
      body: new TextDecoder("utf-8", { fatal: false }).decode(merged),
      head: response.headers,
      status: response.status,
      finalUrl: response.url || url,
      bytes,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const unique = (items: string[], limit = 30) => Array.from(new Set(items.filter(Boolean))).slice(0, limit);
const clean = (value: string) => value.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

function absolute(base: string, href: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

type StackItem = { name: string; why: string };

function detectStack(html: string, head: Headers, bundles: { url: string; report: ReturnType<typeof analyseJavaScript> | null }[]): StackItem[] {
  const found: StackItem[] = [];
  const add = (name: string, why: string) => {
    if (!found.some((item) => item.name === name)) found.push({ name, why });
  };
  const lower = html.toLowerCase();
  const server = head.get("server") ?? "";
  const powered = head.get("x-powered-by") ?? "";

  if (head.get("x-vercel-id") || head.get("x-vercel-cache")) add("Vercel", "edge headers");
  if (head.get("cf-ray")) add("Cloudflare", "cf-ray header");
  if (head.get("x-amz-cf-id")) add("AWS CloudFront", "x-amz-cf-id");
  if (head.get("x-served-by") || head.get("x-fastly")) add("Fastly", "x-served-by");
  if (head.get("x-azure-ref")) add("Azure Front Door", "x-azure-ref");
  if (server) add(`server: ${server}`, "response header");
  if (powered) add(`x-powered-by: ${powered}`, "response header");

  const generator = /<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i.exec(html)?.[1];
  if (generator) add(clean(generator), "meta generator");

  const cms: [string, RegExp][] = [
    ["WordPress", /wp-content|wp-includes|wp-json/i],
    ["Shopify", /cdn\.shopify\.com|shopify\.theme/i],
    ["Wix", /wix\.com|wixstatic/i],
    ["Squarespace", /squarespace\.com|static1\.squarespace/i],
    ["Webflow", /webflow\.(js|com)|data-wf-/i],
    ["Ghost", /ghost\.org|content="Ghost/i],
    ["Drupal", /sites\/default\/files|Drupal\.settings|drupal\.js/i],
    ["Joomla", /\/components\/com_[a-z]+|option=com_/i],
    ["PrestaShop", /prestashop/i],
    ["Magento", /magento|Mage\.Cookies|\/skin\/frontend\/|static\/version\d+\/frontend/i],
    ["Next.js", /__NEXT_DATA__|\/_next\/static/i],
    ["Nuxt", /__NUXT__|\/_nuxt\//i],
    ["SvelteKit", /__sveltekit|svelte-[0-9a-z]{6}\.js|data-sveltekit-/i],
    ["Angular", /ng-version|<app-root/i],
    ["React (client)", /data-reactroot|__REACT_DEVTOOLS_GLOBAL_HOOK__/],
    ["Astro", /astro-island|data-astro-/i],
    ["Remix", /__remixContext|remix-run/i],
    ["Gatsby", /___gatsby|gatsby-focus-wrapper/i],
    ["Laravel (PHP)", /laravel_session|XSRF-TOKEN/i],
    ["Django (Python)", /csrfmiddlewaretoken|__admin_media_prefix__/i],
    ["Rails (Ruby)", /csrf-token|action_dispatch/i],
    ["Tailwind CSS", /tailwind/i],
    ["Bootstrap", /bootstrap(\.min)?\.(css|js)|container-fluid/i],
    ["Google Tag Manager", /googletagmanager\.com|gtm\.js/i],
    ["Google Analytics 4", /gtag\/js|G-[A-Z0-9]{8,}/],
    ["Meta Pixel", /connect\.facebook\.net|fbq\(/i],
    ["TikTok Pixel", /analytics\.tiktok\.com/i],
    ["Hotjar", /hotjar/i],
    ["Microsoft Clarity", /clarity\.ms/i],
    ["Sentry", /sentry\.io|@sentry/i],
    ["Stripe", /js\.stripe\.com/i],
    ["PayPal", /paypal\.com\/(sdk|api)/i],
    ["Algolia", /algolia/i],
    ["Intercom", /intercom/i],
    ["Crisp", /crisp\.chat/i],
    ["Tawk.to", /tawk\.to/i],
    ["Google reCAPTCHA", /recaptcha/i],
    ["Cloudflare Turnstile", /challenges\.cloudflare\.com\/turnstile/i],
  ];
  for (const [name, pattern] of cms) if (pattern.test(html)) add(name, "markup");

  for (const bundle of bundles) {
    const libraries = bundle.report?.facts.find((fact) => fact.key === "Libraries")?.value ?? "";
    for (const library of libraries.split(",")) {
      const name = library.trim();
      if (!name || /^(none|not recognised|webpack|vite)/i.test(name)) continue;
      add(name, "in a bundle");
    }
    const obfuscated = bundle.report?.facts.find((fact) => fact.key === "Shape")?.value ?? "";
    if (/obfuscat/i.test(obfuscated)) add("Obfuscated JavaScript", bundle.url.split("/").pop() ?? bundle.url);
  }
  if (lower.includes("webpackchunk")) add("Webpack", "bundle runtime");
  if (/__vite__|vite\/client/.test(html)) add("Vite", "dev/bundle runtime");
  return found.slice(0, 18);
}

const ENDPOINT = /["'`](\/(?:api|v\d|graphql|rest|auth|admin|internal|_next\/data|wp-json)[\w\-./?=&{}:]*)/g;

function endpointsFrom(texts: string[]): string[] {
  const found: string[] = [];
  for (const text of texts) {
    const slice = text.slice(0, 900_000);
    let match: RegExpExecArray | null;
    const pattern = new RegExp(ENDPOINT.source, "g");
    while ((match = pattern.exec(slice))) {
      const value = match[1];
      if (value.length < 4 || value.length > 120) continue;
      if (/\.(js|css|png|jpg|jpeg|svg|woff2?|ico|webp|map)$/i.test(value)) continue;
      found.push(value);
      if (found.length > 400) break;
    }
  }
  return unique(found, 40);
}

export async function reverseTarget(target: string): Promise<ReverseResult> {
  const url = normalise(target);
  const host = url.hostname;

  /* a file, not a page: hand it to the RE lab (ELF, PE, Mach-O, APK, DEX, WASM, PCAP…) */
  const asCode = JS_EXT.test(url.pathname);
  if (BINARY_EXT.test(url.pathname) || asCode) {
    const run = await runReaCommand(`${asCode ? "js" : "inspect"} ${url.toString()}`);
    const text = run.lines
      .map((line) => {
        if (line.k === "kv") return `${line.key.trim()}: ${line.value}`;
        if (line.k === "sep") return "---";
        if (line.k === "image") return `[image] ${line.src}`;
        return line.text;
      })
      .join("\n")
      .slice(0, 7000);
    return {
      ok: true,
      host,
      headline: `${url.pathname.split("/").pop()} · ${asCode ? "bundle" : "artefact"} analysis`,
      text: `${asCode ? "BUNDLE" : "ARTEFACT"} ${url.toString()}\n\n${text}`,
    };
  }

  const page = await grab(url.toString(), MAX_HTML);
  if (!page) return { ok: false, host, headline: "unreachable", text: `I could not open ${url.toString()} — it timed out or refused the request.` };
  if (page.status >= 400) return { ok: false, host, headline: `HTTP ${page.status}`, text: `${url.toString()} answered ${page.status}. It may need a login, block bots, or not exist.` };

  const html = page.body;
  const head = page.head;
  const base = page.finalUrl;
  const contentType = head.get("content-type") ?? "";
  if (contentType && !/html|xml|text\/plain/i.test(contentType)) {
    const run = await runReaCommand(`inspect ${base}`);
    const text = run.lines
      .map((line) => (line.k === "kv" ? `${line.key.trim()}: ${line.value}` : line.k === "sep" ? "---" : line.k === "image" ? `[image] ${line.src}` : line.text))
      .join("\n")
      .slice(0, 7000);
    return { ok: true, host, headline: `${contentType.split(";")[0]} · artefact analysis`, text: `ARTEFACT ${base}\n(content-type ${contentType})\n\n${text}` };
  }

  const title = clean(/<title[^>]*>([\s\S]{1,200}?)<\/title>/i.exec(html)?.[1] ?? "");
  const description = clean(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,300})/i.exec(html)?.[1] ?? "");

  /* scripts */
  const scriptUrls = unique(
    Array.from(html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi))
      .map((match) => absolute(base, match[1]))
      .filter((value): value is string => Boolean(value)),
    MAX_JS_FILES + 3,
  );
  const inlineScripts = Array.from(html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]{1,400000}?)<\/script>/gi)).map((match) => match[1]);
  const stylesheets = unique(
    Array.from(html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi))
      .map((match) => /href=["']([^"']+)/i.exec(match[0])?.[1])
      .filter((value): value is string => Boolean(value))
      .map((value) => absolute(base, value))
      .filter((value): value is string => Boolean(value)),
    10,
  );

  /* the biggest bundles carry the most: fetch a handful, in parallel, with a cap */
  const bundles = await Promise.all(
    scriptUrls.slice(0, MAX_JS_FILES).map(async (scriptUrl) => {
      const file = await grab(scriptUrl, MAX_JS_BYTES, 12_000);
      return {
        url: scriptUrl,
        size: file?.bytes ?? 0,
        report: file ? analyseJavaScript(file.body) : null,
        map: scriptUrl.replace(/\.js(\?.*)?$/, ".js.map"),
      };
    }),
  );

  /* third parties */
  const allUrls = unique(
    [...scriptUrls, ...stylesheets, ...Array.from(html.matchAll(/(?:href|src|action)=["'](https?:\/\/[^"']+)["']/gi)).map((match) => match[1])],
    120,
  );
  const hostCounts = new Map<string, number>();
  for (const item of allUrls) {
    try {
      const third = new URL(item).hostname;
      if (third === host) continue;
      hostCounts.set(third, (hostCounts.get(third) ?? 0) + 1);
    } catch {
      /* ignore */
    }
  }
  const thirdParties = [...hostCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, count]) => `${name} (${count})`);

  /* public files every site exposes on purpose */
  const probes = await Promise.all(
    ["robots.txt", "sitemap.xml", ".well-known/security.txt", "manifest.json", "site.webmanifest"].map(async (path) => {
      const probe = await grab(new URL(path, base).toString(), 40_000, 6000);
      if (!probe || probe.status !== 200 || !probe.body.trim()) return null;
      const firstLine = clean(probe.body.split("\n").find((line) => line.trim()) ?? "").slice(0, 100);
      return { path, size: probe.bytes, firstLine };
    }),
  );
  const publicFiles = probes.filter((probe): probe is { path: string; size: number; firstLine: string } => Boolean(probe));

  /* source maps: if they exist the original code is public */
  const maps = await Promise.all(
    bundles.slice(0, 3).map(async (bundle) => {
      const probe = await grab(bundle.map, 8_000, 6000);
      return probe && probe.status === 200 && /"mappings"|"sources"/.test(probe.body) ? bundle.map : null;
    }),
  );
  const sourceMaps = unique(maps.filter((value): value is string => Boolean(value)), 3);

  /* forms */
  const forms = Array.from(html.matchAll(/<form[^>]*>([\s\S]{0,2000}?)<\/form>/gi)).slice(0, 6).map((match) => {
    const attributes = match[0].slice(0, 400);
    const action = /action=["']([^"']*)/i.exec(attributes)?.[1] ?? "(this page)";
    const method = (/method=["']([^"']*)/i.exec(attributes)?.[1] ?? "get").toUpperCase();
    const fields = Array.from(match[1].matchAll(/name=["']([^"']+)["']/gi)).map((field) => field[1]).slice(0, 8);
    return `${method} ${action}${fields.length ? ` · fields: ${fields.join(", ")}` : ""}`;
  });

  /* security posture */
  const security = [
    ["strict-transport-security", "HSTS"],
    ["content-security-policy", "CSP"],
    ["x-frame-options", "clickjacking guard"],
    ["x-content-type-options", "nosniff"],
    ["referrer-policy", "referrer policy"],
    ["permissions-policy", "permissions policy"],
  ].map(([header, label]) => `${head.get(header) ? "yes" : "MISSING"} · ${label} (${header})`);
  const cookieNames = unique((head.get("set-cookie") ?? "").split(",").map((cookie) => cookie.split("=")[0].trim()).filter(Boolean), 10);

  /* what the bundles leak */
  const secrets: string[] = [];
  const apiHosts = new Set<string>();
  for (const bundle of bundles) {
    for (const secret of bundle.report?.iocs.secrets ?? []) secrets.push(`${secret.kind} · ${secret.value.slice(0, 24)}${secret.value.length > 24 ? "…" : ""}`);
    for (const item of bundle.report?.iocs.urls ?? []) {
      try {
        apiHosts.add(new URL(item).hostname);
      } catch {
        /* relative */
      }
    }
  }
  const emails = unique(Array.from(html.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)).map((match) => match[0].toLowerCase()), 8);

  const endpoints = endpointsFrom([html, ...inlineScripts, ...bundles.map((bundle) => bundle.url)]);
  const bundleEndpoints = unique(
    bundles.flatMap((bundle) => {
      const text = bundle.report?.details.find((detail) => /endpoint|url/i.test(detail.title))?.lines ?? [];
      return text.map((line) => line.trim()).filter((line) => line.startsWith("/") || /^https?:/.test(line)).slice(0, 10);
    }),
    20,
  );

  const stack = detectStack(html, head, bundles);
  const shape = bundles.find((bundle) => bundle.report)?.report?.facts.find((fact) => fact.key === "Shape")?.value ?? "unknown";

  const lines: string[] = [
    `TARGET  ${base}`,
    `ANSWER  HTTP ${page.status} · ${(page.bytes / 1024).toFixed(0)} KB of HTML · final host ${new URL(base).hostname}`,
    `TITLE   ${title || "(none)"}${description ? `\nABOUT   ${description}` : ""}`,
    "",
    "STACK",
    ...(stack.length ? stack.map((item) => `- ${item.name} · ${item.why}`) : ["- nothing recognisable in the markup or headers"]),
    `- JavaScript: ${scriptUrls.length} external file(s), ${inlineScripts.length} inline block(s), shapes: ${shape}`,
    "",
    "FRONT DOOR",
    `- stylesheets: ${stylesheets.length}${stylesheets.length ? ` (${stylesheets.slice(0, 3).map((item) => new URL(item).pathname).join(", ")})` : ""}`,
    ...(thirdParties.length ? [`- third parties: ${thirdParties.join(" · ")}`] : ["- no third-party hosts in the markup"]),
    ...(forms.length ? [`- forms: ${forms.join(" | ")}`] : ["- no forms on this page"]),
    "",
    "BUNDLES",
    ...(bundles.length
      ? bundles.map((bundle) => {
          const name = bundle.url.split("/").pop()?.split("?")[0] ?? bundle.url;
          const libraries = bundle.report?.facts.find((fact) => fact.key === "Libraries")?.value ?? "-";
          const bundleShape = bundle.report?.facts.find((fact) => fact.key === "Shape")?.value ?? "not fetched";
          return `- ${name} · ${(bundle.size / 1024).toFixed(0)} KB · ${bundleShape} · libraries: ${libraries}`;
        })
      : ["- no external bundles on this page"]),
    ...(sourceMaps.length ? [`- SOURCE MAPS PUBLIC: ${sourceMaps.join(", ")} — the original code can be recovered`] : []),
    ...(secrets.length ? ["- secrets/keys found in the code:", ...unique(secrets, 12).map((secret) => `    ${secret}`)] : ["- no API keys or tokens in the fetched bundles"]),
    "",
    "TALKS TO",
    ...(endpoints.length ? [`- paths in markup and code: ${endpoints.slice(0, 18).join(" · ")}`] : ["- no API-looking paths in the page itself"]),
    ...(bundleEndpoints.length ? [`- endpoints named in bundles: ${bundleEndpoints.slice(0, 12).join(" · ")}`] : []),
    ...(apiHosts.size ? [`- hosts the code calls: ${[...apiHosts].slice(0, 12).join(" · ")}`] : []),
    "",
    "OPEN ON PURPOSE",
    ...(publicFiles.length ? publicFiles.map((file) => `- /${file.path} · ${(file.size / 1024).toFixed(1)} KB · ${file.firstLine}`) : ["- no robots.txt, sitemap.xml, security.txt or manifest"]),
    "",
    "SECURITY",
    ...security.map((item) => `- ${item}`),
    `- cookies set on this response: ${cookieNames.length ? cookieNames.join(", ") : "none"}`,
    ...(emails.length ? [`- e-mails in the page: ${emails.join(", ")}`] : []),
  ];

  const headline = `${title || host} · ${stack.slice(0, 3).map((item) => item.name).join(", ") || "unknown stack"}`;
  return { ok: true, host, headline, text: lines.join("\n").slice(0, 9000) };
}
