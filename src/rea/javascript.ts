/* JavaScript / bundle analysis, in the spirit of REA's JavaScript recovery tool: what is this
   file, is it minified or obfuscated, which libraries does it carry, which secrets and
   endpoints does it leak, and what do the escape sequences decode to? */

export type JsReport = {
  facts: { key: string; value: string }[];
  details: { title: string; lines: string[] }[];
  iocs: { urls: string[]; ips: string[]; emails: string[]; secrets: { kind: string; value: string }[] };
};

const LIBRARIES: [string, RegExp][] = [
  ["React", /react(-dom)?(\.production|\.development)?(\.min)?\.js|__REACT_DEVTOOLS_GLOBAL_HOOK__|react\.createElement/],
  ["Vue", /vue(\.runtime)?(\.global)?(\.prod)?(\.min)?\.js|__VUE__|createApp\(/],
  ["Angular", /angular(\.min)?\.js|ng-version|ɵɵdefineComponent/],
  ["jQuery", /jquery(\.min)?\.js|\$\.fn\.jquery|jQuery v\d/],
  ["Lodash", /lodash(\.min)?\.js|_\.VERSION/],
  ["Moment", /moment(\.min)?\.js/],
  ["Bootstrap", /bootstrap(\.bundle)?(\.min)?\.js/],
  ["Sentry", /@sentry\/|Sentry\.init\(/],
  ["Firebase", /firebase-app|firebase\.initializeApp/],
  ["Stripe.js", /js\.stripe\.com|Stripe\(['"]pk_/],
  ["Google Analytics", /googletagmanager|google-analytics|gtag\(/],
  ["Cloudflare Turnstile", /challenges\.cloudflare\.com\/turnstile/],
  ["Webpack runtime", /__webpack_require__|webpackChunk/],
  ["Vite", /__vite__|vite\/client/],
  ["Obfuscator.io", /_0x[a-f0-9]{4,6}\b/],
  ["Javascript-Obfuscator (javascriptobfuscator.com)", /javascript-obfuscator|_0x[a-f0-9]{4,6}\s*=\s*\['/],
];

const SECRET_PATTERNS: { kind: string; pattern: RegExp }[] = [
  { kind: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/g },
  { kind: "AWS secret", pattern: /\baws(.{0,20})?['"][0-9a-zA-Z/+]{40}['"]/gi },
  { kind: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: "Stripe live key", pattern: /\bsk_live_[0-9a-zA-Z]{20,}\b/g },
  { kind: "Stripe test key", pattern: /\bsk_test_[0-9a-zA-Z]{20,}\b/g },
  { kind: "Stripe publishable", pattern: /\bpk_(live|test)_[0-9a-zA-Z]{20,}\b/g },
  { kind: "OpenAI-style key", pattern: /\bsk-[A-Za-z0-9]{20,}\b/g },
  { kind: "GitHub token", pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g },
  { kind: "Slack token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { kind: "Private key", pattern: /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
  { kind: "JWT", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { kind: "Mapbox token", pattern: /\bpk\.eyJ[A-Za-z0-9_-]{20,}\b/g },
  { kind: "SendGrid key", pattern: /\bSG\.[A-Za-z0-9_-]{20,}\b/g },
  { kind: "Firebase config", pattern: /apiKey["']?\s*:\s*["']AIza[0-9A-Za-z_-]{20,}["']/g },
];

function uniq(items: string[], limit = 40): string[] {
  return Array.from(new Set(items)).slice(0, limit);
}

export function analyseJavaScript(source: string): JsReport {
  const text = source.slice(0, 4_000_000);
  const lines = text.split("\n");
  const length = text.length;
  const longestLine = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const averageLine = Math.round(length / Math.max(lines.length, 1));
  const minified = longestLine > 500 || averageLine > 200;
  const libraries = LIBRARIES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);

  const urls = uniq(
    text.match(/https?:\/\/[^\s"'`<>\\)]{4,200}/g)?.map((url) => url.replace(/[),.;]+$/, "")) ?? [],
    60,
  );
  const hosts = uniq(urls.map((url) => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  }).filter(Boolean), 40);
  const ips = uniq(text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) ?? [], 30).filter((ip) => !/^(0|127|255)\./.test(ip) && !/^\d+\.\d+\.\d+\.(0|255)$/.test(ip));
  const emails = uniq(text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [], 20).filter((email) => !/\.(png|jpe?g|gif|svg|webp|css|js)$/i.test(email));

  const secrets: { kind: string; value: string }[] = [];
  for (const { kind, pattern } of SECRET_PATTERNS) {
    const hit = text.match(pattern);
    if (hit) {
      for (const value of uniq(hit, 3)) secrets.push({ kind, value: value.length > 90 ? `${value.slice(0, 87)}…` : value });
    }
  }

  /* What the escapes actually say — \x41, \u0041 and %41 are how obfuscators hide strings. */
  const hexEscapes = text.match(/\\x[0-9a-fA-F]{2}/g)?.length ?? 0;
  const unicodeEscapes = text.match(/\\u[0-9a-fA-F]{4}/g)?.length ?? 0;
  const base64Blocks = (text.match(/[A-Za-z0-9+/]{60,}={0,2}/g) ?? []).slice(0, 6);
  const decodedStrings = (() => {
    const out: string[] = [];
    const pattern = /\\x([0-9a-fA-F]{2})(?:\\x([0-9a-fA-F]{2})){3,}/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) && out.length < 8) {
      const run = match[0];
      const bytes = run.split("\\x").filter(Boolean).map((pair) => parseInt(pair, 16));
      const decoded = bytes.map((byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ".")).join("");
      if (/[a-z]{4,}/i.test(decoded)) out.push(decoded.slice(0, 120));
    }
    for (const block of base64Blocks.slice(0, 3)) {
      try {
        const decoded = atob(block);
        if (/^[\x20-\x7e\s]{8,}$/.test(decoded)) out.push(`base64 → ${decoded.slice(0, 120).replace(/\s+/g, " ")}`);
      } catch {
        /* not base64 */
      }
    }
    return uniq(out, 10);
  })();

  const suspicious = [
    /eval\s*\(/.test(text) ? "uses eval()" : "",
    /new Function\s*\(/.test(text) ? "builds code with new Function()" : "",
    /document\.write\s*\(/.test(text) ? "uses document.write()" : "",
    /atob\s*\(/.test(text) ? "decodes base64 at run time" : "",
    /debugger/.test(text) ? "contains a debugger statement (anti-debugging)" : "",
    /\.constructor\s*\(\s*['"]return/.test(text) ? "calls Function through a constructor (sandbox escape)" : "",
    /navigator\.webdriver/.test(text) ? "checks navigator.webdriver (bot detection)" : "",
  ].filter(Boolean);

  return {
    facts: [
      { key: "Size", value: `${length.toLocaleString("en-US")} characters · ${lines.length.toLocaleString("en-US")} lines` },
      { key: "Shape", value: minified ? `minified (longest line ${longestLine.toLocaleString("en-US")} chars)` : `readable (average line ${averageLine} chars)` },
      { key: "Libraries", value: libraries.length ? libraries.join(", ") : "none recognised" },
      { key: "Escapes", value: `${hexEscapes} hex · ${unicodeEscapes} unicode` },
      { key: "URLs", value: String(urls.length) },
      { key: "Hosts", value: hosts.slice(0, 8).join(", ") || "—" },
      { key: "Secrets", value: secrets.length ? `${secrets.length} found` : "none found" },
      ...(suspicious.length ? [{ key: "Behaviour", value: suspicious.join(", ") }] : []),
    ],
    details: [
      { title: "Hosts it talks to", lines: hosts.length ? hosts.map((host) => `  ${host}`) : ["  none"] },
      { title: "URLs", lines: urls.length ? urls.slice(0, 25).map((url) => `  ${url}`) : ["  none"] },
      { title: "E-mails", lines: emails.length ? emails.map((email) => `  ${email}`) : ["  none"] },
      { title: "IP addresses", lines: ips.length ? ips.map((ip) => `  ${ip}`) : ["  none"] },
      {
        title: "Secrets and keys",
        lines: secrets.length ? secrets.map((secret) => `  ! ${secret.kind}: ${secret.value}`) : ["  none found — still check the network tab, keys often arrive at run time"],
      },
      { title: "Decoded strings", lines: decodedStrings.length ? decodedStrings.map((line) => `  ${line}`) : ["  no long escape runs to decode"] },
      {
        title: "Minified code",
        lines: minified
          ? ["  Pretty-print it before reading: `npx prettier --write bundle.js`, or the Sources tab's {} button.", "  Then search for: fetch(, XMLHttpRequest, localStorage, /api/, key, token, secret."]
          : [`  ${lines.length} lines — readable as it is.`],
      },
    ],
    iocs: { urls, ips, emails, secrets },
  };
}
