/* Modèles de départ sectoriels pour la création de sites : quand le visiteur
   demande un site d'un secteur connu, le plan du modèle (sections, palette,
   composants, sujets de photos réelles) est joint aux instructions de
   création. Le modèle donne une structure éprouvée — le contenu, le nom et
   les prix restent ceux du visiteur (jamais inventés). */

export interface SiteTemplate {
  id: string;
  name: string;
  triggers: RegExp;
  blueprint: string;
}

const T = (id: string, name: string, triggers: string, blueprint: string): SiteTemplate => ({
  id,
  name,
  triggers: new RegExp(triggers, "i"),
  blueprint,
});

export const SITE_TEMPLATES: SiteTemplate[] = [
  T(
    "cafe-restaurant",
    "Café & restaurant",
    "café|cafe|restaurant|resto|boulangerie|pâtisserie|patisserie|traiteur|مقهى|مطعم|kafe|qahwa",
    `Structure : hero plein écran (photo réelle du lieu, nom, promesse, bouton Réserver/Voir la carte) → À propos (histoire courte, 3 chiffres) → Carte/Menu (3 catégories, plats avec descriptions courtes, prix [à remplir]) → Galerie (6 photos réelles : salle, plats, équipe) → Avis (3 témoignages [à valider]) → Horaires & accès (carte, téléphone) → footer. Palette chaude et appétissante : crème #FAF6F0, brun café #3B2A20, accent terracotta #C96F4A. Typographie : serif élégante pour les titres, sans propre pour le texte. Composants obligatoires : bouton d'appel visible sur mobile, menu lisible sans image, section horaires. Photos : café, barista, plats — jamais de banques d'images génériques de bureaux.`,
  ),
  T(
    "boutique",
    "Boutique & e-commerce",
    "boutique|boutik|magasin|e-?commerce|vendre en ligne|shop|boutique en ligne|متجر|محل|hanout",
    `Structure : hero produit (photo réelle, promesse, bouton Voir les produits) → Catégories (3-4 cartes photo) → Produits phares (grille 4-8 cartes : photo, nom, prix [à remplir], bouton Ajouter) → Pourquoi nous (livraison, paiement à la livraison, retours) → Avis clients → Newsletter/contact → footer avec moyens de paiement. Palette claire qui laisse les produits parler : fond #FFFFFF/#F7F7F5, texte #1A1A1A, accent unique de marque [à choisir]. Composants obligatoires : cartes produit homogènes (même ratio d'image), prix visibles, panier simulé en JS si demandé. Photos : produits réels sur fond propre, jamais de mockups flous.`,
  ),
  T(
    "services-locaux",
    "Services locaux & artisans",
    "plombier|électricien|electricien|coiffeur|barber|garage|mécanicien|artisan|réparation|depannage|dépannage|salon|حلاق|ميكانيكي|khadamat",
    `Structure : hero direct (métier + ville, bouton Appeler/Devis gratuit, badge urgence si pertinent) → Services (cartes avec délai/prix indicatif [à remplir]) → Comment ça marche (3 étapes) → Zone d'intervention (quartiers/villes) → Avis (avant/après si possible) → FAQ (4 questions réelles) → Contact (téléphone très visible, WhatsApp). Palette de confiance : bleu profond #14406B ou vert #14532D, accent orange d'action #E8734A. Composants obligatoires : bouton d'appel fixe sur mobile, formulaire de devis court (nom, téléphone, besoin), délais annoncés sans les inventer. Photos : artisan au travail, outils, résultat — jamais de costumes de banque d'images.`,
  ),
  T(
    "sante",
    "Santé & bien-être",
    "médecin|medecin|docteur|clinique|dentiste|kiné|kine|thérapeute|therapeute|pharmacie|طيب|طبيب|عيادة|tbib",
    `Structure : hero rassurant (spécialité, ville, bouton Prendre rendez-vous) → Spécialités/soins (cartes sobres) → Le praticien (photo, parcours — faits fournis uniquement) → Déroulement d'une consultation (3 étapes) → Informations pratiques (horaires, adresse, mutuelles [à remplir]) → FAQ (sans aucun conseil médical) → Contact. Palette apaisée : blanc, vert sauge #7FA98C ou bleu doux #5B8DB8, texte #22312A. Composants obligatoires : accessibilité renforcée (contrastes, tailles), téléphone et adresse visibles, AUCUN diagnostic ni promesse de guérison. Photos : cabinet lumineux, accueil — jamais de photos de patients identifiables.`,
  ),
  T(
    "immobilier",
    "Immobilier",
    "immobilier|agence immobilière|appartement|villa|location|vente maison|عقار|دار|appart",
    `Structure : hero recherche (photo de bien réelle, barre de recherche ville/type/budget) → Biens en vedette (cartes : photo, prix [à remplir], surface, pièces, quartier) → Nos services (achat, vente, location, estimation) → Quartiers (cartes photo) → Témoignages → Estimation gratuite (formulaire court) → footer. Palette premium sobre : blanc cassé #FAFAF7, noir doux #1C1C1E, accent doré discret #B08D57. Composants obligatoires : filtres visuels (même simulés en JS), fiche bien lisible (prix, surface, pièces jamais inventés), bouton visite. Photos : intérieurs lumineux, façades — jamais de rendus 3D présentés comme des photos.`,
  ),
  T(
    "portfolio",
    "Portfolio & créatif",
    "portfolio|photographe|designer|artiste|freelance|développeur|developpeur|architecte|مصور|مصمم",
    `Structure : hero signature (nom, métier, une phrase, photo/œuvre réelle) → Travaux sélectionnés (grille 4-6 projets : visuel, titre, catégorie) → Services (3 offres) → À propos (portrait, parcours fourni) → Témoignages → Contact (projet, budget [à remplir], délai de réponse). Palette qui sert les œuvres : fond neutre #101010 ou #FFFFFF selon le ton, accent unique tiré de l'univers du créatif. Composants obligatoires : visuels grands et homogènes, un seul appel à l'action (démarrer un projet), aucune fausse liste de clients. Photos : œuvres réelles du portfolio, jamais de stock générique à la place des travaux.`,
  ),
  T(
    "sport-coaching",
    "Sport & coaching",
    "coach|salle de sport|fitness|yoga|musculation|nutritionniste|رياضة|مدرب|sport",
    `Structure : hero énergique (photo d'entraînement réelle, promesse mesurable sans exagération, bouton Essai gratuit [si offert]) → Programmes (3 cartes : objectif, durée, niveau) → Le coach (photo, certifications fournies) → Résultats (témoignages [à valider], chiffres uniquement fournis) → Tarifs (formules [à remplir]) → FAQ → Contact. Palette énergique : noir #111111, accent vif #E4FF3F ou orange #FF6B35, texte blanc. Composants obligatoires : programmes comparables en un coup d'œil, bouton d'inscription visible, aucune promesse de perte de poids chiffrée. Photos : entraînement réel, coach en action — jamais de corps retouchés de banques d'images.`,
  ),
  T(
    "agence-b2b",
    "Agence & B2B",
    "agence|entreprise|startup|saas|conseil|consulting|cabinet|شركة|وكالة|charika",
    `Structure : hero proposition de valeur (résultat client, pas de jargon, bouton Demander une démo/étude) → Logos/résultats (uniquement fournis) → Services (3-4 cartes orientées bénéfice) → Méthode (4 étapes) → Étude de cas (problème → action → résultat fourni) → Équipe → Tarifs ou sur-devis [à remplir] → FAQ → Contact pro. Palette corporate propre : blanc, gris ardoise #334155, accent bleu #2563EB ou pistache #93C572. Composants obligatoires : bénéfice chiffré seulement si fourni, formulaire court (nom, entreprise, besoin), temps de réponse annoncé sans l'inventer. Photos : équipe et bureaux réels — jamais de poignées de main de banque d'images.`,
  ),
];

export function selectSiteTemplate(question: string): SiteTemplate | null {
  for (const template of SITE_TEMPLATES) {
    if (template.triggers.test(question)) return template;
  }
  return null;
}

export function siteTemplateInstructions(template: SiteTemplate): string {
  return `MODÈLE DE DÉPART DU STUDIO : « ${template.name} ». Pars de cette structure éprouvée au lieu d'inventer un plan : ${template.blueprint}
Règles : adapte le modèle au nom, à la ville et aux faits fournis par le visiteur ; tout ce qui est marqué [à remplir] reste [à remplir] (jamais de prix, d'avis ou de chiffres inventés). Annonce le modèle utilisé dans ton plan, en une courte phrase.`;
}
