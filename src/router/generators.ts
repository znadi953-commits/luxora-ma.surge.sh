/* مولّدات حتمية ديال الشات — كتكمل مولّد الـpalettes: الأسماء والأيقونات
   كيتحسبو بالكود (بلا موديل)، نفس الطلب كيعطي نفس النتيجة دائماً.
   الأسماء: توليفات من قوائم قطاعية + بذرة من نص الطلب.
   الأيقونات: مكتبة SVG مرسومة يدوياً بأسلوب Feather (ISC). */

/* ------------------------------ الأسماء ------------------------------ */

export const NAME_INTENT =
  /(donne|propose|suggère|suggere|trouve|choisis|génère|genere|عطيني|اعطيني|بغيت|أريد|اريد).{0,24}(noms?|اسم|أسماء|اسامي)|(?:noms?|اسم|أسماء).{0,20}(pour|ل|dyal|for)/i;

const NAME_BANKS: { test: RegExp; label: string; roots: string[]; suffixes: string[] }[] = [
  { test: /café|cafe|coffee|restaurant|resto|مقهى|مطعم/i, label: "Café & restaurant", roots: ["Atlas", "Souk", "Zellige", "Medina", "Brume", "Terroir", "Olivier", "Sable"], suffixes: ["& Co", "Café", "Table", "Maison", "Saveurs", "Atelier"] },
  { test: /boutique|magasin|shop|mode|bijou|vêtement|vetement|متجر|محل/i, label: "Boutique & mode", roots: ["Lueur", "Tissu", "Perle", "Éclat", "Nuage", "Fleur", "Velours", "Miroir"], suffixes: ["Boutique", "Studio", "& Fils", "Maison", "Atelier", "Concept"] },
  { test: /tech|startup|app|logiciel|saas|digital/i, label: "Tech & digital", roots: ["Nova", "Pulse", "Kite", "Orbit", "Pixel", "Wave", "Nex", "Loop"], suffixes: ["Labs", "Soft", "Hub", "ly", "IO", "Works"] },
  { test: /beauté|beaute|coiff|salon|spa|cosmét/i, label: "Beauté & soin", roots: ["Lumière", "Rose", "Jasmin", "Pure", "Velours", "Éclat", "Douceur", "Nude"], suffixes: ["Beauty", "Studio", "Spa", "Salon", "Care", "Maison"] },
  { test: /sport|fitness|coach|gym/i, label: "Sport & coaching", roots: ["Force", "Apex", "Titan", "Rythme", "Élan", "Forge", "Sommet", "Pulse"], suffixes: ["Fit", "Club", "Coaching", "Gym", "Performance", "Lab"] },
];

function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateNames(question: string): string {
  const bank = NAME_BANKS.find((b) => b.test.test(question)) ?? {
    label: "Projet (général)",
    roots: ["Atlas", "Nova", "Lumière", "Horizon", "Pilier", "Source", "Élan", "Rive"],
    suffixes: ["Studio", "Maison", "Atelier", "& Co", "Conseil", "Groupe"],
  };
  const cityMatch = /(?:à|a|في|f)\s+([A-ZÀ-Ÿ][a-zà-ÿ-]+)/.exec(question);
  const seed = seedOf(question.toLowerCase());
  const names: string[] = [];
  for (let i = 0; i < 10; i++) {
    const root = bank.roots[(seed + i * 3) % bank.roots.length];
    const suffix = bank.suffixes[(seed >> 3) + i * 2] ?? bank.suffixes[0];
    const style = i % 3;
    const candidate =
      style === 0 ? `${root} ${bank.suffixes[(seed + i * 2) % bank.suffixes.length]}` :
      style === 1 ? `${root}${cityMatch ? " " + cityMatch[1] : ""}`.trim() :
      `${suffix === bank.suffixes[0] ? bank.suffixes[1] ?? suffix : suffix} ${root}`;
    if (!names.includes(candidate)) names.push(candidate);
  }
  const lines = names.map((n, i) => `${i + 1}. **${n}**`).join("\n");
  return `Voici 10 propositions de noms — **${bank.label}** — générées par l'outil noms du studio (combinaisons déterministes : la même demande redonne la même liste).

${lines}

Avant d'en choisir un : vérifiez qu'il n'est pas déjà utilisé (recherche web + registre du commerce), qu'il se prononce facilement en français, arabe et anglais, et que le nom de domaine est libre. Dites-moi le secteur autrement (« salon de beauté », « app tech »…) ou une ville, et je régénère autour.`;
}

/* ------------------------------ الأيقونات SVG ------------------------------ */

export const ICON_INTENT = /(icônes?|icones?|icons?|أيقونات?|ايقونات?)|(génère|genere|donne|crée|cree|veux|generate|make|بغيت|عطيني).{0,20}svg/i;

const ICONS: { id: string; label: string; body: string }[] = [
  { id: "home", label: "Accueil", body: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>' },
  { id: "phone", label: "Téléphone", body: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>' },
  { id: "mail", label: "E-mail", body: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>' },
  { id: "cart", label: "Panier", body: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>' },
  { id: "star", label: "Étoile / avis", body: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>' },
  { id: "check", label: "Validation", body: '<polyline points="20 6 9 17 4 12"/>' },
  { id: "menu", label: "Menu", body: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>' },
  { id: "clock", label: "Horaires", body: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>' },
  { id: "pin", label: "Adresse", body: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>' },
  { id: "heart", label: "Favori", body: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>' },
];

export function generateIcons(): string {
  const symbols = ICONS.map(
    (icon) => `  <symbol id="ic-${icon.id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon.body}</symbol>`,
  ).join("\n");
  const list = ICONS.map((icon) => `\`ic-${icon.id}\` (${icon.label})`).join(" · ");
  return `Voici 10 icônes SVG propres, livrées par l'outil icônes du studio (sprite prêt à coller en haut de votre page, style trait 2 px, couleur = currentColor donc elles prennent la couleur du texte) :

${list}

\`\`\`html
<svg xmlns="http://www.w3.org/2000/svg" style="display:none">
${symbols}
</svg>
\`\`\`

Utilisation, n'importe où dans la page :
\`\`\`html
<svg width="22" height="22" aria-hidden="true"><use href="#ic-phone"/></svg>
\`\`\`

Demandez-moi un site avec ces icônes, ou une autre série (réseaux sociaux, paiement, livraison…) et je génère le sprite correspondant.`;
}
