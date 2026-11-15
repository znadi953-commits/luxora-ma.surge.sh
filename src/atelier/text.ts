/* Le vocabulaire de l'atelier — partagé par la recherche et le tri.
 *
 * Avant ce fichier, la recherche et le score avaient deux listes de mots vides différentes, et le
 * score ne connaissait aucun mot vide arabe. Une instruction du but (« dis cela franchement »)
 * pouvait donc suffire à retenir une page sans rapport avec le sujet. Une seule tokenisation évite
 * ce désaccord.
 */

function normalizeToken(input: string): string {
  let word = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/^-+|-+$/g, "");

  /* Préfixes arabes attachés : بالمغرب → المغرب → مغرب ; للماء → ماء. On ne retire jamais une
   * lettre au milieu d'un mot, et on exige une longueur minimale pour ne pas casser les racines. */
  if (word.startsWith("لل") && word.length > 4) word = word.slice(2);
  else {
    if (/^[وبفكل]ال/u.test(word) && word.length > 5) word = word.slice(1);
    if (word.startsWith("ال") && word.length > 4) word = word.slice(2);
  }
  /* Pluriel et adjectif de « ماء » : المياه / مائية doivent pouvoir répondre à une question sur
   * الماء. C'est une normalisation lexicale limitée, pas une prétendue compréhension par un modèle. */
  if (["مياه", "مائي", "مائية", "مايي", "مايية"].includes(word)) return "ماء";
  return word;
}

const STOP_WORDS = [
  // français
  "le","la","les","un","une","des","de","du","et","ou","en","au","aux","pour","par","sur","dans","avec","sans","que","qui","quoi","dont","est","sont","a","à","il","elle","on","nous","vous","ils","elles","ce","cette","ces","se","sa","son","ses","plus","moins","très","tout","tous","toute","comme","mais","si","ne","pas","y","d","l","s","c","n","j","m","t","entre","leur","leurs","même","mêmes","être","avoir","fait","faire","afin","chez","cela","celui","celle","ceux","celles",
  // anglais
  "the","a","an","and","or","of","to","in","on","for","with","without","that","which","what","is","are","it","this","these","those","be","by","as","at","from","how","why","when","i","we","you","they","he","she","not","no","more","less","most","between","their","them","our","your","its","into","than","then","also","very","each","other","would","could","should","must","can","do","does","did",
  // arabe : particules, questions et auxiliaires
  "في","من","على","إلى","عن","مع","هذا","هذه","ذلك","تلك","التي","الذي","الذين","اللواتي","و","أو","أم","ثم","قد","لقد","كل","أي","بعض","بين","بينما","ضمن","ظل","دون","غير","عبر","حول","عند","لدى","حتى","بعد","قبل","كيف","كيفاش","ماذا","لماذا","علاش","هل","ما","لا","لم","لن","ليس","ليست","نعم","نفس","أكثر","أقل","جدا","فقط","أيضا","أيضاً","بشكل","شيء","كان","كانت","يكون","تكون","يمكن","يمكنك","نريد","يريد","تريد","يؤمن","تتحمل","تساعد","يساعد",
  // consignes rédactionnelles : ce ne sont pas le sujet d'une recherche documentaire
  "قارن","مقارنة","حلل","تحليل","اكتب","أكتب","بين","بيّن","وضح","اشرح","شرح","اعتمد","استعمل","استخدم","مصادر","مصدر","حقيقية","حقيقي","تخترع","تخترعي","رقم","أرقام","ارقام","دليل","دليلا","دليلاً","صراحة","بصراحة","فقل","قل","إذا","اذا","وإذا","واذا","تجد","لكل","ولا","compare","comparer","analyse","analyze","write","explain","sources","source","reliable","invent","number","numbers","evidence","comparez","analysez","écris","écrire","explique","expliquer","invente","chiffre","chiffres","preuve","preuves",
];

const STOP = new Set(STOP_WORDS.map(normalizeToken));

/** Full words, accent-free, with Arabic presentation forms and definite articles normalized. */
export function terms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .split(/\s+/)
    .map(normalizeToken)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

/** The leading subject anchors used for relevance. Later clauses often describe a constraint or a
 * desired comparison; they must not make a genuinely relevant source fail merely for being short. */
export function subjectTerms(topic: string): string[] {
  return terms(topic).slice(0, 6);
}

/** Minimum subject coverage for a candidate. Retrieval and ranking deliberately share this gate. */
export const MIN_SUBJECT_OVERLAP = 0.2;

/** Exact normalized words, plus the small legacy Latin compound allowance used by the scorer. */
export function subjectOverlap(topic: string, text: string): number {
  const wanted = new Set(subjectTerms(topic));
  if (!wanted.size) return 0;
  const found = new Set(terms(text));
  let hits = 0;
  for (const word of wanted) {
    if (found.has(word)) hits += 1;
    else if (/^[a-z0-9-]+$/.test(word) && word.length > 5 && [...found].some((candidate) => candidate.startsWith(word.slice(0, 5)))) hits += 0.5;
  }
  return Math.min(1, hits / wanted.size);
}
