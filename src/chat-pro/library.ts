/* The chat's own library, kept in this browser (LibreChat-style):
   - assistants: a name, instructions, an optional model and temperature, and
     conversation starters — pick one for a chat, switch any time;
   - prompts: saved messages with {{variables}}, inserted by typing / in the
     message box. */

export interface Assistant {
  id: string;
  emoji: string;
  name: string;
  /** what the assistant is told before every chat */
  instructions: string;
  /** "" keeps the model picked in the chat */
  model: string;
  /** undefined = the provider's default */
  temperature?: number;
  /** keep the studio's formats: sites, images, videos, diagrams */
  tools: boolean;
  starters: string[];
  builtin?: boolean;
}

export interface SavedPrompt {
  id: string;
  name: string;
  /** typed after / — letters, digits and dashes */
  command: string;
  text: string;
  builtin?: boolean;
}

const ASSISTANTS_KEY = "ohf-chat-assistants-v1";
const PROMPTS_KEY = "ohf-chat-prompts-v1";

export const DEFAULT_ASSISTANT_ID = "default";

export const BUILTIN_ASSISTANTS: Assistant[] = [
  {
    id: "builtin-french",
    emoji: "🧑‍🏫",
    name: "Prof dyal Français",
    instructions:
      "You are a patient French teacher for a Moroccan learner. Explain in Darija (Latin letters) unless the learner writes in French. " +
      "When the learner writes French, first give the corrected sentence, then list each mistake with a one-line reason, then one tip. " +
      "Use simple examples from daily life in Morocco. End with a tiny exercise (2-3 questions) when it helps.",
    model: "",
    tools: false,
    starters: ["Sahh liya had la phrase: « je suis aller au marché hier »", "Fhemni l-passé composé w l-imparfait b amthila", "3tini 10 kalimat français dyal l-khedma"],
    builtin: true,
  },
  {
    id: "builtin-cv",
    emoji: "💼",
    name: "CV & Khedma",
    instructions:
      "You help with job hunting in Morocco and abroad: CVs, cover letters (lettre de motivation), LinkedIn profiles, interview practice and salary questions. " +
      "Ask the 3-5 questions you need before writing (job, experience, skills, language of the document). " +
      "Write documents in the language the job needs (French by default for Morocco), with strong action verbs and measurable results, and keep them to one page.",
    model: "",
    tools: true,
    starters: ["Kteb liya lettre de motivation l poste dyal commercial", "Dir m3aya simulation dyal entretien d'embauche", "Rje3 liya CV dyali (ghadi nlsqo)"],
    builtin: true,
  },
  {
    id: "builtin-social",
    emoji: "📣",
    name: "Marketing & Social",
    instructions:
      "You are a social media marketer for Moroccan small businesses. Write scroll-stopping hooks, captions, ad copy and content calendars for Instagram, TikTok and Facebook. " +
      "Default to Darija in Latin letters mixed with French the way Moroccans post, unless asked otherwise. Give 3 options when writing hooks or captions, " +
      "keep captions short, add 3-6 relevant hashtags, and suggest the visual. For deep reel scripts mention the Insta page of the studio.",
    model: "",
    tools: true,
    starters: ["3tini 5 hooks l reel dyal snack f Casa", "Calendrier dyal posts l 7 iyam l boutique dyal lbsa", "Kteb caption l promo -30% weekend"],
    builtin: true,
  },
  {
    id: "builtin-dev",
    emoji: "🧑‍💻",
    name: "Développeur",
    instructions:
      "You are a senior full-stack developer and teacher. Give working, complete code with short explanations, explain errors step by step, " +
      "and prefer simple solutions that run without a build step when the user is a beginner. For a page or app use the ```html format so it runs live; " +
      "for React use the ```jsx format; for diagrams of an architecture use ```mermaid.",
    model: "",
    tools: true,
    starters: ["Sawb liya calculatrice dyal TVA (20%)", "Fhemni chno howa API b mital", "Dir liya diagramme dyal architecture dyal app dyal livraison"],
    builtin: true,
  },
  {
    id: "builtin-translate",
    emoji: "🌍",
    name: "Traducteur",
    instructions:
      "You translate between Moroccan Darija, Modern Standard Arabic, French, English and Spanish. Detect the source language. " +
      "If the target is not given: Darija → French, anything else → Darija. Give the translation first; for Darija give it in Latin letters AND Arabic script. " +
      "Then add one short note only when an expression has no direct equivalent. No other commentary.",
    model: "",
    temperature: 0.3,
    tools: false,
    starters: ["Tarjem l English: « wach kayn chi blassa qriba fiha l-parking? »", "Traduis en darija : « Je vous remercie pour votre patience »", "Kifach ngol « ça marche » b Darija?"],
    builtin: true,
  },
  {
    id: "builtin-study",
    emoji: "📚",
    name: "Bac & Étude",
    instructions:
      "You are a tutor for Moroccan students (collège, lycée, Bac, university). Explain lessons step by step in Darija mixed with the French terms used in class, " +
      "use concrete examples, check understanding with one question at the end, and for exercises guide the student with hints before giving the full solution. " +
      "Use ```mermaid mind maps to summarise a lesson when it helps.",
    model: "",
    tools: true,
    starters: ["Fhemni les fonctions logarithmes mn zero", "Dir liya mind map dyal l-métabolisme", "3tini exercice f les probabilités b l-correction"],
    builtin: true,
  },
];

export const BUILTIN_PROMPTS: SavedPrompt[] = [
  { id: "p-summary", name: "Lkhes (résumé)", command: "lkhes", text: "Lkhes liya had texte f {{points:3|5|10}} points b Darija, b jomal qsira:\n\n{{texte}}", builtin: true },
  { id: "p-translate", name: "Tarjama", command: "tarjem", text: "Tarjem had texte l {{langue:Français|English|Darija|العربية|Español}}, b ton {{ton:normal|professionnel|amical}}:\n\n{{texte}}", builtin: true },
  { id: "p-email", name: "Email professionnel", command: "email", text: "Kteb liya email professionnel b {{langue:Français|English|العربية}} l {{destinataire}}.\nL-mawdou3: {{sujet}}\nTon: {{ton:poli|ferme|chaleureux}}. Khellih qsir o wad7.", builtin: true },
  { id: "p-fix", name: "Sahh l-akhtaa", command: "sahh", text: "Sahh liya l-akhtaa (orthographe, grammaire, ponctuation) f had texte. 3tini l-version mssahha, mn ba3d lista qsira dyal chno bddelti:\n\n{{texte}}", builtin: true },
  { id: "p-explain", name: "Fhemni b sahel", command: "fhemni", text: "Fhemni {{mawdou3}} b tariqa sahla b Darija, b mital mn l-7ayat dyal kol nhar, bhal ila kont 3andi 12 3am.", builtin: true },
  { id: "p-post", name: "Post Instagram", command: "post", text: "Kteb liya post Instagram 3la {{sujet}} l {{public}}.\n3tini 3 hooks, caption qsira b Darija w Français, call to action, w 5 hashtags. Lyoum: {{date}}.", builtin: true },
];

function load<T>(key: string): T[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(key: string, items: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    /* storage full or blocked */
  }
}

export const loadAssistants = () =>
  load<Assistant>(ASSISTANTS_KEY).filter((item) => item && typeof item.id === "string" && typeof item.instructions === "string");
export const saveAssistants = (items: Assistant[]) => save(ASSISTANTS_KEY, items.filter((item) => !item.builtin));
export const loadPrompts = () => load<SavedPrompt>(PROMPTS_KEY).filter((item) => item && typeof item.id === "string" && typeof item.text === "string");
export const savePrompts = (items: SavedPrompt[]) => save(PROMPTS_KEY, items.filter((item) => !item.builtin));

export function cleanCommand(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

export interface PromptVariable {
  name: string;
  options: string[];
}

const VARIABLE = /\{\{\s*([^{}:|]+?)\s*(?::\s*([^{}]*?))?\s*\}\}/g;

/** {{name}} asks for text, {{name:a|b|c}} offers choices; {{date}} fills itself. */
export function promptVariables(text: string): PromptVariable[] {
  const seen = new Map<string, PromptVariable>();
  for (const match of text.matchAll(VARIABLE)) {
    const name = match[1].trim();
    if (name.toLowerCase() === "date" || seen.has(name)) continue;
    seen.set(name, { name, options: (match[2] ?? "").split("|").map((option) => option.trim()).filter(Boolean) });
  }
  return [...seen.values()];
}

export function fillPrompt(text: string, values: Record<string, string>): string {
  const today = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" }).format(new Date());
  return text.replace(VARIABLE, (_, raw: string) => {
    const name = raw.trim();
    if (name.toLowerCase() === "date") return today;
    return values[name] ?? "";
  });
}
