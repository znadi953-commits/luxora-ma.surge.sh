> ⚠️ **2026-12-10 — refonte** : `/maquette` n'est plus un viewer GLB three.js procédural. Elle embarque maintenant la **vraie Casablanca** (OpenGeoWorld MIT, Esri/OSM) en iframe même-origine + HUD « Casablanca Open-World » (missions, fly-tos Street/Casa-Port/Top/Bloc, auto tour 30s, mode marche via `opengeoworld.goStep(3)`). Le placeholder procédural et le chargement `/maquettes/casablanca.glb` ont été retirés sur demande du propriétaire (« نبدل القديمة بهادي — نفس qualité و style »). Les specs Blender ci-dessous restent valables si un asset Blender dédié est voulu un jour ; la brique GLB n'est simplement plus implémentée dans la page.

# Maquette Casablanca — pipeline hybride Blender → GLB → three.js

Dernière mise à jour : 2026-12-09 (owner: znadi953). But : **réalité** dans la maquette /casablanca/3d-pas (« BLOCK » ديال chat) — asset Blender réel chargé côté web, pas de primitives procédurales « à peu près ».

## Architecture

```
Blender (ton poste) ── glTF 2.0 (.glb) ──► repo public/maquettes/casablanca.glb
                                                │
                                                ▼
                                   /maquette (page Next — three.js)
                                   · GLTFLoader si le fichier existe
                                   · sinon placeholder procédural étiqueté « DÉMONSTRATION »
                                   · contrôles: Street / Station / Top view / Bloc entier
                                   · Day/Night · Auto tour 30 s · drag/wheel · zoom piéton
                                   · attribution & honnêteté affichées
```

Le chat (`/chat` → mode Site/App, skill `cutaway-3d`) garde le rôle **direction** : écrire/afficher la page, choisir Day/Night, caméra, labels. Il ne charge pas un binaire glTF dans un message.

## Spécification d'export Blender → GLB

- **Format** : glTF 2.0 binaire (`.glb`), via File → Export → glTF 2.0 (.glb/.gltf).
- **Axes** : +Y up, appliquer les transforms (`Ctrl+A → All Transforms`) avant export.
- **Échelle** : 1 unité Blender = 1 mètre (emprise 60 × 40 m).
- **Triangles** : ≤ 150 000 (Modifier → Decimate si nécessaire). Le web doit rester fluide à 60 fps.
- **Textures** : ≤ 4K (JPEG) embarquées ; no external images ; normal maps baked (Bake → Normal depuis high-poly vers low-poly).
- **Matériaux** : Principled BSDF → glTF Web_PBR ( metallic-roughness ), `baseColorTexture`, `normalTexture`, `roughness/metallicRoughness` combinés ; émissif faible pour les fenêtres (mais c'est le runtime three.js qui intensifie la nuit — voir skill).
- **Pas de Keyframes nécessaires** pour le loader web ; l'animation « Life » (piétons/voitures/tram Casa) reste côté three.js procédural (InstancedMesh) sauf si tu veux animer dans Blender — alors exporter `animations: true` et basculer le viewer.
- **Draco** : optionnel (nécessite le decoder WASM côté viewer — actuellement NON branché dans `/maquette`). Exporte sans Draco par défaut.
- **Nom** : `casablanca.glb`, déposé dans `public/maquettes/`.

## Déploiement

1. `git add public/maquettes/casablanca.glb` — ⚠️ vérifie la taille : Vercel body/limits, garder < 25 Mo (l'idéal < 8 Mo ; utiliser `gltf-pipeline` / gltf-transform pour dédup/resize).
2. `sh scripts/deploy-vercel.sh`
3. Ouvrir https://luxora-studio-blush.vercel.app/maquette — badge doit passer de « DÉMONSTRATION procédurale » à « ✓ GLB Blender — الواقع ».

## Vérification (toi, pas moi)

- [ ] badge « GLB Blender » visible
- [ ] 60 fps visible dans le devtools (FPS meter) : street-level walkthrough, zoom piéton
- [ ] Day/Night bascules les lumières, le #0A0C14 fog et les fenêtres chaudes
- [ ] Auto tour 30 s parcourt Street → Station → Top → Bloc sans à-coups
- [ ] aucun z-fighting ni transparent bleed au sol

## Honnêteté

- sans `.glb` présent : la page est honnête — placeholder étiqueté « DÉMONSTRATION ». C'est volontaire.
- le « réalisme » final dépend de l'asset que tu exportes ; le skill `cutaway-3d` donne les exigences (ACES, emissive, palette كازا) mais le rendu final est produit par ton export.
- aucun prix/surface/avis inventé n'est affiché ; les données éventuelles d'étages viennent de TON saisie /block6.
