/* OpenAI's image model as the first step of the picture chain — and a step that knows when to step
 * aside.
 *
 * The owner handed over an OpenAI key (T110) whose model list includes `gpt-image-1`,
 * `gpt-image-1-mini`, `gpt-image-1.5`, `gpt-image-2` and `dall-e-3`. A picture from there is clean
 * (no watermark, no logo), follows an instruction well, and — unlike every other clean provider on
 * this site — costs money per picture instead of a free daily allowance.
 *
 * So the rule is: try it first when a key is present, because a clean picture at the top of the
 * chain is what the page already promised; but one 429 ("credit_balance_exhausted") or one 402
 * disables the step for the rest of the process, so a key with no credit on it costs one request
 * and not one per picture. That is what happened the day it was wired: the key authenticates, its
 * model list is complete, and every paid call answers
 * `429 credit_balance_exhausted — You have no credits remaining`. The step is therefore skipped, the
 * chain continues with Gemini/Cloudflare/FLUX, and `openaiImageStatus()` says exactly why.
 *
 * Server-only: it holds a key.
 */

const BASE = "https://api.openai.com/v1/images/generations";

/** cheapest first: mini draws a clean 1024 square for a fraction of the full model */
const MODELS = ["gpt-image-1-mini", "gpt-image-1"] as const;

export type OpenAIImageStatus = { configured: boolean; up: boolean; why: string };

let disabledUntil = 0;
let disabledWhy = "";

function key(): string {
  return (process.env.OPENAI_API_KEY ?? "").trim();
}

export function openaiImageConfigured(): boolean {
  return Boolean(key());
}

/** For the audit and any page that wants to show the state of this step. */
export function openaiImageStatus(): OpenAIImageStatus {
  if (!key()) return { configured: false, up: false, why: "ma kaynch OPENAI_API_KEY" };
  if (Date.now() < disabledUntil) return { configured: true, up: false, why: disabledWhy };
  return { configured: true, up: true, why: "" };
}

export function openaiImageReset(): void {
  disabledUntil = 0;
  disabledWhy = "";
}

export class OpenAIImageError extends Error {
  readonly reason: "refused" | "budget" | "network" | "no-key";
  constructor(reason: "refused" | "budget" | "network" | "no-key", message: string) {
    super(message);
    this.name = "OpenAIImageError";
    this.reason = reason;
  }
}

function sizeFor(width: number, height: number): string {
  /* the API offers three squares-ish sizes; pick the closest shape rather than upscaling badly */
  const ratio = width / Math.max(1, height);
  if (ratio > 1.2) return "1536x1024";
  if (ratio < 0.83) return "1024x1536";
  return "1024x1024";
}

export async function generateOpenAIImageNow(input: { prompt: string; width: number; height: number }): Promise<{ bytes: Buffer; contentType: string; ext: string }> {
  const token = key();
  if (!token) throw new OpenAIImageError("no-key", "OPENAI_API_KEY ma kaynch");

  let last = "";
  for (const model of MODELS) {
    let response: Response;
    try {
      response = await fetch(BASE, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ model, prompt: input.prompt.slice(0, 3800), n: 1, size: sizeFor(input.width, input.height) }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (error) {
      throw new OpenAIImageError("network", error instanceof Error ? error.message : String(error));
    }

    if (response.ok) {
      const data = (await response.json().catch(() => null)) as { data?: { b64_json?: string; url?: string }[] } | null;
      const first = data?.data?.[0];
      let bytes: Buffer | null = null;
      if (first?.b64_json) bytes = Buffer.from(first.b64_json, "base64");
      else if (first?.url) {
        const image = await fetch(first.url, { signal: AbortSignal.timeout(60_000) });
        if (image.ok) bytes = Buffer.from(await image.arrayBuffer());
      }
      if (bytes && bytes.length > 2_000) return { bytes, contentType: "image/png", ext: "png" };
      last = "the API answered without a picture";
      continue;
    }

    const body = (await response.text().catch(() => "")).slice(0, 300);
    last = `OpenAI ${response.status}: ${body}`;
    if (response.status === 401 || response.status === 402 || response.status === 429) {
      /* the account is out of credit, or the key was revoked: not a reason to ask again in this
         process, and not a reason to hide it either */
      disabledUntil = Date.now() + 30 * 60_000;
      disabledWhy = last;
      throw new OpenAIImageError("budget", last);
    }
    if (response.status === 400 && /safety|policy|moderation/i.test(body)) throw new OpenAIImageError("refused", last);
    /* a model this key cannot use: try the next one, then give up with the provider's words */
  }
  disabledUntil = Date.now() + 10 * 60_000;
  disabledWhy = last || "the picture call failed";
  throw new OpenAIImageError("network", disabledWhy);
}
