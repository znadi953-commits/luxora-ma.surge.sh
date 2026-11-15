import type { Flow } from "./types";

/* Ready-made workflows to start from (copied into the user's own list when opened). */

export const TEMPLATES: Omit<Flow, "id" | "updatedAt">[] = [
  {
    name: "Veille d'actualité",
    emoji: "📰",
    description: "A topic → the latest news + Wikipedia → a short digest with sources, in French or Darija.",
    steps: [
      {
        id: "input",
        kind: "input",
        name: "Sujet",
        fields: [
          { key: "topic", label: "Sujet", value: "tourisme au Maroc" },
          { key: "lang", label: "Langue de la réponse", value: "français" },
        ],
      },
      { id: "web1", kind: "web", name: "Recherche web", mode: "search", text: "{{input.topic}}" },
      {
        id: "llm2",
        kind: "llm",
        name: "Résumé",
        model: "auto",
        system: "Tu es un journaliste précis. Tu n'inventes rien : tu utilises seulement les sources données et tu les cites [1], [2].",
        prompt: "Sources :\n{{web1}}\n\nÉcris en {{input.lang}} une veille sur « {{input.topic}} » : 5 points clés datés, puis une phrase « À retenir ».",
        temperature: 0.3,
      },
      { id: "output3", kind: "output", name: "Veille", text: "{{llm2}}" },
    ],
  },
  {
    name: "Article → post Instagram",
    emoji: "🔗",
    description: "A link → the page is read → a Darija caption with hashtags → a matching picture.",
    steps: [
      { id: "input", kind: "input", name: "Lien", fields: [{ key: "url", label: "Lien de l'article", value: "https://fr.wikipedia.org/wiki/Chefchaouen" }] },
      { id: "web1", kind: "web", name: "Lire la page", mode: "read", text: "{{input.url}}" },
      {
        id: "llm2",
        kind: "llm",
        name: "Légende",
        model: "auto",
        system: "You write Instagram captions in Moroccan Darija (Latin letters), friendly and short.",
        prompt: "From this page:\n{{web1}}\n\nWrite one Instagram caption (max 70 words) with a strong first line, 2 emojis and 6 relevant hashtags.",
        temperature: 0.8,
      },
      {
        id: "llm3",
        kind: "llm",
        name: "Prompt d'image",
        model: "auto",
        system: "You write prompts for an image model. Reply with the prompt only.",
        prompt: "Write one English prompt (max 50 words) for a photo that illustrates this post, no text in the image:\n{{llm2}}",
        temperature: 0.7,
      },
      { id: "image4", kind: "image", name: "Image", text: "{{llm3}}", ratio: "4:3" },
      { id: "output5", kind: "output", name: "Post", text: "{{llm2}}\n\n🖼️ {{image4}}" },
    ],
  },
  {
    name: "Support client avec mes documents",
    emoji: "📚",
    description: "A question → the passages of your documents that answer it → a cited answer (stops when nothing matches).",
    steps: [
      { id: "input", kind: "input", name: "Question", fields: [{ key: "question", label: "Question du client", value: "Quels sont vos horaires ?", long: true }] },
      { id: "knowledge1", kind: "knowledge", name: "Chercher dans mes documents", base: "", text: "{{input.question}}", topK: 4 },
      { id: "if2", kind: "if", name: "Trouvé ?", left: "{{knowledge1}}", op: "not_contains", right: "(no passage", otherwise: "stop" },
      {
        id: "llm3",
        kind: "llm",
        name: "Réponse",
        model: "auto",
        system: "Tu réponds aux clients avec politesse, seulement à partir des passages donnés. Cite les passages [1], [2]. Si la réponse n'y est pas, dis-le.",
        prompt: "Passages :\n{{knowledge1}}\n\nQuestion : {{input.question}}",
        temperature: 0.2,
      },
      { id: "output4", kind: "output", name: "Réponse", text: "{{llm3}}" },
    ],
  },
  {
    name: "Fiche business → textes du site",
    emoji: "🍽️",
    description: "A business (from Leads) → website copy: hero, about, 3 services, reviews line, call to action.",
    steps: [
      {
        id: "input",
        kind: "input",
        name: "Business",
        fields: [
          { key: "name", label: "Nom", value: "Dar Zitoune" },
          { key: "kind", label: "Activité", value: "restaurant marocain gastronomique" },
          { key: "city", label: "Ville", value: "Casablanca" },
          { key: "details", label: "Détails (adresse, téléphone, spécialités…)", value: "45 Bd Mohammed V · tajines, pastilla · réservation par WhatsApp", long: true },
        ],
      },
      {
        id: "llm1",
        kind: "llm",
        name: "Textes",
        model: "auto",
        system: "Tu es un copywriter web marocain. Textes concrets, chaleureux, sans clichés, en français.",
        prompt:
          "Écris les textes du site de « {{input.name}} » ({{input.kind}} à {{input.city}}). Infos : {{input.details}}.\nDonne : 1) titre d'accueil (max 8 mots) + sous-titre, 2) « À propos » (60 mots), 3) trois services avec une phrase chacun, 4) une phrase d'avis client crédible, 5) un appel à l'action.",
        temperature: 0.7,
      },
      { id: "output2", kind: "output", name: "Textes du site", text: "{{llm1}}" },
    ],
  },
  {
    name: "Idée → script de reel",
    emoji: "🎬",
    description: "An idea → 5 hooks → the best one is kept by a code step → a 30-second script with shots.",
    steps: [
      { id: "input", kind: "input", name: "Idée", fields: [{ key: "idea", label: "Idée du reel", value: "3 erreurs à éviter quand on visite Marrakech" }] },
      {
        id: "llm1",
        kind: "llm",
        name: "Hooks",
        model: "auto",
        system: "You write viral Instagram reel hooks in Moroccan Darija (Latin letters). One hook per line, no numbering, no quotes.",
        prompt: "Write 5 different hooks (max 12 words each) for a reel about: {{input.idea}}",
        temperature: 0.9,
      },
      {
        id: "code2",
        kind: "code",
        name: "Garder le 1er hook",
        code: "// the first non-empty line of the hooks\nconst lines = String(vars.llm1 || '').split('\\n').map(l => l.replace(/^[-*\\d.)\\s]+/, '').trim()).filter(Boolean);\nreturn lines[0] || '';",
      },
      {
        id: "llm3",
        kind: "llm",
        name: "Script",
        model: "auto",
        system: "You write 30-second reel scripts in Moroccan Darija (Latin letters) with shot directions in brackets.",
        prompt: "Hook: {{code2}}\nTopic: {{input.idea}}\nWrite the full script: hook (0-3 s), 3 beats, call to action. Add [shot] directions.",
        temperature: 0.8,
      },
      { id: "output4", kind: "output", name: "Script", text: "Hook : {{code2}}\n\n{{llm3}}" },
    ],
  },
  {
    name: "Idée → post → Telegram + X",
    emoji: "📣",
    description:
      "Une idée, une légende écrite pour le réseau, une image, puis l'envoi : Telegram pour la liste, X pour le public. Sans jeton les deux nœuds composent la requête exacte et n'envoient rien.",
    steps: [
      {
        id: "input",
        kind: "input",
        name: "L'idée",
        fields: [
          { key: "idea", label: "L'idée", value: "3 erreurs à éviter quand on visite Marrakech" },
          { key: "tone", label: "Le ton", value: "utile, sans hype" },
        ],
      },
      {
        id: "llm1",
        kind: "llm",
        name: "La légende",
        model: "auto",
        system:
          "Tu écris pour un compte professionnel. Une accroche, trois points, une phrase d'appel. Pas d'emoji en rafale, pas de « 🚀 ».",
        prompt:
          "Écris une légende Instagram sur « {{input.idea}} », ton {{input.tone}}. Termine par 5 hashtags pertinents, en minuscules. Maximum 900 caractères.",
        temperature: 0.6,
      },
      { id: "image2", kind: "image", name: "Le visuel", text: "a warm, editorial photo illustrating: {{input.idea}}", ratio: "4:3" },
      {
        id: "telegram3",
        kind: "telegram",
        name: "Telegram — la liste",
        text: "{{llm1}}\n\n{{image2}}",
        target: "",
        token: "",
      },
      {
        id: "x4",
        kind: "x",
        name: "X — le public",
        text: "{{input.idea}} — le fil complet sur Telegram.",
        target: "",
        token: "",
      },
      { id: "output5", kind: "output", name: "Ce qui est parti", text: "Telegram :\n{{telegram3}}\n\nX :\n{{x4}}" },
    ],
  },
];
