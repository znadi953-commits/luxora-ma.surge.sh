import { connectedModelCatalog } from "@/router/engine";
import { authorize, CORS_HEADERS, preflight } from "@/router/public-api";

/* OpenAI-compatible model list: "auto" plus provider/model for every connected provider. */

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return preflight();
}

export async function GET(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const catalog = await connectedModelCatalog(auth.config);
  const created = Math.floor(Date.now() / 1000);
  const data = [
    { id: "auto", object: "model", created, owned_by: "router" },
    ...catalog.flatMap((provider) =>
      provider.models.map((model) => ({ id: `${provider.id}/${model}`, object: "model", created, owned_by: provider.id })),
    ),
  ];
  return Response.json({ object: "list", data }, { headers: CORS_HEADERS });
}
