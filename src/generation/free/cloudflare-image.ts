import https from "node:https";

/* Free pictures from Cloudflare Workers AI — FLUX.1 [schnell], nothing written on the output.
 *
 * Workers AI has a free daily allowance on every account (10,000 "neurons"), and the models are
 * paid for out of it, so a picture here costs the owner nothing and needs no GPU of ours. The two
 * values it needs are free to get: CLOUDFLARE_ACCOUNT_ID and an API token with the Workers AI
 * permission. Without them the module reports itself unconfigured and the chain moves on.
 *
 * @cf/black-forest-labs/flux-1-schnell answers JSON with the picture as base64 — one call, no
 * polling, no queue, nothing to clean up. Server-only module. */

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? "";
const TOKEN = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? "";
const MODEL = process.env.CLOUDFLARE_IMAGE_MODEL?.trim() || "@cf/black-forest-labs/flux-1-schnell";
const TIMEOUT_MS = 120_000;

export type CloudflareImageError = { reason: "no-key" | "quota" | "busy" | "refused"; message: string };

export function cloudflareImageConfigured(): boolean {
  return ACCOUNT !== "" && TOKEN !== "";
}

function fail(reason: CloudflareImageError["reason"], message: string): CloudflareImageError {
  return { reason, message };
}

function post(url: string, body: unknown, headers: Record<string, string>, timeoutMs: number): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify(body));
    const request = https.request(
      url,
      { method: "POST", headers: { "content-type": "application/json", "content-length": String(payload.length), ...headers } },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => resolve({ status: response.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    request.setTimeout(timeoutMs, () => request.destroy(new Error("the free Cloudflare image model did not answer in time")));
    request.on("error", reject);
    request.end(payload);
  });
}

/** sizes Workers AI accepts: 256/512/768/1024 on each side, in steps of 64 */
function fit(value: number, fallback: number): number {
  const clamped = Math.min(1024, Math.max(256, Math.round(value / 64) * 64));
  return Number.isFinite(clamped) ? clamped : fallback;
}

export async function generateCloudflareImageNow(input: {
  prompt: string;
  width: number;
  height: number;
}): Promise<{ bytes: Buffer; contentType: string; ext: string; model: string }> {
  if (!cloudflareImageConfigured()) throw fail("no-key", "Cloudflare Workers AI is not set up on this server");
  const prompt = input.prompt.trim().slice(0, 1500);
  if (!prompt) throw fail("refused", "empty prompt");

  const answer = await post(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${MODEL}`,
    { prompt, steps: 4, width: fit(input.width, 1024), height: fit(input.height, 1024) },
    { authorization: `Bearer ${TOKEN}` },
    TIMEOUT_MS,
  );

  let parsed: { result?: { image?: string }; success?: boolean; errors?: { message?: string }[] } = {};
  try {
    parsed = JSON.parse(answer.text) as typeof parsed;
  } catch {
    throw fail("refused", `Cloudflare answered ${answer.status}: ${answer.text.slice(0, 160)}`);
  }
  const said = parsed.errors?.[0]?.message ?? answer.text.slice(0, 160);
  if (answer.status === 429) throw fail("quota", `the free Cloudflare allowance is spent for today (${said})`);
  if (answer.status >= 500) throw fail("busy", `Cloudflare is busy (${said})`);
  if (answer.status !== 200 || !parsed.result?.image) {
    /* the free allowance running out arrives as a 400 with those words in it */
    if (/neuron|daily|quota|allowance/i.test(said)) throw fail("quota", `the free Cloudflare allowance is spent for today (${said})`);
    throw fail("refused", `Cloudflare answered ${answer.status}: ${said}`);
  }

  const bytes = Buffer.from(parsed.result.image, "base64");
  if (bytes.length < 1024) throw fail("refused", "Cloudflare returned no picture data");
  return { bytes, contentType: "image/jpeg", ext: "jpg", model: MODEL };
}
