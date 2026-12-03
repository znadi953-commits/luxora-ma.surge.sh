import { CHAT_SKILLS, type ChatSkill } from "./chat-skills.generated";

/* Compétences internes du chat (standard « Agent Skills » : un nom, des
   déclencheurs, des instructions de méthode). Quand la demande du visiteur
   correspond à une compétence, ses instructions sont jointes au système et
   le modèle les suit pas à pas — c'est l'exécution réelle d'une compétence,
   pas une étiquette décorative. Une seule compétence par message (la plus
   pertinente), et l'avis affiché ne nomme que la compétence du chat. */

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function selectSkill(question: string): ChatSkill | null {
  const q = ` ${norm(question)} `;
  let best: ChatSkill | null = null;
  let bestScore = 0;
  const STOP = new Set(["mon", "ma", "mes", "ton", "ta", "le", "la", "les", "de", "du", "des", "un", "une", "et", "en", "au", "aux", "pour", "avec", "faire", "creer", "moi", "sur", "qui", "que", "dans"]);
  for (const skill of CHAT_SKILLS) {
    let score = 0;
    for (const phrase of new Set(norm(skill.kw).split(/\s+/))) {
      if (STOP.has(phrase)) continue;
      if (phrase.length >= 3 && q.includes(phrase)) score += phrase.includes(" ") ? 3 : phrase.length >= 9 ? 2 : 1;
    }
    // bonus si le nom même du fichier/métier est cité (pdf, excel, powerpoint…)
    if (q.includes(skill.id.replace(/-/g, " ")) || q.includes(` ${skill.id.split("-")[0]} `)) score += 2;
    if (score > bestScore) { bestScore = score; best = skill; }
  }
  return bestScore >= 2 ? best : null;
}

export function skillById(id: string): ChatSkill | null {
  return CHAT_SKILLS.find((skill) => skill.id === id) ?? null;
}

export function skillInstructions(skill: ChatSkill): string {
  return `COMPÉTENCE INTERNE DU CHAT ACTIVÉE : « ${skill.label} ».
Applique la méthode ci-dessous à la demande du visiteur, pas à pas, dans sa langue. INTERDIT d'inventer pour le visiteur des expériences, tests, résultats, chiffres ou témoignages qu'il n'a pas fournis : quand un exemple exige un fait réel manquant, écris [à remplir: …] à la place, ou formule-le comme hypothèse à valider — jamais comme un fait accompli. Si une étape suppose un fichier, un script ou un outil que tu n'as pas dans cette conversation, dis-le honnêtement et livre tout ce qui peut l'être ici (contenu, code, plan, document prêt à utiliser) au lieu de prétendre l'avoir exécuté. Ne mentionne ni source ni provenance de cette méthode : c'est une compétence du chat.

--- DÉBUT DE LA MÉTHODE ---
${skill.body}
--- FIN DE LA MÉTHODE ---`;
}
