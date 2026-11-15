import { NextResponse } from "next/server";

import { readCatalog, readSkill, routeGameDev } from "@/gamedev/catalog";

/* /api/gamedev
 *
 *   GET                → the catalogue: every skill, grouped by engine and craft
 *   GET ?path=skills/… → one skill's file, read live from the repository
 *   POST { ask }       → the router: what are you building → which skills
 *
 * The catalogue and the skills belong to gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0).
 * They are read from GitHub at request time and never copied into this project; the page shows the
 * credit and the license next to them.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path");
  if (path) {
    const skill = await readSkill(path);
    if (!skill.ok) return NextResponse.json({ error: skill.error }, { status: 404 });
    return NextResponse.json({
      path: skill.path,
      title: skill.title || skill.path.split("/")[2],
      description: skill.description,
      text: skill.text,
      source: `https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/${skill.path}`,
      license: "Apache-2.0",
    });
  }

  const { skills, live } = await readCatalog();
  const groups = Object.values(
    skills.reduce<Record<string, { id: string; label: string; skills: { name: string; path: string }[] }>>((all, skill) => {
      all[skill.category] ??= { id: skill.category, label: skill.categoryLabel, skills: [] };
      all[skill.category].skills.push({ name: skill.name, path: skill.path });
      return all;
    }, {}),
  );
  return NextResponse.json({
    total: skills.length,
    live,
    groups,
    source: "https://github.com/gamedev-skills/awesome-gamedev-agent-skills",
    license: "Apache-2.0",
    engines: 12,
  });
}

export async function POST(request: Request) {
  let body: { ask?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const ask = String(body.ask ?? "").trim().slice(0, 400);
  if (ask.length < 3) return NextResponse.json({ error: "Write what you are building — a few words is enough." }, { status: 400 });
  const result = await routeGameDev(ask);
  return NextResponse.json(result);
}
