import { readSite, BadUrl } from "./fetch-site";
import { judge, score, tally } from "./rules";
import type { Report } from "./types";

/* Le passage des trois agents sur une adresse.
 *
 * Une seule requête réseau (plus six sondes), un seul objet en sortie, et une règle : si la page ne
 * répond pas, on lève une erreur nommée. Un rapport vide serait pire qu'une erreur — il laisserait
 * croire que tout va bien.
 */

export class SiteDown extends Error {}
export class TooSlow extends Error {}

export async function runDiagnostic(rawUrl: string): Promise<Report> {
  let facts;
  try {
    facts = await readSite(rawUrl);
  } catch (error) {
    if (error instanceof BadUrl) throw error;
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new TooSlow("le site n'a pas répondu dans le délai");
    }
    throw new SiteDown(error instanceof Error ? error.message : "injoignable");
  }

  const findings = judge(facts);

  return {
    url: facts.finalUrl,
    generatedAt: new Date().toISOString(),
    facts,
    findings,
    score: score(findings),
    counts: tally(findings),
  };
}
