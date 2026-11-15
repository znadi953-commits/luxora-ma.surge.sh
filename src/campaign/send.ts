/* The sending half — two real providers, the client's own key, and no invention.
 *
 * The studio has no mailbox of its own, and it says so everywhere else; here that stops being a
 * limitation and becomes the design: the person brings a key from a provider that already lets them
 * send (Resend and Brevo both have a free tier that covers a hundred messages), the route composes the
 * exact HTTP call, and the provider's answer is printed as it comes — a 401 stays a 401.
 *
 * Nothing is stored: the key is used per request and dropped, the results are returned to the browser
 * (which keeps them), and the address list never touches a database.
 */

export type Provider = "resend" | "brevo";

export type Outgoing = {
  to: string;
  subject: string;
  body: string;
  from: string;
  fromName: string;
  replyTo?: string;
};

export type Sent = {
  to: string;
  ok: boolean;
  status: number;
  id?: string;
  error?: string;
  ms: number;
};

export type Composed = { method: "POST"; url: string; headers: Record<string, string>; body: Record<string, unknown> };

const textToHtml = (text: string): string =>
  text
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`)
    .join("")
    .replace(/—<br>|—<\/p><p>/g, (match) => match);

const fromLine = (message: Outgoing): string =>
  message.fromName ? `${message.fromName.replace(/[<>"]/g, "")} <${message.from.trim()}>` : message.from.trim();

/** What would be sent, exactly — the function the preview uses, and the one the fake-key test reads. */
export function compose(provider: Provider, message: Outgoing, key = ""): Composed {
  if (provider === "brevo") {
    return {
      method: "POST",
      url: "https://api.brevo.com/v3/smtp/email",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: {
        sender: { email: message.from.trim(), name: message.fromName.trim() || undefined },
        to: [{ email: message.to, name: undefined }],
        replyTo: message.replyTo ? { email: message.replyTo } : undefined,
        subject: message.subject,
        htmlContent: textToHtml(message.body),
        textContent: message.body,
      },
    };
  }
  return {
    method: "POST",
    url: "https://api.resend.com/emails",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: {
      from: fromLine(message),
      to: [message.to],
      reply_to: message.replyTo || undefined,
      subject: message.subject,
      text: message.body,
      html: textToHtml(message.body),
    },
  };
}

function scrub(value: string, key: string): string {
  if (!key || value.length < 6) return value;
  return value.split(key).join("•••");
}

async function once(provider: Provider, message: Outgoing, key: string): Promise<Sent> {
  const began = Date.now();
  const request = compose(provider, message, key);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: JSON.stringify(request.body),
      signal: controller.signal,
      cache: "no-store",
    });
    const raw = await response.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      data = {};
    }
    const id =
      typeof data.id === "string"
        ? data.id
        : typeof data.messageId === "string"
          ? data.messageId
          : (data.messageId as string | undefined);
    return {
      to: message.to,
      ok: response.ok,
      status: response.status,
      ...(id ? { id } : {}),
      ...(response.ok ? {} : { error: scrub(String(data.message ?? data.error ?? raw.slice(0, 240)), key) }),
      ms: Date.now() - began,
    };
  } catch (error) {
    return {
      to: message.to,
      ok: false,
      status: 0,
      error: error instanceof Error ? scrub(error.message.slice(0, 200), key) : "appel impossible",
      ms: Date.now() - began,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** One message, with a second try when the provider says "later" — and never a third. */
export async function sendOne(provider: Provider, message: Outgoing, key: string): Promise<Sent> {
  const first = await once(provider, message, key);
  if (first.ok) return first;
  if (first.status === 429 || first.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    return once(provider, message, key);
  }
  return first;
}

/** The batch: four at a time, a small gap between them, and a hard stop when the key is refused —
 *  a wrong key should cost one refusal, not a hundred identical ones. */
export async function sendBatch(
  provider: Provider,
  messages: Outgoing[],
  key: string,
  options: { concurrency?: number; gapMs?: number; onResult?: (sent: Sent, index: number) => void; stopOnAuth?: boolean } = {},
): Promise<{ sent: Sent[]; stopped: string }> {
  const concurrency = Math.max(1, Math.min(6, options.concurrency ?? 4));
  const gap = Math.max(0, options.gapMs ?? 150);
  const results: Sent[] = new Array(messages.length);
  let cursor = 0;
  let stopped = "";

  const worker = async () => {
    for (;;) {
      if (stopped) return;
      const index = cursor;
      cursor += 1;
      if (index >= messages.length) return;
      const sent = await sendOne(provider, messages[index], key);
      results[index] = sent;
      options.onResult?.(sent, index);
      if (options.stopOnAuth !== false && (sent.status === 401 || sent.status === 403)) {
        stopped = `Le fournisseur a refusé la clé (${sent.status}) : l'envoi est arrêté après ${index + 1} tentative(s), inutile de répéter la même erreur.`;
        return;
      }
      if (gap) await new Promise((resolve) => setTimeout(resolve, gap));
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { sent: results.filter(Boolean), stopped };
}
