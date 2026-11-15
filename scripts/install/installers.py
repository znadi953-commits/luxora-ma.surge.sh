#!/usr/bin/env python3
"""Build Zin Copilot's Windows and Mac downloads — for real, out of this repo.

There is no Electron in this project and no code-signing certificate, so the honest thing to
ship is what actually works: a small launcher that opens Zin Copilot in its own app window
(`--app=`, no address bar, its own dock/taskbar entry) and falls back to the default browser.
The same folder is documented on /download, and the site itself installs as a PWA on both
systems, which is the path that gives a real icon and a real Start-menu / Dock entry.

    python3 scripts/build/installers.py

writes:

    public/download/zin-copilot-windows.zip
    public/download/zin-copilot-mac.zip
    src/download/installers.json          (the sizes and sha256 the page and the audit read)

It is deterministic on purpose: same source, same bytes, so a checksum on the page means
something and a rebuild is not a diff.
"""

from __future__ import annotations

import hashlib
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "download"
META = ROOT / "src" / "download"

VERSION = "1.9.0"
APP_URL = "https://luxora-studio-blush.vercel.app/agent"
ZIP_DATE = (2026, 10, 28, 0, 0, 0)

WINDOWS_LAUNCHER = f"""@echo off
rem Zin Copilot — Windows launcher
rem Opens Zin Copilot in its own app window when Edge or Chrome is installed,
rem and in your default browser otherwise. Nothing is installed, nothing is registered.
setlocal
set "ZIN_URL={APP_URL}?install=windows"

set "EDGE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"
set "CHROME=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"

if exist "%EDGE%" (
  start "" "%EDGE%" --app="%ZIN_URL%"
  exit /b 0
)
if exist "%CHROME%" (
  start "" "%CHROME%" --app="%ZIN_URL%"
  exit /b 0
)
start "" "%ZIN_URL%"
exit /b 0
"""

MAC_LAUNCHER = f"""#!/bin/bash
# Zin Copilot — Mac launcher.
# Opens Zin Copilot in its own app window when Chrome, Edge or Brave is installed,
# and in your default browser otherwise.
# If macOS refuses to run it: right-click → Open, or run  chmod +x "Zin Copilot.command"
URL="{APP_URL}?install=mac"
for APP in \\
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \\
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \\
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \\
  "$HOME/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
do
  if [ -x "$APP" ]; then
    exec "$APP" --app="$URL"
  fi
done
exec open "$URL"
"""

README = """ZIN COPILOT — {version}
{platform}
========================================

1. Unzip this folder somewhere you keep things (Desktop is fine).
2. Double-click: {launcher}
3. If macOS refuses it the first time ("cannot verify the developer"), right-click the
   file and choose Open, or run:  chmod +x "{launcher}"

That opens Zin Copilot at
    {url}

Nothing is installed on your machine: no service, no registry key, no login item.
The folder is a launcher, and you can delete it whenever you want.

TALK TO ZIN
-----------
- Press the mic and speak, or type in the box and press Enter. Both work.
- Zin answers out loud and shows every step it takes.
- The fox (Jmara) reacts while Zin listens, thinks and talks.

INSTALL IT AS A REAL APP (recommended, gives you an icon)
--------------------------------------------------------
{install_steps}

WHAT IT COSTS
-------------
Nothing. There is no card, no trial clock and no account needed for the free rungs.

Checksums and the changelog live on {site}/download
"""

WINDOWS_INSTALL = """    In Edge or Chrome: open the link below, then
      Edge   → ... menu → Apps → "Install this site as an app"
      Chrome → ... menu → Cast, save and share → "Install page as app"
    https://luxora-studio-blush.vercel.app/agent"""

MAC_INSTALL = """    In Chrome: open the link, then Chrome menu → "Install Zin Copilot…"
    In Safari 17+: File → "Add to Dock"
    https://luxora-studio-blush.vercel.app/agent"""

PLATFORMS = [
    {
        "id": "windows",
        "label": "Windows",
        "note": "Windows 10 and 11 · x64 and ARM64",
        "file": "zin-copilot-windows.zip",
        "launcher": "Zin Copilot.cmd",
        "readme": "README.txt",
        "install": WINDOWS_INSTALL,
        "body": WINDOWS_LAUNCHER,
        "mode": 0o644,
    },
    {
        "id": "mac",
        "label": "Mac",
        "note": "macOS 13 or newer · Apple silicon and Intel",
        "file": "zin-copilot-mac.zip",
        "launcher": "Zin Copilot.command",
        "readme": "README.txt",
        "install": MAC_INSTALL,
        "body": MAC_LAUNCHER,
        "mode": 0o755,
    },
]


def add(zf: zipfile.ZipFile, name: str, data: bytes, mode: int) -> None:
    info = zipfile.ZipInfo(name, date_time=ZIP_DATE)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = (0o100000 | mode) << 16
    info.create_system = 3
    zf.writestr(info, data)


def build(row: dict) -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    readme = README.format(
        version=VERSION,
        platform=row["note"],
        launcher=row["launcher"],
        url=APP_URL,
        install_steps=row["install"],
        site="https://luxora-studio-blush.vercel.app",
    )
    path = OUT / row["file"]
    with zipfile.ZipFile(path, "w") as zf:
        add(zf, row["launcher"], row["body"].replace("\n", "\r\n").encode(), row["mode"])
        add(zf, row["readme"], readme.replace("\n", "\r\n").encode(), 0o644)
    blob = path.read_bytes()
    return {
        "platform": row["id"],
        "label": row["label"],
        "note": row["note"],
        "file": row["file"],
        "href": f"/download/{row['file']}",
        "api": f"/api/download?platform={row['id']}",
        "launcher": row["launcher"],
        "bytes": len(blob),
        "sha256": hashlib.sha256(blob).hexdigest(),
        "entries": [row["launcher"], row["readme"]],
    }


def main() -> None:
    rows = [build(row) for row in PLATFORMS]
    META.mkdir(parents=True, exist_ok=True)
    payload = {"version": VERSION, "appUrl": APP_URL, "files": rows}
    (META / "installers.json").write_text(json.dumps(payload, indent=2) + "\n")
    for row in rows:
        print(f"{row['label']:<8} {row['file']:<26} {row['bytes']:>6} bytes  {row['sha256'][:16]}…")


if __name__ == "__main__":
    main()
