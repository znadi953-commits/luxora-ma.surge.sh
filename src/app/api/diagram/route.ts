import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { allowAttempt } from "@/auth/users";
import { dbConfigured } from "@/db";
import { designRules, diagramSentence, lintMermaid, modelFromGraph, toDrawio, toMermaid } from "@/diagram/model";
import { siteModel, siteSentence } from "@/diagram/site";
import { buildGraph } from "@/understand/graph";

/* POST /api/diagram { repo: "owner/repo" | github link }  or  { site: "mariasnack.ma" | any URL }
 *
 * Two readers, one diagram: a public repository (its own imports, from /understand) or any public
 * website (its pages, links, forms, assets and the third parties it loads, from src/diagram/site.ts).
 * Whichever was asked for, the answer is the same shape — Mermaid (a subgraph per layer, a role on
 * every box, a verb on every edge, one tone set, a click to the source) and a real .drawio file —
 * linted before it is returned, with the findings attached. A diagram that will not render is worse
 * than no diagram, and a diagram that invents a page is worse than both.
 *
 * Keyless: no model call anywhere. The repository mode needs an account (the archive reader is
 * heavier); a website is read with our own fetches, so a visitor gets it, capped per address.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* The count follows the browser, not the address: Moroccan mobile networks put thousands of
   subscribers behind one address, so an address is not a person — and a cap of forty drawings a day
   is a cap a person can hit in ten minutes of curiosity. The cookie says who is drawing (60 a day);
   the address is only there so nobody scripts the reader (240 a day per address). Signing in lifts
   it, because an account is an identity. */
const PER_BROWSER = 60;
const PER_ADDRESS = 240;
const siteSeen = new Map<string, number[]>();

function sketchWho(request: Request): { id: string; fresh: boolean } {
  const cookie = request.headers.get("cookie") ?? "";
  const found = /(?:^|;\s*)zin_sketch=([A-Za-z0-9-]{8,64})/.exec(cookie)?.[1];
  return found ? { id: found, fresh: false } : { id: crypto.randomUUID(), fresh: true };
}

function addressOf(request: Request): string {
  const forwarded = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

async function siteAllowed(request: Request, id: string): Promise<boolean> {
  const address = addressOf(request);
  const day = new Date().toISOString().slice(0, 10);
  if (dbConfigured()) {
    try {
      const mine = await allowAttempt(`sketch:${id}:${day}`, PER_BROWSER, 24 * 60 * 60);
      const network = await allowAttempt(`sketchip:${address}:${day}`, PER_ADDRESS, 24 * 60 * 60);
      return mine && network;
    } catch {
      /* a database hiccup must not block a drawing */
    }
  }
  const now = Date.now();
  const mine = (siteSeen.get(id) ?? []).filter((at) => now - at < 24 * 60 * 60 * 1000);
  if (mine.length >= PER_BROWSER) return false;
  mine.push(now);
  siteSeen.set(id, mine);
  if (siteSeen.size > 5_000) siteSeen.clear();
  return true;
}

/** Every answer about a site carries the cookie that counts the drawings, so the count is stable. */
function withSketch<T extends NextResponse>(answer: T, who: { id: string; fresh: boolean }): T {
  if (who.fresh) {
    answer.cookies.set("zin_sketch", who.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return answer;
}

export async function POST(request: Request) {
  let body: { repo?: string; site?: string; url?: string; maxNodes?: number; maxPackages?: number; maxPages?: number; direction?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Send JSON: {"repo": "owner/repo"} or {"site": "https://site.ma"}.' }, { status: 400 });
  }
  const direction = body.direction === "LR" ? "LR" : "TD";
  /* nothing to draw is a client error whoever is asking — say so before asking for a session */
  if (!(body.site ?? body.url ?? "").trim() && !(body.repo ?? "").trim()) {
    return NextResponse.json({ error: 'Give something to draw: {"site": "https://site.ma"} or {"repo": "owner/repo"}.' }, { status: 400 });
  }

  /* ── a website ─────────────────────────────────────────────────────────── */
  const site = (body.site ?? body.url ?? "").trim();
  if (site && !(body.repo ?? "").trim()) {
    const who = sketchWho(request);
    const user = await requireUser(request);
    if (!(user instanceof Response)) {
      /* signed in: no cap, the account is the identity */
    } else if (!(await siteAllowed(request, who.id))) {
      return withSketch(
        NextResponse.json(
          { error: `That is ${PER_BROWSER} drawings today — the cap that keeps this reader from being a crawler for hire. Sign in to keep going, or try tomorrow.` },
          { status: 429 },
        ),
        who,
      );
    }
    try {
      const read = await siteModel(site, { maxPages: Number(body.maxPages) || undefined });
      const mermaid = toMermaid(read.model, { direction });
      const drawio = toDrawio(read.model);
      return withSketch(NextResponse.json({
        kind: "site",
        repo: read.host,
        site: read.host,
        branch: "",
        mermaid,
        drawio,
        sentence: siteSentence(read),
        findings: [...lintMermaid(mermaid), ...designRules(read.model)],
        stats: read.model.stats,
        groups: read.model.groups.map((group) => ({ layer: group.layer, title: group.title, tone: group.tone, nodes: group.nodes.length })),
        pagesRead: read.pagesRead,
        linksSeen: read.linksSeen,
        robotsBlocked: read.robotsBlocked,
      }), who);
    } catch (error) {
      return withSketch(NextResponse.json({ error: error instanceof Error ? error.message : "That website could not be read." }, { status: 422 }), who);
    }
  }

  /* ── a repository ──────────────────────────────────────────────────────── */
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const repo = (body.repo ?? "").trim();
  if (!repo) return NextResponse.json({ error: "Give a repository (owner/repo) or a website (https://site.ma)." }, { status: 400 });

  try {
    const graph = await buildGraph(repo);
    const slug = `${graph.owner}/${graph.name}`;
    const branch = graph.branch || "main";
    const model = modelFromGraph(graph, {
      maxNodes: Number(body.maxNodes) || undefined,
      maxPackages: Number(body.maxPackages) || undefined,
      href: (path) => `https://github.com/${slug}/blob/${branch}/${path}`,
    });
    const mermaid = toMermaid(model, { direction });
    const drawio = toDrawio(model);
    return NextResponse.json({
      kind: "repo",
      repo: slug,
      branch,
      mermaid,
      drawio,
      sentence: diagramSentence(model),
      findings: [...lintMermaid(mermaid), ...designRules(model)],
      stats: model.stats,
      groups: model.groups.map((group) => ({ layer: group.layer, title: group.title, tone: group.tone, nodes: group.nodes.length })),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "That repository could not be read." }, { status: 422 });
  }
}
