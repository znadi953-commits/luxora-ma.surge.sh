/* Calling twenty-odd free APIs and writing down what actually came back.
 *
 * Nothing here is a claim. Each probe is one real request with a hard timeout, and the page shows
 * the status, the milliseconds and a piece of the answer — so a list that says "no key needed" is
 * either true on the screen or visibly false next to the name.
 */

import { APIS, type FreeApi } from "./catalog";

export type Probe = {
  id: string;
  ok: boolean;
  /** HTTP status, 0 when nothing answered */
  status: number;
  ms: number;
  bytes: number;
  /** the first few hundred characters of the answer, so the claim can be checked */
  preview: string;
  error?: string;
};

const UA = "Zin/1.0 (free API catalogue; +https://luxora-studio-blush.vercel.app)";

export function buildUrl(api: FreeApi, value?: string): string {
  const raw = (value ?? api.param?.sample ?? "").trim().slice(0, 160);
  if (!api.url.includes("{q}")) return api.url;
  /* the value goes into a path or a query — encode it, and never let it change the host. A few
     endpoints take a path with a slash in it (GitHub's owner/repo): those encode per segment, because
     %2F is not the same route to their router. */
  const encoded = api.segments ? raw.split("/").map((part) => encodeURIComponent(part)).join("/") : encodeURIComponent(raw);
  return api.url.replace("{q}", encoded);
}

export function previewOf(text: string, api: FreeApi): string {
  const body = text.trim();
  if (!body) return "";
  if (api.text) return body.split("\n").slice(0, 3).join("\n").slice(0, 260);
  try {
    const data = JSON.parse(body) as unknown;
    return JSON.stringify(data).slice(0, 300);
  } catch {
    return body.slice(0, 260);
  }
}

export async function probe(api: FreeApi, value?: string, signal?: AbortSignal): Promise<Probe> {
  const url = buildUrl(api, value);
  const started = Date.now();
  try {
    const response = await fetch(url, {
      signal: signal ?? AbortSignal.timeout(9000),
      redirect: "follow",
      headers: { "user-agent": UA, accept: api.text ? "text/plain" : "application/json" },
      cache: "no-store",
    });
    const text = (await response.text()).slice(0, 400_000);
    return {
      id: api.id,
      ok: response.ok,
      status: response.status,
      ms: Date.now() - started,
      bytes: text.length,
      preview: previewOf(text, api),
    };
  } catch (error) {
    return {
      id: api.id,
      ok: false,
      status: 0,
      ms: Date.now() - started,
      bytes: 0,
      preview: "",
      error: error instanceof Error && error.name === "TimeoutError" ? "no answer within 9 s" : "the request failed",
    };
  }
}

/** Every API at once, six at a time, so one dead host cannot hold up the other twenty. */
export async function probeAll(values: Record<string, string> = {}): Promise<Probe[]> {
  const queue = [...APIS];
  const results: Probe[] = [];
  const workers = Array.from({ length: 6 }, async () => {
    for (;;) {
      const api = queue.shift();
      if (!api) return;
      results.push(await probe(api, values[api.id]));
    }
  });
  await Promise.all(workers);
  return APIS.map((api) => results.find((row) => row.id === api.id) ?? { id: api.id, ok: false, status: 0, ms: 0, bytes: 0, preview: "", error: "not probed" });
}
