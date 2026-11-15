# /atelier — le workflow en sept étapes

Un sujet entre, sept étapes sortent, et **aucune ne ment**. La page est publique ; le mode
« planifier » ne coûte rien, le mode « exécuter » se paie en jetons.

## Les sept étapes, et ce qui tourne derrière

| # | étape | ce qui tourne réellement | coût |
|---|---|---|---|
| 1 | **Recherche** | fil d'actualité Google (RSS) + API Wikipédia, sans clé ; `study_vault` et `brain_search` en mode exécuter | 0 |
| 2 | **Tri** | quatre termes pondérés, note sur 100 affichée avec son détail | 0 |
| 3 | **Choix** | la meilleure note gagne, avec l'angle du premier livrable demandé | 0 |
| 4 | **Missions** | une mission par livrable ; chaque mission nomme un outil de `src/agent/tools.ts`, sa durée et son prix | 0 |
| 5 | **Production** | les outils réels : `generate_image`, `generate_video`, `build_website`, `make_film`, `scaffold`, `run_code` | jetons |
| 6 | **Audit** | `design_review`, `verify`, `seo_audit` sur ce qui a été produit | jetons |
| 7 | **Paquet** | rapport markdown, liens, échecs nommés | 0 |

## Le tri, en clair (c'est de l'arithmétique, pas un modèle)

```
terme       3,0  recouvrement sujet ↔ source (mots pleins, mots vides retirés)
profondeur  2,0  une source de 400 mots vaut mieux qu'une de 40
moteur      1,5  bibliothèque du compte 1,0 · notes apprises 0,95 · Wikipédia 0,7 · actualité 0,55
fraîcheur   1,0  l'actualité compte pour un sujet daté, pas pour un concept
             ────
note = round(raw / 7,5 × 100)

Veto : une source qui ne partage aucun mot avec le sujet est écartée, quelle que soit son origine.
```

Ce veto vient d'un vrai échec observé : une question sur les boulangeries de Casablanca ramenait la
page « Maroc » de Wikipédia (note 38) parce que l'encyclopédie répondait au mot « Casablanca ».
Le terme `terme` valait 0 — c'est donc lui qui a le droit de veto.

## Ce que l'atelier refuse de faire

1. **Inventer un outil.** La page importe `getTool()` et vérifie à l'affichage que chaque mission
   nomme un outil existant. Un outil fantôme ne compile pas.
2. **Produire un APK.** Un APK signé demande un JDK, le SDK Android et une clé : la mission construit
   le squelette Next + la coquille PWA, et une seconde mission *handoff* écrit ce qui reste.
3. **Faire semblant d'exécuter.** En mode plan, la production et l'audit sont marqués `saute` et le
   rapport le dit ; aucun livrable n'est annoncé.
4. **Lancer des outils payants pour un inconnu.** `POST /api/atelier` sans session et avec
   `execute: true` répond **401** — vérifié par le gate.

## Fichiers

| chemin | rôle |
|---|---|
| `src/atelier/types.ts` | les contrats (Brief, Mission, Stage, AtelierRun) et la liste des sept étapes |
| `src/atelier/score.ts` | le tri : `terms`, `overlap`, `scoreSource`, `rank`, `pickIdea` |
| `src/atelier/missions.ts` | une mission par livrable ; les *handoff* quand aucun outil n'existe |
| `src/atelier/run.ts` | le chef d'orchestre, avec trois ports injectés (`search`, `brain`, `call`) |
| `src/atelier/research.ts` | les deux sources publiques, et la requête nettoyée de ses mots vides |
| `src/atelier/copy.ts` | trois langues, exhaustif (`Record<Lang, …>`) |
| `src/atelier-ui/atelier-client.tsx` + `.css` | le formulaire, les sept étapes, le rapport (`zat-` uniquement) |
| `src/app/atelier/page.tsx` | la page serveur, qui imprime les sept étapes avant toute course |
| `src/app/api/atelier/route.ts` | plan gratuit (10/h/IP) · exécution avec compte et débit |
| `scripts/audit/audit_atelier.py` | 80 vérifications, branchées dans `scripts/gates.py` |

## Codes de retour de l'API

| requête | réponse |
|---|---|
| `POST /api/atelier {topic, kinds}` | 200 · `{ mode: "plan", run, estimate }` — aucune facture |
| `… {execute: true}` sans session | 401 · « connectez-vous d'abord » |
| `… {execute: true}` avec session | 200 · débit des jetons des outils, puis `{ mode: "execute", run }` |
| plus de 10 plans dans l'heure | 429 |
| `topic` de moins de 3 caractères | 400 |

## Vérifié

```
python3 scripts/audit/audit_guichet.py http://localhost:3000    # 72 ok · 0 failed
python3 scripts/audit/audit_atelier.py http://localhost:3000    # 80 ok · 0 failed
npx tsc --noEmit                                                # 0 erreur
```

Passage navigateur (Playwright) : formulaire, 8 puces de livrable, plan réel en ~9 s (10 sources
lues, meilleure note 58/100, 3 missions, estimation 180 s · 1× image · 1× site), l'exécution refuse
sans compte en le disant, 0 débordement à 390 px.

**`next build` n'a pas tourné ici** : 2 Go de RAM dans le bac à sable, Turbopack se fait tuer. À
lancer en CI.

## La course reprenable (2026-11-02)

`maxDuration = 300`, et une vidéo seule demande 150 s : une course vidéo + site était tuée au milieu,
le compte débité, et le client repartait avec un livrable sur trois.

Désormais :

- **chaque mission décidée est écrite** dans `atelier_courses` (`src/atelier/checkpoint.ts`), via le
  rappel `checkpoint` de `runAtelier` ;
- une mission que la deadline n'a pas laissée tourner **reste `planifiee`** avec la mention
  « reportée : temps restant insuffisant — la course est reprenable telle quelle » ;
- `POST /api/atelier` accepte **`resume: "<id>"`** : la course est relue sur disque (propriétaire
  vérifié), la recherche **n'est pas refaite**, seules les missions en attente repartent, et **seules
  celles-là sont facturées** ;
- une course terminée renvoie `finished: true` sans rien relancer ni débiter ;
- sans `DATABASE_URL`, rien n'est stocké — et le rapport ne prétend pas le contraire.

Vérification hors ligne : `bash scripts/atelier_resume.sh` (compile l'atelier en CommonJS, coupe une
course après la première mission, la reprend, et vérifie qu'aucune mission livrée n'est relancée).

## La piste (2026-11-02)

Après le reçu (ce que ça coûte) et le point de reprise (où ça s'arrête), la troisième trace :
**qui a produit quoi**. `src/atelier/trail.ts` écrit, par livrable, une ligne avec

- l'outil réel qui a été appelé ;
- une **empreinte sha256 tronquée** de ses entrées (12 caractères) — deux missions identiques ont la
  même empreinte, et le prompt n'est jamais recopié dans le rapport ;
- la **version du code** de la course quand Vercel la donne (`VERCEL_GIT_COMMIT_SHA`), et une phrase
  franche quand elle ne la donne pas ;
- ce qui est sorti : type, taille, URL ;
- **les contrôles attachés** (`design_review`, `verify`, `seo_audit`) avec leur verdict réel, ou la
  phrase « aucun — rien n'a été relu ».

La piste est dans `run.trail`, dans le rapport markdown, et vérifiée hors ligne par
`bash scripts/atelier_resume.sh` (24 contrôles, dont « le texte remis à l'agent ne prétend rien avoir
produit »).
