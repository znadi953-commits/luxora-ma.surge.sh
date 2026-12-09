import { CHAT_SKILLS, type ChatSkill } from "./chat-skills.generated";

/* Compétences internes du chat (standard « Agent Skills » : un nom, des
   déclencheurs, des instructions de méthode). Quand la demande du visiteur
   correspond à une compétence, ses instructions sont jointes au système et
   le modèle les suit pas à pas — c'est l'exécution réelle d'une compétence,
   pas une étiquette décorative. Une seule compétence par message (la plus
   pertinente), et l'avis affiché ne nomme que la compétence du chat. */

/* Compétence locale du studio (écrite pour ce chat, et pas une fiche générée) :
   « Maquette 3D Cutaway » — fabrique une maquette Three.js interactive mono-page,
   déclinée de la méthode observée sur un reel de godofprompt (« GPT-6.2 Astra », 2026-12),
   réécrite par le studio, adaptée Casablanca par défaut. Honnêteté intégrée :
   aucun prix/surface/avis inventé, faits manquants = [à remplir], rapport final
   « livré / supposé / à vérifier ». */
const LOCAL_SKILLS: ChatSkill[] = [
  {
    id: "cutaway-3d",
    label: "Maquette 3D interactive (Three.js)",
    kw: "cutaway cut-away three.js threejs cutaway threejs maquette 3d bloc 3d immeuble 3d scene 3d interactive 3d building 3d city block 3d interieur casablanca مجسم ثلاثي الابعاد مجسم تفاعلي حي تفاعلي",
    body: `Méthode « Maquette 3D Cutaway » (Three.js) — produire une maquette interactive d'un bloc/immeuble complète, prête à montrer à un promoteur ou constructeur.
Lieu par défaut : Casablanca (Boulevard d'Anfa / Casa-Port / درب السلطان) — remplaçable par n'importe quel [the place] que le visiteur nomme.
Règles dures : jamais de prix, surface, étage, commerce ou avis inventé ; fait manquant = [à remplir: …] ; tout ce qui vient d'une hypothèse = étiqueté « supposé » ; données de démonstration étiquetées « DÉMONSTRATION » ; ne rien envoyer à personne sans accord explicite.
Le livrable est UNE SEULE page HTML (un bloc \`\`\`html) : three.js depuis un CDN stable (cdnjs ou unpkg), zéro fichier image externe, fond nuit #0A0C14, bloc « flottant » en trois-quarts plongée, emprise 60 × 40 m, bâti R+3 à R+6, façade avant et côté droit découpés pour révéler UN niveau sous la rue.
QUALITÉ VISUELLE — la maquette doit être belle et crédible (c'est le cœur du reel) :
- Renderer : antialias ON, shadowMap PCFSoft, outputColorSpace SRGBColorSpace, toneMapping ACESFilmic, exposure 1.05–1.2, pixelRatio borné à 2, resize handler.
- Lumières : hémisphère (ciel bleu nuit / sol chaud faible), key directionnelle CHAUDE qui projette (mapSize 2048), fill froide subtile ; fenêtres = emissive chaud #ffca7a→#ffb45e (variantes allumage paresseux, quelques-unes éteintes) ; néons = emissive saturé + UnrealBloomPass CDN léger (strength ≤0.7, threshold ≥0.8) ou halo en sprite canvas (plus simple, 60 fps).
- Matériaux : MeshStandardMaterial PARTOUT sur le bâti (jamais MeshBasicMaterial) ; façades = CanvasTexture procédurale générée en code (bruit plâtre + bandes balcons/chaînage), repeat/anisotropy ; roughness 0.8–0.95, metalness 0–0.1. Zéro fichier image externe.
- Palette Casablanca crédible : whitewash #e8e0d0 / sable #cbb59a / terracotta #b0613a / ocre #c98a2e ; vert cèdre #1f4d3a (volets, portes de service) ; bleu portes #1b4f72 ; laiton #b08d3c ; trottoirs gris chaud #8f8a80 ; asphalt #2b2b30 avec marquages #d8d8d8.
- Silhouette : tours/cages d'escalier, antennes, parapets, lanternes murales, palmiers + figuiers (géométries low-poly ok), halls en marbre (emissive doux) — le bloc DOIT avoir un profil reconnaissable comme un quartier de Casa, pas une boîte grise.
- Nuit crédible : fog exponentiel #0A0C14 (0.006–0.009), dôme ciel en dégradé canvas, étoiles en Points, disque lune + halo, reflets humides faibles au sol (envMapIntensity modeste).
- Lisibilité : enseignes en police système bien espacée ; néons en capitales ; étiquettes d'étages = HTML overlay projetée par vector.project(camera) — jamais de sprites flous.
- Post : bloom SUBTIL seulement, ou vignette CSS en overlay (pointer-events none) ; jamais de « glow » plat WebGL-2005.
- 60 fps : InstancedMesh pour piétons/voitures, matériaux partagés, ombres ≤2048, dpr ≤2.
Appliquer ces réglages DÈS l'étape 2 (BLOC), pas en fin de pipeline.

Pipeline en 7 temps — du code à chaque temps, pas des promesses :
1 SCÉNARIO — fixer le lieu (défaut Casablanca) et ce qui doit être visible de l'extérieur ; web-search si disponible, sinon dire clairement ce qui est supposé ; si le lieu est ambigu, proposer 2 options et attendre l'accord.
2 BLOC — coquille : trottoirs, chaussée, immeubles, niveau sous-rue visible ; lumière chaude aux fenêtres ; skybox nuit ; montrer la page.
3 INSIDE — remplir : niveau sous-rue (station tram Casa-Port / parking / local commercial selon le cas : quai, escaliers, tourniquets, guichet, signalétique LISIBLE), RDC commerces aux enseignes néon dessinées en code (texte lisible), pièces éclairées à l'étage, lampadaires, arbres, arrêt de bus, passage piétons.
4 LIFE — ~80 piétons qui marchent (trottoirs, escaliers, quai), 12 voitures + 2 bus + grands-taxis jaunes avec feux rouges ; le tramway de Casablanca arrive toutes ~20 s, ouvre, repart ; néons vacillants ; 60 fps visés par instancing et réutilisation des géomatériaux ; DONNER les fps mesurés et l'astuce employée.
5 CAMERA — orbite au drag, molette pour zoomer jusqu'au piéton ; boutons Street / Station / Top view / Bloc entier (easing 2 s) ; interrupteur Day/Night (ciel, lumières, fenêtres) ; bouton Auto tour (4 vues en 30 s, prêt pour screen record).
6 REBUILD — pour un projet réel (annonce/plan collé) : vrais étages, vraies rues, vrais noms d'unités/commerces ; étiquette cliquable par étage (type / surface / prix si PUBLIÉ) ; clic = la caméra vole vers l'étage ; faits manquants = web-search ou « supposé » explicite.
7 OFFRE — package commercial : tableau de 15 à 20 cibles (constructeurs, promoteurs, groupes hôteliers autour du lieu choisi) — société, projet, qui gère le marketing, contact public (site/LinkedIn) ; un message court par cible, <90 mots : ligne 2 = leur projet, offre « maquette 3D visitable + vidéo 30 s », le PRIX de l'utilisateur (ex. 5000 $ — ou ce qu'il fixe) et une démo 15 min ; ne JAMAIS envoyer, ne JAMAIS inventer e-mail/téléphone — marquer [à trouver: …].
HYBRIDE GLB (quand le visiteur parle Blender / .glb / asset réel) : la maquette finale de Luxora est « Blender pour les assets + three.js pour la page ». Le HTML ne charge pas un binaire glTF dans un message : (a) le GLB vit dans « public/maquettes/casablanca.glb » du dépôt ; la page « /maquette » le charge si présent (sinon placebo étiqueté DÉMONSTRATION — jamais prétendre que c'est le vrai) ; (b) le chat garde le rôle de direction : écrire la page (GLTFLoader + OrbitControls, Street/Station/Top/Bloc, Day/Night, Auto tour 30 s, labels HTML overlay), avec le GLB en entrée. Export Blender requis de la part du visiteur : glTF 2.0 binaire, Y-up, Apply Transform, textures ≤4K JPEG, ≤150k triangles (Decimate si nécessaire), Draco optionnel, Web_PBR métallique-roughness.
Si la demande sort du 3D pur (ex. moodboard 2D, film), dire honnêtement que ce mode vise la maquette interactive et router vers le mode Image/Film du chat.
Rapport final : ce qui est livré par étape, ce qui est supposé, ce qui reste à vérifier — rien d'autre.`,
  },
];
const ALL_SKILLS = [...CHAT_SKILLS, ...LOCAL_SKILLS];

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function selectSkill(question: string): ChatSkill | null {
  const q = ` ${norm(question)} `;
  let best: ChatSkill | null = null;
  let bestScore = 0;
  const STOP = new Set(["mon", "ma", "mes", "ton", "ta", "le", "la", "les", "de", "du", "des", "un", "une", "et", "en", "au", "aux", "pour", "avec", "faire", "creer", "moi", "sur", "qui", "que", "dans"]);
  
for (const skill of ALL_SKILLS) {
    let score = 0;
    for (const phrase of new Set(norm(skill.kw).split(/\s+/))) {
      if (STOP.has(phrase)) continue;
      if (phrase.length >= 3 && q.includes(phrase)) score += phrase.includes(" ") ? 3 : phrase.length >= 9 ? 2 : 1;
    }
    // bonus si le nom même du fichier/métier est cité (pdf, excel, powerpoint…)
    if (q.includes(skill.id.replace(/-/g, " ")) || q.includes(` ${skill.id.split("-")[0]} `)) score += 2;
    if (score > bestScore) { bestScore = score; best = skill; }
  }
  return bestScore >= 2 ? best : null;
}

export function skillById(id: string): ChatSkill | null {
  return ALL_SKILLS.find((skill) => skill.id === id) ?? null;
}

export function skillInstructions(skill: ChatSkill): string {
  return `COMPÉTENCE INTERNE DU CHAT ACTIVÉE : « ${skill.label} ».
Applique la méthode ci-dessous à la demande du visiteur, pas à pas, dans sa langue. INTERDIT d'inventer pour le visiteur des expériences, tests, résultats, chiffres ou témoignages qu'il n'a pas fournis : quand un exemple exige un fait réel manquant, écris [à remplir: …] à la place, ou formule-le comme hypothèse à valider — jamais comme un fait accompli. Si une étape suppose un fichier, un script ou un outil que tu n'as pas dans cette conversation, dis-le honnêtement et livre tout ce qui peut l'être ici (contenu, code, plan, document prêt à utiliser) au lieu de prétendre l'avoir exécuté. Ne mentionne ni source ni provenance de cette méthode : c'est une compétence du chat.

--- DÉBUT DE LA MÉTHODE ---
${skill.body}
--- FIN DE LA MÉTHODE ---`;
}
