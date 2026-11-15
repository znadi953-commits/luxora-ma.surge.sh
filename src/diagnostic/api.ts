import { BadUrl } from "./fetch-site";
import { SiteDown, TooSlow } from "./run";

/* Le garde-fou commun aux trois routes du diagnostic.
 *
 * Un diagnostic coûte six requêtes sortantes : sans plafond, la route devient un moyen de faire
 * taper six requêtes sur un site par n'importe qui, autant de fois qu'il veut. Donc trois par minute
 * et par adresse IP, et le refus est dit (« patientez ») au lieu d'un silence.
 */

const SEEN = new Map<string, number[]>();
const WINDOW = 60_000;

/* Deux seaux, parce que les deux routes ne coûtent pas la même chose : un scan sort six requêtes sur
 * un site qui n'est pas le nôtre (plafond serré), le script ne sort rien du tout (plafond large). */
const CAP: Record<"scan" | "script", number> = { scan: 8, script: 30 };

export function allow(key: string, bucket: "scan" | "script" = "scan"): boolean {
  const now = Date.now();
  const id = `${bucket}:${key}`;
  const mine = (SEEN.get(id) ?? []).filter((at) => now - at < WINDOW);
  if (mine.length >= CAP[bucket]) {
    SEEN.set(id, mine);
    return false;
  }
  mine.push(now);
  SEEN.set(id, mine);
  if (SEEN.size > 4_000) SEEN.clear();
  return true;
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return (forwarded.split(",")[0] || request.headers.get("x-real-ip") || "unknown").trim();
}

export function failure(error: unknown): { status: number; code: string; message: string } {
  if (error instanceof BadUrl) return { status: 400, code: "bad", message: error.message };
  if (error instanceof TooSlow) return { status: 504, code: "slow", message: "le site n'a pas répondu dans le délai" };
  if (error instanceof SiteDown) return { status: 502, code: "down", message: "le site n'a pas répondu" };
  return { status: 500, code: "unknown", message: error instanceof Error ? error.message : "erreur" };
}

export function asLang(value: string | null): "fr" | "en" | "ar" {
  return value === "en" || value === "ar" ? value : "fr";
}
