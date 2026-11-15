/* The 13 Instagram skills of instagram-agent-skill (MIT), as the Insta page
   shows them. Client-safe: labels and hints only — the skill texts stay on
   the server (src/insta/prompt.ts). */

export type SkillId =
  | "ig-reel"
  | "ig-caption"
  | "ig-carousel"
  | "ig-story"
  | "ig-viral"
  | "ig-profile"
  | "ig-plan"
  | "ig-human"
  | "ig-comment"
  | "ig-reply"
  | "ig-dm"
  | "ig-repurpose"
  | "ig-audit";

export type SkillMeta = {
  id: SkillId;
  icon: string;
  label: string;
  /** one line under the label */
  blurb: string;
  placeholder: string;
  /** example the "Try an example" link fills in */
  example: string;
};

export const SKILLS: SkillMeta[] = [
  {
    id: "ig-reel",
    icon: "🎬",
    label: "Reel script",
    blurb: "3 scored hooks, the spoken script, on-screen text and a timed beat sheet.",
    placeholder: "Your idea in one line: what happened, to whom, what it cost or earned. Darija, French, Arabic or English.",
    example: "J’ai perdu 5 000 DH en un mois parce que je ne comptais pas la livraison dans le prix des produits",
  },
  {
    id: "ig-caption",
    icon: "✍️",
    label: "Caption",
    blurb: "The line that survives “… more”, one ask, ≤5 hashtags — linted before you post.",
    placeholder: "What is the post? Paste the reel script or describe the photo, and the words people would search for.",
    example: "Reel : comment j’intègre la livraison dans mon prix pour ne plus perdre. Search terms: livraison maroc, e-commerce maroc",
  },
  {
    id: "ig-carousel",
    icon: "🗂️",
    label: "Carousel",
    blurb: "Cover that earns the swipe, slide-by-slide copy (1080×1350), recap and caption.",
    placeholder: "A list-shaped or step-shaped idea: steps, a framework, a before/after, a list worth saving.",
    example: "5 erreurs des débutants en e-commerce au Maroc, et comment les éviter",
  },
  {
    id: "ig-story",
    icon: "⭕",
    label: "Stories",
    blurb: "Today's 3–7 frames, which sticker where, and the one that opens DMs.",
    placeholder: "What is happening today, and what do you want from your followers (sell, ask, warm up a launch)?",
    example: "Nouveau stock de djellabas arrivé aujourd’hui, je veux vendre sans publier de post",
  },
  {
    id: "ig-viral",
    icon: "🔥",
    label: "Viral finder",
    blurb: "Rank reels by how far they beat their own account and name each hook formula.",
    placeholder:
      "One reel per line — account | followers | usual views | views | first line (hook). Example:\n@someone | 48k | 11k | 412k | nobody tells you your first 30 reels are supposed to flop",
    example:
      "@cuisine.ma | 48k | 11k | 412k | Cette erreur gâche vos msemmen\n@big.food | 2M | 600k | 400k | 3 recettes faciles pour le ftour\n@small.chef | 4k | 1.5k | 90k | J’ai perdu 2 000 DH sur la farine et personne ne m’avait prévenu\n@mid.kitchen | 120k | 20k | 35k | Bonjour à tous, aujourd’hui je vous montre la recette\n@mid.kitchen | 120k | 20k | 160k | J’ai fait le marché tous les jours pendant 30 jours. Voilà ce qui est arrivé",
  },
  {
    id: "ig-profile",
    icon: "👤",
    label: "Profile score",
    blurb: "Scored /100 on a 12-part rubric, then the name field and bio rewritten.",
    placeholder: "Paste your name field, bio, link, highlight names, pinned posts, and describe your grid.",
    example:
      "Name: Sara | Bio: Entrepreneur 💼 | Coffee lover ☕ | Casablanca 📍 Link: linktr.ee/sara. Highlights: Me, Products, Reviews. Pinned: a reel about my first order, a photo of my shop. I sell handmade argan soaps online.",
  },
  {
    id: "ig-plan",
    icon: "📅",
    label: "Week plan",
    blurb: "What to post, which format, when — plus the daily engagement round.",
    placeholder: "Your niche, what you sell, who you talk to, and how many posts a week you can really make.",
    example: "Je vends du savon d’argan fait main en ligne, 3 posts par semaine, audience : femmes à Casablanca et Rabat",
  },
  {
    id: "ig-human",
    icon: "🧽",
    label: "Humanize",
    blurb: "Strip em dashes, slop words and invisible characters, score it, rewrite the tells.",
    placeholder: "Paste any draft (caption, script, comment, DM) that sounds like AI.",
    example:
      "In today's fast-paced world, it's not just about selling, it's about building a brand — and our handmade soaps are a game-changer. Let's delve into what makes them unique: quality, tradition, and authenticity.",
  },
  {
    id: "ig-comment",
    icon: "💬",
    label: "Comment",
    blurb: "Comments on other people's posts that read like a person with an opinion.",
    placeholder: "Paste the post or reel you want to comment on (and who posted it).",
    example: "@cuisine.ma a publié un reel : « Cette erreur gâche vos msemmen : trop de harira » — 412k vues",
  },
  {
    id: "ig-reply",
    icon: "↩️",
    label: "Replies",
    blurb: "Sort the comments under your post and draft the replies worth sending.",
    placeholder: "Paste the comments under your reel or post, one per line.",
    example:
      "@amina : c’est à combien ?\n@karim_22 : trop cher, au souk c’est moitié prix\n@sanaa : vous livrez à Tanger ?\n@user9921 : 🔥🔥🔥\n@hamza : SAVON",
  },
  {
    id: "ig-dm",
    icon: "✉️",
    label: "DM",
    blurb: "The keyword delivery, the first message to someone warm, a collab pitch, follow-ups.",
    placeholder: "Who is it to, what happened between you, and what do you want from them?",
    example: "Je veux proposer une collab à @hammam.casa (35k abonnés), ils ont un hammam traditionnel et je vends du savon d’argan",
  },
  {
    id: "ig-repurpose",
    icon: "♻️",
    label: "Repurpose",
    blurb: "One long video, podcast or article → a week of reels and carousels.",
    placeholder: "Paste a transcript, an article or any long text.",
    example: "Paste the transcript of a YouTube video or a podcast here…",
  },
  {
    id: "ig-audit",
    icon: "📊",
    label: "Audit",
    blurb: "Which posts worked, why, and what to stop making.",
    placeholder: "Paste your last posts with their numbers (views, likes, saves, shares, follows) — one per line.",
    example:
      "Reel « comment je fais mon savon » — 12k vues, 300 likes, 80 saves, 40 partages, 25 abonnés\nPhoto produit — 900 reach, 60 likes, 2 saves\nReel « j’ai perdu 2 000 DH » — 48k vues, 2.1k likes, 600 saves, 400 shares, 310 follows\nCarousel '5 ghaltat' — 6k reach, 200 likes, 350 saves, 90 shares",
  },
];

export function getSkill(id: unknown): SkillMeta | undefined {
  return SKILLS.find((skill) => skill.id === id);
}

export const LANGUAGES = [
  { id: "auto", label: "Same as I write" },
  { id: "arabic-darija-free", label: "عربية مبسّطة" },
  { id: "french", label: "Français" },
  { id: "arabic", label: "العربية الفصحى" },
  { id: "english", label: "English" },
] as const;

export type LanguageId = (typeof LANGUAGES)[number]["id"];

/** The voice profile (templates/voice.md), kept in the browser. */
export type VoiceProfile = {
  who: string;
  audience: string;
  sells: string;
  samples: string;
  style: string;
  wordsUse: string;
  wordsNever: string;
  emoji: string;
  positions: string;
  proof: string;
  offLimits: string;
  keyword: string;
  wpm: string;
};

export const EMPTY_VOICE: VoiceProfile = {
  who: "",
  audience: "",
  sells: "",
  samples: "",
  style: "",
  wordsUse: "",
  wordsNever: "",
  emoji: "",
  positions: "",
  proof: "",
  offLimits: "",
  keyword: "",
  wpm: "",
};

export const VOICE_FIELDS: Array<{ key: keyof VoiceProfile; label: string; hint: string; long?: boolean }> = [
  { key: "who", label: "Who I am", hint: "Name, handle and what you do in one sentence" },
  { key: "audience", label: "Who I talk to", hint: "Be specific: “3yalat f Casa li kaybi3o online”, not “everyone”" },
  { key: "sells", label: "What I sell", hint: "Products, services, the offer" },
  { key: "samples", label: "3 of my own posts", hint: "Paste 3 captions or reel scripts that sound most like you", long: true },
  { key: "style", label: "On camera I am", hint: "Fast and loud / calm / funny / dry… face or faceless, voiceover or to camera" },
  { key: "wordsUse", label: "Words I use", hint: "Expressions you really say (d’accord, c’est bon, beaucoup…)" },
  { key: "wordsNever", label: "Words I never say", hint: "Anything that is not you" },
  { key: "emoji", label: "Emoji", hint: "never / one, rarely / freely" },
  { key: "positions", label: "What I believe", hint: "3 opinions some of your audience disagrees with", long: true },
  { key: "proof", label: "Proof I can use", hint: "Real numbers, results and stories you are happy to sign", long: true },
  { key: "offLimits", label: "Off limits", hint: "Topics, names, numbers or claims you cannot post" },
  { key: "keyword", label: "My keyword ask", hint: "e.g. Comment SAVON → I send the price list" },
  { key: "wpm", label: "Speaking pace (words/min)", hint: "Most people 150–200. Used by the beat timer" },
];
