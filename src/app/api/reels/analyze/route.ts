import { requireAdmin } from "@/auth/guard";
import {
  cuesToChunkedSrt,
  heuristicMoments,
  coerceMoments,
  formatTs,
  parseSrt,
  parseTimestampedTranscript,
  type ReelMoment,
} from "@/agent/reels";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const SYSTEM = [
  "Tu es l'analyste de « Zin Reels Factory » (Luxora × Zin).",
  "On te donne les sous-titres horodatés d'une vidéo longue. Ta tâche : choisir les sections de 15 à 45 secondes qui feront les meilleurs Reels 9:16 (setup → payoff).",
  "Règles strictes :",
  "- Réponds UNIQUEMENT avec du JSON strict : {\"moments\":[{\"start\":sec,\"end\":sec,\"hook\":\"…\",\"score\":0-100,\"why\":\"…\"}]}",
  "- start/end en SECONDES (nombres), end-start entre 15 et 45, ordonnés, sans chevauchement.",
  "- hook = 4 à 9 mots, la première ligne à l'écran ; why = UNE phrase (pourquoi ce moment).",
  "- Maximum demandé de moments ; si aucun moment fort, renvoie {\"moments\":[]} — jamais d'invention de timecodes hors bornes.",
  "- Français pour hook/why. Aucune prose, aucun commentaire, aucun bloc markdown.",
].join("\n");

function toSrtTimestamp(t: number): string {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function cuesToFullSrt(cues: { start: number; end: number; text: string }[]): string {
  return cues.map((c, i) => `${i + 1}\n${toSrtTimestamp(c.start)} --> ${toSrtTimestamp(c.end)}\n${c.text}\n`).join("\n");
}

function buildRenderSh(moments: ReelMoment[], layout: string): string {
  const lines: string[] = [
    "#!/bin/sh",
    "# Zin Reels Factory — rendu LOCAL des moments détectés (ffmpeg requis).",
    "# usage : sh render.sh /chemin/vers/video.mp4   (même fichier que celui analysé)",
    "set -e",
    'SRC="${1:?usage: sh render.sh video.mp4}"',
    'OUT="reels-out"; mkdir -p "$OUT"',
    "",
  ];
  const vf = layout === "blur"
    ? null
    : "crop=ih*9/16:ih,scale=1080:1920,setsar=1";
  for (const m of moments) {
    const stem = `${String(m.index).padStart(2, "0")}-reel`;
    if (layout === "blur") {
      lines.push(`ffmpeg -y -ss ${m.start} -to ${m.end} -i "$SRC" -filter_complex "[0:v]split=2[bg][fg];[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28[bg2];[fg]scale=1080:-2[fg2];[bg2][fg2]overlay=(W-w)/2:(H-h)/2" -map 0:a? -c:v libx264 -crf 20 -preset veryfast -pix_fmt yuv420p -c:a aac -b:a 128k -af loudnorm=I=-14:TP=-1.5:LRA=11 -movflags +faststart "$OUT/${stem}.mp4"`);
    } else {
      lines.push(`ffmpeg -y -ss ${m.start} -to ${m.end} -i "$SRC" -vf "${vf}" -c:v libx264 -crf 20 -preset veryfast -pix_fmt yuv420p -c:a aac -b:a 128k -af loudnorm=I=-14:TP=-1.5:LRA=11 -movflags +faststart "$OUT/${stem}.mp4"`);
    }
  }
  lines.push("");
  lines.push("# Pour graver des sous-titres ASS + le bandeau hook, utilisez l'outil local du studio :");
  lines.push("#   python3 tools/reels_factory/reels.py render \"$SRC\" --cuts cuts.json --srt subs.srt --layout " + layout + " --preset punchy");
  lines.push("#   python3 tools/reels_factory/reels.py verify reels-out");
  return lines.join("\n");
}

function buildReadme(moments: ReelMoment[], via: string, layout: string, preset: string): string {
  return [
    "ZIN REELS FACTORY — package de production",
    "",
    `Analyse via : ${via}`,
    `Layout choisi : ${layout} · Preset captions : ${preset}`,
    "",
    "Contenu du package :",
    "  cuts.json    — moments (start/end/hook/score), même format que l'outil local",
    "  render.sh    — rendu ffmpeg local (crop/blur, 1080x1920, -14 LUFS)",
    "  captions.srt — sous-titres complets de la SOURCE (pour reels.py / montage manuel)",
    "",
    "Moments :",
    ...moments.map((m) => `  #${m.index}  ${formatTs(m.start)} → ${formatTs(m.end)}  score ${m.score}  — ${m.hook}`),
    "",
    "Étapes locales (recommandé) :",
    "  1. Placez ce dossier à côté de la vidéo source.",
    "  2. sh render.sh /chemin/vers/video.mp4",
    "  3. Pour des captions brûlées + hook : pip install static-ffmpeg  (si ffmpeg absent),",
    "     puis : python3 tools/reels_factory/reels.py render VIDEO --cuts cuts.json --srt captions.srt",
    "",
    "Limites honnêtes : les timecodes viennent de l'analyse des sous-titres ; vérifiez chaque",
    "moment avant publication. Aucun upload automatique sur les réseaux n'est inclus.",
  ].join("\n");
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }

  const srtInput = typeof body.srt === "string" ? body.srt.trim() : "";
  const transcriptInput = typeof body.transcript === "string" ? body.transcript.trim() : "";
  const brand = typeof body.brand === "string" ? body.brand.trim().slice(0, 120) : "";
  const layout = body.layout === "blur" ? "blur" : "crop";
  const preset = ["punchy", "boxed", "clean"].includes(String(body.preset)) ? String(body.preset) : "punchy";
  const count = Math.min(6, Math.max(1, Number(body.count) || 3));

  const cues = srtInput.length > 20
    ? parseSrt(srtInput)
    : transcriptInput
      ? (parseTimestampedTranscript(transcriptInput) ?? [])
      : [];

  if (cues.length === 0) {
    return Response.json(
      { error: "Sous-titres illisibles. Collez un .srt ou un transcript horodaté ([01:23] texte / 00:01:23 texte). Un transcript sans timecodes ne permet pas de choisir des moments." },
      { status: 422 },
    );
  }
  const duration = cues[cues.length - 1].end;

  /* ── 1) voie LLM (chaîne du studio) ; repli heuristique déterministe ── */
  let moments: ReelMoment[] = [];
  let via: "llm" | "heuristic" = "heuristic";
  let provider: string | undefined;
  let model: string | undefined;
  let llmNote = "";
  try {
    const cueLines = cues.map((c) => `[${formatTs(c.start)} → ${formatTs(c.end)}] ${c.text}`).join("\n").slice(0, 14000);
    const user = [
      `DURÉE DE LA VIDÉO : ${Math.round(duration)}s · RÉPLIQUES : ${cues.length}`,
      brand ? `PRODUIT / CTA : ${brand}` : "",
      `NOMBRE DE MOMENTS DEMANDÉ : ${count}`,
      "",
      "SOUS-TITRES :",
      cueLines,
    ].filter(Boolean).join("\n");
    const messages: ChatMessage[] = [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ];
    const completion = await routeChatComplete("auto", messages, { temperature: 0.2, maxTokens: 2200, strong: true });
    const coerced = coerceMoments(completion.content ?? "", duration, count);
    if (coerced.length > 0) {
      moments = coerced;
      via = "llm";
      provider = completion.provider;
      model = completion.model;
    } else {
      llmNote = "Le modèle n'a pas produit de JSON exploitable — repli sur le sélecteur déterministe.";
    }
  } catch (error) {
    llmNote = `LLM indisponible (${error instanceof Error ? error.message : String(error)}) — repli sur le sélecteur déterministe.`;
  }
  if (moments.length === 0) {
    moments = heuristicMoments(cues, { count });
    via = "heuristic";
  }

  const cutsJson = JSON.stringify(
    { source: "analyse web (sous-titres fournis)", duration: Math.round(duration * 10) / 10, moments, cues: cues.length, method: via === "llm" ? "llm+choke-clamp" : "heuristic-deterministic-v1" },
    null,
    2,
  );
  const renderSh = buildRenderSh(moments, layout);
  const readme = buildReadme(moments, via === "llm" ? `llm (${provider}/${model})` : "heuristique déterministe", layout, preset);
  const captionsSrt = cuesToFullSrt(cues);
  /* aperçu SRT chunké du premier moment (contrôle qualité côté client) */
  const previewSrt = moments[0] ? cuesToChunkedSrt(cues, moments[0].start, moments[0].end) : "";

  return Response.json({
    ok: true,
    via,
    provider,
    model,
    duration: Math.round(duration),
    cues: cues.length,
    moments,
    note: llmNote || (via === "llm" ? "Moments bornés par le validateur (15–45 s), à vérifier avant publication." : "Sélection 100 % déterministe (débit de parole + marqueurs d'excitation + densité)."),
    downloads: { cutsJson, renderSh, readme, captionsSrt, previewSrt },
  });
}
