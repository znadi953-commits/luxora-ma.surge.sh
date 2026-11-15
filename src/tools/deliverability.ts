/* La délivrabilité — the four records a receiving server reads before it trusts you.
 *
 * This file judges DNS records. It does not send anything, it does not promise an inbox, and it says
 * out loud what it cannot know: placement is decided by the receiving side, by reputation and by
 * behaviour, none of which is visible from here. What IS visible is the paperwork, and the paperwork
 * is where most "my e-mails go to spam" tickets actually start.
 *
 * The rules are the RFCs' own, written as three levels instead of a score out of a hundred: a number
 * invented from four booleans is a dashboard, not a measurement.
 */

export type CheckId = "mx" | "spf" | "dmarc" | "dkim";
export type Level = "ok" | "warn" | "bad";

export type Records = {
  domain: string;
  /** MX hosts, empty when the domain receives nothing */
  mx: string[];
  /** every TXT row on the domain, joined per record */
  txt: string[];
  /** the single TXT row at _dmarc.<domain>, when there is one */
  dmarc: string | null;
  /** the DKIM selectors that answered with a usable key (p= carrying a real base64 body) */
  dkim: string[];
  /** selectors that answer but whose p= is empty — RFC 6376 says an empty p= is a REVOKED key */
  revoked: string[];
  /** the selectors we tried — printed, because "not found" means nothing without it */
  tried: string[];
};

export type Finding = {
  id: CheckId;
  level: Level;
  /** the record as it was read, trimmed — "" when there is nothing to read */
  found: string;
};

export type Report = {
  domain: string;
  findings: Finding[];
  /** how many of the four really hold */
  ok: number;
  total: number;
  tried: string[];
};

const DKIM_SELECTORS = ["default", "google", "selector1", "selector2", "k1", "s1", "mail", "dkim", "brevo", "resend", "mandrill", "cm", "hs1", "hs2"];

export function selectors(): string[] {
  return DKIM_SELECTORS;
}

/** SPF: exactly one record, and it must not end in +all. */
export function judgeSpf(txt: string[]): Finding {
  const spf = txt.filter((row) => /^v=spf1\b/i.test(row.trim()));
  if (!spf.length) return { id: "spf", level: "bad", found: "" };
  if (spf.length > 1) return { id: "spf", level: "bad", found: spf.join(" | ") };
  const record = spf[0]!.trim();
  if (/[+?]all\s*$/i.test(record)) return { id: "spf", level: "bad", found: record };
  if (/~all\s*$/i.test(record)) return { id: "spf", level: "warn", found: record };
  return { id: "spf", level: "ok", found: record };
}

/** DMARC: present, and with a policy that actually asks anything of the receiver. */
export function judgeDmarc(dmarc: string | null): Finding {
  if (!dmarc) return { id: "dmarc", level: "bad", found: "" };
  const record = dmarc.trim();
  if (!/^v=DMARC1\b/i.test(record)) return { id: "dmarc", level: "bad", found: record };
  const policy = /p\s*=\s*(none|quarantine|reject)/i.exec(record)?.[1]?.toLowerCase() ?? "none";
  if (policy === "none") return { id: "dmarc", level: "warn", found: record };
  return { id: "dmarc", level: "ok", found: record };
}

export function judgeMx(mx: string[]): Finding {
  if (!mx.length) return { id: "mx", level: "bad", found: "" };
  return { id: "mx", level: "ok", found: mx.slice(0, 3).join(", ") };
}

/** A DKIM record is only a signature if its p= actually carries a key. An empty p= is not a missing
 *  value, it is a REVOCATION (RFC 6376 §3.6.1): the sender published the name and withdrew the key.
 *  Reading that as "signed" is the classic false positive of every DKIM checker, so it is named. */
export function usableKey(record: string): "ok" | "revoked" | "none" {
  const p = /p\s*=\s*([A-Za-z0-9+/=\s]*)/.exec(record)?.[1]?.replace(/\s/g, "") ?? null;
  if (p === null) return "none";
  if (!/^v=DKIM1/i.test(record.trim()) && !p) return "none";
  return p.length >= 40 ? "ok" : "revoked";
}

export function judgeDkim(found: string[], revoked: string[] = []): Finding {
  if (found.length) return { id: "dkim", level: "ok", found: found.slice(0, 3).map((selector) => `${selector}._domainkey`).join(", ") };
  if (revoked.length) return { id: "dkim", level: "warn", found: `p= vide : ${revoked.slice(0, 3).join(", ")}` };
  /* not seeing a selector is NOT the same as not having DKIM: the selector is a name the client's
     provider chose, and there is no way to enumerate DNS. So this is a "we could not see it", said
     as such — the list of names we tried is printed under the cards, never inside the finding, so
     nobody reads a list of guesses as a record. */
  return { id: "dkim", level: "warn", found: "" };
}

export function judge(records: Records): Report {
  const findings = [judgeMx(records.mx), judgeSpf(records.txt), judgeDmarc(records.dmarc), judgeDkim(records.dkim, records.revoked)];
  return {
    domain: records.domain,
    findings,
    ok: findings.filter((finding) => finding.level === "ok").length,
    total: findings.length,
    tried: records.tried,
  };
}

/** The one-line answer, so the page and the terminal say the same sentence. */
export function verdict(report: Report): string {
  if (report.ok === report.total) return "les quatre tiennent";
  if (report.ok === 0) return "aucun des quatre ne tient";
  return `${report.ok} sur ${report.total} tiennent`;
}
