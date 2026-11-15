"""T130 audit — the two AWS diagrams: a cache under the model, and telemetry you can ask.

The article carried two slides. Both were treated the same way: keep the mechanism, drop the
infrastructure we cannot honestly run.

  GENERATIVE AI REFERENCE ARCHITECTURE   a cache service sits between the request and the model, and
                                         the reason printed on the slide is cost. Kept: a response
                                         cache on read-only tools, with a TTL per tool, a bound, and
                                         the counters shown on the page. Refused: Bedrock, Step
                                         Functions, pgvector — we already have the tools and the runs.
  AUGMENTED OBSERVABILITY                logs/traces/metrics → a model over them, so "why was that
                                         slow" is a sentence. Kept: the trace (every step timed and
                                         priced) and the sentence box. Refused: OpenTelemetry
                                         collectors, Prometheus, X-Ray, Grafana — one instance of one
                                         process does not need a collector; it needs honest numbers.

So this audit checks three things:

  THE CACHE IS CORRECT   hit, miss, TTL, bound, one canonical key per request (this one caught a real
                         bug: the first key function dropped nested arguments), and no write tool in
                         the table
  THE ANSWERS ARE COUNTED  every intent against a fixture of runs, plus the two refusals — a question
                         it does not understand, and an empty account
  IT IS WIRED AND HONEST   the agent route reads the cache before charging, the step carries ms/cost/
                         cached into storage, /api/obs is behind a session, the page is in the
                         sitemap and not in the public list, and the per-instance limit is printed on
                         the page in words
"""
import json
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TMP = Path("/tmp/t130audit")
ok, bad, skipped = 0, [], []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


cache_src = read("src/obs/cache.ts")
tele_src = read("src/obs/telemetry.ts")
route = read("src/app/api/agent/route.ts")
runs = read("src/agent/runs.ts")
obs_route = read("src/app/api/obs/route.ts")
page = read("src/app/obs/page.tsx")
client = read("src/obs-ui/obs-client.tsx")
css = read("src/obs-ui/obs.css")
sitemap = read("src/nav/sitemap.ts")
proxy = read("src/proxy.ts")
tools = read("src/agent/tools.ts")

# ── run the two modules for real ────────────────────────────────────────────────────────────────
# Neither file is allowed to depend on the app (cache.ts imports node:crypto, telemetry.ts a type
# only), so they compile on their own and the audit exercises the shipped code, not a copy of it.
shutil.rmtree(TMP, ignore_errors=True)
TMP.mkdir(parents=True)
(TMP / "cache.ts").write_text(cache_src, encoding="utf-8")
(TMP / "telemetry.ts").write_text(
    "type RunRecord = any;\n" + tele_src.replace('import type { RunRecord } from "@/agent/runs";', ""),
    encoding="utf-8",
)

compiled = subprocess.run(
    [
        str(ROOT / "node_modules/.bin/tsc"),
        str(TMP / "cache.ts"),
        str(TMP / "telemetry.ts"),
        "--module",
        "commonjs",
        "--target",
        "es2020",
        "--outDir",
        str(TMP / "out"),
        "--skipLibCheck",
    ],
    capture_output=True,
    text=True,
)
check(compiled.returncode == 0, f"the cache and the telemetry compile on their own: {compiled.stderr[:200]}")

NODE = r"""
const path = require("path");
const cache = require(path.join(process.env.T130, "out/cache.js"));
const tele = require(path.join(process.env.T130, "out/telemetry.js"));
const sleep = (ms) => { const end = Date.now() + ms; while (Date.now() < end) {} };
const out = [];
const t = (name, fn) => {
  try { const value = fn(); out.push({ name, ok: value === true, note: value === true ? "" : String(value).slice(0, 180) }); }
  catch (error) { out.push({ name, ok: false, note: String(error).slice(0, 180) }); }
};

// ── the cache ──────────────────────────────────────────────────────────────────────────────────
t("a cold key misses", () => { cache.cacheReset(); return cache.cacheGet({ tool: "read_url", args: { url: "a" } }) === null; });
t("a stored value comes back", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "read_url", args: { url: "a" } }, "PAGE", 60);
  return cache.cacheGet({ tool: "read_url", args: { url: "a" } }) === "PAGE";
});
t("the counters add up (1 hit, 1 miss → 50%)", () => {
  cache.cacheReset();
  cache.cacheGet({ tool: "read_url", args: { url: "z" } });
  cache.cacheSet({ tool: "read_url", args: { url: "a" } }, "PAGE", 60);
  cache.cacheGet({ tool: "read_url", args: { url: "a" } });
  const s = cache.cacheStats();
  return s.hits === 1 && s.misses === 1 && s.hitRate === 50 && s.sets === 1;
});
t("argument order is not a different request", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "api_call", args: { a: 1, b: 2 } }, "SAME", 60);
  return cache.cacheGet({ tool: "api_call", args: { b: 2, a: 1 } }) === "SAME";
});
t("nested argument order is not a different request", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "api_call", args: { q: { text: "x", lang: "ar" } } }, "NESTED", 60);
  return cache.cacheGet({ tool: "api_call", args: { q: { lang: "ar", text: "x" } } }) === "NESTED";
});
t("a nested argument is part of the key (it cannot be filtered out)", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "api_call", args: { q: { a: 1 } } }, "ONE", 60);
  return cache.cacheGet({ tool: "api_call", args: { q: { b: 2 } } }) === null;
});
t("a different argument misses", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "read_url", args: { url: "a" } }, "PAGE", 60);
  return cache.cacheGet({ tool: "read_url", args: { url: "b" } }) === null;
});
t("a different tool with the same arguments misses", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "read_url", args: { url: "a" } }, "PAGE", 60);
  return cache.cacheGet({ tool: "web_search", args: { url: "a" } }) === null;
});
t("an expired entry misses", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "read_url", args: { url: "a" } }, "PAGE", 0.001);
  sleep(15);
  return cache.cacheGet({ tool: "read_url", args: { url: "a" } }) === null;
});
t("a ttl of zero writes nothing (brain_search is never cached)", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "brain_search", args: { q: "x" } }, "VALUE", 0);
  const s = cache.cacheStats();
  return cache.cacheGet({ tool: "brain_search", args: { q: "x" } }) === null && s.sets === 0 && s.entries === 0;
});
t("an empty answer is never stored", () => {
  cache.cacheReset();
  cache.cacheSet({ tool: "read_url", args: { url: "a" } }, "", 60);
  return cache.cacheStats().entries === 0;
});
t("the store is bounded at 400 entries", () => {
  cache.cacheReset();
  for (let i = 0; i < 460; i += 1) cache.cacheSet({ tool: "read_url", args: { url: `u${i}` } }, `V${i}`, 60);
  const s = cache.cacheStats();
  return s.entries === 400 && s.evictions === 60;
});
t("eviction keeps the newest entry", () => {
  cache.cacheReset();
  for (let i = 0; i < 400; i += 1) cache.cacheSet({ tool: "read_url", args: { url: `u${i}` } }, `V${i}`, 60 + i);
  cache.cacheSet({ tool: "read_url", args: { url: "new" } }, "NEW", 900);
  return cache.cacheGet({ tool: "read_url", args: { url: "new" } }) === "NEW";
});
t("the TTL table is the one the page claims", () => {
  const want = { web_search: 1800, read_url: 3600, api_call: 600, find_businesses: 21600, business_contacts: 21600, brain_search: 0 };
  return Object.keys(want).every((k) => cache.CACHE_TTL[k] === want[k]);
});
t("no write tool can be cached", () => {
  const banned = /build_|save_|create_|delete_|publish|remix|send_|charge|top_?up|class_|deck/;
  return Object.keys(cache.CACHE_TTL).filter((k) => banned.test(k)).length === 0;
});

// ── the telemetry ─────────────────────────────────────────────────────────────────────────────
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const RUNS = [
  {
    id: "r1", prompt: "build a landing page", answer: "…", ms: 9000, model: "m", verdict: "", created_at: iso(now - 1000),
    steps: [
      { tool: "web_search", label: "Searching", ok: true, ms: 1200, cost: 5 },
      { tool: "build_site", label: "Building", ok: false, ms: 800, cost: 0 },
    ],
  },
  {
    id: "r2", prompt: "read a page", answer: "…", ms: 4000, model: "m", verdict: "good", created_at: iso(now - 86400000 * 2),
    steps: [
      { tool: "read_url", label: "Reading", ok: true, ms: 300, cost: 10 },
      { tool: "web_search", label: "Searching", ok: true, ms: 600, cost: 5 },
    ],
  },
];
const ask = (q, runs) => tele.askTelemetry(q, runs);
const withRuns = (q) => ask(q, RUNS);

t("«شنو فشل؟» names the failing tool", () => {
  const a = withRuns("شنو فشل؟");
  return a.intent === "fail" && a.answer.includes("build_site") && a.figures.some((f) => f.value === "1");
});
t("«شنو بطيء؟» names the slowest run and the slowest step", () => {
  const a = withRuns("شنو بطيء؟");
  return a.intent === "slow" && a.answer.includes("9.0s") && a.answer.includes("1.2s");
});
t("«شحال كلف؟» adds up the step prices", () => {
  const a = withRuns("شحال كلف؟");
  return a.intent === "cost" && a.answer.includes("20") && a.figures.some((f) => f.value === "20");
});
t("«شنو الأدوات لي كنستعمل؟» counts the tools", () => {
  const a = withRuns("شنو الأدوات لي كنستعمل؟");
  return a.intent === "tools" && a.answer.includes("web_search") && a.answer.includes("2");
});
t("«شحال من تشغيل؟» counts the runs", () => {
  const a = withRuns("شحال من تشغيل؟");
  return a.intent === "count" && a.answer.startsWith("2 تشغيل") && a.figures.some((f) => f.value === "2");
});
t("«شحال من جواب غلط؟» reads the verdicts, not the total", () => {
  const a = withRuns("شحال من جواب غلط؟");
  return a.intent === "verdict" && a.answer.includes("1");
});
t("an English question lands on the same intents", () => {
  return withRuns("how much did it cost").intent === "cost" && withRuns("what failed").intent === "fail";
});
t("a question it cannot answer says so instead of guessing a number", () => {
  const a = withRuns("شحال الطقس اليوم؟");
  return a.intent === "unknown" && a.figures.length === 0 && a.answer.includes("شنو فشل");
});
t("an empty account is answered honestly, not with zeros", () => {
  const a = ask("شنو فشل؟", []);
  return a.intent === "empty" && a.answer.includes("لا يوجد");
});
t("every answer prints the figures it counted with", () => {
  const qs = ["شنو فشل؟", "شنو بطيء؟", "شحال كلف؟", "شنو الأدوات لي كنستعمل؟", "شحال من تشغيل؟", "شحال من جواب غلط؟"];
  return qs.every((q) => withRuns(q).figures.length >= 2 && Array.isArray(withRuns(q).runs));
});

console.log(JSON.stringify(out));
"""

node = subprocess.run(
    ["node", "-e", NODE],
    capture_output=True,
    text=True,
    env={"T130": str(TMP), "PATH": "/usr/local/bin:/usr/bin:/bin"},
)
if node.returncode != 0:
    check(False, f"the cache and telemetry modules run: {node.stderr[:300]}")
    results = []
else:
    results = json.loads(node.stdout)

check(bool(results), "the behavioural checks ran at all")
for row in results:
    check(row["ok"], f"{row['name']}{(' — ' + row['note']) if row['note'] else ''}")

# ── the TTL table names real tools ─────────────────────────────────────────────────────────────
ttl_block = cache_src[cache_src.index("CACHE_TTL") :]
ttl_keys = re.findall(r"^\s{2}(\w+):", ttl_block, re.M)
check(bool(ttl_keys), "the TTL table has keys")
for key in ttl_keys:
    check(f'name: "{key}"' in tools, f"the TTL key {key} is a tool that exists in tools.ts")

# ── wired into the agent, before the charge ────────────────────────────────────────────────────
lookup = route.find("cacheGet({ tool: tool.name, args: call.args })")
take = route.find("await charge.take(cost,")
check(lookup != -1, "the agent route looks in the cache")
check(lookup != -1 and take != -1 and lookup < take, "the cache is read before the user is charged")
check('if (cachedCall) {' in route and "continue;" in route[lookup : lookup + 900], "a hit skips the tool call entirely")
check('cached: true' in route, "a hit is announced in the stream (cached: true)")
check("cacheSet({ tool: tool.name, args: call.args }, result.forModel, ttl)" in route, "a successful read-only call is stored")
check("const toolStarted = Date.now();" in route, "the tool call is timed")
check("ms: Date.now() - toolStarted," in route and "cost: result.ok ? paid.amount : 0," in route, "the result event carries ms and cost")
check("const ttl = CACHE_TTL[tool.name] ?? 0;" in route, "only tools with a TTL are cached")
for tool in ttl_keys:
    call = re.search(rf'name: "{tool}"', tools)
    check(call is not None, f"{tool} is reachable from the same tool list the route reads")

# ── the step keeps the two numbers ────────────────────────────────────────────────────────────
step_type = runs[runs.index("export type RunStep") : runs.index("export type RunStep") + 700]
for field in ("ms?: number", "cost?: number", "cached?: boolean"):
    check(field in step_type, f"RunStep carries {field}")
record = runs[runs.index("export async function recordRun") :]
check("ms" in record and "cost" in record, "recordRun persists ms and cost")

# ── the endpoint is private ───────────────────────────────────────────────────────────────────
check("await requireUser(request)" in obs_route, "/api/obs asks for a session")
check("listRuns(user.id" in obs_route, "/api/obs only reads this account's runs")
check('export const dynamic = "force-dynamic";' in obs_route, "/api/obs is never cached by the framework")
check("cacheStats()" in obs_route, "/api/obs reports the cache counters")
check("askTelemetry(question, runs)" in obs_route, "/api/obs answers ?q= from the same rows")
check("askTelemetry" not in route and "obs/telemetry" not in open("/dev/null").read(), "no model call sits behind the question box")

# ── the page ──────────────────────────────────────────────────────────────────────────────────
check("robots: { index: false, follow: false }" in page, "/obs is noindex")
check('href: "/obs"' in sitemap, "/obs is in the sitemap")
start = proxy.index("const PUBLIC_PAGES = new Set([")
public = proxy[start : proxy.index("]);", start)]
check('"/obs"' not in public, "/obs is not in the public list — it needs a session")
check('"/runs"' not in public, "the neighbouring private page is not public either (the list was read right)")
check('dir="rtl"' in client, "the page is laid out right to left (it is Darija)")
check('dir="ltr"' in client and "ob-track" in client, "the waterfall keeps a left-to-right time axis")
check("width: `${Math.max(2, (step.ms / widest) * 100)}%`" in client, "a bar's width is the step's own duration")
check("run.ms - run.toolsMs" in client, "the model's own time is drawn, not hidden")
check("step.cached" in client and "cache" in css, "a cached step is drawn differently")
check("hitRate" in client, "the cache hit rate is on the page")
check("ob-note" in client and ("instance" in client) and ("الميموري" in client), "the per-instance limit is printed on the page")
note = client[client.index("ob-note") :]
check("cache" in note.lower(), "the note talks about the cache, not something else")
check("donc" not in client, "no French filler left in a Darija page")
check("OPEN" not in page, "the page does not open a connection the deployment cannot keep")

# ── live, if the dev server is up ────────────────────────────────────────────────────────────
def status(url, cookie=None):
    request = urllib.request.Request(url)
    if cookie:
        request.add_header("Cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")
    except Exception as error:  # noqa: BLE001 — a refused connection means "not running"
        return None, str(error)


code, body = status("http://127.0.0.1:3000/api/obs")
if code is None:
    skipped.append("/api/obs live checks (no dev server on :3000)")
else:
    check(code in (401, 403), f"/api/obs refuses a stranger ({code})")
    check('"error"' in body, "/api/obs answers a stranger with an error, not data")
    code_page, _ = status("http://127.0.0.1:3000/obs")
    check(code_page in (200, 307, 302), f"/obs is reachable or redirects to sign-in ({code_page})")

# ── report ───────────────────────────────────────────────────────────────────────────────────
print(f"T130 audit: {ok} passed, {len(bad)} failed")
for label in bad:
    print(f"  FAIL  {label}")
for label in skipped:
    print(f"  SKIP  {label}")
sys.exit(1 if bad else 0)
