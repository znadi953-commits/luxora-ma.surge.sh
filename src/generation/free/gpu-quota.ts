/* How much of the free Hugging Face GPU (ZeroGPU) is left today, and when it comes back.
 *
 * The free minutes belong to the account in HF_TOKEN and reset 24 hours after the day's first run,
 * so "the GPU is spent" is only half an answer — the other half is a time. Read from Hugging Face's
 * own quota endpoint, cached for a couple of minutes so a chat with three tool calls does not ask
 * three times, and never thrown: a quota question must not be able to break a generation. */

type QuotaAnswer = {
  ok: boolean;
  runsLeft: number | null;
  runsLimit: number | null;
  secondsLeft: number | null;
  resetsAt: string | null;
};

const cache = ((globalThis as typeof globalThis & { __zinGpuQuota?: { at: number; body: QuotaAnswer } }).__zinGpuQuota ??= {
  at: 0,
  body: { ok: false, runsLeft: null, runsLimit: null, secondsLeft: null, resetsAt: null },
});

export async function readGpuQuota(): Promise<QuotaAnswer> {
  const token = process.env.HF_TOKEN?.trim();
  if (!token) return { ok: false, runsLeft: null, runsLimit: null, secondsLeft: null, resetsAt: null };
  if (cache.at && Date.now() - cache.at < 120_000) return cache.body;
  try {
    const response = await fetch("https://huggingface.co/api/spaces/zero-gpu/quota", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(6_000),
      cache: "no-store",
    });
    if (!response.ok) return cache.body;
    const quota = (await response.json()) as {
      current?: number;
      runs?: { remaining?: number; limit?: number; resetsAt?: string | null };
      resetsAt?: string | null;
    };
    const body: QuotaAnswer = {
      ok: true,
      runsLeft: typeof quota.runs?.remaining === "number" ? quota.runs.remaining : null,
      runsLimit: typeof quota.runs?.limit === "number" ? quota.runs.limit : null,
      secondsLeft: typeof quota.current === "number" ? Math.max(0, Math.floor(quota.current)) : null,
      resetsAt: quota.runs?.resetsAt ?? quota.resetsAt ?? null,
    };
    cache.at = Date.now();
    cache.body = body;
    return body;
  } catch {
    return cache.body;
  }
}

/** "18:56 UTC today" — good enough to tell a person when to come back */
export function whenBack(resetsAt: string | null): string {
  if (!resetsAt) return "when the daily free GPU allowance resets (24 hours after the day's first clip)";
  const at = new Date(resetsAt);
  if (Number.isNaN(at.getTime())) return "when the daily free GPU allowance resets";
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(at);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(at);
  return `${time} UTC on ${day}`;
}
