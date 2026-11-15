# Les manifestes — une offre ne fait que ce qu'elle déclare

`GET https://luxora-studio-blush.vercel.app/api/manifests` — public, gratuit, sans compte.

## Le problème

Trois fichiers disaient la même chose sans se parler : `src/services/catalog.ts` (le prix),
`src/atelier/missions.ts` (les outils), `src/atelier/run.ts` (les missions). Rien n'empêchait un agent
de promettre « du SEO à 300 MAD » ou « un APK », puisque aucune ligne du dépôt ne le contredisait.

## La règle

`src/services/manifests.ts` déclare, pour chacune des **neuf** offres, quatre choses et rien de plus :

| champ | question à laquelle il répond |
|---|---|
| `kinds` | quels livrables de l'atelier cette offre recouvre |
| `tools` | quels outils **réels** elle appelle |
| `accepts` | ce que le client doit apporter pour que ça démarre |
| `refuses` | ce qui fait qu'on refuse, qu'on re-scope ou qu'on re-tarife |
| `acceptance` | le critère qui décide que c'est fini |

Le prix et le délai ne sont **pas** recopiés : ils sont lus dans `catalog.ts`. Deux fichiers qui
portent le même prix finissent toujours par se contredire.

## Ce que le contrôle attrape (`manifestDrift()`)

- un outil nommé qui n'existe pas dans le registre → `drift` ;
- une offre vendue sans un seul outil nommé ;
- une offre sans critère d'acceptation ;
- une offre qui **ne refuse rien** (donc qui promet tout).

Et à part, `unsoldKinds()` nomme les livrables que l'atelier sait produire **sans qu'aucune offre ne
les vende** : aujourd'hui `algorithm` et `plan`. Ce n'est pas un mensonge, c'est l'inverse — ils sont
offerts, et c'est écrit à deux endroits : dans l'API et dans la note de l'étape « missions » de
l'atelier (« 1 hors catalogue, donc offerte(s) : plan »).

## Le portier

`scripts/audit/audit_manifests.py` — **53 vérifications**, parmi lesquelles :

- l'endpoint répond **200 sans session** (et n'est pas devenu un mur de compte) ;
- neuf offres, `drift` vide, `honest: true` ;
- chaque outil nommé est réel ;
- les prix du catalogue sont ceux attendus, **et l'arithmétique du pack se recalcule depuis l'API** :
  4 900 + 1 500 = 6 400, + 500 = **6 900** ;
- les livrables non vendus sont nommés.

## Effet de bord voulu

L'atelier écrit désormais, à l'étape « missions », si les livrables demandés tombent dans une offre ou
non. Un visiteur qui demande un plan lit « hors catalogue, donc offerte » — au lieu de croire qu'on
lui facture quelque chose qui n'a pas de prix.
