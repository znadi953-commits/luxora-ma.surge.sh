import { writeFile } from "node:fs/promises";

/* Real-URL CEO gate. Dry runs call no model; the separate system probe executes the scoped tool. */
const BASE = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
let passed = 0;
let failed = 0;
const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) { passed += 1; console.log(`ok   ${name}${detail ? ` — ${detail}` : ""}`); }
  else { failed += 1; failures.push(`${name}${detail ? ` — ${detail}` : ""}`); console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
};
class Session {
  cookie = "";
  async request(path, options = {}) {
    const response = await fetch(BASE + path, { redirect: "manual", ...options, headers: { ...(this.cookie ? { cookie: this.cookie } : {}), ...(options.headers || {}) } });
    const set = response.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    return response;
  }
  async post(body) {
    const response = await this.request("/api/graph", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const text = await response.text();
    const events = [];
    for (const line of text.split("\n")) {
      if (!line.startsWith("data:")) continue;
      try { events.push(JSON.parse(line.slice(5).trim())); } catch { /* non-event error body */ }
    }
    return { response, text, events };
  }
  async checkpoint(threadId) {
    const response = await this.request(`/api/graph?threadId=${encodeURIComponent(threadId)}`);
    return { response, body: await response.json() };
  }
}
const event = (run, type) => run.events.find((row) => row.type === type);
const metas = (run) => run.events.filter((row) => row.type === "meta");

const guest = new Session();
const page = await guest.request("/ceo");
const html = await page.text();
const numbers = [...html.matchAll(/class="zco-number" dir="ltr">(\d+)</g)].map((match) => match[1]);
check("clean visitor opens /ceo", page.status === 200 && html.includes("Un CEO. Cinq départements."), `HTTP ${page.status}`);
check("five departments and 42 computed tool rows render", (html.match(/class="zco-department"/g) ?? []).length === 5 && numbers.length === 42 && numbers[0] === "01" && numbers.at(-1) === "42", `${numbers.length} rows`);
check("the cards name real registry functions", html.includes("conversion_routes") && html.includes("build_website") && html.includes("web_search") && html.includes("task_plan"));

for (const lang of ["en", "ar"]) {
  const response = await guest.request("/ceo", { headers: { cookie: `zin_lang=${lang}` } });
  const body = await response.text();
  check(`${lang} CEO page is localized`, response.status === 200 && body.includes(`lang="${lang}"`) && body.includes(lang === "ar" ? "مدير تنفيذي واحد" : "One CEO. Five departments."));
  if (lang === "ar") check("Arabic CEO page is RTL", body.includes('lang="ar" dir="rtl"'));
}

const invalid = await guest.post({ kind: "ceo", goal: "test", department: "invented", dry: true });
check("unknown department is refused before a run", invalid.response.status === 400 && invalid.events.length === 0, `HTTP ${invalid.response.status}`);

const first = await guest.post({ kind: "ceo", goal: "Convert a DOC file to DOCX", department: "auto", mode: "supervised", dry: true });
const start = event(first, "run_start");
const interrupt = event(first, "interrupt");
const end = event(first, "run_end");
const route = metas(first).find((row) => row.department);
check("dry CEO auto routes MAKE by labelled keywords", first.response.status === 200 && route?.department === "make" && route.departmentMode === "mots-cles" && route.routeNote === "dry-run-keyword-routing");
check("supervised CEO parks at human approval", start && interrupt?.key === "approve:1" && end?.status === "interrupted");
const dryTools = first.events.filter((row) => row.type === "tool");
check("dry MAKE executes the explicit DOC→DOCX discovery", dryTools.length === 1 && dryTools[0].call.name === "conversion_routes" && dryTools[0].call.ok && dryTools[0].call.args.source === "doc" && dryTools[0].call.args.target === "docx");
check("dry run emits no live routing provider", !route?.departmentProvider && !route?.departmentModel);

const saved = await guest.checkpoint(start.threadId);
check("checkpoint owns department, dry flag and pending approval", saved.response.status === 200 && saved.body.checkpoint?.state.department === "make" && saved.body.checkpoint.state.dry === true && saved.body.checkpoint.status === "interrupted" && saved.body.checkpoint.pending?.key === "approve:1");
const stranger = new Session();
const other = await stranger.checkpoint(start.threadId);
check("another device cannot read the CEO checkpoint", other.response.status === 404, `HTTP ${other.response.status}`);

const wrong = await guest.post({ kind: "ceo", resume: { threadId: start.threadId, answer: "ship", key: "approve:999" } });
check("a stale approval key is refused", event(wrong, "run_end")?.status === "failed" && metas(wrong).some((row) => row.error));
const afterWrong = await guest.checkpoint(start.threadId);
check("a stale answer does not complete the checkpoint", afterWrong.body.checkpoint?.status === "interrupted");

const resumed = await guest.post({ kind: "ceo", resume: { threadId: start.threadId, answer: "ship", key: interrupt.key } });
const resumedRoute = metas(resumed).find((row) => row.department);
check("ship resumes the same MAKE checkpoint to done", event(resumed, "run_end")?.status === "done" && event(resumed, "run_start")?.resumed === true && resumedRoute?.department === "make" && resumedRoute.departmentMode === "reprise");
check("dry final answer is explicitly a fixture", event(resumed, "run_end")?.answer?.includes("Dry run answer"));
const done = await guest.checkpoint(start.threadId);
check("terminal checkpoint persists done and the trace", done.body.checkpoint?.status === "done" && done.body.checkpoint.trace.length > 5, `${done.body.checkpoint?.trace.length} trace nodes`);

const design = await guest.post({ kind: "ceo", goal: "Create an image", department: "auto", mode: "auto", dry: true });
const designRoute = metas(design).find((row) => row.department);
check("keyword routing selects DESIGN without an LLM claim", designRoute?.department === "design" && designRoute.departmentMode === "mots-cles" && event(design, "run_end")?.status === "done");
const manual = await guest.post({ kind: "ceo", goal: "Convert DOC to DOCX", department: "run", mode: "auto", dry: true });
const manualRoute = metas(manual).find((row) => row.department);
check("manual selection overrides keyword routing", manualRoute?.department === "run" && manualRoute.departmentMode === "manuel" && event(manual, "run_end")?.status === "done");

const system = await guest.request("/api/system/check");
const report = await system.json();
const ceo = report.checks?.find((row) => row.id === "ceo");
check("system report includes the real CEO probe", report.passed === 14 && report.total === 14 && ceo?.ok && ceo.evidence.includes("MAKE executed conversion_routes") && ceo.evidence.includes("web_search refused before execution"));
check("CEO probe covers closed LLM, dry and manual routing", ceo?.evidence.includes("closed LLM ID + dry keyword/manual controls"));

const sitemap = await guest.request("/sitemap.xml");
check("CEO is in the real sitemap", sitemap.status === 200 && (await sitemap.text()).includes("/ceo</loc>"));

const summary = { base: BASE, passed, failed, failures, threadId: start.threadId };
await writeFile("/tmp/ceo-http-summary.json", JSON.stringify(summary, null, 2));
console.log("\n" + JSON.stringify(summary, null, 2));
if (failed) process.exit(1);
