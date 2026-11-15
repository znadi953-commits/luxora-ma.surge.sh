import { NextResponse } from "next/server";

import { DEFAULT_PLUGINS, GROUPS, INSTALL_STEPS, PICKS, THEMES, buildZshrc, readCatalog } from "@/agent/shellkit";

/* /api/shell — the shell kit: the live catalogue of oh-my-zsh plugins and themes, the curated
   picks, and the .zshrc this site generates. No account needed: it is a text file, not data of
   anyone's, and a person deciding whether to sign up should be able to read it. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const cat = await readCatalog();
  return NextResponse.json({
    ok: cat.ok,
    note: cat.note,
    plugins: cat.plugins,
    themes: cat.themes,
    picks: PICKS,
    groups: GROUPS,
    themesCurated: THEMES,
    defaults: DEFAULT_PLUGINS,
    installs: INSTALL_STEPS,
    zshrc: buildZshrc({}),
    counts: { plugins: cat.plugins.length, themes: cat.themes.length },
  });
}

export async function POST(request: Request) {
  let body: { plugins?: string[]; theme?: string; name?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  /* whitelist: a plugin name is a name, not a line of shell. The file is pasted into a terminal,
     so nothing from the request reaches it unfiltered. */
  const wanted = Array.isArray(body.plugins) ? body.plugins : DEFAULT_PLUGINS;
  const safe = wanted.map((name) => String(name).toLowerCase()).filter((name) => /^[a-z0-9_.-]{1,40}$/.test(name)).slice(0, 40);
  return NextResponse.json({ zshrc: buildZshrc({ plugins: safe, theme: body.theme, name: body.name }) });
}
