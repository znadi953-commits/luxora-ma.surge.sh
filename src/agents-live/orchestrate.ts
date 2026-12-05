/* Zin Live — orchestration «كواليس»: الحاجّي الكبير (Le Grand Chef) يخطط → خبراء محددون
   يشتغلو بالتوازي → نقد قصير → تجميع فالرد النهائي. خطوة فالكبسولات lعقل ديال كل واحد. */
import { routeChatComplete } from "@/router/engine";
import { DOMAIN_UI } from "./studio-catalog";
import { runTool, type ToolId } from "./skill-runtime";
import type { LiveAgent } from "./manifest";

export const TOOL_GATE = /(notion|vercel|deploy(ment)?|redeploy|security|cyber|sécurité|audit|الأمن|أمان|تسريب|ثغرة|هاكر|توكن|نشر|زيد\s+(ليا\s+)?صفحة|صفحات)/i;

export type TraceStep = { id: string; name: string; role: string; text: string; ms: number };
export type OrchestrationResult = { reply: string; trace: TraceStep[]; model: string };

type History = { role: "user" | "assistant"; content: string }[];
const MAX_SPECIALISTS = 2;

const SHARED_SKILLS = "المهارات المتوفرة عندك فـ Zin Live: 🎙️ Totk/Call صوتي، 👁️ Screen Watch (Gemini Vision)، 📓 Notion Brain (بحث/كتابة)، 🚀 Deploy Radar (Vercel)، 🛡️ Security Radar (تدقيق حقيقي ديال الموقع: HTTPS/TLS/DNS/headers/probes)، 📲 P2P، التسليم للـ chat.";

function rosterBlock(agents: LiveAgent[]): string {
  return agents
    .filter((agent) => !agent.boss)
    .slice(0, 55)
    .map((agent) => `- ${agent.id} :: ${agent.nameFr} — ${agent.roleFr} [${DOMAIN_UI[(agent.domain ?? "technique") as keyof typeof DOMAIN_UI]?.fr ?? agent.domain ?? "technique"}]`)
    .join("\n")
    .slice(0, 1800);
}

function fallbackPicks(agents: LiveAgent[], text: string): string[] {
  const tokens = text.toLowerCase().split(/[^a-z0-9\u0600-\u06FF]+/).filter((token) => token.length >= 4);
  const pool = agents.filter((agent) => !agent.boss);
  const scored = pool
    .map((agent) => {
      const hay = `${agent.nameFr} ${agent.roleFr} ${agent.mission} ${(agent.keywords ?? []).join(" ")}`.toLowerCase();
      const hits = tokens.reduce((count, token) => count + (hay.includes(token) ? 1 : 0), 0);
      return { agent, hits };
    })
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  return scored.slice(0, MAX_SPECIALISTS).map((entry) => entry.agent.id);
}

/** اختيار الأداة بـ regex deterministic أولاً (router الحوسبة مجاني وكيقطع أحيناً) — وإلا نجربو الموديل كـ fallback. */
export function pickToolRegex(text: string): { tool: ToolId; args: Record<string, unknown> } | null {
  const notion = /(notion|نوشن)/i.test(text);
  if (/(security|securit|sécurité|cyber|الأمن|أمان|تسريب|ثغرة|vuln|exploit|pentest|shield|audit)/i.test(text)) {
    return { tool: "security_radar", args: {} };
  }
  if (/(redeploy|عاود[^.؟?\n]{0,24}?(نشر|deploy|déploy)|(نشر|deploy)[^.؟?\n]{0,24}?عاود)/i.test(text)) {
    return { tool: "vercel_redeploy", args: {} };
  }
  if (notion && /(زيد|زد|صفحة|page|nouvelle)/i.test(text)) {
    const title = /باسم\s+[«"']?([^.،,"'؟?\n»]{2,80})/.exec(text)?.[1]?.trim();
    return { tool: "notion_create_page", args: { title: title || "ملاحظة من Zin Live" } };
  }
  if (notion) {
    const q = /(?:سيرش|بحث|قلب|دور|search|find)\s*(?:على|عن|فـ?ي|dans|sur)?\s*([^.؟?\n]{2,60})/i.exec(text)?.[1]?.trim();
    const query = (q || "").replace(/\s*(notion|نوشن)\s*$/i, "").replace(/(\s*(فـ?ي?|على|عن|في))+\s*$/u, "").trim() || "التخطيط";
    return { tool: "notion_search", args: { query } };
  }
  if (/(vercel|deploy|deployment|deploiement|déploiement|النشر|الدابلوي)/i.test(text)) {
    return { tool: "vercel_deployments", args: {} };
  }
  return null;
}

/** جواب احتياطي من الكواليس: يضمنو للزبون نتيجة الأداة/التسليمات حتى لو الكابتن ما كملش الجواب. */
function fallbackReply(deliverables: { name: string; text: string }[], toolNote: string, critique: string): string {
  const parts: string[] = [];
  if (toolNote) parts.push(toolNote);
  const useful = deliverables.map((d) => d.text.trim()).filter(Boolean);
  if (useful.length) parts.push(useful.map((text) => text.split("\n")[0]).join(" "));
  else if (critique) parts.push(critique);
  return parts.join("\n\n") || "خدمنا الطلب ديالك فالكونسولات، ولكن ماكقدرش نركب الجواب كامل دابا — رجع جرب بعد شوية.";
}

export async function orchestrate(agents: LiveAgent[], text: string, history: History, canUseTools = false): Promise<OrchestrationResult> {
  const trace: TraceStep[] = [];
  const boss = agents.find((agent) => agent.boss) ?? agents[0]!;
  const pool = agents.filter((agent) => !agent.boss);

  /* ── 1 · PLAN ── الكابتن كيكتب خطة صغيرة ويختار الخبراء ───────────── */
  const planSystem = `${boss.system}

${SHARED_SKILLS}

فريقك:
${rosterBlock(agents)}

جاوب بشيء واحد فقط: JSON جاف بلا markdown:
{"plan": "جملة قصيرة", "picks": ["id1", "id2"], "critic": "id3"}
اختار 1 إلى 2 من الفريق (ids كما هي) + 1 للتدقيق. لا تخترع ids.`;

  let plan = "نفذ مباشرة حسب الطلب";
  let picks: string[] = [];
  let critic: string | null = null;
  {
    const started = Date.now();
    try {
      const completion = await routeChatComplete(
        "auto",
        [
          { role: "system", content: planSystem },
          { role: "user", content: `الطلب: ${text.slice(0, 1_200)}` },
        ],
        { temperature: 0.2, maxTokens: 220, signal: AbortSignal.timeout(20_000) },
      );
      const match = completion.content.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as { plan?: unknown; picks?: unknown; critic?: unknown };
        if (typeof parsed.plan === "string" && parsed.plan.trim()) plan = parsed.plan.trim().slice(0, 220);
        if (Array.isArray(parsed.picks)) {
          picks = parsed.picks.map(String).filter((id) => pool.some((agent) => agent.id === id)).slice(0, MAX_SPECIALISTS);
        }
        const maybeCritic = typeof parsed.critic === "string" ? parsed.critic : "";
        if (pool.some((agent) => agent.id === maybeCritic) && !picks.includes(maybeCritic)) critic = maybeCritic;
      }
      trace.push({ id: boss.id, name: boss.nameAr, role: "الخطة", text: `خطة: ${plan}`, ms: Date.now() - started });
    } catch {
      trace.push({ id: boss.id, name: boss.nameAr, role: "الخطة", text: "خطة احتياطية (الراوتر ما خدم — تستعمل matching).", ms: Date.now() - started });
    }
  }
  if (!picks.length) picks = fallbackPicks(agents, text);
  if (!picks.length) throw new Error("no specialists matched the request");

  /* ── 3.5 · خطوة الأداة — حقيقية: Notion/Vercel (cap admin فالـ route) ── */
  let toolNote = "";
  if (TOOL_GATE.test(text)) {
    const started = Date.now();
    let chosen: { tool: ToolId; args: Record<string, unknown> } | null = pickToolRegex(text);
    if (chosen) {
      const decisionOwner = chosen.tool === "security_radar" ? (agents.find((agent) => agent.id === "guard") ?? boss) : boss;
      trace.push({ id: decisionOwner.id, name: decisionOwner.nameAr, role: "قرار الأداة", text: `اختيرت ${chosen.tool} مباشرة (matching).`, ms: 0 });
    }
    if (!chosen) try {
      const completion = await routeChatComplete(
        "auto",
        [
          {
            role: "system",
            content: `حدد if the user's request needs a real tool. Answer ONLY JSON:
{"tool": "notion_search"|"notion_create_page"|"vercel_deployments"|"vercel_redeploy"|"none", "args": {...}}
Tools:
- notion_search {"query": string} — search the owner's Notion workspace
- notion_create_page {"title": string, "content"?: string} — create a page (requires a parent page already shared with the bot)
- vercel_deployments {} — latest production deployments of project luxora-studio
- vercel_redeploy {"deploymentId"?: string} — redeploy (no id = latest production deployment)
Use "none" when the request is general chat not touching any of these.`,
          },
          { role: "user", content: text.slice(0, 1_200) },
        ],
        { temperature: 0, maxTokens: 150, signal: AbortSignal.timeout(8_000) },
      );
      const match = completion.content.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as { tool?: unknown; args?: unknown };
        const tool = String(parsed.tool ?? "none");
        if (["notion_search", "notion_create_page", "vercel_deployments", "vercel_redeploy"].includes(tool)) {
          chosen = { tool: tool as ToolId, args: parsed.args && typeof parsed.args === "object" ? (parsed.args as Record<string, unknown>) : {} };
        }
      }
    } catch { /* قرار الأداة فشل — نجاوبو من غير أدوات */ }

    if (chosen) {
      const stepOwner = chosen.tool === "security_radar" ? (agents.find((agent) => agent.id === "guard") ?? boss) : boss;
      if (!canUseTools) {
        toolNote = `الأداة ${chosen.tool} تطلب صلاحيات صاحب الحساب (admin) — ما نقدرش ننفذها لأي مستخدم.`;
        trace.push({ id: stepOwner.id, name: stepOwner.nameAr, role: "الأداة", text: toolNote, ms: Date.now() - started });
      } else {
        const result = await runTool(chosen.tool, chosen.args);
        if (result.ok) {
          const data = result.data as Record<string, unknown>;
          if (chosen.tool === "vercel_deployments") {
            const deps = (data.deployments as { url: string; state: string }[] | undefined) ?? [];
            toolNote = `vercel_deployments — ${String(data.project ?? "")}:\n${deps.slice(0, 3).map((d, i) => `${i + 1}. ${d.url} [${d.state}]`).join("\n")}`;
          } else if (chosen.tool === "security_radar") {
            const score = Number(data.score ?? 0);
            const grade = String(data.grade ?? "?");
            const host = String(data.host ?? data.target ?? "");
            const findings = (data.findings as { id: string; severity: string; title: string }[] | undefined) ?? [];
            const top = findings.slice(0, 4).map((f) => `- [${f.severity.toUpperCase()}] ${f.title} (${f.id})`).join("\n");
            const roadmap = (data.roadmap24h as string[] | undefined) ?? [];
            toolNote = `🛡️ Security Radar — ${host} — grade ${grade} (${score}/100)\n${top || "ماكاين حتى finding خطير — التدقيق نظيف."}${roadmap.length ? `\nRoadmap 24h: ${roadmap.join(" · ")}` : ""}`;
          } else if (chosen.tool === "vercel_redeploy") {
            toolNote = `vercel_redeploy — ${String(data.url ?? data.id ?? "")} (${String(data.state ?? "")})`;
          } else if (chosen.tool === "notion_search") {
            const res = (data.results as { title: string }[] | undefined) ?? [];
            const count = Number(data.count ?? res.length);
            toolNote = `notion_search — ${count} نتيجة: ${res.slice(0, 5).map((r) => r.title).join(" · ") || "(ماكاين حتى صفحة مشاركة مع bot «Zin»)"}`;
          } else if (chosen.tool === "notion_create_page") {
            toolNote = `notion_create_page — «${String(data.title ?? "")}»: ${String(data.url ?? "")}`;
          } else {
            toolNote = JSON.stringify(data).slice(0, 400);
          }
        } else {
          toolNote = `${chosen.tool} فشل: ${result.error}`;
        }
        trace.push({ id: stepOwner.id, name: stepOwner.nameAr, role: "تنفيذ أداة", text: toolNote.slice(0, 600), ms: Date.now() - started });
      }
    }
  }

  /* ── 2 · خبراء يتكلمو بالتوازي ────────────────────────────────────── */
  const deliverables = await Promise.all(
    picks.map(async (id) => {
      const agent = pool.find((candidate) => candidate.id === id)!;
      const started = Date.now();
      try {
        const completion = await routeChatComplete(
          "auto",
          [
            { role: "system", content: agent.system },
            { role: "user", content: `مهمة من المدير (Zin): ${text.slice(0, 900)}\nالسياق: ${plan}\nسياق التنفيذ الفعلي: ${toolNote || "(ما كاين حتى إجراء تنفيذ آلي مرتبط بهاد الطلب)"}\nجاوب فـ 2 إلى 4 جمل كحد أقصى — تسليم عملي مباشر، بلا intro. ولا تقول أبداً أن حاجة تنفذت ومعاها سياق التنفيذ يقول غير هاديك — نقل الحقيقة بأمانة.` },
          ],
          { temperature: 0.5, maxTokens: 210, signal: AbortSignal.timeout(22_000) },
        );
        const out = completion.content.trim() || "(ماشي شي جواب)";
        trace.push({ id, name: agent.nameAr, role: agent.roleAr, text: out.slice(0, 420), ms: Date.now() - started });
        return { id, name: agent.nameFr, text: out };
      } catch {
        trace.push({ id, name: agent.nameAr, role: agent.roleAr, text: "تعذر يجيبه (timeout/route) — مشي ليه.", ms: Date.now() - started });
        return { id, name: agent.nameFr, text: "" };
      }
    }),
  );

  /* ── 3 · نقد قصير (اختياري) ───────────────────────────────────────── */
  let critique = "";
  if (critic) {
    const checker = pool.find((agent) => agent.id === critic)!;
    const started = Date.now();
    try {
      const completion = await routeChatComplete(
        "auto",
        [
          { role: "system", content: checker.system },
          { role: "user", content: `قيّم هذ التسليمات بصرامة وبراحة (جملة وحدة: verdict):\n${deliverables.map((d) => `${d.name}: ${d.text}`).join("\n")}` },
        ],
        { temperature: 0.3, maxTokens: 130, signal: AbortSignal.timeout(18_000) },
      );
      critique = completion.content.trim().slice(0, 300);
      trace.push({ id: critic, name: checker.nameAr, role: "التدقيق", text: critique, ms: Date.now() - started });
    } catch { /* التدقيق ما خدم — نمشي بلاها */ }
  }

  /* ── 4 · تجميع بصوت الكابتن ───────────────────────────────────────── */
  const started = Date.now();
  let reply = "";
  let model = "fallback";
  const synthesisSystem = `${boss.system}

${SHARED_SKILLS}

فريقك ردّ عليك فالكواليس. كتب جواباً نهائياً واحداً (3-4 جمل كحد أقصى، بالدارجة أو الفرنسية طبيعية) يجاوب الزبون مباشرة. حضر ذكر اسم خبير واحد فقط إذا مفيد. لا تعدد الخطوات — عطي الجواب. إذا tool تطبقت ونجحت، خبر الزبون بالنتيجة بحرفيتها كما هي فنتيجة الأداة (grade/score/الرابط/الأرقام) — ولا تخترع أي إجراء آخر ما طلبوش الزبون وما نفدتو أداة (مثلاً «غادي يبدا Audit» ولا «backend مغلق»)؛ الأداة نفدات خلاص ورى النتيجة هي هاديك. إذا الأداة فشلت ولا ما تطبقتش (مثلاً صلاحيات admin)، قولها صراحتاً فالجواب — إيلا ما تنفذتش والو، خبر بلي ما تدار حتى شي إجراء. ولا تقول أبداً «تم» ولا «نجح» بلا دليل من نتيجة الأداة.`;
  try {
    const completion = await routeChatComplete(
      "auto",
      [
        { role: "system", content: synthesisSystem },
        ...history.slice(-4),
        {
          role: "user",
          content: `سؤال الزبون: ${text.slice(0, 900)}\n\nالتسليمات:\n${deliverables.map((d) => `- ${d.name}: ${d.text}`).join("\n")}${critique ? `\nالتدقيق: ${critique}` : ""}${toolNote ? `\nنتيجة الأداة: ${toolNote}` : ""}`,
        },
      ],
      { temperature: 0.55, maxTokens: 240, signal: AbortSignal.timeout(22_000) },
    );
    reply = completion.content.trim();
    model = completion.model;
    trace.push({ id: boss.id, name: boss.nameAr, role: "تسليم الزبون", text: "كان جاوب فالكبسولات.", ms: Date.now() - started });
  } catch {
    reply = fallbackReply(deliverables, toolNote, critique);
    trace.push({ id: boss.id, name: boss.nameAr, role: "تسليم الزبون", text: "الكابتن ما كملش الجواب — هاد الرد ملخص مباشر من الكواليس.", ms: Date.now() - started });
  }
  if (!reply) reply = fallbackReply(deliverables, toolNote, critique);
  return { reply, trace, model };
}
