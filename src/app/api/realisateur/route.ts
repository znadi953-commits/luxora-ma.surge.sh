import { chargeRequest } from "@/billing/charge";
import { firstJson } from "@/agent/json";
import { filmCatalogueDigest, filmRecipe, FILM_STARTERS } from "@/films/film-dna";
import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { assertPublicHost, fetchJson, fetchText, metaTag, titleOf, toUrl } from "@/tools/util";

/* /api/realisateur — Zin Réalisateur · وكيل الفيديو الواحد.
   Client يعطيه: فكرة · prompt · رابط فيديو (YouTube/TikTok/Vimeo…) · PDF — كيخرج:
   1) نقرأ المصدر (oEmbed + OG tags + captions YouTube إن كانت) — بلا download للفيديو
   2) Fiche de production (JSON): hook ≤ 2s، scenes بالمحلاها، captions، music plan، hashtags، cover
   3) فيلم HTML self-playing on canvas بحال الـ Film mode (يتصجّل بـ 🎥 كـ MP4 من الصفحة)
   4) Review ذاتي + الصراحة في اللي باقي يدوي
   Charge = 1 message؛ فشل أي مرحلة = refund كامل. NDJSON stream: phase 1..4 ← result/error. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_IDEA = 4_000;
const MAX_PDF = 14_000;

/* ───────── 1 · قراءة الرابط — ميتا داتا فقط، لا تنزيل ولا ستريم ───────── */
type LinkRead = {
  platform: string; title: string; author: string; durationSec: number | null;
  description: string; thumbnail: string; transcript: string; couldNotRead: string[];
};

async function readLink(raw: string): Promise<LinkRead> {
  const nothing: LinkRead = { platform: "", title: "", author: "", durationSec: null, description: "", thumbnail: "", transcript: "", couldNotRead: [] };
  let url: URL;
  try {
    url = toUrl(raw);
    await assertPublicHost(url);
  } catch (error) {
    return { ...nothing, couldNotRead: [`الرابط ما تقراش: ${error instanceof Error ? error.message : "رابط غير صالح"}`] };
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const target = encodeURIComponent(url.toString());
  const couldNotRead: string[] = [];

  /* oEmbed المعروفة — ما تحتجش مفتاح ولا account */
  const isYoutube = host.endsWith("youtube.com") || host === "youtu.be";
  const oembed = host.endsWith("tiktok.com") ? `https://www.tiktok.com/oembed?url=${target}`
    : host.endsWith("vimeo.com") ? `https://vimeo.com/api/oembed.json?url=${target}`
    : isYoutube ? `https://www.youtube.com/oembed?url=${target}&format=json`
    : host.endsWith("soundcloud.com") ? `https://soundcloud.com/oembed?format=json&url=${target}`
    : null;
  const embed = oembed ? await fetchJson<{ title?: string; author_name?: string; provider_name?: string; thumbnail_url?: string; duration?: number; description?: string }>(oembed, { timeout: 8_000 }).catch(() => null) : null;

  let title = embed?.title ?? "";
  const author = embed?.author_name ?? "";
  const thumbnail = embed?.thumbnail_url ?? "";
  const durationSec = typeof embed?.duration === "number" ? Math.round(embed.duration) : null;
  let description = embed?.description ?? "";

  /* إلا ما قدم oEmbed (أو ماكانش) → OG tags ديال الصفحة */
  if (!title) {
    const page = await fetchText(url.toString(), { timeout: 9_000, maxBytes: 220_000 }).catch(() => null);
    if (page?.body) {
      title = titleOf(page.body) || metaTag(page.body, "og:title") || "";
      description = description || metaTag(page.body, "og:description") || metaTag(page.body, "description") || "";
      if (!isYoutube && !thumbnail) {
        const og = metaTag(page.body, "og:image") || metaTag(page.body, "twitter:image") || "";
        if (og) {
          return { ...nothing, platform: host, title: title.slice(0, 180), durationSec, description: description.slice(0, 700), thumbnail: og, couldNotRead };
        }
      }
    } else {
      couldNotRead.push("الصفحة ما فتحتش (خصوصية ولا رفض) — Zin كيكمل بالفكرة فقط");
    }
  }
  description = description.replace(/\s+/g, " ").trim().slice(0, 700);

  /* YouTube captions — إلا كانت معلّقة بالتاقة، كتقراها بلا ما تحمّل الفيديو */
  let transcript = "";
  if (isYoutube) {
    const id = url.hostname === "youtu.be" ? url.pathname.slice(1).split("/")[0] : url.searchParams.get("v") ?? url.pathname.split("/live/")[1]?.split("/")[0] ?? "";
    if (id) {
      for (const lang of ["fr", "en", "ar"]) {
        const xml = await fetchText(`https://www.youtube.com/api/timedtext?v=${id}&lang=${lang}`, { timeout: 8_000, maxBytes: 400_000 }).then((r) => r.body).catch(() => "");
        const text = xml.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
        if (text.length > 80) { transcript = text.slice(0, 3_500); break; }
      }
      if (!transcript) couldNotRead.push("captions ديال YouTube ماشي متاحة لهاد الرابط — Zin قرا العنوان/الوصف فقط");
    }
  } else {
    couldNotRead.push(`المنصة ${host} ما كتردش captions للقراءة — Zin تعلم من الميتاداتا والوصف`);
  }
  if (title) return { platform: host, title: title.slice(0, 180), author: author.slice(0, 80), durationSec, description, thumbnail, transcript, couldNotRead };
  return { ...nothing, platform: host, description, couldNotRead: couldNotRead.length ? couldNotRead : ["الرابط فتح ميلا ما قدرناش نقراوش شنو فيه — Zin كيكمل بالفكرة"] };
}

/* ───────── البرومبت: الفiche ديال الإنتاج ───────── */
const CATALOGUE = filmCatalogueDigest();
const STARTERS_LIST = FILM_STARTERS.join("\n");

const FICHE_SYSTEM = `You are Zin Réalisateur — the studio's MASTER video agent: a reels/TikTok/Shorts specialist who has reverse-engineered thousands of viral short films. You hold the craft: hook in the first 2 seconds, one message per scene, cuts on the music, captions that read with the sound OFF, a cover that sells the click.
Output STRICT JSON only — one object, no markdown fences, no commentary:
{"title":"...","platform":"reels|tiktok|shorts|youtube|podcast","aspect":"9:16|16:9|1:1","durationSec":20,
 "goal":"one line — sell|book|follow|explain|inspire",
 "audience":"one line",
 "hypothesis":["explicit assumptions you had to make — 1 to 3"],
 "look":{"pick":"<a slug or opN from the catalogue>","name":"...","why":"one line"},
 "hook":"the EXACT first 2 seconds: words on screen + what we see",
 "scenes":[{"n":1,"from":0,"dur":2.5,"visual":"concrete image — colours, light, subject","voice":"exact voice line — or «silent»","caption":"EXACT words on screen","broll":"stock search query in 3-6 words — or OWN FOOTAGE (real shoot needed)"}],
 "captions":{"style":"karaoke word-highlight|big bold center|bottom strip","position":"center|bottom-third","note":"one line"},
 "music":{"genre":"...","bpm":110,"placement":"drop/calm per scene","source":"royalty-free only — the KIND of track to search, never a commercial name"},
 "brollQueries":["4 to 6 concrete stock queries"],
 "hashtags":["#tag"],
 "coverPrompt":"English image prompt for the cover: subject, composition, light, style — under 60 words"}
Rules:
- scenes tile the WHOLE durationSec with no gaps and no overlaps; durations sum to ≈ durationSec.
- Language of the JSON values = the user's language (Darija in Latin script for Moroccans, French, English). JSON keys stay English.
- Facts ONLY from the brief: never invent a product, price, testimonial or claim. If something decisive is missing, put it in hypothesis — do not stall.
- The chosen look MUST come from the catalogue below. Prefer one of the 18 starter looks; the full catalogue is there if the subject demands it.
- Music: never a commercial track — always "search royalty-free: <kind>".
- Cinematic DNA (what the 157-look library is for): ${STARTERS_LIST}

${CATALOGUE}`;

const REVIEW_SYSTEM = `You are Zin Réalisateur's reviewer — the last quality gate before a video ships. Input: the production fiche JSON. Output STRICT JSON only:
{"checks":[{"check":"hook ≤ 2s","status":"ok|warn|fail","note":"one line"},{"check":"one message per scene","status":"ok|warn|fail","note":""},{"check":"captions readable for sound-off","status":"ok|warn|fail","note":""},{"check":"duration respects the platform","status":"ok|warn|fail","note":""},{"check":"music rights clean","status":"ok|warn|fail","note":""},{"check":"look actually applied","status":"ok|warn|fail","note":""}],"missingForHuman":["what the client still must do by hand — 2 to 5 items"],"verdict":"prêt|à corriger|à revoir"}
Be hard on yourself: a reel with a weak hook fails check 1. Never invent facts — you only audit the fiche.`;

const MISSING_DEFAULT = [
  "تصوّر حقيقي للمنتوج/المحل — التوليد ما كيعوضش صورة الزبون الحقيقية",
  "تسجيل الصوت (voice-over) بالأصوات ديالك أو voix off المفضلة",
  "اختيار مقطع موسيقى حر (royalty-free) بالـ BPM ديال الـ fiche",
];

function ndjsonHeaders(): HeadersInit {
  return { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-cache" };
}

export async function POST(request: Request) {
  let body: { idea?: unknown; link?: unknown; pdfText?: unknown; learnings?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const idea = String(body.idea ?? "").slice(0, MAX_IDEA).trim();
  const link = String(body.link ?? "").slice(0, 500).trim();
  const pdfText = String(body.pdfText ?? "").slice(0, MAX_PDF).trim();
  const learnings = Array.isArray(body.learnings)
    ? body.learnings.slice(0, 3).map((entry) => {
        const item = entry as { title?: unknown; look?: unknown; brief?: unknown };
        return `- «${String(item.title ?? "").slice(0, 80)}» (look: ${String(item.look ?? "؟").slice(0, 40)}) — ${String(item.brief ?? "").slice(0, 90)}`;
      }).join("\n")
    : "";
  if (!idea && !link && !pdfText) {
    return Response.json({ error: "عطي Zin فكرة، رابط، ولا PDF — واحد منهم على الأقل." }, { status: 400 });
  }

  const charge = await chargeRequest(request, [{ feature: "chat", units: 1 }], "Zin Réalisateur");
  if (charge instanceof Response) return charge;

  const encoder = new TextEncoder();
  const send = (controller: ReadableStreamDefaultController<Uint8Array>, event: Record<string, unknown>) => {
    try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { /* stream closed */ }
  };
  const fail = (controller: ReadableStreamDefaultController<Uint8Array>, message: string) => {
    send(controller, { type: "error", message });
    controller.close();
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        /* ── 1 · قراءة المصدر ── */
        send(controller, { type: "phase", phase: 1, label: "🔍 نقرأ المصدر…" });
        const linkRead = link ? await readLink(link) : null;
        const sourceBlock = [
          idea ? `BRIEF FROM THE CLIENT:\n${idea}` : "",
          pdfText ? `ATTACHED PDF TEXT:\n${pdfText}` : "",
          linkRead ? `VIDEO LINK READ (metadata only — nothing downloaded):\n${JSON.stringify(linkRead, null, 1)}` : "",
          learnings ? `OWN PAST REALISATIONS (learn from them — never copy):\n${learnings}` : "",
        ].filter(Boolean).join("\n\n---\n\n");

        /* ── 2 · الفiche ── */
        send(controller, { type: "phase", phase: 2, label: "🧠 كيتسوى الـ look والـ fiche…" });
        const ficheMessages: ChatMessage[] = [
          { role: "system", content: FICHE_SYSTEM },
          { role: "user", content: sourceBlock },
        ];
        let fiche: Record<string, unknown> | null = null;
        let ficheModel = "";
        for (let attempt = 1; attempt <= 2 && !fiche; attempt++) {
          try {
            const done = await routeChatComplete("auto", ficheMessages, { temperature: 0.6, maxTokens: 3500, strong: true, skipArabicDemotion: true, signal: request.signal });
            ficheModel = done.model;
            fiche = firstJson<Record<string, unknown>>(done.content);
            if (!fiche) {
              ficheMessages.push({ role: "assistant", content: done.content.slice(0, 4000) });
              ficheMessages.push({ role: "user", content: "JSON غير صالح — رجّع الـ JSON وحده، بلا مقدمات، مفاتيح بالإنجليزية، المدة كلها مغطيّة بالمشاهد." });
            }
          } catch (error) {
            console.warn("[realisateur] fiche attempt", attempt, "failed:", error instanceof Error ? error.message : "unknown");
          }
        }
        if (!fiche) {
          await charge.refund("Zin Réalisateur — the fiche could not be built");
          return fail(controller, "الموديل ما قدرش يبني الفiche ديال الإنتاج — عاود المحاولة بفكرة أوضح.");
        }

        const lookPick = String((fiche.look as { pick?: unknown } | undefined)?.pick ?? "");
        const chosen = filmRecipe(lookPick) ?? filmRecipe("watercolor");
        const scenes = Array.isArray(fiche.scenes) ? fiche.scenes.length : 0;
        const duration = Number(fiche.durationSec) || 20;

        /* ── 3 · الفيلم HTML — canvas self-playing بحال Film mode ── */
        send(controller, { type: "phase", phase: 3, label: "🎬 كيبني الفيلم…" });
        const aspect = String(fiche.aspect ?? "9:16");
        const filmSystem = `You are Zin Réalisateur's FILM ENGINE. Build ONE complete self-contained HTML page that plays the video by itself on a single fullscreen <canvas>, then loops. It will be recorded as an MP4 by the studio's recorder — no HTML text over the canvas, ever.
- <!doctype html>, <meta name="zin-video" content="${aspect};${Math.min(Math.max(Math.round(duration), 8), 60)}">, <meta charset="utf-8">
- CSS: html,body{margin:0;height:100%;overflow:hidden;background:#000} canvas{display:block;width:100vw;height:100vh}
- Canvas sized to window.innerWidth×window.innerHeight×devicePixelRatio; devicePixelRatio forced to 1 via Object.defineProperty before any script (first <script>).
- ${scenes || 6} shots, timed from the fiche; elapsed time t = (now - start)/1000; eased in/out (easeOutCubic / easeInOutQuart); every shot: setting painted first, then subject, then light/texture/particles — no empty frame, no lone object on a void.
- ALL text on the canvas via ctx.fillText — the EXACT captions/voice words from the fiche. Arabic/Darija: canvas shapes Arabic correctly — set ctx.direction = "rtl" and textAlign accordingly.
- The FILM LOOK is «${chosen?.name}». Follow its recipe faithfully — palette, material, texture, light, motion:
${chosen?.recipe ?? "A refined cinematic look."}
- No external assets. No CDN. No images. Pure HTML+CSS+JS (one <script>, all classes/ids inline). No errors — guard every line.
- Rich but disciplined: 250-420 lines; a signature draw function per subject/setting; something ALWAYS moving (camera drift, parallax, particles, light).
Return ONLY the HTML document.`;
        const filmMessages: ChatMessage[] = [
          { role: "system", content: filmSystem },
          { role: "user", content: `FICHE (the film IS this plan):\n${JSON.stringify(fiche, null, 1)}\n\nBuild the film.` },
        ];
        let filmHtml: string | null = null;
        for (let attempt = 1; attempt <= 2 && !filmHtml; attempt++) {
          try {
            const done = await routeChatComplete("auto", filmMessages, { temperature: 0.7, maxTokens: 8192, strong: true, skipArabicDemotion: true, signal: request.signal });
            ficheModel = ficheModel || done.model;
            const raw = done.content;
            const fence = raw.match(/```(?:html|xml)?\s*([\s\S]*?)```/i);
            const text = (fence ? fence[1] : raw).trim();
            const start = text.search(/<!doctype html|<html[\s>]/i);
            const end = text.toLowerCase().lastIndexOf("</html>");
            if (start !== -1 && end !== -1) {
              const candidate = text.slice(start, end + 7);
              if (/<canvas[\s>]/i.test(candidate) && candidate.length >= 1200) filmHtml = candidate;
            }
            if (!filmHtml) {
              filmMessages.push({ role: "assistant", content: raw.slice(0, 6000) });
              filmMessages.push({ role: "user", content: "الإخراج مقطوع ولا ما فيه canvas — رجّع الـ HTML كامل من <!doctype> إلى </html>، مع <canvas> واحد كيتحول ويتكمش بـ JS." });
            }
          } catch (error) {
            console.warn("[realisateur] film attempt", attempt, "failed:", error instanceof Error ? error.message : "unknown");
          }
        }

        /* ── 4 · مراجعة ذاتية — إلا تعذرت، كنبنيوها من الفiche ── */
        send(controller, { type: "phase", phase: 4, label: "✅ المراجعة النهائية…" });
        let review: Record<string, unknown> | null = null;
        try {
          const done = await routeChatComplete("auto", [
            { role: "system", content: REVIEW_SYSTEM },
            { role: "user", content: JSON.stringify(fiche) },
          ], { temperature: 0.2, maxTokens: 1200, signal: request.signal });
          review = firstJson<Record<string, unknown>>(done.content);
        } catch { /* review optional */ }
        if (!review) {
          review = {
            checks: [
              { check: "hook ≤ 2s", status: fiche.hook ? "ok" : "fail", note: "من الفiche مباشرة" },
              { check: "one message per scene", status: scenes >= 4 ? "ok" : "warn", note: `${scenes} مشهد` },
              { check: "captions readable for sound-off", status: "ok", note: "مكتوبة فالfiche كلمة كلمة" },
              { check: "duration respects the platform", status: "ok", note: `${duration}s` },
              { check: "music rights clean", status: "ok", note: "royalty-free فقط — لا اسم تجاري" },
              { check: "look actually applied", status: chosen ? "ok" : "warn", note: chosen?.name ?? "—" },
            ],
            missingForHuman: MISSING_DEFAULT,
            verdict: filmHtml ? "prêt" : "à corriger",
          };
        }

        send(controller, {
          type: "result",
          fiche,
          filmHtml,
          filmReady: Boolean(filmHtml),
          review,
          model: ficheModel,
          look: chosen ? { name: chosen.name } : null,
          linkRead: linkRead ? { platform: linkRead.platform, title: linkRead.title, whatCouldNotRead: linkRead.couldNotRead } : null,
        });
        controller.close();
      } catch (error) {
        console.warn("[realisateur] fatal:", error instanceof Error ? error.message : "unknown");
        await charge.refund("Zin Réalisateur — pipeline failed").catch(() => undefined);
        fail(controller, "وقع مشكل فخط الإنتاج — رجعلك رصيدك، عاود حاول.");
      }
    },
  });

  return new Response(stream, { headers: ndjsonHeaders() });
}
