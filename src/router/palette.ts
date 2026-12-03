/* Générateur de palettes de couleurs — outil déterministe du chat.
   Aucun modèle : l'ambiance demandée (ou une couleur de base donnée en hex)
   produit une palette harmonique calculée en HSL (base, complémentaire,
   neutres), livrée avec les rôles et les variables CSS prêtes à coller.
   Un contrôle qui dépend d'un modèle serait une opinion : ici, même
   demande → même palette, toujours. */

export const PALETTE_INTENT =
  /(palette|palettes|color\s*palette|colour|gammes?\s+de\s+couleurs?|couleurs?\s+pour\s+(mon|un|le)|ألوان|لوحة\s*ألوان|palette\s+dyal|alwan)/i;

interface Mood {
  test: RegExp;
  name: string;
  hue: number;
  sat: number;
  note: string;
}

const MOODS: Mood[] = [
  { test: /café|cafe|coffee|restaurant|boulangerie|artisan|bois|قهوة|مقهى/i, name: "Terre & café", hue: 24, sat: 45, note: "chaleureuse, artisanale, appétissante" },
  { test: /tech|startup|saas|logiciel|app|digital|ia\b|intelligence artificielle/i, name: "Tech claire", hue: 222, sat: 65, note: "précise, moderne, digne de confiance" },
  { test: /nature|écolo|ecolo|bio|plante|jardin|طبيعة/i, name: "Nature fraîche", hue: 140, sat: 40, note: "calme, vivante, respirante" },
  { test: /luxe|premium|bijou|parfum|hôtel|hotel|mode|fashion/i, name: "Luxe discret", hue: 40, sat: 35, note: "sobre, précieuse, intemporelle" },
  { test: /santé|sante|médical|medical|clinique|bien-être|spa|yoga/i, name: "Soin apaisé", hue: 165, sat: 35, note: "douce, propre, rassurante" },
  { test: /sport|fitness|énergie|energie|dynamique|jeune/i, name: "Énergie vive", hue: 18, sat: 80, note: "directe, motivante, contrastée" },
  { test: /mer|océan|ocean|plage|pêche|بحر/i, name: "Mer & horizon", hue: 200, sat: 55, note: "ouverte, fraîche, profonde" },
  { test: /enfant|école|ecole|ludique|jeu|jouet/i, name: "Ludique doux", hue: 280, sat: 45, note: "joyeuse sans être criarde" },
];

function hsl(h: number, s: number, l: number): string {
  const sn = s / 100, ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`.toUpperCase();
}

export function generatePalette(question: string): string {
  const hexMatch = /#([0-9a-fA-F]{6})\b/.exec(question);
  let mood = MOODS.find((m) => m.test.test(question));
  let baseHue: number, baseSat: number, title: string;

  if (hexMatch) {
    const n = parseInt(hexMatch[1], 16);
    const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    baseHue = d === 0 ? 0 : max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
    baseSat = d === 0 ? 0 : Math.round((d / (1 - Math.abs(2 * ((max + min) / 2) - 1))) * 100) || 50;
    title = `Palette autour de #${hexMatch[1].toUpperCase()}`;
    mood = undefined;
  } else if (mood) {
    baseHue = mood.hue; baseSat = mood.sat; title = `Palette « ${mood.name} »`;
  } else {
    baseHue = 222; baseSat = 55; title = "Palette équilibrée (par défaut)";
    mood = undefined;
  }

  const comp = (baseHue + 180) % 360;
  const colors: [string, string, string][] = [
    ["Couleur principale", hsl(baseHue, baseSat, 45), "Boutons, liens, éléments d'action"],
    ["Principale foncée", hsl(baseHue, baseSat, 28), "Titres, en-tête, pied de page"],
    ["Accent complémentaire", hsl(comp, Math.min(baseSat + 10, 85), 55), "Badges, prix, appels à l'action secondaires — avec parcimonie"],
    ["Fond clair", hsl(baseHue, Math.min(baseSat, 30), 96), "Fond de page et sections alternées"],
    ["Texte", hsl(baseHue, 20, 14), "Texte principal (contraste fort sur le fond clair)"],
  ];
  const rows = colors.map(([role, hex, use]) => `| ${role} | **${hex}** | ${use} |`).join("\n");
  const css = `:root {\n${colors.map(([role, hex]) => `  --${role.toLowerCase().replace(/[^a-zà-ÿ0-9]+/gi, "-")}: ${hex};`).join("\n")}\n}`;
  return `Voici votre palette${mood ? ` — ambiance ${mood.note}` : ""}, calculée par l'outil palette du studio (déterministe : la même demande donne la même palette).

**${title}**

| Rôle | Hex | Usage |
|---|---|---|
${rows}

Variables CSS prêtes à coller :
\`\`\`css
${css}
\`\`\`

Dites-moi le secteur ou l'ambiance (« café », « tech », « luxe », « santé »…) ou donnez-moi une couleur de base en hex (ex. #C96F4A) et je recalcule autour. Pour l'appliquer à un site, demandez-moi ensuite : « crée mon site avec cette palette ».`;
}
