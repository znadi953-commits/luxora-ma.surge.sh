import type { Finding, RuleId, Severity } from "./types";
import type { SiteFacts, Report } from "./types";

/* Les règles — agent 2.
 *
 * Une règle n'existe que si elle peut nommer sa preuve. « CSP absente » n'est pas une opinion : c'est
 * un en-tête qui n'était pas dans la réponse. Chaque constat porte donc `where` (l'endroit exact) et
 * `evidence` (ce qui a été observé), et c'est ce couple qui part dans le PDF.
 *
 * Les règles sont volontairement peu nombreuses et toutes lisibles en une phrase : un rapport de
 * quarante lignes rouges ne se lit pas, et un client qui ne lit pas ne corrige rien.
 */

const ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4, ok: 5 };

function finding(rule: RuleId, severity: Severity, area: Finding["area"], agent: Finding["agent"], where: string, evidence: string, count?: number): Finding {
  return { rule, severity, area, agent, where, evidence, count };
}

export function judge(facts: SiteFacts): Finding[] {
  const out: Finding[] = [];
  const host = (() => {
    try {
      return new URL(facts.finalUrl).host;
    } catch {
      return facts.finalUrl;
    }
  })();

  /* ── agent 2 : ce qui est ouvert ────────────────────────────────────── */

  if (!facts.https) {
    out.push(finding("https", "critical", "securite", 2, facts.finalUrl, "La page est servie en http, sans chiffrement."));
  }

  if (facts.https && !facts.security.csp) {
    out.push(
      finding("csp", "high", "securite", 2, `en-tête content-security-policy · ${host}`, "Aucune politique de sécurité du contenu dans la réponse.", 0),
    );
  }
  if (facts.https && !facts.security.hsts) {
    out.push(
      finding("hsts", "high", "securite", 2, `en-tête strict-transport-security · ${host}`, "Rien n'oblige le navigateur à rester en https la prochaine fois."),
    );
  }
  if (!facts.security.frame) {
    out.push(
      finding("frame", "medium", "securite", 2, "en-têtes x-frame-options / frame-ancestors", "La page peut être affichée dans une iframe tierce."),
    );
  }
  if (!facts.security.nosniff) {
    out.push(finding("nosniff", "medium", "securite", 2, "en-tête x-content-type-options", "Le navigateur peut deviner le type d'un fichier servi."));
  }
  if (!facts.security.referrer) {
    out.push(finding("referrer", "low", "fuite", 2, "en-tête referrer-policy", "L'URL complète peut fuiter vers les sites tiers."));
  }
  if (!facts.security.permissions) {
    out.push(finding("permissions", "low", "securite", 2, "en-tête permissions-policy", "Caméra, micro et géolocalisation restent demandables par n'importe quel script."));
  }
  if (facts.mixed > 0) {
    out.push(
      finding("mixed", "high", "securite", 2, `${facts.mixed} ressource(s) en http dans une page https`, "Contenu mixte : la page se dit sûre et charge des fichiers qui ne le sont pas.", facts.mixed),
    );
  }
  if (facts.server || facts.poweredBy) {
    out.push(
      finding("banner", "low", "fuite", 2, `${facts.server ? `server: ${facts.server}` : ""}${facts.server && facts.poweredBy ? " · " : ""}${facts.poweredBy ? `x-powered-by: ${facts.poweredBy}` : ""}`, "La pile technique est annoncée dans les en-têtes."),
    );
  }

  const env = facts.probes.find((entry) => entry.path === "/.env");
  const git = facts.probes.find((entry) => entry.path === "/.git/HEAD");
  const exposed = [env, git].filter((entry) => entry?.status === 200).map((entry) => entry!.path);
  if (exposed.length) {
    out.push(
      finding("exposed", "critical", "fuite", 2, exposed.join(" · "), "Un fichier qui ne doit jamais être public répond 200 — lecture immédiate, sans authentification.", exposed.length),
    );
  }

  const secTxt = facts.probes.find((entry) => entry.path === "/.well-known/security.txt");
  if (!secTxt || secTxt.status !== 200) {
    out.push(finding("securit txt", "info", "securite", 2, "/.well-known/security.txt", "Aucune adresse où signaler une faille : un chercheur trouvera quelqu'un d'autre à qui parler."));
  }

  if (facts.links.blankUnsafe > 0) {
    out.push(
      finding("blank", "medium", "securite", 2, `${facts.links.blankUnsafe} lien(s) target="_blank" sans rel`, "L'onglet ouvert garde une poignée sur la page d'origine (tabnabbing).", facts.links.blankUnsafe),
    );
  }
  if (facts.forms.mailto > 0 || facts.forms.insecure > 0) {
    out.push(
      finding("form-target", "medium", "securite", 2, `${facts.forms.mailto} formulaire(s) mailto · ${facts.forms.insecure} en http`, "Les demandes ne sont pas enregistrées : elles partent dans un client mail, ou en clair."),
    );
  }
  if (facts.scripts.noSri > 0) {
    out.push(
      finding("third-party", "low", "securite", 2, `${facts.scripts.noSri} script(s) externe(s) sans attribut integrity`, "Un script tiers modifié passe sans que rien ne le signale.", facts.scripts.noSri),
    );
  }
  if (facts.emails > 0) {
    out.push(
      finding("emails", "low", "fuite", 2, `${facts.emails} adresse(s) e-mail en clair dans le texte`, "Une adresse lisible par un robot est une adresse revendue.", facts.emails),
    );
  }

  /* ── agent 1 : ce que la page dit, et ne dit pas ───────────────────── */

  if (facts.images.noAlt > 0) {
    out.push(
      finding("img-alt", "medium", "contenu", 1, `${facts.images.noAlt} image(s) sur ${facts.images.total} sans attribut alt`, "Ni lecteur d'écran ni moteur ne sait ce que montre l'image.", facts.images.noAlt),
    );
  }
  const media = facts.videos.tags + facts.videos.embeds;
  if (media > 0 && facts.videos.tracks === 0) {
    out.push(
      finding("video-track", "medium", "contenu", 1, `${media} vidéo(s) · 0 piste de sous-titres`, "Une vidéo sans sous-titres perd les sourds, les téléphones dans le métro, et la moitié de Google.", media),
    );
  }
  if (facts.headings.h1 === 0) {
    out.push(finding("h1", "high", "seo", 1, "aucun <h1> dans la page", "La page n'annonce pas son sujet, ni à Google ni au lecteur pressé."));
  } else if (facts.headings.h1 > 1) {
    out.push(finding("h1", "medium", "seo", 1, `${facts.headings.h1} <h1> dans la même page`, "Deux titres principaux : le moteur choisit à votre place.", facts.headings.h1));
  }
  if (!facts.description) {
    out.push(finding("description", "low", "seo", 1, "meta description absente", "Le résultat de recherche sera écrit par la machine, pas par vous."));
  }
  if (!facts.viewport) {
    out.push(finding("description", "medium", "contenu", 1, "meta viewport absente", "Sur un téléphone, la page s'affiche à l'échelle du bureau."));
  }
  if (facts.ms > 1_500) {
    out.push(finding("slow", "medium", "performance", 1, `${facts.ms} ms avant le premier octet`, "Le serveur met plus d'une seconde et demie à commencer à répondre.", facts.ms));
  }

  return out.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

/** La note : on part de 100 et chaque constat coûte ce qu'il coûte. Rien n'est arrondi vers le haut. */
export function score(findings: Finding[]): Report["score"] {
  const cost: Record<Severity, number> = { critical: 22, high: 12, medium: 6, low: 2, info: 1, ok: 0 };
  const by = (area: Finding["area"]) => Math.max(0, 100 - findings.filter((f) => f.area === area).reduce((sum, f) => sum + cost[f.severity], 0));
  const security = by("securite") - findings.filter((f) => f.area === "fuite").reduce((sum, f) => sum + cost[f.severity], 0);
  const content = by("contenu") - findings.filter((f) => f.area === "seo").reduce((sum, f) => sum + cost[f.severity], 0);
  const performance = by("performance");
  const total = Math.round((Math.max(0, security) * 0.5 + Math.max(0, content) * 0.3 + performance * 0.2));
  return { security: Math.max(0, security), content: Math.max(0, content), performance: Math.max(0, performance), total };
}

export function tally(findings: Finding[]): Report["counts"] {
  return {
    critical: findings.filter((f) => f.severity === "critical").length,
    high: findings.filter((f) => f.severity === "high").length,
    medium: findings.filter((f) => f.severity === "medium").length,
    low: findings.filter((f) => f.severity === "low").length,
  };
}
