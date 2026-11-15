/* FAQ officielle de Zin — les réponses que l'équipe donnerait.
   Chaque entrée est un fait du site tel qu'il fonctionne aujourd'hui
   (compte d'abord, 7000 jetons de bienvenue, déconnexion dans le chat…).
   Si le site change, c'est ce fichier qu'on met à jour — l'assistant du coin
   relit ces entrées à chaque question, il ne les récite pas de mémoire. */

export type FaqEntry = { q: string; a: string; tags: string[] };

export const FAQ: FaqEntry[] = [
  {
    q: "Comment commencer sur Zin ?",
    a: "Créez un compte gratuit sur /signup (ou connectez-vous sur /login) : vous recevez 7000 jetons de bienvenue, puis vous arrivez directement dans le chat /chat. Le site s'ouvre sur la connexion — c'est la porte d'entrée, pour tout le monde.",
    tags: ["compte", "inscription", "commencer", "début", "signup", "تسجيل", "حساب", "نبدا"],
  },
  {
    q: "Le compte est-il gratuit ? Combien de jetons ?",
    a: "Oui, la création de compte est gratuite et crédite 7000 jetons de bienvenue. Les actions qui coûtent des jetons (générations, appels de modèles) sont débitées selon l'usage ; le solde est visible dans le compte.",
    tags: ["gratuit", "jetons", "tokens", "prix compte", "مجاني", "ثمن"],
  },
  {
    q: "Comment se déconnecter ?",
    a: "Dans le chat, le bouton rouge « Se déconnecter » en haut à droite : un clic efface la session et ramène à la page de connexion. Sans lui, un navigateur déjà connecté entre directement dans le chat — c'est normal.",
    tags: ["déconnexion", "logout", "sortir", "session", "خروج", "تسجيل الخروج"],
  },
  {
    q: "Quelles langues l'assistant et le chat parlent-ils ?",
    a: "Français, anglais, arabe et darija marocaine (lettres latines ou arabes — l'assistant suit l'écriture du visiteur). La voix du coin fonctionne en FR, AR et EN (reconnaissance et lecture du navigateur).",
    tags: ["langue", "darija", "arabe", "français", "anglais", "voix", "لغة", "دارجة", "عربية"],
  },
  {
    q: "Que peut faire le chat ?",
    a: "Discuter avec plusieurs modèles d'IA, créer des sites et des apps, générer des images, des vidéos et des films, travailler sur des fichiers (PDF, Office), et utiliser les agents spécialisés via le bouton AGENT. Le mode Site/App construit un vrai site dans la conversation.",
    tags: ["chat", "modèles", "site", "image", "vidéo", "film", "قدرات", "ماذا يفعل"],
  },
  {
    q: "Où trouver tous les agents et toutes les pages ?",
    a: "Dans le chat : le bouton AGENT (en bas à droite) liste les agents, et l'icône « Tout le site » (en bas à gauche) liste toutes les pages avec recherche. La page /team présente l'équipe complète des 25 agents par métier ; /agents-n8n présente la bibliothèque n8n téléchargeable.",
    tags: ["agents", "pages", "menu", "tout le site", "équipe", "وكلاء", "صفحات", "قائمة"],
  },
  {
    q: "Zin peut-il créer mon site web ? À quel prix ?",
    a: "Oui — soit vous-même dans le chat (mode Site/App), soit comme prestation du studio : les offres et prix de départ sont dans le catalogue /services (uniquement les prix qui y sont écrits ; le sur-mesure est sur devis). L'assistant ne donne jamais un prix qui n'est pas au catalogue.",
    tags: ["site web", "prix", "tarif", "prestation", "devis", "موقع", "ثمن", "سعر"],
  },
  {
    q: "Comment installer un agent sur mon propre site ou WhatsApp ?",
    a: "Plusieurs agents sont livrables : Site Agent s'installe par un code à coller ou un fichier téléchargeable (/site-agent) ; les agents WhatsApp (Réceptionniste, Production, Gestion Locative…) ont des workflows n8n téléchargeables sur leurs pages et sur /agents-n8n. Ils se branchent sur vos vrais outils (Sheets, WhatsApp, Telegram).",
    tags: ["installer", "widget", "n8n", "whatsapp", "mon site", "تثبيت", "واتساب"],
  },
  {
    q: "Mes données servent-elles à entraîner les modèles ?",
    a: "Non : les conversations et contenus des clients ne servent pas à entraîner de modèles. Les démos des agents publics ne stockent rien côté serveur ; en prestation, l'hébergement et l'accès se définissent avec le client (Maroc/UE, rôles, journaux d'audit — voir les pages des agents entreprise comme Contract Intelligence).",
    tags: ["données", "confidentialité", "privacy", "entraînement", "sécurité", "بيانات", "خصوصية", "أمان"],
  },
  {
    q: "Que ne fait pas Zin ? (limites honnêtes)",
    a: "Zin ne remplace pas un avocat (Contract Intelligence finit par « à valider par un juriste »), ne pilote pas de drone (DroneInsight analyse, le pilote agréé vole), ne fait pas bouger de robot réel dans la démo (Robot Polyvalent simule, l'exécution physique est chez le client), et n'invente jamais un prix, un chiffre ou une fonction absente du site.",
    tags: ["limites", "ne fait pas", "avocat", "drone", "robot", "حدود", "لا يفعل", "صدق"],
  },
  {
    q: "J'ai un problème ou une question humaine : qui contacter ?",
    a: "La page /support sert à ça (y compris la réinitialisation de mot de passe sans boucle e-mail). Pour une prestation, passez par le chat après connexion : l'équipe reprend la main sur les sujets qui dépassent l'assistant.",
    tags: ["support", "aide", "problème", "contact", "humain", "mot de passe", "دعم", "مساعدة", "اتصال"],
  },
  {
    q: "L'assistant du coin, c'est qui ?",
    a: "C'est le Site Agent de Zin : une IA qui connaît le contenu de ce site (pages, offres, FAQ, équipe) et répond dans la langue du visiteur, texte ou voix. Si on lui demande, il le dit en une phrase — puis il continue d'aider.",
    tags: ["qui es-tu", "assistant", "ia", "robot", "أنت", "من أنت", "مساعد"],
  },
];
