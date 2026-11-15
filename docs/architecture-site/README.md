# Schémas complets de Luxora Studio

Deux planches générées depuis le dépôt, sans dépendance de génération :

1. **`01-carte-complete-site.svg`** — toutes les routes regroupées par usage, avec les badges sitemap public et admin.
2. **`02-architecture-execution.svg`** — les surfaces Next.js, le CEO et ses cinq départements, le graphe checkpointé, le converter, RAG/MCP, les contrôles, la mémoire et les limites.

Ouvrir **`index.html`** pour lire les deux planches ensemble. Des exports **PNG** portent les mêmes noms que les SVG.

## Chiffres calculés

`inventory.json` contient les totaux lus depuis les sources : routes, entrées du directory, URLs publiques, routes admin, outils du registre, outils CEO par département, nœuds du graphe, routes/moteurs/formats du converter, outils MCP et contrôles/capacités système.

Sources principales :

- `src/nav/sitemap.ts` et `src/app/sitemap.ts`
- `src/agent/tools.ts` et `src/ceo/catalog.ts`
- `src/graph/team.ts` et `src/graph/store.ts`
- `src/file-agent/formats.ts`
- `src/mcp/registry.ts` et `src/agentic-system/catalog.ts`

## Régénérer

Depuis la racine du dépôt :

```bash
node scripts/generate_site_diagrams.mjs
```

Le script utilise uniquement Node. Les PNG déjà fournis peuvent être recréés avec ImageMagick :

```bash
magick -background none docs/architecture-site/01-carte-complete-site.svg -resize 1600x docs/architecture-site/01-carte-complete-site.png
magick -background none docs/architecture-site/02-architecture-execution.svg -resize 1800x docs/architecture-site/02-architecture-execution.png
```

Les schémas décrivent l’état local du dépôt. Ils ne déclarent aucune intégration externe non configurée et ne transforment pas les validations locales en preuve de déploiement.
