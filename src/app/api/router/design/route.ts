import { chargeRequest } from "@/billing/charge";
import { FILM_DNA_STATIC, filmLookSuffix } from "@/films/film-dna";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

/* /api/router/design — Zin Design : وصف واجهة ⇒ HTML كامل مكتف بذاته (بحال Claude Design، بلا Figma).
 *
 * الطلب: { prompt, currentHtml? } — currentHtml هو الإصدار السابق باش يـ refine بالشات.
 * الجواب: { html, model } — self-contained HTML (CSS inline، بلا CDN ولا JS) يصدق render فـ iframe sandbox.
 * يتحاسب كرسالة chat عادية (admin مجاني)، وي refund تلا فشل أو الموديل ما رجعش HTML صالح. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const SYSTEM = `You are Zin Design — a senior product designer and front-end engineer who ships production-grade static artifacts.
Output ONE complete, self-contained HTML document only:
- starts with <!doctype html>, semantic HTML5, everything inline (one <style> in <head>),
- NO external assets, NO CDN links, NO JavaScript (avoid it entirely; pure HTML+CSS),
- modern CSS: custom properties on :root (colors, radii, font), grid/flex, gradients, clamp() for fluid type,
- mobile-first responsive; test mentally at 390px: no horizontal scroll, tap targets ≥ 44px,
- real, plausible content in the user's language (Darija, français or English): real-looking business details (prices in MAD where relevant, address, hours, CTA links as tel:/https://wa.me/ placeholders when asked for WhatsApp),
- default to a sophisticated light theme with warm neutrals; go dark only if the brief asks for it,
- rich but disciplined: good typography scale, generous spacing, one accent color carried through,
- keep the document UNDER 200 lines of HTML+CSS total (hero, one content section, location/contact, footer — short copy). A small COMPLETE page beats a large cut one.
Return ONLY the HTML document. No markdown fences, no commentary, no explanations before or after.

${FILM_DNA_STATIC}`;

function extractHtml(text: string): string | null {
  let t = text.trim();
  const fence = t.match(/```(?:html|xml)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const start = t.search(/<!doctype html|<html[\s>]/i);
  if (start === -1) return null;
  const end = t.toLowerCase().lastIndexOf("</html>");
  /* لا </html> = الموديل قطع الإخراج فالنص — نص تصميم مقطوع خاوية، ماشي تصميم */
  if (end === -1) return null;
  const html = t.slice(start, end + "</html>".length);
  return /<body[\s>]/i.test(html) ? html : null;
}

export async function POST(request: Request) {
  let body: { prompt?: unknown; currentHtml?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length < 3) {
    return Response.json({ error: "وصف الواجهة خاصو على الأقل 3 حروف." }, { status: 400 });
  }
  if (prompt.length > 2000) {
    return Response.json({ error: "الوصف طويل بزاف — خليه فـ 2000 حرف." }, { status: 400 });
  }
  const current = typeof body.currentHtml === "string" ? body.currentHtml.slice(0, 30_000) : "";

  const charge = await chargeRequest(request, [{ feature: "chat", units: 1 }], "Zin Design");
  if (charge instanceof Response) return charge;

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM + filmLookSuffix(prompt) },
    ...(current
      ? [
          {
            role: "user" as const,
            content: `هاي الـ HTML الحالي ديال التصميم (self-contained):\n\n${current}\n\nبغيت هاد التعديل: ${prompt}\n\nرجّع الـ HTML كامل محدّث — نفس الأقسام والـ tokens، مع التغييرات اللي طلبتها.`,
          },
        ]
      : [{ role: "user" as const, content: prompt }]),
  ];

  /* حاول مرتين: الموديل يقدر يقطع الإخراج فالنص (نص تطلع فارغ) — المرة الثانية كـتكمّل ولا تقول الحقيقة بالفشل */
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const completion = await routeChatComplete("auto", messages, { temperature: 0.7, maxTokens: 8192, strong: true, skipArabicDemotion: true });
      const html = extractHtml(completion.content);
      if (html && html.length >= 300) {
        return Response.json({ html, model: completion.model }, { headers: charge.headers });
      }
    } catch (error) {
      console.warn("[design] attempt", attempt, "failed:", error instanceof Error ? error.message : "unknown");
    }
  }
  await charge.refund("Zin Design — no usable HTML came back");
  return Response.json({ error: "الموديل قطع الإخراج قبل ما يكمل التصميم — عاود المحاولة بوصف أبسط ولا من بعد شوية." }, { status: 502 });
}
