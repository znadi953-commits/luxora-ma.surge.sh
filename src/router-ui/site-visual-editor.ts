/* Éditeur visuel de site — fonctions pures et déterministes.
   Le visiteur personnalise le site généré dans le chat SANS toucher au
   code : textes principaux, couleur principale, images (dont le logo),
   ajout de sections types. Chaque fonction transforme le HTML source en
   un nouveau HTML ; rien n'est inventé : les prix et coordonnées des
   sections ajoutées sont des [à remplir] explicites. */

export type SiteImage = { src: string; alt: string; isLogo: boolean };

export function listSiteImages(code: string): SiteImage[] {
  const out: SiteImage[] = [];
  const seen = new Set<string>();
  for (const m of code.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src = /\bsrc\s*=\s*"([^"]+)"/i.exec(tag)?.[1] ?? /\bsrc\s*=\s*'([^']+)'/i.exec(tag)?.[1] ?? "";
    if (!src || seen.has(src)) continue;
    seen.add(src);
    const alt = /\balt\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? "";
    out.push({ src, alt, isLogo: /logo/i.test(src) || /logo/i.test(alt) });
  }
  return out.slice(0, 24);
}

/** Remplace une image partout où elle est référencée (src et fonds inline). */
export function replaceSiteImage(code: string, oldSrc: string, newSrc: string): string {
  if (!oldSrc || !newSrc || oldSrc === newSrc) return code;
  return code.split(oldSrc).join(newSrc);
}

export type SiteTexts = { title: string; heading: string; intro: string };

const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export function siteTexts(code: string): SiteTexts {
  return {
    title: strip(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(code)?.[1] ?? ""),
    heading: strip(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(code)?.[1] ?? ""),
    intro: strip(/<p[^>]*>([\s\S]*?)<\/p>/i.exec(code)?.[1] ?? ""),
  };
}

function replaceFirst(code: string, re: RegExp, make: (inner: string) => string): string {
  return code.replace(re, (full, inner: string) => full.replace(inner, make(inner)));
}

/** Réécrit titre de l'onglet, grand titre (h1) et premier paragraphe. */
export function applySiteTexts(code: string, texts: SiteTexts): string {
  let out = code;
  if (texts.title) out = replaceFirst(out, /<title[^>]*>([\s\S]*?)<\/title>/i, () => texts.title);
  if (texts.heading) out = replaceFirst(out, /<h1[^>]*>([\s\S]*?)<\/h1>/i, () => texts.heading);
  if (texts.intro) out = replaceFirst(out, /<p[^>]*>([\s\S]*?)<\/p>/i, () => texts.intro);
  return out;
}

function hexToHsl(hex: string): { s: number; l: number } {
  const n = hex.replace("#", "");
  const r = parseInt(n.slice(0, 2), 16) / 255, g = parseInt(n.slice(2, 4), 16) / 255, b = parseInt(n.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : (l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min));
  return { s, l };
}

/** La couleur d'accent la plus utilisée (saturée, ni blanche ni noire). */
export function detectAccent(code: string): string | null {
  const counts = new Map<string, number>();
  for (const m of code.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
    const hex = m[0].toLowerCase();
    const { s, l } = hexToHsl(hex);
    if (s < 0.25 || l < 0.08 || l > 0.94) continue;
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  let best: string | null = null, top = 0;
  for (const [hex, n] of counts) if (n > top) { top = n; best = hex; }
  return best;
}

/** Remplace toutes les occurrences de l'ancien accent par le nouveau. */
export function swapAccent(code: string, next: string): string {
  const clean = next.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(clean)) return code;
  const prev = detectAccent(code);
  if (!prev || prev === clean) return code;
  return code.replace(new RegExp(prev.replace("#", "#"), "gi"), clean);
}

export type SectionKind = "texte" | "galerie" | "produits" | "contact" | "avis";

const PHOTOS = [
  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1560343090-f0409e92791a?auto=format&fit=crop&w=900&q=80",
];

/** Ajoute une section type avant </body>, stylée avec l'accent du site. */
export function addSiteSection(code: string, kind: SectionKind): string {
  const accent = detectAccent(code) ?? "#93C572";
  const wrap = (inner: string) =>
    `\n<section style="max-width:1000px;margin:36px auto;padding:28px 22px;font-family:system-ui,Segoe UI,Arial,sans-serif">\n${inner}\n</section>\n`;
  const h2 = (t: string) => `<h2 style="font-size:26px;margin:0 0 14px;color:${accent}">${t}</h2>`;
  let html = "";
  if (kind === "texte") {
    html = wrap(`${h2("[Titre de la section]")}<p style="line-height:1.7;color:#444">[Votre texte ici : décrivez ce que le visiteur doit savoir, puis remplacez ce bloc par vos mots.]</p>`);
  } else if (kind === "galerie") {
    html = wrap(`${h2("Galerie")}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px">${PHOTOS.map((u) => `<img src="${u}" alt="" aria-hidden="true" loading="lazy" style="width:100%;height:180px;object-fit:cover;border-radius:12px">`).join("")}</div><p style="color:#777;font-size:13px">Remplacez ces photos par les vôtres depuis le panneau Personnaliser.</p>`);
  } else if (kind === "produits") {
    const card = (n: number) => `<div style="border:1px solid #e5e5e5;border-radius:14px;overflow:hidden"><img src="${PHOTOS[n - 1]}" alt="" aria-hidden="true" loading="lazy" style="width:100%;height:150px;object-fit:cover"><div style="padding:12px"><b>Produit ${n}</b><br><span style="color:${accent};font-weight:700">[prix à remplir] MAD</span></div></div>`;
    html = wrap(`${h2("Nos produits")}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px">${card(1)}${card(2)}${card(3)}</div>`);
  } else if (kind === "contact") {
    html = wrap(`${h2("Contact")}<p style="line-height:1.7;color:#444">Téléphone / WhatsApp : <b>[numéro à remplir]</b><br>Adresse : [adresse à remplir]<br>Horaires : [horaires à remplir]</p><a href="https://wa.me/[numero]" style="display:inline-block;background:${accent};color:#fff;padding:11px 22px;border-radius:999px;text-decoration:none;font-weight:700">Discuter sur WhatsApp</a>`);
  } else {
    const avis = (n: number) => `<div style="border:1px solid #e5e5e5;border-radius:14px;padding:14px"><div style="color:${accent}">★★★★★</div><p style="color:#444;line-height:1.6">« [Avis client ${n} — remplacez par un vrai retour, avec accord du client] »</p><b>— [Nom du client]</b></div>`;
    html = wrap(`${h2("Ils nous font confiance")}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">${avis(1)}${avis(2)}${avis(3)}</div>`);
  }
  if (/<\/body>/i.test(code)) return code.replace(/<\/body>/i, `${html}</body>`);
  return code + html;
}
