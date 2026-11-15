# Orchestration : ce que l'article apporte, et ce que ça change sur le site

Source lue : *What Is Agent Orchestration? Why It's the Biggest Unsolved Problem in the AI Stack*
(MindStudio). Résumé utile en une phrase : **le problème n'est pas le modèle, c'est tout ce qu'il y a
autour** — ordonnancer, survivre aux pannes, superviser, et surtout *savoir ce que ça coûte avant de
lancer*.

Ce document ne recopie pas l'article : il prend ses quatre trous, les compare au code du dépôt, et
dit quoi construire — avec le prix en MAD quand il y en a un.

---

## 1. Les quatre trous, et où on en est

| trou (article) | ce qu'il demande | où on en est dans le dépôt | état |
|---|---|---|---|
| **Scheduling** | déclencheurs conditionnels, exécution par événement, idempotence, backpressure | `src/atelier/run.ts` (les 7 étapes s'enchaînent), `src/app/api/atelier/route.ts` (une requête = une course). Pas de cron, pas de file, pas de reprise | partiel |
| **Lifecycle** | checkpoint, pause humaine, versionnage, tâches longues | pause humaine : **livrée ce soir** (§3). Checkpoint : rien. Versionnage d'un run en vol : rien | partiel |
| **Supervision** | orchestrateur → sous-agents → vérificateur, escalade au lieu d'halluciner, piste d'audit, disjoncteur | `src/agent/team.ts` (les lentilles), `src/agent/critic.ts` (la critique), l'étape **Audit** de l'atelier (`design_review`, `verify`, `seo_audit`), disjoncteur : **livré ce soir** (§3) | bon |
| **FinOps** | attribution par agent, budget dur, prévision avant exécution, routage de modèles | `src/billing/charge.ts` (débit), `estimate()` dans `src/atelier/missions.ts` (prévision), plafond dur : **livré ce soir** (§3) | bon |

L'article dit aussi que **MCP règle la connexion aux outils, pas l'orchestration**. C'est exactement
notre situation : `src/agent/tools.ts` expose 107 outils très bien branchés, et c'est l'ordre, le
budget et la trace qui manquaient autour.

---

## 2. Les sept idées, classées par ce qu'elles rapportent

Chaque idée est rattachée à une des neuf offres — sinon c'est de la décoration.

### 1. Le reçu d'exécution (FinOps, côté client) — **livré ce soir** ✅
**Quoi** : chaque course de l'atelier imprime, mission par mission, l'outil appelé, les secondes
annoncées, les jetons pris, et le total. Le client garde ce reçu.
**Pourquoi ça vend** : c'est le seul argument que les studios ne peuvent pas copier vite. « Prix
affiché, pas de surprise » est déjà la promesse de `/services` ; le reçu la prouve ligne par ligne.
**Où** : `AtelierRun.missions[]` porte déjà `needs` et `costs` ; il manque `charged` et le rendu dans
`reports/`.
**Coût** : 0 modèle, une heure. **Offres servies** : les neuf, la preuve est commune.
**Livré** : `src/atelier/receipt.ts`, imprimé dans le rapport et rendu par `POST /api/atelier` sous
`receipt` — trois colonnes utiles (annoncé, facturé, état) et le débit réel de la course.

### 2. Le run reprenable (checkpoint + idempotence) — **livré ce soir** ✅
**Quoi** : une course est écrite en base à chaque étape ; si la fonction meurt (limite de temps
Vercel), un second appel reprend à l'étape suivante avec le même `id`, sans refacturer ce qui est déjà
livré.
**Pourquoi** : `maxDuration = 300` et `generate_video` seul demande 150 s. Une course de trois vidéos
meurt à coup sûr aujourd'hui, et le client a payé sans livrable.
**Où** : table `runs` (`src/agent/runs.ts` existe déjà), clé `run.id`, `chargeRequest` avec une note
qui contient l'id pour ne pas débiter deux fois.
**Coût** : ~1 jour, 0 modèle. **Offres servies** : vidéo, film, contenu.
**Livré** : table `atelier_courses` (`src/db/index.ts`), `src/atelier/checkpoint.ts`, `resumeFrom` +
`checkpoint` dans `src/atelier/run.ts`, et `resume` dans `POST /api/atelier`. Une mission que le
temps n'a pas laissée tourner reste `planifiee` — donc reprenable — au lieu d'être marquée « passée ».
Le vérificateur : `bash scripts/atelier_resume.sh` (12 vérifications, sans réseau ni base).

### 3. Le devis d'atelier avant l'accord (pause humaine) — **livré ce soir**
Voir §3. C'est le « human-in-the-loop pause » de l'article, réduit à ce qu'un studio de neuf offres
peut réellement tenir : une requête de confirmation, un plafond de minutes, un refus chiffré.

### 4. Les compétences vendues comme des compétences (« skills ») — **livré ce soir** ✅
**Quoi** : les neuf offres deviennent neuf **manifestes** — entrée, outils appelés, durée, prix,
critère d'acceptation, ce qui n'est pas inclus. L'atelier ne fait pas ce qu'un manifeste ne déclare
pas.
**Pourquoi** : c'est le seul moyen qu'un agent ne dérive pas vers « je peux aussi faire du SEO à
300 MAD ». Un manifeste est aussi une page de vente : la carte `/services` et la mission d'atelier
lisent le **même** fichier.
**Où** : `src/services/catalog.ts` (prix, jours) + `src/atelier/missions.ts` (outils) fusionnent dans
`src/services/manifests.ts`.
**Coût** : ~4 h, 0 modèle. **Offres servies** : les neuf.
**Livré** : `src/services/manifests.ts` (9 manifestes × 5 champs), `GET /api/manifests` (public),
`manifestDrift()` + `unsoldKinds()`, et `scripts/audit/audit_manifests.py` (53 vérifications).
Voir `docs/manifests.md`.

### 5. Le routage de modèles, mais seulement là où il rapporte
**Quoi** : l'article conseille d'envoyer les sous-tâches simples vers un petit modèle. Nous avons déjà
une chaîne gratuite (`src/router/`). La règle à écrire : **le travail de vérification ne se fait jamais
sur un modèle gratuit** — un vérificateur faible valide n'importe quoi.
**Coût** : 0 en planification, quelques jetons en audit. **Offres servies** : audit, contenu,
formation.

### 6. Les déclencheurs événementiels (scheduling) — **livré ce soir** ✅
**Quoi** : « quand le formulaire de devis arrive, lance la recherche ; quand l'audit est vert, ouvre
la facture ». Le webhook existe déjà pour le paiement.
**Pourquoi** : c'est littéralement l'offre **campagne e-mail** et **automatisation**, vendues au
catalogue, et aujourd'hui faites à la main.
**Risque** : un workflow événementiel sans file ni idempotence, c'est le « works until it doesn't » de
l'article. À faire **après** l'idée 2, jamais avant.
**Livré** (après l'idée 2, donc) : table `events`, `src/events/bus.ts` (idempotence par identifiant
déterministe, recul qui double, `dead` au troisième échec), `src/events/plan-quote.ts`, et le
déclencheur branché sur `POST /api/quote`. Rattrapage : `POST /api/events/run` sous `EVENTS_TOKEN`.
Voir `docs/evenements.md`.

### 7. La piste d'audit par livrable — **livré ce soir** ✅
**Quoi** : pour chaque livrable, qui l'a produit (outil + version du code), avec quelles entrées, et
quel contrôle il a passé. Visible sur `/atelier` et exportable en markdown.
**Pourquoi** : c'est ce qui permet de dire « ce défaut vient de là » au lieu de « on ne sait pas ».
**Coût** : ~3 h, 0 modèle. **Offres servies** : audit, site, contenu.
**Livré** : `src/atelier/trail.ts` (empreinte sha256 tronquée des entrées, version du code, sortie,
contrôles attachés), imprimé dans le rapport et renvoyé par l'API sous `run.trail`. Vérifié par
`bash scripts/atelier_resume.sh` — 24 contrôles hors ligne — et par le portier de l'atelier.

---

## 3. Ce qui a été livré ce soir (dans le dépôt, déployé)

Trois trous de l'article, fermés sans une ligne de modèle :

| quoi | fichier | comportement |
|---|---|---|
| **pause humaine** | `src/app/api/atelier/route.ts` | `execute: true` **sans** `confirm: true` → rend la prévision, ne débite rien : « ce brief lance 2 appels, 180 s, 1× image · 1× site » |
| **plafond dur** | même fichier | si la prévision dépasse les minutes acceptées → **422** chiffré, au lieu de dépasser en silence |
| **disjoncteur** | `src/atelier/run.ts` | deux outils qui échouent de suite → l'atelier arrête de déléguer, chaque mission sautée dit pourquoi, la ligne apparaît dans le rapport |

Ce sont les trois recommandations les moins chères de l'article, et les seules qu'un site avec
9 offres et un plan Hobby peut tenir aujourd'hui.

---

## 4. Ce que je ne construirais pas

- **Un framework multi-agents** (LangGraph, CrewAI…). L'article explique pourquoi : ce sont des
  bibliothèques, pas de l'infrastructure, et ils ne parlent pas entre eux. Nous avons déjà les
  lentilles (`team.ts`) et la critique (`critic.ts`) ; ajouter une dépendance de 40 Mo pour ça serait
  une dette.
- **Un ordonnanceur généraliste** avant d'avoir une file et l'idempotence. C'est le chemin direct vers
  « ça marche en démo, ça casse en production ».
- **Des agents qui se parlent sans trace.** Chaque appel doit laisser une ligne lisible par un humain,
  sinon l'étape Audit n'a rien à vérifier.

---

## 5. Ordre d'attaque

1. **Le reçu d'exécution** (idée 1) — 1 h, et c'est ce qui se vend.
2. **Le run reprenable** (idée 2) — le seul vrai risque de production aujourd'hui : une vidéo qui
   dépasse `maxDuration` fait payer sans livrer.
3. **Les manifestes** (idée 4) — 4 h, et ils verrouillent le discourt commercial.

Les idées 6 et 7 après. L'idée 5 seulement si le trafic le justifie.
