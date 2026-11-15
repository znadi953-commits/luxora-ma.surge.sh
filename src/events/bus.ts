import { dbConfigured, one, query, t } from "@/db";

/* Le bus d'événements — le trou « scheduling » de l'article, réduit à ce qu'un plan Hobby peut tenir.
 *
 * Ce que l'article demande : des déclencheurs conditionnels plutôt qu'un cron, de l'idempotence, et
 * de la contre-pression. Ce que ce fichier donne, sans file ni broker :
 *
 *   · `emit(id, …)`      un événement a un identifiant déterministe (« quote.received:ZN-xxx »), donc
 *                        le même fait ne peut pas exister deux fois — c'est l'idempotence ;
 *   · `claim()`          on ne prend que des événements dus, et on prend **peu** à la fois — c'est la
 *                        contre-pression, et elle est dans le `limit` que l'appelant choisit ;
 *   · `finish()`         un échec rend l'événement à nouveau dû, avec un recul qui double — pas de
 *                        boucle qui martèle un service mort ;
 *   · `attempts`         au-delà de trois essais, l'événement est `dead` : il ne se rejoue plus, il se
 *                        lit. Un événement mort est visible, un événement qui boucle ne l'est pas.
 *
 * Règle : sans base de données, rien n'est mis en file — et l'appelant le sait (`busReady()`), au lieu
 * de croire qu'un travail a été planifié alors qu'il a été perdu.
 */

export type EventRow = {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  state: "pending" | "running" | "done" | "failed" | "dead";
  attempts: number;
  note: string;
  result: Record<string, unknown> | null;
};

export function busReady(): boolean {
  return dbConfigured();
}

/** the id is the guarantee: same fact, same id, one row */
export async function emit(id: string, kind: string, payload: Record<string, unknown>): Promise<boolean> {
  if (!dbConfigured()) return false;
  const row = await one<{ id: string }>(
    `insert into ${t("events")} (id, kind, payload) values ($1, $2, $3::jsonb)
     on conflict (id) do nothing
     returning id`,
    [id, kind, JSON.stringify(payload)],
  ).catch(() => null);
  return Boolean(row);
}

/** how many events are waiting — the number a person needs to see, not a dashboard */
export async function dueCount(kind?: string): Promise<number> {
  if (!dbConfigured()) return 0;
  const row = await one<{ n: number }>(
    `select count(*)::int as n from ${t("events")}
     where state in ('pending', 'failed') and available_at <= now() ${kind ? "and kind = $1" : ""}`,
    kind ? [kind] : [],
  ).catch(() => null);
  return row ? Number(row.n) : 0;
}

/** takes the next due event, one at a time, and counts the attempt before running it */
export async function claim(kind?: string): Promise<EventRow | null> {
  if (!dbConfigured()) return null;
  const row = await one<EventRow>(
    `update ${t("events")} set state = 'running', attempts = attempts + 1, updated_at = now()
     where id = (
       select id from ${t("events")}
       where state in ('pending', 'failed') and available_at <= now() ${kind ? "and kind = $1" : ""}
       order by created_at asc
       limit 1
     )
     returning id, kind, payload, state, attempts, note, result`,
    kind ? [kind] : [],
  ).catch(() => null);
  return row ?? null;
}

/** success is final; a failure comes back later with a doubling delay, and dies after three tries */
export async function finish(
  id: string,
  state: "done" | "failed",
  result: Record<string, unknown> | null,
  note = "",
): Promise<void> {
  if (!dbConfigured()) return;
  if (state === "done") {
    await query(
      `update ${t("events")} set state = 'done', result = $2::jsonb, note = $3, updated_at = now() where id = $1`,
      [id, result ? JSON.stringify(result) : null, note.slice(0, 500)],
    ).catch(() => undefined);
    return;
  }
  await query(
    `update ${t("events")} set
       state = case when attempts >= 3 then 'dead' else 'failed' end,
       result = $2::jsonb,
       note = $3,
       available_at = now() + (power(2, attempts) || ' minutes')::interval,
       updated_at = now()
     where id = $1`,
    [id, result ? JSON.stringify(result) : null, note.slice(0, 500)],
  ).catch(() => undefined);
}

/** reads one event back, result included — what the human reads when something is stuck */
export async function read(id: string): Promise<EventRow | null> {
  if (!dbConfigured()) return null;
  return (
    (await one<EventRow>(
      `select id, kind, payload, state, attempts, note, result from ${t("events")} where id = $1`,
      [id],
    ).catch(() => null)) ?? null
  );
}
