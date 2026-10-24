import hooks from "./data/hooks.json";
import rubric from "./data/rubric.json";
import slop from "./data/slop.json";
import { SKILL_TEXTS } from "./skills-data";
import { EMPTY_VOICE, VOICE_FIELDS, type LanguageId, type SkillId, type VoiceProfile } from "./skills";

/* System prompts for the Insta page: one skill of instagram-agent-skill (MIT)
   as written for coding agents, plus an adapter for this web app — the page
   runs the pack's checking tools itself (ported to TypeScript) on the fenced
   blocks the model writes, so the model never makes up their scores. Server
   only. */

const ADAPTER = `You are running ONE skill of the "Instagram agent skill" pack inside Insta Studio, a web app. The skill below was written for a coding agent; here is what is different:

- You cannot run scripts, read or write files, browse the web or log anything. Where the skill says to run hookscore.py, beats.py, caption.py, humanize.py, detect.py or swipe.py, do not run them and NEVER invent their numbers: this app runs those exact checks itself on your fenced blocks and shows the scores next to your answer. In receipts, write "scores in the app" where a tool's number would go.
- Put the checkable parts in fenced blocks with these exact names (several blocks are fine):
  \`\`\`hooks    the spoken hook options, one per line — no numbering, no quotes, no labels
  \`\`\`script   the spoken script, one beat per line, exactly the words to say
  \`\`\`caption  one complete caption, exactly as it will be pasted (hashtags included)
  \`\`\`text     any other copy-ready text: on-screen cards, slides, story frames, comments, replies, DMs, bio lines
  Everything else (explanations, tables, the plan) is normal text around the blocks.
- Where the skill reads ~/.claude/instagram/voice.md, use the VOICE PROFILE below. When it is empty, infer the voice from the user's message, write the draft anyway, and add one line saying that filling "My voice" in the app makes drafts sound like them. Do not stop to ask for three reels.
- swipe.md, log.md and plan.md do not exist here: skip those steps. Never ask the user to reply "yes" to log anything. Nothing is ever posted from here.
- Ask a question instead of writing only when there is no usable idea at all. Otherwise write the draft and leave {{your number}} where a real figure is needed — never invent numbers, clients or results.
- Write like a person: no em dashes, none of the stock AI words (delve, leverage, game-changer, unlock, elevate, seamless, journey, landscape, tapestry, testament…), contractions where the language has them.`;

const LANGUAGE_RULES: Record<LanguageId, string> = {
  auto: "Write the post itself (hooks, script, caption, texts) in the language and script the user writes in. Explanations in the same language.",
  "darija-latin":
    "Write the post itself (hooks, script, caption, texts) in Moroccan Darija with Latin letters, the way Moroccan creators type it: 3 for ع, 7 for ح, 9 for ق, 2 for ء, 5 or kh for خ, gh for غ, ch for ش (kifach, 3afak, bzaf, safi, wakha). French words are fine where Moroccans use them. Explanations in the same Darija.",
  "darija-arabic":
    "Write the post itself (hooks, script, caption, texts) in Moroccan Darija with Arabic letters (كيفاش، بزاف، صافي، واخا), not in Modern Standard Arabic. Explanations in the same Darija.",
  french: "Write the post itself (hooks, script, caption, texts) in natural spoken French. Explanations in French.",
  arabic: "Write the post itself (hooks, script, caption, texts) in clear Modern Standard Arabic. Explanations in Arabic.",
  english: "Write the post itself (hooks, script, caption, texts) in plain spoken English. Explanations in English.",
};

/* hooks.json without the regexes: what /ig-reel writes from */
function hookFormulas(): string {
  const data = hooks as { rules?: string[]; hooks: Array<{ id: number; name: string; template: string; example: string; on_screen: string; best_for: string; trap: string }> };
  const lines = data.hooks.map(
    (hook) => `#${hook.id} ${hook.name} — template: ${hook.template} | example: ${hook.example} | on screen: ${hook.on_screen} | for: ${hook.best_for} | trap: ${hook.trap}`,
  );
  return `HOOK FORMULAS (hooks.json)\nRules:\n${(data.rules ?? []).map((rule) => `- ${rule}`).join("\n")}\n${lines.join("\n")}`;
}

function profileRubric(): string {
  const data = rubric as { total?: number; note?: string; items: Array<{ id: string; points: number; full_marks: string; common_fail: string }> };
  return `PROFILE RUBRIC (rubric.json, out of ${data.total ?? 100})\n${data.note ?? ""}\n${data.items
    .map((item) => `- ${item.id} (${item.points} pts) full marks: ${item.full_marks} | common fail: ${item.common_fail}`)
    .join("\n")}`;
}

function slopWords(): string {
  const data = slop as { words: Array<{ find: string; replace: string }>; phrases: Array<{ find: string; replace: string }> };
  return `SLOP LEXICON (slop.json) — the app replaces these automatically; never write them:\n${[...data.phrases, ...data.words]
    .map((entry) => `${entry.find} → ${entry.replace || "(delete)"}`)
    .join("; ")}`;
}

const EXTRAS: Partial<Record<SkillId, () => string>> = {
  "ig-reel": hookFormulas,
  "ig-viral": hookFormulas,
  "ig-repurpose": hookFormulas,
  "ig-profile": profileRubric,
  "ig-human": slopWords,
};

export function cleanVoice(input: unknown): VoiceProfile {
  const voice = { ...EMPTY_VOICE };
  if (input && typeof input === "object") {
    for (const field of VOICE_FIELDS) {
      const value = (input as Record<string, unknown>)[field.key];
      if (typeof value === "string") voice[field.key] = value.slice(0, field.long ? 2500 : 400);
    }
  }
  return voice;
}

function voiceBlock(voice: VoiceProfile): string {
  const filled = VOICE_FIELDS.filter((field) => voice[field.key].trim());
  if (!filled.length) return "VOICE PROFILE: (empty — the user has not filled it in yet)";
  return `VOICE PROFILE (voice.md)\n${filled.map((field) => `- ${field.label}: ${voice[field.key].trim()}`).join("\n")}`;
}

export function instaSystemPrompt(skill: SkillId, language: LanguageId, voice: VoiceProfile, extra?: string): string {
  const text = SKILL_TEXTS.find((entry) => entry.id === skill);
  if (!text) throw new Error("Unknown skill");
  return [
    ADAPTER,
    `LANGUAGE: ${LANGUAGE_RULES[language] ?? LANGUAGE_RULES.auto}`,
    voiceBlock(voice),
    extra ? `FROM THE APP\n${extra}` : "",
    `SKILL: /${skill}\n\n${text.body}`,
    EXTRAS[skill]?.() ?? "",
  ]
    .filter(Boolean)
    .join("\n\n---\n\n");
}
