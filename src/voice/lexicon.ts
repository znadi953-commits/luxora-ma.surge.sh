/* Darija arabizi → Arabic letters, by WORD, not by letter.
 *
 * The letter table (`arabizi()` in language.ts) spells out what it sees: "3andi" became "عاندي"
 * (should be عندي), "l-tools" became "ل-تولس", "m2emmen" became "مءيممين". A speech engine reads
 * that as broken Arabic — which is exactly what the person heard.
 *
 * So: a dictionary first. Every word here is written the way Moroccans write it, and a word that
 * is not here and does not look Darija is LEFT IN LATIN — because "server", "security_audit" and
 * "prompt" are read correctly in Latin and become noise in Arabic letters. That mix (Arabic
 * sentences with the English technical words kept as they are) is how people actually talk.
 *
 * It costs nothing, needs no key and no model, and runs inside the request in a millisecond.
 */

import { ANSWER_WORDS } from "./darija-words";

/* The words of Darija that appear in an answer about this site: pronouns, the verbs of asking and
   doing, the small words that carry the tone, the numbers of the day. */
export const LEXICON: Record<string, string> = {
  /* ── people and pronouns ── */
  "ana": "أنا", "nta": "نتا", "nti": "نتي", "ntona": "نتوما", "hna": "حنا", "homa": "هوما", "huwa": "هوا", "hiya": "هيا",
  "hada": "هادا", "hadi": "هادي", "hadak": "هادك", "hadik": "هاديك", "hadou": "هادو", "had": "هاد",
  "li": "لي", "lli": "اللي", "illi": "اللي", "dyal": "ديال", "dial": "ديال", "dyali": "ديالي", "dyalna": "ديالنا", "dyalek": "ديالك",
  /* ── yes, no, the small words ── */
  "wakha": "واخا", "wa5a": "واخا", "la": "لا", "walo": "والو", "walou": "والو", "mashi": "ماشي", "machi": "ماشي",
  "mzyan": "مزيان", "mzyana": "مزيانة", "zwina": "زوينة", "zwin": "زوين", "kbir": "كبير", "kbira": "كبيرة",
  "sghir": "صغير", "sghira": "صغيرة", "bzaf": "بزاف", "bezzaf": "بزاف", "chwiya": "شوية", "shwiya": "شوية",
  "ghir": "غير", "gher": "غير", "7it": "حيت", "hit": "حيت", "walakin": "ولكن", "bas": "باس",
  "safi": "صافي", "daba": "دابا", "doka": "دوكا", "mazal": "مازال", "mazala": "مازالة", "deja": "دْيَجا",
  "kayn": "كاين", "kayen": "كاين", "kayna": "كاينة", "makayn": "ماكاين", "makaynch": "ماكاينش", "kaynch": "كاينش",
  "bhal": "بحال", "b7al": "بحال", "hakka": "هاكا", "haka": "هاكا", "hakda": "هادكا",
  "kifach": "كيفاش", "kifash": "كيفاش", "3lach": "علاش", "3lash": "علاش", "fin": "فين", "fink": "فينك",
  "mnin": "منين", "mni": "مني", "9bel": "قبل", "mora": "مورا", "daba_daba": "دابا دابا",
  /* ── the words of asking, giving, doing ── */
  "bghit": "بغيت", "bghiti": "بغيتي", "bghina": "بغينا", "kanbghi": "كنبغي", "bgha": "بغا",
  "3andi": "عندي", "3ndi": "عندي", "3andek": "عندك", "3ndek": "عندك", "3andna": "عندنا", "3ndna": "عندنا",
  "3andou": "عندو", "3ando": "عندو", "3andha": "عندها", "3andhom": "عندهم",
  "n9der": "نقدر", "n9dr": "نقدر", "n9drou": "نقدرو", "n9dro": "نقدرو", "nqder": "نقدر", "t9der": "تقدر", "y9der": "يقدر",
  "khass": "خاص", "khassni": "خاصني", "khassna": "خاصنا", "khask": "خاصك",
  "dert": "درت", "darna": "درنا", "ndir": "ندير", "ndiro": "نديرو", "tdir": "تدير", "dir": "دير", "darto": "درتو",
  "kayn_dir": "كيدير", "kaydir": "كيدير", "kandir": "كندير",
  "chouf": "شوف", "wajh": "وجه", "wjah": "وجه", "3alam": "عالم", "chuf": "شوف", "choufi": "شوفي", "chft": "شفت", "katshouf": "كتشوف", "nshouf": "نشوف", "nchouf": "نشوف",
  "sme3": "سمع", "sme3t": "سمعت", "kansme3": "كنسمع", "tsme3": "تسمع", "nsme3": "نسمع",
  "hder": "هدر", "hderli": "هدرلي", "hdert": "هدرت", "kathder": "كتهدر", "nhder": "نهدر", "tahdar": "تهدر",
  "jaweb": "جاوب", "jawebni": "جاوبني", "jawab": "جواب", "jawbni": "جاوبني", "tjaweb": "تجاوب",
  "3awd": "عاود", "3awdha": "عاودها", "3awdli": "عاودلي", "n3awd": "نعاود", "3awdti": "عاودتي",
  "ja": "جا", "jat": "جات", "jaw": "جاو", "mcha": "مشى", "mchit": "مشيت", "nmchi": "نمشي", "tmchi": "تمشي",
  "3reft": "عرفت", "n3ref": "نعرف", "t3ref": "تعرف", "ma3reftch": "ماعرفتش", "3aref": "عارف", "3arfa": "عارفة",
  "fhemt": "فهمت", "nfhem": "نفهم", "tfhem": "تفهم", "mafhemtch": "مفهمتش", "fahm": "فاهم",
  "ban": "بان", "banli": "بانلي", "kayban": "كيبان", "kiban": "كيبان", "kaybano": "كيبانو",
  "khedma": "خدمة", "khdam": "خدام", "katkhdem": "كتخدم", "kaykhdem": "كيخدم", "ykhdem": "يخدم", "nkhdem": "نخدم",
  "khdama": "خدامة", "khedmet": "خدمت", "khdmat": "خدمات",
  "s3ib": "صعيب", "sahla": "ساهلة", "sahli": "ساهل", "sa3ib": "صعيب", "mchakil": "مشاكل", "mochkil": "مشكل", "mochkila": "مشكلة",
  "bzzaf_chwiya": "بزاف",
  /* ── the things of this site ── */
  "adawat": "أدوات", "adawa": "أدواة", "tool": "أداة", "skills": "مهارات", "skils": "مهارات",
  "sawt": "صوت", "aswat": "أصوات", "swat": "صوت", "kelma": "كلمة", "klam": "كلام", "hedra": "هدرة",
  "logha": "لوغة", "loghat": "لوغات", "3arabiya": "عربية", "darija": "دارجة", "fransiya": "فرنسية",
  "lougha": "لوغة", "l3arbiya": "العربية",
  "flous": "فلوس", "taman": "تمن", "thaman": "تمن", "bla": "بلا", "majjani": "مجاني", "free": "فري",
  "wa9t": "وقت", "wa9tach": "وقتاش", "lyoum": "اليوم", "ghedda": "غدا", "lbarah": "البارح", "daba_lyoum": "اليوم",
  "su2al": "سؤال", "as2ila": "أسئلة", "sokwal": "سؤال", "jawab_sari3": "جواب سريع",
  /* ── connectors ── */
  "w": "و", "o": "و", "wa": "و", "f": "ف", "fi": "في", "l": "ل", "b": "ب", "mn": "من", "ba3d": "بعد", "b3d": "بعد", "9bl": "قبل", "men": "من", "3la": "على",
  "m3a": "مع", "m3ak": "معاك", "m3aya": "معايا", "3lik": "عليك", "3liya": "عليا", "lih": "ليه", "liha": "ليها",
  "bih": "بيه", "biha": "بيها", "bina": "بينا", "fih": "فيه", "fiha": "فيها", "fina": "فينا",
  "bach": "باش", "ila": "إلا", "wla": "ولا", "aw": "أو", "tani": "تاني", "akhor": "آخر", "khra": "خرة",
  "7ta": "حتى", "hta": "حتى", "ghir_kif": "غير كيف",
  /* ── everyday answers ── */
  "salam": "سلام", "salama": "سلامة", "ahlan": "أهلا", "marhba": "مرحبا", "be3da": "بعدا",
  "3afak": "عافاك", "3afakom": "عافاكم", "chokran": "شكرا", "shokran": "شكرا", "merhba": "مرحبا",
  "ih": "إيه", "ah": "آه", "mm": "مم", "dakchi": "داكشي", "chi": "شي", "chial": "شيال", "7aja": "حاجة", "haja": "حاجة",
  "hwayej": "حوايج", "7wayej": "حوايج", "nas": "ناس", "sa7bi": "صاحبي", "khoya": "خويا", "khti": "ختي",
  "wa7ed": "واحد", "wa7da": "واحدة", "jouj": "جوج", "tlata": "تلاتة", "rb3a": "ربعة", "khamsa": "خمسة",
  "bezzaf_hadi": "بزاف",
  /* ── the verbs of a helpful answer ── */
  "n3awnek": "نعاونك", "n3awen": "نعاون", "t3awen": "تعاون", "3awen": "عاون", "3awenna": "عاونا", "n3awnek_f": "نعاونك ف",
  "nwerrik": "نوريك", "wrik": "وريك", "warrik": "وريك", "nchrah": "نشرح", "chrah": "شرح", "chra7": "شرح",
  "n9ra": "نقرا", "nkteb": "نكتب", "kteb": "كتب", "ktebha": "كتبها", "njarreb": "نجرب", "jarreb": "جرب", "jarrb": "جرب",
  "n9ad": "نقاد", "swwb": "صوب", "tsawwab": "تصاوب", "m9ad": "مقاد", "mswwba": "مصوبة",
  "nbdaw": "نبداو", "nbda": "نبدا", "bda": "بدا", "salat": "صالات", "kmmelt": "كملت", "kmmel": "كمل",
  /* ── answers about the state of things ── */
  "khdama_mzyan": "خدامة مزيان", "makhdamch": "ماخدامش", "khdamin": "خدامين", "khdama_bzaf": "خدامة بزاف",
  "m9add": "مقاد", "nadi": "نادي", "top": "توب", "mezyan": "مزيان", "mezyana": "مزيانة",
  "drori": "ضروري", "darori": "ضروري", "mosta3jal": "مستعجل", "chwiya_chwiya": "شوية بشوية",
  /* ── the small numbers that carry a sentence ── */
  "chhal": "شحال", "shhal": "شحال", "9adeh": "قداش", "bchhal": "بشحال", "3adad": "عدد", "kaml": "كامل", "kamla": "كاملة",
  /* ── the words a real answer opens with ── */
  "chnou": "شنو", "chno": "شنو", "chnu": "شنو", "sifi": "صافي", "sma3": "سمع", "wa9ila": "واقيلا",
  "khassk": "خاصك", "tkhdem": "تخدم", "m2emmen": "مؤمن", "m2emna": "مؤمنة",
  "nmken": "نمكن", "mumkin": "ممكن", "mostahil": "مستحيل", "momkin": "ممكن",
  "nwerrik_kifach": "نوريك كيفاش", "mafhmtch": "مفهمتش",
  "nchoufek": "نشوفك", "choufek": "شوفك", "n3tik": "نعطيك", "3tik": "عطيك", "n3tiha": "نعطيها",
  "bghina_n3mlou": "بغينا نعملو", "n3mlou": "نعملو", "n3mel": "نعمل", "3mlt": "عملت",
  "mzyan_bzaf": "مزيان بزاف", "7sn": "حسن", "a7san": "أحسن", "khayb": "خايب", "khayba": "خايبة",
  "bzaf_mzyan": "بزاف مزيان", "dghya": "دغيا", "bisar3a": "بسرعة", "a3tini": "عطيني", "3tini": "عطيني",
  "goul": "گول", "goulha": "گولها", "gouli": "گولي", "n9oul": "نقول", "n9oulha": "نقولها",
  "had_l_7aja": "هاد الحاجة", "hadchi": "هادشي", "dakchi_lli": "داكشي لي", "dok": "دوك",
  "khdma_bzaf": "خدمة بزاف", "3ndk": "عندك",

};

/* The answer register (src/voice/darija-words.ts) is merged in second, and never overwrites a
   spelling this file already chose: one dictionary, two sources. */
for (const [latin, arabic] of Object.entries(ANSWER_WORDS)) if (!LEXICON[latin]) LEXICON[latin] = arabic;

/* ── T126: the words of a real answer, added after reading what the voice was handed ──────────
   A test on one ordinary paragraph — "hadi khata basita bach tsawb site l restaurant dyalek" — came
   back as «هادي خاتا باسيتا باش تصاوب site ل ريستاورانت ديالك»: خاتا instead of خطوة, «باسيتا» for
   بساطة, and site/restaurant left in Latin, which a Moroccan voice then reads with an English
   accent in the middle of a Darija sentence. The voice was not the only problem; the words it was
   given were not Darija. These are the nouns and verbs such an answer actually uses — a website, a
   shop, a menu, a price, a client, a post — written the way they are said. */
export const ANSWER_NOUNS: Record<string, string> = {
  /* the job itself */
  "khata": "خطوة", "khatwa": "خطوة", "khatwat": "خطوات", "7ded": "حدد", "7addad": "حدد", "t7ded": "تحدد", "7dud": "حدود",
  "smiya": "سمية", "simya": "سمية", "sms": "سمية", "ism": "اسم", "asami": "أسماء",
  "tswira": "تصويرة", "tsawer": "تصاور", "photo": "فوطو", "image": "إيماج", "video": "فيديو", "logo": "لوغو",
  "tilifon": "تيليفون", "telefon": "تيليفون", "nmera": "نمرة", "nmerat": "نمرات", "adresse": "أدريس", "email": "إيميل",
  "site": "سيت", "sites": "سيتات", "page": "صفحة", "pages": "صفحات", "web": "ويب", "blog": "بلوغ",
  "restaurant": "ريستوران", "9ahwa": "قهوة", "cafe": "كافي", "hanout": "حانوت", "magaza": "مغازة",
  "makla": "ماكلة", "menu": "مينو", "lista": "ليستة", "taman": "تمن", "prix": "بري",
  "reservation": "ريزرفاسيون", "blasa": "بلاصة", "blayes": "بلايص", "7ejz": "حجز", "y7jz": "يحجز", "y7ejzo": "يحجزو", "n7jz": "نحجز",
  "client": "كليان", "clients": "كليان", "commande": "كوموند", "livraison": "ليفريزون", "devis": "ديفي", "promo": "برومو",
  "service": "سيرفيس", "services": "سيرفيسات", "produit": "برودي", "produits": "بروديات", "vente": "فونت", "marche": "مارشي",
  "projet": "بروجي", "budget": "بودجي", "delai": "ديلي", "design": "ديزاين", "contenu": "كونتينو", "marque": "ماركة",
  /* the brands stay in Latin: T124 measured that a brand name read as Arabic letters ("واتساب" for
     WhatsApp) is worse than the engine's own reading of the Latin — and the T124 audit pins it */
  "story": "ستوري", "post": "بوست", "reel": "ريل",
  "ordinateur": "أورديناتور", "telephone": "تيليفون", "application": "أبليكاسيون", "compte": "كونت", "mot_de_passe": "كلمة السر",
  /* the verbs of doing it */
  "nsawb": "نصاوب", "tsawb": "تصاوب", "sawb": "صوب", "sawbt": "صوبت", "nsawbo": "نصاوبو", "tsawbo": "تصاوبو",
  "3mel": "عمل", "n3mel": "نعمل", "dar": "دار", "ndir": "ندير", "dirha": "ديرها",
  "kemmel": "كمل", "nkmmel": "نكمل", "bda": "بدا", "nbda": "نبدا", "nbdaw": "نبداو", "bdina": "بدينا",
  "9ad": "قاد", "n9ad": "نقاد", "9adha": "قادها", "chek": "شيك", "verifi": "فيريفي", "testa": "تيستا",
  "zid": "زيد", "nzid": "نزيد", "zidli": "زيدلي", "na9es": "ناقص", "zayed": "زايد",
  "9ra": "قرا", "n9ra": "نقرا", "kteb": "كتب", "nkteb": "نكتب", "chra": "شرا", "nchri": "نشري",
  /* time, size, order */
  "oula": "أولى", "lowla": "الأولى", "lawla": "الأولى", "tanya": "تانية", "talta": "تالتة", "lakhera": "الأخيرة",
  "lyoum": "اليوم", "ghedda": "غدا", "simana": "سيمانة", "chher": "شهر", "3am": "عام", "sa3a": "ساعة", "d9i9a": "دقيقة",
  "kolla": "كل", "koll": "كل", "majmou3": "مجموع", "jomla": "جملة", "no9ta": "نقطة", "lkhlas": "الخلاص",
  /* a second pass, on the sentence the first pass still stumbled over: «باسيتا» for بساطة, «لاوال»,
     «من بيعد», «ب لالأثمنة», «يقيدرو». The article is written without ال here on purpose (أثمنة, not
     الأثمنة) because the «l-» in front of it already carries it: ل + أثمنة = لأثمنة, not لالأثمنة. */
  "basita": "بسيطة", "bsita": "بسيطة", "basata": "بسيطة",
  "awal": "أول", "awla": "أولى", "athmina": "أثمنة", "atmina": "أثمنة",
  "be3d": "بعد", "moraha": "موراها", "morah": "موراه", "9belha": "قبلها",
  "y9edro": "يقدرو", "y9dro": "يقدرو", "t9edro": "تقدرو", "t9dro": "تقدرو", "n9edro": "نقدرو",
  "ychoufo": "يشوفو", "yban": "يبان", "tban": "تبان", "nban": "نبان",
};
for (const [latin, arabic] of Object.entries(ANSWER_NOUNS)) if (!LEXICON[latin]) LEXICON[latin] = arabic;

/* Words that must stay in Latin: read as English by the engine, and written in Arabic letters they
   become noise. Only the ones that actually turn up in this studio's answers. */
export const KEEP_LATIN = new Set([
  "api", "token", "tokens", "key", "keys", "code", "server", "model", "models", "prompt", "prompts", "agent", "tool",
  "tools", "skill", "skills", "app", "site", "web", "page", "link", "links", "file", "files", "build", "deploy",
  "vercel", "github", "git", "repo", "repos", "free", "plan", "test", "tests", "bug", "bugs", "fix", "ui", "ux",
  "css", "html", "js", "json", "npm", "node", "python", "sql", "db", "data", "image", "video", "audio", "audio",
  "security", "audit", "scan", "verify", "router", "mcp", "hud", "face", "zin", "studio", "whisper", "gemini",
  "design", "marketing", "finance", "research", "sales", "ops", "memory", "editor", "social", "calendar",
  "engineering", "strategic", "chief", "staff", "gpu", "cpu", "ram", "wav", "mp3", "pdf", "csv", "excel", "word",
]);

/* the English words that keep turning up in answers about this studio */
for (const extra of [
  "providers", "repositories", "settings", "upload", "download", "account", "login", "dashboards",
  "checkpoint", "checkpoints", "gateway", "quota", "script", "serverless", "context", "browser",
  "chrome", "safari", "mobile", "desktop", "ipad", "iphone", "android", "frontend", "backend",
  "database", "extension", "plugin", "terminal", "command", "commands", "registry", "inventory",
]) KEEP_LATIN.add(extra);

/* A model sometimes slips an English aside into a Darija answer — "(what we need)". Spelled in Arabic
   letters it becomes noise, so the everyday English words are left as English, where the engine reads
   them correctly. */
for (const extra of [
  /* brand names: a name is not a word, and "WhatsApp" spelled in Arabic letters comes out
     "وهاتسابب" — the engine then says something nobody says */
  "whatsapp", "instagram", "tiktok", "facebook", "telegram", "youtube", "google", "gmail", "drive",
  "vercel", "github", "openai", "gemini", "elevenlabs", "hugging", "face", "excel", "powerpoint",
  "what", "we", "need", "the", "and", "for", "with", "this", "that", "you", "your", "are", "it", "to",
  "of", "in", "on", "be", "can", "will", "get", "make", "use", "want", "our", "is", "was", "how", "why",
]) KEEP_LATIN.add(extra);

const strip = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** Does this word need the letter table, or does it stay as it is? */
export function isDarijaWord(word: string): boolean {
  const bare = strip(word).toLowerCase();
  if (!bare) return false;
  if (LEXICON[bare]) return true;
  if (KEEP_LATIN.has(bare)) return false;
  /* an identifier (security_audit, /api/runs) is a name, not a word: it stays as it is */
  if (/[_/\\]/.test(bare)) return false;
  /* everything else is written in Arabic letters: an Arabic voice handed a Latin word spells it
     letter by letter ("b-g-h-i-t"), which is the whole problem this file exists to fix. The words
     that must stay Latin are the technical ones above, and nothing else. */
  return /[a-z]/i.test(bare);
}

/** The dictionary spelling of one word, or undefined when it is not in it. */
export function lexiconWord(word: string): string | undefined {
  return LEXICON[strip(word).toLowerCase()];
}
