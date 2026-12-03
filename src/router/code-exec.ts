import { runJs, runText, staticCheck } from "@/sandbox/js";

/* Exécution de code pour le visiteur du chat — le même bac à sable verrouillé
   que l'agent du studio (node:vm, aucun réseau, aucun disque, aucune variable
   d'environnement, 4 secondes), exposé comme branche déterministe : quand le
   visiteur colle un bloc ```js et demande de l'exécuter, le code tourne ici,
   pas dans la tête du modèle. La sortie, la valeur de retour ou l'erreur
   exacte sont répondues telles quelles. JavaScript uniquement — le dire. */

/* 0cz149 — le piège vécu par le propriétaire : l'ancien motif attrapait « run » ou
   « exécute » N'IMPORTE OÙ, donc un long prompt de CRÉATION (page 3D, landing…)
   recevait l'offre d'exécution au lieu du livrable. L'intention d'exécution doit
   être explicite et ciblée sur LE code (« exécute ce code », « run this code »…),
   jamais un mot perdu dans un brief de construction. */
export const CODE_EXEC_INTENT =
  /(ex[ée]cute[zr]?\s+(ce|le|mon|had)|lance[zr]?\s+ce code|run\s+(this|the|my)\s+code|execute\s+(this|the|my)|teste[zr]?\s+ce code|essaie\s+ce code|شغل هاد|نفذ هاد|شغّل هاد|نفّذ هاد)/i;

/* Un brief de création ne doit jamais être détourné vers le bac à sable :
   s'il demande de construire une page/un site/une scène, le créateur répond. */
export const CREATION_INTENT =
  /(landing page|single[- ]file|index\.html|three\.js|\.glb|scroll page|construis|cr[ée]e[zr]?\s+(moi\s+)?(un|une|la|ce)|build\s+(me\s+)?(a|the|this)|page web|site web|génère|genere)/i;

export function extractCodeBlock(message: string): string | null {
  const fenced = /```(?:js|javascript|ts|typescript)?\s*\n([\s\S]*?)```/i.exec(message);
  if (fenced && fenced[1].trim().length >= 3) return fenced[1].trim().slice(0, 40_000);
  return null;
}

/** Réponse déterministe complète, ou null si ce n'est pas une demande d'exécution. */
export async function codeExecReply(message: string): Promise<string | null> {
  if (!CODE_EXEC_INTENT.test(message)) return null;
  if (CREATION_INTENT.test(message)) return null; // un brief de construction va au créateur, pas au bac à sable
  const code = extractCodeBlock(message);
  if (!code) {
    /* L'offre d'exécution ne répond qu'aux demandes courtes et explicites :
       un long message sans bloc ```js n'est pas une demande d'exécution. */
    if (message.trim().length > 400) return null;
    return "Je peux exécuter du JavaScript dans un bac à sable (sans réseau, 4 secondes max). Collez le code dans un bloc ```js … ``` et dites « exécute ce code » — je vous renvoie la sortie réelle ou l'erreur exacte, pas une simulation.";
  }
  const problem = staticCheck(code);
  if (problem) {
    return `🧪 **Pas exécuté** — le contrôle statique du bac à sable refuse ce code : ${problem}\n\nLe bac à sable interdit notamment l'accès au réseau, au disque, aux variables d'environnement et aux minuteurs libres. Retirez ce qui dépasse et redemandez.`;
  }
  const result = await runJs(code, { timeoutMs: 4_000 });
  const body = runText(result);
  return [
    "🧪 **Résultat d'exécution réel** (bac à sable JavaScript du studio : aucun réseau, aucun disque, 4 s max) :",
    "",
    body,
    "",
    result.ok
      ? "C'est la sortie mesurée du code, pas une réponse de modèle. Pour un autre langage (Python…), je peux écrire et expliquer le code, mais pas l'exécuter ici."
      : "C'est l'erreur exacte renvoyée par l'exécution — corrigez la ligne indiquée et redemandez, je relancerai.",
  ].join("\n");
}
