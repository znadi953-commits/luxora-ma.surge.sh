/* A JavaScript sandbox on the server — so the agent can test what it wrote before it shows it.

   The rule this file exists for: an agent that cannot run its own code is guessing. Zin has no
   Python runner and no container, but it can run JavaScript in a locked-down `node:vm` context:
   no `require`, no `process`, no `fetch`, no filesystem, no timers that outlive the call, a hard
   timeout, and a wall-clock budget. Anything the code prints is captured; the value it returns is
   shown. If it throws, the message and the line are returned as data — a failing test is a useful
   answer here, not an exception. */

import vm from "node:vm";

export type RunResult = {
  ok: boolean;
  /** everything console.log/error/info printed, in order */
  output: string[];
  /** the value the script returned (JSON-safe), when it returned one */
  value: string | null;
  /** what a session would keep: the returned object itself (not its text) */
  next?: unknown;
  /** the files the run left behind (only when a session asked for them) */
  files?: Record<string, string>;
  error: string | null;
  /** ms spent inside the sandbox */
  ms: number;
  /** a soft cap was hit */
  timedOut: boolean;
};

const MAX_CODE = 40_000;
const MAX_OUTPUT_LINES = 200;
const MAX_OUTPUT_CHARS = 20_000;

function show(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value, null, 1) ?? String(value);
  } catch {
    return String(value);
  }
}

/** Run a snippet of JavaScript and hand back everything it did.
 *
 *  Deliberately *not* a security boundary against a determined attacker with a fresh Node — vm is
 *  not a hypervisor. It is the boundary that matters here: the user's own generated code, kept away
 *  from the network, the disk, the environment and the process, with a timeout. The route is
 *  authenticated and rate-limited for the same reason. */
/** Only a plain object is worth remembering: a number or a string has no names to come back to. */
function stateOf(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  try {
    const text = JSON.stringify(value);
    if (!text || text.length > 200_000) return undefined;
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

export type RunOptions = { timeoutMs?: number; args?: unknown; state?: Record<string, unknown>; files?: Record<string, string> };

export async function runJs(code: string, options: RunOptions = {}): Promise<RunResult> {
  const source = (code ?? "").slice(0, MAX_CODE);
  if (!source.trim()) return { ok: false, output: [], value: null, error: "Nothing to run.", ms: 0, timedOut: false, next: undefined, files: {} };

  const output: string[] = [];
  let chars = 0;
  const record = (kind: string) => (...args: unknown[]) => {
    if (output.length >= MAX_OUTPUT_LINES || chars >= MAX_OUTPUT_CHARS) return;
    const line = args.map(show).join(" ");
    chars += line.length;
    output.push(kind === "log" ? line : `${kind}: ${line}`);
  };

  /* the notebook's memory: the variables the last run returned, and the files it wrote */
  const fileMap: Record<string, string> = { ...(options.files ?? {}) };
  const fileNames = () => Object.keys(fileMap).sort();
  const sandbox: Record<string, unknown> = {
    console: { log: record("log"), info: record("info"), warn: record("warn"), error: record("error"), debug: record("debug"), table: record("log") },
    args: options.args ?? null,
    state: options.state ?? {},
    files: {
      read: (name: string) => fileMap[String(name)] ?? null,
      write: (name: string, body: unknown) => {
        const key = String(name).slice(0, 60);
        if (Object.keys(fileMap).length >= 20 && !(key in fileMap)) return "too many files (20)";
        const text = typeof body === "string" ? body : JSON.stringify(body);
        if (text.length > 100_000) return "too big (100 KB a file)";
        fileMap[key] = text;
        return text.length;
      },
      list: fileNames,
      has: (name: string) => String(name) in fileMap,
      remove: (name: string) => delete fileMap[String(name)],
    },
    JSON,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    Promise,
    RegExp,
    Error,
    TypeError,
    RangeError,
    isNaN,
    parseInt,
    parseFloat,
    encodeURIComponent,
    decodeURIComponent,
    structuredClone,
  };
  const context = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  const started = Date.now();
  let timedOut = false;
  try {
    /* a function body gets its value back; a script gets its last expression */
    const script = new vm.Script(`"use strict";\n(() => {\n${source}\n})()`, { filename: "zin-sandbox.js", lineOffset: -1 });
    const result = script.runInContext(context, { timeout: options.timeoutMs ?? 4_000, breakOnSigint: true }) as unknown;
    const value = result instanceof Promise ? await Promise.race([result, new Promise((resolve) => setTimeout(() => resolve("<still running after 4s>"), 4_000))]) : result;
    return { ok: true, output, value: value === undefined ? null : show(value).slice(0, MAX_OUTPUT_CHARS), error: null, ms: Date.now() - started, timedOut, next: stateOf(value), files: { ...fileMap } };
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    timedOut = /timed out|Script execution/i.test(message);
    return { ok: false, output, value: null, error: message.slice(0, 800), ms: Date.now() - started, timedOut, next: undefined, files: { ...fileMap } };
  }
}

/** What the agent gets back: output and error in one block it can read and act on. */
export function runText(result: RunResult): string {
  const lines = [
    `${result.ok ? "ran" : "failed"} in ${result.ms} ms${result.timedOut ? " (timeout)" : ""}`,
    result.output.length ? `output:\n${result.output.join("\n")}` : "output: (nothing printed)",
    result.value ? `returned: ${result.value.slice(0, 2_000)}` : "",
    result.error ? `error: ${result.error}` : "",
  ];
  return lines.filter(Boolean).join("\n");
}

/** A quick static sniff before running: the mistakes that would otherwise look like a sandbox bug. */
export function staticCheck(code: string): string | null {
  if (!code.trim()) return "The code is empty.";
  if (/\brequire\s*\(/.test(code)) return "`require` is not available in the sandbox — use plain JavaScript, and pass data in `args`.";
  if (/\bimport\s+[\w{]/.test(code)) return "`import` is not available in the sandbox — write a function body, not a module.";
  if (/\bprocess\b|\bglobalThis\b|\b__dirname\b/.test(code)) return "`process`, `globalThis` and `__dirname` are not available in the sandbox.";
  if (/\bfetch\s*\(/.test(code)) return "There is no network in the sandbox — `fetch` is not available. Pure computation only.";
  if (/\bwhile\s*\(\s*true\s*\)/.test(code) && !/\bbreak\b/.test(code)) return "An endless `while (true)` will hit the 4-second timeout.";
  return null;
}
