/* The campaign — one message, a list of addresses, and the arithmetic done before anything leaves.
 *
 * The request was simple: "one email and a message, send it to a hundred addresses". The hard part is
 * not the sending, it is everything that must happen before it: an address that is not an address, the
 * same person twice, a role mailbox that will never answer, a message with no way to opt out, a list of
 * 140 when the run is capped at 100. So this file is pure: it parses, it judges, it renders, and it
 * returns a plan with its warnings. It sends nothing and it knows nothing about any provider.
 *
 * Two rules that are not negotiable and are enforced here, in code, not in the copy:
 *   · every message carries a way to opt out and a line saying why it arrived;
 *   · an address that fails validation is never silently dropped — it is listed, so the count on screen
 *     matches the count in the list.
 */

import { countInvisible, stripInvisible, stripInvisible as clean } from "@/tools/invisible";

export const MAX_RECIPIENTS = 100;

export type Person = {
  email: string;
  /** what the CSV said: the first name, the company, anything after the address */
  name: string;
  company: string;
  /** why this row is not usable, when it is not */
  problem?: string;
};

export type Parsed = {
  people: Person[];
  email: string[];
  name: string[];
  company: string[];
  /** invisible characters removed from the pasted list — see stripInvisible */
  hidden: number;
};

/* The invisible-character repair lives in src/tools/invisible.ts: the same code cleans a pasted list
 * here and shows the characters to a visitor on /caracteres. One table, two users. */

export { stripInvisible };

const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

/** Role mailboxes: real, deliverable, and almost never a person. They get a warning, not a refusal —
 *  a shop's info@ is a legitimate recipient, it just should not receive "Bonjour {{prenom}}". */
const ROLE = new Set(
  "info contact hello admin support sales commercial direction rh jobs recrutement no-reply noreply postmaster webmaster abuse billing facture comptabilite service".split(" "),
);

export function isRole(email: string): boolean {
  return ROLE.has((email.split("@")[0] ?? "").toLowerCase());
}

/** One address per line, or a CSV, or a pile of addresses separated by commas, semicolons or spaces.
 *  Columns after the address are taken as name and company, in that order, because that is how a
 *  hand-made list is usually written: "adresse, prénom, entreprise". */
export function parse(input: string): Parsed {
  const people: Person[] = [];
  const seen = new Set<string>();
  /* one ROW per line. Inside a line, ";" "," tab and "|" separate the cells, because that is how a
     hand-made list arrives — the first cell carrying an "@" is the address, the next two are the name
     and the company. A line can also hold several addresses separated by spaces. */
  const raw = input ?? "";
  const hidden = countInvisible(raw);
  const lines = clean(raw)
    .replace(/\r/g, "")
    .split(/\n+/)
    .map((line) => line.trim())
    /* a line of separators ("   ;", "---") is not a recipient: it is noise from a copy-paste */
    .filter((line) => line && /[a-z0-9\u00c0-\u024f\u0600-\u06ff]/i.test(line));

  for (const line of lines) {
    if (/^(e-?mail|courriel|adresse|mail)\b/i.test(line) && !line.includes("@")) continue;
    const cells = line.split(/[;,\t|]+/).map((cell) => cell.trim().replace(/^"|"$/g, "")).filter(Boolean);
    const addresses: string[] = [];
    const extras: string[] = [];
    for (const cell of cells) {
      const tokens = cell.split(/\s+/);
      const withAt = tokens.filter((token) => token.includes("@"));
      if (withAt.length > 1) addresses.push(...withAt);
      else if (withAt.length === 1) {
        addresses.push(withAt[0]);
        extras.push(...tokens.filter((token) => token !== withAt[0]));
      } else extras.push(cell);
    }

    if (!addresses.length) {
      people.push({ email: cells[0] ?? line.slice(0, 80), name: "", company: "", problem: "ce n'est pas une adresse" });
      continue;
    }

    addresses.forEach((raw, position) => {
      const address = raw.toLowerCase().replace(/^mailto:/, "").trim();
      if (seen.has(address)) return;
      seen.add(address);
      const name = position === 0 ? extras[0] ?? "" : "";
      const company = position === 0 ? extras[1] ?? "" : "";
      people.push({
        email: address,
        name,
        company,
        ...(EMAIL.test(address) ? {} : { problem: "adresse mal formée" }),
      });
    });
  }
  return { people, email: [], name: [], company: [], hidden };
}

export type Compose = {
  from: string;
  fromName: string;
  replyTo: string;
  subject: string;
  body: string;
};

export type Rendered = { subject: string; body: string };

/** {{nom}}, {{entreprise}}, {{email}} — and the fallbacks that stop a mailshot from reading
 *  "Bonjour , votre site chez  nous intéresse". */
export function render(template: string, person: Person, compose: Compose): string {
  const firstName = (person.name || "").trim().split(/\s+/)[0] ?? "";
  const values: Record<string, string> = {
    nom: person.name || "",
    prenom: firstName,
    entreprise: person.company || "",
    email: person.email,
    expediteur: compose.fromName || compose.from,
  };
  let out = template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, key: string) => {
    const value = values[key.toLowerCase()];
    /* an empty value is left as the placeholder here, so the pass below can put a sensible word in
       its place instead of leaving a hole in the sentence */
    return value ? value : match;
  });
  /* an empty placeholder is smoothed over, not left as a hole */
  out = out
    .replace(/\{\{\s*prenom\s*\}\}/gi, firstName || "bonjour")
    .replace(/\{\{\s*nom\s*\}\}/gi, person.name || "")
    .replace(/\{\{\s*entreprise\s*\}\}/gi, person.company || "votre entreprise")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
  return out;
}

/** The footer is added by the program, never left to the person writing the message: a mailshot with
 *  no opt-out is not a campaign, it is a complaint waiting. */
export const FOOTER = "\n\n—\nVous recevez ce message parce que votre adresse figure sur une liste professionnelle publique. Pour ne plus rien recevoir, répondez simplement « stop » ; c'est traité automatiquement.\nYou are receiving this because your address is on a public business list. Reply “stop” and you will not be written to again.";

export function withFooter(body: string): string {
  return /stop|désabonn|unsubscribe/i.test(body) ? body.trim() : `${body.trim()}${FOOTER}`;
}

export type Plan = {
  people: Person[];
  valid: Person[];
  invalid: Person[];
  role: Person[];
  duplicates: number;
  over: number;
  subject: string;
  samples: { email: string; subject: string; body: string }[];
  warnings: string[];
  ready: boolean;
  /** why the plan cannot be sent, when it cannot */
  blocked: string;
};

export function plan(input: string, compose: Compose): Plan {
  const parsed = parse(input);
  const valid = parsed.people.filter((person) => !person.problem);
  const invalid = parsed.people.filter((person) => person.problem);
  const role = valid.filter((person) => isRole(person.email));
  const unique = new Set(valid.map((person) => person.email));
  const duplicates = parsed.people.length - invalid.length - unique.size;
  const over = Math.max(0, unique.size - MAX_RECIPIENTS);
  const warnings: string[] = [];

  if (parsed.hidden > 0)
    warnings.push(
      `${parsed.hidden} caractère(s) invisible(s) retirés de la liste (espace de largeur nulle, marque de direction, trait d'union conditionnel) : sans ce nettoyage, les adresses concernées auraient été comptées comme mal formées. Pour voir lesquels : /caracteres.`,
    );
  if (invalid.length) warnings.push(`${invalid.length} ligne(s) ne sont pas des adresses : elles sont listées, jamais envoyées.`);
  if (duplicates > 0) warnings.push(`${duplicates} adresse(s) apparaissaient deux fois : une seule fois dans l'envoi.`);
  if (role.length) warnings.push(`${role.length} boîte(s) génériques (info@, contact@…) : un « Bonjour {{prenom}} » y sonnera faux.`);
  if (over > 0) warnings.push(`La liste dépasse la limite : ${over} adresse(s) ne partiront pas dans cet envoi.`);
  if (!compose.subject.trim()) warnings.push("Pas d'objet : un message sans objet n'arrive pas dans une vraie boîte.");
  if (compose.body.trim().length < 40) warnings.push("Le message fait moins de 40 caractères : c'est un test, pas un envoi.");
  if (!/@/.test(compose.from)) warnings.push("L'adresse d'expédition manque : le fournisseur refusera (elle doit être un expéditeur vérifié chez lui).");

  const subject = render(compose.subject, { email: "x@x.ma", name: "Exemple", company: "Exemple SARL" }, compose);
  const samples = valid.slice(0, 3).map((person) => ({
    email: person.email,
    subject: render(compose.subject, person, compose),
    body: withFooter(render(compose.body, person, compose)),
  }));

  const blocked = !compose.from.trim()
    ? "Une adresse d'expédition est nécessaire."
    : !/@/.test(compose.from)
      ? "L'adresse d'expédition n'est pas une adresse."
      : !compose.subject.trim()
        ? "Un objet est nécessaire."
        : compose.body.trim().length < 10
          ? "Le message est vide."
          : !valid.length
            ? "Aucune adresse valide dans la liste."
            : "";

  return { people: parsed.people, valid, invalid, role, duplicates, over, subject, samples, warnings, ready: !blocked, blocked };
}

/** The proof, without a network: every rule above, checked on a sample that breaks it. */
export type Check = { id: string; ok: boolean; detail: string };

export function selftest(): Check[] {
  const compose: Compose = {
    from: "contact@nur.ma",
    fromName: "NŪR",
    replyTo: "contact@nur.ma",
    subject: "{{entreprise}} : votre site en 7 jours",
    body: "Bonjour {{prenom}}, j'ai vu {{entreprise}} et je pense que le site pourrait être plus clair. Vous voulez que je vous montre ?",
  };
  const checks: Check[] = [];
  const add = (id: string, ok: boolean, detail = "") => checks.push({ id, ok, detail });

  const messy = `email,nom,entreprise
amine@nur.ma,Amine Bensaïd,NŪR
sara@atlas.ma,Sara,Atlas
sara@atlas.ma,Sara,Atlas
info@beldi.ma,,
pas-une-adresse,,
amine@@nur.ma,,
   ;

lamia@riad.ma;Lamia;Riad Dar Zitoun`;
  const parsed = parse(messy);
  const addresses = parsed.people.map((person) => person.email);
  add("le CSV, les points-virgules et les lignes vides sont acceptés", addresses.includes("lamia@riad.ma") && addresses.includes("amine@nur.ma"), `${parsed.people.length} personnes`);
  add("un doublon n'apparaît qu'une fois", addresses.filter((address) => address === "sara@atlas.ma").length === 1);
  add("la ligne d'en-tête n'est pas comptée", !addresses.some((address) => address.includes("email") && !address.includes("@")));
  add("une adresse mal formée est listée, pas jetée", parsed.people.some((person) => person.problem === "adresse mal formée"));
  add("un texte sans arobase est listé comme non-adresse", parsed.people.some((person) => person.email === "pas-une-adresse"));

  const built = plan(messy, compose);
  add("le plan sépare valides et invalides", built.valid.length === 4 && built.invalid.length === 2, `${built.valid.length} valides · ${built.invalid.length} invalides`);
  add("les boîtes génériques sont signalées", built.role.length === 1, `${built.role.length}`);
  add("chaque envoi porte une sortie", built.samples.every((sample) => /stop/i.test(sample.body)));
  add("un prénom vide ne laisse pas de trou", !/\{\{|Bonjour ,/.test(built.samples.map((sample) => sample.body).join(" ")));
  add("l'entreprise vide est remplacée, pas effacée", /votre entreprise/.test(render("{{entreprise}} : votre site", { email: "a@b.ma", name: "", company: "" }, compose)));

  const empty = plan("", compose);
  add("une liste vide bloque l'envoi", empty.ready === false, empty.blocked);

  const noSubject = plan("a@b.ma", { ...compose, subject: "  " });
  add("un objet vide bloque l'envoi", noSubject.ready === false, noSubject.blocked);

  const overList = Array.from({ length: 140 }, (_, index) => `personne${index}@exemple.ma`).join("\n");
  const overPlan = plan(overList, compose);
  add(
    `au-delà de ${MAX_RECIPIENTS} adresses, le surplus est annoncé`,
    overPlan.over === 40 && overPlan.valid.length === 140 && overPlan.warnings.some((warning) => warning.includes("40")),
    `${overPlan.over} au-dessus`,
  );

  /* the exact failure a client hits: a list copied from WhatsApp, with a zero-width space inside the
     address and a right-to-left mark at the end. Before this, both rows were "adresse mal formée". */
  const sneaky = `amine@nur\u200b.ma\nsara@atlas.ma\u200f\n\ufefflamia@riad.ma`;
  const sneakyPlan = plan(sneaky, compose);
  add(
    "une adresse avec un caractère invisible est réparée, pas refusée",
    sneakyPlan.valid.length === 3 && sneakyPlan.invalid.length === 0,
    `${sneakyPlan.valid.length} valides · ${sneakyPlan.invalid.length} invalides`,
  );
  add(
    "le nettoyage est annoncé, jamais silencieux",
    sneakyPlan.warnings.some((warning) => warning.includes("invisible")),
    sneakyPlan.warnings.find((warning) => warning.includes("invisible"))?.slice(0, 60) ?? "pas d'avertissement",
  );
  add(
    "stripInvisible enlève les caractères de largeur nulle et garde le reste",
    stripInvisible("a\u200bb@c.ma\u2060") === "ab@c.ma" && stripInvisible("NŪR") === "NŪR",
    JSON.stringify(stripInvisible("a\u200bb@c.ma\u2060")),
  );

  add("le pied de page ne s'ajoute pas deux fois", (withFooter(withFooter("Bonjour stop") ).match(/stop/gi) ?? []).length === 1);
  return checks;
}
