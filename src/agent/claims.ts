/* The discriminator: what in an answer can be checked against what a tool actually returned.
 *
 * The analogy that made this worth writing, from a general explainer of generative models: a GAN is a
 * generator and a discriminator fighting — the generator can produce anything, and it is only worth
 * something because a second, cheaper net says whether the sample is real. A language model in an
 * agent loop is a generator with no such net: it can invent a phone number, a price, a link, and the
 * only thing standing between that and the person is the model's own goodwill.
 *
 * This file is the cheap net. It is deterministic, it needs no model, and it checks the four kinds of
 * claim that a tool result can settle:
 *
 *   LINK    a URL the answer types. The house rule is already "a URL you type must be one a tool
 *           returned" — this is the check that makes the rule real.
 *   MONEY   a figure with a currency (a bare percent is advice, not a claim, and is left alone).
 *   PHONE   a run of digits long enough to be dialled.
 *   EMAIL   an address.
 *
 * What it does NOT do: judge prose. A sentence that is wrong in a way no tool could settle is out of
 * scope, and pretending otherwise would be the same lie in a different costume.
 *
 * The caller decides what to do with the answer: the agent route asks for one repair pass, and if the
 * claim survives, the run says so in its trace instead of hiding it.
 */

export type ClaimKind = "link" | "money" | "phone" | "email";

export type Claim = {
  kind: ClaimKind;
  /** exactly as it appears in the answer, for a repair instruction */
  text: string;
  /** the normalised form used for the comparison */
  key: string;
};

const FENCE = /```[\s\S]*?```/g;
const INLINE = /`[^`\n]*`/g;

/** The answer as it is read, without the code: an identifier inside a fence is not a claim. */
function prose(answer: string): string {
  return (answer ?? "").replace(FENCE, " ").replace(INLINE, " ");
}

const URL_RE = /\bhttps?:\/\/[^\s<>"')\]]+/gi;
const BARE_HOST = /\b(?:www\.)?([a-z0-9][a-z0-9-]{1,62})\.(?:com|ma|org|net|io|ai|dev|app|co|xyz|info|biz|fr|es|de|uk|me|shop|store|online|site|pro)(?:\/[^\s<>"')\]]*)?/gi;
/* currency only, no bare percent: "cut the images by 30%" is advice, not a fact a tool can settle —
   flagging it would train the repair pass to delete good sentences */
const MONEY_RE = /(?:[$€£]\s?\d[\d.,]*|\d[\d.,]*\s?(?:درهم|دراهم|ريال|دولار|يورو|أورو|DH|MAD|USD|EUR))/gi;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){3,5}\d{2,4}/g;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]{2,}/g;

function normUrl(raw: string): string {
  return raw
    .trim()
    .replace(/[.,;:!?)\]»"]+$/, "")
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .toLowerCase()
    .replace(/\/$/, "");
}

function normPhone(raw: string): string {
  return (raw.match(/\d/g) ?? []).join("");
}

function normMoney(raw: string): string {
  return raw.replace(/[^\d]/g, "").replace(/^0+/, "");
}

/**
 * Claims in `answer` that no tool result in `evidence` supports.
 *
 * `allowedHosts` exists for the site's own links (`luxora-sites.vercel.app` and the origin the route
 * already knows) — a link to this studio's own pages is not an invention.
 */
export function unsupportedClaims(answer: string, evidence: string[], allowedHosts: string[] = []): Claim[] {
  const text = prose(answer);
  if (!text.trim()) return [];
  const haystack = `${evidence.join("\n")}\n`.toLowerCase();
  const hayUrl = haystack.replace(/^https?:\/\//gm, "").replace(/^www\./gm, "");
  /* the digits of the evidence with the separators removed: "+212 6 12 34" and "212612 34" are the
     same number, and a phone in the evidence has to count as evidence however it was written */
  const hayDigits = haystack.replace(/\D/g, "");
  const allowed = allowedHosts.map((host) => host.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""));
  const out: Claim[] = [];
  const seen = new Set<string>();

  const push = (kind: ClaimKind, raw: string, key: string) => {
    if (!key || seen.has(`${kind}:${key}`)) return;
    seen.add(`${kind}:${key}`);
    out.push({ kind, text: raw.trim().slice(0, 160), key });
  };

  let rest = text;
  for (const match of text.matchAll(URL_RE)) {
    /* a URL is one claim: take it out of `rest` before any branch, allowed or not, or the bare-host
       pass finds "vercel.app" inside an address that was already cleared */
    const raw = match[0];
    rest = rest.replace(raw, " ");
    const key = normUrl(raw);
    if (!key) continue;
    const host = key.split("/")[0]!;
    if (allowed.some((allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`))) continue;
    if (hayUrl.includes(key) || hayUrl.includes(host)) continue;
    push("link", raw, key);
  }
  for (const match of rest.matchAll(BARE_HOST)) {
    const key = normUrl(match[0]);
    const host = key.split("/")[0]!;
    if (!host.includes(".")) continue;
    if (allowed.some((allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`))) continue;
    if (hayUrl.includes(key) || hayUrl.includes(host)) continue;
    push("link", match[0], key);
  }

  for (const match of text.matchAll(MONEY_RE)) {
    const key = normMoney(match[0]);
    if (!key || key.length < 1) continue;
    /* a bare small integer with no unit ("3 steps") is not a money claim; the regex requires a
       currency mark or a percent, so anything here came with one */
    if (/^\s*[%]?\s*$/.test(key)) continue;
    if (hayDigits.includes(key)) continue;
    push("money", match[0], key);
  }

  for (const match of text.matchAll(PHONE_RE)) {
    const key = normPhone(match[0]);
    if (key.length < 8 || key.length > 15) continue;
    if (hayDigits.includes(key)) continue;
    push("phone", match[0], key);
  }

  for (const match of text.matchAll(EMAIL_RE)) {
    const key = match[0].toLowerCase();
    if (haystack.includes(key)) continue;
    push("email", match[0], key);
  }

  return out;
}

/** The one instruction a repair pass gets. Narrow on purpose: change these and nothing else. */
export function repairInstruction(claims: Claim[]): string {
  const lines = claims.map((claim) => `- (${claim.kind}) ${claim.text}`);
  return [
    "Your answer contains facts that no tool in this run returned:",
    ...lines,
    "",
    "Rewrite the answer once. Either remove each of those, or replace it with what a tool actually returned. When a field has no evidence at all, delete the field — never leave it blank, a dash, or a placeholder, and never keep the label with nothing after it. If a whole line rests on a removed fact, drop the line and say in one short sentence that the studio has no verified contact for it. Do not add new facts, do not add a caveat paragraph, do not explain this instruction — return the corrected answer only, in the same language and the same shape.",
  ].join("\n");
}

/** What the run log says when a claim survives the repair — honest, and never silent. */
export function claimNote(claims: Claim[]): string {
  const kinds = [...new Set(claims.map((claim) => claim.kind))].join(", ");
  return `${claims.length} unverified ${kinds} claim(s) — no tool returned them`;
}
