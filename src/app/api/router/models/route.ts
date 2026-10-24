import { isConnected, loadConfig } from "@/router/config";
import { autoChain, connectedModelCatalog, coolingInfo, defaultModel, listModels } from "@/router/engine";
import { getProvider } from "@/router/providers";

/* Model lists for the chat picker (every connected provider) and for the
   dashboard (one provider, optionally refreshed). */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const config = await loadConfig();
  const id = url.searchParams.get("provider");
  if (id) {
    const provider = getProvider(id);
    if (!provider) return Response.json({ error: "Unknown provider" }, { status: 404 });
    if (!isConnected(config, provider.id)) return Response.json({ models: provider.fallbackModels ?? provider.preferred, error: "Not connected yet" });
    const result = await listModels(config, provider.id, { fresh: url.searchParams.get("fresh") === "1" });
    return Response.json({ ...result, defaultModel: defaultModel(config, provider.id, result.models) });
  }
  return Response.json({
    auto: autoChain(config).map((entry) => ({ ...entry, cooling: coolingInfo(entry) })),
    providers: await connectedModelCatalog(config),
  });
}
