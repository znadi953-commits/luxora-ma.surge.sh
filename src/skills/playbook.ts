/* A skill, as a file the reader owns.
 *
 * The 2026 top-100 list is full of one new genre: superpowers, anthropics/skills, mattpocock/skills,
 * gstack, spec-kit, the Karpathy rules — playbooks written as plain Markdown that an agent loads
 * when the work matches. The lesson worth taking is not any one of those files; it is that a method
 * you can carry is worth more than a method you can only use inside one product.
 *
 * So every brief on /skills leaves as `<id>.md`: front matter an agent can read, the brief itself,
 * the shape of the answer, and how to use it here. No model, no key, no request — the text is
 * already in the browser.
 */

import type { Skill } from "./library";

const AREA_LABEL: Record<Skill["area"], string> = {
  founder: "Founder",
  design: "Design",
  build: "Build",
  learn: "Learn",
  research: "Research",
  arabic: "Arabic",
  documents: "Documents",
};

/** One line for a title that may contain a colon or a quote. */
function yaml(value: string): string {
  return JSON.stringify(value.replace(/\s+/g, " ").trim());
}

export function playbookFileName(skill: Pick<Skill, "id">): string {
  return `${skill.id}.md`;
}

export function playbookMarkdown(skill: Skill): string {
  return [
    "---",
    `name: ${yaml(skill.id)}`,
    `title: ${yaml(skill.name)}`,
    `area: ${yaml(AREA_LABEL[skill.area] ?? skill.area)}`,
    `when: ${yaml(skill.when)}`,
    `returns: ${yaml(skill.output)}`,
    "source: Zin — https://luxora-studio-blush.vercel.app/skills",
    "---",
    "",
    `# ${skill.name}`,
    "",
    `**Use it when** ${skill.when}`,
    "",
    `**It returns** ${skill.output}`,
    "",
    "## The brief",
    "",
    skill.brief.trim(),
    "",
    "## How to use this file",
    "",
    "- In Zin: open the Agent, or the Chat, and either name the skill (`use the " + skill.id + " skill on …`) or paste this whole file as the instruction.",
    "- In another tool: point it at this file as the system prompt or the task brief. Nothing in it depends on Zin.",
    "- Keep it in the repository you are working in, next to the code it describes, so the method travels with the project instead of living in a chat tab.",
    "",
    "## What a good answer looks like",
    "",
    `- It is judged against the brief above, not against how confident it sounds.`,
    `- It states what it produced, and what it could not do.`,
    `- ${skill.output}`,
    "",
    "---",
    "",
    "Written for Zin. Copy it, edit it, keep it — it is yours.",
    "",
  ].join("\n");
}

/** Every brief in one file, for somebody who wants the whole shelf. */
export function playbooksMarkdown(skills: Skill[], when = new Date()): string {
  const stamp = when.toISOString().slice(0, 10);
  const head = [
    "# Zin — the skill shelf",
    "",
    `${skills.length} briefs, exported ${stamp}. Each one is also on its own as \`<id>.md\`.`,
    "",
    "Use one by naming it (`use the <id> skill on …`) or by pasting its section as the instruction.",
    "",
    "## Index",
    "",
    ...skills.map((skill) => `- **${skill.name}** (\`${skill.id}\`, ${AREA_LABEL[skill.area] ?? skill.area}) — ${skill.when}`),
    "",
  ];
  const body = skills.flatMap((skill) => ["---", "", `## ${skill.name} (\`${skill.id}\`)`, "", `*When:* ${skill.when}`, "", `*Returns:* ${skill.output}`, "", skill.brief.trim(), ""]);
  return [...head, ...body].join("\n");
}

export function shelfFileName(when = new Date()): string {
  return `zin-skills-${when.toISOString().slice(0, 10)}.md`;
}
