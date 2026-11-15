/* What is left today of the free Hugging Face GPU (ZeroGPU) the HD image, video and voice
   cloning tools share: a free account gets 5 GPU minutes and a few runs a day, and both
   come back 24 hours after the first run of the day. Read from Hugging Face's own quota
   endpoint with the server's token; behind the studio password like every /api route. */

export const dynamic = "force-dynamic";

type Quota = {
  base?: number;
  current?: number;
  resetsAt?: string | null;
  runs?: { used?: number; limit?: number; remaining?: number; resetsAt?: string | null };
};

const cache = ((globalThis as typeof globalThis & { __ohfGpuQuota?: { at: number; body: unknown } }).__ohfGpuQuota ??= {
  at: 0,
  body: null,
});

export async function GET() {
  if (cache.body && Date.now() - cache.at < 20_000) return Response.json(cache.body);
  const token = process.env.HF_TOKEN?.trim();
  if (!token) return Response.json({ ok: false, error: "No Hugging Face token on the server" });
  try {
    const response = await fetch("https://huggingface.co/api/spaces/zero-gpu/quota", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!response.ok) return Response.json({ ok: false, error: `Hugging Face answered ${response.status}` });
    const quota = (await response.json()) as Quota;
    const runsLeft = typeof quota.runs?.remaining === "number" ? quota.runs.remaining : null;
    const secondsLeft = typeof quota.current === "number" ? Math.max(0, Math.floor(quota.current)) : null;
    const body = {
      ok: true,
      runsLeft,
      runsLimit: typeof quota.runs?.limit === "number" ? quota.runs.limit : null,
      secondsLeft,
      secondsLimit: typeof quota.base === "number" ? quota.base : null,
      resetsAt: quota.runs?.resetsAt ?? quota.resetsAt ?? null,
      /* a clip asks for 60–120 s of GPU time up front, a picture for about 90 s */
      empty: runsLeft === 0 || (secondsLeft !== null && secondsLeft < 45),
    };
    cache.at = Date.now();
    cache.body = body;
    return Response.json(body);
  } catch (error) {
    return Response.json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
}
