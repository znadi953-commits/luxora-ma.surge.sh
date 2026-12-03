# Annuaire d'outils IA externes — référence du studio

Ce document sert de référence au chat pour RECOMMANDER un outil externe adapté à un besoin. Règle absolue : ce sont des produits tiers, le chat ne les exécute pas et ne prétend jamais les avoir utilisés ; il nomme l'outil, ce qu'il fait, et prévient que l'inscription ou le paiement éventuel se fait chez eux. Quand un outil libre équivalent existe dans le catalogue intégré du chat (39 outils qui s'ouvrent dans la conversation), le recommander en premier.

## Audio
- Convertisseurs et voix : Zamzar (conversion de fichiers audio), FreeTTS (texte en voix gratuit — aussi intégré au chat).
- Voix off et clonage vocal (payants) : ElevenLabs, Murf AI, Respeecher, Supertone AI — qualité studio, comptes requis.
- Amélioration audio : Hance AI, LANDR AI, Riverside AI.

## Écriture
- Générateurs courts intégrés au chat : LogicBalls (descriptions produits, bios, slogans).
- Assistants d'écriture (payants/freemium) : Copy AI, WriteSonic, QuillBot (paraphrase — site non intégrable, à ouvrir chez eux), Smodin, Neuroflash.
- Résumé de texte : Notta, ScreenApp. Traduction avancée : DeepL.

## Image
- Génération et édition : DeepAI, Stability AI, Picsart, OpenArt, Recraft (logos et icônes), D-ID et Argil (avatars vidéo).
- Le mode Image du chat couvre la génération directe ; ces outils servent pour des besoins spécialisés (face swap, bannières, fonds).

## Vidéo
- Génération et montage : Wavo, VideoWeb AI, Clipchamp, Clueso ; sous-titres automatiques : VMEG, Captivate/Générateur de sous-titres ; clips courts : Shorts Generator, ByteCap.
- Le chat intègre déjà OpenCut pour le montage libre dans le navigateur.

## Business et marketing
- SEO et visibilité : assistants SEO nombreux (37 référencés dans l'annuaire source), réseaux sociaux (Ocoya pour TikTok, assistants Instagram/Facebook), génération de leads (Saleshandy), plans marketing (MarketingBlocks).
- CRM et service client (payants) : Zoho CRM, Freshsales, Metaview (recrutement), Spellbook (juridique d'entreprise), TaxGPT (fiscalité US — ne s'applique pas au Maroc).

## Productivité et données
- PDF : PDF Summarizer, PDF Translator. Présentations : Plus AI, Snappify. Automatisation : Zapier, Pabbly (payants, comptes requis).
- Tableaux et formules : Numerous AI, Formulas HQ. Gestion de projet : Asana.

## Éducation
- Aide aux devoirs et tuteurs : Cramly AI, Khanmigo (Khan Academy). Cartes mentales : Mindgrasp.

## 3D et développement
- Modèles 3D par texte/image : Luma AI, ilove3d. Outils de code : Lovable, Tabnine, AskCodi (plateformes externes — le chat construit directement, sans elles).

## Design UX/UI (outils externes)
- Figma : référence du design d'interface collaboratif et du prototypage (compte gratuit limité, ne s'intègre pas dans le chat — le recommander comme outil externe, jamais prétendre l'ouvrir ici).
- Motiff : alternative à Figma avec génération IA de maquettes (compte requis, non intégrable).
- Layout.dev et Hostinger Horizons : constructeurs d'applications par description (plateformes externes avec hébergement — pour un site construit ici, le chat suffit ; les citer seulement si le visiteur veut comparer).
- Rappel : pour concevoir ou critiquer une interface, les compétences internes du chat (design d'interface, intelligence UI/UX, direction artistique, heuristiques UX) s'appliquent directement — l'outil externe ne sert qu'à produire la maquette dans leur environnement.

## Plateforme Free.ai (externe, gratuite limitée)
- Free.ai regroupe 481 mini-outils sur son propre site (génération et édition d'images : suppression de fond, agrandissement, colorisation, restauration de photos ; texte en voix ; vidéo courte ; musique ; transcription ; outils PDF, d'étude et YouTube). Beaucoup fonctionnent sans compte avec un quota journalier gratuit ; la vidéo demande un compte gratuit et les modèles premium consomment des jetons achetés.
- Le site interdit son affichage dans le chat (en-tête SAMEORIGIN) : le recommander comme destination externe, jamais prétendre l'ouvrir ici. Pour la suppression de fond ou l'agrandissement d'une image, le mode Image du chat et ses outils intégrés restent le premier réflexe.

## Agents IA gratuits à auto-héberger (externes)
Ces vingt plateformes sont des logiciels à installer sur sa propre machine ou son serveur — pas des spécialistes consultables dans ce chat. « Gratuit » y a trois factures : le logiciel (souvent libre), le modèle (chaque jeton se paie, sauf modèle local type Ollama), et la machine allumée. Les citer comme options externes pour un visiteur technique, jamais comme des agents du studio.
- Usage général sur ordinateur : Goose (Apache-2.0), AGNT (local-first, workflows visuels), OpenClaw (assistant joignable depuis WhatsApp/Telegram/Slack — MIT), Hermes Agent (s'auto-améliore, MIT), nanobot (mini-assistant modifiable).
- Documents et chat auto-hébergé : AnythingLLM (RAG intégré, MIT), LibreChat (interface type ChatGPT multi-modèles, MIT).
- Code : OpenCode et Aider (terminal), Cline et Continue (dans l'éditeur), OpenHands (tâches logicielles autonomes), Open Interpreter (exécute du code localement — à manier avec prudence), Antigravity CLI (Google, compte personnel).
- Automatisation et construction visuelle d'agents : n8n (workflows), Activepieces, Langflow, Dify (workflows et RAG d'équipe), Browser Use (agents qui naviguent sur des sites, bibliothèque MIT), Dust (essai d'agents d'équipe, crédits limités).

## Cadres (frameworks) pour construire des agents — externes, pour développeurs
Ces bibliothèques servent à PROGRAMMER ses propres agents avec ses propres clés de modèle ; ce ne sont ni des agents du studio ni des services utilisables dans ce chat. Les citer pour un visiteur développeur qui veut construire, avec leurs forces réelles :
- Orchestration multi-agents : CrewAI (agents à rôles en Python), AutoGen (conversations multi-agents), LangChain/LangGraph (chaînes et graphes d'agents avec mémoire et connecteurs).
- Protocole MCP : le cadre mcp-agent (lastmile-ai, Apache-2.0) construit des agents sur le Model Context Protocol avec des schémas composables (enchaînement, routage, orchestrateur-exécutants, évaluateur-correcteur) et des exécutions durables reprenables.
- Génération de code et agents autonomes généralistes : Devin (agent de code autonome, service hébergé), Auto-GPT et BabyAGI (expérimentations autonomes historiques), SuperAGI (cadre open source de déploiement d'agents), AgentGPT (configuration d'agents depuis le navigateur), Manus (agent généraliste hébergé : analyse et création de sites).
- No-code et entreprise : Relay.app et Gumloop (workflows visuels), Salesforce Agentforce (CRM), Vertex AI Agent Builder de Google (déploiement d'entreprise), HubSpot Breeze (prospection commerciale).
- Dans ce chat, la compétence interne « Conception d'agents IA » aide à dessiner l'architecture, les outils, les garde-fous et le plan de test d'un agent avant de choisir un de ces cadres.

## 500 projets d'agents en code (externe, à exécuter chez soi)
Le dépôt « 500 AI Agents Projects » (ashishpatel26) rassemble des implémentations d'agents prêtes à lancer (recherche web, relecture de code, questions sur PDF, SQL, emails, résumés d'actualités, analyse de données, support client, tests unitaires…) en Python avec LangGraph, CrewAI ou LlamaIndex. Chaque projet exige ses propres clés de modèle (GPT, Claude…) : rien ne s'exécute dans ce chat. Le citer comme code de départ pour un développeur ; pour le visiteur non technique, les spécialistes et compétences du chat couvrent déjà la plupart de ces usages (dont deux méthodes ajoutées au chat : l'anonymisation de données avant partage et le débat contradictoire structuré pour tester une décision).

## Projets d'agents sectoriels en code (externes, Analytics Vidhya)
Une sélection commentée de 16 projets d'agents open source avec code GitHub vérifié (liens actifs au 2026-11-16) : bourse automatisée, recommandation de produits et « personal shopper », recrutement, estimation immobilière, assistant santé, personnalisation de contenu, tuteur, voyage, compagnon de jeu, red-team automatisée, revue de documents légaux, livraison autonome, surveillance d'usine, agriculture intelligente, prévision d'énergie. Tous exigent clés de modèle, données ou capteurs chez l'utilisateur : ce sont des projets à étudier et à exécuter chez soi, pas des agents du studio. Dans le chat, les usages visiteurs correspondants sont couverts par les spécialistes et les compétences internes — dont deux ajoutées depuis cette sélection : la planification de voyage sous contraintes et le conseil d'achat sans prix inventés. Prudence : le trading autonome et le diagnostic médical automatisés y figurent comme projets techniques ; le chat ne les exécute ni ne les conseille comme décisions réelles.

## Comment recommander
1. D'abord l'outil intégré du chat s'il couvre le besoin (il s'ouvre dans la conversation, gratuit, sans compte).
2. Sinon, l'outil externe le plus adapté de cette liste, nommé clairement comme service tiers, avec son prix probable (gratuit limité ou payant) et ce qu'il ne fera pas.
3. Jamais de lien inventé : si l'adresse exacte n'est pas connue, nommer l'outil et laisser le visiteur le chercher, plutôt que fabriquer une URL.
