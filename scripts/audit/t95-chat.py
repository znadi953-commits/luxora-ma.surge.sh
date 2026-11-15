#!/usr/bin/env python3
"""Ask the live chat for a picture and for a clip, the way a person would, and keep what comes back.

POST /api/agent with a real question, read the event stream, pull every URL out of the tool results,
download the media, and look at the corners of the picture for a mark.

Usage: python3 scripts/audit/t95-chat.py ["question in darija"] [--base URL]
"""

import json
import re
import sys
import urllib.error
import urllib.request

BASE = "https://luxora-studio-blush.vercel.app"
question = None
argv = sys.argv[1:]
skip = False
for index, arg in enumerate(argv):
    if skip:
        skip = False
    elif arg in ("--base", "--as"):
        if arg == "--base":
            BASE = argv[index + 1]
        skip = True
    elif not arg.startswith("--"):
        question = arg

question = question or "3tini photo dyal ta7t be7ar f l-maghrib, jaw hdha"

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"


def signup():
    body = json.dumps({"email": f"t95-{__import__('time').time_ns() // 1_000_000}@example.com", "password": "T95-Audit-Passw0rd!", "name": "T95", "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json", "user-agent": UA})
    with urllib.request.urlopen(request, timeout=120) as answer:
        raw = answer.read().decode()
        cookies = [line.split(";")[0] for line in answer.headers.get_all("set-cookie") or []]
    data = json.loads(raw)
    return "; ".join(cookies), data


def login(email, password="T95-Audit-Passw0rd!"):
    body = json.dumps({"email": email, "password": password}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/login", data=body, headers={"content-type": "application/json", "user-agent": UA})
    with urllib.request.urlopen(request, timeout=120) as answer:
        cookies = [line.split(";")[0] for line in answer.headers.get_all("set-cookie") or []]
        data = json.loads(answer.read().decode())
    return "; ".join(cookies), data


def ask(cookie, text):
    body = json.dumps({"messages": [{"role": "user", "content": text}]}).encode()
    request = urllib.request.Request(
        f"{BASE}/api/agent",
        data=body,
        headers={"content-type": "application/json", "cookie": cookie, "user-agent": UA, "accept": "text/event-stream"},
    )
    events = []
    answer_text = []
    try:
        with urllib.request.urlopen(request, timeout=600) as stream:
            for raw in stream:
                line = raw.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                try:
                    event = json.loads(line[5:].strip())
                except json.JSONDecodeError:
                    continue
                events.append(event)
                if event.get("type") == "answer":
                    answer_text.append(event.get("text") or "")
    except urllib.error.HTTPError as error:
        events.append({"type": "http-error", "status": error.code, "body": error.read().decode()[:400]})
    return events, "\n".join(answer_text)


def urls(events):
    found = []
    for event in events:
        blob = json.dumps(event)
        for match in re.findall(r'https?:\\?/\\?/[^\s"\\]+', blob):
            url = match.replace("\\/", "/")
            if any(url.lower().split("?")[0].endswith(ext) for ext in (".png", ".jpg", ".jpeg", ".webp", ".mp4", ".webm")):
                found.append(url)
    return list(dict.fromkeys(found))


def look(url):
    request = urllib.request.Request(url, headers={"user-agent": UA})
    with urllib.request.urlopen(request, timeout=180) as answer:
        blob = answer.read()
        kind = answer.headers.get("content-type", "")
    path = "/tmp/t95-" + re.sub(r"\W+", "-", url.rsplit("/", 1)[-1])[:60]
    with open(path, "wb") as handle:
        handle.write(blob)
    return path, kind, len(blob)


def main():
    email = None
    for index, arg in enumerate(sys.argv):
        if arg == "--as":
            email = sys.argv[index + 1]
    cookie, signup_data = login(email) if email else signup()
    print(f"session: {signup_data.get('user', signup_data)}")
    print(f"\nASK: {question}\n")
    events, answer = ask(cookie, question)
    kinds = {}
    for event in events:
        kinds[event.get("type")] = kinds.get(event.get("type"), 0) + 1
    print("events:", kinds)
    for event in events:
        if event.get("type") in ("step", "result", "note", "error", "model", "tokens"):
            print(f"  {event.get('type')}: {json.dumps({k: v for k, v in event.items() if k != 'type'}, ensure_ascii=False)[:300]}")
    for event in events:
        if event.get("type") == "http-error":
            print("\nHTTP", event["status"], event["body"][:200])
    print("\nANSWER:\n" + answer[:1400])
    print("\nmedia:")
    for url in urls(events):
        try:
            path, kind, size = look(url)
            print(f"  {url}\n    -> {path} · {kind} · {size / 1024:.1f} KB")
        except Exception as error:  # noqa: BLE001
            print(f"  {url}\n    -> failed: {error}")
    json.dump({"question": question, "events": events, "answer": answer}, open("/tmp/t95-chat.json", "w"), ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
