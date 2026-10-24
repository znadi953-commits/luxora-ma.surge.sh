import { loadConfig } from "@/router/config";
import { clearCooldowns, defaultModel, routeChatComplete, warmModels } from "@/router/engine";
import { getProvider } from "@/router/providers";

/* One tiny completion against one provider, for the dashboard's Test button. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { provider?: string; model?: string };
  const provider = body.provider ? getProvider(body.provider) : undefined;
  if (!provider) return Response.json({ ok: false, error: "Unknown provider" }, { status: 404 });
  const config = await loadConfig();
  await warmModels(config, [provider.id], 8_000);
  const model = body.model?.trim() || defaultModel(config, provider.id);
  clearCooldowns(provider.id);
  const started = Date.now();
  try {
    const result = await routeChatComplete(
      `${provider.id}/${model}`,
      [{ role: "user", content: "Reply with one short friendly sentence in Moroccan Darija (Latin letters) saying the connection works." }],
      { maxTokens: 400 },
    );
    return Response.json({ ok: true, model: result.model, ms: Date.now() - started, text: result.content.slice(0, 300) });
  } catch (error) {
    return Response.json({ ok: false, model, ms: Date.now() - started, error: error instanceof Error ? error.message : String(error) });
  }
}
