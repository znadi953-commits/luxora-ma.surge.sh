/* Zin Live — orchestration «كواليس»: الحاجّي الكبير (Le Grand Chef) يخطط → خبراء محددون
   يشتغلو بالتوازي → نقد قصير → تجميع فالرد النهائي. خطوة فالكبسولات lعقل ديال كل واحد. */
import { routeChatComplete } from "@/router/engine";
import { DOMAIN_UI } from "./studio-catalog";
import type { LiveAgent } from "./manifest";

export type TraceStep = { id: string; name: string; role: string; text: string; ms: number };
export type OrchestrationResult = { reply: string; trace: TraceStep[]; model: string };

type History = { role: "user" | "assistant"; content: string }[];
const MAX_SPECIALISTS = 2;

const SHARED_SKILLS = "المهارات المتوفرة عندك فـ Zin Live: 🎙️ Totk/Call صوتي، 👁️ Screen Watch (Gemini Vision)، 📓 Notion Brain (بحث/كتابة)، 🚀 Deploy Radar (Vercel)، 📲 P2P، التسليم للـ chat.";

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

export async function orchestrate(agents: LiveAgent[], text: string, history: History): Promise<OrchestrationResult> {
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
            { role: "user", content: `مهمة من المدير (Zin): ${text.slice(0, 900)}\nالسياق: ${plan}\nجاوب فـ 2 إلى 4 جمل كحد أقصى — تسليم عملي مباشر، بلا intro.` },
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
  const synthesisSystem = `${boss.system}

${SHARED_SKILLS}

فريقك ردّ عليك فالكواليس. كتب جواباً نهائياً واحداً (3-4 جمل كحد أقصى، بالدارجة أو الفرنسية طبيعية) يجاوب الزبون مباشرة. حضر ذكر اسم خبير واحد فقط إذا مفيد. لا تعدد الخطوات — عطي الجواب.`;
  const completion = await routeChatComplete(
    "auto",
    [
      { role: "system", content: synthesisSystem },
      ...history.slice(-4),
      {
        role: "user",
        content: `سؤال الزبون: ${text.slice(0, 900)}\n\nالتسليمات:\n${deliverables.map((d) => `- ${d.name}: ${d.text}`).join("\n")}${critique ? `\nالتدقيق: ${critique}` : ""}`,
      },
    ],
    { temperature: 0.55, maxTokens: 240, signal: AbortSignal.timeout(22_000) },
  );
  const reply = completion.content.trim();
  if (!reply) throw new Error("synthesis came back empty");
  trace.push({ id: boss.id, name: boss.nameAr, role: "تسليم الزبون", text: "كان جاوب فالكبسولات.", ms: Date.now() - started });
  return { reply, trace, model: completion.model };
}
