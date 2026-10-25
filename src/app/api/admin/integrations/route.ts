import { requireAdmin } from "@/auth/guard";
import { readJson } from "@/auth/respond";
import { getIntegrations, maskIntegrations, saveIntegrations } from "@/db/settings";
import { info as youtubeInfo, providerReady, transcript as youtubeTranscript, transcriptKey } from "@/youtube/client";

/* The optional provider keys the agent can use — today only TranscriptAPI (YouTube transcripts,
   search, channel data; free tier 100 credits, no card). Admin-only: the key is sealed in the
   settings table and never leaves the server unmasked.

   POST { transcriptApi: "…" } saves it (an empty string clears it).
   POST { test: "https://www.youtube.com/watch?v=…" } asks the provider for one transcript and reports
   the outcome, so "is this key working?" has an answer instead of a guess. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const keys = await getIntegrations();
  const env = Boolean(process.env.TRANSCRIPT_API_KEY?.trim());
  return Response.json({ integrations: maskIntegrations(keys), transcriptApiFromEnv: env, ready: providerReady(await transcriptKey()) });
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await readJson(request);

  if (typeof body.test === "string" && body.test.trim()) {
    const key = await transcriptKey();
    if (!providerReady(key)) return Response.json({ ok: false, error: "No TranscriptAPI key is saved yet." }, { status: 400 });
    const video = body.test.trim();
    const facts = await youtubeInfo(video).catch(() => null);
    const result = await youtubeTranscript(video);
    if ("error" in result) return Response.json({ ok: false, error: result.error, video: facts && !("error" in facts) ? facts.title : "" }, { status: 502 });
    return Response.json({ ok: true, video: facts && !("error" in facts) ? facts.title : result.title, words: result.words, language: result.language, preview: result.text.slice(0, 200) });
  }

  if (typeof body.transcriptApi === "string") {
    const saved = await saveIntegrations({ transcriptApi: body.transcriptApi });
    return Response.json({ ok: true, integrations: maskIntegrations(saved), ready: providerReady(saved.transcriptApi) });
  }

  return Response.json({ ok: true, integrations: maskIntegrations(await getIntegrations()), ready: providerReady(await transcriptKey()) });
}
