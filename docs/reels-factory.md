# Zin Reels Factory — la « usine à Reels » cloud du studio (2026-12-09)

> Départ : capture Instagram de `mihaill_artificial` — « Claude Code + Reels Factory = 🤯 »,
> montrant un poste de montage (timeline, preview 9:16, captions animées, GTA 6) : des Reels
> GTA générés automatiquement pendant qu'il « ne fait rien ».
> Demande du propriétaire : même travail, même idée, même style — la techno cloud qui produit
> le même résultat.

## 1. Ce que la recherche a trouvé (sources EN, aucune affiliation)

Le post ne dit pas QUEL « Reels Factory » il utilise ; en 2026 il y a une famille de
projets qui font exactement ça, tous sur le même squelette :

**scout → score moments → cut 9:16 → finish (captions/hook) → check → publish**

| Projet | Stack | Où ça tourne |
|---|---|---|
| [Vasya1996/reels-factory](https://github.com/Vasya1996/reels-factory) (plugin Claude Code) | HeyGen (avatar) + ElevenLabs (voix) + Python + ffmpeg ; formats split / fullscreen / avatar ; cycle stratégie (hypothèses → scénario → рил → метрики) | PC local + Claude Code ; coût ≈ 1–2 $ / рил (clés perso) |
| [ontrailai/clipping](https://github.com/esb0205/clipping) (fork GTA) | Scout YouTube RSS / Twitch Helix → score (chat spikes × heatmap « most replayed » × énergie audio) → Claude juge frames+transcript → rend 1080×1920 (facecam split ou blur) → poste 3/jour TikTok/IG/Shorts (IG Graph API) | machine locale + upload API |
| [abhisirsat/gta6-cloud-clipper](https://github.com/abhisirsat/gta6-cloud-clipper) | **GitHub Actions comme usine cloud 24/7** : faster-whisper CPU, `ffmpeg astats` (pics RMS), Groq→OpenRouter→Gemini free tier, `.ass` burned, Discord webhook, publication auto (seuil virality ≥ 9/10) | GitHub Actions (gratuit ~2000 min/mois en privé) |
| [StudioDecodeDiffusion/reels-factory](https://github.com/StudioDecodeDiffusion/reels-factory) | **Remotion** (vidéo en React) + nuit Claude + Gmail/Instagram ; Remotion = même moteur que nous utiliserions pour un rendu serveur massif | GitHub Actions + Remotion (local ou Lambda) |
| [Mikhailmaga/reels-factory-skill](https://github.com/Mikhailmaga/reels-factory-skill) | Codex skill : **Remotion + Whisper.cpp local**, analyse (scène/silence/9 keyframes), 4 presets de captions, QC report | local Windows/macOS |
| [KrishnaChogale/ai-video-clipper](https://github.com/KrishnaChogale/ai-video-clipper) | 100 % local : faster-whisper + YOLO (police/explosions) + Ollama → Streamlit dashboard | GPU local |

**Le point commun — la vraie réponse à « quelle techno cloud ? » :**
1. **Transcription** : Whisper (API OpenAI `whisper-1`, ~0,006 $/min) ou faster-whisper/whisper.cpp local.
2. **Sélection des moments** : heuristic (chat spikes / audio energy / heatmap) puis **LLM juge** (Claude/GPT/Gemini/Groq) qui garde les vrais « bangers » (setup → payoff 20–45 s).
3. **Rendu** : **ffmpeg** (crop 9:16 ou fond flouté) ou **Remotion** ; captions `.ass` phrase par phrase (le mot-à-mot exige des timestamps word-level) ; −14 LUFS.
4. **« Cloud »** : surtout **GitHub Actions / runner self-hosted** — PAS Vercel serverless (300 s, 4,5 Mo de requête, pas de GPU, pas de disque persistant).
5. **Publication** : Instagram Graph API / Meta (compte professionnel requis) — jamais « gratuite » sans compte.

## 2. Ce qui est IMPLÉMENTÉ ici (et vérifié)

### a) `/admin/reels` — la console (propriétaire)
- Colles les sous-titres (.srt) ou un transcript horodaté (`[01:23] …`) de la vidéo longue.
- « حلّل » → `POST /api/reels/analyze` :
  1. **Voie LLM** (chaîne du studio `routeChatComplete("auto")`, fort) : choisit ≤ N moments 15–45 s, JSON strict.
  2. **Validateur déterministe** (`coerceMoments`) : borne les timecodes, ordonne, dédoublonne — un JSON cassé ou vide → repli sur le **sélecteur heuristique** (`heuristicMoments` : débit de parole + marqueurs d'excitation + densité de répliques). Jamais de timecodes inventés.
- Résultat : timeline visuelle + cartes (timecodes mono, score /100, hook copiable, pourquoi) + téléchargements : `cuts.json`, `render.sh` (ffmpeg crop/blur), `captions.srt`, `README`.
- Accès **admin only** (`requireAdmin`). Aucun upload social, aucune publication automatique.

### b) `tools/reels_factory/reels.py` — le moteur de rendu local/runner
Commandes : `probe` · `analyze [--srt | --whisper]` · `render [--layout crop|blur] [--preset punchy|boxed|clean]` · `verify`.
- Renders **1080×1920** H.264/AAC, `-14 LUFS`, `+faststart`, captions **ASS** chunkées (3 mots) + bandeau **HOOK** (2,5 s), QA `qa.json`.
- Dépendances : ffmpeg système ou `pip install static-ffmpeg` (binaire embarqué — utilisé pour les tests ci-dessous).
- `--whisper` : transcription via l'API OpenAI si `OPENAI_API_KEY` est définie (extraction audio + garde 25 Mo).

### c) Vérifié (session 2026-12-09)
Vidéo synthétique 75 s (testsrc2 + sine) + .srt 18 répliques → `analyze` (3 moments : 20→36 s, 36→52 s, 52→70 s) → `render --layout crop` et `--layout blur` → **3 MP4 1080×1920** (16–18 s, 5–6 Mo), frames extraites : hook lisible, captions brûlées, QA PASS. Fixture TS `scripts/fixture-reels.ts` : 16/16. `tsc --noEmit` ✅, preflight ✅.

## 3. Ce qui N'EST PAS fait (honnêtement)

- ❌ Rendu dans le navigateur / sur Vercel serverless (limites plateforme).
- ❌ Facecam auto-détection + split stacked (comme les GTA pipelines) — v2.
- ❌ Heatmap « most replayed » YouTube / chat spikes Twitch — exige APIs + quotas, non branchées.
- ❌ Publication automatique IG/TikTok — exige Meta app + compte pro.
- ❌ Captions mot-à-mot (word-level) — exige Whisper word timestamps (`--whisper` donne du SRT phrase-level chez OpenAI).
- ❌ Avatar parlant / clone voix (HeyGen/ElevenLabs) — hors scope, payant, pas de clés ici.

## 4. Coûts réalistes

Analyse web : tokens de la chaîne gratuite du studio (0 $) + quota. Whisper API : ~0,006 $/min d'audio. Rendu : machine locale ou GitHub Actions (gratuit en dessous de 2000 min/mois privé). HeyGen/ElevenLabs : uniquement si tu ajoutes le format avatar (≈ 1–2 $/рил selon Vasya1996).

## 5. Mode d'emploi (propriétaire)

1. `/admin/reels` → colle le .srt (ou `yt-dlp --write-subs` / outil Whisper local pour l'obtenir) → analyse.
2. Vérifie les moments, copie les hooks.
3. Télécharge `cuts.json` + `render.sh` ; sur ta machine (ou runner GHA) : `sh render.sh video.mp4` (+ `reels.py render` pour les captions brûlées).
4. `reels.py verify reels-out/` → qa.json. Publication manuelle (ou Meta API si tu veux automatiser plus tard).
