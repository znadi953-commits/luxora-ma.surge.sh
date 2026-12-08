#!/usr/bin/env python3
"""Zin Reels Factory — moteur LOCAL / runner de rendu.

Principe (comme les pipelines GTA open-source étudiés) : l'analyse et le rendu
sont des jobs lourds (ffmpeg, Whisper) — ils tournent ICI (votre machine) ou sur
un runner (GitHub Actions / box self-hosted), JAMAIS dans le navigateur ni dans
la fonction serverless Vercel (300 s max, 4.5 Mo de corps de requête).

Étapes :
  probe   <video>                        → métadonnées (durée, résolution, flux)
  analyze <video> --srt subs.srt         → repère 20–45 s à fort potentiel → cuts.json
  analyze ... --whisper                  → transcription via l'API Whisper d'OpenAI
                                           (OPENAI_API_KEY requis, audio ≤ 25 Mo)
  render  <video> --cuts cuts.json --layout crop|blur --preset punchy|boxed|clean
          → reels-out/01-….mp4 1080x1920 + .ass + .srt + report.json
  verify  <dir>                          → qa.json (résolution, durée, flux)

Dépendances : ffmpeg/ffprobe (système) ou `pip install static-ffmpeg` (binaire embarqué).
Aucun réseau sauf --whisper. Aucune modification du fichier source.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))


def ffmpeg_bin(name: str) -> str:
    system = shutil.which(name)
    if system:
        return system
    try:
        from static_ffmpeg import run  # type: ignore

        ffmpeg_path, ffprobe_path = run.get_or_fetch_platform_executables_else_raise()
        return ffmpeg_path if name == "ffmpeg" else ffprobe_path
    except Exception as exc:  # noqa: BLE001
        sys.exit(f"ERREUR : ni ffmpeg système ni static-ffmpeg disponible ({exc}). "
                 "Installez ffmpeg ou `pip install static-ffmpeg`.")


def ffprobe_json(video: str) -> dict:
    out = subprocess.run(
        [ffmpeg_bin("ffprobe"), "-v", "error", "-print_format", "json",
         "-show_format", "-show_streams", video],
        capture_output=True, text=True, check=True,
    ).stdout
    return json.loads(out)


def media_info(video: str) -> dict:
    meta = ffprobe_json(video)
    duration = float(meta.get("format", {}).get("duration", 0) or 0)
    vstream = next((s for s in meta.get("streams", []) if s.get("codec_type") == "video"), {})
    astream = next((s for s in meta.get("streams", []) if s.get("codec_type") == "audio"), {})
    return {
        "duration": round(duration, 2),
        "width": int(vstream.get("width", 0)),
        "height": int(vstream.get("height", 0)),
        "resolution": f"{vstream.get('width', 0)}x{vstream.get('height', 0)}",
        "video_codec": vstream.get("codec_name", "?"),
        "audio_codec": astream.get("codec_name", "absent" if not astream else "?"),
        "fps": vstream.get("r_frame_rate", "?"),
    }


SRT_TS = re.compile(r"(\d{1,2}):(\d{1,2}):(\d{1,2})[,.](\d{1,3})")


def parse_srt(path: str) -> list[dict]:
    raw = open(path, encoding="utf-8", errors="replace").read().replace("\r", "")
    cues = []
    for block in re.split(r"\n\s*\n", raw):
        lines = [l for l in block.split("\n") if l.strip()]
        arrow = next((i for i, l in enumerate(lines) if "-->" in l), None)
        if arrow is None:
            continue
        parts = lines[arrow].split("-->")

        def ts(piece: str):
            m = SRT_TS.search(piece)
            if not m:
                return None
            h, mi, s, ms = (int(x) for x in m.groups())
            return h * 3600 + mi * 60 + s + ms / 1000.0

        start, end = ts(parts[0]), ts(parts[1] if len(parts) > 1 else "")
        if start is None or end is None or end <= start:
            continue
        text = re.sub(r"<[^>]+>", "", " ".join(lines[arrow + 1:])).strip()
        if text:
            cues.append({"start": round(start, 3), "end": round(end, 3), "text": re.sub(r"\s+", " ", text)})
    cues.sort(key=lambda c: c["start"])
    return cues


EXCITE = re.compile(r"(!|\?!|ha{2,}|wah+|oulallah|wtf|wow|enfin|crazy|incroyable|unbelievable|lmao|lol|😂|🤯|😱|🔥|ههه)", re.I)
CLIMAX = re.compile(r"\b(enfin|finalement|alors|boom|bam|oh mon dieu|attends|regardez|look at|watch this|that's it|voilà)\b", re.I)


def score_window(cues, start, end):
    dur = max(0.5, end - start)
    inside = [c for c in cues if c["end"] > start and c["start"] < end]
    text = " ".join(c["text"] for c in inside)
    words = len(text.split())
    wps = words / dur
    excite = len(EXCITE.findall(text)) + len(CLIMAX.findall(text))
    pace = min(1.0, wps / 3.0)
    density = min(1.0, len(inside) / max(1.0, dur / 2.5))
    payoff = min(1.0, excite / 3.0)
    return round((0.35 * pace + 0.20 * density + 0.45 * payoff) * 100), wps, len(inside), excite


def pick_moments(cues, count=3, min_s=15, max_s=45):
    candidates = []
    for i, cue in enumerate(cues):
        start = cue["start"]
        for j in range(i, len(cues)):
            end = cues[j]["end"]
            dur = end - start
            if dur < min_s:
                continue
            if dur > max_s:
                break
            score, wps, n, excite = score_window(cues, start, end)
            candidates.append({
                "start": round(start, 1), "end": round(end, 1), "score": score,
                "why": f"Fenêtre {dur:.0f}s · {wps:.1f} mots/s · {n} répliques · {excite} marqueur(s) d'excitation",
            })
            break
    candidates.sort(key=lambda c: (-c["score"], c["start"]))
    picked = []
    for cand in candidates:
        if len(picked) >= count:
            break
        if cand["score"] < 25:
            break
        if any(cand["start"] < p["end"] and p["start"] < cand["end"] for p in picked):
            continue
        picked.append(cand)
    picked.sort(key=lambda c: c["start"])
    for i, p in enumerate(picked, 1):
        first = next((c for c in cues if c["start"] >= p["start"] - 0.25), None)
        hook = " ".join((first or {}).get("text", "").split()[:8]).strip()
        p["hook"] = (hook[:1].upper() + hook[1:]) if hook else "Moment à clipper"
    for i, p in enumerate(picked, 1):
        p["index"] = i
    return picked


def cmd_probe(args):
    print(json.dumps(media_info(args.video), ensure_ascii=False, indent=2))


def cmd_analyze(args):
    info = media_info(args.video)
    if args.whisper:
        srt_path = args.srt or transcribe_whisper(args.video)
    elif args.srt:
        srt_path = args.srt
    else:
        sys.exit("ERREUR : passez --srt subs.srt (recommandé) ou --whisper (OPENAI_API_KEY requis).")
    cues = parse_srt(srt_path)
    if not cues:
        sys.exit(f"ERREUR : aucun sous-titre exploitable dans {srt_path}")
    moments = pick_moments(cues, count=args.count, min_s=args.min_s, max_s=args.max_s)
    payload = {
        "source": os.path.abspath(args.video),
        "duration": info["duration"],
        "moments": moments,
        "cues": len(cues),
        "method": "heuristic-deterministic-v1 (pace + excitation markers + cue density)",
        "note": "Scores heuristiques, pas une garantie de viralité. Vérifiez chaque moment avant publication.",
    }
    out_path = args.out or "cuts.json"
    open(out_path, "w", encoding="utf-8").write(json.dumps(payload, ensure_ascii=False, indent=2))
    print(f"OK → {out_path} ({len(moments)} moments sur {info['duration']}s, {len(cues)} répliques)")
    for m in moments:
        print(f"  #{m['index']} {m['start']}s→{m['end']}s (score {m['score']}) — {m['hook']}")


def transcribe_whisper(video: str) -> str:
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        sys.exit("ERREUR : --whisper requiert OPENAI_API_KEY dans l'environnement.")
    import urllib.request

    audio_tmp = video + ".whisper.mp3"
    subprocess.run([ffmpeg_bin("ffmpeg"), "-y", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", audio_tmp],
                   check=True, capture_output=True)
    size = os.path.getsize(audio_tmp)
    if size > 24_000_000:
        sys.exit(f"ERREUR : audio extrait {size/1e6:.1f} Mo > 25 Mo (limite API Whisper). Coupez la vidéo ou utilisez --srt.")
    boundary = "----zinreels" + os.urandom(8).hex()
    fields: list[tuple[str, str, bytes | str]] = [
        ("model", None, "whisper-1"),
        ("response_format", None, "srt"),
        ("file", "audio.mp3", open(audio_tmp, "rb").read()),
    ]
    body = b""
    for name, filename, value in fields:
        body += f"--{boundary}\r\n".encode()
        if filename:
            body += f'Content-Disposition: form-data; name="{name}"; filename="{filename}"\r\nContent-Type: audio/mpeg\r\n\r\n'.encode()
            body += value if isinstance(value, bytes) else value.encode()
            body += b"\r\n"
        else:
            body += f'Content-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
    body += f"--{boundary}--\r\n".encode()
    req = urllib.request.Request(
        "https://api.openai.com/v1/audio/transcriptions",
        data=body,
        headers={"Authorization": f"Bearer {key}", "Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        text = resp.read().decode("utf-8")
    srt_path = video + ".whisper.srt"
    open(srt_path, "w", encoding="utf-8").write(text)
    return srt_path


PRESETS = {  # couleurs ASS & tailles — le hook est un bandeau haut, les captions en bas
    "punchy": {"caption": "&H00FFFFFF", "outline": "&H00000000", "box": None, "size": 74, "hook": "&H0000E5FF"},
    "boxed":  {"caption": "&H00000000", "outline": "&H00FFFFFF", "box": "&H00FFFFFF", "size": 66, "hook": "&H0000E5FF"},
    "clean":  {"caption": "&H00FFFFFF", "outline": "&H00222222", "box": None, "size": 60, "hook": "&H00FFFFFF"},
}


def ass_ts(t: float) -> str:
    h = int(t // 3600); m = int((t % 3600) // 60); s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def chunk_words(cues, start, end, max_words=3):
    lines = []
    for cue in cues:
        if cue["end"] <= start or cue["start"] >= end:
            continue
        words = cue["text"].split()
        total = max(1, len(words))
        dur = max(0.4, cue["end"] - cue["start"])
        for i in range(0, len(words), max_words):
            chunk = words[i:i + max_words]
            f0, f1 = i / total, min(1.0, (i + len(chunk)) / total)
            t0, t1 = max(0.0, cue["start"] + f0 * dur - start), max(0.0, cue["start"] + f1 * dur - start)
            if t1 - t0 < 0.15:
                continue
            lines.append((t0, t1, " ".join(chunk)))
    return lines


def build_ass(moment, cues, preset: str) -> str:
    style = PRESETS[preset]
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Arial Black,{style['size']},{style['caption']},{style['outline']},&H80000000,-1,0,0,0,100,100,0,0,{1 if style['box'] else 1},{5 if style['box'] else 3},0,2,60,60,330,1
Style: Hook,Arial Black,44,{style['hook']},&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,4,0,8,120,120,100,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []
    hook = moment.get("hook", "").upper()
    if len(hook) > 64:
        hook = hook[:61].rstrip() + "…"
    events.append(f"Dialogue: 1,{ass_ts(0)},{ass_ts(2.5)},Hook,,0,0,0,,{hook}")
    for t0, t1, text in chunk_words(cues, moment["start"], moment["end"]):
        safe = text.replace("{", "(").replace("}", ")").replace("\\", "")
        events.append(f"Dialogue: 0,{ass_ts(t0)},{ass_ts(t1)},Caption,,0,0,0,,{safe}")
    return header + "\n".join(events) + "\n"


def srt_for_moment(moment, cues) -> str:
    out, seq = [], 0
    for cue in cues:
        if cue["end"] <= moment["start"] or cue["start"] >= moment["end"]:
            continue
        t0 = max(0.0, cue["start"] - moment["start"]); t1 = max(0.0, cue["end"] - moment["start"])
        seq += 1

        def f(t):
            h = int(t // 3600); m = int((t % 3600) // 60); s = int(t % 60); ms = int((t - int(t)) * 1000)
            return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

        out.append(f"{seq}\n{f(t0)} --> {f(t1)}\n{cue['text']}\n")
    return "\n".join(out)


def cmd_render(args):
    if not os.path.exists(args.video):
        sys.exit(f"ERREUR : fichier source introuvable — {args.video}")
    payload = json.load(open(args.cuts, encoding="utf-8"))
    moments = payload.get("moments", [])
    if not moments:
        sys.exit("ERREUR : cuts.json sans moments — lancez analyze d'abord.")
    cues = parse_srt(args.srt) if args.srt else []
    out_dir = args.out
    os.makedirs(out_dir, exist_ok=True)
    ffmpeg = ffmpeg_bin("ffmpeg")
    report = {"source": os.path.abspath(args.video), "layout": args.layout, "preset": args.preset, "renders": []}
    for m in moments:
        stem = f"{m['index']:02d}-reel"
        ass_path = os.path.join(out_dir, stem + ".ass")
        if cues:
            open(ass_path, "w", encoding="utf-8").write(build_ass(m, cues, args.preset))
            subs = f",ass='{ass_path}'"
        else:
            subs = ""
        if args.layout == "crop":
            vf = f"crop=ih*9/16:ih,scale=1080:1920,setsar=1{subs}"
            fc = None
        else:  # blur : fond flouté 9:16 + vidéo centrée avec letterbox
            fc = (
                "[0:v]split=2[bg][fg];"
                "[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28[bg2];"
                "[fg]scale=1080:-2[fg2];"
                f"[bg2][fg2]overlay=(W-w)/2:(H-h)/2{subs}[v]"
            )
            vf = None
        cmd = [ffmpeg, "-y", "-ss", str(m["start"]), "-to", str(m["end"]), "-i", args.video]
        if fc:
            cmd += ["-filter_complex", fc, "-map", "[v]", "-map", "0:a?"]
        else:
            cmd += ["-vf", vf]
        out_path = os.path.join(out_dir, stem + ".mp4")
        cmd += ["-c:v", "libx264", "-crf", str(args.crf), "-preset", "veryfast", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "128k", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
                "-movflags", "+faststart", out_path]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            sys.exit(f"ERREUR ffmpeg moment #{m['index']}:\n{proc.stderr[-1500:]}")
        if cues:
            open(os.path.join(out_dir, stem + ".srt"), "w", encoding="utf-8").write(srt_for_moment(m, cues))
        dur = m["end"] - m["start"]
        size_mb = os.path.getsize(out_path) / 1e6
        report["renders"].append({"index": m["index"], "file": out_path, "seconds": round(dur, 1), "mb": round(size_mb, 2), "hook": m.get("hook")})
        print(f"OK → {out_path} ({dur:.0f}s, {size_mb:.1f} Mo)")
    open(os.path.join(out_dir, "report.json"), "w", encoding="utf-8").write(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"report.json écrit dans {out_dir}/")


def cmd_verify(args):
    results, ok_all = [], True
    for fn in sorted(os.listdir(args.dir)):
        if not fn.endswith(".mp4"):
            continue
        path = os.path.join(args.dir, fn)
        info = media_info(path)
        ok = info["width"] == 1080 and info["height"] == 1920 and info["duration"] > 5
        ok_all = ok_all and ok
        results.append({"file": fn, **info, "verdict": "PASS" if ok else "FAIL"})
        print(f"{'PASS' if ok else 'FAIL'}  {fn}  {info['resolution']}  {info['duration']}s")
    qa = {"dir": os.path.abspath(args.dir), "results": results, "verdict": "PASS" if ok_all else "FAIL"}
    open(os.path.join(args.dir, "qa.json"), "w", encoding="utf-8").write(json.dumps(qa, ensure_ascii=False, indent=2))
    sys.exit(0 if ok_all else 1)


def main():
    p = argparse.ArgumentParser(description="Zin Reels Factory — moteur local de rendu vertical 9:16")
    sub = p.add_subparsers(dest="cmd", required=True)

    sp = sub.add_parser("probe"); sp.add_argument("video"); sp.set_defaults(fn=cmd_probe)

    sa = sub.add_parser("analyze")
    sa.add_argument("video")
    sa.add_argument("--srt", help="fichier .srt/.vtt des sous-titres")
    sa.add_argument("--whisper", action="store_true", help="transcrire via l'API Whisper (OPENAI_API_KEY)")
    sa.add_argument("--count", type=int, default=3)
    sa.add_argument("--min-s", type=float, default=15)
    sa.add_argument("--max-s", type=float, default=45)
    sa.add_argument("--out", default="cuts.json")
    sa.set_defaults(fn=cmd_analyze)

    sr = sub.add_parser("render")
    sr.add_argument("video")
    sr.add_argument("--cuts", required=True)
    sr.add_argument("--srt", help="pour graver les sous-titres ASS (recommandé)")
    sr.add_argument("--layout", choices=["crop", "blur"], default="crop")
    sr.add_argument("--preset", choices=list(PRESETS), default="punchy")
    sr.add_argument("--crf", type=int, default=20)
    sr.add_argument("--out", default="reels-out")
    sr.set_defaults(fn=cmd_render)

    sv = sub.add_parser("verify"); sv.add_argument("dir"); sv.set_defaults(fn=cmd_verify)

    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
