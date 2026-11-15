# Les dépôts qu'on a sous la main — est-ce qu'ils servent, et où

Question posée : « est-ce que ces dépôts vont nous servir dans ce site, comme les outils déjà en
ligne ? » Réponse courte : **quatre oui, deux non** — et pas pour les mêmes raisons.

Ce tableau ne raconte pas d'histoires : chaque ligne a été vérifiée sur le disque (`LICENSE`,
`README`, taille) et recoupée avec le code du site (`grep` dans `src/`). La colonne **statut** utilise
le vocabulaire du radar de l'agent (`src/agent/repo-radar.ts`) : `have` = on a le code, `method` = on a
adopté la méthode sans le code, `added` = déjà en ligne, `no` = non.

## Le tableau

| dépôt | licence | ce que c'est | statut | où ça atterrit vraiment |
|---|---|---|---|---|
| **Leonxlnx/taste-skill** (4,7 Mo) | MIT | scripts de revue de goût (`lint.mjs`, `inspect.mjs`) : hiérarchie, focus, mouvement, anti-slop | **have** — outil de chantier | Les portes, pas une page. C'est lui qui a produit `lint 0/0` et `inspect 0 FAIL` sur les pages Zin. Coût : 0. |
| **pbakaus/impeccable** (104 Mo, dont `node_modules`) | Apache-2.0 | vocabulaire de design + `impeccable detect` (contraste, tailles, anti-patterns) | **method** — déjà crédité | `src/quality/design-review.ts` cite la méthode depuis longtemps. Je l'ai fait tourner sur `/guichet` : 2 anti-patterns (Inter, une longueur de ligne). Coût : 0. |
| **microsoft/playwright-cli** (492 Ko) | Apache-2.0 | piloter un navigateur en ligne de commande | **have** — outil de chantier | 4 fichiers de `src/` l'utilisent déjà. Mes 25 vérifications de clics sur `/guichet` sortent de là. Coût : 0. |
| **VoltAgent/awesome-design-md** (3,8 Mo) | MIT | des `DESIGN.md` distillés de vraies marques | **method** — déjà dans le radar | `repo-radar.ts:133` le cite, et l'idée du « fichier de vérité » est adoptée (Task 57). Rien à intégrer de plus. |
| **img2threejs** (7,2 Mo) | Apache-2.0 | refaire un objet photographié en modèle Three.js procédural | **no** pour l'instant | Il lui faut un **modèle de vision** : clé, facture à l'appel, fonction longue. Un fichier cité dans `src/` (référence de méthode), pas une route. |
| **roast-room** (7,8 Mo) | MIT | un conseil de conseillers IA qui débat une décision et rend un verdict noté | **no** pour l'instant | Même obstacle, en plus lourd : plusieurs modèles, un backend, un PDF. La *structure* (sièges, tours, verdict) est réutilisable ; le coût par session ne l'est pas. |

## Pourquoi « non » n'est pas un caprice

Le site tourne sur un plan **Hobby** (`GET /v9/projects/luxora-studio` → `plan: hobby`). Sur ce plan,
il n'y a pas de GPU, les fonctions sont bornées en taille et en durée, et **tout ce qui appelle un
modèle coûte de l'argent à chaque appel**. Or on vient de prouver, deux messages plus haut, que le
site sert déjà une synthèse vocale ElevenLabs **sans compte ni limite** :

```
GET /api/voice/say?text=ok  →  200 audio/mpeg, x-zin-voice-engine: eleven
```

Tant que cette porte reste ouverte, ajouter `img2threejs` ou `roast-room` comme outils publics, c'est
ajouter deux robinets sur une facture qui fuit déjà. L'ordre des travaux est donc : **fermer, puis
ouvrir**.

## Ce qui est réellement à portée, dans l'ordre

1. **Fermer** `/api/voice/say` (session requise, ou limite par adresse + jeton d'appareil) et passer
   les 39 autres préfixes de `PUBLIC_API` en revue. Rien à installer.
2. **Les trois outils de chantier** (taste-skill, impeccable, playwright-cli) : ils fonctionnent déjà,
   il suffit de les brancher dans `scripts/gates.py` pour que chaque page future passe les mêmes
   portes. C'est du temps, pas de l'argent.
3. **img2threejs en démonstration payante** : une seule page, une seule image, un quota par compte,
   branchée sur le routeur de modèles qui existe déjà (`src/router/`). Décision commerciale avant
   décision technique.
4. **roast-room en offre de conseil** : le format (sièges, tours, verdict noté) est joli et il est
   libre ; mais il faut décider d'un prix par session *avant* d'écrire la première ligne, sinon on
   offre encore un appel de modèle à Internet.

## Ce qu'il ne faut pas faire

Copier le code de `impeccable` (104 Mo) ou de `roast-room` dans le dépôt du site : ce sont des projets
entiers avec leurs dépendances. On prend la **méthode**, on réécrit les 200 lignes qui nous servent, et
on crédite — comme c'est déjà fait pour VoltAgent et pour impeccable.
