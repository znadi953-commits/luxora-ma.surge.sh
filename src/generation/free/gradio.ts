import { randomBytes } from "node:crypto";
import https from "node:https";

/* Minimal client for public Hugging Face Gradio Spaces (sse_v3 queue
   protocol): join the queue, read the job's event stream until
   process_completed, then download the produced file. ZeroGPU Spaces are free
   within a daily GPU quota — about 2 minutes for anonymous callers (shared by
   everything behind this server's IP) and 5 minutes with a free Hugging Face
   token in HF_TOKEN. Server-only module.

   The REST shortcut (/gradio_api/call) is avoided on purpose: it reports
   failures as `data: null` and hides the reason (quota, bad input…). */

const REQUEST_TIMEOUT_MS = 60_000;
const JOB_TIMEOUT_MS = 4 * 60_000;

type FnCache = Map<string, number>;
const globalStore = globalThis as typeof globalThis & { __ohfGradioFns?: FnCache };
const fnIndexes: FnCache = (globalStore.__ohfGradioFns ??= new Map());

export type GradioCall = {
  /** Space origin, e.g. https://owner-name.hf.space */
  space: string;
  /** api_name of the endpoint in the Space's /config */
  apiName: string;
  data: unknown[];
  /** Used in error messages, e.g. "free video GPU". */
  label: string;
  timeoutMs?: number;
};

/** Runs one job on the Space and returns its output data array. */
export async function runGradio(call: GradioCall): Promise<unknown[]> {
  const space = call.space.replace(/\/+$/, "");
  const fnIndex = await resolveFnIndex(space, call.apiName, call.label);
  const sessionHash = randomBytes(6).toString("hex");
  const join = await hfRequest(
    "POST",
    `${space}/gradio_api/queue/join`,
    JSON.stringify({
      data: call.data,
      fn_index: fnIndex,
      session_hash: sessionHash,
      event_data: null,
      trigger_id: null,
    }),
  );
  if (join.status !== 200) throw new Error(`the ${call.label} refused the job (${join.status})`);
  return waitForResult(
    `${space}/gradio_api/queue/data?session_hash=${sessionHash}`,
    call.label,
    call.timeoutMs ?? JOB_TIMEOUT_MS,
  );
}

/** The value a Gradio file input (Image, Audio, File…) takes. */
export type GradioFileData = {
  path: string;
  url?: string;
  orig_name?: string;
  mime_type?: string;
  size?: number;
  meta: { _type: "gradio.FileData" };
};

/** A public https file: the Space downloads it itself. */
export function gradioUrlFile(url: string, name: string): GradioFileData {
  return { path: url, url, orig_name: name, meta: { _type: "gradio.FileData" } };
}

/** Sends bytes to the Space's upload endpoint and returns the value its file inputs take. */
export async function uploadGradioFile(
  space: string,
  bytes: Buffer,
  name: string,
  mime: string,
  label: string,
): Promise<GradioFileData> {
  const origin = space.replace(/\/+$/, "");
  const boundary = `----ohf${randomBytes(10).toString("hex")}`;
  const safeName = name.replace(/[^\w.-]/g, "_");
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="${safeName}"\r\nContent-Type: ${mime}\r\n\r\n`,
    ),
    bytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const res = await hfRequest("POST", `${origin}/gradio_api/upload`, body, 3, `multipart/form-data; boundary=${boundary}`);
  if (res.status !== 200) throw new Error(`could not send the file to the ${label} (${res.status})`);
  let path: unknown;
  try {
    path = (JSON.parse(res.body.toString("utf8")) as unknown[])[0];
  } catch {
    path = undefined;
  }
  if (typeof path !== "string") throw new Error(`the ${label} did not accept the file`);
  return { path, orig_name: safeName, mime_type: mime, size: bytes.length, meta: { _type: "gradio.FileData" } };
}

/** Resolves a Gradio file value ({ url } or { path }) to a downloadable URL. */
export function gradioFileUrl(space: string, value: unknown): string | null {
  const outer = value as { video?: unknown; image?: unknown } | null;
  const file = (outer?.video ?? outer?.image ?? outer) as { url?: unknown; path?: unknown } | null;
  if (typeof file?.url === "string") return file.url;
  if (typeof file?.path === "string") return `${space.replace(/\/+$/, "")}/gradio_api/file=${file.path}`;
  return null;
}

export async function downloadGradioFile(url: string, label: string): Promise<Buffer> {
  const file = await hfRequest("GET", url);
  if (file.status !== 200 || file.body.length < 500) {
    throw new Error(`could not download the result from the ${label} (${file.status})`);
  }
  return file.body;
}

type SpaceConfig = {
  dependencies?: Array<{ id?: number; api_name?: string | false; inputs?: number[] }>;
  components?: Array<{ id: number; props?: { choices?: unknown } }>;
};
const configCache = ((globalThis as typeof globalThis & { __ohfGradioConfigs?: Map<string, { at: number; config: SpaceConfig }> }).__ohfGradioConfigs ??=
  new Map());

async function spaceConfig(space: string, label: string): Promise<SpaceConfig> {
  const cached = configCache.get(space);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.config;
  const response = await hfRequest("GET", `${space}/config`);
  if (response.status !== 200) throw new Error(`the ${label} is not available right now (${response.status})`);
  const config = JSON.parse(response.body.toString("utf8")) as SpaceConfig;
  configCache.set(space, { at: Date.now(), config });
  return config;
}

/** For each input of an endpoint, the values its dropdown accepts (null for other inputs). */
export async function gradioChoices(space: string, apiName: string, label: string): Promise<Array<string[] | null>> {
  const origin = space.replace(/\/+$/, "");
  const config = await spaceConfig(origin, label);
  const dependency = config.dependencies?.find((dep) => dep.api_name === apiName);
  if (!dependency) throw new Error(`the ${label} changed its API`);
  return (dependency.inputs ?? []).map((id) => {
    const choices = config.components?.find((component) => component.id === id)?.props?.choices;
    if (!Array.isArray(choices)) return null;
    return choices.map((choice) => String(Array.isArray(choice) ? choice[1] : choice));
  });
}

async function resolveFnIndex(space: string, apiName: string, label: string): Promise<number> {
  const key = `${space}#${apiName}`;
  const cached = fnIndexes.get(key);
  if (cached !== undefined) return cached;
  const config = await hfRequest("GET", `${space}/config`);
  if (config.status !== 200) {
    throw new Error(`the ${label} is not available right now (${config.status})`);
  }
  const parsed = JSON.parse(config.body.toString("utf8")) as {
    dependencies?: Array<{ id?: number; api_name?: string | false }>;
  };
  const index = parsed.dependencies?.findIndex((dep) => dep.api_name === apiName) ?? -1;
  if (index < 0) throw new Error(`the ${label} changed its API`);
  const fnIndex = parsed.dependencies![index]!.id ?? index;
  fnIndexes.set(key, fnIndex);
  return fnIndex;
}

function headers(extra: Record<string, string | number> = {}): Record<string, string | number> {
  const token = process.env.HF_TOKEN?.trim();
  return {
    "user-agent": "OpenHiggsfield-free/1.0",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

/* node:https rather than fetch: jobs may run after the server action that
   queued them has answered, outside anything Next should be tracking. */
export function hfRequest(
  method: "GET" | "POST",
  url: string,
  body?: string | Buffer,
  redirects = 3,
  contentType = "application/json",
): Promise<{ status: number; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method,
        headers: headers(
          body === undefined ? {} : { "content-type": contentType, "content-length": Buffer.byteLength(body) },
        ),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = res.headers.location;
        if (method === "GET" && status >= 300 && status < 400 && location && redirects > 0) {
          res.resume();
          resolve(hfRequest(method, new URL(location, url).toString(), undefined, redirects - 1));
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () =>
          resolve({ status, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks) }),
        );
        res.on("error", reject);
      },
    );
    req.setTimeout(REQUEST_TIMEOUT_MS, () => req.destroy(new Error("the free GPU timed out")));
    req.on("error", reject);
    req.end(body);
  });
}

/* Gradio's queue stream (sse_v3): read until the job's process_completed. */
function waitForResult(url: string, label: string, timeoutMs: number): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error: Error | null, data?: unknown[]) => {
      if (settled) return;
      settled = true;
      req.destroy();
      if (error) reject(error);
      else resolve(data ?? []);
    };
    const req = https.get(url, { headers: headers({ accept: "text/event-stream" }) }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        finish(new Error(`the ${label} queue answered ${res.statusCode}`));
        return;
      }
      let buffer = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        buffer += chunk;
        for (let cut = buffer.indexOf("\n\n"); cut >= 0; cut = buffer.indexOf("\n\n")) {
          const block = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          for (const line of block.split("\n")) {
            if (!line.startsWith("data:")) continue;
            let message: {
              msg?: string;
              success?: boolean;
              title?: string;
              message?: string;
              output?: { data?: unknown[]; error?: string | null };
            };
            try {
              message = JSON.parse(line.slice(5).trim());
            } catch {
              continue;
            }
            if (message.msg === "process_completed") {
              if (message.success && Array.isArray(message.output?.data)) finish(null, message.output.data);
              else finish(new Error(describeGradioFailure(failureText(message.title, message.output?.error), label)));
              return;
            }
            if (message.msg === "unexpected_error") {
              finish(new Error(describeGradioFailure(message.message, label)));
              return;
            }
          }
        }
      });
      res.on("end", () => finish(new Error(`the ${label} queue closed without a result`)));
      res.on("error", (error) => finish(error));
    });
    req.setTimeout(timeoutMs, () => finish(new Error(`the ${label} timed out`)));
    req.on("error", (error) => finish(error));
  });
}

/* Gradio puts the reason in the error and a heading in the title ("ZeroGPU
   quota exceeded"); either may be missing. */
function failureText(title: unknown, error: unknown): string | undefined {
  const parts = [title, error].filter((part): part is string => typeof part === "string" && part.trim() !== "");
  if (parts.length === 2 && parts[1]!.includes(parts[0]!)) return parts[1];
  return parts.length ? parts.join(": ") : undefined;
}

/** True for the failures that mean "the shared free GPU is spent", whatever
    the wording: those runs are worth retrying on a keyless, GPU-free model. */
export function isGpuQuotaFailure(caught: unknown): boolean {
  const text = caught instanceof Error ? caught.message : String(caught ?? "");
  return /zerogpu quota|gpu quota|runs limit|gpu (time|runs?) (is|are) used up|quota exceeded/i.test(text);
}

export function describeGradioFailure(raw: unknown, label: string): string {
  const text = typeof raw === "string" && raw.trim() ? raw.trim() : `the ${label} failed`;
  if (/zerogpu quota|gpu quota|runs limit/i.test(text)) {
    /* Hugging Face answers "Try again in 0:00:00" when the daily run limit
       (rather than the GPU minutes) is reached: no useful countdown then. */
    const found = /try again in ([0-9:]+)/i.exec(text)?.[1];
    const wait = found && /[1-9]/.test(found) ? found : null;
    const when = wait ? `try again in ${wait}` : "it comes back within 24 hours of the first run of the day";
    /* free accounts also have a daily number of GPU runs, besides the minutes */
    const what = /runs limit/i.test(text) ? "GPU runs are used up" : "GPU time is used up";
    /* what still works without the GPU, for this tool */
    const meanwhile = /voice/i.test(label)
      ? " The ready voices in Text → speech still work meanwhile"
      : /image/i.test(label)
        ? " Free Image · Pollinations still works meanwhile"
        : "";
    return process.env.HF_TOKEN?.trim()
      ? `today's free ${what} (a free Hugging Face account gets 5 GPU minutes and a few runs a day, shared by every GPU tool here) — ${when}.${meanwhile}`
      : `the shared free ${what} — ${when}. Add a free Hugging Face token for more`;
  }
  return `${label}: ${text}`;
}
