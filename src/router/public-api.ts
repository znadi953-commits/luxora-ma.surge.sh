import { apiKeyMatches, loadConfig, type RouterConfig } from "./config";

/* Shared bits of the OpenAI-compatible endpoint (/api/v1/*): API-key auth,
   CORS for browser tools, and OpenAI-shaped errors. */

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, x-api-key, openai-organization, openai-project",
  "Access-Control-Max-Age": "86400",
};

export function openAiError(status: number, message: string, type = "invalid_request_error") {
  return Response.json({ error: { message, type, code: status } }, { status, headers: CORS_HEADERS });
}

export async function authorize(request: Request): Promise<{ config: RouterConfig } | { response: Response }> {
  const config = await loadConfig();
  if (!config.apiKeys.length) {
    return { response: openAiError(401, "No API key exists yet. Create one in the AI Router dashboard (/router).", "authentication_error") };
  }
  const header = request.headers.get("authorization") ?? "";
  const presented = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : request.headers.get("x-api-key")?.trim() ?? "";
  if (!apiKeyMatches(config, presented)) {
    /* A key created on another server instance may not be in this one's cache yet. */
    const fresh = await loadConfig(true);
    if (!apiKeyMatches(fresh, presented)) return { response: openAiError(401, "Invalid API key.", "authentication_error") };
    return { config: fresh };
  }
  return { config };
}

export function preflight() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
