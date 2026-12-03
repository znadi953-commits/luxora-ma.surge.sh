/* Two helpers for the pages the chat builds:
   - a phone check: the page is loaded in a hidden 390 px wide frame and looked at for the
     bugs that ruin pages on phones (sideways scrolling, several bars pinned to the top —
     like a `header { position: fixed }` rule that pins every section title —, pictures
     that do not load, script errors). The findings go back to the model as a fix request.
   - real photos: the placeholder photos (picsum.photos, random subjects) are swapped for
     pictures made from each <img>'s alt text with the studio's free image model. */

export type PhoneIssue = { kind: "overflow" | "pinned" | "images" | "script" | "anchor" | "buttons"; text: string };

/** Script run inside the hidden frame; it posts its findings to the page once it has settled. */
function checkerScript(token: string): string {
  return `<script>(function(){
var errors=[];
window.addEventListener("error",function(e){if(e&&e.message)errors.push(String(e.message).slice(0,140));});
window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;errors.push(String(r&&r.message||r||"promise rejected").slice(0,140));});
function name(el){var s=el.tagName.toLowerCase();if(el.id)s+="#"+el.id;var c=typeof el.className==="string"?el.className.trim().split(/\\s+/).slice(0,2).join("."):"";if(c)s+="."+c;return s;}
function text(el){return (el.textContent||"").replace(/\\s+/g," ").trim().slice(0,48);}
function shown(el,cs){var r=el.getBoundingClientRect();return r.width>2&&r.height>2&&cs.visibility!=="hidden"&&cs.display!=="none"&&parseFloat(cs.opacity)>0.05;}
function clipped(el){for(var p=el.parentElement;p&&p!==document.body;p=p.parentElement){var o=getComputedStyle(p).overflowX;if(o==="hidden"||o==="clip"||o==="auto"||o==="scroll")return true;}return false;}
async function run(){
var issues=[],w=window.innerWidth,all=Array.prototype.slice.call(document.body?document.body.querySelectorAll("*"):[]);
var extra=document.documentElement.scrollWidth-w;
if(extra>4){var wide=[];for(var i=0;i<all.length&&wide.length<3;i++){var el=all[i],r=el.getBoundingClientRect();if(r.right>w+4&&r.width>0&&!clipped(el)&&!(el.parentElement&&el.parentElement.getBoundingClientRect().right>w+4&&!clipped(el.parentElement)))wide.push(name(el)+" ("+Math.round(r.width)+" px wide)");}
issues.push({kind:"overflow",text:"The page is "+extra+" px wider than a 390 px phone, so it scrolls sideways"+(wide.length?" — too wide: "+wide.join(", "):"")+"."});}
var pinned=[];for(var j=0;j<all.length;j++){var e2=all[j],cs=getComputedStyle(e2);if((cs.position==="fixed"||cs.position==="sticky")&&shown(e2,cs)){var r2=e2.getBoundingClientRect();if(r2.top<160&&r2.height>18&&r2.width>w*0.4){var inside=false;for(var q=0;q<pinned.length;q++)if(pinned[q].contains(e2))inside=true;if(!inside)pinned.push(e2);}}}
var titled=pinned.filter(function(el){return el.querySelector("h1,h2,h3")&&!el.querySelector("nav,a[href^='#']");});
if(pinned.length>1||titled.length){issues.push({kind:"pinned",text:pinned.length+" elements are pinned to the top of the screen (position: fixed/sticky) and cover each other: "+pinned.slice(0,5).map(function(el){return name(el)+(text(el)?" \\u201c"+text(el)+"\\u201d":"");}).join("; ")+(titled.length?". Section titles must not be fixed — a bare tag selector such as header { position: fixed } also pins the <header> inside every section; give the top bar its own class.":".")});}
var bad=Array.prototype.filter.call(document.images,function(im){return im.complete&&im.naturalWidth===0&&im.getAttribute("src");});
if(bad.length)issues.push({kind:"images",text:bad.length+" picture"+(bad.length>1?"s do":" does")+" not load: "+bad.slice(0,3).map(function(im){return String(im.getAttribute("src")).slice(0,80);}).join(", ")+"."});
if(errors.length)issues.push({kind:"script",text:"JavaScript error"+(errors.length>1?"s":"")+": "+errors.slice(0,2).join(" | ")});
var missingA=[];document.querySelectorAll('a[href^="#"]').forEach(function(a){var id=(a.getAttribute("href")||"").slice(1);if(id&&!document.getElementById(id)&&missingA.indexOf("#"+id)<0)missingA.push("#"+id);});
if(missingA.length)issues.push({kind:"anchor",text:"Menu links lead nowhere (no section with this id): "+missingA.slice(0,5).join(", ")+"."});
var btns=Array.prototype.filter.call(document.querySelectorAll("button"),function(b){var cs=getComputedStyle(b);return shown(b,cs)&&b.type!=="submit"&&!b.disabled;}).slice(0,12);
var deadBtns=[];
for(var bi=0;bi<btns.length;bi++){var bb=btns[bi];var before=document.body.innerHTML.length+"|"+location.hash;var mutated=false;var mo=new MutationObserver(function(){mutated=true;});try{mo.observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});}catch(e){}
try{bb.click();}catch(e){}
await new Promise(function(r){setTimeout(r,160);});
try{mo.disconnect();}catch(e){}
var after=document.body.innerHTML.length+"|"+location.hash;
if(!mutated&&before===after)deadBtns.push(name(bb)+(text(bb)?" \\u201c"+text(bb)+"\\u201d":""));}
if(deadBtns.length)issues.push({kind:"buttons",text:deadBtns.length+" button(s) do nothing when clicked (no visible effect): "+deadBtns.slice(0,5).join("; ")+". Every button must act (navigate, filter, calculate, open, add) or be removed."});
parent.postMessage({type:"ohf-phone-check",token:${JSON.stringify(token)},issues:issues},"*");}
function later(){setTimeout(run,2600);}
if(document.readyState==="complete")later();else window.addEventListener("load",later);
setTimeout(run,9000);
})();</script>`;
}

/** The page with the checker added (at the very start, so it also hears early script errors). */
export function withPhoneChecker(doc: string, token: string): string {
  const script = checkerScript(token);
  const head = /<head[^>]*>/i.exec(doc);
  if (head) return doc.slice(0, head.index + head[0].length) + script + doc.slice(head.index + head[0].length);
  return script + doc;
}

/** The message sent to the model so it fixes what the check found. */
export function phoneFixRequest(issues: PhoneIssue[]): string {
  return [
    "I tested this page on a 390 px wide phone and found these problems — fix them and send the FULL updated page:",
    ...issues.map((issue, index) => `${index + 1}. ${issue.text}`),
    "Keep the design and the content the same otherwise.",
  ].join("\n");
}

/* ── real photos ── */

export type StockPhoto = { url: string; prompt: string; ratio: string };

const PICSUM = /https:\/\/picsum\.photos\/(?:seed\/([\w-]+)\/)?(\d{2,4})(?:\/(\d{2,4}))?[^\s"')]*/g;

function nearestRatio(width: number, height: number): string {
  const options: [string, number][] = [
    ["1:1", 1],
    ["16:9", 16 / 9],
    ["9:16", 9 / 16],
    ["4:3", 4 / 3],
    ["3:4", 3 / 4],
  ];
  const target = Math.log(width / height);
  return options.reduce((best, option) => (Math.abs(Math.log(option[1]) - target) < Math.abs(Math.log(best[1]) - target) ? option : best))[0];
}

/** The placeholder photos of a page, with what each should show (its alt text, else its seed word). */
export function stockPhotos(html: string): StockPhoto[] {
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? "";
  const alts = new Map<string, string>();
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(html, "text/html");
    for (const img of Array.from(doc.querySelectorAll("img[src*='picsum.photos']"))) {
      const alt = img.getAttribute("alt")?.trim();
      if (alt) alts.set(img.getAttribute("src")!, alt);
    }
  }
  const found = new Map<string, StockPhoto>();
  for (const match of html.matchAll(PICSUM)) {
    const url = match[0];
    if (found.has(url)) continue;
    const width = Number(match[2]);
    const height = Number(match[3] ?? match[2]);
    const seed = (match[1] ?? "").replace(/[-_]+/g, " ").trim();
    const subject = alts.get(url) ?? (seed ? `${seed}${title ? ` — for the website “${title}”` : ""}` : title || "website photo");
    found.set(url, { url, prompt: `Professional photograph: ${subject}. Natural light, realistic, high detail, no text, no watermark.`, ratio: nearestRatio(width, height) });
  }
  return [...found.values()];
}

/** The page with each placeholder URL replaced by its generated picture. */
export function swapPhotos(html: string, swaps: Map<string, string>): string {
  let out = html;
  for (const [from, to] of swaps) out = out.split(from).join(to);
  return out;
}

/* ── Contrôle de complétude (le « 100 % » doit être prouvé, pas déclaré) ──
   Audit statique déterministe d'une page générée : structure fermée,
   viewport, titre, photos réelles, ancres valides, aucun texte factice,
   aucun formulaire décoratif (un <form> sans gestionnaire ni action ne
   « marche » pas), responsive et accessibilité de base. « Complet » =
   tous les critères critiques au vert ; le reste s'affiche nommément. */
export type CompletenessCheck = { label: string; ok: boolean; critical: boolean; detail?: string };

export function auditSiteComplet(code: string): { checks: CompletenessCheck[]; passed: number; total: number; score: number; complete: boolean } {
  const checks: CompletenessCheck[] = [];
  const has = (re: RegExp) => re.test(code);
  checks.push({ label: "Document complet et fermé (</body>, </html>)", ok: has(/<\/body>/i) && has(/<\/html>/i), critical: true });
  checks.push({ label: "Viewport mobile déclaré", ok: has(/<meta[^>]+name=["']viewport["']/i), critical: true });
  checks.push({ label: "Titre de page (onglet) non vide", ok: /<title[^>]*>[^<\s][^<]*<\/title>/i.test(code), critical: true });
  const imgs = [...code.matchAll(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/gi)].map((m) => m[1]);
  const bgs = [...code.matchAll(/url\(["']?(https?:\/\/[^)"']+)["']?\)/gi)].map((m) => m[1]);
  checks.push({ label: "Photos réelles en ligne (img ou fond http)", ok: imgs.length + bgs.length >= 1, critical: true, detail: `${imgs.length + bgs.length} trouvée(s)` });
  const anchors = [...code.matchAll(/href=["']#([\w-]+)["']/gi)].map((m) => m[1]);
  const missing = anchors.filter((a) => !new RegExp(`id=["']${a}["']`, "i").test(code));
  checks.push({ label: "Liens d'ancre valides (chaque # mène quelque part)", ok: missing.length === 0, critical: true, detail: missing.length ? `manquant : ${missing.slice(0, 3).join(", ")}` : anchors.length ? `${anchors.length} ancre(s)` : "aucune ancre" });
  checks.push({ label: "Aucun texte factice (lorem, placeholder)", ok: !/lorem ipsum|placeholder text|texte factice/i.test(code), critical: true });
  const deadLinks = (code.match(/href=["']#["']/g) ?? []).length;
  checks.push({ label: "Aucun lien mort (href=\"#\")", ok: deadLinks === 0, critical: false, detail: deadLinks ? `${deadLinks} lien(s) mort(s)` : undefined });
  const hasForm = has(/<form[\s>]/i);
  const formWorks = !hasForm || has(/addEventListener\(["']submit|onsubmit\s*=|<form[^>]+action=["']https?:/i);
  checks.push({ label: "Formulaires fonctionnels (gestionnaire ou action réelle)", ok: formWorks, critical: true, detail: hasForm ? (formWorks ? "gestionnaire détecté" : "formulaire décoratif : rien ne traite l'envoi") : "aucun formulaire" });
  checks.push({ label: "Interactivité présente (script ou gestionnaires)", ok: has(/<script[\s>]/i) || has(/\son(click|change|input|submit)\s*=/i), critical: false });
  checks.push({ label: "Mise en page adaptative (@media ou unités fluides)", ok: has(/@media/i) || has(/max-width\s*:\s*\d{3,}px|width\s*:\s*100%|flex|grid/i), critical: false });
  const imgsNoAlt = [...code.matchAll(/<img(?![^>]*\balt=)[^>]*>/gi)].length;
  checks.push({ label: "Images avec texte alternatif (alt)", ok: imgsNoAlt === 0, critical: false, detail: imgsNoAlt ? `${imgsNoAlt} sans alt` : undefined });
  /* 🛡️ Scan sécurité (façon AgentShield d'ECC) : une page publiée ne doit
     jamais contenir de secret — clé API, jeton, mot de passe écrit en dur —
     même collé par accident depuis un exemple. */
  const secretHit = /(sk-ant-[\w-]{8,}|sk-[A-Za-z0-9_-]{16,}|AIza[\w-]{16,}|ghp_[\w]{20,}|hf_[\w]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY|(?:api[_-]?key|secret|token|password)\s*[:=]\s*["'][^"']{8,}["'])/i.exec(code);
  checks.push({ label: "Sécurité : aucun secret dans la page (clé API, jeton, mot de passe)", ok: !secretHit, critical: true, detail: secretHit ? `motif suspect : ${secretHit[0].slice(0, 24)}…` : undefined });
  const blankNoRel = [...code.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/gi)].filter((m) => !/rel=["'][^"']*noopener/i.test(m[0])).length;
  checks.push({ label: "Sécurité : liens externes protégés (rel=noopener)", ok: blankNoRel === 0, critical: false, detail: blankNoRel ? `${blankNoRel} lien(s) target=_blank sans noopener` : undefined });
  /* 🗺️ Cartes (le bug récurrent « la map ne se charge pas ») : si la page
     annonce une carte, elle doit être un embed SANS clé qui marche
     (Google Maps output=embed ou Leaflet + tuiles OpenStreetMap) — jamais
     l'API JavaScript Google (clé payante) ni une clé placeholder. */
  const mapIntent = /leaflet|maps\.google|google\.com\/maps|id=["'][^"']*map|class=["'][^"']*\bmap\b|notre adresse|nous trouver|agences|succursales/i.test(code);
  const keylessEmbed = /output=embed|basemaps\.cartocdn\.com|L\.tileLayer|L\.map\(/i.test(code);
  const osmDirectBlocked = /tile\.openstreetmap\.org/i.test(code); // 403 Tile usage policy (verifie chez le proprietaire)
  const placeholderKey = /YOUR_API_KEY|VOTRE_CLE|api[_-]?key\s*=\s*["']?(xxx+|your|placeholder)/i.test(code);
  const paidJsApi = /maps\.googleapis\.com\/maps\/api\/js/i.test(code);
  if (mapIntent) {
    checks.push({
      label: "Carte interactive fonctionnelle (embed sans clé Google ou Leaflet/OSM)",
      ok: keylessEmbed && !placeholderKey && !paidJsApi && !osmDirectBlocked,
      critical: true,
      detail: placeholderKey ? "clé placeholder écrite dans la page" : paidJsApi ? "API JavaScript Google utilisée (clé payante requise — la carte restera blanche)" : osmDirectBlocked ? "tuiles tile.openstreetmap.org en direct : leurs serveurs bloquent les apps (image 403 Tile usage policy) — utiliser les tuiles CARTO (mêmes données OSM)" : !keylessEmbed ? "carte annoncée mais aucun embed fonctionnel" : undefined,
    });
  }
  /* 🎲 Scènes 3D (pages produit au scroll, modèles .glb) : le piège est la page noire
     quand le modèle distant échoue (CORS, fichier énorme). Il faut un filet : timeout,
     onError ou visuel de repli — sinon l'échec est critique, comme une carte blanche. */
  const has3D = /three|GLTFLoader|\.glb/i.test(code);
  if (has3D) {
    const hasFailsafe = /onError|setTimeout\s*\(\s*\(\)\s*=>\s*\{?\s*(?:start|showFallback|fallback)|failsafe|fallback|repli/i.test(code);
    checks.push({ label: "Scène 3D protégée (filet si le modèle 3D ne charge pas)", ok: hasFailsafe, critical: true, detail: hasFailsafe ? undefined : "3D détectée sans filet de chargement : si le .glb échoue, la page reste noire — ajouter un timeout de démarrage et un visuel de repli" });
  }
  /* 🕹️ Studios interactifs (créateurs de personnage, configurateurs) : si l'interface
     promet Undo/Redo, il faut une vraie pile d'historique derrière — un bouton qui ne
     fait rien est l'échec classique de ces pages. */
  const undoPromise = /\bUndo\b|\bRedo\b|annuler|rétablir/i.test(code);
  if (undoPromise) {
    const hasHistory = /(history|historique|undoStack|past|snapshots?)\s*[=:]|push\s*\(\s*\{?\s*\.\.\./i.test(code);
    checks.push({ label: "Historique Undo/Redo réel derrière les boutons", ok: hasHistory, critical: true, detail: hasHistory ? undefined : "boutons Undo/Redo affichés sans pile d'historique détectée : ils ne feraient rien" });
  }
  const scrollLock = /(?:^|[,{]\s*)(?:html|body)\b[^{]*\{[^}]*overflow(?:-y)?\s*:\s*hidden/i.test(code) || /(?:html|body)\s*,\s*(?:html|body)\b[^{]*\{[^}]*overflow(?:-y)?\s*:\s*hidden/i.test(code);
  checks.push({ label: "Page qui défile (aucun verrou overflow:hidden sur html/body)", ok: !scrollLock, critical: true, detail: scrollLock ? "le corps de page est verrouillé : le visiteur ne peut pas descendre" : undefined });
  const navLinks = (code.match(/<(?:a|button)[^>]+(?:href=["']#[\w-]+|data-page)/gi) ?? []).length;
  checks.push({ label: "Navigation présente (menu vers les sections/pages)", ok: anchors.length >= 2 || navLinks >= 2, critical: true, detail: anchors.length ? `${anchors.length} lien(s) d'ancre` : "aucun menu de navigation détecté" });
  const passed = checks.filter((c) => c.ok).length;
  /* Score de livraison façon Open-Agent (plan → score → décision) : les
     critères critiques pèsent double ; le score est affiché au visiteur et
     pilote le bouton de correction — on ne déclare jamais « parfait » sous
     un score faible. */
  const weight = (c: CompletenessCheck) => (c.critical ? 2 : 1);
  const earned = checks.filter((c) => c.ok).reduce((sum, c) => sum + weight(c), 0);
  const possible = checks.reduce((sum, c) => sum + weight(c), 0);
  const score = possible ? Math.round((earned / possible) * 100) : 0;
  return { checks, passed, total: checks.length, score, complete: checks.filter((c) => c.critical).every((c) => c.ok) };
}

/**
 * 🗺️ Carte du document (façon « repo map » d'Aider) : la structure réelle de
 * la page générée — sections identifiées et leur premier titre — extraite
 * sans modèle. Elle sert au visiteur (voir l'ossature) et de référence quand
 * il demande une modification : on modifie une carte, pas un tas de code.
 */
export function siteMap(code: string): { id: string; heading: string }[] {
  const out: { id: string; heading: string }[] = [];
  const tags = [...code.matchAll(/<(section|main|footer|header|div)\b[^>]*\bid=["']([\w-]+)["'][^>]*>/gi)];
  for (const tag of tags) {
    const id = tag[2]!;
    if (out.some((s) => s.id === id)) continue;
    const after = code.slice(tag.index + tag[0].length, tag.index + tag[0].length + 600);
    const headingMatch = /<(?:h1|h2|h3)[^>]*>([\s\S]{0,120}?)<\/(?:h1|h2|h3)>/i.exec(after);
    const heading = headingMatch ? headingMatch[1]!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "";
    out.push({ id, heading });
    if (out.length >= 20) break;
  }
  return out;
}

/**
 * Filet de sécurité navigation/scroll, injecté dans l'aperçu du site : même si
 * le modèle a verrouillé le corps de page (overflow:hidden / hauteur figée —
 * le bug « ça ne défile pas »), la page redevient défilante, les ancres
 * défilent en douceur et ne passent plus sous le menu fixe.
 */
export function withNavScrollFix(code: string): string {
  /* 🗺️ Réparation cartes : un iframe Google Maps sans « output=embed »
     reste blanc — on normalise l'URL pour qu'il s'affiche sans clé. */
  code = code.replace(/<iframe[^>]+src=["'](https?:\/\/(?:www\.)?google\.com\/maps[^"']*)["']/gi, (whole, src: string) =>
    /output=embed/i.test(src) ? whole : whole.replace(src, `${src}${src.includes("?") ? "&" : "?"}output=embed`),
  );
  const fix = `<style data-zin-navfix="1">html{scroll-behavior:smooth}section[id],div[id],footer[id],main[id]{scroll-margin-top:84px}</style>`;
  const locked = /(?:html|body)\b[^{]*\{[^}]*overflow(?:-y)?\s*:\s*hidden/i.test(code);
  const unlock = locked ? `<style data-zin-unlock="1">html,body{overflow-y:auto !important;height:auto !important;max-height:none !important}</style>` : "";
  const style = fix + unlock;
  if (!style) return code;
  return /<\/body>/i.test(code) ? code.replace(/<\/body>/i, `${style}</body>`) : code + style;
}

/**
 * Responsable d'un critère d'audit (façon « issue assignée » d'OpenAgents) :
 * chaque constat devient un ticket avec un propriétaire dans l'équipe Sites,
 * au lieu d'une liste anonyme que personne ne suit.
 */
export function checkOwner(label: string): string {
  const l = label.toLowerCase();
  if (/carte|map/.test(l)) return "🗺️ Développeur (cartes)";
  if (/sécurité|secret/.test(l)) return "🛡️ Sécurité";
  if (/photo|image|alt/.test(l)) return "📸 Expert Photos";
  if (/formulaire/.test(l)) return "💻 Développeur";
  if (/ancre|lien|navigation|défile|overflow/.test(l)) return "💻 Développeur";
  if (/lorem|factice|titre|viewport/.test(l)) return "🏗️ Architecte";
  if (/interactivit|adaptative|media/.test(l)) return "🎨 Designer UI";
  return "🚀 SEO & Qualité";
}

/**
 * 🔁 Rapport d'observation unifié (boucle action → observation → correction,
 * façon OpenHands) : l'audit statique ET le contrôle téléphone réel (page
 * exécutée à 390px dans le bac à sable) fusionnés en UNE demande de
 * correction — le modèle corrige tout d'un coup, au lieu de deux boutons et
 * deux allers-retours séparés.
 */
export function observationFixRequest(code: string, phoneIssues: PhoneIssue[]): string {
  const a = auditSiteComplet(code);
  const bad = a.checks.filter((c) => !c.ok);
  return [
    `RAPPORT D'OBSERVATION — ta page a été exécutée et observée (audit statique + téléphone 390px dans le bac à sable). Score actuel : ${a.score}/100. Corrige TOUT ce qui suit et renvoie le document COMPLET mis à jour, puis termine par le 🧾 Changements (version suivante) :`,
    ...bad.map((c, i) => `${i + 1}. [Ticket → ${checkOwner(c.label)}] ${c.label}${c.detail ? ` (${c.detail})` : ""}`),
    ...phoneIssues.map((issue, i) => `${bad.length + i + 1}. [Ticket → 📱 Contrôle téléphone] ${issue.text}`),
    "Ne casse rien qui passe déjà : conserve la carte des sections, le contenu et les prix validés. La page doit défiler, naviguer et rester lisible à 360px.",
  ].join("\n");
}

/**
 * 🅱️ Variante parallèle (façon worktrees d'Orca : deux environnements isolés,
 * on compare avant de choisir) : reconstruire LE MÊME site dans l'autre
 * direction de design, sans toucher au fond — carte, contenu, prix et faits
 * validés restent identiques, seule la direction artistique change.
 */
export function variantRequest(code: string): string {
  const map = siteMap(code).map((s) => `#${s.id}`).join(" ");
  return [
    "VARIANTE B — reconstruis ce même site dans l'AUTRE direction de design (celle écartée au 🧭 Plan & score, ou une direction nettement différente si une seule avait été présentée), comme un worktree parallèle que je comparerai à la version A :",
    `Conserve EXACTEMENT : la carte des sections (${map || "même ordre"}), les textes validés, les prix, les photos et toutes les fonctions qui marchent.`,
    "Change UNIQUEMENT la direction artistique : palette, typographies, rythme des sections, style du composant signature — le visiteur doit sentir une autre proposition, pas un relooking timide.",
    "Livre le document COMPLET, étiqueté « Variante B » en première ligne, avec les mêmes tests d'acceptation rapportés ✔/✘ et un mini comparatif A/B en 3 lignes (direction, force, faiblesse) pour que je choisisse. Termine par le 🧾 Changements.",
  ].join("\n");
}

/** Demande de correction envoyée au modèle quand l'audit n'est pas complet. */
export function completenessFixRequest(code: string): string {
  const a = auditSiteComplet(code);
  const bad = a.checks.filter((c) => !c.ok);
  return [
    "Le contrôle de complétude de cette page n'est pas au vert — corrige ces points et renvoie la page COMPLÈTE mise à jour :",
    ...bad.map((c, i) => `${i + 1}. [Ticket → ${checkOwner(c.label)}] ${c.label}${c.detail ? ` (${c.detail})` : ""}`),
    "Un formulaire doit réellement traiter l'envoi (validation + confirmation visible, rangement local si besoin) ; chaque lien # doit mener à une section existante ; aucune photo factice. Ne déclare la page complète que si tout est corrigé.",
  ].join("\n");
}
