import { promises as dns } from "node:dns";

import { securityAudit, WEIGHT, type Finding, type SecurityAudit } from "@/security/audit";

import { CYBER_AGENTS, type CyberAgentId } from "./agents";

/* Le moteur des 8 agents : un seul audit réel du dépôt (HTTP/TLS/cookies/
   exposition), un seul passage DNS, une seule extraction forensique — puis
   chaque spécialiste lit LA PART qui relève de sa fiche. Aucun modèle de
   langage n'invente de constat : les fonctions ci-dessous ne font que
   router, filtrer et noter des observations déjà produites. */

export type AgentReport = {
  id: CyberAgentId;
  name: string;
  nameAr: string;
  n: number;
  task: string;
  tools: string[];
  cannot: string;
  score: number | null;
  status: "ok" | "attention" | "critique" | "sans-données";
  findings: Finding[];
  passed: string[];
  facts: string[];
};

export type CyberReport = {
  ok: true;
  schema: "zin.cyber/1";
  target: string;
  host: string;
  ranAt: string;
  globalScore: number;
  grade: string;
  agents: AgentReport[];
  roadmap: { horizon: "24 h" | "7 jours" | "30 jours"; actions: string[] }[];
  forensics?: ForensicsResult;
  doctrine: string[];
  text: string;
};

export type IocSet = { type: string; value: string; defanged: string; count: number };
export type SeSign = { label: string; evidence: string };
export type ForensicsResult = { total: number; sets: IocSet[]; note: string; signs: SeSign[] };

const SEV_ORDER: Record<Finding["severity"], number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

function scoreFrom(findings: Finding[], base = 100): number {
  const penalty = findings.reduce((sum, f) => sum + WEIGHT[f.severity], 0);
  return Math.max(0, Math.min(100, base - penalty));
}

function statusOf(findings: Finding[], hasData: boolean): AgentReport["status"] {
  if (!hasData) return "sans-données";
  if (findings.some((f) => f.severity === "critical" || f.severity === "high")) return "critique";
  if (findings.length) return "attention";
  return "ok";
}

function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);
}

/* ───────────────────────────── DNS / cloud ───────────────────────────── */

export type DnsResult = {
  host: string;
  a: string[];
  aaaa: string[];
  ns: string[];
  mx: string[];
  caa: string[];
  spf: string | null;
  dmarc: string | null;
  error?: string;
};

export async function dnsPosture(host: string): Promise<DnsResult> {
  const clean = host.replace(/^www\./, "");
  const get = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  };
  const [a, aaaa, ns, mx, txt, caa, dmarcTxt] = await Promise.all([
    get(() => dns.resolve4(clean), [] as string[]),
    get(() => dns.resolve6(clean), [] as string[]),
    get(() => dns.resolveNs(clean), [] as string[]),
    get(() => dns.resolveMx(clean), [] as { exchange: string; priority: number }[]),
    get(() => dns.resolveTxt(clean), [] as string[][]),
    get(() => dns.resolveCaa(clean), [] as { issue?: string; iodef?: string; issuewild?: string }[]),
    get(() => dns.resolveTxt(`_dmarc.${clean}`), [] as string[][]),
  ]);
  const flatTxt = txt.map((parts) => parts.join(""));
  const spf = flatTxt.find((t) => t.startsWith("v=spf1")) ?? null;
  const dmarc = dmarcTxt.map((parts) => parts.join("")).find((t) => t.startsWith("v=DMARC1")) ?? null;
  return {
    host: clean,
    a,
    aaaa,
    ns,
    mx: mx.map((m) => `${m.exchange} (prio ${m.priority})`),
    caa: caa.map((c) => c.issue ?? c.iodef ?? c.issuewild ?? "").filter(Boolean),
    spf,
    dmarc,
  };
}

function cloudFindings(dnsResult: DnsResult): { findings: Finding[]; passed: string[]; facts: string[] } {
  const findings: Finding[] = [];
  const passed: string[] = [];
  const facts: string[] = [
    `A : ${dnsResult.a.join(", ") || "aucun"}`,
    `AAAA : ${dnsResult.aaaa.join(", ") || "aucun"}`,
    `NS : ${dnsResult.ns.join(", ") || "aucun"}`,
    `MX : ${dnsResult.mx.join(", ") || "aucun"}`,
    `CAA : ${dnsResult.caa.join(", ") || "aucun"}`,
  ];
  const mk = (id: string, title: string, severity: Finding["severity"], evidence: string, fix: string): Finding => ({
    id,
    title,
    severity,
    phase: "transport",
    evidence,
    fix,
    verified: true,
  });
  if (!dnsResult.a.length && !dnsResult.aaaa.length) {
    findings.push(mk("dns-no-address", "Le domaine ne résout vers aucune adresse", "high", `A=${dnsResult.a.length} AAAA=${dnsResult.aaaa.length}`, "Publiez un enregistrement A ou AAAA vers votre hébergement."));
  } else passed.push("Le domaine résout (A/AAAA présents)");
  if (dnsResult.mx.length) {
    if (!dnsResult.spf) findings.push(mk("mail-no-spf", "Aucun SPF publié alors que le domaine reçoit du courrier", "medium", `MX présents, aucun TXT v=spf1 sur ${dnsResult.host}`, "Publiez un enregistrement SPF qui liste vos seuls expéditeurs légitimes, en terminant par -all."));
    else passed.push("SPF publié");
    if (!dnsResult.dmarc) findings.push(mk("mail-no-dmarc", "Aucun DMARC : votre domaine peut être usurpé par e-mail", "high", `Aucun TXT v=DMARC1 sur _dmarc.${dnsResult.host}`, "Publiez _dmarc avec p=none pour observer, puis montez vers p=quarantine puis p=reject."));
    else passed.push("DMARC publié");
    facts.push(`SPF : ${dnsResult.spf ?? "absent"}`);
    facts.push(`DMARC : ${dnsResult.dmarc ?? "absent"}`);
    if (dnsResult.dmarc && /p=none/.test(dnsResult.dmarc)) {
      findings.push(mk("mail-dmarc-none", "DMARC en mode observation (p=none) : l'usurpation n'est pas bloquée", "low", dnsResult.dmarc, "Après la phase d'observation, passez à p=quarantine puis p=reject."));
    }
  }
  if (!dnsResult.caa.length) {
    findings.push(mk("dns-no-caa", "Aucun CAA : n'importe quelle autorité peut émettre un certificat pour ce domaine", "low", `Aucun enregistrement CAA sur ${dnsResult.host}`, "Publiez un CAA qui limite l'émission à votre autorité de certification (ex. letsencrypt.org)."));
  } else passed.push("CAA publié (émission de certificats encadrée)");
  return { findings, passed, facts };
}

/* ─────────────────────────── forensique (IOC) ─────────────────────────── */

const DEFANG = (url: string) => url.replace(/^https?/i, (m) => (m.toLowerCase() === "https" ? "hxxps" : "hxxp")).replace(/\./g, "[.]");


/* Sémiotique défensive : les signes d'ingénierie sociale dans un texte collé
   (e-mail suspect, message) — urgence, autorité, menace, récompense, demande
   d'identifiants. Déterministe : motifs FR/EN, preuve = extrait du texte. */
const SE_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "Urgence artificielle", re: /\b(urgent|imm[ée]diatement|dans les 24\s?h|expire|expirera|aujourd['’]hui|act now|immediately|within 24 hours|final notice)\b/i },
  { label: "Menace / peur", re: /\b(compte (sera )?(suspendu|bloqu[ée]|ferm[ée])|acc[èe]s restreint|suspendu|blocked|terminated|legal action|poursuites)\b/i },
  { label: "Autorité invoquée", re: /\b(banque|administration|fisc|imp[ôo]ts|police|direction|service s[ée]curit[ée]|support technique|bank|irs|security team|it department)\b/i },
  { label: "Demande d'identifiants / paiement", re: /\b(mot de passe|identifiants|code (sms|de v[ée]rification|otp)|num[ée]ro de carte|password|verify your (account|identity)|confirm your (password|details)|gift ?card|virement)\b/i },
  { label: "Récompense / gain", re: /\b(vous avez gagn[ée]|gagnant|loterie|remboursement en attente|you (have )?won|prize|refund (is )?waiting|h[ée]ritage)\b/i },
  { label: "Pression au lien / à la pièce jointe", re: /\b(cliquez (ici|sur)|ouvrez la pi[èe]ce jointe|t[ée]l[ée]chargez le document|click (here|the link)|open the attachment|download the (file|document))\b/i },
];
export function socialEngineeringSigns(text: string): SeSign[] {
  const out: SeSign[] = [];
  for (const { label, re } of SE_PATTERNS) {
    const m = re.exec(text);
    if (m) {
      const at = Math.max(0, m.index - 30);
      out.push({ label, evidence: text.slice(at, m.index + m[0].length + 30).replace(/\s+/g, " ").trim() });
    }
  }
  return out;
}

export function extractIocs(text: string): ForensicsResult {
  const found = new Map<string, IocSet>();
  const add = (type: string, raw: string) => {
    const value = raw.trim().replace(/[),.;]+$/, "");
    if (!value) return;
    const key = `${type}:${value.toLowerCase()}`;
    const existing = found.get(key);
    if (existing) existing.count += 1;
    else found.set(key, { type, value, defanged: DEFANG(value), count: 1 });
  };
  for (const m of text.matchAll(/https?:\/\/[^\s"'<>]+/gi)) add("url", m[0]);
  for (const m of text.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)) {
    if (m[0].split(".").every((o) => Number(o) <= 255)) add("ipv4", m[0]);
  }
  for (const m of text.matchAll(/\b[a-f0-9]{64}\b/gi)) add("sha256", m[0]);
  for (const m of text.matchAll(/\b[a-f0-9]{40}\b/gi)) add("sha1", m[0]);
  for (const m of text.matchAll(/\b[a-f0-9]{32}\b/gi)) add("md5", m[0]);
  for (const m of text.matchAll(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)) add("email", m[0]);
  for (const m of text.matchAll(/(?<![\w.-])(?:[a-z0-9-]+\.)+(?:com|net|org|io|ma|fr|info|biz|xyz|top|ru|cn|online|site|shop)\b/gi)) {
    if (!m[0].includes("@")) add("domain", m[0]);
  }
  const sets = [...found.values()].sort((x, y) => y.count - x.count).slice(0, 120);
  return {
    total: sets.reduce((n, s) => n + s.count, 0),
    signs: socialEngineeringSigns(text),
    sets,
    note: sets.length
      ? `${sets.length} indicateurs uniques extraits du texte fourni (défangués : hxxp et [.]). Extraction déterministe — aucun indicateur inventé, aucun enrichissement externe appelé.`
      : "Aucun indicateur (IP, domaine, URL, hash, e-mail) trouvé dans le texte fourni.",
  };
}

/* ───────────────────────────── orchestration ─────────────────────────── */

export async function runCyber(input: { url: string; forensicsText?: string }): Promise<CyberReport | { ok: false; error: string }> {
  const audit = await securityAudit({ url: input.url });
  if (!("ok" in audit) || audit.ok !== true) return audit as { ok: false; error: string };
  const a = audit as SecurityAudit;
  const host = (() => {
    try {
      return new URL(a.finalUrl).hostname;
    } catch {
      return a.finalUrl;
    }
  })();
  const dnsResult = await dnsPosture(host).catch(
    (): DnsResult => ({ host, a: [], aaaa: [], ns: [], mx: [], caa: [], spf: null, dmarc: null, error: "dns failed" }),
  );
  const cloud = cloudFindings(dnsResult);
  const forensics = input.forensicsText?.trim() ? extractIocs(input.forensicsText.slice(0, 60_000)) : undefined;

  const byPhase = (phase: Finding["phase"]) => a.findings.filter((f) => f.phase === phase);
  const passedLabels = a.passed.map((p) => p.label);
  const mk = (
    id: CyberAgentId,
    findings: Finding[],
    passed: string[],
    facts: string[],
    hasData = true,
    score: number | null = null,
  ): AgentReport => {
    const def = CYBER_AGENTS.find((x) => x.id === id)!;
    const sorted = sortFindings(findings);
    return {
      id,
      name: def.name,
      nameAr: def.nameAr,
      n: def.n,
      task: def.task,
      tools: def.tools,
      cannot: def.cannot,
      score: score ?? (hasData ? scoreFrom(sorted) : null),
      status: statusOf(sorted, hasData),
      findings: sorted,
      passed,
      facts,
    };
  };

  /* 1 — Opérations : disponibilité + transport observés */
  const opsFacts = [
    `Statut HTTP : ${a.status} sur ${a.finalUrl}`,
    `Temps de réponse mesuré : ${a.ms} ms`,
    `HTTPS : ${a.https ? "oui" : "non"}`,
    a.tls ? `Certificat : ${a.tls.days} jours restants · ${a.tls.protocol} · émetteur ${a.tls.issuer}` : "Certificat : illisible",
  ];
  const opsFindings = byPhase("transport").filter((f) => /cert|expir|https|redirect|transport|tls/i.test(`${f.id} ${f.title}`));
  if (a.tls && a.tls.days <= 30) {
    opsFindings.push({ id: "ops-cert-soon", title: `Certificat à renouveler sous ${a.tls.days} jours`, severity: a.tls.days <= 7 ? "high" : "medium", phase: "transport", evidence: opsFacts[3], fix: "Renouvelez le certificat maintenant et activez le renouvellement automatique.", verified: true });
  }
  if (a.ms > 3_000) {
    opsFindings.push({ id: "ops-slow", title: `Réponse lente (${a.ms} ms) : disponibilité dégradée`, severity: "low", phase: "transport", evidence: opsFacts[1], fix: "Profilez le temps serveur et le poids de la page ; une cible lente est aussi un risque de déni de service facile.", verified: true });
  }

  /* 2 — Offensif autorisé : exposition observée uniquement */
  const exposureFindings = [...byPhase("exposure")];
  for (const probe of a.probes.filter((p) => p.verdict === "exposed")) {
    if (!exposureFindings.some((f) => f.url === probe.path || f.title.includes(probe.path))) {
      exposureFindings.push({ id: `probe-${probe.path}`, title: `Chemin sensible exposé : ${probe.path}`, severity: "high", phase: "exposure", evidence: `${probe.path} → HTTP ${probe.status} · ${probe.detail}`, fix: "Bloquez ce chemin côté serveur (règle 403/404) et retirez le fichier de la racine web.", verified: true, url: probe.path });
    }
  }

  /* 6 — GRC : carte de contrôles déterministe */
  const controls: { label: string; ok: boolean | null; why: string }[] = [
    { label: "Transport chiffré (HTTPS + certificat valide)", ok: a.https && Boolean(a.tls && a.tls.days > 0), why: a.tls ? `${a.tls.days} jours restants` : "certificat illisible" },
    { label: "En-têtes de protection (CSP/HSTS/clickjacking)", ok: !byPhase("headers").some((f) => f.severity === "high" || f.severity === "critical") ? (byPhase("headers").length ? null : true) : false, why: `${byPhase("headers").length} constat(s) en-têtes` },
    { label: "Cookies de session durcis", ok: a.cookies.length ? a.cookies.every((c) => c.secure && c.httpOnly) : null, why: `${a.cookies.length} cookie(s) observé(s)` },
    { label: "Anti-usurpation e-mail (SPF + DMARC)", ok: dnsResult.mx.length ? Boolean(dnsResult.spf && dnsResult.dmarc && !/p=none/.test(dnsResult.dmarc)) : null, why: dnsResult.mx.length ? `SPF ${dnsResult.spf ? "oui" : "non"} · DMARC ${dnsResult.dmarc ? "oui" : "non"}` : "pas de MX : non applicable" },
    { label: "Émission de certificats encadrée (CAA)", ok: dnsResult.caa.length ? true : false, why: dnsResult.caa.length ? dnsResult.caa.join(", ") : "aucun CAA" },
    { label: "Aucun fichier sensible exposé", ok: !a.probes.some((p) => p.verdict === "exposed"), why: `${a.probes.filter((p) => p.verdict === "exposed").length} chemin(s) exposé(s)` },
  ];
  const grcFindings: Finding[] = controls
    .filter((c) => c.ok === false)
    .map((c, i) => ({ id: `grc-${i}`, title: `Contrôle non conforme : ${c.label}`, severity: "medium" as const, phase: "headers" as const, evidence: c.why, fix: "Corrigez le constat de l'agent spécialiste correspondant, puis relancez l'audit pour repasser ce contrôle au vert.", verified: true }));
  const grcScore = Math.round((controls.filter((c) => c.ok === true).length / controls.filter((c) => c.ok !== null).length || 1) * 100);
  const grcPassed = controls.filter((c) => c.ok === true).map((c) => `${c.label} — ${c.why}`);
  const grcFacts = controls.map((c) => `${c.ok === true ? "✔" : c.ok === false ? "✘" : "?"} ${c.label} : ${c.why}`);

  const agentReports: AgentReport[] = [
    mk("operations", opsFindings, a.https && a.tls && a.tls.days > 30 ? ["Actif joignable, HTTPS actif, certificat à plus de 30 jours"] : [], opsFacts, true, a.tls && a.tls.days > 0 ? scoreFrom(opsFindings) : 40),
    mk("offensive", exposureFindings, a.probes.filter((p) => p.verdict !== "exposed").map((p) => `${p.path} : ${p.verdict}`), a.probes.map((p) => `${p.path} → ${p.status} (${p.verdict})`)),
    mk("defensive", byPhase("headers"), passedLabels, byPhase("headers").length ? [] : ["Aucun constat d'en-tête : les protections observées tiennent."]),
    mk("cloud", cloud.findings, cloud.passed, cloud.facts),
    mk("appsec", [...byPhase("session"), ...byPhase("client"), ...byPhase("supply")], passedLabels, a.cookies.map((c) => `Cookie ${c.name} : Secure=${c.secure} HttpOnly=${c.httpOnly} SameSite=${c.sameSite || "—"}`)),
    mk("grc", grcFindings, grcPassed, grcFacts, true, grcScore),
    mk(
      "forensics",
      forensics && forensics.sets.length
        ? [{ id: "ioc-found", title: `${forensics.sets.length} indicateurs extraits du texte fourni`, severity: "info", phase: "client", evidence: forensics.note, fix: "Partagez-les sous forme défanguée, bloquez-les dans vos outils, et conservez le texte d'origine comme preuve (hash + date).", verified: true }]
        : [],
      forensics ? [forensics.note] : [],
      forensics ? [...forensics.sets.slice(0, 30).map((s) => `${s.type} · ${s.defanged} ×${s.count}`), ...forensics.signs.map((x) => "Signe SE : " + x.label + " - " + x.evidence)] : ["Aucun texte forensique fourni dans ce lancement."],
      Boolean(forensics),
      forensics ? 100 : null,
    ),
    mk("architecture", [], [], [], true, null),
  ];

  /* 8 — Architecture : feuille de route depuis toutes les gravités */
  const all = agentReports.flatMap((r) => r.findings.map((f) => ({ agent: r.name, f })));
  const roadmap: CyberReport["roadmap"] = [
    { horizon: "24 h", actions: all.filter((x) => x.f.severity === "critical" || x.f.severity === "high").map((x) => `[${x.agent}] ${x.f.title} — ${x.f.fix}`) },
    { horizon: "7 jours", actions: all.filter((x) => x.f.severity === "medium").map((x) => `[${x.agent}] ${x.f.title} — ${x.f.fix}`) },
    { horizon: "30 jours", actions: all.filter((x) => x.f.severity === "low" || x.f.severity === "info").map((x) => `[${x.agent}] ${x.f.title} — ${x.f.fix}`) },
  ];
  const archFacts = [
    `${all.length} constat(s) au total sur 7 agents de mesure`,
    `Critiques/élevés : ${all.filter((x) => x.f.severity === "critical" || x.f.severity === "high").length}`,
    `Note globale héritée de l'audit : ${a.grade} (${a.score}/100)`,
  ];
  const arch = agentReports.find((r) => r.id === "architecture")!;
  arch.facts = archFacts;
  arch.passed = roadmap.every((r) => !r.actions.length) ? ["Aucune action requise : la feuille de route est vide."] : [];
  arch.status = roadmap[0].actions.length ? "critique" : roadmap[1].actions.length ? "attention" : "ok";
  arch.score = a.score;


  /* Doctrine d'analyse (tradecraft défensif) : décision froide, théorie des
     jeux défenseur/attaquant, lecture des signes — calculée depuis les
     constats réels, jamais récitée comme un slogan. */
  const critHigh = all.filter((x) => x.f.severity === "critical" || x.f.severity === "high");
  const exposed = a.probes.filter((pr) => pr.verdict === "exposed").length;
  const doctrine: string[] = [
    "Décision froide (réponse à incident) : PAUSE → faits d'abord, récits ensuite. L'émotion est une donnée (elle signale l'enjeu), pas un pilote : on nomme le déclencheur, on sépare faits vérifiés et hypothèses, on décide, on ferme la porte — puis on débriefe à froid.",
    `Filtre d'objectif avant chaque action : l'action sert-elle l'objectif (contenir, prouver, restaurer) ? Quels risques, quelles issues de repli ? Constats critiques/élevés : ${critHigh.length}, chemins sensibles exposés : ${exposed}.`,
    exposed
      ? `Théorie des jeux (défense) : ${exposed} chemin(s) exposé(s) augmentent le gain de l'attaquant à coût nul — les fermer inverse la matrice des gains : son option la moins chère disparaît, la vôtre (corriger) coûte une règle serveur.`
      : "Théorie des jeux (défense) : aucun chemin sensible exposé observé — l'option la moins chère de l'attaquant est fermée sur cette surface ; l'équilibre tient tant que les correctifs 7/30 jours sont appliqués.",
    critHigh.length
      ? `Séquence « froid » active : ${critHigh.length} constat(s) critique(s)/élevé(s) → contenir d'abord (24 h), analyser ensuite, communiquer en dernier. Aucune action irréversible sous pression.`
      : "Séquence « froid » : aucun constat critique/élevé — rester en amélioration continue, pas en mode incident.",
    ...(forensics?.signs.length
      ? [`Lecture des signes (texte forensique) : ${forensics.signs.length} signe(s) d'ingénierie sociale détecté(s) — ${forensics.signs.map((x) => x.label).join(", ")}. Un signe hors contexte ne prouve rien : croisez avec les indicateurs extraits avant de conclure.`]
      : []),
  ];

  const lines: string[] = [
    `CYBERSECURITY — rapport du propriétaire · ${new Date().toISOString()}`,
    `Actif déclaré : ${a.finalUrl} · note globale ${a.grade} (${a.score}/100)`,
    "",
  ];
  for (const r of agentReports) {
    lines.push(`## ${r.n}. ${r.name} (${r.nameAr}) — ${r.status}${r.score !== null ? ` · ${r.score}/100` : ""}`);
    lines.push(`Tâche : ${r.task}`);
    for (const f of r.facts) lines.push(`• ${f}`);
    for (const f of r.findings) lines.push(`[${f.severity.toUpperCase()}] ${f.title} — preuve : ${f.evidence} — correction : ${f.fix}`);
    for (const p of r.passed) lines.push(`✔ ${p}`);
    lines.push(`Limite : ${r.cannot}`, "");
  }
  lines.push("## Doctrine d'analyse (décision froide · jeux · signes)");
  for (const d of doctrine) lines.push(`- ${d}`);
  lines.push("");
  lines.push("## Feuille de route");
  for (const step of roadmap) {
    lines.push(`### ${step.horizon}`);
    lines.push(...(step.actions.length ? step.actions.map((x) => `- ${x}`) : ["- (rien)"]));
  }

  return {
    ok: true,
    schema: "zin.cyber/1",
    target: input.url,
    host,
    ranAt: new Date().toISOString(),
    globalScore: a.score,
    grade: a.grade,
    agents: agentReports,
    roadmap,
    forensics,
    doctrine,
    text: lines.join("\n"),
  };
}
