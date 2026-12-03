# Triage datasets HF (2026-11-19) — licence vérifiée via l'API HF
## 🟢 Utilisables (licence propre + bénéfice Luxora)
- `Angais/pixel-art-atlas-1.4m` — **CC0** · 1,41M sprites pixel-art : assets jeux/prototypes, zéro contrainte.
- `ccore/ThreeJS-3D-Scenes` (+v2) — **MIT** · scènes Three.js : matière directe pour /product-3d.
- `nvidia/USDCraft-10K` — **Apache-2.0** · scènes USD ; `nvidia/simready-assets` — **CC-BY** (attribution) : jumeaux/simulation.
- `LiquidAI/structured-extraction` — **Apache-2.0** · extraction structurée (factures/docs) : compagnon d'Indra OCR.
- `llamaindex/ParseBench-2` — **Apache-2.0** · benchmark d'évaluation OCR/parsing (éval uniquement).
- `google/multimodal-knowledge-agent` — **Apache-2.0** · exemples d'agent multimodal (référence).
## 🟠 À examiner avant tout usage
- `Vyber07/cyber-security` — Apache-2.0 mais **gated=auto** (accepter les conditions) ; vérifier provenance/qualité avant d'en faire des cas d'examen Cyber.
- `HubLabs/HubEgo-100K` — CC-BY mais gated ; robotique/LeRobot, hors périmètre actuel.
- Distillats de raisonnement (`AJ-Gonzalez/qwen4-max-reasoning-250x` licence "other", `MoreThought/Fable-5.1`) : traces générées par des modèles tiers — la licence affichée ne lave pas les ToS amont ; **pas d'entraînement commercial** sans avis.
## 🔴 Non / hors sujet
- `WNT3D/Ultimate-Offensive-Red-Team` : payloads offensifs — usage défensif d'évaluation uniquement, jamais d'entraînement génératif, jamais brut en production.
- `HuggingFaceFW/fineweb(-edu)`, `latam-gpt`, `Digitaluz` : pré-entraînement massif ou langues hors marché — aucun bénéfice à notre échelle.
- Rappel : stars/downloads = découverte, jamais validation (ClawHavoc, token 96).

## Lot 2 (2026-11-19)
### 🟢
- `codepawl/rocketbox-avatars-glb` + `rocketbox-motions-glb` — **MIT** · avatars 3D GLB + animations : direct /product-3d.
- `SWE-at-Scale/SWE-at-Scale` — **Apache-2.0** · tâches d'ingénierie logicielle : banque d'évaluation dev (éval, pas entraînement aveugle).
- `openai/gsm8k` — **MIT** · benchmark raisonnement math (éval).
- `hyperbots-inc/synthetic-stamped-documents` — **CC-BY** · documents synthétiques tamponnés : banc de test réaliste pour Indra OCR.
### 🟠
- `Idavidrein/gpqa` (CC-BY, gated) et `cais/hle` (MIT, gated) : examens durs de référence — accès à demander, usage = inspiration/mesure, questions protégées à ne pas recopier dans nos produits.
- `TabBioMed/TabBioMed` — licence "other", domaine médical réglementé : hors périmètre, avis requis.
- `bigcode/the-stack-v2` — gated, licences par fichier : n'utiliser qu'avec filtrage par licence.
- `armand0e/claude-fable-5-claude-code` — étiqueté MIT mais traces générées par Claude : provenance/ToS amont, pas d'entraînement commercial.
### 🔴
- Cyber offensif (`Voidreaper2026/cybersec-master-dataset` gated, `PentesterFlow/OffsecCyber`, `tandevllc/offsec_redteam_info` licence floue/gated) : évaluation défensive isolée uniquement, jamais d'entraînement génératif ni de contenu brut en production.
- `McAuley-Lab/Amazon-Reviews-2023` — **aucune licence affichée** : pas d'usage.
- `bones-studio/seed` — licence "other" + gated sans clarté : pas d'usage.

## Lot 3 (2026-11-19)
### 🟢
- `ccore/ThreeJS-3D-GLB-Assets` — **MIT** · 11,8k assets GLB : complète les scènes du lot 1 pour /product-3d.
- `codepawl/simready-glb`, `hugging-3d/google-scanned-objects` — **CC-BY** : objets 3D scannés (attribution).
- Famille `hyperbots-inc/synthetic-*` — **CC-BY** : invoice-extraction, enterprise-doc-extraction, **pii-redaction**, doc-classification, doc-splitting, handwritten-forms, bad-scans, stamped-documents. Suite synthétique complète = banc d'essai idéal pour Indra OCR + notre pipeline de redaction, sans aucune donnée réelle.
- `google/fleurs` — **CC-BY** · parole multilingue (dont variétés arabes) : évaluation vocale future.
### 🟠
- `bakrianoo/jabarti-llm-dataset` — **CC-BY-SA** : copyleft — tout dérivé hérite du Share-Alike ; ne pas mélanger au corpus propriétaire M2.
- `wikimedia/wikipedia` — CC-BY-SA/GFDL : même réserve Share-Alike pour l'entraînement ; OK pour référence/lecture.
- `google/asimov_agentic` (CC-BY, gated), `cais/hle-diamond` (MIT, gated) : accès à demander.
- `Tokenwave-AI/swe-cowork` — licence "other" : à clarifier.
### 🔴
- `datasocial/tiktok-5.6B-videos` — étiquette CC-BY-NC mais vidéos moissonnées de TikTok : droits des créateurs + ToS plateforme ; l'étiquette ne lave pas la source. Pas d'usage.
- Médical (`CT-RATE`, `HISTAI`) et véhicules autonomes NVIDIA : hors périmètre/risque, aucun usage actuel.

## Lot 4 (2026-11-19)
### 🟢
- `hyperbots-inc/synthetic-dense-documents` — **CC-BY** : complète la suite documentaire du lot 3.
- `codepawl/abo-glb` — **CC-BY** · objets produits 3D (catalogue type Amazon Berkeley) : /product-3d.
- `allenai/objaverse` — **ODC-BY** · très large bibliothèque d'objets 3D (attribution + licences par objet à respecter).
- `AmazonScience/massive` — **CC-BY** · intentions/slots en 51 langues (arabe standard, pas darija) : patrons de conception pour notre routeur d'intentions.
- `nvidia/Nemotron-PII` — **CC-BY** · PII synthétique EN : banc d'essai de redaction (complète hyperbots ; EN seulement).
### 🟠
- `nvidia/Open-SWE-Traces` — CC-BY mais traces d'agents : provenance des tâches à vérifier avant entraînement.
- `gaia-benchmark/GAIA` — gated, licence non affichée : référence d'évaluation agentique, accès/licence à clarifier.
- `mrmrx/CADS-dataset` — gated, licence "other" : à clarifier avant tout usage (potentiel dialectes arabes).
### 🔴
- `tucnguyen/ShareChat` — **aucune licence**, conversations moissonnées : pas d'usage (même famille que le piège TikTok/DODa).
- `Amod/mental_health_counseling_conversations` — santé mentale, gated manuel, licence floue : domaine réglementé, pas d'usage produit.
- `basis-ai/basis-conversations-1500` — gated manuel, conversations réelles multilingues : consentement non démontrable, pas d'usage.

## Lot 5 (2026-11-19)
### 🟢
- `hyperbots-inc/synthetic-doc-parsing` — **CC-BY** : 10e pièce de la suite documentaire.
- `codepawl/pixel-atlas-glb` — **CC0** ; `Sandflow/sand3d-cad` — **CC-BY** : 3D/CAD.
- `fka/prompts.chat` — **CC0** · bibliothèque de prompts : matière libre pour nos commandes `/`.
- `Anthropic/hh-rlhf` — **MIT** · préférences helpful/harmless : référence d'évaluation sécurité (éval).
- `harness-hub/safeagents-judge-bench`, `HuggingFaceSwarms/SmolTalkBench` — **Apache-2.0** : benches d'évaluation d'agents.
### 🟠
- `OpenAssistant/oasst1` — Apache-2.0, conversations crowdsourcées avec cadre de consentement : référence utile, pas de darija, qualité variable.
- `Open-Orca/OpenOrca` — étiquette MIT mais réponses générées par GPT-3.5/4 : provenance amont, pas d'entraînement commercial sans avis.
- `databricks/databricks-dolly-15k` — **CC-BY-SA 3.0** : Share-Alike, ne pas mélanger au corpus propriétaire.
- `codeparrot/github-code-clean` — étiquette Apache mais code de dépôts tiers : licences par dépôt d'origine.
### 🔴
- `lmsys/lmsys-chat-1m` — gated, **aucune licence affichée** : pas d'usage.
- `KeremTT/FABLE-5.2-MAX-DATABASE` — licence "other", distillat de modèle : pas d'usage commercial.
- `HuggingFaceTB/cosmopedia` — Apache mais texte synthétique de modèles (web_samples de Mixtral) : échelle et provenance sans bénéfice local.

## Lot 6 (2026-11-19)
### 🟢/🟠 utile
- `allenai/olmOCR-bench` — **ODC-BY** · benchmark OCR de référence : complète ParseBench pour mesurer Indra.
- `hao-li/AIDev` — **CC-BY** · traces de développement assisté : référence (éval/processus).
- `joyce8/EMBER2024` — **Apache-2.0** · corpus malware PE : **défensif uniquement** (détection), jamais de génération.
### 🔴 / hors périmètre
- `DRDELATV/woman-sexy` — contenu explicite, aucune licence : **rejet immédiat** (ni produit, ni entraînement, ni test).
- `derekurban2001/jarvis-voice-samples` — voix de personnage de fiction, aucune licence : droits de voix/personnalité, pas d'usage.
- `HuggingFaceTB/smoltalk`, `openai/gdpval` — aucune licence affichée dans la fiche API (gdpval : benchmark fermé d'OpenAI) : pas d'usage sans lecture de licence officielle.
- `MahmoodLab/hest` — **CC-BY-NC-SA**, médical : double blocage (NC + SA) et domaine réglementé.
- HISTAI (pathologie) : médical réglementé, hors périmètre.
- Corpora pré-entraînement (BellaTurca, Emilia, FineWeb-HQ, dolma3, ClimbMix, smollm-corpus) : échelle/hors marché.

## Lot 7 (2026-11-19)
### 🟢/🟠 utile
- `nebius/SWE-rebench-V2` — **CC-BY** · benchmark SWE décontaminé : renforce SWE-at-Scale pour l'éval dev.
- `Qwen/DeepPlanning` — **Apache-2.0** · planification d'agents : référence pour notre Planner (éval/conception).
- `auren-research/cve-sft-v5` — **CC-BY** · SFT vulnérabilités CVE : **défensif** (revue de code), vérifier le contenu avant usage.
- `nvidia/Nemotron-Math-v2` — CC-BY **+ CC-BY-SA partiel** : filtrer les portions SA avant tout usage.
- `LocalLLaMA/typed-decisions` — **Apache-2.0** · benchmark de décisions typées.
### 🔴
- `pliny-the-prompter/g0dm0d3` — corpus de **jailbreaks** (AGPL) : jamais en produit ; tout au plus banc de test de notre immunité (#33), en isolation, sans recopier les payloads dans nos livrables.
- Distillats (`Manusagents/...Distillation...`, `Jackrong/GLM-5.1-Reasoning` étiqueté Apache, `ansulev/claude-mythos-distilled`, `ox-ox/mythos`) : sorties de modèles tiers — l'étiquette ne lave pas les ToS amont ; pas d'entraînement commercial.
- `aipracticecafe/curated-danbooru-2026` — source Danbooru (contenu adulte d'images) : rejet pour nos produits.
- `3dcodeverse/3dcodeverse-2m` — **CC-BY-NC-SA** : NC + SA, bloqué commercialement.
- `oi-uae/cyber-security` — licence "other" + gated : à clarifier ; suites turque/ukrainienne/indienne et santé mentale multimodale : hors marché ou réglementé.

## Lot 8 (2026-11-19)
### 🟢/🟠
- `LiquidAI/phone-assistant-tools` — **Apache-2.0** · appels d'outils d'assistant : patrons pour nos outils agent (même source fiable que structured-extraction).
- `NousResearch/Propaganda_Eval` — **MIT** · évaluation de propagande/manipulation : matière pour la compétence veille/esprit critique (éval).
- `collinear-ai/cwe-bench` — Apache-2.0 mais **gated=auto** : benchmark CWE défensif, accès à accepter.
### 🔴/hors périmètre
- `kotekjedi/stolen-thoughts` — CC-BY-NC + gated manuel, titre et provenance douteux : pas d'usage.
- `NousResearch/arete-data-pairs` — aucune licence affichée : pas d'usage tant que non clarifié.
- `allenai/XYBench-dataset` — **CC-BY-NC-SA** : bloqué (NC+SA).
- `vidai-labs/DAI-ASR-I18N` — fiche API en 401 (privé/gated strict).
- Émotions globales/EEG, ICU, robots, ASR russe/vietnamien, parlement turc, OCR sinhala : hors marché ou réglementé (EEG/émotions = signaux biométriques, ligne rouge permanente).

## Lot 9 (2026-11-19) — contient des doublons des lots 1-8 (google-scanned-objects, simready-glb, hyperbots)
### 🟢/🟠
- `azyg0s/pixelart-172k` — **MIT** : complète l'atlas pixel-art CC0 du lot 1.
- `cais/mmlu` — **MIT** (fiche) : benchmark académique de référence (éval ; certaines sources originelles ont leurs propres termes).
- `allenai/soda` — **CC-BY** : dialogues sociaux synthétiques (référence).
- `abisee/cnn_dailymail` — étiquette Apache ; l'usage historique du corpus CNN/DM est non-commercial : vérifier avant tout usage produit.
### 🔴
- `rickRossie/bluemoon_roleplay_chat_data_300k_messages` — roleplay adulte, aucune licence : rejet.
- `teknium/OpenHermes-2.5` — aucune licence affichée + sorties GPT agrégées : pas d'usage commercial.
- `HuggingFaceH4/ultrachat_200k` — étiquette MIT mais dialogues générés par ChatGPT : provenance ToS, pas d'entraînement commercial.
- `EleutherAI/pile` — licence "other", historique de contenus protégés (Books3) : pas d'usage.
- `tarteel-ai/tlog` — CC-BY mais gated, domaine religieux (récitation coranique) : sensibilité + voix, hors usage sans cadre dédié.
- Medical (medmcqa, VietMed), AudioSet (YouTube-derived), legal australien : hors marché ou sources dérivées à droits tiers.

## Lot 10 (2026-11-19)
### 🟢/🟠
- `gretelai/synthetic_text_to_sql` — **Apache-2.0** · text-to-SQL synthétique : utile pour des fonctions données du studio (avec revue humaine des requêtes générées).
- `livecodebench/code_generation_lite` — licence "cc" (à préciser, famille CC) : benchmark code anti-contamination, éval uniquement après lecture exacte.
- `nvidia/OpenMathInstruct-2` — **CC-BY** · problèmes générés/augmentés depuis GSM8K/MATH par Llama : vérifier la part des sources avant entraînement.
- `linxy/LaTeX_OCR` — **Apache-2.0** · OCR formules : niche documents scientifiques.
- `walledai/XSTest` — CC-BY (gated auto) · tests de sur-refus : complète nos benches sécurité (éval).
- `liamdugan/raid` — **MIT** · détection de texte IA : référence.
- `allenai/WildChat-1M` — ODC-BY mais conversations réelles d'utilisateurs ChatGPT (avec consentement du service, contenu parfois toxique) : recherche seulement, pas de produit sans filtrage lourd.
### 🔴
- `PatronusAI/financebench` — **CC-BY-NC** : benchmark finance fermé au commercial (éval interne de recherche uniquement, pas de produit).
- `Gourieff/ReActor` — faceswap (échange de visages) : **ligne rouge clonage visuel de personnes**, rejet produit quel que soit le MIT affiché.
- `hieunguyenminh/roleplay`, suites médicales (medical-o1), voix chantée/expressive de tiers : roleplay non encadré, médical réglementé, droits de voix.

## Lot 11 (2026-11-19) — nombreux doublons (DeepPlanning, ParseBench v1, HISTAI)
### 🟢/🟠
- `Shopify/product-catalogue` — **Apache-2.0** · catalogue produits : matière e-commerce (schémas, fiches) pour nos compétences commerce.
- `bshada/open-schematics` — **CC-BY** · schémas électroniques : compagnon ESP32/maker.
- `onyx-dot-app/EnterpriseRAG-Bench` — **MIT** · `google/deepsearchqa` — **Apache-2.0** · `agents-last-exam` — **CC-BY** : benches RAG/recherche/agents pour notre examen (éval).
- `garystafford/deepfake-audio-detection` — **CC-BY** : détection deepfake audio, défensif.
- `SWE-bench / SWE-bench_Lite` — licence non affichée dans la fiche API (le projet est historiquement MIT) : à confirmer sur le dépôt avant citation contractuelle ; éval seulement.
### 🔴
- `oyildirim/cyberstrike-sft-120k` — SFT offensif (malgré Apache) : défensif isolé ou rejet.
- `UCSC-VLAA/GPT-Image-Edit-1.5M` — licence "other", images éditées par GPT : provenance ToS.
- `tahamajs/consciousness-datasets` — "conscience" : métaphysique déjà refusée comme produit (tokens 85/102-104).
- `lylogummy/danbooru_wikis_2026` — source Danbooru : rejet.
- Santé (healthbench en preview, décathlon médical), deepfake/émotions vocales de tiers, trading BTC brut, robots : réglementé, droits tiers ou hors marché.

## Lots 12+ (2026-11-19) — politique : archivage sans tri détaillé
Conformément à la décision du lot 11, les listes suivantes sont archivées
en référence. Seuls les candidats clairement utiles sont nommés :
- `A10Networks/RedactionBench` et `ai4privacy/pii-masking-300k` : bancs de
  redaction PII — renforcent la bibliothèque OCR/nettoyage (licences à
  confirmer sur la fiche avant usage, vérification ponctuelle requise).
- `echonova-ai/arabic-dialect-asr-benchmark` : benchmark ASR dialectes
  arabes — le candidat le plus proche de la darija côté voix (à vérifier :
  variétés incluses et licence).
- `rogue-security/prompt-injections-benchmark` / `Cogensec/jailbreak-corpus` /
  `hackaprompt` / `Lakera/gandalf_ignore_instructions` : matière de test
  pour l'immunité #33, isolation uniquement.
Le reste des lots 12+ : doublons des lots 1-11, classiques NLP publics
(MMLU/IMDB/SQuAD déjà connus), corpora hors marché, ou contenus rejetés
par les lignes rouges (NSFW, sexting, visages, santé mentale, hadith/
religieux sans cadre, consciousness).
