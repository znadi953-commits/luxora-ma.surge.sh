/* Workflows (/flow) — Dify's idea (github.com/langgenius/dify) on this site's free tools:
   a list of steps run top to bottom, each one's result available to the next ones as a
   {{variable}}. Built natively; no Dify code. Saved in this browser. */

/* The four networks are step kinds of their own, the way a node-based tool treats an integration:
   one tile, one icon, one settings panel — not a generic "HTTP request" the client has to program. */
export type SocialKind = "facebook" | "telegram" | "x" | "instagram";

export type StepKind = "input" | "llm" | "web" | "knowledge" | "code" | "if" | "template" | "image" | "output" | SocialKind;

export type InputField = { key: string; label: string; value: string; long?: boolean };

export type Step = {
  id: string;
  kind: StepKind;
  name: string;
  /* input */
  fields?: InputField[];
  /* llm */
  model?: string;
  system?: string;
  prompt?: string;
  temperature?: number;
  /* web */
  mode?: "read" | "search";
  /* web / knowledge / image / template / output / code: the text it works on */
  text?: string;
  /* knowledge */
  base?: string;
  topK?: number;
  /* code */
  code?: string;
  /* if */
  left?: string;
  op?: "contains" | "not_contains" | "equals" | "not_equals" | "empty" | "not_empty" | "gt" | "lt";
  right?: string;
  otherwise?: "stop" | "skip1" | "skip2" | "skip3";
  /* image */
  ratio?: string;
  /* social (facebook | telegram | x | instagram): the words, who receives them, and the key that
     sends them. The key is typed by the user and lives in this browser with the flow — it is never
     written to our database, and a node without one composes the exact request and sends nothing. */
  target?: string;
  token?: string;
  imageUrl?: string;
};

export type Flow = { id: string; name: string; description: string; emoji: string; steps: Step[]; updatedAt: number };

export type StepRun = {
  status: "waiting" | "running" | "done" | "skipped" | "error";
  output?: string;
  error?: string;
  ms?: number;
  via?: string;
};

export const STEP_INFO: Record<StepKind, { icon: string; label: string; hint: string }> = {
  input: { icon: "📝", label: "Inputs", hint: "The fields you fill before running — {{input.key}}" },
  llm: { icon: "🤖", label: "AI (LLM)", hint: "A prompt answered by the free AI Router" },
  web: { icon: "🌐", label: "Web", hint: "Read the links in a text, or search the latest news + Wikipedia" },
  knowledge: { icon: "📚", label: "Knowledge", hint: "The passages of your documents that answer a question" },
  code: { icon: "🧩", label: "Code (JavaScript)", hint: "Transform the variables with a few lines of JavaScript" },
  if: { icon: "🔀", label: "If / else", hint: "Go on only when a condition holds — otherwise stop or skip steps" },
  template: { icon: "🧱", label: "Template", hint: "Assemble text from the variables" },
  image: { icon: "🖼️", label: "Image", hint: "A picture made from a prompt (free image model)" },
  output: { icon: "✅", label: "Output", hint: "What the workflow returns" },
  facebook: { icon: "f", label: "Facebook · page", hint: "A post on a page — page id + page access token" },
  telegram: { icon: "✈", label: "Telegram · bot", hint: "A message from your bot — chat id + bot token" },
  x: { icon: "X", label: "X · post", hint: "A post of 280 characters — user access token" },
  instagram: { icon: "◙", label: "Instagram · media", hint: "A public image + its caption — two calls, IG user id + token" },
};

export function uid(prefix = "s"): string {
  return `${prefix}${Math.random().toString(36).slice(2, 7)}`;
}

export function newStep(kind: StepKind, index: number): Step {
  const id = kind === "input" ? "input" : `${kind}${index}`;
  const name = STEP_INFO[kind].label;
  switch (kind) {
    case "input":
      return { id, kind, name, fields: [{ key: "topic", label: "Topic", value: "" }] };
    case "llm":
      return { id, kind, name, model: "auto", system: "", prompt: "", temperature: 0.7 };
    case "web":
      return { id, kind, name, mode: "search", text: "{{input.topic}}" };
    case "knowledge":
      return { id, kind, name, base: "", text: "{{input.topic}}", topK: 4 };
    case "code":
      return { id, kind, name, code: "// vars holds every result so far, e.g. vars.input.topic or vars.llm2\nreturn String(vars.input.topic || '').toUpperCase();" };
    case "if":
      return { id, kind, name, left: "", op: "not_empty", right: "", otherwise: "stop" };
    case "template":
      return { id, kind, name, text: "" };
    case "image":
      return { id, kind, name, text: "", ratio: "1:1" };
    case "output":
      return { id, kind, name, text: "" };
    case "facebook":
    case "telegram":
    case "x":
    case "instagram":
      return { id, kind, name, text: "", target: "", token: "", imageUrl: "" };
  }
}
