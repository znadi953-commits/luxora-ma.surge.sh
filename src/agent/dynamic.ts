/* Tools the agent writes for itself.

   "Dynamic tool use" is only honest if the tool is real. So a tool created here is:
   - a name, a description, a JSON-schema-ish params block and a JavaScript body;
   - checked statically (no require/import/fetch/process — the sandbox has none of them);
   - **run once with the sample arguments the agent supplied**, and only kept if it answers;
   - stored per account, so the next job can use it again without rewriting it;
   - executed in the same locked sandbox as `run_code` (no network, no disk, 4-second timeout).

   That last point is the whole difference between a tool and a promise: the model does not get to
   say the tool works. The tool runs, and its output is what the next step reads. */

import { createHash } from "node:crypto";

import { query, t } from "@/db";
import { runJs, runText, staticCheck } from "@/sandbox/js";

export type DynamicTool = {
  id: string;
  name: string;
  description: string;
  params: Record<string, string>;
  code: string;
  sample: string;
  uses: number;
  created_at?: string;
};

const MAX_TOOLS = 12;
const NAME = /^[a-z][a-z0-9_]{2,30}$/;

export async function listDynamic(userId: string): Promise<DynamicTool[]> {
  const rows = await query<{ id: string; name: string; description: string; params: string; code: string; sample: string; uses: number; created_at: string }>(
    `select id, name, description, params, code, sample, uses, created_at from ${t("custom_tools")} where user_id = $1 order by created_at desc limit ${MAX_TOOLS}`,
    [userId],
  ).catch(() => []);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    params: safeParams(row.params),
    code: row.code,
    sample: row.sample,
    uses: row.uses,
    created_at: row.created_at,
  }));
}

function safeParams(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) out[key] = String(value).slice(0, 160);
      return out;
    }
  } catch {
    /* a broken params block is not worth failing the whole tool for */
  }
  return {};
}

export type MadeTool = { ok: true; tool: DynamicTool; test: string } | { ok: false; error: string; test?: string };

/** Create, test, and only then keep a tool. The agent sees the test output either way. */
export async function makeTool(input: {
  userId: string;
  name: string;
  description: string;
  params: Record<string, string>;
  code: string;
  sample: unknown;
}): Promise<MadeTool> {
  const name = (input.name ?? "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 30);
  if (!NAME.test(name)) return { ok: false, error: `“${(input.name ?? "").slice(0, 30)}” is not a usable name: it must start with a letter and use only lowercase letters, digits and underscores, 3–31 characters (for example \`slugify\`, \`prix_ttc\`).` };
  const description = (input.description ?? "").trim().slice(0, 600);
  if (description.length < 12) return { ok: false, error: "Say what the tool does in one line — the next steps read that description to decide when to call it." };
  let code = (input.code ?? "").trim();
  if (code.length < 10) return { ok: false, error: "The code is empty." };
  if (code.length > 8_000) return { ok: false, error: "Keep the tool under 8,000 characters — split the job in two tools instead." };

  /* the built-in vocabulary wins: a custom tool may not shadow a real one */
  const taken = new Set(["web_search", "read_url", "security_audit", "seo_audit", "run_code", "make_tool", "drop_tool", "list_tools", "read_deep", "ask_context", "reason_deep", "remember", "recall", "learn_path", "build_website", "generate_image"]);
  if (taken.has(name)) return { ok: false, error: `“${name}” is already a Zin tool — pick another name.` };

  const problem = staticCheck(code);
  if (problem) return { ok: false, error: problem };

  const sample = input.sample ?? {};
  let test = await runJs(code, { args: sample, timeoutMs: 4_000 });
  let tested = runText(test);
  if (!test.ok) return { ok: false, error: `The tool failed its own test: ${test.error ?? "it threw"}`, test: tested };
  if (!test.output.length && test.value === null) {
    /* A model that writes `function calc(a, b) { return a * b; }` and stops has written the tool,
       just not called it. If the body declares exactly one function, call it with the sample and
       keep that version: the user should not lose a correct tool because of a missing call. */
    const declared = [
      ...code.matchAll(/(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g),
      ...code.matchAll(/(?:^|\n)\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g),
    ].map((match) => match[1]);
    const unique = [...new Set(declared)];
    if (unique.length === 1) {
      const called = `${code}\n\nreturn typeof ${unique[0]} === "function" ? ${unique[0]}(args) : undefined;`;
      const second = await runJs(called, { args: sample, timeoutMs: 4_000 });
      if (second.ok && (second.output.length || second.value !== null)) {
        code = called;
        test = second;
        tested = `${runText(second)}\n(note: your code defined ${unique[0]}() but never called it, so the call was added for you)`;
      }
    }
    if (!test.output.length && test.value === null) {
      return { ok: false, error: "The tool ran but produced nothing — it must `return` a value or `console.log` its result.", test: tested };
    }
  }

  /* A tool that "answers" with null, NaN or an object whose fields are all empty has not answered:
     it passed its test by producing a shape. That is how a saved tool ends up printing nulls when
     the user presses "Run it" — the sample's keys did not match what the code reads. */
  const hollow = (raw: string | null): boolean => {
    if (raw === null) return true;
    const text = raw.trim();
    if (!text || /^(null|undefined|NaN|""|\{\}|\[\])$/.test(text)) return true;
    const empty = (value: unknown): boolean => {
      if (value === null || value === undefined) return true;
      if (typeof value === "number") return !Number.isFinite(value);
      if (typeof value === "string") return !value.trim();
      if (Array.isArray(value)) return value.length === 0 || value.every(empty);
      if (typeof value === "object") return Object.values(value as Record<string, unknown>).every(empty);
      return false;
    };
    try {
      return empty(JSON.parse(text) as unknown);
    } catch {
      return false;
    }
  };
  if (!test.output.length && hollow(test.value)) {
    const keys = Object.keys(sample as Record<string, unknown>);
    return {
      ok: false,
      error:
        `The tool ran but answered nothing — its result was null, NaN, an empty list, or an object whose fields are all empty. ` +
        `The sample's keys must be the argument names your code actually reads (your sample: ${keys.length ? keys.join(", ") : "none"}). ` +
        "Fix the code or the sample, then call make_tool again with the same name.",
      test: tested,
    };
  }

  const existing = await listDynamic(input.userId);
  const same = existing.find((tool) => tool.name === name);
  /* a second tool for the same job is how an agent wastes a step: if one already exists that
     shares the name's words or its description, the answer is to call that one */
  if (!same) {
    const words = (value: string) => new Set(value.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3));
    const mine = words(`${name} ${description}`);
    const clash = existing.find((tool) => {
      const theirs = words(`${tool.name} ${tool.description}`);
      const shared = [...mine].filter((word) => theirs.has(word)).length;
      return shared >= 2 || tool.name === name;
    });
    if (clash) {
      return {
        ok: false,
        error: `This account already has “${clash.name}” — ${clash.description} Call it with its arguments instead of writing a second tool (\`{"name": "${clash.name}", "args": {…}}\`). Only make a new tool if the existing one really cannot do this job; then drop it first with drop_tool.`,
      };
    }
  }
  const id = same?.id ?? `t_${createHash("sha1").update(`${input.userId}|${name}`).digest("hex").slice(0, 12)}`;
  if (!same && existing.length >= MAX_TOOLS) {
    return { ok: false, error: `The account already has ${MAX_TOOLS} of its own tools — drop one first (drop_tool).` };
  }

  await query(
    `insert into ${t("custom_tools")} (id, user_id, name, description, params, code, sample, uses)
     values ($1,$2,$3,$4,$5,$6,$7,0)
     on conflict (id) do update set description = excluded.description, params = excluded.params, code = excluded.code, sample = excluded.sample`,
    [id, input.userId, name, description, JSON.stringify(input.params ?? {}).slice(0, 2_000), code.slice(0, 8_000), JSON.stringify(sample ?? {}).slice(0, 2_000)],
  );

  const tool = (await listDynamic(input.userId)).find((entry) => entry.name === name);
  return { ok: true, tool: tool ?? { id, name, description, params: input.params ?? {}, code, sample: JSON.stringify(sample), uses: 0 }, test: tested };
}

export async function dropTool(userId: string, name: string): Promise<boolean> {
  const clean = (name ?? "").trim().toLowerCase();
  const rows = await query<{ id: string }>(`delete from ${t("custom_tools")} where user_id = $1 and name = $2 returning id`, [userId, clean]).catch(() => []);
  return rows.length > 0;
}

export async function runDynamic(tool: DynamicTool, args: Record<string, unknown>, userId: string): Promise<{ ok: boolean; forModel: string; summary: string }> {
  const result = await runJs(tool.code, { args, timeoutMs: 4_000 });
  await query(`update ${t("custom_tools")} set uses = uses + 1 where user_id = $1 and name = $2`, [userId, tool.name]).catch(() => undefined);
  return {
    ok: result.ok,
    forModel: `TOOL ${tool.name} (written by you earlier for this account)\n${runText(result)}\n\n(That is the real output. Use it in your answer; if it is wrong, fix the tool with make_tool and run it again.)`,
    summary: `${tool.name} · ${result.ms} ms · ${result.ok ? "ok" : "failed"}`,
  };
}

/** The block the model reads: its own tools, with the arguments each one takes. */
export function dynamicPrompt(tools: DynamicTool[]): string {
  if (!tools.length) return "";
  const lines = tools.map((tool) => {
    const params = Object.keys(tool.params);
    return `- ${tool.name} ${params.length ? `{${params.map((key) => `"${key}": ${tool.params[key]}`).join(", ")}}` : "{}"}\n  ${tool.description}`;
  });
  return `\nTOOLS THIS ACCOUNT ALREADY BUILT (they run in the sandbox — call them like any other tool)\n${lines.join("\n")}\nRULES FOR THESE: when one of them answers the question, CALL IT — do not do the same arithmetic or parsing in your head. When the user names one ("use tva_ma"), you must actually call it and answer from its output. Do not build a second tool that does what one of these already does.\n`;
}
