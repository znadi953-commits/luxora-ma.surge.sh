import { requireAdmin } from "@/auth/guard";
import { loadConfig } from "@/router/config";
import { clearCooldowns, defaultModel, providerUsage, routeChatComplete, warmModels } from "@/router/engine";
import { getProvider } from "@/router/providers";

/* One tiny completion against one provider, for the dashboard's Test button. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = (await request.json().catch(() => ({}))) as { provider?: string; model?: string };
  const provider = body.provider ? getProvider(body.provider) : undefined;
  if (!provider) return Response.json({ ok: false, error: "Unknown provider" }, { status: 404 });
  const config = await loadConfig();
  await warmModels(config, [provider.id], 8_000);
  const model = body.model?.trim() || defaultModel(config, provider.id);
  clearCooldowns(provider.id);
  const started = Date.now();
  let result: Record<string, unknown>;
  try {
    const answer = await routeChatComplete(
      `${provider.id}/${model}`,
      [{ role: "user", content: "Reply with one short friendly sentence in Moroccan Darija (Latin letters) saying the connection works." }],
      // room for "thinking" models, which reason before the one sentence
      { maxTokens: 2000, strict: true },
    );
    result = {
      ok: true,
      model: answer.model,
      ...(answer.swappedFrom ? { swappedFrom: answer.swappedFrom } : {}),
      ms: Date.now() - started,
      text: answer.content.slice(0, 300),
    };
  } catch (error) {
    result = { ok: false, model, ms: Date.now() - started, error: error instanceof Error ? error.message : String(error) };
  }
  const usage = await providerUsage(config, provider.id);
  return Response.json(usage ? { ...result, usage } : result);
}
