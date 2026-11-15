# Les déclencheurs — « un devis arrive » n'attend plus quelqu'un

## Le trou, et la seule version tenable sur un plan Hobby

L'article demande des déclencheurs conditionnels plutôt qu'un cron, de l'idempotence et de la
contre-pression. Vercel Hobby n'a **pas de cron**. Plutôt que d'installer un ordonnanceur factice, le
déclencheur part là où l'événement se produit : **le formulaire de devis**.

```
POST /api/quote  →  la demande est écrite  →  événement `quote.received:ZN-xxxx`
                →  le plan de l'atelier est préparé  →  la réponse au client part avec sa référence
```

Ce que le déclencheur produit : la **recherche déjà faite** quand quelqu'un ouvre la demande — sources
notées, idée retenue, missions et prix. Zéro modèle, zéro jeton, zéro outil lancé. Ce qui est gagné
est le temps humain, pas de la machine.

## Les trois garde-fous

| garde-fou | comment |
|---|---|
| **idempotence** | l'identifiant de l'événement est `quote.received:<référence>` ; la référence est unique → le même devis ne peut pas produire deux plans (`on conflict do nothing`) |
| **budget de temps dur** | 3,5 s dans le formulaire, 12 s dans le rattrapage. Au-delà, l'événement **reste dû** et se rejoue — il ne bloque jamais la réponse au client |
| **échec isolé** | un plan raté n'échoue pas le formulaire : le client a sa référence, et `plan.ready: false` dit pourquoi |

Et dans `src/events/bus.ts` : `attempts` et `available_at`, avec un recul qui **double** à chaque
essai. Au troisième échec l'événement devient `dead` — il **se lit**, il ne se rejoue plus. Un
événement mort est visible ; un événement qui boucle ne l'est pas.

## Le rattrapage (parce qu'il n'y a pas de cron)

```
POST /api/events/run     Authorization: Bearer $EVENTS_TOKEN
{"limit": 1}             → 3 événements au plus par appel
GET  /api/events/run     → combien sont dus, sans rien lancer
```

Protégé par `EVENTS_TOKEN` **ou** une session admin ; la route garde elle-même (le proxy ne peut pas,
un ordonnanceur n'a pas de cookie). Sans jeton configuré et sans admin, **401** — c'est vérifié par
le portier.

## Vérifié sur la production

Une vraie demande a été envoyée à `POST /api/quote` :

```
ref       : ZN-G4SC-OQZP
stored    : True
plan ready: True
idée      : France Info (offre globale) 49/100
sources   : 2
missions  : site→build_website
```

**Ce que ça montre, y compris ce qui ne va pas** : en 2,4 s la recherche était faite et une idée
retenue — mais à **49/100**, sur une source pauvre. Le plan est donc une *préparation pour l'humain
qui va répondre*, pas une réponse au client. C'est écrit ainsi dans la réponse de l'API : la clé
s'appelle `plan`, jamais `answer`.

⚠️ Cette demande de test (« Portier automatique ») est restée dans la base de production : la ligne
`ZN-G4SC-OQZP` est à supprimer à la main.

## Portier

`scripts/audit/audit_events.py` — **12 vérifications** : 401 sans jeton, 401 avec un faux jeton, mode
`dry` qui n'écrit rien et ne déclenche rien, offres inconnues et contacts invalides refusés, neuf
offres derrière le formulaire.
