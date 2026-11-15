/* Contacts from a business's own website — like the kit's --socials and email steps: the
   home page (and a contact page when it shows no email) is fetched and searched for
   e-mail addresses (mailto links, Cloudflare-protected ones too), Instagram, Facebook,
   LinkedIn, TikTok and WhatsApp links. Server-only module. */

export type SiteContacts = {
  emails: string[];
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  tiktok?: string;
  whatsapp?: string;
  phones: string[];
  error?: string;
};

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const MAX_BYTES = 1_500_000;

const BAD_EMAIL = /\.(png|jpe?g|gif|webp|svg|css|js)$|@(example|domain|email|sentry|wixpress|yourdomain|test)\.|^(name|your|you|user|info@example)@|u003e/i;

function cleanUrl(value: string): string {
  return value.replace(/["'<>\\)]+$/, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
}

/** Cloudflare's e-mail protection: the address XOR-ed with the first byte, as hex. */
function decodeCfEmail(hex: string): string {
  const key = parseInt(hex.slice(0, 2), 16);
  let out = "";
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return out;
}

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "fr,en;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(9_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${response.status}`);
  const type = response.headers.get("content-type") ?? "";
  if (type && !/html|text/i.test(type)) throw new Error("not a web page");
  const reader = response.body?.getReader();
  if (!reader) return response.text();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
  }
  return new TextDecoder().decode(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))));
}

function scan(html: string, into: SiteContacts) {
  const text = html.replace(/&#64;|&commat;|\[at\]|\(at\)/gi, "@").replace(/&#46;|\[dot\]|\(dot\)/gi, ".");
  for (const match of text.matchAll(/data-cfemail="([0-9a-f]+)"|email-protection#([0-9a-f]+)/gi)) {
    const email = decodeCfEmail(match[1] ?? match[2]).toLowerCase();
    if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(email) && !into.emails.includes(email)) into.emails.push(email);
  }
  for (const match of text.matchAll(/(?:mailto:)?([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24})/g)) {
    const email = decodeURIComponent(match[1]).toLowerCase();
    if (!BAD_EMAIL.test(email) && !into.emails.includes(email) && into.emails.length < 6) into.emails.push(email);
  }
  into.instagram ??= /https?:\/\/(?:www\.)?instagram\.com\/(?!p\/|reel|explore|accounts|stories|share)([A-Za-z0-9_.]{2,30})/i.exec(text)?.[0];
  into.facebook ??= /https?:\/\/(?:www\.|m\.|web\.)?facebook\.com\/(?!sharer|plugins|tr[/?]|dialog|share|login|policies)([A-Za-z0-9_.\-]{2,80}(?:\/[A-Za-z0-9_.\-]+)?)/i.exec(text)?.[0];
  into.linkedin ??= /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|in|school)\/[A-Za-z0-9_\-%.]{2,80}/i.exec(text)?.[0];
  into.tiktok ??= /https?:\/\/(?:www\.)?tiktok\.com\/@[A-Za-z0-9_.]{2,40}/i.exec(text)?.[0];
  const wa = /(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=|whatsapp:\/\/send\?phone=)(\+?\d{8,15})/i.exec(text)?.[1];
  if (wa) into.whatsapp ??= `https://wa.me/${wa.replace(/^\+/, "")}`;
  for (const match of text.matchAll(/href="tel:([+\d\s().-]{8,20})"/gi)) {
    const phone = match[1].trim();
    if (!into.phones.includes(phone) && into.phones.length < 3) into.phones.push(phone);
  }
}

export async function siteContacts(website: string): Promise<SiteContacts> {
  const contacts: SiteContacts = { emails: [], phones: [] };
  let base: URL;
  try {
    base = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
  } catch {
    return { ...contacts, error: "Not a web address" };
  }
  try {
    const home = await fetchHtml(base.href);
    scan(home, contacts);
    if (!contacts.emails.length) {
      /* the kit also reads the contact page when the home page shows no address */
      const link = /href="([^"]*(?:contact|nous-joindre|joindre|kontakt)[^"]*)"/i.exec(home)?.[1];
      const candidates = [link, "/contact", "/contactez-nous"].filter((value): value is string => Boolean(value));
      for (const path of candidates.slice(0, 2)) {
        try {
          const url = new URL(path, base);
          if (url.hostname !== base.hostname) continue;
          scan(await fetchHtml(url.href), contacts);
          if (contacts.emails.length) break;
        } catch {
          /* next one */
        }
      }
    }
  } catch (error) {
    contacts.error = `The website did not answer (${error instanceof Error ? error.message : String(error)})`;
  }
  for (const key of ["instagram", "facebook", "linkedin", "tiktok"] as const) {
    if (contacts[key]) contacts[key] = cleanUrl(contacts[key]!);
  }
  return contacts;
}
