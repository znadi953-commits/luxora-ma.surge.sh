/* Regression check for src/agent/envelope.ts — the Muse Spark identity-substitution lesson,
   made runnable. Deterministic: no model, no network, no keys. Exits 1 on any failure.
   Run: npx tsx scripts/check_envelope.ts */

import { checkEnvelopeFidelity, envelopeRefusal } from "../src/agent/envelope";

let passed = 0;
let failed = 0;
const failures: string[] = [];
const ok = (name: string, condition: boolean, detail = "") => {
  if (condition) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; failures.push(name); console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
};

const CONV = "3tini rapport.pdf li 3ndek f desktop, ghadi ndiru review dyalo";
const CONV_SPACES = "open Budget 2026 Final.xlsx please, the one from last quarter";
const CONV_AR = "فتح ليا «سيرة ذاتية.docx» اللي فالهاتف";
const CONV_MULTI = "cv.docx and lettre-motivation.pdf, les deux";

// 1) verbatim filename → clean
const exact = checkEnvelopeFidelity({ path: "rapport.pdf" }, CONV);
ok("verbatim file passes", exact.substituted.length === 0 && exact.unanchored.length === 0);

// 2) extension drift — the dangerous class from the repro
const ext = checkEnvelopeFidelity({ path: "rapport.pptx" }, CONV);
ok("extension substitution is caught", ext.substituted.length === 1 && ext.substituted[0].meant === "rapport.pdf", JSON.stringify(ext));

// 3) separator/case/space drift that normalizes to the same string → clean
const styled = checkEnvelopeFidelity({ path: "Budget-2026-final.xlsx" }, CONV_SPACES);
ok("normalized match passes", styled.substituted.length === 0 && styled.unanchored.length === 0, JSON.stringify(styled));

// 4) Arabic filename with wrong extension → caught
const ar = checkEnvelopeFidelity({ path: "سيرة ذاتية.doc" }, CONV_AR);
ok("arabic filename substitution is caught", ar.substituted.length === 1, JSON.stringify(ar));

// 5) a name nobody mentioned → unanchored, not blocked
const invented = checkEnvelopeFidelity({ path: "notes.txt" }, CONV);
ok("invented name is unanchored, not substituted", invented.substituted.length === 0 && invented.unanchored.length === 1);

// 6) two real files, one swapped for a near-miss of the other
const swap = checkEnvelopeFidelity({ path: "cv.doc" }, CONV_MULTI);
ok("near-miss of a real sibling file is caught", swap.substituted.length === 1, JSON.stringify(swap));

// 7) prose that merely contains the word plus another extension — nothing file-like in corpus prose with no near-miss → unanchored allowed
const cold = checkEnvelopeFidelity({ path: "archive.zip" }, "salut, comment ça va ?");
ok("no corpus anchor at all → unanchored allowed", cold.unanchored.length === 1 && cold.substituted.length === 0);

// 8) non-file arguments are ignored entirely
const prose = checkEnvelopeFidelity({ query: "rapport.pdf", limit: 5, flag: true }, "bonjour"); // query contains the word but key-agnostic: value IS file-like
ok("file-like value in query arg is still checked (value-driven)", prose.unanchored.length === 1);

// 9) URLs are the gateway's job, not this module's
const url = checkEnvelopeFidelity({ url: "https://example.com/rapport.pdf" }, "bonjour");
ok("urls are not flagged here", url.substituted.length === 0 && url.unanchored.length === 0);

// 10) nested args are walked
const nested = checkEnvelopeFidelity({ input: { files: ["rapport.pptx", "notes.txt"] } }, CONV);
ok("nested file-like args are checked", nested.substituted.length === 1 && nested.unanchored.length === 1, JSON.stringify(nested));

// 11) refusal text names both values and demands the exact one
const refusal = envelopeRefusal(ext);
ok("refusal names used + meant values", Boolean(refusal && refusal.includes("rapport.pptx") && refusal.includes("rapport.pdf")));
ok("no substitution → no refusal", envelopeRefusal(exact) === null);

// 12) numbers, booleans, short strings untouched
const scalars = checkEnvelopeFidelity({ count: 42, on: true, tag: "ab" }, "bonjour");
ok("scalars ignored", scalars.substituted.length === 0 && scalars.unanchored.length === 0);

console.log(`\n${passed} passed · ${failed} failed`);
if (failed) { console.error(failures.join("\n")); process.exit(1); }
