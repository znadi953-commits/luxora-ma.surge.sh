import { createHash } from "node:crypto";

import { query, t } from "@/db";

/* Standing rules — the small part of memory that has to apply to every run.
 *
 * `mind_notes` holds what the account taught the agent (a formation, a price list, a brand voice):
 * documents, searched by the words of the question at hand. That is the wrong shape for the other
 * half of learning, the corrections — "always answer me in Darija", "never put a logo on my
 * pictures", "free only, no payments", "do not call it a penetration test". Those are not
 * documents to search; they are rules that must be in front of the agent from the first step of
 * every job, whether or not the question mentions them.
 *
 * Two ideas borrowed from projects that got this right, and written here in our own code:
 *
 *   · Beacon/Engram (agent memory): a correction becomes knowledge that future sessions reuse —
 *     but only after a person approves it. Nothing the agent decides on its own becomes law.
 *   · gh-aw (safe outputs): the model never writes directly. It proposes; a narrow, validated
 *     write behind the account's own session applies it. So a wrong guess costs one line in a
 *     proposal list, not a rule the account cannot explain.
 *
 * Hence three states and no more: `proposed` (the agent heard a correction), `active` (the owner
 * said yes — injected into every run), `retired` (the owner turned it off; kept, not deleted, so
 * the same correction does not come back tomorrow as if it were new). */

export type RuleKind = "style" | "constraint" | "fact";
export type RuleStatus = "proposed" | "active" | "retired";

export type Rule = {
  id: string;
  text: string;
  kind: RuleKind;
  status: RuleStatus;
  source: string;
  created_at: string;
  approved_at: string | null;
};

const MAX_RULES = 40;
const MAX_TEXT = 240;
const MIN_TEXT = 8;

/* Words that only say "this is not small talk" — they carry no order of their own, so they come
 * off. The order words themselves ("always", "never", "dima", "jamais") stay: they ARE the rule. */
const OPENERS =
  /^(please\s+|pls\s+|sorry\s+)?(remember that|remember|note that|note|keep in mind|bear in mind|from now on|going forward|in future|for next time|mn daba|men daba|ba3d men daba|من الآن فصاعدا|تذكر|تذكري)\b[\s,:–-]*/i;

/** The rule as it should read on its own: no "from now on", no quotes around it, no trailing
 *  politeness. A rule that only makes sense with the sentence before it is not a rule. */
export function cleanRule(text: string): string {
  let out = String(text ?? "").trim();
  /* strip up to three openers stacked by a chatty model: "please remember, from now on: …" */
  for (let pass = 0; pass < 3; pass += 1) {
    const next = out.replace(OPENERS, "").trim();
    if (next === out) break;
    out = next;
  }
  out = out
    .replace(/^["'“”‘’`*_>\s-]+|["'“”‘’`*_\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (out.length > MAX_TEXT) out = `${out.slice(0, MAX_TEXT - 1).trimEnd()}…`;
  return out;
}

/** Two ways of saying the same rule must not become two rules. */
export function ruleKey(text: string): string {
  const normal = cleanRule(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return createHash("sha1").update(normal).digest("hex").slice(0, 20);
}

/** A question is not a rule, and a two-word fragment is not one either. */
export function isUsableRule(text: string): boolean {
  const clean = cleanRule(text);
  if (clean.length < MIN_TEXT || clean.length > MAX_TEXT) return false;
  if (/^(what|why|how|who|when|where|chno|3lach|kifach|kifach|ach|شحال|كيفاش)\b/i.test(clean) && clean.endsWith("?")) return false;
  return clean.split(" ").length >= 2;
}

/** The order they are injected in: a rule the owner confirmed outranks a proposal, and the most
 *  recently confirmed comes first so an older rule does not crowd out the one just given. */
export function rankRules(rules: Rule[], limit = 12): Rule[] {
  const weight = (rule: Rule) => (rule.status === "active" ? 2 : rule.status === "proposed" ? 1 : 0);
  return [...rules]
    .filter((rule) => rule.status !== "retired")
    .sort((a, b) => {
      const byWeight = weight(b) - weight(a);
      if (byWeight !== 0) return byWeight;
      return new Date(b.approved_at ?? b.created_at).getTime() - new Date(a.approved_at ?? a.created_at).getTime();
    })
    .slice(0, Math.max(1, limit));
}

/** What the agent is given at the start of every run. Active rules are orders; proposals are
 *  questions for the person, kept clearly separate so a guess is never obeyed as an order. */
export function formatRules(rules: Rule[], limit = 12): string {
  const ranked = rankRules(rules, limit);
  const active = ranked.filter((rule) => rule.status === "active");
  const proposed = ranked.filter((rule) => rule.status === "proposed");
  const parts: string[] = [];
  if (active.length) {
    parts.push(
      `STANDING RULES THIS OWNER CONFIRMED (obey them in every answer; they outrank your defaults — if one conflicts with the request, say so in a line instead of silently breaking it):\n${active
        .map((rule, index) => `${index + 1}. ${rule.text}`)
        .join("\n")}`,
    );
  }
  if (proposed.length) {
    parts.push(
      `RULES YOU PROPOSED AND THEY HAVE NOT CONFIRMED (do not treat them as orders; if one is clearly relevant, ask once: keep it?):\n${proposed
        .map((rule) => `- ${rule.text} [id ${rule.id}]`)
        .join("\n")}`,
    );
  }
  return parts.join("\n\n");
}

/** One line for the person after the agent saved something: what it is, and what it needs. */
export function ruleReceipt(rule: Rule, existed: boolean): string {
  if (existed) return `That rule is already saved (“${rule.text}”, ${rule.status}).`;
  return rule.status === "active"
    ? `Kept as a standing rule: “${rule.text}”. It goes into every later run.`
    : `Proposed as a standing rule: “${rule.text}”. It is not in force until you confirm it.`;
}

/** Agreement, and nothing else: "yes", "wakha", "khliha", "ok!", "sir". Deliberately strict — a
 *  sentence that agrees and also asks for something else is not a plain yes, and nothing here
 *  activates a rule on a guess. */
export function isPlainYes(text: string): boolean {
  const clean = String(text ?? "")
    .toLowerCase()
    .replace(/[`*_()[\]"'“”‘’.,!?…]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || clean.length > 40) return false;
  return /^(yes|yeah|yep|yup|ok|okay|okey|sure|fine|go ahead|confirm|confirmed|keep it|save it|do it|oui|d accord|na3am|nam|wakha|wakha khliha|khliha|sir|safi|ayeh|بصح|واخا|نعم|خلها|احفظها)$/.test(clean);
}

/** The proposal a plain yes is answering, when there is exactly one. Two waiting proposals and a
 *  bare "yes" is a question, not an instruction. */
export async function soleProposal(userId: string): Promise<Rule | null> {
  const rows = await query<Rule>(
    `select id, text, kind, status, source, created_at, approved_at
       from ${t("mind_rules")} where user_id = $1 and status = 'proposed'
       order by created_at desc limit 2`,
    [userId],
  ).catch(() => [] as Rule[]);
  return rows.length === 1 ? rows[0] : null;
}

export type RuleKindGuess = RuleKind;

/** Which kind a rule is, guessed from its words — only used to label it, never to decide whether
 *  to obey it. */
export function guessKind(text: string): RuleKind {
  const clean = cleanRule(text).toLowerCase();
  /* how to speak and write first: "always answer in Darija" is a style rule with an "always" in it,
     not a constraint */
  if (/darija|arabic|arabe|français|french|english|anglais|language|tone|style|write|answer|short|long|bullets|kтеб|ktb/.test(clean)) return "style";
  if (/always|never|only|dima|jamais|ab3d|bla|without|no |do not|don't|toujours|avoid/.test(clean)) return "constraint";
  return "fact";
}

export async function listRules(userId: string): Promise<Rule[]> {
  const rows = await query<Rule & { reused: boolean }>(
    `select id, text, kind, status, source, created_at, approved_at
       from ${t("mind_rules")} where user_id = $1 order by created_at desc limit ${MAX_RULES}`,
    [userId],
  ).catch(() => [] as Rule[]);
  return rows;
}

/** Only the rules that are in force, cheap enough to fetch on every run. */
export async function activeRules(userId: string, limit = 12): Promise<Rule[]> {
  const rows = await query<Rule>(
    `select id, text, kind, status, source, created_at, approved_at
       from ${t("mind_rules")} where user_id = $1 and status = 'active'
       order by approved_at desc nulls last, created_at desc limit ${Math.max(1, Math.min(24, limit))}`,
    [userId],
  ).catch(() => [] as Rule[]);
  return rows;
}

/** The model can only propose. Approval is a separate call made on the owner's session. */
export async function proposeRule(input: {
  userId: string;
  text: string;
  kind?: RuleKind;
  source?: string;
}): Promise<{ rule: Rule | null; existed: boolean; reason?: string }> {
  const text = cleanRule(input.text);
  if (!isUsableRule(text)) return { rule: null, existed: false, reason: "That is too short (or a question) to be a rule. Write it as an order: “always …”, “never …”." };
  const key = ruleKey(text);
  const rows = await query<Rule & { reused: boolean }>(
    `insert into ${t("mind_rules")} (id, user_id, text, kind, status, source, rule_key)
     values ($1,$2,$3,$4,'proposed',$5,$6)
     on conflict (user_id, rule_key) do update set text = excluded.text,
       status = case when ${t("mind_rules")}.status = 'retired' then 'proposed' else ${t("mind_rules")}.status end
     returning id, text, kind, status, source, created_at, approved_at, (xmax <> 0) as reused`,
    [`r_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, input.userId, text, input.kind ?? guessKind(text), (input.source ?? "chat").slice(0, 40), key],
  ).catch(() => [] as (Rule & { reused: boolean })[]);
  const row = rows[0];
  if (!row) return { rule: null, existed: false, reason: "The rules table is not reachable right now." };
  /* keep the shelf small: the oldest proposed rules fall off first */
  await query(
    `delete from ${t("mind_rules")} where user_id = $1 and status = 'proposed' and id not in (
       select id from ${t("mind_rules")} where user_id = $1 order by created_at desc limit ${MAX_RULES})`,
    [input.userId],
  ).catch(() => null);
  return { rule: row, existed: Boolean(row.reused) };
}

/** The owner says yes. Scoped to their own rows by construction. */
export async function approveRule(userId: string, idOrText: string): Promise<Rule | null> {
  const wanted = idOrText.trim();
  const rows = await query<Rule>(
    `update ${t("mind_rules")}
        set status = 'active', approved_at = now()
      where user_id = $1 and status <> 'retired'
        and (id = $2 or rule_key = $3)
      returning id, text, kind, status, source, created_at, approved_at`,
    [userId, wanted, ruleKey(wanted)],
  ).catch(() => [] as Rule[]);
  if (rows[0]) return rows[0];
  /* no proposal with that id or wording: confirm the newest one waiting, which is what "yes" means
     in a conversation */
  const fallback = await query<Rule>(
    `update ${t("mind_rules")} set status = 'active', approved_at = now()
      where user_id = $1 and id = (
        select id from ${t("mind_rules")} where user_id = $1 and status = 'proposed'
         order by created_at desc limit 1)
      returning id, text, kind, status, source, created_at, approved_at`,
    [userId],
  ).catch(() => [] as Rule[]);
  return fallback[0] ?? null;
}

/** Deleting the account deletes its lawbook. Kept separate from `retire` on purpose: retiring is
 *  the owner turning a rule off, this is the rule ceasing to exist. */
export async function forgetAll(userId: string): Promise<number> {
  const rows = await query<{ id: string }>(`delete from ${t("mind_rules")} where user_id = $1 returning id`, [userId]).catch(
    () => [] as { id: string }[],
  );
  return rows.length;
}

export async function retireRule(userId: string, idOrText: string): Promise<Rule | null> {
  const wanted = idOrText.trim();
  const rows = await query<Rule>(
    `update ${t("mind_rules")} set status = 'retired'
      where user_id = $1 and (id = $2 or rule_key = $3)
      returning id, text, kind, status, source, created_at, approved_at`,
    [userId, wanted, ruleKey(wanted)],
  ).catch(() => [] as Rule[]);
  return rows[0] ?? null;
}
