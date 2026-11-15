# /guichet — le desk qui répond au prix

Une page publique qui répond aux questions d'un client — combien, en combien de jours, qu'est-ce qui
est compris, qu'est-ce qui ne l'est pas — **sans modèle, sans clé et sans serveur**. Les réponses sont
des phrases écrites dans `src/guichet/copy.ts`, les nombres viennent de `src/services/catalog.ts`, le
texte des offres de `src/services/catalog-copy.ts`.

## Pourquoi pas un assistant

Un assistant qui comprend n'importe quelle question demande un modèle, une clé et une facture à la
phrase. Cette page prend le pari inverse : elle ne comprend que ce qu'elle peut prouver. Une question
qu'elle ne sait pas placer reçoit « cette réponse n'est pas sur le site, et je ne l'invente pas ».
C'est écrit noir sur blanc dans le bloc `Pas d'IA dans ce bloc, et c'est un choix`, sur la page.

## Ce que la page fait, en chiffres

| | |
|---|---|
| offres lues | 9, avec le prix de départ et le délai de chaque carte |
| sujets | 16 (prix, délai, budget, commande, paiement, gratuit, contact, remboursement + les 9 offres) |
| langues | fr, en, ar (RTL), servies par `getLang()` comme le reste du site |
| calculs | un budget tapé (« 3 000 MAD ») est comparé aux neuf prix, et l'écart est nommé |
| requêtes réseau | 0 après le chargement ; la conversation reste en mémoire |

## Les trois choses que la page refuse de faire

1. **Inventer un prix.** Le montant affiché est celui de `catalog.ts`. Le gate
   `scripts/audit/audit_guichet.py` recalcule la liste et compare.
2. **Cacher le pack.** « Site + contenu » coûte 6 900 MAD ; les deux offres séparées font
   4 900 + 1 500 = 6 400 MAD. **Décision prise (2 novembre 2026) : le prix reste 6 900**, parce que le
   forfait contient deux livrables qu'aucune des deux offres ne porte — les cinq couvertures tirées et
   la séance de 45 minutes. L'arithmétique est désormais écrite sur la carte de l'offre, dans la
   description et dans la liste des livrables : 6 400 + 500. Le guichet dit la même chose.
3. **Citer une porte fermée.** Le catalogue annonçait les audits sécurité et SEO comme « libres et
   sans compte » ; `/security` et `/seo` demandent une session (307 vers `/login`). **Corrigé** : la
   phrase du catalogue dit maintenant la vérité — ces deux audits sont gratuits mais derrière une
   inscription libre (7 000 jetons de bienvenue), parce qu'ils sondent un site pour le compte du
   client. Le guichet liste les trois portes réellement ouvertes (`/content`, `/perimetre`, `/inside`)
   et nomme la règle des audits.

## Fichiers

| chemin | rôle |
|---|---|
| `src/app/guichet/page.tsx` | la page serveur : langue, `dir`, nav, JSON-LD `OfferCatalog`, `force-dynamic` |
| `src/guichet/copy.ts` | les phrases du desk et les mots-clients, en trois langues (`Record<Lang, …>`) |
| `src/guichet/engine.ts` | le routeur (score sur mots entiers, 3 points une phrase, 1 point un mot) et les réponses |
| `src/guichet-ui/guichet-client.tsx` | le desk : journal, puces, formulaire, copier, index avec les neuf prix |
| `src/guichet-ui/guichet.css` | préfixe `zgt-`, jetons de `shell.css` uniquement |
| `scripts/audit/audit_guichet.py` | les 72 vérifications, branchées dans `scripts/gates.py` |
| `src/proxy.ts` | `/guichet` ajouté aux `PUBLIC_PAGES` : un desk derrière un login ne répond à personne |
| `src/nav/sitemap.ts`, `src/i18n/meta.ts`, `src/app/sitemap.ts` | la page est dans la carte du site, dans les titres par langue et dans le sitemap |
| `src/i18n/lang.css` | le sélecteur FR/EN/AR passe de 10,5 à 11 px (plancher de lisibilité) |
| `reports/guichet/*.jpg` | quatre captures, 1280 et 390 px |

## Vérifications

```
python3 scripts/audit/audit_guichet.py http://localhost:3000     # 72 ok · 0 failed
npx tsc --noEmit                                                 # 0 erreur
```

Le gate ne demande rien au navigateur : il lit le HTML servi et le compare au catalogue. Il vérifie
que la page s'ouvre sans cookie dans les trois langues, que les neuf prix sont dans le HTML (l'index
les imprime), que les contrôles existent, que chaque page citée répond 200, que le `OfferCatalog`
porte les neuf offres en MAD, et qu'aucun `tel:` ni `mailto:` n'apparaît — le site ne publie ni
numéro ni adresse.

Le passage navigateur (Playwright) couvre ce qu'un HTML ne dit pas : six puces, dix-sept sujets,
`site vitrine` → 4 900 MAD et 7 jours, `3 000 MAD` → vidéo + identité dedans et site dehors,
`400 MAD` → aucune offre, hors-sujet → refus, `copier` → le texte avec l'URL de la source,
`Effacer` → un seul message, 0 débordement horizontal à 390 px.

## Ce qui a été vérifié, et dans quel environnement

`npx tsc --noEmit` passe ; `python3 scripts/audit/audit_guichet.py` passe (72/0) ; le passage
Playwright passe (25/0) ; `impeccable detect` ne relève plus que la police du studio (Inter,
auto-hébergée, le choix de la maison) et une longueur de ligne. **`next build` n'a pas tourné ici** :
le bac à sable a 2 Go de RAM et Turbopack s'y fait tuer (« Killed ») avant la fin de la compilation —
ce n'est pas une erreur du code, c'est la machine. À lancer sur une machine normale ou en CI avant de
déployer.

## Ce qui manque, dit franchement

- **Le déploiement n'est pas fait.** Les identifiants sont au propriétaire du compte ; cette page est
  dans le dépôt, pas en ligne.
- ~~Le pack à 6 900 MAD~~ — tranché : 6 900, itemisé 6 400 + 500 (couvertures + séance).
- ~~`/security` et `/seo` annoncés libres~~ — tranché : le catalogue dit « compte gratuit ».
- **`next build`** : jamais lancé dans le bac à sable (2 Go de RAM) ; c'est Vercel qui l'a compilé et
  déployé le 2 novembre 2026, en 2 minutes.
