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
    example: "Khsart 5000 dh f chhar wahed 7it ma kontch kan7seb taman dyal livraison f l'prix dyal les produits",
  },
  {
    id: "ig-caption",
    icon: "✍️",
    label: "Caption",
    blurb: "The line that survives “… more”, one ask, ≤5 hashtags — linted before you post.",
    placeholder: "What is the post? Paste the reel script or describe the photo, and the words people would search for.",
    example: "Reel: kifach kan7seb taman dyal livraison f l'prix bach ma nkhserch. Search terms: livraison maroc, e-commerce maroc",
  },
  {
    id: "ig-carousel",
    icon: "🗂️",
    label: "Carousel",
    blurb: "Cover that earns the swipe, slide-by-slide copy (1080×1350), recap and caption.",
    placeholder: "A list-shaped or step-shaped idea: steps, a framework, a before/after, a list worth saving.",
    example: "5 ghaltat kaydirhom les débutants f e-commerce f lmghrib o kifach tfadahom",
  },
  {
    id: "ig-story",
    icon: "⭕",
    label: "Stories",
    blurb: "Today's 3–7 frames, which sticker where, and the one that opens DMs.",
    placeholder: "What is happening today, and what do you want from your followers (sell, ask, warm up a launch)?",
    example: "Lyoum wselni stock jdid dyal jellabas, bghit nbi3 bla ma ndir post",
  },
  {
    id: "ig-viral",
    icon: "🔥",
    label: "Viral finder",
    blurb: "Rank reels by how far they beat their own account and name each hook formula.",
    placeholder:
      "One reel per line — account | followers | usual views | views | first line (hook). Example:\n@someone | 48k | 11k | 412k | nobody tells you your first 30 reels are supposed to flop",
    example:
      "@cuisine.ma | 48k | 11k | 412k | Had l'ghalta katkhsser lik l'msemmen dyalk\n@big.food | 2M | 600k | 400k | 3 wasafat sahlin l'ftour\n@small.chef | 4k | 1.5k | 90k | Khsart 2000 dh f 9amh 7it ma kontch kan3ref had l'blan\n@mid.kitchen | 120k | 20k | 35k | Salam khouti, lyoum ghadi nwerrikom wasfa\n@mid.kitchen | 120k | 20k | 160k | Jarrabt nmchi l'souk kol nhar 30 yom. Hada chno w9e3",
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
    example: "Kanbi3 savon dyal argan handmade online, 3 posts f simana, l'audience: 3yalat f Casablanca o Rabat",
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
    example: "@cuisine.ma posted a reel: 'Had l'ghalta katkhsser lik l'msemmen: katzid l'7rira bzaf' — 412k views",
  },
  {
    id: "ig-reply",
    icon: "↩️",
    label: "Replies",
    blurb: "Sort the comments under your post and draft the replies worth sending.",
    placeholder: "Paste the comments under your reel or post, one per line.",
    example:
      "@amina: bch7al hadchi?\n@karim_22: ghali bzaf, f souk kayn b nos\n@sanaa: wach katsifto l Tanger?\n@user9921: 🔥🔥🔥\n@hamza: SAVON",
  },
  {
    id: "ig-dm",
    icon: "✉️",
    label: "DM",
    blurb: "The keyword delivery, the first message to someone warm, a collab pitch, follow-ups.",
    placeholder: "Who is it to, what happened between you, and what do you want from them?",
    example: "Bghit npitchi collab l @hammam.casa (35k followers), 3ndhom hammam traditionnel o ana kanbi3 savon dyal argan",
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
      "Reel 'kifach kandir savon' — 12k views, 300 likes, 80 saves, 40 shares, 25 follows\nPhoto produit — 900 reach, 60 likes, 2 saves\nReel 'khsart 2000 dh' — 48k views, 2.1k likes, 600 saves, 400 shares, 310 follows\nCarousel '5 ghaltat' — 6k reach, 200 likes, 350 saves, 90 shares",
  },
];

export function getSkill(id: unknown): SkillMeta | undefined {
  return SKILLS.find((skill) => skill.id === id);
}

export const LANGUAGES = [
  { id: "auto", label: "Same as I write" },
  { id: "darija-latin", label: "Darija (3/7/9 letters)" },
  { id: "darija-arabic", label: "الدارجة بالعربية" },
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
  { key: "wordsUse", label: "Words I use", hint: "Expressions you really say (wakha, safi, bzaf, khouya…)" },
  { key: "wordsNever", label: "Words I never say", hint: "Anything that is not you" },
  { key: "emoji", label: "Emoji", hint: "never / one, rarely / freely" },
  { key: "positions", label: "What I believe", hint: "3 opinions some of your audience disagrees with", long: true },
  { key: "proof", label: "Proof I can use", hint: "Real numbers, results and stories you are happy to sign", long: true },
  { key: "offLimits", label: "Off limits", hint: "Topics, names, numbers or claims you cannot post" },
  { key: "keyword", label: "My keyword ask", hint: "e.g. Comment SAVON → I send the price list" },
  { key: "wpm", label: "Speaking pace (words/min)", hint: "Most people 150–200. Used by the beat timer" },
];
