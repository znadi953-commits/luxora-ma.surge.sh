import { MAX_RECIPIENTS, plan, render, selftest, withFooter, type Compose } from "@/campaign/plan";
import { compose as composeRequest, sendOne, sendBatch, type Outgoing, type Provider } from "@/campaign/send";

/* The campaign route — one message, up to a hundred addresses, sent with the client's own key.
 *
 * Three actions, and each one is a different promise:
 *   preview  nothing leaves. It returns the plan, its warnings and the first three rendered messages,
 *            plus the exact HTTP call each provider would receive — so a wrong subject or a placeholder
 *            that renders as a hole is found here, not in a stranger's inbox.
 *   test     one message, to the sender themselves. This is how you check that your provider accepts
 *            your domain before a hundred people find out that it does not.
 *   send     the batch. It refuses without a key (and says nothing was sent), refuses over the cap,
 *            stops at the first refused key, and returns the provider's own answer per address.
 *
 * No key is stored, nothing is logged, and the list is never written anywhere: this route is a pipe. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const LIMIT = 20; // campaigns per minute per address — a batch of a hundred is four calls at most
const hits = new Map<string, { at: number; n: number }>();

function overLimit(key: string): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now - entry.at > 60_000) {
    hits.set(key, { at: now, n: 1 });
    return false;
  }
  entry.n += 1;
  return entry.n > LIMIT;
}

type Body = {
  action?: "preview" | "test" | "send";
  provider?: string;
  key?: string;
  from?: string;
  fromName?: string;
  replyTo?: string;
  subject?: string;
  body?: string;
  list?: string;
};

const providerOf = (value: unknown): Provider => (value === "brevo" ? "brevo" : "resend");

function readCompose(body: Body): Compose {
  return {
    from: typeof body.from === "string" ? body.from.trim() : "",
    fromName: typeof body.fromName === "string" ? body.fromName.trim() : "",
    replyTo: typeof body.replyTo === "string" ? body.replyTo.trim() : "",
    subject: typeof body.subject === "string" ? body.subject : "",
    body: typeof body.body === "string" ? body.body : "",
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("selftest") === "1") {
    const checks = selftest();
    return Response.json(
      { ok: checks.every((check) => check.ok), checks, passed: checks.filter((check) => check.ok).length, total: checks.length },
      { headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(
    {
      ok: true,
      max: MAX_RECIPIENTS,
      providers: [
        { id: "resend", label: "Resend", free: "3 000 messages par mois (100 par jour)", where: "resend.com/api-keys" },
        { id: "brevo", label: "Brevo", free: "300 messages par jour", where: "app.brevo.com/settings/keys/api" },
      ],
      actions: ["preview", "test", "send"],
      placeholders: ["{{prenom}}", "{{nom}}", "{{entreprise}}", "{{email}}"],
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const address = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (overLimit(address)) return Response.json({ error: "Vingt campagnes par minute : réessayez dans un instant." }, { status: 429 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action = body.action === "send" || body.action === "test" ? body.action : "preview";
  const provider = providerOf(body.provider);
  const key = typeof body.key === "string" ? body.key.trim() : "";
  const fields = readCompose(body);
  const built = plan(typeof body.list === "string" ? body.list : "", fields);

  if (action === "preview") {
    const sample: Outgoing = {
      to: built.valid[0]?.email ?? "exemple@exemple.ma",
      subject: built.samples[0]?.subject ?? render(fields.subject, { email: "a@b.ma", name: "Exemple", company: "Exemple" }, fields),
      body: built.samples[0]?.body ?? withFooter(render(fields.body, { email: "a@b.ma", name: "Exemple", company: "Exemple" }, fields)),
      from: fields.from || "vous@votredomaine.ma",
      fromName: fields.fromName,
      replyTo: fields.replyTo,
    };
    const wouldSend = composeRequest(provider, sample, key ? "LA_CLE" : "");
    return Response.json(
      {
        ok: true,
        action,
        plan: {
          total: built.people.length,
          valid: built.valid.length,
          invalid: built.invalid.length,
          role: built.role.length,
          duplicates: built.duplicates,
          over: built.over,
          ready: built.ready,
          blocked: built.blocked,
          warnings: built.warnings,
        },
        invalid: built.invalid,
        samples: built.samples,
        request: { method: wouldSend.method, url: wouldSend.url, body: wouldSend.body },
        sent: 0,
        note: "Rien n'a été envoyé : c'est un aperçu, et l'appel ci-dessus est exactement celui qui partirait.",
      },
      { headers: { "cache-control": "no-store" } },
    );
  }

  if (!built.ready) return Response.json({ ok: false, error: built.blocked || "La campagne n'est pas prête.", plan: { warnings: built.warnings } }, { status: 400 });
  if (!key) {
    return Response.json(
      {
        ok: false,
        sent: 0,
        needsKey: provider,
        error: `Aucune clé ${provider === "brevo" ? "Brevo" : "Resend"} : rien n'est parti, et rien ne partira sans elle. Ce site n'envoie pas de courrier depuis sa propre boîte — la clé est la vôtre, elle sert une fois puis elle est oubliée.`,
      },
      { status: 200 },
    );
  }

  const people = built.valid.slice(0, MAX_RECIPIENTS);
  const messages: Outgoing[] = people.map((person) => ({
    to: person.email,
    subject: render(fields.subject, person, fields),
    body: withFooter(render(fields.body, person, fields)),
    from: fields.from,
    fromName: fields.fromName,
    replyTo: fields.replyTo || fields.from,
  }));

  if (action === "test") {
    const target = fields.replyTo || fields.from;
    const sent = await sendOne(provider, { ...messages[0], to: target }, key);
    return Response.json(
      {
        ok: sent.ok,
        action,
        sent: sent.ok ? 1 : 0,
        results: [{ ...sent, to: target }],
        error: sent.ok ? undefined : sent.error,
        note: sent.ok ? `Un message de contrôle est parti vers ${target}. Si celui-là arrive, les cent autres arriveront.` : "Le fournisseur a refusé : corrigez la clé ou le domaine d'expédition avant l'envoi.",
      },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const began = Date.now();
  const batch = await sendBatch(provider, messages, key, { concurrency: 4, gapMs: 150 });
  const okCount = batch.sent.filter((one) => one.ok).length;
  return Response.json(
    {
      ok: batch.sent.some((one) => one.ok),
      action,
      sent: okCount,
      failed: batch.sent.length - okCount,
      skipped: built.valid.length - people.length,
      stopped: batch.stopped || undefined,
      ms: Date.now() - began,
      provider,
      results: batch.sent,
      note: batch.stopped
        ? batch.stopped
        : `${okCount} message(s) accepté(s) par ${provider === "brevo" ? "Brevo" : "Resend"}, ${batch.sent.length - okCount} refusé(s). « Accepté » veut dire que le fournisseur l'a pris : la livraison finale dépend de son service, et une adresse morte rebondira après coup.`,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
