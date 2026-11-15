import { askJson } from "@/agent/json";
import { info, transcript, videoId } from "@/youtube/client";

/* Clone the shape of a video, not its pixels.

   hypit's promise is "one command, a hundred variants of a viral video". What
   actually makes a video work is its skeleton: the first three seconds, the
   order the beats arrive in, the one promise, the loop at the end. That skeleton
   can be read from a transcript — and then rebuilt for your own subject, with a
   shot list this app can actually fill from free footage. No paid video model,
   no reupload, nothing copied: the structure is analysis, the new video is yours. */

export type Beat = { at: number; label: string; what: string; why: string };

export type RemixPlan = {
  video: {
    id: string;
    title: string;
    channel: string;
    views: number | null;
    likes: number | null;
    rating: number | null;
    thumbnail: string;
    url: string;
    language: string;
    words: number;
  };
  read: string;
  beats: Beat[];
  hooks: string[];
  titles: string[];
  shots: { query: string; seconds: number; caption: string }[];
  caption: string;
  hashtags: string[];
  cta: string;
  keep: string[];
  drop: string[];
  warning?: string;
};

type RawPlan = {
  read?: string;
  beats?: { at?: number; label?: string; what?: string; why?: string }[];
  hooks?: string[];
  titles?: string[];
  shots?: { query?: string; seconds?: number; caption?: string }[];
  caption?: string;
  hashtags?: string[];
  cta?: string;
  keep?: string[];
  drop?: string[];
};

const SYSTEM = `You are a short-form video strategist. You get the transcript of a video that worked, and you take it apart.

What you produce is a plan to make a NEW video with the same skeleton for a different subject: the beats in order with their timing, ten first-line hooks, titles, and a shot list that a stock-footage search can actually fill.

Rules:
- Work only from the transcript. Quote its real numbers and moments in "read"; invent nothing about the video.
- Timing: give each beat the second it starts at, from the transcript. Five to nine beats is right for a short video, more only if the video is long.
- Hooks: ten, each a first sentence a person could say out loud in two seconds, each a different angle (question, number, contradiction, confession, warning, promise, comparison, countdown, mistake, myth). No clickbait that the video cannot pay off.
- Shots: six to twelve, each a plain stock-footage search phrase in English (2 to 5 words, concrete nouns and actions — "desert road at dawn", not "a feeling of freedom"), the seconds it should hold, and the caption on screen.
- Write the hooks, titles and captions in the language of the transcript.
- Be honest in "keep" and "drop": what in this video is worth copying (structure, pacing, the promise) and what should not be copied (someone else's footage, voice, jokes, personal stories).
Answer with one JSON object only:
{"read":"3-4 sentences on why this video works","beats":[{"at":0,"label":"","what":"","why":""}],"hooks":[""],"titles":[""],"shots":[{"query":"","seconds":4,"caption":""}],"caption":"","hashtags":[""],"cta":"","keep":[""],"drop":[""]}`;

export async function remixPlan(input: string, subject: string): Promise<RemixPlan | { error: string }> {
  const id = videoId(input);
  if (!id) return { error: "That is not a YouTube link or id." };

  const [meta, text] = await Promise.all([info(input), transcript(input)]);
  if ("error" in meta) return { error: meta.error };
  if ("error" in text) {
    return {
      error: `${text.error}${text.needsKey ? " (Admin → Integrations: the free key is 100 credits, no card.)" : ""}`,
    };
  }

  /* a two-hour podcast is not a plan: keep the shape, cut the filler */
  const body = text.text.length > 11_000 ? `${text.text.slice(0, 8000)}\n…\n${text.text.slice(-2500)}` : text.text;

  const plan = await askJson<RawPlan>(
    [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: [
          `Video: "${meta.title}" by ${meta.author || "unknown"} · ${meta.views?.toLocaleString("en-US") ?? "?"} views · ${meta.likes?.toLocaleString("en-US") ?? "?"} likes${meta.rating ? ` · ${meta.rating}/5` : ""} · transcript language ${text.language}, ${text.words} words.`,
          subject.trim() ? `My subject for the new video: ${subject.trim()}` : "No subject given: keep the shots generic to the theme.",
          "Transcript:",
          body,
        ].join("\n\n"),
      },
    ],
    { temperature: 0.55, maxTokens: 4000 },
  );

  if (!plan) return { error: "The model did not return a plan — try again." };

  const beats: Beat[] = (plan.beats ?? [])
    .filter((beat) => beat.label || beat.what)
    .slice(0, 12)
    .map((beat) => ({
      at: Math.max(0, Math.round(Number(beat.at) || 0)),
      label: String(beat.label ?? "").slice(0, 60),
      what: String(beat.what ?? "").slice(0, 400),
      why: String(beat.why ?? "").slice(0, 300),
    }))
    .sort((a, b) => a.at - b.at);

  const shots = (plan.shots ?? [])
    .filter((shot) => shot.query)
    .slice(0, 12)
    .map((shot) => ({
      query: String(shot.query).slice(0, 60),
      seconds: Math.min(20, Math.max(2, Math.round(Number(shot.seconds) || 4))),
      caption: String(shot.caption ?? "").slice(0, 120),
    }));

  return {
    video: {
      id,
      title: meta.title,
      channel: meta.author,
      views: meta.views,
      likes: meta.likes,
      rating: meta.rating,
      thumbnail: meta.thumbnail,
      url: meta.url,
      language: text.language,
      words: text.words,
    },
    read: String(plan.read ?? "").slice(0, 1200),
    beats,
    hooks: (plan.hooks ?? []).map((hook) => String(hook).slice(0, 220)).slice(0, 10),
    titles: (plan.titles ?? []).map((title) => String(title).slice(0, 120)).slice(0, 8),
    shots,
    caption: String(plan.caption ?? "").slice(0, 1200),
    hashtags: (plan.hashtags ?? []).map((tag) => String(tag).replace(/^#/, "").slice(0, 40)).slice(0, 12),
    cta: String(plan.cta ?? "").slice(0, 200),
    keep: (plan.keep ?? []).map((line) => String(line).slice(0, 220)).slice(0, 8),
    drop: (plan.drop ?? []).map((line) => String(line).slice(0, 220)).slice(0, 8),
    ...(text.words < 60 ? { warning: "That transcript is very short — the plan is read from very little." } : {}),
  };
}
