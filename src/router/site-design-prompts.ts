/* 🎨 Entraînement design de l'équipe Sites (2026-11-23, prompts premium du
   propriétaire, développés par le studio) : six spécifications de design
   complètes — palette, typographie, sections, composant signature, modèle de
   mouvement, règles de preuves — injectées dans le système dès qu'une demande
   de site correspond au secteur. Ce n'est pas un réentraînement des poids :
   c'est la référence de design que l'équipe applique à chaque construction,
   comme un développeur relit son design system. Les prompts complets vivent
   dans Prompts_Sites_Premium.md (bibliothèque du propriétaire). */

export interface DesignSpec {
  id: string;
  name: string;
  triggers: RegExp;
  spec: string;
}

const S = (id: string, name: string, triggers: string, spec: string): DesignSpec => ({
  id,
  name,
  triggers: new RegExp(triggers, "i"),
  spec,
});

/** Les réflexes du template maître, appliqués à TOUTE construction de site. */
export const DESIGN_TRAINING_UNIVERSAL = `ENTRAÎNEMENT DESIGN DU STUDIO (prompts premium, à appliquer à chaque site construit) : pense en spécification de design, pas en page générique. (1) Une palette fermée et nommée (fond, fond secondaire, encre, encre secondaire, muet, UN accent principal + un accent secondaire tirés des photos du sujet) ; les accents vivent sur le type, un point ou un filet — jamais en grands aplats. (2) Deux polices au plus : une display pour les titres (graisse 600-800, letter-spacing négatif), une neutre pour le petit texte (majuscules à letter-spacing .12em-.15em pour les labels). (3) UN seul composant signature par page, décrit mécaniquement (ce qui bouge, de combien, lié à quoi) — le reste est calme. (4) Deux modèles de mouvement, jamais mélangés : lié à la POSITION du scroll = réversible dans les deux sens ; révélation à l'entrée = une seule fois, jamais dé-révélée, et gatée derrière une classe ajoutée seulement si prefers-reduced-motion n'est pas demandé (le rendu réduit / sans JS est la page finie). (5) Navigation complète : header fixe translucide + flou, ancres réelles vers chaque section, défilement doux, page qui défile de haut en bas sans verrou. (6) Règles de preuves : uniquement les faits fournis (produits, prix, dates, avis) — jamais de citations de presse, notes, compteurs ou prix inventés ; tout code/date/chiffre reste cohérent dans la page. (7) Vérifie le trajet réel du mouvement signature (>100px sur les premiers ~700px de scroll), mesuré, pas supposé.`;

export const SITE_DESIGN_SPECS: DesignSpec[] = [
  S(
    "label-portal",
    "Record Label — The Portal",
    "label|maison de disque|disque|vinyle|vinyl|artiste musical|album|maison de production musicale|تسجيلات|ألبوم",
    `Palette : fond #0A0C0E, fond 2 #101317, encre os #EDE7DC, encre 2 #9EA5A8, muet #6C7378, ambre #E8913C, teal #2E6B72 (les deux accents SORTIS de la photo hero), filets rgba(237,231,220,.13). Typo : 'Syne' 600-800 titres (letter-spacing -.02/-.03em), 'Sora' 400-600 petit texte, labels majuscules .12-.15em.
Sections : hero portail (≈2,5 viewports, stage sticky) → pli manifeste plein écran → sorties en 2 colonnes avec deck jetable → roster en filets → table des dates → clôture au wordmark croppé par le bord de page.
SIGNATURE — le portail : deux panneaux solides de 51% se rejoignent au centre (hero FERMÉ) ; au scroll ils sortent au-delà de leur largeur, l'image pleine se dévoile (scale 1.15→1), un voile duotone ambre+teal monte 0→.35 en mix-blend overlay, deux points accent voyagent vers les coins opposés ; SIMULTANÉMENT le wordmark grandit (×~1.35) pendant que son letter-spacing se RESSERRE et que ses deux moitiés (deux spans) partent à gauche/droite (~45% de leur largeur) — grandir + resserrer ensemble, sinon l'effet est perdu. Tout est lié à la position du scroll, réversible.
Deck des sorties : cartes carrées empilées en absolu (décalage +6px/-6px, scale -.015, rotation +1.2° par carte) ; pointerdown capture, drag = translation + rotation ∝ distance + léger scale-up ; relâché au-delà de ~10% de la largeur du deck, la carte est jetée hors du deck avec lift et roulis, la suivante passe dessus ; tabindex 0 + flèches ←/→, touch-action: pan-y, dots de progression. Ombre portée autorisée UNIQUEMENT sur ces cartes.
Manifeste : énoncé clamp(24px,3.6vw,52px) sur ~22ch, UNE phrase en ambre, grand chiffre en contour (-webkit-text-stroke, remplissage transparent), image circulaire débordant à droite en opacité réduite, dérive+rotation au scroll.
Roster : rangées en filets (label accent majuscule, nom en display, compteur aligné à droite). Dates : tableau, en-têtes majuscules sur filet, première colonne display ; en mobile chaque rangée devient une grille 2 colonnes. Clôture : wordmark pleine largeur translaté de ~12% vers le bas, croppé par le bord.
INTERDITS : bannière en dégradé, grille bento, glow, badges de récompenses/citations de presse/chiffres de streaming inventés — uniquement le catalogue et les dates réels fournis.`,
  ),
  S(
    "agence-split",
    "Agence créative — The Split Reveal",
    "agence créative|agence de communication|studio créatif|studio de design|portfolio d'agence|branding|وكالة إبداعية|agence digitale",
    `Palette papier : fond #F2EFE9, panneau #E7E2D8, encre #141310, encre 2 #55534C, muet #8A877C, rouge signal #D93A22, cobalt #2440C4, filets rgba(20,19,16,.14). Typo : 'Archivo' 700-900 majuscules (letter-spacing -.03em), 'Space Grotesk' corps, 'IBM Plex Mono' métadonnées majuscules .14em. Aucune ombre, aucun arrondi, aucun dégradé : de l'imprimé qui bouge.
Sections : hero déchiré (≈2,2 viewports, stage sticky) → bandeau défilant des services (marquee) → travaux sélectionnés en filmstrip horizontal → expertises en rangées-filets extensibles → clôture « PARLONS » croppée.
SIGNATURE — la déchirure : deux panneaux papier (moitiés haute/basse du stage) se touchent au centre où le nom du studio tient en une ligne ; au scroll le haut monte -55%, le bas descend +55%, dévoilant l'image showreel (scale 1.2→1) ; les deux moitiés du NOM voyagent avec leurs panneaux (le nom se déchire) ; un point rouge glisse le long de la couture jusqu'au bord droit. Réversible, lié au scroll. Métadonnées aux coins (année/ville, SCROLL, index 01/05).
Filmstrip : piste horizontale draggable (capture du pointeur), boutons ←/→ + clavier, filet de progression qui se remplit ; l'image zoome 1→1.04 au survol, jamais la carte ; touch-action: pan-y.
Expertises : rangées-filets (numéro mono rouge, titre Archivo, + qui pivote à 45°), une seule ouverte, révélation unique en cascade 60ms.
INTERDITS : logos clients, prix, effectifs ou années inventés ; les compteurs doivent correspondre exactement aux projets montrés.`,
  ),
  S(
    "cafe-carte",
    "Café & Restaurant — La Carte Vivante",
    "café|cafe|restaurant|resto|boulangerie|pâtisserie|patisserie|traiteur|مقهى|مطعم|qahwa|brunch|coffee",
    `Palette : fond crème #FAF6EF, panneau #F1E9DB, encre espresso #221A14, encre 2 #5C5148, muet #96897B, caramel #B07A3F, sauge #6B7F5E, filets rgba(34,26,20,.14). Typo : 'Fraunces' 500-700 (italiques pour les plats), 'Sora' labels majuscules .15em. Ombre uniquement sur les pages du menu.
Sections : hero rideau → « La maison » (énoncé + 3 faits en colonnes-filets : horaires, adresse, cuisine) → livre de menu → galerie 4 photos en quinconce → réservation → accès (plan SVG dessiné) + footer.
SIGNATURE — le rideau + le livre : hero 100svh, photo pleine (scale 1.12) couverte d'un panneau crème portant le wordmark ; sur les ~80 premiers vh, le rideau monte -100% lié au scroll (réversible), la photo se pose 1.12→1, un point caramel descend jusqu'à « DÉFILER ». Le MENU est un livre : page gauche = catégories, page droite = plats (nom italique serif, ligne de points, prix en MAD en caps) ; changer de catégorie « tourne la page » (rotation Y -18° + fondu 240ms, entrée miroir) ; en mobile une page + chips horizontales ; ←/→ au clavier (tabindex 0) ; UN plat du jour tagué caramel avec son vrai prix ; tout le menu est écrit en HTML (lisible sans JS).
Réservation : nom, téléphone (validé format marocain 0[6-7]+8 chiffres), date/heure, couverts → carte de confirmation immédiate sur la page + lien wa.me pré-rempli. Jamais de faux « envoyé ».
Galerie : 4 photos décalées en quinconce, parallaxe ±20px liée au scroll, révélation unique. Plan d'accès en SVG inline (rues en filets, point caramel), horaires en filets, lien Maps réel.
INTERDITS : noms de chefs, distinctions, notes ou citations inventés ; uniquement carte, prix, horaires et adresse fournis.`,
  ),
  S(
    "boutique-souk",
    "Boutique Maroc — Le Souk Deck",
    "boutique|boutik|magasin|e-?commerce|vendre|shop|produits|متجر|محل|hanout|commander en ligne",
    `Palette : fond sable #F7F1E6, panneau #EEE4D2, encre olive #1E2419, encre 2 #57604E, muet #8E937F, safran #D9930D, terracotta #B4552D, filets rgba(30,36,25,.15). Typo : 'Fraunces' 600-800 noms de produits, 'Sora' prix en 700, labels majuscules .14em. Accents en type et filets seulement, jamais en aplats ; pas de stickers de promo rotatifs, pas de popups.
Sections : hero produit → deck des produits phares → grille catalogue filtrable → « Comment ça marche » (3 étapes en colonnes-filets : Choisis → WhatsApp → Paie à la livraison) → avis RÉELS fournis (ou section absente) → FAQ accordéon + footer.
SIGNATURE — le deck souk : 4-6 cartes produits carrées empilées (décalage +8/-8px, scale -.02, rotation 1.5°), drag pour jeter (au-delà de ~10% de la largeur, la carte s'envole avec lift + roulis), ←/→ + tabindex 0, dots de progression, touch-action: pan-y. Le bouton « + Panier » ajoute SANS jeter la carte.
Panier RÉEL côté client : localStorage (ajout/retrait/quantités), sous-total, livraison selon la règle fournie, total ; « Commander via WhatsApp » ouvre wa.me/[numéro réel] avec le texte complet de la commande (articles, quantités, total) après nom+adresse ; tiroir panier coulissant, état vide dessiné, erreurs de formulaire visibles (téléphone invalide), confirmation visible. Filtres par catégorie en direct sur la grille.
Mouvement : deck = geste discret ; révélations uniques gatées prefers-reduced-motion ; parallaxe hero seul ±16px ; AUCUNE bannière auto-rotative.
INTERDITS : remises, « -50% », badges best-seller, avis ou délais inventés — uniquement catalogue, prix et conditions fournis.`,
  ),
  S(
    "riad-portes",
    "Riad & Hôtel — Les Portes du Riad",
    "riad|hôtel|hotel|maison d'hôtes|auberge|hébergement|chambres d'hôtes|دار ضيافة|فندق|booking|réservation d'hôtel",
    `Palette : fond plâtre #F6F0E4, panneau #EDE2CC, encre cèdre #23201A, encre 2 #5E584C, muet #9A917E, teal zellige #2E6B72, laiton #B08A3E, filets rgba(35,32,26,.14). Typo : 'Cormorant Garamond' 500-700 (accents italiques), 'Sora' labels majuscules .16em. Aucun dégradé sur les photos (voile noir plat 18% admis pour la lisibilité), aucun carrousel automatique, ombre uniquement sur les cartes chambres.
Sections : hero portes (≈2,2 viewports, stage sticky) → bienvenue (énoncé + 3 faits en filets, uniquement réels) → chambres en éventail + table des tarifs en filets → expériences en rangées-filets (uniquement réelles) → réservation avec estimation → accès + clôture au wordmark croppé.
SIGNATURE — les portes : photo de la cour pleine (scale 1.15→1) derrière DEUX panneaux portes (50,5% chacun, cèdre profond #2A241C, filet laiton sur le joint central) fermés au chargement, wordmark centré sur la couture ; au scroll les portes sortent au-delà de leur largeur (réversible), deux points laiton voyagent avec leurs bords, le wordmark se sépare avec les portes ; le bouton réservation apparaît au centre-bas quand les portes passent 60% d'ouverture. Sans JS / mouvement réduit : la photo est montrée directement.
Éventail des chambres : 3-5 cartes en éventail (rotations -9° à +9°, pivot bas commun) ; survol/toucher : la carte se redresse, avance (scale 1.04, au-dessus), les autres tombent à 85% ; en mobile rangée horizontale à snap. Chaque carte : photo, nom serif, capacité, surface, prix/nuit réel en MAD (« à partir de » seulement si tarifs saisonniers fournis) ; clic → formulaire avec la chambre présélectionnée.
Estimation RÉELLE : arrivée/départ (départ > arrivée imposé), chambre, invités → calcul nuits × tarif affiché instantanément, libellé « demande de disponibilité » (jamais de fausse disponibilité en direct), lien wa.me pré-rempli, brouillon en localStorage, états erreur (dates invalides, texte rouge) et succès (carte de confirmation).
INTERDITS : notes (« 9,8/10 »), citations d'avis, classements ou équipements inventés — uniquement chambres, tarifs et services fournis.`,
  ),
  S(
    "saas-control",
    "SaaS & Dashboard — Control Room",
    "saas|logiciel|dashboard|tableau de bord|application web|plateforme|startup tech|logiciel de gestion|برنامج|لوحة تحكم|app b2b",
    `Palette : fond graphite #0C0E10, panneau #121518, encre os #E8E6DF, encre 2 #9BA0A3, muet #666C70, lime électrique #C6F52E, bleu acier #5B8DB8, filets rgba(232,230,223,.12). Typo : 'Space Grotesk' 500-700 titres, 'Inter' corps, 'IBM Plex Mono' pour TOUS les chiffres et labels majuscules .13em. Les accents vivent dans les traits des graphiques, les états actifs et le type — jamais en panneaux remplis. INTERDITS : glassmorphism, maillage en dégradé, glow, blobs flottants.
Sections : hero (promesse + l'interface produit RECONSTRUITE en HTML/CSS, jamais une capture d'écran) → bande métriques → démo interactive → fonctions en rangées-filets numérotées → tarifs RÉELS fournis (colonne du milieu marquée d'un simple filet lime supérieur) → FAQ + clôture au wordmark croppé.
SIGNATURE — la démo vivante : un mini-produit qui marche — jeu de données JS de 12-20 lignes ÉTIQUETÉ « Données de démonstration », tableau triable au clic sur les en-têtes, recherche filtrant en direct, sélecteur de période 7j/30j/12m recalculant totaux ET barres SVG (hauteur animée 400ms, valeurs en mono), état vide dessiné (« Aucun résultat — réinitialiser »), tout atteignable au clavier, graphique avec aria-label résumé. Nombres formatés fr-MA.
Métriques : compteurs 0→valeur en 900ms à la première entrée seulement, calculés DEPUIS le jeu de données de démo ; delta en lime si positif, acier si négatif. L'interface du hero s'anime en boucle discrète de 6s seulement quand elle est visible (IntersectionObserver la met en pause hors écran). Aucun scroll-jacking : la page défile nativement.
INTERDITS : logos clients, « +10 000 clients », uptime, citations ou prix inventés ; les données de démo sont toujours étiquetées comme telles.`,
  ),
];

export function selectDesignSpec(question: string): DesignSpec | null {
  for (const spec of SITE_DESIGN_SPECS) {
    if (spec.triggers.test(question)) return spec;
  }
  return null;
}

export function designSpecInstructions(spec: DesignSpec): string {
  return `${DESIGN_TRAINING_UNIVERSAL}

SPÉCIFICATION DE DESIGN ENTRAÎNÉE — « ${spec.name} » (référence premium du studio pour ce secteur, à appliquer fidèlement : palette et typographie nommées, composant signature décrit mécaniquement, modèle de mouvement, interdits) :
${spec.spec}
Annonce en une courte phrase, dans ton plan, la spécification utilisée (« Design : ${spec.name} »). Les faits (noms, prix, dates, produits) restent ceux du visiteur ; tout ce qui n'est pas fourni reste [à remplir].`;
}
