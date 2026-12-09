# Casablanca Open-World — prompts (Blender → GLB → three.js / Luxora)

Créé 2026-12-09. Objectif : vertical slice « open-world » de Casablanca (vibe GTA sans aucun asset/marque Rockstar). Prix : rien à vendre ici, ce sont des prompts.

## Contraintes d'honnêteté (valables pour tous)

- ne jamais publier sous le nom « GTA » ; « GTA » est une marque de Rockstar — utiliser « Casablanca Open-World (Luxora) ».
- aucun logo/musique/texture/asset Rockstar ; noms de lieux fictionnels ou libres de droit ; pas de prix/avis inventés.
- modele en entrée = GLB exporté par le propriétaire (voir maquette-3d-glb-pipeline.md). Sans GLB : placeholder étiqueté DÉMONSTRATION.
- scope honnête : **vertical slice** (1 quartier, 1-2 personnages max, 1-2 missions, 2 véhicules) — pas un open-world commercial.

## Prompt 1 — Blender: asset kit « Casablanca quartier »

Build a stylized-semi-realistic low-poly asset kit of central Casablanca, Morocco (Anfa / Maârif district). Deliverable: .glb files (texture-baked, ≤4K JPEG, web_pbr metallic-roughness) + preview PNG. Style: warm white plaster facades with terracotta trim, Art-Déco details (chevron friezes, rounded corners), teal/green ironwork, neon café signs in Arabic and French, ground-floor shops, Moroccan awnings. Include: (a) 4 modular street modules (corner / shopfront / mid-block / plaza edge); (b) 3 hero buildings for fictional, owner-owned brands (not real hotels): a café « Café Anfa », a hotel « Hôtel Zineb »; (c) street props: yellow grands-taxis, Casa tramway cars, café tables, lanterns, palm/fig trees; (d) collision proxies named UCX_*; (e) emissive windows baked for night. Naming: CAS_Anfa_CornerA, CAS_ShopfrontB… Export: Y-up, Apply All Transforms, ≤150k triangles per kit, separate .glb per kit (NOT one giant file).

## Prompt 2 — three.js: « Casa Open-World » (page autonome)

(voir aussi le prompt intégré `/openworld` dans le chat Luxora)

One self-contained page, three.js from CDN (cdnjs). Load /maquettes/casablanca.glb if present, else procedural fallback and REPORT which one you used. Third-person open-world micro city: (1) one low-poly humanoid, WASD/arrows move, Shift run, drag orbit camera (spring-arm lag); (2) ≥2 enterable interiors (Café Anfa, Hôtel Zineb) with fade-to-black; (3) ~60 instanced pedestrians wandering waypoints; grands-taxis loops; Casa tram every ~20s stop/open/depart; (4) HUD « CASA » points + mission marker + mission 1 « وصّل قهوى من Café Anfa إلى Hôtel Zineb » (+500); (5) Day/Night switch (night = fog #0A0C14 + emissive windows + neon; day = warm blue-gray); (6) Auto tour 30s (Street → Café → Tram → Top) ready for screen recording; (7) performance: instancing, merged geometries, shared materials, 60fps target — report measured fps and the instancing technique used; (8) honesty: HUD label « DÉMONSTRATION — Casablanca Open-World (Luxora) »; no Rockstar art/logos/audio; fictional owned brands; no invented prices/reviews.

## Prompt 3 — Luxora /chat (mode Site/App)

 الصق فالتيكست بعد `/openworld` أو مباشرةً : « اكتب كلشي فـ html واحد، بلا ما تقول سنرى لاحقاً. »

## Prompt 4 — Reel/marketing (image)

Cinematic wide shot, Casablanca night, neon café signs glowing Arabic+French, tram passing in rain, a yellow grand-taxi with driver silhouette, Art-Déco plaster facades, fog, warm window light, filmic grade, 16:9, subtle grain — fictional names only (CASA-LUXORA), no Rockstar artwork, caption « Casablanca Open-World — bientôt ».

## Après l'essai

- capture d'écran/le HTML généré إلى وقعشي شي مشكل → أرسله للمراجعة (أو PDF/إلخ.) — التصحيح داخل `/chat` نفسه أو هنا بالكود.
- القبول: بمجرد ما يبان صدقي، نحط النتيجة فـ `/maquette` كـ mode نفسها (visitor / walking) معلماً بصراحة DÉMONSTRATION حتى للنزر.
