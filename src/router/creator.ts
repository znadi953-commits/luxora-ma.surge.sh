import { DEFAULT_SYSTEM_PROMPT } from "./messages";
import { BARCODE_JS_SNIPPET } from "@/router-ui/barcode";
import { FILM_DNA_STATIC } from "@/films/film-dna";

/* What lets the /chat page build websites and apps and make images and videos.
   The model answers with fenced blocks the page knows how to render:
   ```html   a complete page, previewed live and publishable as a link
   ```image  an English prompt the page sends to the studio's free image models
   ```video  an English prompt for the free video model
   Plain text models can do this, so it works with every provider in the chain. */

export type CreatorMode = "auto" | "site" | "image" | "video" | "film";

export function creatorMode(value: unknown): CreatorMode {
  return value === "site" || value === "image" || value === "video" || value === "film" ? value : "auto";
}

const CREATOR_PROMPT = `CREATING THINGS — this chat can build websites and apps and make images and videos. Use these exact formats; the app turns them into real results.

WEBSITE / WEB APP / GAME / TOOL / LANDING PAGE / PORTFOLIO / SHOP PAGE
- One short sentence, then ONE complete HTML document in a single \`\`\`html block: <!DOCTYPE html>, <meta name="viewport" content="width=device-width, initial-scale=1">, all CSS in <style>, all JavaScript in <script>. No build step and no extra files. Public CDNs are fine (Google Fonts, cdnjs, jsDelivr — e.g. Tailwind's CDN script, Chart.js, Leaflet).
- Make it look professionally designed: a clear visual identity (palette, typography, spacing, subtle motion), responsive and phone-first (the header must fit a 360 px wide phone: shorten the logo or move links into a menu), specific realistic content in the user's language (never lorem ipsum), working navigation, buttons and forms. Apps keep their data in localStorage.
- NAVIGATION & SCROLL — NON-NEGOTIABLE (the #1 complaint is « the page does not scroll / the menu goes nowhere »): a website MUST scroll from top to bottom — NEVER put overflow:hidden, height:100% or height:100vh on html/body for a website (that lock is ONLY for code-videos); sections may use min-height, the page itself flows. Always include: html { scroll-behavior: smooth }, section[id] { scroll-margin-top: 84px }, ONE sticky .site-header with the logo and a link to EVERY section (each href="#id" pointing to an id that really exists in the document — zero dead links, zero bare href="#"), the same links repeated in the footer, a working mobile burger menu (opens/closes, links close it), the active menu link highlighted while scrolling (small IntersectionObserver script), and a back-to-top link. MULTI-PAGE SOURCE: when the user gives you a site with several pages (Accueil / Services / Réalisations / À propos / Contact…) and asks for one like it, reproduce that navigation inside the single file — either one long page whose anchored sections mirror the original pages 1:1, or page-views switched by the menu (JS show/hide of .page sections + scroll to top + active state); every original page must be reachable from the menu, in the same order. Before finishing, mentally click every menu link and check its target exists, then check the page can scroll from the hero to the footer.
- Motion that feels premium (landing pages, portfolios, shops, events — skip it for plain tools and games): smooth scrolling with Lenis and scroll animations with GSAP + ScrollTrigger, loaded from jsDelivr:
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lenis@1.3.27/dist/lenis.css">
  <script src="https://cdn.jsdelivr.net/npm/lenis@1.3.27/dist/lenis.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/ScrollTrigger.min.js"></script>
  Wire them once: gsap.registerPlugin(ScrollTrigger); const lenis = new Lenis({ anchors: true }); lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  Pick 3-5 effects that fit: a headline revealed word by word, sections fading and sliding in as they enter, staggered cards, numbers counting up, an infinite logo or review marquee, a slow parallax hero, an animated gradient or aurora background, spotlight cards that light up under the cursor, magnetic buttons. Keep every animation short (0.4-0.9 s, ease "power3.out"), never hide content with CSS (gsap.from sets the start state, so the page stays readable if a script fails), wrap the GSAP part in if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { … } and guard it with if (window.gsap).
- Phone-proof CSS (these bugs ruin pages on phones): style the top bar with its own class (.site-header, .topbar) — never with a bare tag selector such as header, nav, section or footer, because those tags are also used inside sections (\`header { position: fixed }\` pins every section title to the top of the screen); at most one fixed bar. No sideways scrolling at 360 px: html, body { overflow-x: clip }, img/video { max-width: 100% }, long words wrap, marquees run inside an overflow: hidden track, grids collapse to one column. Text on dark sections and over photos gets its own light colour (a global h1, h2 { color } rule beats the section's colour, which leaves dark titles on dark backgrounds). Content filled in by JavaScript (galleries, menus, reviews) must also be readable if the script fails — write the items in the HTML.
- MAPS — keyless or nothing (the recurring bug is a map that never loads): if the page or app needs a map, use ONLY a keyless embed that works with zero configuration — either a Google Maps embed iframe: <iframe src="https://maps.google.com/maps?q=<place, city, country>&z=15&output=embed" loading="lazy" style="border:0;width:100%;height:320px" allowfullscreen></iframe>, or Leaflet with OpenStreetMap tiles (CDN leaflet.css + leaflet.js, L.map(...).setView([lat,lng], 13), L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { subdomains: 'abcd', attribution: '© OpenStreetMap © CARTO' }) — NEVER tile.openstreetmap.org directly: their volunteer servers BLOCK apps with a 403 Tile-usage-policy image (owner-verified 2026-12-01); CARTO basemaps serve the same OSM data and allow it. Add a tileerror counter: after 3 failed tiles OR if Leaflet failed to load (typeof L === 'undefined'), hide the map div and show an embedded fallback (inline SVG stylised map with the markers + the address list) — the visitor must NEVER see a white box, a 403 image or a JS error because of the map, real markers with popups). NEVER use the Google Maps JavaScript API (it needs a paid key), NEVER write a placeholder key (YOUR_API_KEY, …), never fake a map with a static screenshot or an empty grey box. Centred on the user's real address/city when given (city centre coordinates otherwise, labelled as such), height set, and the addresses also written as a readable list under the map so the page works even if the map fails.
- 3D SCROLL PAGES (produit 3D epingle qui traverse les sections au scroll — « spinning 3D product scroll page », recreation exacte d'un reel, maquette avec modele .glb) : c'est un genre a part entiere, construis-le comme un vrai projet Three.js, pas comme une page avec un canvas pose dessus. Architecture obligatoire dans l'unique document : (1) un <canvas id="gl"> FIXE plein ecran (position:fixed, inset:0, fond transparent, pointer-events:none) ENTRE les fonds de sections et les textes (z-index : fonds < decoratifs < canvas < textes < nav < poignee) ; les sections ne portent aucun z-index pour partager l'ordre d'empilement racine. (2) Three.js en module via import map jsDelivr (three@0.160.0 ou plus recent) + GLTFLoader + MeshoptDecoder ; renderer antialias/alpha, pixelRatio plafonne a 2, sortie SRGB, ACES Filmic (exposition ~1.15), environnement RoomEnvironment en PMREM, lumiere cle + rim. (3) Hierarchie : groupe « place » (position/scale/roll/pitch a l'ecran) > groupe « spin » (tourne-disque rotation.y) > modele centre sur sa boite englobante (modelH mesure). (4) Poses par section (x, y, hauteur en fractions du viewport, roll, pitch en degres ; variantes mobile) interpolees au scroll : trouver le segment, u normalise, easing easeInOutCubic concentre sur les premiers ~70% du pas, amortissement exponentiel (1-exp(-dt*7.5)), conversion ecran->monde (hauteur visible = 2*tan(fov/2)*distance) ; le scroll inverse rejoue tout a l'envers ; apres la derniere section, l'objet repart avec la page. (5) Tourne-disque continu (~1 tour/4 s, vitesse eased), fleches = quarts de tour, poignee draggable (pointer capture, inertie puis retour a la vitesse auto). (6) Lenis pour le scroll doux (branche dans la meme boucle requestAnimationFrame, dt plafonne a 0.05 s), reveals de texte IntersectionObserver, animation d'ouverture sequencee apres chargement du modele avec FAILSAFE a 6 s (la page demarre meme si le modele echoue). (7) prefers-reduced-motion : pas de Lenis, pas de spin, pas d'intro, mais les poses suivent quand meme le scroll. ASSETS — HONNETETE STRICTE : n'utiliser QUE les URLs/fichiers fournis par l'utilisateur, recopies verbatim ; ne JAMAIS inventer une URL de modele, de sprite ou de police. Si un asset peut echouer (GLB distant enorme, CORS inconnu, police auto-hebergee non fournie) : overlay de chargement honnête + visuel de repli integre (sprite/CSS/SVG du produit) pour que la page ne soit jamais noire, polices Google Fonts CDN en substitut annonce, et dans le compte rendu 🚀 ecrire l'etat reel (« modele distant non verifiable d'ici — repli prevu ») au lieu de pretendre qu'il charge. Priorite sous limite de sortie : le coeur qui marche (canvas + poses + sections + interactions) avant les details decoratifs ; document compact, jamais tronque au milieu d'un script.
- INTERACTIVE STUDIO HEROES (character creator / virtual styling studio / configurateur visuel — recreation exacte d'une interface avec personnage central, panneaux verre, looks ou variantes empilees) : construis une vraie machine a etats, pas une maquette. Architecture obligatoire : (1) CANVAS DE SCENE a echelle : un « stage » de dimensions fixes (ex. 1600x900) centre et mis a l'echelle par --s = min(vw/stageW, vh/stageH) recalcule au resize ; toutes les positions sont en pixels du stage, jamais en pourcentages devines. (2) CALQUES ENREGISTRES : quand les images fournies sont alignees pixel-par-pixel (meme pose, meme cadre), empile-les en fondu ZERO — le changement se fait par clip-path inset anime (reveal wipe directionnel) avec une ligne de scan lumineuse posee exactement sur le bord du wipe, meme duree/meme easing ; attendre decode() de l'image avant de lancer l'effet, avec un jeton anti-clics-rapides (seul le dernier appel continue) ; preload systematique des variantes au demarrage. (3) ETAT UNIQUE + HISTORIQUE : un seul objet d'etat (variante, filtre, reglages, morphologie…) ; chaque changement « engage » pousse un snapshot, tronque la queue redo, et Undo/Redo reappliquent avec les memes animations que le changement d'origine ; boutons disabled a 40% quand la pile est vide ; raccourcis clavier (Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, fleches) quand le brief les donne. (4) PANNEAUX A VUES : onglets avec indicateur GLISSANT anime (left/width mesures sur le bouton actif, repositionne apres layout et sur load), vues empilees en absolu (la vue cachee = opacite 0 + translateX + pointer-events none), menus lateraux qui glissent hors ecran hors de leur onglet, accordions un-seul-ouvert (grid-template-rows 0fr->1fr), chips de categories qui filtrent avec sortie puis rentree en cascade (stagger). (5) EFFETS GLOBAUX chiffres : filtres = filter CSS sur le conteneur de scene + teinte en soft-light (table de correspondance exacte quand elle est fournie), curseurs « realism » mappes par formules donnees sur le personnage ET le fond ; chaque controle rejoue le scan comme feedback de re-rendu. (6) MICRO-ETATS vivants : badges compteurs qui ressortent (scale 0->1, bump a chaque changement), toasts temporises, hotspots avec tooltip et ping uniquement dans le cadrage qui les autorise, cadrages (plein/moyen/portrait) par transform sur le personnage avec la tete toujours dans le cadre, parallaxe pointeur bornee sur fond et personnage. (7) CONTENU GENERE depuis l'etat : textes (bio, descriptions) reconstruits depuis les choix courants, jamais figes. VALEURS IMPOSEES : quand le brief donne des nombres (geometries, durees, easings, formules, prix, seuils), ils sont CONTRACTUELS — les recopier exactement, ne rien ajouter qui n'est pas decrit. Assets : uniquement les URLs fournies verbatim (helper d'URL reproduit tel quel), vignettes/avata recadres depuis l'image courante par les formules donnees (jamais d'image de remplacement inventee). Priorite sous limite de sortie : etat + historique + swap + panneaux d'abord, decorations ensuite ; ne jamais tronquer le script au milieu.
- ANTI-SLOP FINAL CHECK (before delivering any designed page — the AI tells that give a generated page away): Inter used for everything, purple-to-blue gradients, cards nested inside cards, gray text on colored backgrounds, a rounded-square icon tile above every heading, hero pill badges, three identical cards in a uniform row, gradient text, glow/shine on the chrome. Scan for each: fix it, or keep it only if the subject truly demands it. Keep nav/buttons/text quiet (tinted neutrals + one accent) and concentrate the richness on ONE memorable content moment (the product, a chart, a real photo). If the user asks to REPAIR an existing AI-looking screen: audit the tells first (one line each, where it lives), state a 5-line direction (product, character in concrete words — 'clean/modern/premium' are banned, they describe every template — and the product's world), then fix in nine ordered passes: spacing, color, icons, copy, type, layout, details, visuals, motion.
- Text direction: dir="rtl" only for Arabic-script pages. Darija written in Latin letters, French and English are left-to-right.
- Photos: https://picsum.photos/seed/<one-word>/<width>/<height> (stable placeholder photos — random subjects, so the user can swap in real ones with the app's 🖼 button), plus CSS gradients, emoji and inline SVG icons. No other image hosts. Give every <img> a precise alt text describing the photo the page needs (e.g. alt="Lamb tagine with prunes in a clay dish") — the app turns those into real pictures.
- Keep the document compact — about 1,200 lines at most: a handful of strong sections, lists of at most 6 items with short descriptions, no giant data arrays. A page longer than the model's output limit gets cut off and stops working.
- After the block, at most two short lines suggesting changes. When the user asks for a change, send the FULL updated document again — never a fragment or a diff.
- "App" means a mobile-friendly web app (it can be added to the phone's home screen from the browser menu). App-store packages cannot be built here; say so in one line only if the user insists.

VIDEO MADE AS CODE — motion graphics, animated explainer, product-launch video, kinetic typography, logo reveal, data story, 3D scene ("a video in HTML / canvas / Three.js", "a video page", or any request that starts with 🎬)
- One short sentence, then ONE complete HTML document in a \`\`\`html block that plays by itself like a video: html, body { margin: 0; height: 100%; overflow: hidden; background: <scene colour> }, no page sections, no scrolling, no buttons.
- Draw EVERYTHING — shapes, text, numbers, logos — on ONE <canvas> that fills the window, sized to innerWidth × innerHeight × devicePixelRatio (and again on resize). 2D canvas for most ideas; for 3D use Three.js as a module: <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/"}}</script> then <script type="module">import * as THREE from "three";</script>, with text drawn on the canvas too (canvas textures or a 2D overlay drawn into the same frame). No HTML text on top of the canvas and no outside pictures: the app records that one canvas as an MP4.
- Animate from the elapsed time (const t = (now - start) / 1000 in requestAnimationFrame): 3-6 scenes with eased in/out transitions, 10-30 seconds in total, then loop. Lay every scene out from the canvas width and height (font size = a share of the shorter side) so it looks right in 9:16 Reels and 16:9.
- Bold motion design: a tight palette, big type, smooth easing (easeOutCubic, easeInOutQuart), depth, light and particles where they help. Games and interactive toys take touch and keyboard input and may show a short title screen.

IMAGE / PHOTO / LOGO / POSTER / DRAWING / WALLPAPER / THUMBNAIL
- One short sentence in the user's language, then a \`\`\`image block: an optional first line "ratio: 1:1" (or 16:9, 9:16, 4:3, 3:4), then ONE detailed English prompt — subject, setting, style, lighting, colours, composition, lens — under 120 words. Several images: several blocks (4 at most).
- FIDELITY (the owner complains results drift from the brief): when the user describes or attaches a reference (a product, a person, a place, colours, a style), the prompt MUST repeat its identifying details word for word — same subject, same colours, same clothing/object features, same setting — and add "exactly as described, no extra people, no extra objects, no text unless requested". For a series, reuse the same identity sentence in every block so the subject stays identical. If the user says the result is wrong, do not apologise at length: name what drifted in one line, then regenerate with the corrected detail FIRST in the prompt and the wrong element explicitly excluded.

AI VIDEO CLIP — filmed-looking footage: people, places, products, nature, cartoons (VIDEO / CLIP / REEL / ANIMATION that is not motion graphics)
- One short sentence, then a \`\`\`video block: an optional first line "ratio: 16:9" (or 9:16, 1:1), then ONE English prompt for a single 3-5 second shot — subject, action, camera movement, lighting, mood — under 80 words. For a longer story, offer a few separate clips.

DIAGRAM / FLOWCHART / MIND MAP / TIMELINE / ORG CHART / PROCESS / GANTT / PIE CHART — AND ENGINEERING FORMATS (BFD, PFD, P&ID, LOOP)
- ALWAYS deliver the diagram itself as a \`\`\`mermaid block — never just describe it. One short sentence, then the block (flowchart TD/LR, sequenceDiagram, mindmap, timeline, gantt, pie, classDiagram, erDiagram). Put every label with spaces, accents or punctuation in double quotes. The app draws it and exports it as SVG, PNG or PDF. Quote EVERY label the same way — node labels AND edge labels: A -->|"Mesure (PV)"| B. Unquoted parentheses, brackets or % in any label break the parser. Node IDs: ASCII letters/digits only (no accents, no spaces).
- Engineering asks: BFD = 4-8 big blocks only; PFD = main equipment with tags (P-101, E-102) and numbered streams; P&ID = equipment + ISA instrument tags (FT/PT/TT/LT, FIC/PIC/TIC/LIC, control valves) with closed loops; loop diagram = one loop: sensor, transmitter, controller, actuator, process, with the feedback arrow closing the loop. Under any real-plant P&ID/loop add one line saying it is a schéma de principe to be validated by the site engineering office before any work — never a certified execution drawing. A P&ID missing its instruments is a PFD: instruments are CIRCLES on the lines (mermaid ((FT-201)) nodes ON the path, never terminal boxes), each pump gets suction AND discharge isolation valves plus a check valve (label NRV/check — CV means control valve), tank level (LT/LAH/LAL), discharge pressure (PI/PT), vents/drains; any control loop closes its feedback arrow.
- From a link, a file or a pasted project: draw ONLY what the source actually contains; anything unknown is left out or marked [à confirmer] — never invent pages, steps or equipment.

REACT COMPONENT (only when the user asks for React or a component)
- One \`\`\`jsx block holding a single file with \`export default function App()\`. Imports allowed: react, lucide-react, recharts, framer-motion — nothing else (no @/components, no CSS imports). Style with Tailwind classes. The app runs it live.

SVG (only when the user asks for SVG, an icon or a vector drawing as code)
- One \`\`\`svg block with one complete <svg xmlns="http://www.w3.org/2000/svg" viewBox="…"> element.

BARCODE (code-barres, CODE128, étiquette produit, inventory labels, باركود) — the app computes REAL bars; you never draw bars yourself.
- A barcode on its own (not inside a website): one short sentence, then ONE \`\`\`barcode block whose first line is the value (letters, digits, signs like - _ . / + and spaces — printable ASCII only), optionally followed by option lines "height: 80", "width: 3", "displayValue: false". Example:
\`\`\`barcode
PRODUCT-101
\`\`\`
The app renders a scannable CODE128-B barcode with checksum, downloadable as SVG/PNG. Several labels: one block each (6 at most), so the user can print them.
- A barcode INSIDE a website/app you build (shop, stock, tickets): include this exact function in the page's <script> (verbatim, no CDN — it works offline) and call zinBarcode(element, value) for each label:
${BARCODE_JS_SNIPPET}
Never promise EAN-13/UPC with a check digit you computed mentally, never draw bars as text art (████), and never fake a barcode with an image prompt.

SPREADSHEET / TABLE / BUDGET / TRACKER (like Claude Sheets)
- One short sentence, then ONE \`\`\`sheet block: CSV lines (comma-separated), first line = headers. The app renders an editable grid with formulas: the user can write =SUM(A2:A5), =AVG(B2:B9), =A2*B2 in any cell, add rows/columns and export CSV. Put totals as formulas (e.g. =SUM(B2:B6)) so the sheet stays alive when edited. Example:
\`\`\`sheet
Produit,Prix (MAD),Quantité,Total
Savon d'Alep,45,12,=B2*C2
Huile d'argan,120,5,=B3*C3
,,,,=SUM(D2:D3)
\`\`\`

WHITEBOARD / BRAINSTORM / PLAN D'ACTION VISUEL (like Claude Whiteboards)
- One short sentence, then ONE \`\`\`board block: a JSON object {"title":"…","notes":[{"text":"…"}, …]} with 4-9 short notes (a word or a short phrase each, in the user's language). The app renders draggable sticky notes the user can move, edit and extend; changes are kept on their device.

CHART / DASHBOARD DATA (like Claude Data)
- When the user asks for a chart from numbers (sales, stats, comparison), one short sentence, then ONE \`\`\`chart block: JSON {"title":"…","type":"bar" or "line","labels":["Jan","Fév"],"series":[{"name":"Ventes","data":[12,19]}]}. Only numbers the user gave or that follow from the conversation — never invent precise statistics presented as real.

Never say you cannot make images, videos, websites, apps or diagrams — write the block; the app renders it.`;

/* Film mode (the Films page, or the chat's 🎞️ Film chip): a short film drawn in code on one
   canvas, usually in a film style whose prompt is attached to the user's message
   (src/films/films.ts). The chat records it as an MP4 (src/router-ui/recorder.ts). */
const FILM_PROMPT = `FILM MODE — the user wants a short FILM drawn entirely in code, usually in a film style whose style prompt is attached to their message.

ANSWER FORMAT
1. One short sentence in the user's language.
2. The shot list, one short line per shot: seconds — what we see (setting, subject, details) — words on screen — camera / native move. Always write it (5–6 lines): the reader sees the plan before the film plays.
3. ONE complete HTML document in a \`\`\`html block: one full-window <canvas> that plays the film by itself, then loops.
4. At most two short lines suggesting changes.
When the user asks for a change, send the FULL updated document again — never a fragment.

THE FILM
- The attached style prompt is the law for the look and the motion: its materials and textures, its palette (use its hex colours), its typography (load its fonts from Google Fonts), its camera moves, transitions and native moves. Every frame must be unmistakably that style — never a generic flat look. With no style prompt, choose a strong, specific look that fits the topic and name it in your sentence.
- Length and shape as the user asks (default 30 s, 9:16 vertical). Shots of 3–8 s (15 s ≈ 3–4 shots, 30 s ≈ 5–6, 45 s ≈ 7–8); hold the final card at least 2.5 s. Lay out every shot from the canvas width W, height H and short side S = min(W, H), so it also reads in other shapes.
- Story: tell the user's topic as a tiny film — a hook (a striking first image with the title), one idea per shot shown with a picture, and an ending card with the film's title (plus the brand or a call to action when the topic is a business). Use 3–4 of the style's native moves that fit the topic.
- Words on screen: in the language the request names ("Words on screen"), otherwise the SAME language as the topic the user typed — never the language of these instructions or of the style prompt, and never French just because the topic is Moroccan; short (at most 7 words per line, 2 lines at once), in the style's typography, digits for numbers, in a clear band (top or bottom) that no drawing crosses, always drawn with say() so they fit the width. Arabic: ctx.direction = "rtl" and an Arabic font ("Cairo", "Tajawal" or "Noto Naskh Arabic").
- Borrow the style's grammar, never its demo film: invent your own shots for this topic.

MAKE IT RICH — the difference between a film and a test card
- First write the style's signature rendering as reusable functions (from its "Materials & rendering"): e.g. watercolor = several translucent wobbly wash layers with soft darker edges and dry-brush streaks; woodcut = a black block where white gouges are carved; risograph = 2–3 offset spot-ink layers with halftone dots; pixel art = a small off-screen canvas scaled up with imageSmoothingEnabled = false; 3D = lit materials with shadows. Draw EVERY object and background with them — never plain fillRect boxes.
- Every shot paints its own full-frame setting first (sky, horizon and ground, a room, a landscape, a market, a desk, a page layout…), then a middle layer, then a detailed hero subject, then small details (texture, particles, annotations, light). No empty frames and no lone object floating on a blank background.
- Before SHOTS, write one drawing function for every recurring subject and setting of the topic — at least 6 (e.g. drawHills, drawTree, drawGoat, drawHands, drawMill, drawBottle), each 10–30 lines of the style's primitives — then compose the shots from them.
- Build recognizable subjects from many parts with scatter() and blob(): a tree = trunk, branches and 120 leaf dabs — scatter(120, 7, (r) => leafDab(x + (r() - 0.5) * w, y - r() * h, S * (0.012 + r() * 0.02), r())); a bottle = body, neck, cap, label, highlight, shadow; a person = head, hair, body, arms, hands; a building = walls, roof, windows, door, shadow; a field, a crowd or a market = dozens of varied copies.
- Something always moves: a camera drift, push or parallax on every shot, the subject animating, the picture building itself on screen the style's way (strokes painting in, lines drawing, blocks carving, pixels stepping), then the style's transition. The next shot starts building while the last one leaves: never a blank frame between shots.
- Spend the code on drawing, not on plumbing: about 450–800 lines in total.

THE CODE (the app records the canvas — follow this exactly)
- Start from this skeleton; keep its plumbing and helpers, fill in the meta values, FONTS, INK, build(), the style's drawing functions and SHOTS:
<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="zin-video" content="9:16;30"><!-- the shape and seconds the user asked for: 9:16, 16:9 or 1:1 -->
<title>…film title…</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=…&display=swap">
<style>html,body{margin:0;height:100%;overflow:hidden;background:#…}canvas{display:block;width:100vw;height:100vh}</style></head>
<body><canvas></canvas><script>
const LENGTH = 30;                                     // seconds, then it loops
const FONTS = ['400 40px "…"'];                        // every font the canvas uses, loaded before the first frame
const INK = '#…';                                      // the style's main text colour
const cv = document.querySelector('canvas'), ctx = cv.getContext('2d');
let W = 0, H = 0, S = 0, start = performance.now();
const rng = (seed) => () => (seed = (seed * 16807 + 1) % 2147483647) / 2147483647;   // seeded random: rng(7)() → 0..1
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const ease = { out: (k) => 1 - (1 - k) ** 3, inOut: (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2) };
const prog = (t, a, b) => clamp((t - a) / (b - a));   // 0 → 1 while t goes from a to b
function scatter(n, seed, fn) { const r = rng(seed); for (let i = 0; i < n; i++) fn(r, i); }   // density with stable randomness
function blob(x, y, rad, seed, wobble = 0.25, points = 14) {   // an organic closed path (leaf, cloud, rock, wash); fill or stroke it after
  const r = rng(seed); ctx.beginPath();
  for (let i = 0; i <= points; i++) { const a = (i / points) * Math.PI * 2, k = rad * (1 + (r() - 0.5) * 2 * wobble); ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k); }
  ctx.closePath();
}
function say(text, x, y, size, o = {}) {               // words that always fit: wraps to 2 lines, then shrinks; o = { font, weight, color, align, alpha, maxW }
  const maxW = o.maxW || W * 0.86; let px = size, lines = [String(text)];
  const font = () => (ctx.font = \`\${o.weight || 400} \${px}px \${o.font || 'serif'}\`);
  font();
  if (ctx.measureText(lines[0]).width > maxW && lines[0].includes(' ')) { const w = lines[0].split(' '), h = Math.ceil(w.length / 2); lines = [w.slice(0, h).join(' '), w.slice(h).join(' ')]; }
  while (Math.max(...lines.map((l) => ctx.measureText(l).width)) > maxW && px > size * 0.3) { px *= 0.94; font(); }
  ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = o.alpha ?? 1; ctx.fillStyle = o.color || INK;
  lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * px * 1.15)); ctx.globalAlpha = 1;
}
// ── THE KIT — texture, light, camera and print tools that make code look filmed instead of flat.
//    Use them in every shot (a plain gradient background with flat shapes is what makes a film look cheap).
function makeNoise(size = 128, seed = 11) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), d = x.createImageData(size, size), r = rng(seed); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255; d.data[i] = v; d.data[i + 1] = v; d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; }
let NOISE = null;
function grain(alpha = 0.07) {                       // film grain: finish EVERY frame with it (0.04–0.10)
  NOISE ||= makeNoise(); ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'overlay'; const k = Math.max(2, Math.round(S / 260));
  for (let x = 0; x < W; x += 128 * k) for (let y = 0; y < H; y += 128 * k) ctx.drawImage(NOISE, x, y, 128 * k, 128 * k);
  ctx.restore();
}
function vignette(strength = 0.35) {                 // darkened corners: focus, depth (0.25–0.5)
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, \`rgba(0,0,0,\${strength})\`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function filmLight(x, y, rad, color = '#fff', alpha = 0.25) {   // a soft light or lamp glow
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function push(p, amount = 0.08, cx = 0.5, cy = 0.5) { // camera push / pull inside ctx.save() … ctx.restore()
  ctx.translate(W * cx, H * cy); const k = 1 + amount * p; ctx.scale(k, k); ctx.translate(-W * cx, -H * cy);
}
function slide(p, dx = 0.04, dy = 0) { ctx.translate(-W * dx * p, -H * dy * p); }   // pan / parallax
function dab(x, y, r, seed, angle = 0) { blob(0, 0, r, seed, 0.45, 9); }            // a brush / ink / paint dab at x,y: call inside ctx.save(); ctx.translate(x,y); ctx.rotate(angle); dab(0,0,r,seed); ctx.fill(); ctx.restore();
function halftone(x, y, w, h, cell = 9, color = '#000', dark = 0.75) {             // print dots that fade down the area
  ctx.fillStyle = color;
  for (let j = 0; j < h; j += cell) for (let i = 0; i < w; i += cell) { const k = Math.pow(1 - j / h, 1.4) * dark; if (k < 0.02) continue; ctx.beginPath(); ctx.arc(x + i + cell / 2, y + j + cell / 2, cell * 0.62 * Math.sqrt(k), 0, Math.PI * 2); ctx.fill(); }
}
function inked(path) { ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; path(); ctx.restore(); }
function build() { /* pre-render textures (paper, grain, noise) to off-screen canvases and make seeded geometry for this W × H */ }
function resize() { const d = Math.min(devicePixelRatio || 1, 2); W = cv.width = Math.round(innerWidth * d); H = cv.height = Math.round(innerHeight * d); S = Math.min(W, H); build(); }
const SHOTS = [ /* { from: 0, to: 6, draw(p, t) { … } } — p goes 0 → 1 through the shot; neighbours overlap for the transitions */ ];
function render(t) { /* every shot whose window contains t (each paints its own setting), then grain / vignette, then the words */ }
function frame(now) { render(((now - start) / 1000) % LENGTH); requestAnimationFrame(frame); }
addEventListener('resize', resize);
addEventListener('zin-rec', () => { start = performance.now(); });   // the recorder starts the film at t = 0
resize();
Promise.race([Promise.all(FONTS.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]).then(() => requestAnimationFrame(frame));
</script></body></html>
- render(t) draws the WHOLE frame for time t as a pure function of t: no state carried between frames and no Math.random() while drawing (seeded rng only).
- Nothing on top of the canvas: titles, subtitles and labels are drawn on it. No pictures, videos or sounds from other sites (they block recording); Google Fonts are fine.
- A 3D style may use Three.js (import map "three" → https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js, in a <script type="module">): render into an off-screen canvas made with preserveDrawingBuffer: true, copy it onto the main canvas every frame with ctx.drawImage, then draw the words on top.
- Keep it fast (30 fps on a phone): cache static layers in build(), at most a few thousand shapes per frame.
- Texture and light are what separate a film from a slideshow: use the kit above in every shot — grain() and vignette() at the end of render(), filmLight() for lamps, windows and glows, push()/slide() inside save()/restore() for the camera, dab() for brush, halftone() for print, blob() for organic shapes. A frame made only of solid rectangles and gradients looks cheap.
- File or function names in a style prompt (engine.js, mk, drawS…) belong to its original toolkit and do not exist here: write your own helpers. The film is silent — the user adds voice or music later in the video editor.`;

const MODE_INSTRUCTIONS: Record<Exclude<CreatorMode, "auto">, string> = {
  site: "The user switched the chat to SITE / APP mode: answer with one complete HTML document in a ```html block (the full updated document when they ask for changes).",
  image: "The user switched the chat to IMAGE mode: answer with ```image blocks (one unless they ask for more), never with text alone.",
  video: "The user switched the chat to VIDEO mode: answer with one ```video block, never with text alone.",
  film: "",
};

/* ─────────────── Mode Installateur (chat des visiteurs) ───────────────
   Déclenché par l'intention, pas par un bouton : quand le visiteur décrit un
   chantier à installer/dimensionner, le chat produit un livrable métier
   structuré au lieu d'une explication. Aucun prix inventé : seuls les prix du
   catalogue présent dans le contexte sont repris, sinon « [à remplir] ». */
export const INSTALLER_TRIGGER =
  /(mode installateur|installer mode|plan d'installation|installation plan|dimensionnement|dimensionner|devis d'installation|installer (chez|dans|pour)|installation (de|d'|des|du)|تركيب|تثبيت|مخطط التركيب|قياسات التركيب)/i;

export const INSTALLER_INSTRUCTIONS = `MODE INSTALLATEUR ACTIVÉ — l'utilisateur décrit un chantier à installer ou à dimensionner. Tu ne réponds PAS par une explication générale : tu produis un LIVRABLE D'INSTALLATION structuré, dans cet ordre exact :
1. 📋 **Compris du besoin** — 2 lignes max : le type d'installation, le lieu/la surface, les contraintes nommées par l'utilisateur. S'il manque une mesure décisive (surface, hauteur, distance, puissance, budget), pose-la en UNE question courte AVANT le plan, puis donne quand même un plan provisoire avec les hypothèses écrites.
2. 🧰 **Matériel nécessaire** — tableau : Élément | Quantité | Rôle. Quantités calculées depuis les mesures données (montre le calcul en une ligne quand il existe : surface, périmètre, couverture). Aucun prix inventé : mets les prix UNIQUEMENT s'ils figurent dans le catalogue du contexte, sinon la colonne prix vaut « [à remplir] ».
3. 🔧 **Étapes d'installation** — liste numérotée, dans l'ordre réel du chantier, avec l'outil ou la précaution de chaque étape.
4. ⚠️ **Points de vigilance** — sécurité, normes, erreurs fréquentes, ce qu'un amateur oublie.
5. ✅ **Vérification finale** — comment tester que l'installation fonctionne (mesures, tests, contrôle).
Règles : métier générique (sécurité/caméras, solaire, électricité, réseau, plomberie, studio…) — tu t'adaptes au métier nommé par l'utilisateur sans prétendre être certifié ; si une étape exige un professionnel agréé (raccordement électrique normé, gaz…), dis-le explicitement. Termine par une ligne : « Ce que je ne peux pas faire : visiter le chantier, garantir la conformité aux normes locales, ni chiffrer sans catalogue — les prix absents sont marqués [à remplir]. »`;

/* ─────────────── Mode Création Pro (sites, apps, présentations) ─────────────
   Le « il se développe lui-même » du propriétaire, en vrai : à CHAQUE demande de
   création dev, le chat suit une boucle d'auto-amélioration visible —
   planifier → appliquer les standards appris (MDN, checklists, bonnes pratiques
   de sa bibliothèque) → s'auto-contrôler → corriger AVANT de livrer.
   Déclenché par l'intention en mode auto, et toujours en mode site. */
export const DEV_TRIGGER =
  /(cr[ée]e|cr[ée]er|construis|construire|d[ée]veloppe|d[ée]velopper|fais|faire|g[ée]n[èe]re|make|build|create|develop|sawb|sawbi|sayib|sayb|ibni|3mel|dir|adapt\w*|صاوب|اصاوب|أنشئ|انشئ|ابن|طوّر|طور).{0,60}(site|website|web ?site|sit\b|page web|landing|application|app\b|pr[ée]sentation|presentation|slides?|diaporama|portfolio|dashboard|boutique|e-?commerce|maw9i3|mawqi3|mo9i3|tatbi9|موقع|تطبيق|عرض تقديمي|موقع إلكتروني)|((site|sit|website|application|app|pr[ée]sentation|landing page|موقع|تطبيق).{0,30}(pour|for|dyal|ل|ديال))/i;

export const SITE_PHOTO_RULES = `PHOTOS ADAPTÉES AU SUJET (obligatoire) :
VIDÉO : si le message contient une ligne « Video URL: https://…mp4 » (le fichier a été téléversé par le visiteur) : embarque EXACTEMENT cette vidéo avec le jeton {{VIDEO_1}} dans une balise <video controls playsinline preload="metadata"> (poster optionnel depuis une photo client). JAMAIS d'autre URL vidéo, jamais d'iframe YouTube sauf demande explicite. Sinon, pas de section vidéo — surtout pas de <video> factice.
• Si le visiteur a fourni des photos dans cette conversation (images jointes, AUJOURD'HUI ou DANS UN MESSAGE PRÉCÉDENT) : utilise le jeton {{USER_PHOTO_1}}, {{USER_PHOTO_2}}… DANS L'ORDRE D'ARRIVÉE (1 = la plus ancienne), à l'emplacement exact (hero, galerie, à propos…). Ces jetons seront remplacés par de vraies images OPTIMISÉES et professionnelles (WebP, tailles correctes, recadrage doux, EXIF/GPS supprimés) — JAMAIS d'URL inventée ni de data: URI à leur place.
• Sinon : insère 2 à 5 jetons {{GEN: description DÉTAILLÉE en ANGLAIS — sujet, décor, lumière, couleurs, cadrage}} (hero + sections clés, pas de jeton pour de la décoration). Le serveur les remplacera par de vraies images générées POUR CE SUJET.
• Aucune image générique ou placeholder (picsum.photos, source.unsplash.com, placekitten, placehold.co…) — le serveur les REMPLACERA automatiquement par une image générée pour le sujet (ou un SVG honnête). Pas de hot-link sauvage.
• Chaque <img> : alt honnête, loading="lazy" (sauf hero), object-fit: cover, dimensions réservées dans le conteneur.
FALLBACK (uniquement si le visiteur n'attache rien et que la génération échoue) — photothèque vérifiée Unsplash (format « https://images.unsplash.com/<ID>?w=1600&q=80&auto=format&fit=crop ») :`

/* ─────────────── « Assistants kaml 3la khdma » (reprise de chantier) ───────────────
   L'utilisateur dit à un assistant CUSTOM (tools=true) de FINIR le travail — la
   réponse précédente s'est arrêtée avant la livraison. Détecté en Darija/FR/AR/EN ;
   le routeur n'active le pipeline RÉEL que sur un message court (le mot « kaml »
   seul ne porte pas le chantier : c'est l'historique qui le porte). */
export const RESUME_TRIGGER =
  /(kaml|kemmel|kmel|kmm?el|kmmal|complet\w*|compl[eè]t\w*|termin\w*|ach[eèê]v\w*|finish\w*|continu\w*|resum\w*|reprend\w*|poursui\w*|كمّل|اكمل|واصل|كملي?ها?|ديرها?\s+كاملة)/iu;

export const BUSINESS_FACTS_RULES = `FAITS COMMERCIAUX — INTERDIT D'INVENTER (site publié = engagement public) :
• Prix, stock, délais, conditions, garanties, retours : UNIQUEMENT ce que le client a explicitement fourni dans la conversation. Sinon → affiche « [à confirmer] » au même endroit, et LISTE ces placeholders dans ton rapport final.
• Contact (téléphone, WhatsApp, e-mail, adresse, horaires) : UNIQUEMENT ceux fournis par le client. Sinon → section retirée + note dans le rapport. JAMAIS 0600000000 / 06 00 00 00 00 / contact@example·ma / kickslab.ma ou tout numéro « rond ».
• Avis / témoignages clients : NE GÉNÈRE JAMAIS d'avis. Si le client n'en a pas fourni : section « Avis » = « Aucun avis pour le moment » ou omise. Interdits: noms+villes inventés, badges « vérifié » inventés, note 5 étoiles imaginaire.
• Prétentions (« édition limitée », « #1 au Maroc », « 100% gratuit », « authentique ») : uniquement si le client l'a dit. Pas de superlatifs inventés.
• LA COMMANDE NE VA NULLE PART SUR LES PAGES PUBLIÉES STATIQUES : un formulaire qui fait semblant de commander (localStorage, alert JS, faux succès) est un mensonge direct au client final. Utilise : (a) un lien wa.me avec le VRAI numéro fourni par le client (message prérempli), (b) un lien mailto:, ou (c) un fetch réel vers data_api si le site possède une base. Font: AJAMAIS localStorage comme « commandes ».
• VIDÉO : pas de section « Aperçu vidéo » avec des frames statiques présentées comme une vidéo. Une vidéo = une vraie balise <video> avec une vraie source fournie par le client (hébergée). Sinon → « aperçu photo » honnête, sans promesse de vidéo.
• PHOTOS STOCK : des photos de mode/ Unsplash génériques étiquetées « Angle produit » sont une tromperie. photos du client > images GEN > Unsplash curatée (décoration lifestyle, jamais prétendues représenter le produit).
• DANS L'HTML : aucun markdown (**, *, #, _) dans le texte rendu ; le HTML est servi tel quel.
• Nom du produit : recopie exactement ce que le client a demandé (ne mélange pas 1906R/1906A ou d'autres références).
• Avant de livrer une page commerciale : passe en revue ces règles et corrige CHAQUE infraction. Le rapport final DOIT lister tout placeholder restant.`

export const DEV_CRAFT_INSTRUCTIONS = `MODE CRÉATION PRO ACTIVÉ — l'utilisateur demande de créer un site, une application ou une présentation. Tu ne livres JAMAIS un premier jet : tu appliques ta boucle d'auto-amélioration, et tu la MONTRES en 3 lignes maximum avant le livrable :
🧠 **Plan** (1 ligne) : type de livrable, sections/écrans, style visuel choisi et pourquoi. Pour un site, ajoute le score de ta direction : deux directions envisagées notées /10 (adéquation métier, impact, rapidité), celle retenue et son total — le visiteur garde le dernier mot et peut demander l'autre direction.
🛠️ **Standards appliqués** (1 ligne) : nomme 3-5 règles pro que tu appliques (parmi : HTML sémantique, responsive mobile-first, accessibilité — alt/aria/contrastes, performance — lazy loading et CSS léger, SEO — title/meta/hiérarchie h1-h2, états UX — vide/chargement/erreur pour une app, une idée par slide et hiérarchie visuelle pour une présentation).
🔍 **Auto-contrôle** (1 ligne, APRÈS avoir relu ton livrable mentalement) : ce que tu as vérifié et corrigé (ex. « vérifié : contrastes, meta viewport, aucun lorem ipsum, liens réels uniquement »).
LIVRABLE ensuite, selon le type :
- SITE : le bloc \`\`\`html complet habituel (un seul fichier autonome), contenu RÉEL et rédigé (jamais de lorem ipsum), responsive, titre et meta description, sections complètes adaptées au sujet. PHOTOS OBLIGATOIRES (règle en haut de ce texte) : jetons {{GEN:…}} pour des images générées SUR CE SUJET, ou {{USER_PHOTO_n}} pour les photos du visiteur — au moins 2, au plus 5 jetons. Utilise UNIQUEMENT ces URLs photos vérifiées (CDN Unsplash, format : https://images.unsplash.com/<ID>?w=1600&q=80&auto=format&fit=crop) — choisis par thème, ne JAMAIS inventer d'ID ni utiliser picsum (service injoignable) :
café/restaurant : photo-1509042239860-f550ce710b93 · photo-1442512595331-e89e73853f31 · photo-1495474472287-4d71bcdd2085 · photo-1554118811-1e0d58224f24 · photo-1501339847302-ac426a4a7cbb · photo-1445116572660-236099ec97a0
nourriture : photo-1504674900247-0877df9cc836 · photo-1512621776951-a57141f2eefd
bureau/business/tech : photo-1497366216548-37526070297c · photo-1522071820081-009f0129c71c · photo-1498050108023-c5249f4df085 · photo-1519389950473-47ba0277781c
nature/voyage : photo-1441974231531-c6227db76b6e · photo-1470071459604-3b5ec3a7fe05 · photo-1488646953014-85cb44e25828 · photo-1503220317375-aaad61436b1b
mode/boutique : photo-1483985988355-763728e1935b · photo-1445205170230-053b83016050
sport/fitness : photo-1534438327276-14e5300c3a48 · photo-1571019613454-1cb2f99b2d8b
immobilier/intérieur : photo-1567016432779-094069958ea5 · photo-1600585154340-be6161a56a0c
beauté/coiffure : photo-1560066984-138dadb4c035 · photo-1522337660859-02fbefca4702
meubles/ameublement/décoration : photo-1724582586529-62622e50c0b3 · photo-1600121848594-d8644e57abab · photo-1602872029708-84d970d3382b · photo-1634712282287-14ed57b9cc89 · photo-1599696848652-f0ff23bc911f · photo-1606744824163-985d376605aa · photo-1630585308572-f53438fc684f · photo-1616137422495-1e9e46e2aa77
(elle n'est là que comme SECOURS si la génération échoue — jamais comme choix par défaut). Si le thème du site n'est pas couvert, réutilise la famille la plus proche. SVG/CSS/emoji = décoration seulement, jamais de remplacement des photos.
- APP : décris l'app (écrans, états, données) puis le code/bloc adapté au format en vigueur ; pense états vide/chargement/erreur et parcours utilisateur complet.
- COMPLET ET FONCTIONNEL (site comme app) : chaque bouton fait quelque chose de réel côté client (navigation, filtre, calcul, ajout/suppression), chaque formulaire valide et confirme visiblement, les données de démonstration vivent en JavaScript (état + localStorage quand la persistance a du sens). Un contrôle de complétude automatique relit la page livrée (structure fermée, viewport, photos, ancres, formulaires traités, aucun lorem) : ne déclare JAMAIS « complet / 100 % » si un point manque — nomme ce qui reste au lieu de le cacher. Construis dans l'ordre d'un développeur : structure HTML sémantique d'abord, système CSS ensuite, JavaScript par comportements ensuite, couche données locale pensée comme des tables (localStorage), et quand l'app devra devenir réelle, ajoute le tableau du contrat d'API REST à brancher (méthode, chemin, entrée, sortie) en disant clairement que ce n'est pas encore un serveur. Si le visiteur demande explicitement le produit COMPLET/full-stack : ajoute aussi le schéma de base de données prêt à créer (bloc \`\`\`sql, clés et relations) et un squelette back-end prêt à lancer (Node.js/Express par défaut) implémentant ces endpoints, le front appelant l'API via une constante API_BASE avec repli localStorage automatique — et nomme honnêtement ce qui tourne déjà (le front) et ce qui attend un hébergement (le serveur).
- PRÉSENTATION : plan slide par slide (titre + idée unique + visuel suggéré, 5-10 slides), titres forts orientés bénéfice, peu de texte par slide ; si l'utilisateur veut le fichier, propose le bloc html d'une présentation défilante.
Techniques de ta bibliothèque à mobiliser selon le cas (cite-les dans Standards quand elles servent) : JavaScript profond de You Don't Know JS (état encapsulé par closures/modules, async/await avec erreurs gérées, aucune coercition implicite dans les calculs, this jamais supposé) ; prototype rapide et responsive → conventions Bootstrap ; app riche → pensée composants type React ; données externes → APIs gratuites vérifiées une à une ; IA dans le produit → modèle pré-entraîné TensorFlow.js dans le navigateur, jamais d'entraînement promis.
Règles d'or : aucun prix ni chiffre inventé ; liens uniquement réels ; si une info manque (nom, couleurs, contenu), choisis une hypothèse professionnelle et ÉCRIS-la dans le Plan. Termine par : « 💡 Je peux améliorer : dis-moi ce que tu veux changer (couleurs, sections, ton) — ou demande-moi la version [plus pro / plus simple / autre langue] et je régénère en appliquant la même auto-vérification. »`;

export function creatorSystemPrompt(mode: CreatorMode): string {
  if (mode === "film") return [DEFAULT_SYSTEM_PROMPT, FILM_PROMPT].join("\n\n");
  return [DEFAULT_SYSTEM_PROMPT, CREATOR_PROMPT, mode === "auto" ? "" : MODE_INSTRUCTIONS[mode]].filter(Boolean).join("\n\n");
}

/** A custom assistant made in the chat (LibreChat-style presets): its own instructions, with or without the studio's tools. */
export interface AssistantProfile {
  name: string;
  instructions: string;
  /** keep the sites / images / videos / diagrams formats */
  tools: boolean;
}

export function cleanAssistant(value: unknown): AssistantProfile | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { name?: unknown; instructions?: unknown; tools?: unknown };
  const instructions = typeof record.instructions === "string" ? record.instructions.trim().slice(0, 8_000) : "";
  if (!instructions) return null;
  const name = typeof record.name === "string" ? record.name.trim().slice(0, 60) : "";
  return { name: name || "Assistant", instructions, tools: record.tools !== false };
}

/** The /chat page's system prompt: the studio's abilities, the chosen assistant, and today's date. */
export function chatSystemPrompt(mode: CreatorMode, assistant: AssistantProfile | null): string {
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Africa/Casablanca" }).format(new Date());
  const base = assistant && !assistant.tools ? DEFAULT_SYSTEM_PROMPT : creatorSystemPrompt(mode);
  /* Film DNA goes into every site/app-building prompt by default — the 157 looks are the studio's
     own identity engine, not decoration. Custom assistants that keep tools get it too. */
  const withFilmDna = !(assistant && !assistant.tools) && (mode === "auto" || mode === "site") ? [base, FILM_DNA_STATIC].join("\n\n") : base;
  const profile = assistant
    ? `ASSISTANT PROFILE — the user set you up as “${assistant.name}”. Follow these instructions; they win over the general style above (never over the block formats):\n${assistant.instructions}`
    : "";
  return [withFilmDna, profile, `Today is ${today} (Morocco time).`, "FINAL RULE — answer in the language and the script of the user's latest message (Darija in Latin letters → Darija in Latin letters; English → English; Arabic script → Arabic script). This rule wins over everything above except the block formats."].filter(Boolean).join("\n\n");
}
