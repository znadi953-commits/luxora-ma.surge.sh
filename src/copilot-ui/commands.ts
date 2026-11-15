/* The things a person actually says to Zin, written twice: once as a chip you can press, once as
 * the sentence that goes to the agent. The chips are not decoration — pressing one runs the real
 * task through the same loop the microphone uses.
 *
 * They are kept here, in one list, because the hero's marquee, the console's chip row and the
 * feature cards all have to say the same thing. A second copy would drift the first week.
 */

export type Chip = {
  /** what the chip says, in the user's own words */
  label: string;
  /** what is actually sent when it is pressed */
  text: string;
  /** an ember dot: this one goes to the agent and spends tokens, so say so */
  heavy?: boolean;
};

export const CHIPS: Chip[] = [
  { label: "Dessine-moi un logo", text: "Design a modern logo for a small Moroccan coffee brand called NŪR — one clean image on a warm background, and tell me which colours you used.", heavy: true },
  { label: "Un site pour un salon", text: "Build a modern one-page website for a beauty salon in Casablanca called Lina Beauty: services, prices in MAD, a gallery, reviews, a booking form and a WhatsApp button.", heavy: true },
  { label: "20 cafés à Casa", text: "Find 20 cafés in Casablanca with their phone numbers and websites, and tell me which three are worth visiting first.", heavy: true },
  { label: "Clip 30 secondes", text: "Plan a 30-second vertical promo clip for a mint-tea brand: hook, three shots, the caption on screen and the sound I should use.", heavy: true },
  { label: "Que sais-tu faire ?", text: "What can you do for me? List it plainly, in French, with one example each." },
  { label: "Répète", text: "Repeat the last thing you said, word for word." },
  { label: "Lis-le", text: "Read my last answer out loud again." },
];

/** The six things Zin does, as the page tells them: a card each, with a short transcript. */
export const FEATURES: {
  icon: "globe" | "brush" | "code" | "user" | "film" | "spark";
  title: string;
  text: string;
  say: [string, string];
}[] = [
  {
    icon: "globe",
    title: "Your researcher",
    text: "It searches the live web and reads the page it found — not a remembered answer with a made-up link.",
    say: ["Quoi de neuf dans l’actualité du magnésium ?", "3 sources, la première de Harvard, la conclusion en 4 lignes."],
  },
  {
    icon: "brush",
    title: "Your designer",
    text: "Ask for an image, a logo or a poster in words. It draws it, and you get the file, not a description of the file.",
    say: ["Dessine-moi une affiche de ftour dans un riad, style calme.", "La voici — 1024×1536, je la place dans la galerie."],
  },
  {
    icon: "code",
    title: "Your builder",
    text: "A whole site from one sentence, published at a link you can send to a client the same minute.",
    say: ["Je veux le site de la maison de l’oud, 3 pages.", "Enregistré sur /s/dar-l3ud — 3 pages, mobile d’abord."],
  },
  {
    icon: "user",
    title: "Your sales desk",
    text: "Lists of real businesses with phones and sites, then the message to send them — in French, ready to paste.",
    say: ["Trouve-moi 15 restaurants à Marrakech.", "15 noms, 12 avec téléphone, et un message WhatsApp prêt."],
  },
  {
    icon: "film",
    title: "Your crew",
    text: "Video clips and voice-overs: it writes the script, shoots the shot, and reads the line in a voice you can play.",
    say: ["Fais-moi une vidéo 9:16 du thé à la menthe.", "Vidéo de 6 secondes, voix en arabe. Dis-moi si tu veux autre chose."],
  },
  {
    icon: "spark",
    title: "Your Jarvis",
    text: "One sentence can move through several tools in order — search, read, draw, build, speak — and it shows every step.",
    say: ["Cherche 3 chocolatiers à Rabat, puis fais-moi un site.", "3 étapes : chercher → lire → construire. Voici le lien."],
  },
];

/** Three steps, the same three the downloads page repeats because people forget step two. */
export const STEPS = [
  { n: "01", title: "Get it on the machine", text: "Download the Windows or Mac build, or just open the site — it installs as an app in Edge, Chrome or Safari. No account is needed to look around." },
  { n: "02", title: "Connect the tools you already use", text: "Nothing to rebuild. Zin works with the browser you have and the accounts you already signed into; the tools it can reach are listed in the workbench." },
  { n: "03", title: "Talk, or type", text: "Press the mic and say the thing, or type it and press Enter. Every command works both ways, and the fox tells you which one she heard." },
];

/** The FAQ answers the questions this build actually raises. Every claim here is true today. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "What is Zin Copilot, exactly?",
    a: "It is the agent that lives next to the Face in this app, with a voice in front of it. You say or type a task; it runs the real tools this studio has — web search, page reading, image and video generation, website building, business lists, voice-over — in order, showing each step, and then answers. The fox is Jmara; she is the one who reacts while it works, and the one who reads the answer out loud.",
  },
  {
    q: "Do I have to talk to it, or can I type?",
    a: "Both, always. The microphone is a shortcut, not a requirement. Anything you can say, you can type in the box next to it — and the workbench below has the full composer with attachments, follow-ups and the step timeline. Same agent, same tools, same answer.",
  },
  {
    q: "Does it need my microphone?",
    a: "Only while you are holding a command. The browser asks once, it listens for one sentence, and it stops. If you never press the mic, nothing is recorded, and the browser's speech recognition is the only thing that hears you.",
  },
  {
    q: "Can one sentence use several tools?",
    a: "Yes, and that is the point. \"Find three chocolatiers in Rabat and build me a site for the best one\" is one sentence that becomes a search, two page reads and a build, each one printed in the timeline as it happens. Failed tools are refunded; nothing is silently skipped.",
  },
  {
    q: "Does it work on Windows and Mac?",
    a: "Yes. /download has a Windows build and a Mac build (Apple silicon and Intel) — small launchers that open Zin in its own window with its own taskbar or Dock entry. The site itself also installs as an app: Edge and Chrome on Windows, Chrome or Safari's Add to Dock on Mac.",
  },
  {
    q: "What does it cost?",
    a: "Nothing to use. There is no card, no trial clock and no plan to cancel: the agent runs on the free rungs this studio is built on, and the copilot voice asks for preset=jmara, which stays on the free neural voices and never touches a paid allowance. If you bring your own key later, the studio voices appear on top — the free path stays.",
  },
  {
    q: "Is the fox a Pokémon?",
    a: "No. Jmara is an original ember fox drawn for this app: same animal class as the sticker the brief supplied — warm orange, cream chest, a flame-shaped tuft — but her own drawings, three poses, drawn in this repo. Nothing is traced, copied or fetched from anywhere.",
  },
  {
    q: "What does it not do?",
    a: "It does not control OBS on your machine, play music in Spotify, or post to Discord — this build is the site, not a desktop bridge. What it does is real: the tools write files, publish pages and produce audio you can play. The page says what it does, and the workbench shows what it did.",
  },
];
