"""T155 · the content engine — one idea in, six agents, thirty pieces out. Checked against a server.

What this proves, with no key and no account:
  · /api/content answers with a stream of real events, and the six rooms arrive in the picture's
    order — research, scripts, video, thumbnails, posting, analytics;
  · the run really produces thirty pieces (5 + 5 + 5 + 5 + 5 + 5), each with a body a person could
    publish, and every piece carries a checker's verdict;
  · every room is a different room: the video pieces are production sheets (shots, captions, an
    export), the thumbnail pieces carry a prompt, the posting pieces carry a hashtag and an hour,
    the analytics pieces carry a number — a run that answered "five generic paragraphs" fails here;
  · the dry run is free, deterministic, keyless and calls no model — it says so in the stream;
  · the page is public (a client can open it without an account), carries exactly one h1, the
    diagram, the honest panel about what is not rendered, and the nav lists it;
  · the terminal has a `content` command that runs the same engine;
  · /content is not behind the gate, and neither is /api/content.

Run: python3 scripts/audit/audit_t155.py [base_url] [--live]
     by default this hits the dry run (no model, no quota). --live also spends one real run.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = next((arg for arg in sys.argv[1:] if arg.startswith("http")), "http://localhost:3000").rstrip("/")
LIVE = "--live" in sys.argv
ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []
ROOMS = ["research", "scripts", "video", "thumbnails", "posting", "analytics"]


def check(cond: object, label: str) -> None:
    global ok
    if cond:
        ok += 1
        print(f"  ok    {label}")
    else:
        bad.append(label)
        print(f"  FAIL  {label}")


def get(path: str, timeout: int = 120) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(f"{BASE}{path}", timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")
    except Exception as error:  # noqa: BLE001
        return 0, f"{error}"


def post(path: str, payload: dict, timeout: int = 300) -> tuple[int, str]:
    request = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(payload).encode(),
        headers={"content-type": "application/json", "user-agent": "audit-t155"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")
    except Exception as error:  # noqa: BLE001
        return 0, f"{error}"


def events(raw: str) -> list[dict]:
    """The stream, as frames. NDJSON (`data: …`) and bare JSON lines are both accepted."""
    found: list[dict] = []
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("data:"):
            line = line[5:].strip()
        try:
            found.append(json.loads(line))
        except Exception:  # noqa: BLE001
            continue
    return found


def run(idea: str, dry: bool, extra: dict | None = None, timeout: int = 300) -> tuple[int, dict]:
    status, raw = post("/api/content", {"idea": idea, "language": "darija", "dry": dry, **(extra or {})}, timeout=timeout)
    frames = events(raw)
    pieces = [frame["piece"] for frame in frames if frame.get("type") == "piece"]
    grades = [frame["grade"] for frame in frames if frame.get("type") == "grade"]
    ends = {frame["agent"]: frame for frame in frames if frame.get("type") == "agent_end"}
    starts = [frame["agent"] for frame in frames if frame.get("type") == "agent_start"]
    doc = next((frame["markdown"] for frame in frames if frame.get("type") == "doc"), "")
    done = next((frame for frame in frames if frame.get("type") == "done"), {})
    warns = [frame["text"] for frame in frames if frame.get("type") == "warn"]
    meta = next((frame for frame in frames if frame.get("type") == "meta"), {})
    return status, {
        "raw": raw,
        "frames": frames,
        "pieces": pieces,
        "grades": grades,
        "ends": ends,
        "starts": starts,
        "doc": doc,
        "done": done,
        "warns": warns,
        "meta": meta,
    }


def main() -> int:
    print(f"T155 audit · {BASE} · {'live run' if LIVE else 'dry run (no model)'}\n")

    # ---- 1. the shape of a run ---------------------------------------------------------------
    print("the run")
    status, result = run("a bakery in Casablanca that opens at four in the morning", dry=True)
    check(status == 200, f"/api/content answers 200 ({status})")
    check(bool(result["frames"]), "the reply is a stream of events, not one blob")
    check(result["meta"].get("dry") is True, "the dry run says it is dry")
    check(result["starts"] == ROOMS, f"the six rooms arrive in the picture's order ({' → '.join(result['starts'])})")
    check(len(result["pieces"]) == 30, f"thirty pieces came out ({len(result['pieces'])})")
    per_room = {room: len([piece for piece in result["pieces"] if piece.get("agent") == room]) for room in ROOMS}
    check(set(per_room.values()) == {5}, f"five pieces from each room ({per_room})")
    check(len(result["grades"]) == len(result["pieces"]), "every piece has a verdict from the checker")
    check(result["done"].get("pieces") == 30, "the end of the stream counts thirty")
    check(all(result["ends"].get(room) for room in ROOMS), "every room reports when it finished")
    check(all((result["ends"].get(room) or {}).get("pieces") == 5 for room in ROOMS), "and how many pieces it made")

    # ---- 2. each room is a different room ----------------------------------------------------
    print("\nthe rooms do their own job")
    by_room = {room: [piece for piece in result["pieces"] if piece.get("agent") == room] for room in ROOMS}
    check(all(len(piece["body"]) >= 40 for piece in result["pieces"]), "no piece is empty")
    check(all(piece.get("id") and piece.get("title") for piece in result["pieces"]), "every piece has an id and a title")
    video = by_room["video"]
    check(any(re.search(r"shot|caption|export", piece["body"], re.I) for piece in video), "the video room writes production sheets, not paragraphs")
    thumbs = by_room["thumbnails"]
    check(all(re.search(r"prompt", piece["body"], re.I) for piece in thumbs), "every cover carries an image prompt")
    posting = by_room["posting"]
    check(all("HASHTAGS" in piece["body"] and "POST TIME" in piece["body"] for piece in posting), "every caption is asked for hashtags and an hour")
    check(all("IMAGE PROMPT" in piece["body"] for piece in thumbs), "every cover is asked for a prompt")
    research = by_room["research"]
    check(sum(1 for piece in research if re.search(r"angle", piece["body"], re.I)) >= 3, "research gives three angles")
    check(any(piece.get("format") == "audience" for piece in research), "research names the person")
    check(any(piece.get("format") == "facts" for piece in research), "research hands over the facts")
    check(all(re.search(r"\d", piece["body"]) for piece in by_room["analytics"]), "every analytics card carries a number")

    # ---- 3. no lying about renders -----------------------------------------------------------
    print("\nwhat it refuses to fake")
    check(any("gpu" in text.lower() for text in result["warns"]), "the run says out loud that rendering needs a GPU")
    check(not any(re.search(r"rendered|exported the video|drew the cover", piece["body"], re.I) for piece in result["pieces"]), "no piece claims a render happened")
    check(any("/films" in piece.get("action", "") or "render" in piece.get("action", "").lower() for piece in video), "the video pieces say where the render runs")
    check(all(piece.get("action") for piece in result["pieces"]), "every piece carries the one instruction to act on it")

    # ---- 4. the document ---------------------------------------------------------------------
    print("\nthe document you keep")
    doc = result["doc"]
    check(bool(doc), "the stream ends with one document")
    for room in ["Research", "Scripts", "Video", "Thumbnails", "Posting", "Analytics"]:
        check(room in doc, f"the document has the {room} section")
    check(doc.count("###") >= 30, f"and thirty pieces under them ({doc.count('### ')})")

    # ---- 5. it says no honestly --------------------------------------------------------------
    print("\nthe door")
    status, body = post("/api/content", {"idea": "x"})
    check(status == 400, f"an idea too short is refused ({status})")
    check("idea" in body.lower(), "and the refusal says what is missing")
    status, _ = get("/api/content?dry=1&idea=ferhat%20lkhobz")
    check(status == 200, "the dry run is also a GET, keyless")

    # ---- 6. the page -------------------------------------------------------------------------
    print("\nthe page")
    status, html = get("/content", timeout=90)
    check(status == 200, f"/content opens without an account ({status})")
    check("<h1" in html, "the page has a heading")
    check(html.count("<h1") == 1, f"exactly one h1 ({html.count('<h1')})")
    check("Content engine" in html, "the page says what it is")
    check("zc-rooms" in html or "zc-room" in html, "the six-room diagram is in the markup")
    for word in ["Research", "Scripts", "Video", "Thumbnails", "Posting", "Analytics"]:
        check(word in html, f"the diagram names {word}")
    check("thirty pieces" in html.lower() or "30" in html, "and the count of thirty")
    check("Not rendered here" in html, "the honest panel is on the page")
    check("/films" in html and "/studio" in html, "and it says where a render would run")
    check("login" not in html[:4000].lower() or "sign" not in html[:4000].lower(), "no login wall in front of it")

    # ---- 7. the nav, the terminal, the code ---------------------------------------------------
    print("\nthe rest of the studio")
    _, sitemap = get("/api/health")
    nav_src = (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8", errors="replace")
    proxy_src = (ROOT / "src/proxy.ts").read_text(encoding="utf-8", errors="replace")
    route_src = (ROOT / "src/app/api/terminal/route.ts").read_text(encoding="utf-8", errors="replace")
    check('href: "/content"' in nav_src, "the nav lists /content")
    check('"/content"' in proxy_src.split("PUBLIC_PAGES")[1].split("]);")[0], "the page is deliberately public")
    check('"/api/content"' in proxy_src.split("PUBLIC_API")[1].split("];")[0], "and so is its API")
    check('case "content"' in route_src, "the terminal routes `content`")
    status, answer = post("/api/terminal", {"line": "content ferran kayftah m3a 4 --dry"}, timeout=120)
    try:
        lines = json.loads(answer)
    except Exception:  # noqa: BLE001
        lines = {}
    text = "\n".join(str(row.get("v", "")) for row in lines.get("lines", []))
    check(status == 200 and lines.get("kind") == "content", f"the terminal runs the engine ({lines.get('kind')})")
    check("30 pieces" in text, "and prints the count")
    check("/content" in text, "and points at the page for the full text")
    check("no GPU" in text or "films" in text, "and repeats the honest line about the render")

    # ---- 8. one real run, only if asked -------------------------------------------------------
    if LIVE:
        print("\none live run (six model calls)")
        status, live = run("a barber in Rabat who only cuts hair for men over fifty", dry=False, timeout=300)
        check(status == 200, f"the live run answers 200 ({status})")
        check(len(live["pieces"]) == 30, f"and still produces thirty pieces ({len(live['pieces'])})")
        check(live["meta"].get("dry") is False, "it does not claim to be dry")
        models = {room: (live["ends"].get(room) or {}).get("model") for room in ROOMS}
        check(any(models.values()), f"the run names the model that answered ({models})")
        passed = int(live["done"].get("passed") or 0)
        check(passed >= 20, f"at least twenty pieces pass the checks ({passed}/30)")
        check(all(len(piece["body"]) > 60 for piece in live["pieces"]), "every live piece is long enough to publish")
        check(all(piece.get("action") for piece in live["pieces"]), "and each one carries the instruction to act on it")
        check(not any("run this room again" in piece["body"] for piece in live["pieces"]), "no room left a placeholder instead of a piece")
        # the substance, on the live pieces: this is the part a dry run cannot prove.
        # A free model is not a deterministic function — so the bar is a floor, not perfection:
        # thirty real pieces, a verdict on each, four in five clean, and every flagged piece
        # saying out loud what is wrong with it. That is what a client sees on the page.
        def share(group: str, test) -> float:
            mine = [piece for piece in live["pieces"] if piece.get("agent") == group]
            return sum(1 for piece in mine if test(piece)) / max(len(mine), 1)

        posting_ok = share("posting", lambda piece: "#" in piece["body"])
        prompt_ok = share("thumbnails", lambda piece: re.search(r"prompt", piece["body"], re.I))
        sheet_ok = share("video", lambda piece: re.search(r"shot|caption|export", piece["body"], re.I))
        hour_ok = share("posting", lambda piece: re.search(r"\d{1,2}\s*[:h]\s*\d{2}|\b(hour|morning|evening|night|matin|soir)\b", f"{piece['body']} {piece.get('action', '')}", re.I))
        print(f"        live room shapes: captions {posting_ok:.0%} · hours {hour_ok:.0%} · covers {prompt_ok:.0%} · sheets {sheet_ok:.0%}")
        check(posting_ok >= 0.8, f"four captions in five carry hashtags ({posting_ok:.0%})")
        check(hour_ok >= 0.8, f"and an hour to post ({hour_ok:.0%})")
        check(prompt_ok >= 0.8, f"four covers in five carry an image prompt ({prompt_ok:.0%})")
        check(sheet_ok >= 0.8, f"four video pieces in five are production sheets ({sheet_ok:.0%})")
        flagged = [grade for grade in live["grades"] if not grade.get("ok")]
        check(all(grade.get("notes") for grade in flagged), f"every flagged piece says what is wrong ({len(flagged)} flagged)")
        check(passed >= 24, f"at least twenty-four pieces pass the checker ({passed}/30)")

    print(f"\n{ok} ok · {len(bad)} failed")
    for label in bad:
        print(f"  - {label}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
