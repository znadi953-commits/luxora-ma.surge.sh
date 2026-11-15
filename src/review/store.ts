/* Nothing irreversible happens without a yes.

   The agent is good at proposing and bad at judging whether it should. So anything that cannot be
   undone cheaply — publishing a page to a live link, saving a tool into the account, opening a
   project that strangers can write to — is written here first, with the exact payload, and waits.

   A pending item is not a message in the chat that can be scrolled past: it is a row, it survives a
   reload, and it sits on /review until someone approves it or rejects it. Approving runs the same
   code the agent would have run; rejecting runs nothing. */

import { query, t } from "@/db";
import { makeTool } from "@/agent/dynamic";
import { publishSite } from "@/router/sites";
import { createProject } from "@/data/store";

export type Kind = "site_publish" | "tool_create" | "data_project";

export type Review = {
  id: string;
  kind: Kind;
  title: string;
  detail: Record<string, unknown>;
  status: "pending" | "approved" | "rejected" | "failed";
  result: string;
  created_at: string;
  decided_at: string | null;
};

const KINDS: Kind[] = ["site_publish", "tool_create", "data_project"];

function id(): string {
  return `rv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** What a kind would do, in one sentence, so the queue is readable without opening anything. */
export function describe(kind: Kind, detail: Record<string, unknown>): string {
  if (kind === "site_publish") {
    const bytes = Buffer.byteLength(String(detail.html ?? ""), "utf8");
    return `Publish “${String(detail.title ?? "a page")}” to a public link (${Math.round(bytes / 1024)} KB).`;
  }
  if (kind === "tool_create") return `Save the tool \`${String(detail.name ?? "?")}\` into this account, so the agent calls it from now on.`;
  return `Create the data project \`${String(detail.slug ?? detail.name ?? "?")}\` — a public endpoint pages can write to.`;
}

export async function propose(input: { userId: string; kind: string; title?: string; detail: Record<string, unknown> }): Promise<{ review: Review } | { error: string }> {
  if (!KINDS.includes(input.kind as Kind)) return { error: `Unknown kind. One of: ${KINDS.join(", ")}.` };
  const kind = input.kind as Kind;
  const pending = await query<{ id: string }>(`select id from ${t("reviews")} where user_id = $1 and status = 'pending' limit 200`, [input.userId]).catch(() => []);
  if (pending.length >= 40) return { error: "There are 40 proposals waiting already — decide some on /review first." };
  const detail = JSON.parse(JSON.stringify(input.detail ?? {})) as Record<string, unknown>;
  const title = (input.title ?? "").trim().slice(0, 120) || describe(kind, detail);
  const rows = await query<Review>(
    `insert into ${t("reviews")} (id, user_id, kind, title, detail) values ($1,$2,$3,$4,$5::jsonb)
     returning id, kind, title, detail, status, result, created_at, decided_at`,
    [id(), input.userId, kind, title, JSON.stringify(detail)],
  ).catch(() => []);
  if (!rows.length) return { error: "The proposal could not be stored." };
  return { review: { ...rows[0], detail } };
}

export async function listReviews(userId: string, status = "pending"): Promise<Review[]> {
  const rows = await query<Review>(
    `select id, kind, title, detail, status, result, created_at, decided_at from ${t("reviews")}
     where user_id = $1 and ($2 = 'all' or status = $2) order by created_at desc limit 60`,
    [userId, status],
  ).catch(() => []);
  return rows.map((row) => ({ ...row, detail: (typeof row.detail === "string" ? JSON.parse(row.detail) : row.detail) as Record<string, unknown> }));
}

/** Approve: run it, for real, and keep what came back. One decision, one execution. */
export async function approve(userId: string, reviewId: string): Promise<{ ok: boolean; result: string; review?: Review }> {
  const rows = await query<Review>(`select id, kind, title, detail, status, result, created_at, decided_at from ${t("reviews")} where user_id = $1 and id = $2 limit 1`, [userId, reviewId]).catch(() => []);
  const review = rows[0];
  if (!review) return { ok: false, result: "No such proposal." };
  if (review.status !== "pending") return { ok: false, result: `Already ${review.status}.` };
  const detail = (typeof review.detail === "string" ? JSON.parse(review.detail) : review.detail) as Record<string, unknown>;

  let result = "";
  let status: Review["status"] = "approved";
  try {
    if (review.kind === "site_publish") {
      const siteId = await publishSite(String(detail.html ?? ""));
      result = `/p/${siteId}`;
    } else if (review.kind === "tool_create") {
      const made = await makeTool({
        userId,
        name: String(detail.name ?? ""),
        description: String(detail.description ?? ""),
        params: (detail.params ?? {}) as Record<string, string>,
        code: String(detail.code ?? ""),
        sample: detail.sample ?? {},
      });
      if (!made.ok) throw new Error(made.error);
      result = `${made.tool?.name ?? detail.name} saved and tested`;
    } else {
      const made = await createProject({
        userId,
        name: String(detail.name ?? ""),
        slug: typeof detail.slug === "string" ? detail.slug : undefined,
        mode: detail.mode === "key" ? "key" : "open",
        note: typeof detail.note === "string" ? detail.note : "",
      });
      if ("error" in made) throw new Error(made.error);
      result = `/api/data/${made.project.slug}`;
    }
  } catch (error) {
    status = "failed";
    result = error instanceof Error ? error.message.slice(0, 300) : "It failed.";
  }

  await query(`update ${t("reviews")} set status = $3, result = $4, decided_at = now() where user_id = $1 and id = $2`, [userId, reviewId, status, result]).catch(() => undefined);
  return { ok: status === "approved", result };
}

export async function reject(userId: string, reviewId: string, note = ""): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `update ${t("reviews")} set status = 'rejected', result = $3, decided_at = now() where user_id = $1 and id = $2 and status = 'pending' returning id`,
    [userId, reviewId, note.slice(0, 300)],
  ).catch(() => []);
  return rows.length > 0;
}
