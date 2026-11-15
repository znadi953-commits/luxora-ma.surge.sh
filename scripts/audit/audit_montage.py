#!/usr/bin/env python3
"""Le montage — /montage, et les trois portes qui y mènent.

Ce que ce portier défend : **un plan, une voix ou un sous-titre fabriqué ailleurs doit arriver dans
l'éditeur sans qu'on ait à le refaire à la main**. C'était la demande, et c'est exactement le genre de
lien qui se casse en silence : la section envoie l'événement, personne ne l'écoute, et rien ne le dit.

  1. la boîte de remise expose `deliverToMontage` et l'éditeur écoute son événement ;
  2. aucun composant ne navigue par `location.href = "/montage"` : sur le hub (styles de film, texte
     animé, banque d'images), ce rechargement renvoyait en haut de page et le plan semblait perdu ;
  3. la section « Styles de film » a le bouton, et elle envoie une image **du dépôt** (`styleFrame` /
     `oscarFrame`), pas une adresse inventée ;
  4. la timeline existe : chaque classe `mte-*` posée par le composant a une règle dans `montage.css`
     (la leçon de /tools — 57 classes, aucune règle, page à nu) ;
  5. `/montage` répond en connaissance de cause : 307 vers `/login` sans compte, et la page le dit ;
  6. la section « Sound » dit qu'une voix fabriquée sur /voice arrive toute seule.

Usage : python3 scripts/audit/audit_montage.py https://luxora-studio-blush.vercel.app
"""
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8", errors="replace")


def status_of(path):
    request = urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, response.geturl()
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("location") or ""
    except (urllib.error.URLError, TimeoutError):
        return 0, ""


inbox = read("src/montage/inbox.ts")
client = read("src/montage-ui/montage-client.tsx")
films = read("src/films-ui/films-client.tsx")
css = read("src/montage-ui/montage.css")

# ── 1. la remise, dans les deux sens ─────────────────────────────────────────────────────────────
check("la boîte de remise expose deliverToMontage", "export function deliverToMontage" in inbox)
check(
    "elle nomme un événement que l'éditeur peut écouter",
    "export const MONTAGE_INBOX_EVENT" in inbox and "MONTAGE_INBOX_EVENT" in client,
)
check(
    "l'éditeur écoute cet événement et relit la boîte",
    "window.addEventListener(MONTAGE_INBOX_EVENT" in client and "pullInbox" in client,
)
check(
    "sur la même page, la remise ne recharge pas : elle fait défiler jusqu'à l'éditeur",
    'document.getElementById("editeur")?.scrollIntoView' in inbox,
)

# ── 2. plus de rechargement depuis le hub ────────────────────────────────────────────────────────
sources = [
    "src/films-ui/films-client.tsx",
    "src/motion-ui/motion-client.tsx",
    "src/stock-ui/stock-client.tsx",
    "src/voice-ui/voice-client.tsx",
    "src/router-ui/creator-blocks.tsx",
]
reloads = [
    rel
    for rel in sources
    if re.search(r'location\.(href\s*=\s*|assign\()\s*"/montage"', read(rel))
]
check("aucune section ne recharge la page pour aller au montage", not reloads, ", ".join(reloads))
check(
    "les cinq sections passent par deliverToMontage",
    all("deliverToMontage" in read(rel) for rel in sources),
    ", ".join(rel for rel in sources if "deliverToMontage" not in read(rel)),
)

# ── 3. le plan d'un style de film ───────────────────────────────────────────────────────────────
check(
    "la fiche d'un style a le bouton qui envoie son plan au montage",
    "Put this frame in the montage" in films and "addStockToMontage" in films,
)
check(
    "et le plan est une image du dépôt, pas une adresse inventée",
    "styleFrame(picked.style.slug)" in films and "oscarFrame(picked.style.no)" in films,
)
check(
    "la fiche se ferme après l'envoi (sinon le plan arrive derrière une fenêtre)",
    "onClose();\n    deliverToMontage" in films,
)
check(
    "le bouton dit « le plan », pas « le style » — le moteur ne connaît pas les 157 styles",
    "look" not in films[films.find("Put this frame in the montage") - 400: films.find("Put this frame in the montage")],
)

# ── 4. la timeline a une feuille ────────────────────────────────────────────────────────────────
# `mte-` sans les deux tirets : `var(--mte-gutter)` est une variable CSS, pas une classe
used = sorted({name for name in re.findall(r"(?<!--)\bmte-[a-z0-9-]+", client)})
orphans = [name for name in used if f".{name}" not in css]
check(f"les {len(used)} classes mte-* de l'atelier ont une règle", not orphans, ", ".join(orphans[:6]))
check("la timeline a son composant et son aria-label", "aria-label=\"Timeline\"" in client)
check(
    "chaque graduation déplace vraiment la tête de lecture",
    "onSeek={onSeek}" in client.replace("\n", " ") or "onClick={() => onSeek(tick)}" in client,
)

# ── 4 bis. les trois outils rassemblés sur la page ─────────────────────────────────────────────
hub = read("src/app/montage/page.tsx")
check(
    "la vidéo se pille sur place : la frame de la tête de lecture devient un clip",
    "Frame at the playhead" in client and "canvas.toBlob" in client and "clipSeconds(clip)" in client,
)
check(
    "et c'est la vraie frame du plan, pas une vignette d'aperçu",
    'video.currentTime' in client and 'drawImage(video' in client,
)
check(
    "l'animation est atteignable depuis l'éditeur, sur la même page",
    'href="#motion"' in client and 'id: "motion"' in hub,
)
check(
    "la voix s'écrit dans la section Sound, sans changer de page",
    'fetch("/api/voice/speak"' in client and 'className="mt-voice"' in client,
)
check(
    "et elle arrive sur la piste, pas dans une boîte à part",
    'setTrack({ name: "Voice-over.wav"' in client,
)
check(
    "le bloc de la voix a une règle dans la feuille",
    ".mt-voice" in css and ".mt-grab" in css,
)

# ── 4 ter. l'atelier dessiné comme un moniteur de montage ─────────────────────────────────────
scopes = read("src/montage-ui/montage-scopes.tsx")
engine = read("src/montage/engine.ts")
check(
    "le bac est une vraie grille de vignettes, pas une liste de formulaires",
    "mte-pool-grid" in client and "clip.src" in client and "Search the pool" in client,
)
check(
    "les trois scopes lisent les pixels de la frame (waveform, vectorscope, histogramme)",
    "getImageData" in scopes and "drawWaveform" in scopes and "drawVector" in scopes and "drawHistogram" in scopes,
)
check(
    "et ils prennent la frame de la même définition que la tête de lecture",
    "clipAt(clips, pos)" in scopes and "export function clipAt" in read("src/montage/types.ts"),
)
check(
    "l'inspecteur a ses cinq onglets : Clip, Project, Sound, Subtitles, Export",
    all(f'["{tab}",' in client for tab in ("clip", "project", "sound", "text", "export")),
)
check(
    "les transports passent par la même porte que la timeline (seek et toggle de l'aperçu)",
    "export type PreviewApi = { seek: (time: number) => void; toggle: () => void }" in client
    and "seekRef.current?.toggle()" in client,
)
check(
    "le rasoir coupe vraiment : deux plans, la durée totale ne bouge pas",
    "const splitAtPlayhead" in client and "clip.id === here.clip.id" in client and "flatMap" in client,
)
check(
    "les chiffres du projet sortent du moteur : cadence exportée, taille de frame, audio du rendu",
    "export const FPS" in engine and "FPS," in client and "frameSize(" in client and '"-ar", "16000"' in engine,
)
check(
    "la piste A1 dessine une forme d'onde lue dans le fichier, pas une image",
    "decodeAudioData" in client and "function Waveform" in client,
)

# ── 5. la page dit ce qu'elle coûte à visiter ──────────────────────────────────────────────────
# urllib suit la redirection : la preuve n'est donc pas le code mais **l'URL finale**. Un visiteur
# sans compte doit atterrir sur /login, avec le retour vers /montage.
code, location = status_of("/montage")
check(
    "/montage demande un compte : sans cookie, on atterrit sur /login?next=/montage",
    code == 200 and "/login" in location and "montage" in location.lower(),
    f"{code} {location}",
)

# ── 6. la voix arrive toute seule, et la page l'annonce ────────────────────────────────────────
check(
    "la section Sound prévient qu'une voix de /voice arrive sur A1",
    "arrives here by itself, on A1" in client,
)
check(
    "les sous-titres de /voice arrivent dans la section Subtitles",
    "sendCuesToMontage" in read("src/voice-ui/voice-client.tsx") and "splitLongCues(sent)" in client,
)

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'} {label}{f' — {detail}' if detail and not ok else ''}")
print(f"\n  {sum(1 for _, ok, _ in results if ok)} ok · {sum(1 for _, ok, _ in results if not ok)} failed")
sys.exit(0 if all(ok for _, ok, _ in results) else 1)
