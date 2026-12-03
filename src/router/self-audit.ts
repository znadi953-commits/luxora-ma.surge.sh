import { BUILTIN_PROMPTS } from "@/chat-pro/library";
import { matchSpecialists, SPECIALISTS_TOTAL } from "./chat-agents48";
import { selectSkill } from "./chat-skills";
import { CHAT_SKILLS } from "./chat-skills.generated";
import { frontierSelfChecks } from "./frontier";

/* Auto-audit proactif du chat (pilier « se tester soi-même ») : une batterie
   DÉTERMINISTE qui tourne sans modèle — intégrité des registres (doublons,
   fiches vides), aiguillage des compétences et des spécialistes sur des
   questions étalons, et compteurs publics. Chaque écart devient un constat
   avec sévérité et correctif proposé ; rien ne se corrige tout seul :
   le propriétaire lit, décide, applique (gouvernance token 49/86). */

export type AuditFinding = {
  severity: "rouge" | "orange" | "vert";
  area: string;
  detail: string;
  fix: string;
};

export type SelfAuditReport = {
  at: string;
  counts: { skills: number; specialists: number; commands: number };
  score: { rouge: number; orange: number; vert: number; total: number };
  findings: AuditFinding[];
};

const SKILL_CASES: [string, string][] = [
  ["Comment travailler sur deux branches git en parallèle avec des worktrees ?", "git-worktrees-branches"],
  ["J'ai trouvé une collection de 2611 skills d'agents, je peux les installer toutes ?", "vetting-skills-agents-tiers"],
  ["C'est quoi le format officiel Agent Skills SKILL.md portable ?", "format-agent-skills-officiel"],
  ["Quelle est la différence entre un agent, une skill et des instructions ?", "architecture-agents-skills-instructions"],
  ["Quoi de neuf ces 30 derniers jours sur les agents IA ?", "veille-30-jours"],
  ["J'ai un TDAH, réponds-moi court et clair, une action à la fois", "reponses-compatibles-tdah"],
  ["AutoGPT ou n8n ou Flowise : quel agent IA open source gratuit choisir ?", "agents-ia-open-source-choix"],
  ["Créer une scène 3D animée en Three.js avec caméra en orbite", "threejs-animations-3d"],
  ["Comment découper mon stream en clips viraux 9:16 avec captions mot à mot ?", "clips-viraux-captions"],
  ["Assistant vocal ESP32 avec micro INMP441 et écran OLED", "esp32-assistant-vocal"],
  ["Un poster complet pour mon projet ESP32 avec schéma de câblage", "poster-projet-maker"],
  ["Architecture d'un drone quadcopter et boucles PID", "robotique-drones-architecture"],
  ["Donne-moi des projets Python d'automatisation pour débutant", "python-automation-projets"],
  ["Pentester ou SOC analyst : quelle carrière cyber choisir ?", "orientation-cyber-carrieres"],
  ["Comment segmenter mon réseau maison en VLAN pour l'IoT ?", "reseau-maison-vlan"],
  ["Comment mettre en place une stratégie de sauvegarde 3-2-1 ?", "sauvegarde-3-2-1"],
];

const SPECIALIST_CASES: [string, string[]][] = [
  ["Quelles sont mes obligations légales et contractuelles pour vendre en ligne ?", ["Legal & Compliance"]],
  ["Je veux tester la sécurité de mon propre site, par où commencer légalement ?", ["Cybersecurity & Pentest"]],
  ["Analyse financière : mes marges se dégradent, où regarder ?", ["Finance & Rentabilité"]],
  ["Analyse mes données de ventes et construis un modèle prédictif", ["Data Science"]],
  ["Audit SEO de mon site et vitesse de chargement", ["SEO"]],
  ["Ma facture AWS explose, optimise mes coûts cloud", ["Cloud"]],
  ["Mets en place un pipeline CI/CD avec rollback", ["DevOps"]],
  ["Adapte ma campagne au marché marocain, culture et langue", ["Localization"]],
  ["Stratégie TikTok pour lancer ma marque de cosmétiques", ["TikTok"]],
  ["Traduis et localise mon site en arabe dialectal marocain", ["Localization", "Translator"]],
];

export function runSelfAudit(): SelfAuditReport {
  const findings: AuditFinding[] = [];
  const push = (severity: AuditFinding["severity"], area: string, detail: string, fix: string) =>
    findings.push({ severity, area, detail, fix });

  /* 1. Intégrité des registres */
  const skillIds = CHAT_SKILLS.map((s) => s.id);
  const dupSkills = skillIds.filter((id, i) => skillIds.indexOf(id) !== i);
  if (dupSkills.length) push("rouge", "registre-compétences", `IDs de compétences en double : ${[...new Set(dupSkills)].join(", ")}`, "Fusionner ou renommer les fiches en double, puis relancer l'audit.");
  else push("vert", "registre-compétences", `${skillIds.length} compétences, aucun ID en double`, "—");
  const thin = CHAT_SKILLS.filter((s) => s.body.trim().length < 200);
  if (thin.length) push("orange", "registre-compétences", `${thin.length} compétence(s) au corps très court (< 200 car.) : ${thin.slice(0, 5).map((s) => s.id).join(", ")}`, "Étoffer le corps ou fusionner avec la compétence voisine.");
  const noKw = CHAT_SKILLS.filter((s) => !s.kw.trim());
  if (noKw.length) push("rouge", "registre-compétences", `${noKw.length} compétence(s) sans mots-déclencheurs : ${noKw.slice(0, 5).map((s) => s.id).join(", ")}`, "Ajouter des déclencheurs dans la langue des visiteurs.");
  const commands = BUILTIN_PROMPTS.filter((p) => p.command).map((p) => p.command);
  const dupCommands = commands.filter((c, i) => commands.indexOf(c) !== i);
  if (dupCommands.length) push("rouge", "registre-commandes", `Commandes / en double : ${[...new Set(dupCommands)].join(", ")}`, "Renommer la commande la moins utilisée.");
  else push("vert", "registre-commandes", `${commands.length} commandes /, aucun doublon`, "—");

  /* 2. Aiguillage compétences */
  let skillOk = 0;
  for (const [q, want] of SKILL_CASES) {
    const got = selectSkill(q)?.id ?? "(rien)";
    if (got === want) skillOk++;
    else push("orange", "aiguillage-compétences", `« ${q.slice(0, 60)}… » → ${got} (attendu ${want})`, "Renforcer les mots-déclencheurs de la compétence attendue ou réduire le chevauchement.");
  }
  push(skillOk === SKILL_CASES.length ? "vert" : "orange", "aiguillage-compétences", `${skillOk}/${SKILL_CASES.length} questions étalons bien aiguillées`, skillOk === SKILL_CASES.length ? "—" : "Corriger les écarts ci-dessus un par un, puis relancer.");

  /* 3. Aiguillage spécialistes */
  let specOk = 0;
  for (const [q, wants] of SPECIALIST_CASES) {
    const got = matchSpecialists(q, 1)[0]?.agent.name ?? "(rien)";
    if (wants.some((w) => got.includes(w))) specOk++;
    else push("orange", "aiguillage-spécialistes", `« ${q.slice(0, 60)}… » → ${got} (attendu ${wants.join(" ou ")})`, "Ajouter le pont de synonymes FR/AR sur la fiche attendue.");
  }
  push(specOk === SPECIALIST_CASES.length ? "vert" : "orange", "aiguillage-spécialistes", `${specOk}/${SPECIALIST_CASES.length} questions étalons bien aiguillées`, specOk === SPECIALIST_CASES.length ? "—" : "Corriger les écarts ci-dessus un par un, puis relancer.");

  const frontier = frontierSelfChecks();
  const bad = frontier.filter((c) => !c.ok);
  push(
    bad.length ? "orange" : "vert",
    "Capacités frontière (16-40 livrables)",
    bad.length
      ? `${bad.length}/${frontier.length} vérifications en échec : ${bad.map((c) => c.name).join(" ; ")}`
      : `${frontier.length}/${frontier.length} vérifications passent (télémétrie, énergie, Monte-Carlo, éthique, immunité, modes).`,
    bad.length ? "Corriger src/router/frontier.ts sur les cas nommés, retester avec test_frontier.mts." : "—",
  );

  const score = {
    rouge: findings.filter((f) => f.severity === "rouge").length,
    orange: findings.filter((f) => f.severity === "orange").length,
    vert: findings.filter((f) => f.severity === "vert").length,
    total: findings.length,
  };
  return {
    at: new Date().toISOString(),
    counts: { skills: CHAT_SKILLS.length, specialists: SPECIALISTS_TOTAL, commands: commands.length },
    score,
    findings,
  };
}
