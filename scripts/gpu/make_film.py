"""Cut a finished film out of whatever pieces exist: stills, clips, or both.

    python3 make_film.py            # every shot-*.png / clip-*.mp4 in keyframes/ and clips/
    python3 make_film.py --music bed.mp3

Why this file exists: a film is not one model. The cheap half of it - the cut, the camera move,
the crossfades, the title - is ffmpeg doing arithmetic on frames, no GPU anywhere. The expensive
half is turning a still into moving footage, and that is the only stage that needs a card. So the
pipeline runs in two modes over the same folder:

  * stills only  -> every still becomes a clip with a slow push-in (Ken Burns). This is a complete
                    film today, at zero cost, and it is what the repo ships.
  * stills + AI  -> a clip-01.mp4 rendered by render_ltx.py takes the place of shot-01.png.

Shots are ordered by filename, so shot-01, shot-02, clip-03 and so on interleave predictably.
"""
from __future__ import annotations

import argparse
import pathlib
import re
import shutil
import subprocess
import sys

FPS = 24
SHOT_SECONDS = 4.0
XFADE = 0.6


def ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        raise SystemExit("ffmpeg not found: pip install imageio-ffmpeg")


def shots(folder: pathlib.Path) -> list[pathlib.Path]:
    """Every shot in order. A clip beats a still with the same number."""
    by_number: dict[int, pathlib.Path] = {}
    for path in sorted(folder.glob("*")):
        match = re.match(r"(shot|clip)-(\d+)", path.name)
        if not match or path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".mp4"}:
            continue
        number = int(match.group(2))
        # a clip for the same shot number wins over its still
        if number in by_number and path.suffix.lower() != ".mp4":
            continue
        by_number[number] = path
    if not by_number:
        raise SystemExit(f"no shot-*.png or clip-*.mp4 in {folder}")
    return [by_number[k] for k in sorted(by_number)]


def still_to_clip(binary: str, still: pathlib.Path, out: pathlib.Path, width: int, height: int) -> None:
    """A still that slowly pushes in, so a photo does not read as a slideshow."""
    frames = int(SHOT_SECONDS * FPS)
    # zoompan wants an oversized source or the push turns to mush
    zoom = "z='min(zoom+0.0009,1.10)'"
    cmd = [
        binary, "-y", "-loglevel", "error",
        "-loop", "1", "-i", str(still),
        "-vf", f"scale={width * 2}:-1,zoompan={zoom}:d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={width}x{height}:fps={FPS},format=yuv420p",
        "-t", f"{SHOT_SECONDS}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", str(out),
    ]
    subprocess.run(cmd, check=True)


def normalise(binary: str, clip: pathlib.Path, out: pathlib.Path, width: int, height: int) -> None:
    """Any clip, one size and one frame rate, so the cut cannot drift."""
    cmd = [
        binary, "-y", "-loglevel", "error", "-i", str(clip),
        "-vf", f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},fps={FPS},format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", str(out),
    ]
    subprocess.run(cmd, check=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--shots", default=pathlib.Path(__file__).with_name("keyframes"), type=pathlib.Path)
    parser.add_argument("--clips", default=pathlib.Path(__file__).with_name("clips"), type=pathlib.Path)
    parser.add_argument("--out", default="film.mp4")
    parser.add_argument("--width", type=int, default=704)
    parser.add_argument("--height", type=int, default=480)
    parser.add_argument("--music", default=None, help="optional audio bed, looped and faded")
    args = parser.parse_args()

    binary = ffmpeg()
    merged = pathlib.Path("/tmp/zin-film-shots")
    if merged.exists():
        shutil.rmtree(merged)
    merged.mkdir(parents=True)

    pieces = []
    for folder in (args.shots, args.clips):
        if folder.is_dir():
            for path in shots(folder) if any(folder.iterdir()) else []:
                target = merged / path.name
                if target.exists() and path.suffix != ".mp4":
                    continue
                target.write_bytes(path.read_bytes())

    ordered = shots(merged)
    print(f"{len(ordered)} shot(s): " + ", ".join(p.name for p in ordered))

    parts = []
    for index, path in enumerate(ordered, 1):
        out = pathlib.Path(f"/tmp/zin-part-{index:02d}.mp4")
        if path.suffix.lower() == ".mp4":
            normalise(binary, path, out, args.width, args.height)
        else:
            still_to_clip(binary, path, out, args.width, args.height)
        parts.append(out)
        print(f"  {path.name} -> {out.name}")

    # one chain: progressive crossfades between every pair
    args_in: list[str] = []
    for part in parts:
        args_in += ["-i", str(part)]
    filters = []
    if len(parts) == 1:
        stream = "[0:v]"
    else:
        previous = "[0:v]"
        for index in range(1, len(parts)):
            offset = index * SHOT_SECONDS - index * XFADE
            label = f"[v{index}]"
            filters.append(f"{previous}[{index}:v]xfade=transition=fade:duration={XFADE}:offset={offset:.2f}{label}")
            previous = label
        stream = previous

    cmd = [binary, "-y", "-loglevel", "error", *args_in]
    if args.music:
        cmd += ["-stream_loop", "-1", "-i", str(args.music)]
        total = len(parts) * SHOT_SECONDS - (len(parts) - 1) * XFADE
        filters.append(f"{stream}format=yuv420p[vout]")
        cmd += [
            "-filter_complex", ";".join(filters),
            "-map", "[vout]", "-map", f"{len(parts)}:a",
            "-shortest", "-t", f"{total:.2f}",
            "-c:a", "aac", "-b:a", "160k", "-af", f"afade=t=in:st=0:d=0.8,afade=t=out:st={total - 1.2:.2f}:d=1.2",
        ]
    else:
        filters.append(f"{stream}format=yuv420p[vout]")
        cmd += ["-filter_complex", ";".join(filters), "-map", "[vout]"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "19", "-movflags", "+faststart", args.out]
    subprocess.run(cmd, check=True)

    size = pathlib.Path(args.out).stat().st_size / 1e6
    total = len(parts) * SHOT_SECONDS - (len(parts) - 1) * XFADE
    print(f"film: {args.out} · {total:.1f}s · {args.width}x{args.height} · {FPS}fps · {size:.2f} MB")


if __name__ == "__main__":
    main()
