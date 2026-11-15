import type { CmdId } from "./roles";

/* Les mots qui **reconnaissent** une commande — pas les mots que le site affiche.
 *
 * Ils sont ici, séparés de `roles.ts`, pour une raison de règle et pas de style : le site parle
 * français, anglais et arabe standard, jamais darija, **sauf** pour comprendre. Une phrase écrite en
 * darija ou en arabizi doit trouver la bonne commande ; ce fichier est la liste qui le permet, et il
 * ne rend jamais rien à l'écran. Le portier T164 vérifie exactement ça : ce fichier est déclaré
 * « reconnaissance » et le reste du bureau continue d'être scanné comme texte affiché.
 *
 * Trois langues par commande : français, anglais, arabe (et arabizi pour les mots que les gens
 * tapent vraiment — « bch7al », « ch7al »). Un mot vide n'a pas sa place ici : chaque entrée doit
 * apparaître dans une phrase réelle qu'on a déjà vue.
 */
export const MOTS: Record<CmdId, string[]> = {
  fiche: [],
  lancer: ["lance", "lancer", "execute la fiche", "شغل", "نفذ"],
  etat: ["etat", "statut", "qui fait quoi", "حالة"],
  plan: ["architecture", "plan", "agent", "noeud", "systeme", "concevoir", "هندسة", "وكيل", "خطة"],
  outils: ["outils", "outil", "tool", "capacites", "أدوات"],
  budget: ["budget", "tours", "boucle", "cout", "tokens", "ميزانية"],
  chercher: ["cherche", "chercher", "recherche", "source", "info", "search", "find", "look up", "ابحث", "مصادر"],
  sources: ["sources", "liens", "references", "مصادر", "روابط"],
  revue: ["code", "revue", "review", "bug", "refactor", "كود", "مراجعة"],
  route: ["route", "page", "lien", "verifie", "check", "exists", "مسار", "صفحة"],
  executer: ["execute", "lancer", "lance", "run", "repond", "repondre", "respond", "is it up", "sante", "works", "working", "fonctionne", "marche", "شغل", "نفذ", "يشتغل", "خبار"],
  boucle: ["boucle", "etapes", "step", "حلقة", "خطوات"],
  rappeler: ["memoire", "rappelle", "souviens", "historique", "ذاكرة", "تذكر"],
  empreinte: ["empreinte", "hash", "empreinte de la fiche", "بصمة"],
  frais: ["frais", "vieux", "date", "perime", "قديم", "تاريخ"],
  rediger: ["redige", "ecris", "texte", "paragraphe", "slogan", "ligne", "presente", "presentation", "صياغة", "اكتب"],
  resumer: ["resume", "resumer", "synthese", "condense", "تلخيص", "لخص"],
  comparer: ["compare", "comparer", "verifie le modele", "hallucine", "قارن"],
  chiffrer: ["prix", "tarif", "combien", "cout", "coute", "thaman", "ch7al", "how much", "price", "cost", "quote me", "بشحال", "ثمن", "سعر", "كم"],
  delais: ["delai", "delais", "jours", "combien de temps", "how long", "days", "delay", "deadline", "quand", "مدة", "أيام"],
  devis: ["devis", "quote", "proposition", "estimate", "estimation", "عرض", "تقدير"],
  phase: ["saas", "phase", "plan saas", "projet saas", "سaas", "مرحلة"],
  brief: ["brief saas", "plan complet", "tout le plan", "الموجز"],
};
