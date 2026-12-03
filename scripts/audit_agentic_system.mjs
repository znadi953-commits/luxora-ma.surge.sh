import { writeFile } from "node:fs/promises";

/* Real-URL gate for the agentic control plane. Every claim below comes from an HTTP response;
 * no check is a source grep or a model judgement. SMOKE=1 keeps the deterministic production subset. */

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const SMOKE = process.env.SMOKE === "1";
let passed = 0;
let failed = 0;
const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) { passed += 1; console.log(`ok   ${name}${detail ? ` — ${detail}` : ""}`); }
  else { failed += 1; failures.push(`${name}${detail ? ` — ${detail}` : ""}`); console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
};
async function api(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, { redirect: "manual", ...options });
  const text = await response.text();
  let body = text;
  try { body = JSON.parse(text); } catch { /* HTML or plain text */ }
  return { response, text, body };
}
const jsonPost = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const page = await api("/system");
check("clean visitor opens /system without login", page.response.status === 200 && page.text.includes("Le système entier"), `HTTP ${page.response.status}`);

const reportCall = await api("/api/system/check");
const report = reportCall.body;
check("system check executes and passes", reportCall.response.status === 200 && report.ok === true && report.passed === report.total && report.total === 14, `${report.passed}/${report.total} · ${report.ms} ms`);
check("system check is deterministic and identified", report.mode === "deterministic-no-model" && /^sys_[0-9a-f-]{36}$/.test(report.runId || ""), report.runId);
check("every system check has real evidence", Array.isArray(report.checks) && report.checks.length === 14 && report.checks.every((row) => row.ok && row.evidence.length > 20 && Number.isFinite(row.ms)));
const forbiddenKeys = new Set(["prompt", "answer", "owner", "goal", "state", "trace", "account", "file"]);
const leakedKeys = [];
const walk = (value) => {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (forbiddenKeys.has(key)) leakedKeys.push(key);
    walk(child);
  }
};
walk(report);
check("public report contains no private run payload", leakedKeys.length === 0, leakedKeys.join(", "));
check("graph probe really parked and resumed", report.checks?.find((row) => row.id === "graph")?.evidence.includes("parked at approve:1") && report.checks?.find((row) => row.id === "graph")?.evidence.includes("resumed with ship"));
check("CEO probe executes in scope and refuses outside", report.checks?.find((row) => row.id === "ceo")?.evidence.includes("MAKE executed conversion_routes") && report.checks?.find((row) => row.id === "ceo")?.evidence.includes("web_search refused before execution"));
check("negative controls are present in evidence", report.checks?.find((row) => row.id === "registry")?.evidence.includes("unknown name refused") && report.checks?.find((row) => row.id === "conversions")?.evidence.includes("legacy output") && report.checks?.find((row) => row.id === "gateway")?.evidence.includes("fabricated key"));

const converter = await api("/api/file-agent/convert");
check("converter and system inventories agree", converter.body.conversions?.length === report.inventory?.conversionRoutes && converter.body.conversions?.every((route) => route.tool), `${report.inventory?.conversionRoutes} routes`);

const mcpList = await api("/api/mcp", jsonPost({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }));
const mcpTools = mcpList.body.result?.tools ?? [];
check("MCP list matches computed inventory", mcpTools.length === report.inventory?.mcpTools && mcpTools.some((tool) => tool.name === "zin_conversion_routes"), `${mcpTools.length} tools`);
const mcpPositive = await api("/api/mcp", jsonPost({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "zin_conversion_routes", arguments: { source: "doc", target: "docx" } } }));
const positiveText = mcpPositive.body.result?.content?.[0]?.text || "";
check("MCP discovers a real deterministic conversion", positiveText.includes("officeOxideModern") && positiveText.includes("Discovery ran discoverConversions()"));
const mcpNegative = await api("/api/mcp", jsonPost({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "zin_conversion_routes", arguments: { source: "docx", target: "doc" } } }));
const negativeText = mcpNegative.body.result?.content?.[0]?.text || "";
check("MCP refuses modern-to-legacy pretence", negativeText.includes("No real docx → doc") && negativeText.includes("No renamed extension"));
const mcpUnknown = await api("/api/mcp", jsonPost({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "not_registered", arguments: {} } }));
check("MCP unknown tool is a protocol error", Boolean(mcpUnknown.body.error) && !mcpUnknown.body.result);

if (!SMOKE) {
  const rag = await api("/api/rag", jsonPost({
    question: "How does DOC become DOCX?",
    docs: [
      { id: "conversion", source: "fixture:conversion", text: "# Office conversion\nA legacy DOC document becomes DOCX through office-oxide." },
      { id: "approval", source: "fixture:approval", text: "# Human approval\nPublishing waits for a person." },
    ],
    k: 3,
  }));
  check("real RAG URL ranks the labelled fixture first", rag.response.status === 200 && rag.body.stages?.reranked?.[0]?.id.startsWith("conversion#") && ["keyword", "vector", "fused", "reranked"].every((stage) => rag.body.stages?.[stage]?.length > 0));

  for (const lang of ["en", "ar"]) {
    const localized = await api("/system", { headers: { cookie: `zin_lang=${lang}` } });
    check(`${lang} metadata and body are localized`, localized.response.status === 200 && localized.text.includes(`lang="${lang}"`) && localized.text.includes(lang === "ar" ? "النظام الوكيل" : "The whole system"));
    if (lang === "ar") check("Arabic system page is RTL", localized.text.includes('lang="ar" dir="rtl"'));
  }

  const sitemap = await api("/sitemap.xml");
  check("system page is in the real sitemap", sitemap.response.status === 200 && sitemap.text.includes("/system</loc>"));

  const privatePage = await api("/obs");
  check("private telemetry is not exposed by the public console path", [301, 302, 303, 307, 308].includes(privatePage.response.status) && (privatePage.response.headers.get("location") || "").includes("/login"), `HTTP ${privatePage.response.status}`);

  const otherLanguagePost = await api("/api/system/check", jsonPost({}));
  check("system check endpoint rejects an unsupported method", otherLanguagePost.response.status === 405, `HTTP ${otherLanguagePost.response.status}`);
}

const summary = { base: BASE, mode: SMOKE ? "smoke" : "full", passed, failed, failures, systemRun: report.runId };
await writeFile("/tmp/agentic-system-http-summary.json", JSON.stringify(summary, null, 2));
console.log("\n" + JSON.stringify(summary, null, 2));
if (failed) process.exit(1);
