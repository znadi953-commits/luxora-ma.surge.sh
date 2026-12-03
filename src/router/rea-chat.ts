import { reverseTarget } from "@/agent/reverse";
import { runReaCommand } from "@/rea/tools";
import type { Line } from "@/tools/types";

/* Moteur REA (Architecture & Inspection Statique Défensive) branché dans /chat.
 *
 * Ce module exécute RÉELLEMENT sur le serveur les deux briques d'inspection
 * statique déjà présentes dans le studio (`src/rea/tools.ts` + `src/agent/reverse.ts`)
 * quand un visiteur dans /chat demande une analyse d'architecture web, de bundle JS,
 * d'empreintes SHA-256, d'en-têtes ou d'indicateurs défensifs (IOCs), ou choisit
 * l'assistant « 🔬 REA ».
 *
 * Règles strictes :
 *   1. Analyse passive et statique uniquement (lecture d'en-têtes publics, bundles,
 *      empreintes cryptographiques, entropie, métadonnées de format).
 *   2. Refus immédiat de toute demande offensive (recherche de failles binaires
 *      exploitables, contournement de licence/DRM, génération d'exploits/shellcode,
 *      intrusion ou capture d'identifiants).
 *   3. Honnêteté totale sur les outils natifs locaux du dépôt `znadi953-commits/rea`
 *      (Ghidra, IDA, Frida, ADB, Rizin) : ils ne tournent pas sur Vercel Serverless.
 */

export const REA_CHAT_TRIGGER =
  /(\bhandasa\s*3?aksiya\b|\b3aksiya\b|هندسة\s*عكسية|تحليل\s*عكسي|تفكيك\s*(الموقع|التطبيق|الكود|الملف)|\breverse[- ]engineer(?:ing)?\b|\brétro[- ]ingénierie\b|\bretro[- ]ingenierie\b|^\s*rea\s+(inspect|hash|strings|entropy|hex|headers|archive|dex|js|iocs|pcap|help|ls)\b|\b(?:analyse|inspecte|fakkek|فكك)\s+(?:le\s+bundle|les?\s+headers?|l['’]apk|ce\s+binaire|had\s+l?site)\b)/i;

const OFFENSIVE_ABUSE_TRIGGER =
  /(\b(?:shellcode|rop\s*chain|buffer\s*overflow\s*exploit|heap\s*exploit|keygen|crack(?:er|ing)?|bypass\s*(?:drm|license|auth)|patch\s*binary|weaponiz|zero[- ]day\s*exploit|payload\s*reverse\s*shell)\b|كراك|تخطي\s*التفعيل|استغلال\s*ثغرة\s*ملف)/i;

const ARTIFACT_URL_EXT =
  /\.(apk|aab|dex|wasm|elf|exe|dll|so|zip|jar|pcap|pcapng|js|mjs|cjs)(\?|#|$)/i;

const EXPLICIT_VERB =
  /\b(inspect|hash|sha256|md5|strings|entropy|hex|headers|archive|dex|js|iocs|pcap)\b/i;

function linesToPlainText(lines: Line[], maxLines = 90): string {
  const out: string[] = [];
  for (const line of lines.slice(0, maxLines)) {
    switch (line.k) {
      case "title":
        out.push(`# ${line.text}`);
        break;
      case "sub":
      case "text":
      case "foot":
        out.push(line.text);
        break;
      case "kv":
        out.push(`- ${line.key}: ${line.value}`);
        break;
      case "ok":
        out.push(`✔ ${line.text}`);
        break;
      case "warn":
        out.push(`⚠ ${line.text}`);
        break;
      case "err":
        out.push(`✘ ${line.text}`);
        break;
      case "link":
        out.push(`${line.text} (${line.href})`);
        break;
      case "sep":
        out.push("---");
        break;
      default:
        break;
    }
  }
  if (lines.length > maxLines) {
    out.push(`… (+${lines.length - maxLines} lignes supplémentaires disponibles dans /rea)`);
  }
  return out.join("\n");
}

function extractFirstPublicUrl(text: string): string | null {
  const withoutCodeBlocks = text.replace(/```[\s\S]*?```/g, " ");
  const m = /https?:\/\/[^\s<>"'`)\]]+/i.exec(withoutCodeBlocks);
  return m ? m[0].replace(/[.,;:!?]+$/, "") : null;
}

function extractCodeSnippet(text: string): string | null {
  const fenced = /```(?:js|javascript|ts|typescript)?\s*\n([\s\S]{20,6000}?)```/i.exec(text);
  if (fenced?.[1]) return fenced[1].trim();
  return null;
}

export type ReaChatOutcome =
  | { kind: "none" }
  | { kind: "refused"; refusalText: string; notice: string }
  | { kind: "executed"; notice: string; statusLabel: string; evidenceBlock: string };

export async function runReaForChat(
  message: string,
  assistantName = "",
): Promise<ReaChatOutcome> {
  const isReaAssistant = /\brea\b|عكسية|audit statique/i.test(assistantName);
  const triggered = isReaAssistant || REA_CHAT_TRIGGER.test(message);
  if (!triggered) return { kind: "none" };

  if (OFFENSIVE_ABUSE_TRIGGER.test(message)) {
    const isAr = /[؀-ۿ]/.test(message);
    return {
      kind: "refused",
      notice: "🛡️ Garde-fou REA Défensif : demande offensive refusée (analyse défensive et statique uniquement).",
      refusalText: isAr
        ? "محرك **REA الدفاعي** مخصص فقط للفحص المعماري السلمي والتحليل الثابت للأمان (كشف الـ Stack، مراجعة الـ Headers، حساب بصمات SHA-256، فحص الـ JS Bundles، واستخراج مؤشرات التهديد IOCs لحماية تطبيقك). لا يمكنني المساعدة في كسر الحماية أو استغلال الثغرات أو توليد برمجيات هجومية. إذا أردت فحص موقعك أو ملف عام للتأكد من سلامته وإغلاق ما هو مكشوف، أرسل الرابط العام وسأعطيك التقرير الدفاعي."
        : "Le moteur **REA Défensif** du studio effectue uniquement de l'inspection architecturale passive et de l'analyse statique de sécurité (pile technique, en-têtes HTTP, inventaire des bundles JS, empreintes SHA-256, entropie et indicateurs défensifs IOCs pour protéger vos projets). Je ne peux pas aider au contournement de licences/DRM, au cracking ni à l'exploitation offensive de binaires. Donnez-moi une URL publique ou un extrait JS à auditer défensivement.",
    };
  }

  const url = extractFirstPublicUrl(message);
  const code = extractCodeSnippet(message);
  const verbMatch = EXPLICIT_VERB.exec(message);

  // 1) Direct REA command or binary/JS artifact URL
  if (url && (ARTIFACT_URL_EXT.test(url) || /^\s*rea\s+/i.test(message))) {
    const rawVerb = verbMatch?.[1]?.toLowerCase() ?? (/\.(js|mjs|cjs)(\?|$)/i.test(url) ? "js" : /\.(apk|zip|jar)(\?|$)/i.test(url) ? "archive" : /\.(pcap|pcapng)(\?|$)/i.test(url) ? "pcap" : "inspect");
    const verb = rawVerb === "sha256" || rawVerb === "md5" ? "hash" : rawVerb;
    const run = await runReaCommand(`${verb} ${url}`);
    const reportText = linesToPlainText(run.lines);
    return {
      kind: "executed",
      statusLabel: `🔬 REA Statique — exécution de \`rea ${verb}\` sur l'artefact…`,
      notice: `🔬 Moteur REA exécuté dans le chat : \`rea ${verb}\` (${run.ms} ms, analyse statique sans exécution).`,
      evidenceBlock:
        `PREUVES MESURÉES PAR LE MOTEUR REA STATIQUE DU STUDIO (commande réelle \`rea ${verb} ${url}\` exécutée en ${run.ms} ms) :\n` +
        `${reportText}\n\n` +
        `CONSIGNES REA DÉFENSIVES :\n` +
        `- Appuie toute ton analyse sur les mesures ci-dessus (empreintes, octets, entropie, sections, chaînes, hôtes) sans jamais inventer un hash, une bibliothèque ou une clé non listés.\n` +
        `- Reste strictement défensif : explique l'architecture constatée, les risques d'exposition éventuels et les remédiations concrètes (en-têtes, retrait de secrets exposés, désactivation des source maps publiques).\n` +
        `- Si une vérification dynamique locale est demandée (Ghidra, Frida, ADB du dépôt GitHub \`rea\`), précise honnêtement qu'elle ne tourne pas sur Vercel Serverless et renvoie aussi au laboratoire dédié [/rea](/rea) pour déposer un fichier jusqu'à 4 Mo.`,
    };
  }

  // 2) Website / Web App URL -> Passive architectural & exposure scan (`reverseTarget`)
  if (url) {
    try {
      const siteReport = await reverseTarget(url);
      return {
        kind: "executed",
        statusLabel: `🔬 REA Architecture — inspection passive de ${siteReport.host}…`,
        notice: `🔬 Moteur REA exécuté dans le chat : inspection passive de « ${siteReport.host} » (pile, bundles JS, en-têtes, expositions publiques).`,
        evidenceBlock:
          `PREUVES MESURÉES PAR LE MOTEUR REA ARCHITECTURE DU STUDIO (\`reverseTarget("${url}")\` — lecture publique et passive uniquement) :\n` +
          `${siteReport.text}\n\n` +
          `CONSIGNES REA DÉFENSIVES :\n` +
          `- Résume clairement dans la langue du visiteur (Darija si Darija) : 1) la pile technique détectée (framework, CDN, hébergement), 2) les bundles JS et API endpoints observés, 3) les fichiers publics & en-têtes de sécurité (CSP, HSTS, source maps exposées ou secrets accidentels), 4) les recommandations défensives concrètes.\n` +
          `- N'affirme jamais avoir récupéré du code privé non listé dans ce rapport et ne présente jamais cette lecture passive comme un test d'intrusion.`,
      };
    } catch (err) {
      return {
        kind: "executed",
        statusLabel: "🔬 REA — cible inaccessible",
        notice: `🔬 Moteur REA : lecture impossible (${err instanceof Error ? err.message : "hôte inaccessible"}).`,
        evidenceBlock:
          `RÉSULTAT DU MOTEUR REA : l'URL "${url}" n'a pas pu être lue (${err instanceof Error ? err.message : "erreur réseau"}). Dis-le honnêtement en une phrase sans inventer le contenu du site, et propose au visiteur de coller un extrait JS ou d'ouvrir [/rea](/rea).`,
      };
    }
  }

  // 3) Pasted JS / text snippet -> Static JS bundle + IOC inspection
  if (code || (message.length > 90 && /[{}();=]/.test(message))) {
    const snippet = (code ?? message).slice(0, 4000);
    const jsRun = await runReaCommand(`js ${snippet}`);
    const iocRun = await runReaCommand(`iocs ${snippet}`);
    return {
      kind: "executed",
      statusLabel: "🔬 REA Statique — analyse du code JS et des indicateurs (IOCs)…",
      notice: `🔬 Moteur REA exécuté dans le chat : \`rea js\` + \`rea iocs\` (${jsRun.ms + iocRun.ms} ms, analyse statique).`,
      evidenceBlock:
        `PREUVES MESURÉES PAR LE MOTEUR REA STATIQUE DU STUDIO SUR L'EXTRAIT FOURNI :\n` +
        `--- [rea js] ---\n${linesToPlainText(jsRun.lines, 50)}\n\n` +
        `--- [rea iocs] ---\n${linesToPlainText(iocRun.lines, 40)}\n\n` +
        `CONSIGNES REA DÉFENSIVES : détaille ce que fait réellement cet extrait (minification/obfuscation, bibliothèques reconnues, URLs/hôtes/clés trouvés) et comment sécuriser ou nettoyer le code de manière défensive.`,
    };
  }

  // 4) REA invoked without a URL or code snippet yet -> Honest capabilities & guidance
  return {
    kind: "executed",
    statusLabel: "🔬 REA — prêt à inspecter une cible publique ou un extrait",
    notice: "🔬 Mode REA Défensif actif : envoyez un lien public (site, bundle .js, archive) ou collez un extrait de code pour lancer la mesure réelle.",
    evidenceBlock:
      `CAPACITÉS RÉELLES DU MOTEUR REA DANS CE CHAT :\n` +
      `- En ligne ici dans /chat (exécuté réellement sur le serveur, passif et défensif) : inspection d'un site/web-app public (\`reverseTarget\` : stack, bundles JS, endpoints publics, source maps exposées, en-têtes HTTP, robots/sitemap/manifest) + les 11 commandes statiques \`rea\` (\`inspect\`, \`hash\`, \`strings\`, \`entropy\`, \`hex\`, \`headers\`, \`archive\`, \`dex\`, \`js\`, \`iocs\`, \`pcap\`) sur un lien public (jusqu'à 12 Mo) ou un extrait de code collé.\n` +
      `- Pour téléverser un fichier local depuis l'ordinateur/téléphone (jusqu'à 4 Mo) : laboratoire dédié [/rea](/rea).\n` +
      `- Limite honnête (dépôt CLI \`rea-agents\`) : les outils dynamiques ou lourds (Ghidra, IDA, Frida, ADB, Apktool, Rizin) s'exécutent uniquement sur une machine locale ou un VPS, jamais sur Vercel Serverless.\n` +
      `Demande au visiteur (dans sa langue, Darija s'il écrit en Darija) de coller le lien public ou l'extrait JS qu'il souhaite inspecter.`,
  };
}
