import { askJson } from "@/agent/json";
import type { ChatMessage } from "@/router/engine";
import { readPage } from "@/router/web";

/* Reading a contract: what it says, what is missing, and where you can lose money.

   Small businesses sign this kind of paper every week — a client agreement, a lease, a supplier
   order, a partnership, a freelance brief. Nobody here is a lawyer, so this is built to be honest:
   a keyword scan finds which standard clauses actually exist (in English, French and Arabic
   wording), a model then reads the text for obligations, money, endings and risk with quotes, and
   the answer says plainly that it is not legal advice and names the cases where a local lawyer is
   required. It never invents an article number or a penalty. */

export type Clause = { id: string; label: string; present: boolean; quote?: string };

export type ContractRisk = { severity: "high" | "medium" | "low"; clause: string; quote: string; why: string; fix: string };

export type ContractReview = {
  ok: true;
  title: string;
  parties: string[];
  summary: string;
  keyTerms: { label: string; value: string }[];
  clauses: Clause[];
  missing: string[];
  risks: ContractRisk[];
  questions: string[];
  chars: number;
  text: string;
};

/** The clauses a small contract is expected to have, with the words each language uses for them.
    Matched with Unicode-aware boundaries: a plain \b fails after “confidentialité”, because é is
    not a word character in JavaScript — which made a clause that WAS there look missing. */
const STANDARD: { id: string; label: string; variants: string[] }[] = [
  { id: "parties", label: "The parties are named", variants: ["entre les soussignés", "between", "parties", "الأطراف", "الطرفان"] },
  { id: "object", label: "What is being delivered", variants: ["objet", "object", "scope", "prestation", "deliverable", "livraison", "travaux", "الموضوع", "الخدمات"] },
  { id: "price", label: "Price and payment terms", variants: ["prix", "price", "montant", "honoraires", "paiement", "payment", "facture", "invoice", "acompte", "deposit", "tva", "الثمن", "الأداء", "الفاتورة"] },
  { id: "duration", label: "Duration and deadlines", variants: ["durée", "duration", "délai", "deadline", "échéance", "terme", "المدة", "أجل", "مدة"] },
  { id: "termination", label: "How it ends (termination)", variants: ["résiliation", "resiliation", "termination", "terminate", "préavis", "notice period", "annulation", "الإنهاء", "الفسخ", "الإشعار"] },
  { id: "confidentiality", label: "Confidentiality", variants: ["confidentialité", "confidentiality", "nda", "non-divulgation", "السرية"] },
  { id: "ip", label: "Who owns the work (IP)", variants: ["propriété intellectuelle", "intellectual property", "copyright", "droits d'auteur", "licence", "license", "cession", "الملكية الفكرية", "حقوق المؤلف"] },
  { id: "liability", label: "Liability and its cap", variants: ["responsabilité", "liability", "indemnité", "dommages", "المسؤولية", "التعويض"] },
  { id: "force", label: "Force majeure", variants: ["force majeure", "cas fortuit", "imprévision", "act of god", "القوة القاهرة"] },
  { id: "law", label: "Governing law", variants: ["droit applicable", "droit marocain", "loi marocaine", "governing law", "juridiction", "jurisdiction", "tribunaux", "arbitrage", "arbitration", "القانون المطبق", "الاختصاص", "التحكيم"] },
  { id: "data", label: "Personal data (if you handle customers' data)", variants: ["données personnelles", "personal data", "rgpd", "gdpr", "09-08", "cndp", "confidentialité des données", "المعطيات الشخصية"] },
];

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Unicode-aware whole-word search (é, ة, ç are letters, not separators). */
function findWord(text: string, variants: string[]): { index: number; word: string } | null {
  for (const word of variants) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, "iu");
    const match = pattern.exec(text);
    if (match) return { index: match.index, word };
  }
  return null;
}

export async function contractReview(input: {
  text?: string;
  url?: string;
  side?: string;
  signal?: AbortSignal;
  models?: string[];
}): Promise<ContractReview | { ok: false; error: string }> {
  let body = (input.text ?? "").trim();
  let title = "Contract";
  if (body.length < 400 && input.url?.trim()) {
    const page = await readPage(input.url.trim(), input.signal);
    if (!page) return { ok: false, error: "That link would not open — paste the contract text instead." };
    body = page.text;
    title = page.title || title;
  }
  if (body.length < 400) return { ok: false, error: "Paste the contract (at least a few paragraphs) or give a public link to it." };
  const source = body.slice(0, 18_000);

  const clauses: Clause[] = STANDARD.map((clause) => {
    const found = findWord(source, clause.variants);
    return {
      id: clause.id,
      label: clause.label,
      present: Boolean(found),
      ...(found ? { quote: source.slice(Math.max(0, found.index - 40), found.index + 120).replace(/\s+/g, " ").trim() } : {}),
    };
  });
  const missing = clauses.filter((clause) => !clause.present).map((clause) => clause.label);

  const side = (input.side ?? "").trim() || "the side that has to deliver the work";
  const prompt: ChatMessage[] = [
    {
      role: "system",
      content:
        `You read a contract for a small business. The reader is ${side}. ` +
        `A keyword scan of this document says these standard clauses are ${missing.length ? `MISSING: ${missing.join(", ")}` : "all present"}. ` +
        `Their language is the language of the document; answer in the language of THIS instruction (Darija in Latin letters stays Latin letters).\n\n` +
        "Answer with JSON only:\n" +
        '{"title":"what this document is, in 6 words","parties":["who signs, as written"],"summary":"3 sentences: what each side gives, for how much, for how long","key_terms":[{"label":"price / payment / deadline / duration / notice","value":"the number or the sentence, quoted"}],"risks":[{"severity":"high|medium|low","clause":"which clause","quote":"the exact words from the document","why":"what it costs the reader if it goes wrong","fix":"the sentence to add or replace"}],"questions":["what to ask the other side before signing"]}\n\n' +
        "Rules that matter: quote the document, never paraphrase a number; if a clause is missing say so in risks as a missing clause and give the sentence to add; 3 to 6 risks, the expensive ones first; 2 to 4 questions. Never invent an article number, a law, a court or a fine — if a licence or a lawyer is needed (employment, real estate, tax, regulated activity), put that in questions instead.",
    },
    { role: "user", content: `${title}\n\n${source}` },
  ];

  const verdict = await askJson<{
    title?: unknown;
    parties?: unknown;
    summary?: unknown;
    key_terms?: { label?: unknown; value?: unknown }[];
    risks?: { severity?: unknown; clause?: unknown; quote?: unknown; why?: unknown; fix?: unknown }[];
    questions?: unknown;
  }>(prompt, { temperature: 0.3, maxTokens: 3000, signal: input.signal, models: input.models });

  const risks: ContractRisk[] = (verdict?.risks ?? [])
    .map((risk) => ({
      severity: risk.severity === "high" || risk.severity === "low" ? (risk.severity as ContractRisk["severity"]) : "medium",
      clause: typeof risk.clause === "string" ? risk.clause.slice(0, 90) : "clause",
      quote: typeof risk.quote === "string" ? risk.quote.slice(0, 300) : "",
      why: typeof risk.why === "string" ? risk.why.slice(0, 400) : "",
      fix: typeof risk.fix === "string" ? risk.fix.slice(0, 400) : "",
    }))
    .filter((risk) => risk.why)
    .slice(0, 6);

  const keyTerms = (verdict?.key_terms ?? [])
    .map((term) => ({ label: typeof term.label === "string" ? term.label.slice(0, 60) : "", value: typeof term.value === "string" ? term.value.slice(0, 300) : "" }))
    .filter((term) => term.label && term.value)
    .slice(0, 8);

  if (!risks.length && !missing.length && !keyTerms.length) {
    return { ok: false, error: "Nothing usable came back — check that the text really is a contract, or try again." };
  }

  const review: ContractReview = {
    ok: true,
    title: typeof verdict?.title === "string" ? verdict.title.slice(0, 120) : title,
    parties: Array.isArray(verdict?.parties) ? verdict!.parties!.map((party) => (typeof party === "string" ? party.slice(0, 120) : "")).filter(Boolean).slice(0, 4) : [],
    summary: typeof verdict?.summary === "string" ? verdict.summary.slice(0, 800) : "",
    keyTerms,
    clauses,
    missing,
    risks,
    questions: Array.isArray(verdict?.questions) ? verdict!.questions!.map((question) => (typeof question === "string" ? question.slice(0, 240) : "")).filter(Boolean).slice(0, 4) : [],
    chars: body.length,
    text: "",
  };

  review.text = [
    `${review.title} — contract review (for ${side})`,
    review.parties.length ? `Parties: ${review.parties.join(" · ")}` : "",
    review.summary,
    keyTerms.length ? `Key terms:\n${keyTerms.map((term) => `- ${term.label}: ${term.value}`).join("\n")}` : "",
    `Clauses found: ${clauses.filter((clause) => clause.present).length}/${clauses.length}${missing.length ? ` · missing: ${missing.join(", ")}` : ""}`,
    risks.length ? `Risks:\n${risks.map((risk) => `- [${risk.severity}] ${risk.clause}: “${risk.quote}” → ${risk.why} Fix: ${risk.fix}`).join("\n")}` : "",
    review.questions.length ? `Ask before signing:\n${review.questions.map((question) => `- ${question}`).join("\n")}` : "",
    "This is not legal advice. For employment, a lease, tax, a regulated activity or an amount you cannot lose, take it to a Moroccan lawyer (avocat) before signing.",
  ]
    .filter(Boolean)
    .join("\n");

  return review;
}
