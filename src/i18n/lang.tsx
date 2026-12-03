"use client";

import { useCallback, useEffect, useState } from "react";

/* Three languages for the studio's own voice: French (the house language), English, and Arabic.
 *
 * Darija is gone from the interface — it was half the labels and none of the help, and a client who
 * reads French had to decode "Chkel l-wjeh" to find the face. What it leaves behind is a proper
 * switch: FR · EN · AR, remembered in a cookie, read by the server on the next render, and applied
 * to the bar, the footer, the home page and the tour of the studio.
 *
 * Arabic flips the direction of the surfaces it translates (`dir="rtl"` on the section, not on the
 * whole document): the tools inside keep their own layout, because a canvas timeline mirrored
 * left-to-right is a bug, not a translation.
 *
 * The honest limit, stated on the switch itself: the *tools' own copy* is French. What is
 * translated is the studio's voice — the doors, the buttons, the home page, this tour.
 */

export type Lang = "fr" | "en" | "ar";

export const LANGS: { id: Lang; label: string; html: string; dir: "ltr" | "rtl" }[] = [
  { id: "fr", label: "Français", html: "fr", dir: "ltr" },
  { id: "en", label: "English", html: "en", dir: "ltr" },
  { id: "ar", label: "العربية", html: "ar", dir: "rtl" },
];

const COOKIE = "zin_lang";

export function dirOf(lang: Lang): "ltr" | "rtl" {
  return lang === "ar" ? "rtl" : "ltr";
}

function parse(value: string | undefined | null): Lang {
  return value === "en" || value === "ar" ? value : "fr";
}

/** the browser's copy — matches the server's read, so the first paint never flips */
export function readLang(): Lang {
  if (typeof document === "undefined") return "fr";
  const found = document.cookie.split("; ").find((entry) => entry.startsWith(`${COOKIE}=`));
  if (found) return parse(found.split("=")[1]);
  const stored = window.localStorage?.getItem(COOKIE);
  return parse(stored);
}

export function writeLang(lang: Lang) {
  if (typeof document === "undefined") return;
  document.cookie = `${COOKIE}=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  try {
    window.localStorage.setItem(COOKIE, lang);
  } catch {
    /* private mode: the cookie is enough */
  }
  const entry = LANGS.find((item) => item.id === lang)!;
  document.documentElement.lang = entry.html;
  window.dispatchEvent(new CustomEvent("zin:lang", { detail: lang }));
}

/** the language the page is in, and a setter that survives a reload */
export function useLang(initial: Lang = "fr"): [Lang, (next: Lang) => void] {
  const [lang, setLang] = useState<Lang>(initial);
  useEffect(() => {
    setLang(readLang());
    const onLang = (event: Event) => setLang(parse((event as CustomEvent<string>).detail));
    window.addEventListener("zin:lang", onLang);
    return () => window.removeEventListener("zin:lang", onLang);
  }, []);
  const change = useCallback((next: Lang) => {
    writeLang(next);
    setLang(next);
  }, []);
  return [lang, change];
}

/* ── the words ───────────────────────────────────────────────────
   One table, three columns. Keys that a screen needs and this table does not have fall back to
   French — which is what the tools still are. */

type Row = { fr: string; en: string; ar: string };

const UI: Record<string, Row> = {
  "group.make": { fr: "Faire", en: "Make", ar: "أنجز" },
  "group.grow": { fr: "Grandir", en: "Grow", ar: "انمُ" },
  "group.learn": { fr: "Apprendre", en: "Learn", ar: "تعلّم" },
  "group.live": { fr: "Direct & données", en: "Live & data", ar: "مباشر وبيانات" },
  "group.workspace": { fr: "Votre bureau", en: "Your desk", ar: "مكتبك" },
  "group.small": { fr: "Mentions", en: "Small print", ar: "التفاصيل" },
  "group.make.note": { fr: "texte, images, vidéo, voix, code — le travail lui-même", en: "text, pictures, video, voice, code — the work itself", ar: "نص، صور، فيديو، صوت، برمجة — العمل نفسه" },
  "group.grow.note": { fr: "clients, posts, recherche, sécurité — le côté affaires", en: "clients, posts, search, security — the business side", ar: "زبناء، منشورات، بحث، حماية — جانب الأعمال" },
  "group.learn.note": { fr: "un parcours, une leçon, une source", en: "a path, a lesson, a source", ar: "مسار، درس، مصدر" },
  "group.live.note": { fr: "ce qui se passe maintenant", en: "what is happening right now", ar: "ما يحدث الآن" },
  "group.workspace.note": { fr: "où vous êtes, ce que vous avez fait, ce que ça a coûté", en: "where you are, what you made, what it cost", ar: "أين أنت، ماذا أنجزت، وبكم" },
  "group.small.note": { fr: "l'application, les règles, l'aide", en: "the app, the rules, the help", ar: "التطبيق، الشروط، المساعدة" },

  "nav.search": { fr: "Tout", en: "Everything", ar: "كل شيء" },
  "nav.everypage": { fr: "Toutes les pages", en: "Every page", ar: "كل الصفحات" },
  "nav.open": { fr: "Ouvrir le menu", en: "Open menu", ar: "افتح القائمة" },
  "nav.main": { fr: "Navigation principale", en: "Main navigation", ar: "القائمة الرئيسية" },
  "nav.quote": { fr: "Demander un devis", en: "Get a quote", ar: "اطلب عرض سعر" },
  "lang.title": { fr: "Langue de l'interface", en: "Interface language", ar: "لغة الواجهة" },
  "lang.note": { fr: "Les outils eux-mêmes restent en français.", en: "The tools themselves are in French.", ar: "أدوات الاستوديو نفسها بالفرنسية." },

  "hero.eyebrow": { fr: "Studio à Casablanca · on répond sous un jour ouvré", en: "Studio in Casablanca · we answer within one working day", ar: "استوديو في الدار البيضاء · نجيب في يوم عمل واحد" },
  "hero.title.a": { fr: "Votre site, votre contenu et vos audits —", en: "Your site, your content and your audits —", ar: "موقعك، محتواك، وتدقيقاتك —" },
  "hero.title.em": { fr: "livrés en jours", en: "delivered in days", ar: "تُسلَّم في أيام" },
  "hero.title.b": { fr: ", pas en mois.", en: ", not in months.", ar: "، لا في شهور." },
  "hero.lead": {
    fr: "Neuf offres, un prix de départ affiché, un délai annoncé. Un site vitrine qui passe l'audit, trente pièces de contenu par mois, la sécurité et le SEO notés avec la preuve de chaque constat. Le tout écrit et construit en code — pas de thème acheté, pas de sous-traitance invisible.",
    en: "Nine offers, a starting price in the open, a delivery date in the open. A brochure site that passes the audit, thirty content pieces a month, security and SEO scored with the evidence behind every finding. All written and built in code — no bought theme, no invisible subcontractor.",
    ar: "تسعة عروض، سعر بدء معلن، ومدة تسليم معلنة. موقع تعريفي يجتاز التدقيق، ثلاثون مادة شهرياً، وتقييم للحماية ومحركات البحث مع دليل على كل ملاحظة. كل شيء مكتوب ومبني بالشفرة — لا قالب مشترى ولا تنفيذ خفي.",
  },
  "hero.quote": { fr: "Demander un devis", en: "Get a quote", ar: "اطلب عرض سعر" },
  "hero.prices": { fr: "Voir les prix, offre par offre", en: "See every price, offer by offer", ar: "شاهد الأسعار، عرضاً بعرض" },
  "hero.from": { fr: "À partir de", en: "From", ar: "بدءاً من" },
  "hero.nologin": { fr: "Aucun compte pour demander", en: "No account to ask", ar: "لا حساب لطلب عرض" },
  "hero.split": { fr: "Deux fois 50 %, hors TVA", en: "Two instalments of 50 %, VAT excluded", ar: "دفعتان بنسبة 50٪، دون الضريبة" },
  "hero.tour": { fr: "Visiter le studio, écran par écran", en: "Tour the studio, screen by screen", ar: "جولة في الاستوديو، شاشة بشاشة" },

  "inside.kicker": { fr: "la visite · écran par écran", en: "the tour · screen by screen", ar: "الجولة · شاشة بشاشة" },
  "inside.title": { fr: "Le studio, expliqué une page à la fois.", en: "The studio, explained one page at a time.", ar: "الاستوديو، مشروحاً صفحة بصفحة." },
  "inside.lead": {
    fr: "Vous avez vu le prix et la promesse. Voici les écrans : ce que chacun fait, ce qu'il coûte, et la ligne où il s'arrête. Douze captures du site en marche — pas des maquettes, pas des images générées.",
    en: "You have seen the price and the promise. Here are the screens: what each one does, what it costs, and the line where it stops. Twelve captures of the running site — not mock-ups, not generated pictures.",
    ar: "رأيتَ السعر والوعد. هذه هي الشاشات: ما تفعله كل واحدة، وبكم، والخط الذي تتوقف عنده. اثنتا عشرة صورة من الموقع وهو يعمل — لا تصاميم ولا صور مولَّدة.",
  },
  "inside.note": {
    fr: "Les douze fiches ci-dessous sont rédigées en français ; la barre, cette introduction et la page d'accueil suivent le sélecteur.",
    en: "The twelve cards below are written in French for now; the bar, this introduction and the home page follow the switch.",
    ar: "البطاقات الاثنتا عشرة أدناه مكتوبة بالفرنسية حالياً؛ الشريط وهذه المقدمة والصفحة الأولى تتبع المحدِّد.",
  },
  "inside.end.h": { fr: "Et ce que la visite ne montre pas", en: "And what the tour does not show", ar: "وما لا تُظهره الجولة" },
  "inside.end.one": { fr: "Demander un devis", en: "Get a quote", ar: "اطلب عرض سعر" },
  "inside.end.all": { fr: "Toutes les pages", en: "Every page", ar: "كل الصفحات" },
  "land.delivery": { fr: "Ce qu'on livre", en: "What you get", ar: "ما نُسلِّمه" },
  "land.prices": { fr: "Les prix", en: "The prices", ar: "الأسعار" },
  "land.try": { fr: "Essayer", en: "Try it", ar: "جرّب" },
  "land.engine": { fr: "Le moteur", en: "The engine", ar: "المحرّك" },
  "land.tour": { fr: "La visite", en: "The tour", ar: "الجولة" },
  "land.services": { fr: "Services", en: "Services", ar: "الخدمات" },
  "land.signin": { fr: "Se connecter", en: "Sign in", ar: "تسجيل الدخول" },
  "foot.rights": { fr: "Tous droits réservés.", en: "All rights reserved.", ar: "كل الحقوق محفوظة." },
};

export function t(key: string, lang: Lang): string {
  const row = UI[key];
  if (!row) return key;
  return row[lang] ?? row.fr;
}

/** the bar's own labels, translated; anything not listed keeps its French name */
const PLACES: Record<string, Row> = {
  "/home": { fr: "Accueil", en: "Home", ar: "الرئيسية" },
  "/chat": { fr: "Chat & agents", en: "Chat & agents", ar: "المحادثة والوكلاء" },
  "/agents": { fr: "Équipe d'agents", en: "Agent team", ar: "فريق الوكلاء" },
  "/montage": { fr: "Vidéo — tout en un", en: "Video — all in one", ar: "الفيديو — الكل في صفحة" },
  "/math": { fr: "Maths en vidéo", en: "Maths on video", ar: "رياضيات بالفيديو" },
  "/terminal": { fr: "Terminal", en: "Terminal", ar: "الطرفية" },
  "/studio": { fr: "Image & vidéo", en: "Image & video", ar: "صور وفيديو" },
  "/voice": { fr: "Voix", en: "Voice", ar: "الصوت" },
  "/verify": { fr: "Vérifier un trucage", en: "Check a fake", ar: "تحقق من التزييف" },
  "/services": { fr: "Offres & prix", en: "Offers & prices", ar: "العروض والأسعار" },
  "/directory": { fr: "Toutes les pages", en: "Every page", ar: "كل الصفحات" },
  "/inside": { fr: "Visite du studio", en: "Tour of the studio", ar: "جولة في الاستوديو" },
  "/security": { fr: "Audit sécurité", en: "Security audit", ar: "تدقيق الحماية" },
  "/seo": { fr: "Audit SEO", en: "SEO audit", ar: "تدقيق SEO" },
  "/leads": { fr: "Clients", en: "Leads", ar: "الزبناء" },
  "/billing": { fr: "Jetons & plans", en: "Tokens & plans", ar: "الرصيد والعروض" },
  "/account": { fr: "Compte", en: "Account", ar: "الحساب" },
  "/login": { fr: "Connexion", en: "Sign in", ar: "دخول" },
  "/signup": { fr: "Créer un compte", en: "Create an account", ar: "أنشئ حساباً" },
  "/support": { fr: "Support", en: "Support", ar: "الدعم" },
  "/privacy": { fr: "Confidentialité", en: "Privacy", ar: "الخصوصية" },
  "/terms": { fr: "Conditions", en: "Terms", ar: "الشروط" },
  "/refunds": { fr: "Remboursements", en: "Refunds", ar: "الاسترجاع" },
  "/download": { fr: "Installer l'app", en: "Get the app", ar: "حمّل التطبيق" },
  "/films": { fr: "Styles de film", en: "Film styles", ar: "أنماط الأفلام" },
  "/rag": { fr: "Recherche · RAG", en: "Retrieval · RAG", ar: "الاسترجاع" },
  "/campaign": { fr: "Campagne e-mail", en: "Email campaign", ar: "حملة بريدية" },
  "/motion": { fr: "Texte animé", en: "Animated text", ar: "نص متحرك" },
  "/stock": { fr: "Plans libres", en: "Free footage", ar: "مشاهد مجانية" },
  "/media": { fr: "Banque d'images", en: "Image library", ar: "مكتبة الصور" },
  "/animate": { fr: "Mouvements", en: "Camera moves", ar: "حركات الكاميرا" },
  "/apex": { fr: "Le visage", en: "The face", ar: "الوجه" },
  "/brain": { fr: "Le cerveau", en: "The brain", ar: "الدماغ" },
  "/eval": { fr: "La balance", en: "The scale", ar: "الميزان" },
  "/obs": { fr: "Observabilité", en: "Observability", ar: "المراقبة" },
  "/learn": { fr: "Apprendre", en: "Learn", ar: "تعلّم" },
  "/convert": { fr: "Convertir un fichier", en: "Convert a file", ar: "تحويل ملف" },
  "/system": { fr: "Système agentique", en: "Agentic system", ar: "النظام الوكيل" },
  "/tier1": { fr: "Gouvernance Tier 1", en: "Tier 1 Governance", ar: "حوكمة Tier 1" },
  "/ceo": { fr: "Zin CEO", en: "Zin CEO", ar: "المدير التنفيذي" },
};

export function placeLabel(href: string, label: string, lang: Lang): string {
  const row = PLACES[href];
  if (!row || lang === "fr") return lang === "fr" ? label : (row?.[lang] ?? label);
  return row[lang] ?? label;
}
