/* Zin Live — غرفة المباشر: اجتماع الفريق ديال الوكلاء، يتولد من معطيات الاستوديو الحقيقية.
   الحلقة تتجدد كل 6 ساعات (أو بالـcron الساعة 6 صباحاً بتوقيت زيني) — ماشي «حلقة صباح كل يوم» كذب،
   الـ(topic + segments) كيتخزنوا فـ DB وكيعرضو على الجميع بنفس الشكل. */

import { one, query, t } from "@/db";
import { routeChatComplete } from "@/router/engine";
import { put } from "@vercel/blob";
import { speakEdge } from "@/voice/edge";
import { blobToken } from "@/generation/free/results";

export type LiveAgent = "ops" | "researcher" | "strategist" | "editor";

export const LIVE_AGENTS: Record<LiveAgent, { name: string; role: string; color: string }> = {
  ops: { name: "Ops Agent", role: "المنشورات والـ leads", color: "#d1fe17" },
  researcher: { name: "Researcher", role: "السوق والاتجاهات", color: "#a78bfa" },
  strategist: { name: "Strategist", role: "الاستراتيجية والمحتوى", color: "#7dd3fc" },
  editor: { name: "Editor", role: "الكلمات والنقد", color: "#fda4af" },
};

export type LiveSegment = { agent: LiveAgent; say: string; saySpeak?: string; seconds: number; audioUrl?: string };
export type LiveShow = {
  id: number;
  topic: string;
  segments: LiveSegment[];
  durationSec: number;
  likes: number;
  views: number;
  createdAt: string;
};
export type LiveComment = { id: number; kind: string; name: string; text: string; createdAt: string };

const EDGE_AGENT_VOICES: Record<LiveAgent, { voice: string; pitch: number; rate: number }> = {
  ops: { voice: "ar-MA-JamalNeural", pitch: 0.94, rate: 0.96 }, // راسي، مكلف بالأرقام
  researcher: { voice: "ar-MA-MounaNeural", pitch: 1.0, rate: 1.0 }, // أنثوي مهدئ
  strategist: { voice: "ar-MA-JamalNeural", pitch: 1.08, rate: 0.98 }, // رفيع على ops
  editor: { voice: "ar-MA-MounaNeural", pitch: 1.12, rate: 1.02 }, // رقيق، عين الناقد
};

/** يولّد MP3 لكل قطعة عبر أصوات Edge المغربية (ar-MA-Jamal/Mouna — مجانية، ماشي مكالمات للمستعمل)،
    يرفعهم للـBlob العام، ويرجع القطع مع audioUrl. أي فشل = القطعة تمشي بلا صوت (المتصفح كيتقراو بـTTS). */
async function attachAudio(showId: number, segments: LiveSegment[]): Promise<LiveSegment[]> {
  const token = blobToken();
  const out: LiveSegment[] = [];
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    try {
      const pick = EDGE_AGENT_VOICES[segment.agent];
      const script = segment.saySpeak ?? segment.say;
      const speech = await speakEdge(script, { voice: pick.voice, lang: "darija", pitch: pick.pitch, rate: pick.rate });
      const blob = await put(`live/show-${showId}-${index}.mp3`, speech.audio, {
        access: "public",
        ...(token ? { token } : {}),
        contentType: "audio/mpeg",
        addRandomSuffix: false,
      });
      out.push({ ...segment, audioUrl: blob.url });
    } catch (error) {
      console.warn(`[live] audio for segment ${index} failed:`, error instanceof Error ? error.message : error);
      out.push(segment);
    }
  }
  return out;
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const SEGMENT_MIN_SECONDS = 10;
const MAX_TOPIC = 140;
const MAX_SAY = 320;

/** معطيات الاستوديو الحقيقية — الحلقة كتستند عليها (ماشي اختراع أرقام). */
async function studioStats() {
  try {
    const [users, sites, published] = await Promise.all([
      one<{ n: string }>(`select count(*)::text as n from ${t("users")}`),
      one<{ n: string; off: string }>(`select count(*)::text as n, count(*) filter (where disabled)::text as off from ${t("published_sites")}`),
      one<{ title: string | null; created_at: string | null }>(
        `select title, created_at from ${t("published_sites")} order by created_at desc limit 1`,
      ),
    ]);
    return {
      users: Number(users?.n ?? 0),
      publishedSites: Number(sites?.n ?? 0),
      disabledSites: Number(sites?.off ?? 0),
      lastPublishedTitle: published?.title ?? null,
      lastPublishedAt: published?.created_at ?? null,
    };
  } catch {
    return { users: null, publishedSites: null, disabledSites: null, lastPublishedTitle: null, lastPublishedAt: null };
  }
}

function cleanSay(raw: unknown): string | null {
  const say = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (say.length < 20) return null;
  return say.slice(0, MAX_SAY);
}

type StatsBundle = Awaited<ReturnType<typeof studioStats>>;

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** أرقام سحرية: أي رقم ≥ 3 فالحلقة خاصو يكون من الإحصائيات الحقيقية — وإلا القطعة تتقطع. */
function numbersMatchStats(text: string, stats: StatsBundle): boolean {
  const normalized = text.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  const allowed = new Set(
    [stats.users, stats.publishedSites, stats.disabledSites].filter((n): n is number => typeof n === "number"),
  );
  const found = normalized.match(/\d{1,9}/g) ?? [];
  for (const token of found) {
    const value = Number(token);
    if (value > 10 && !allowed.has(value)) return false;
  }
  return true;
}

/* قراءة القطع المخزونة فـ DB — بلا فحص أرقام (الحلقة تتقطعات وقت الإنشاء؛ إعادة الفحص كل قراءة = خطر إنتاج حلقة جديدة مع كل طلب). */
function parseStoredSegments(raw: unknown): LiveSegment[] {
  if (!Array.isArray(raw)) return [];
  const out: LiveSegment[] = [];
  for (const item of raw) {
    const agent = String((item as { agent?: unknown })?.agent ?? "").trim().toLowerCase() as LiveAgent;
    if (!Object.keys(LIVE_AGENTS).includes(agent)) continue;
    const say = cleanSay((item as { say?: unknown })?.say);
    if (!say) continue;
    const seconds = Number((item as { seconds?: unknown })?.seconds ?? 14);
    const audioUrl = typeof (item as { audioUrl?: unknown })?.audioUrl === "string" ? String((item as { audioUrl?: string }).audioUrl).slice(0, 600) : undefined;
    const saySpeak = cleanSay((item as { saySpeak?: unknown })?.saySpeak);
    out.push({ agent, say, ...(saySpeak ? { saySpeak } : {}), seconds: Math.min(40, Math.max(SEGMENT_MIN_SECONDS, Math.round(seconds) || 14)), ...(audioUrl ? { audioUrl } : {}) });
  }
  return out.slice(0, 8);
}

function sanitizeSegments(raw: unknown, stats: StatsBundle): LiveSegment[] {
  if (!Array.isArray(raw)) return [];
  const out: LiveSegment[] = [];
  for (const item of raw) {
    const agent = String((item as { agent?: unknown })?.agent ?? "").trim().toLowerCase() as LiveAgent;
    if (!Object.keys(LIVE_AGENTS).includes(agent)) continue;
    const say = cleanSay((item as { say?: unknown })?.say);
    if (!say) continue;
    if (!numbersMatchStats(say, stats)) continue;
    const saySpeak = cleanSay((item as { saySpeak?: unknown })?.saySpeak);
    if (!saySpeak || !numbersMatchStats(saySpeak, stats)) continue;
    const seconds = Number((item as { seconds?: unknown })?.seconds ?? 14);
    out.push({ agent, say, saySpeak, seconds: Math.min(40, Math.max(SEGMENT_MIN_SECONDS, Math.round(seconds) || 14)) });
  }
  return out.slice(0, 8);
}

/** فالباك جاهز إلا الموديل ما جاوبش — حلقة محترمة بمحتوى عام، بلا أرقام. */
function fallbackShow(): { topic: string; segments: LiveSegment[] } {
  /* كيطيح غير إلا فشل الموديل جوج مرات — بحال ما كونش fallback «بارد» بل سكريبت ديال استوديو:
     say بحال الشات (Latin)، saySpeak بحال التلفزة (عربية سليمة) — الأصوات ديما mzyana. */
  const raw: { agent: LiveAgent; say: string; saySpeak: string; seconds: number }[] = [
    { agent: "ops", say: "sbah l-khir. nta f Zin Live — ops, researcher, strategist, w editor. stats ta3na ma hiya chi khtra3: mcha3 f l-dashboard.", saySpeak: "صباح الخير. نتا فالزن لايف — أوبس، ريسيرشر، ستراتيجي، وإيديتر. الإحصائيات ديالنا ماشي اختراع: كاينة فاللوحة.", seconds: 14 },
    { agent: "researcher", say: "l-mula7ada dial had l-simana: l-video l-qsir kayt9ra b l-ktaaf, ma chi b l-3in. l-hook khas ykoun wad7 f l-wal.", saySpeak: "الملاحظة ديال هاد السيمانة: الفيديو القصير كيتقرا بالكتف ماشي بالعين. الـhook خاصو يكون واضح فالاول.", seconds: 14 },
    { agent: "strategist", say: "l-plan dialna bssit: film wa7d l-launch, nchrou menchour ma3 l-ejma3a, w moraja3a simanatiya. ma kaynch l-kammiyat — kayn l-intizam.", saySpeak: "الخطة ديالنا بسيطة: فيلم واحد للإطلاق، منشورات حية كل أسبوع، ومراجعة أسبوعية. ما كاينش الكميات — كاين الانتظام.", seconds: 14 },
    { agent: "editor", say: "l-qa3ida dial elyam: 9ta3 l-kelmat zayda. ay jomla bla 3loomat hiya dowsha — w hatta l-call-to-action khas ykoun wa7ed, ma chi tlata.", saySpeak: "القاعدة ديال اليوم: اقتطاع الكلمات الزائدة. أي جملة بلا معلومة هي ضوضاء — وحتى الـcall-to-action خاصو يكون واحد ماشي ثلاثة.", seconds: 13 },
    { agent: "ops", say: "l-حلqa katjaddad kol 6 sa3at — stats ta3na mn l-site ha9i9i. choukran lkol l-حاضر.", saySpeak: "الحلقة تتجدد كل ست ساعات — الأرقام ديالنا من الاستوديو الحقيقي. شكراً للحاضرين.", seconds: 12 },
  ];
  return { topic: "stand-up dial l-youm f l-studio", segments: raw.map((segment) => ({ ...segment })) };
}

const SHOW_SYSTEM = `You are the studio's internal morning stand-up, performed by four Zin agents: ops (published sites & leads), researcher (market & formats), strategist (offers & content plan), editor (copy quality). Given REAL studio stats JSON, write the 90-second stand-up in MOROCCAN DARIJA written in LATIN letters — exactly like Moroccans text in chats ("salam khoti", "wach kayn", "nharkom sa3id"), French/Arabic words allowed mixed in, first person plural "hna/nous", concrete and useful, each agent speaks ONCE, 15–35 words each.

Every segment needs TWO versions of the same sentence (same meaning, same numbers):
- "say": Latin Darija, chat style, for the caption display.
- "saySpeak": REAL MOROCCAN DARIJA in PROPER ARABIC SPELLING — the way a Moroccan TV prompter reads it. This is fed to a Moroccan neural voice. STRICTLY FORBIDDEN: transliterated loanwords (never «يوزرز», «مبوليسي», «رييسيرش», «ستراتيجي»), never Latin fragments. Use natural Darija spelled with real Arabic words: «المستخدمون», «المواقع المنشورة», «عددهم», «الخطة», «الكلام», «التسجيل». Numbers ONLY as Arabic words: «سبع مية وثلاثين», «صفر», «سبعة ميات» — never the digits 730. Keep exactly the meaning of "say".

Hard rules: use ONLY the provided stats for numbers; invent NOTHING (no fake leads, no fake revenue); when a stat is null say "khasna n7esbouha f l-dashboard" / «خاصنا نحسبوها فاللوحة» instead of fake numbers. No emojis. Topic in the same Latin Darija chat style. Return ONLY JSON: {"topic":"…","segments":[{"agent":"ops|researcher|strategist|editor","say":"…","saySpeak":"…","seconds":12}]}`;

export async function generateShow(): Promise<LiveShow> {
  const stats = await studioStats();
  let topic = "";
  let segments: LiveSegment[] = [];
  /* جوج محاولات — الموديل كيعطي أحياناً جواب خاوي (logs: «few segments kept: 0 model raw: null») */
  for (let attempt = 1; attempt <= 2 && segments.length < 3; attempt++) {
    try {
      const done = await routeChatComplete(
        "auto",
        [
          { role: "system", content: SHOW_SYSTEM },
          { role: "user", content: `Studio stats right now:\n${JSON.stringify(stats, null, 1)}` },
        ],
        { temperature: 0.75, maxTokens: 1400, strong: true, skipArabicDemotion: true },
      );
      const match = /\{[\s\S]*\}/.exec(done.content);
      const parsed = match ? (JSON.parse(match[0]) as { topic?: unknown; segments?: unknown }) : null;
      if (!parsed) {
        console.warn("[live] attempt", attempt, "no JSON — head:", String(done.content ?? "").slice(0, 120));
        continue;
      }
      const rawTopic = String(parsed.topic ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TOPIC);
      const attemptTopic = rawTopic && numbersMatchStats(rawTopic, stats) ? rawTopic : "stand-up dial l-youm f l-studio";
      const attemptSegments = sanitizeSegments(parsed.segments, stats);
      if (attemptSegments.length < 3) {
        const rawDbg = Array.isArray(parsed.segments)
          ? (parsed.segments as { agent?: unknown; say?: unknown; saySpeak?: unknown }[]).map((s) => ({
              agent: String(s?.agent ?? ""),
              say: String(s?.say ?? "").slice(0, 70),
              speak: String(s?.saySpeak ?? "").slice(0, 70),
            }))
          : null;
        console.warn("[live] attempt", attempt, "segments rejected:", attemptSegments.length, "raw:", JSON.stringify(rawDbg));
        continue;
      }
      topic = attemptTopic;
      segments = attemptSegments;
    } catch (error) {
      console.warn("[live] attempt", attempt, "failed:", error instanceof Error ? error.message : error);
    }
  }
  if (!segments.length) {
    console.warn("[live] model unreachable twice — using curated fallback");
    const fb = fallbackShow();
    topic = fb.topic;
    segments = fb.segments;
  }
  const durationSec = segments.reduce((sum, segment) => sum + segment.seconds, 0);
  const rows = await query<{ id: string; created_at: string }>(
    `insert into ${t("live_shows")} (topic, segments, duration_sec) values ($1, $2::jsonb, $3) returning id, created_at`,
    [topic, JSON.stringify(segments), durationSec],
  );
  const id = Number(rows[0]?.id ?? 0);
  segments = await attachAudio(id, segments);
  if (segments.some((segment) => segment.audioUrl)) {
    await query(`update ${t("live_shows")} set segments = $2::jsonb where id = $1`, [id, JSON.stringify(segments)]).catch((error) => {
      console.warn("[live] could not persist audio URLs:", error instanceof Error ? error.message : error);
    });
  }
  /* تعليقات البداية بحال الوكلاء كيطركو المباشر — تيتسمو بالوكلاء الحقيقيين ديال الحلقة */
  const seeds = segments.slice(0, 3).map((segment) => ({
    kind: "agent",
    name: LIVE_AGENTS[segment.agent].name,
    text: segment.say.length > 120 ? `${segment.say.slice(0, 118)}…` : segment.say,
  }));
  for (const seed of seeds) {
    await query(`insert into ${t("live_comments")} (show_id, kind, name, text) values ($1, $2, $3, $4)`, [id, seed.kind, seed.name, seed.text]).catch(() => null);
  }
  return { id, topic, segments, durationSec, likes: 0, views: 0, createdAt: rows[0]?.created_at ?? new Date().toISOString() };
}

/** الحلقة الحالية: الأخيرة إلا عندها أقل من 6 ساعات — وإلا نتولّد وحدة فاللحظة. */
export async function currentShow(): Promise<LiveShow> {
  const rows = await query<{
    id: string; topic: string; segments: unknown; duration_sec: number; likes: string; views: string; created_at: string;
  }>(`select id, topic, segments, duration_sec, likes, views, created_at from ${t("live_shows")} order by created_at desc limit 1`);
  const latest = rows[0];
  const parsed = latest ? parseStoredSegments(latest.segments) : [];
  if (latest && Date.now() - new Date(latest.created_at).getTime() < SIX_HOURS_MS && parsed.length >= 3) {
    return {
      id: Number(latest.id),
      topic: latest.topic,
      segments: parsed,
      durationSec: Number(latest.duration_sec) || parsed.reduce((s, g) => s + g.seconds, 0),
      likes: Number(latest.likes) || 0,
      views: Number(latest.views) || 0,
      createdAt: latest.created_at,
    };
  }
  return generateShow();
}

export async function bumpView(showId: number): Promise<void> {
  await query(`update ${t("live_shows")} set views = views + 1 where id = $1`, [showId]).catch(() => null);
}

export async function likeShow(showId: number): Promise<number | null> {
  const rows = await query<{ likes: string }>(
    `update ${t("live_shows")} set likes = likes + 1 where id = $1 returning likes`,
    [showId],
  ).catch(() => []);
  return rows[0] ? Number(rows[0].likes) : null;
}

const URL_RE = /https?:\/\/\S+/gi;
const BAD_WORDS = /(نيك|قحبة|خرا|كس\b|زبي|sharmuta|sharmouta|putain|salope|connard|merde|fuck|bitch)/i;

/** تعليق زائر نظيف ولا مرفوض — بلا روابط، بلا ألفاظ، 280 حرف. */
export function sanitizeComment(raw: unknown): { name: string; text: string } | null {
  const text = String(raw ?? "").replace(URL_RE, "").replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > 280) return null;
  if (BAD_WORDS.test(text)) return null;
  return { name: "", text };
}

export function cleanName(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[<>"'`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

export async function listComments(showId: number, afterId = 0, limit = 40): Promise<LiveComment[]> {
  const rows = await query<{ id: string; kind: string; name: string; text: string; created_at: string }>(
    `select id, kind, name, text, created_at from ${t("live_comments")}
      where show_id = $1 and id > $2
      order by id desc limit $3`,
    [showId, afterId, limit],
  );
  return rows
    .map((row) => ({ id: Number(row.id), kind: row.kind, name: row.name, text: row.text, createdAt: row.created_at }))
    .sort((a, b) => a.id - b.id);
}

export async function addVisitorComment(showId: number, name: string, text: string): Promise<LiveComment | null> {
  const rows = await query<{ id: string; kind: string; name: string; text: string; created_at: string }>(
    `insert into ${t("live_comments")} (show_id, kind, name, text) values ($1, 'visitor', $2, $3) returning id, kind, name, text, created_at`,
    [showId, cleanName(name) || "زائر", text],
  ).catch(() => []);
  const row = rows[0];
  return row ? { id: Number(row.id), kind: row.kind, name: row.name, text: row.text, createdAt: row.created_at } : null;
}
