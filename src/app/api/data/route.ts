import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { createProject, dropProject, endpoints, listProjects, listRecords, rotateKey, snippet } from "@/data/store";

/* /api/data — the studio's own side of Zin Data: an account makes a project here and gets the
   endpoint and the snippet a built page calls. The public REST face is /api/data/<slug>. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const projects = await listProjects(user.id);
  const counts = await Promise.all(projects.map((project) => listRecords(project.id, "main", 5)));
  return NextResponse.json({
    projects: projects.map((project, index) => ({
      ...project,
      secret: `${project.secret.slice(0, 7)}…`,
      endpoints: endpoints(project.slug),
      snippet: snippet(project),
      recent: counts[index],
    })),
  });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  let body: { action?: string; name?: string; slug?: string; mode?: string; note?: string; id?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }

  if (body.action === "drop") {
    return NextResponse.json({ removed: await dropProject(user.id, body.id) });
  }
  if (body.action === "rotate") {
    const next = body.id ? await rotateKey(user.id, body.id) : null;
    return NextResponse.json(next ? { key: next } : { error: "No such project." }, { status: next ? 200 : 400 });
  }

  const made = await createProject({ userId: user.id, name: body.name ?? "", slug: body.slug, mode: body.mode === "key" ? "key" : "open", note: body.note });
  if ("error" in made) return NextResponse.json({ error: made.error }, { status: 400 });
  return NextResponse.json({ project: { ...made.project, endpoints: endpoints(made.project.slug), snippet: snippet(made.project) } });
}
