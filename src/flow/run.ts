import { searchBase } from "./knowledge";
import type { Flow, Step, StepRun } from "./types";

/* Runs a workflow in the browser, step by step. Each step's result is stored under its id
   ({{llm2}}, {{web3}}…), the inputs under {{input.key}}; the AI, web and image steps call
   this site's free APIs, the code step runs in a Web Worker (no access to the page). */

export type Vars = { input: Record<string, string>; [id: string]: string | Record<string, string> };

export function render(template: string, vars: Vars): string {
  return template.replace(/\{\{\s*([\w-]+)(?:\.([\w-]+))?\s*\}\}/g, (_, head: string, key?: string) => {
    const value = vars[head];
    if (value === undefined) return "";
    if (typeof value === "string") return key ? "" : value;
    return key ? value[key] ?? "" : Object.entries(value).map(([name, text]) => `${name}: ${text}`).join("\n");
  });
}

/** The {{variables}} a step can use: the inputs and every step above it. */
export function variablesBefore(flow: Flow, index: number): string[] {
  const out: string[] = [];
  for (const step of flow.steps.slice(0, index)) {
    if (step.kind === "input") for (const field of step.fields ?? []) out.push(`{{input.${field.key}}}`);
    else if (step.kind !== "if" && step.kind !== "output") out.push(`{{${step.id}}}`);
  }
  return out;
}

async function post<T>(url: string, body: unknown, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (response.status === 401) throw new Error("Your session ended — open the studio and sign in again.");
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? `Failed (${response.status})`);
  return data;
}

const WORKER = `self.onmessage = function (e) {
  try {
    var fn = new Function("vars", e.data.code);
    Promise.resolve(fn(e.data.vars)).then(function (out) {
      self.postMessage({ ok: true, out: typeof out === "string" ? out : JSON.stringify(out, null, 2) });
    }, function (err) { self.postMessage({ ok: false, error: String(err && err.message || err) }); });
  } catch (err) { self.postMessage({ ok: false, error: String(err && err.message || err) }); }
};`;

function runCode(code: string, vars: Vars): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
    const worker = new Worker(url);
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error("The code ran for more than 3 seconds — stopped"));
    }, 3000);
    worker.onmessage = (event: MessageEvent<{ ok: boolean; out?: string; error?: string }>) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      if (event.data.ok) resolve(event.data.out ?? "");
      else reject(new Error(event.data.error ?? "The code failed"));
    };
    worker.postMessage({ code, vars: JSON.parse(JSON.stringify(vars)) });
  });
}

function holds(step: Step, vars: Vars): boolean {
  const left = render(step.left ?? "", vars).trim();
  const right = render(step.right ?? "", vars).trim();
  switch (step.op) {
    case "contains":
      return left.toLowerCase().includes(right.toLowerCase());
    case "not_contains":
      return !left.toLowerCase().includes(right.toLowerCase());
    case "equals":
      return left.toLowerCase() === right.toLowerCase();
    case "not_equals":
      return left.toLowerCase() !== right.toLowerCase();
    case "empty":
      return !left;
    case "gt":
      return Number(left) > Number(right);
    case "lt":
      return Number(left) < Number(right);
    default:
      return Boolean(left);
  }
}

export type RunResult = { outputs: { name: string; text: string }[]; images: string[]; stopped?: string };

export async function runFlow(
  flow: Flow,
  inputs: Record<string, string>,
  onStep: (index: number, run: StepRun) => void,
  signal: AbortSignal,
): Promise<RunResult> {
  const vars: Vars = { input: { ...inputs } };
  const result: RunResult = { outputs: [], images: [] };
  let skip = 0;
  for (const [index, step] of flow.steps.entries()) {
    if (signal.aborted) throw new Error("Stopped");
    if (skip > 0) {
      skip--;
      onStep(index, { status: "skipped" });
      continue;
    }
    const started = Date.now();
    onStep(index, { status: "running" });
    try {
      let output = "";
      let via = "";
      switch (step.kind) {
        case "input":
          output = Object.entries(vars.input)
            .map(([key, value]) => `${key}: ${value}`)
            .join("\n");
          break;
        case "llm": {
          const answer = await post<{ text: string; provider: string; model: string }>(
            "/api/flow/llm",
            { model: step.model || "auto", system: render(step.system ?? "", vars), prompt: render(step.prompt ?? "", vars), temperature: step.temperature },
            signal,
          );
          output = answer.text;
          via = `${answer.provider}/${answer.model}`;
          break;
        }
        case "web": {
          const web = await post<{ text: string; query: string }>("/api/flow/web", { mode: step.mode ?? "search", input: render(step.text ?? "", vars) }, signal);
          output = web.text;
          via = web.query ? `searched “${web.query}”` : "page read";
          break;
        }
        case "knowledge": {
          const hits = await searchBase(step.base ?? "", render(step.text ?? "", vars), step.topK ?? 4);
          output = hits.length ? hits.map((hit, n) => `[${n + 1}] (${hit.docName}) ${hit.text}`).join("\n\n") : "(no passage of the documents matches)";
          via = `${hits.length} passage${hits.length === 1 ? "" : "s"}`;
          break;
        }
        case "code":
          output = await runCode(step.code ?? "", vars);
          break;
        case "if": {
          const ok = holds(step, vars);
          output = ok ? "yes" : "no";
          if (!ok) {
            if ((step.otherwise ?? "stop") === "stop") {
              onStep(index, { status: "done", output: "no → stop", ms: Date.now() - started });
              for (let rest = index + 1; rest < flow.steps.length; rest++) onStep(rest, { status: "skipped" });
              result.stopped = `${step.name}: the condition did not hold`;
              return result;
            }
            skip = Number(step.otherwise!.replace("skip", "")) || 1;
            output = `no → skip ${skip}`;
          }
          break;
        }
        case "template":
          output = render(step.text ?? "", vars);
          break;
        case "image": {
          const prompt = render(step.text ?? "", vars).trim();
          if (!prompt) throw new Error("The image prompt is empty");
          const image = await post<{ url: string }>("/api/router/media", { kind: "image", prompt, ratio: step.ratio ?? "1:1", enhance: true }, signal);
          output = new URL(image.url, window.location.origin).href;
          result.images.push(output);
          via = "free image model";
          break;
        }
        case "facebook":
        case "telegram":
        case "x":
        case "instagram": {
          /* the node hands the words and the user's own key to /api/social/publish, which either
             publishes for real or composes the exact request and sends nothing. The step's output is
             that answer, so the run log never says "sent" about something that was not. */
          const answer = await post<{ text: string; sent: boolean; detail: string }>(
            "/api/social/publish",
            {
              provider: step.kind,
              text: render(step.text ?? "", vars),
              target: render(step.target ?? "", vars),
              token: step.token ?? "",
              imageUrl: render(step.imageUrl ?? "", vars),
            },
            signal,
          );
          output = answer.text;
          via = answer.sent ? `sent · ${answer.detail}` : `not sent · ${answer.detail}`;
          break;
        }
        case "output":
          output = render(step.text ?? "", vars);
          result.outputs.push({ name: step.name, text: output });
          break;
      }
      if (step.kind !== "input" && step.kind !== "if" && step.kind !== "output") vars[step.id] = output;
      onStep(index, { status: "done", output, ms: Date.now() - started, via });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      onStep(index, { status: "error", error: message, ms: Date.now() - started });
      for (let rest = index + 1; rest < flow.steps.length; rest++) onStep(rest, { status: "skipped" });
      result.stopped = `${step.name}: ${message}`;
      return result;
    }
  }
  return result;
}
