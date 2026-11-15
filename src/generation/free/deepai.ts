/* DeepAI — the second key the owner handed over (T110), and what it actually answered.
 *
 * The key has the shape of a DeepAI key (a UUID) and DeepAI *recognises* it: the reply is not
 * "invalid api key", it is
 *
 *     402  {"status": "APIs are only available for Pro members in good standing
 *                  - please check your Dashboard: https://deepai.org/dashboard"}
 *
 * so the credential is real and the account is not on the Pro plan. Every API on the suite answers
 * that — text2img, colorizer, and the upscaler was not even found by name. There is therefore
 * nothing here that can draw a picture today, and pretending otherwise would put a dead step in
 * front of a working one.
 *
 * What this module does instead:
 *
 *   1. keeps the key where it belongs (the environment), so the day the account is upgraded nothing
 *      changes in the code;
 *   2. probes once and remembers the answer for the process, like every other budget-bound provider
 *      on this site, so a 402 costs one request and not one per picture;
 *   3. is opt-in only (`DEEPAI_PRO=1`), because a step that is known to fail must not sit in the
 *      chain by default — the chain's job is to reach a picture, not to log refusals.
 *
 * Server-only: it holds a key.
 */

const TEXT2IMG = "https://api.deepai.org/api/text2img";

export type DeepAIStatus = { configured: boolean; enabled: boolean; up: boolean; why: string };

let probedAt = 0;
let probedWhy = "";
let probedUp = false;

export function deepaiKey(): string {
  return (process.env.DEEPAI_API_KEY ?? "").trim();
}

/** A step in the chain only when the account was said to be Pro — see the header. */
export function deepaiEnabled(): boolean {
  return Boolean(deepaiKey()) && process.env.DEEPAI_PRO === "1";
}

export function deepaiStatus(): DeepAIStatus {
  const configured = Boolean(deepaiKey());
  return {
    configured,
    enabled: deepaiEnabled(),
    up: configured && probedUp,
    why: configured ? probedWhy || "pas encore testé" : "DEEPAI_API_KEY absente",
  };
}

export function deepaiReset(): void {
  probedAt = 0;
  probedWhy = "";
  probedUp = false;
}

export class DeepAIError extends Error {
  readonly reason: "plan" | "network" | "refused";
  constructor(reason: "plan" | "network" | "refused", message: string) {
    super(message);
    this.name = "DeepAIError";
    this.reason = reason;
  }
}

/** One probe, remembered. Cheapest real call: a tiny image request. */
export async function deepaiProbe(): Promise<DeepAIStatus> {
  const key = deepaiKey();
  if (!key) return deepaiStatus();
  if (probedAt && Date.now() - probedAt < 30 * 60_000) return deepaiStatus();
  probedAt = Date.now();
  try {
    const response = await fetch(TEXT2IMG, {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ text: "a single grey dot" }).toString(),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await response.text().catch(() => "")).slice(0, 300);
    probedUp = response.ok;
    probedWhy = response.ok ? "la clé fonctionne" : `DeepAI ${response.status}: ${body}`;
  } catch (error) {
    probedUp = false;
    probedWhy = error instanceof Error ? error.message : String(error);
  }
  return deepaiStatus();
}

/** A picture, when the plan allows it. The shape matches openai-image.ts on purpose. */
export async function generateDeepAIImageNow(input: { prompt: string }): Promise<{ bytes: Buffer; contentType: string; ext: string }> {
  const key = deepaiKey();
  if (!key) throw new DeepAIError("network", "DEEPAI_API_KEY ma kaynch");
  const response = await fetch(TEXT2IMG, {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ text: input.prompt.slice(0, 1000) }).toString(),
    signal: AbortSignal.timeout(120_000),
  });
  const data = (await response.json().catch(() => null)) as { output_url?: string; status?: string } | null;
  if (!response.ok || !data?.output_url) {
    const why = `DeepAI ${response.status}: ${data?.status ?? (await response.text().catch(() => "")).slice(0, 200)}`;
    if (response.status === 402 || response.status === 403) {
      probedUp = false;
      probedWhy = why;
      throw new DeepAIError("plan", why);
    }
    throw new DeepAIError("network", why);
  }
  const image = await fetch(data.output_url, { signal: AbortSignal.timeout(60_000) });
  if (!image.ok) throw new DeepAIError("network", `DeepAI image ${image.status}`);
  return { bytes: Buffer.from(await image.arrayBuffer()), contentType: image.headers.get("content-type") || "image/jpeg", ext: "jpg" };
}
