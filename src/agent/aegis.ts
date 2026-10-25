/* Proof before "done" — the Aegis discipline (MIT, © 2025 Jesse Vincent), made runnable.

   Aegis' point is that an agent should not report success from reading its own diff: it runs a
   fresh check, states what that check covered, what it did not, the residual risk and a
   confidence grade. Zin builds pages, films and decks, so the checks here are the ones that can
   be observed on the artifact itself: structure, accessibility, honest content, dead links, and
   whether the page is actually reachable. Deterministic, no model, no key. */

export type ProofCheck = { id: string; label: string; ok: boolean; detail: string };

export type Proof = {
  ok: true;
  target: string;
  checks: ProofCheck[];
  passed: number;
  failed: number;
  covered: string[];
  uncovered: string[];
  residualRisk: string;
  confidence: "A" | "B" | "C";
  text: string;
};

const UA = "Mozilla/5.0 (compatible; ZinProof/1.0; +https://luxora-studio-blush.vercel.app)";

/** Tags that never need a closing partner. */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

function unclosedTags(html: string): string[] {
  const body = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/gi, "<script></script>").replace(/<style[\s\S]*?<\/style>/gi, "<style></style>");
  const stack: string[] = [];
  const broken: string[] = [];
  for (const match of body.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g)) {
    const closing = match[1] === "/";
    const tag = match[2].toLowerCase();
    const selfClosed = /\/\s*$/.test(match[3] ?? "");
    if (VOID.has(tag) || selfClosed) continue;
    if (!closing) stack.push(tag);
    else {
      const at = stack.lastIndexOf(tag);
      if (at === -1) broken.push(`</${tag}> with no opening`);
      else stack.splice(at, 1);
    }
  }
  return [...stack.map((tag) => `<${tag}> never closed`), ...broken].slice(0, 8);
}

function structural(html: string): ProofCheck[] {
  const checks: ProofCheck[] = [];
  const add = (id: string, label: string, ok: boolean, detail: string) => checks.push({ id, label, ok, detail });
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? "";
  const description = /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ?? "";
  const viewport = /<meta[^>]+name=["']viewport["'][^>]*width\s*=\s*device-width/i.test(html);
  const lang = /<html[^>]+\blang\s*=/i.test(html);
  const images = html.match(/<img\b[^>]*>/gi) ?? [];
  const missingAlt = images.filter((tag) => !/\balt\s*=/i.test(tag)).length;
  const buttons = [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)];
  const namelessButtons = buttons.filter((match) => !match[1].replace(/<[^>]+>/g, "").trim() && !/aria-label\s*=/i.test(match[0])).length;
  const inputs = html.match(/<(input|select|textarea)\b[^>]*>/gi) ?? [];
  const unlabelled = inputs.filter((tag) => !/aria-label|aria-labelledby|type\s*=\s*["']?(hidden|submit|button|checkbox|radio)/i.test(tag)).length;
  const ids = [...html.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index).slice(0, 5);
  const unclosed = unclosedTags(html);
  const lorem = /lorem ipsum|dolor sit amet|your text here|TODO:|FIXME|placeholder text/i.test(html.replace(/placeholder="[^"]*"/gi, ""));
  const emptyLinks = (html.match(/href\s*=\s*["']#["']/gi) ?? []).length;
  const httpAssets = (html.match(/(?:src|href)\s*=\s*["']http:\/\//gi) ?? []).length;
  const inlineHandlers = (html.match(/\son[a-z]+\s*=\s*["']/gi) ?? []).length;
  const responsive = /@media[^{]*\((?:max|min)-width/i.test(html);
  const localhost = /localhost|127\.0\.0\.1/.test(html);

  add("doctype", "Doctype + html element", /^<!doctype html/i.test(html.trim()), "The page must declare itself.");
  add("lang", "Language declared", lang, lang ? "" : "Add lang to <html>.");
  add("title", "Title present", title.length >= 4, title ? `“${title.slice(0, 90)}”` : "No <title>.");
  add("description", "Meta description", description.length >= 20, description ? `${description.length} characters.` : "No description.");
  add("viewport", "Mobile viewport", viewport, viewport ? "" : "Add width=device-width.");
  add("structure", "Tags closed in order", unclosed.length === 0, unclosed.length ? unclosed.join("; ") : "Every tag has its partner.");
  add("ids", "No duplicate ids", duplicateIds.length === 0, duplicateIds.length ? `Repeated: ${duplicateIds.join(", ")}` : "Unique.");
  add("alt", "Images described", images.length === 0 || missingAlt === 0, `${images.length} images, ${missingAlt} without alt.`);
  add("buttons", "Buttons have a name", namelessButtons === 0, namelessButtons ? `${namelessButtons} icon-only button(s) without aria-label.` : "Every button says what it does.");
  add("labels", "Inputs labelled", unlabelled === 0, unlabelled ? `${unlabelled} field(s) without a label.` : "Every field labelled.");
  add("honest", "No placeholder content", !lorem, lorem ? "Lorum/TODO/placeholder text found — that is not a finished page." : "Real text.");
  add("links", "No empty links", emptyLinks === 0, emptyLinks ? `${emptyLinks} href="#" link(s).` : "Links go somewhere.");
  add("https", "No http:// assets", httpAssets === 0, httpAssets ? `${httpAssets} asset(s) over plain http.` : "All https or relative.");
  add("handlers", "No inline handlers", inlineHandlers === 0, inlineHandlers ? `${inlineHandlers} inline on* attribute(s).` : "Handlers in script.");
  add("responsive", "Responsive rules", responsive || viewport, responsive ? "Has a media query." : "No media query — check it on a phone.");
  add("local", "Nothing points at localhost", !localhost, localhost ? "localhost appears in the page." : "Clean.");
  return checks;
}

async function reachable(url: string): Promise<ProofCheck[]> {
  const checks: ProofCheck[] = [];
  const add = (id: string, label: string, ok: boolean, detail: string) => checks.push({ id, label, ok, detail });
  const started = Date.now();
  const response = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15_000), cache: "no-store" }).catch(() => null);
  if (!response) {
    add("reach", "The page answers", false, "No answer at all — the address is wrong or the server refused.");
    return checks;
  }
  const ms = Date.now() - started;
  const type = response.headers.get("content-type") ?? "";
  add("reach", "The page answers", response.ok, `HTTP ${response.status} in ${ms} ms, ${type || "no content-type"}.`);
  add("speed", "First answer under 1.5 s", ms < 1500, `${ms} ms.`);

  if (/html/i.test(type)) {
    const html = (await response.text().catch(() => "")).slice(0, 1_500_000);
    const links = [...new Set([...html.matchAll(/<a\b[^>]+href\s*=\s*["'](https?:\/\/[^"']+|\/[^"'#]*)["']/gi)].map((match) => match[1]))].slice(0, 8);
    const images = [...new Set([...html.matchAll(/<img\b[^>]+src\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]))]
      .filter((src) => !src.startsWith("data:"))
      .slice(0, 6);
    const resolve = (raw: string) => new URL(raw, url).toString();
    const probe = async (target: string): Promise<{ target: string; status: number }> => {
      const answer = await fetch(resolve(target), { method: "HEAD", headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(8_000) }).catch(() => null);
      return { target, status: answer?.status ?? 0 };
    };
    const [linkResults, imageResults] = await Promise.all([Promise.all(links.map(probe)), Promise.all(images.map(probe))]);
    const deadLinks = linkResults.filter((result) => result.status === 0 || result.status >= 400);
    const deadImages = imageResults.filter((result) => result.status === 0 || result.status >= 400);
    add("dead-links", "Internal links live", deadLinks.length === 0, linkResults.length ? `${linkResults.length} checked, ${deadLinks.length} dead${deadLinks.length ? `: ${deadLinks.slice(0, 3).map((result) => result.target).join(", ")}` : ""}` : "No links found to check.");
    add("dead-images", "Images load", deadImages.length === 0, imageResults.length ? `${imageResults.length} checked, ${deadImages.length} broken.` : "No remote images found.");
  }
  return checks;
}

export async function prove(input: { url?: string; html?: string; note?: string }): Promise<Proof | { ok: false; error: string }> {
  const html = (input.html ?? "").trim();
  const url = (input.url ?? "").trim();
  if (!html && !url) return { ok: false, error: "Give the page: a URL to open, or the HTML itself." };
  if (url && !/^https?:\/\//i.test(url)) {
    if (!url.includes(".")) return { ok: false, error: "That is not a URL." };
  }
  const target = html ? "the HTML you handed over" : /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const checks: ProofCheck[] = [];

  if (html) {
    checks.push(...structural(html));
    checks.push({
      id: "size",
      label: "Weight is reasonable",
      ok: html.length < 400_000,
      detail: `${Math.round(html.length / 1024)} KB of HTML/CSS/JS.`,
    });
  } else {
    checks.push(...(await reachable(target)));
    const response = await fetch(target, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15_000), cache: "no-store" }).catch(() => null);
    const body = response && /html/i.test(response.headers.get("content-type") ?? "") ? (await response.text().catch(() => "")).slice(0, 1_500_000) : "";
    if (body) checks.push(...structural(body));
  }

  const passed = checks.filter((check) => check.ok).length;
  const failed = checks.length - passed;

  const covered = [
    html ? "structure of the page you handed over" : "the page as a visitor's browser receives it",
    "accessibility basics (labels, alt, button names, language)",
    "honest content (placeholders, dead links, broken images)",
    html ? "weight" : "reachability and speed",
  ];
  const uncovered = [
    "how it looks: spacing, contrast and typography need eyes (or a screenshot)",
    "behaviour behind a click, a form post or a payment",
    "anything behind a login or a JavaScript render",
  ];
  if (input.note) uncovered.push(input.note);

  const confidence: Proof["confidence"] = failed === 0 ? (html ? "A" : "B") : failed <= 2 ? "B" : "C";
  const residualRisk =
    failed === 0
      ? html
        ? "Structure and content are checked; the look and the interaction are not."
        : "It serves and its structure holds; behaviour behind clicks is not verified."
      : `${failed} check${failed === 1 ? "" : "s"} failing — the page is not finished until they pass.`;

  const text = [
    `Proof for ${target}`,
    `${passed} passed, ${failed} failed. Confidence ${confidence}.`,
    failed ? `To fix:\n${checks.filter((check) => !check.ok).map((check) => `- ${check.label}: ${check.detail}`).join("\n")}` : "Nothing failed.",
    `Covered: ${covered.join(" · ")}`,
    `Not covered: ${uncovered.join(" · ")}`,
    `Residual risk: ${residualRisk}`,
  ].join("\n");

  return { ok: true, target, checks, passed, failed, covered, uncovered, residualRisk, confidence, text };
}
