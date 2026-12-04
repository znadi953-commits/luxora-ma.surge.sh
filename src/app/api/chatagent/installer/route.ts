/* /api/chatagent/installer?os=windows|mac|linux|iot-esp32
 * Génère les lanceurs natifs sans bordure pour installer l'application autonome « ChatAgent »
 * sur PC (Windows, macOS, Linux) ainsi que le pont matériel IoT (ESP32 / Raspberry Pi).
 * Sur Android, iOS et Smartwatch, l'installation passe directement par la PWA standalone `ChatAgent`.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const os = (url.searchParams.get("os") ?? "windows").toLowerCase();
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || url.origin;
  const appUrl = `${origin.replace(/\/$/, "")}/chat`;
  const slug = (url.searchParams.get("slug") ?? "atlas-demo").replace(/[^a-z0-9-]/gi, "");

  if (os === "windows") {
    const bat = `@echo off
:: ChatAgent — Installateur & Lanceur Bureau Windows (Mode App Native sans barre d'adresse)
title ChatAgent
set "APP_URL=${appUrl}"

:: Création automatique du raccourci "ChatAgent" sur le Bureau Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s=(New-Object -COM WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\\ChatAgent.lnk'); ^
   if (Test-Path 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe') { $s.TargetPath='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'; $s.Arguments='--app=${appUrl}'; } ^
   elseif (Test-Path 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe') { $s.TargetPath='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'; $s.Arguments='--app=${appUrl}'; } ^
   else { $s.TargetPath='${appUrl}'; } ^
   $s.Description='ChatAgent — Agent Universel'; $s.Save()" >nul 2>&1

:: Lancement immédiat en fenêtre native ChatAgent
if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%"
  exit /b 0
)
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%APP_URL%"
  exit /b 0
)
start "" "%APP_URL%"
`;
    return new Response(bat.replace(/\n/g, "\r\n"), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="ChatAgent-Windows.bat"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (os === "mac") {
    const cmd = `#!/bin/bash
# ChatAgent — Lanceur macOS (Mode Application autonome)
APP_URL="${appUrl}"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$APP_URL"
elif [ -d "/Applications/Brave Browser.app" ]; then
  open -na "Brave Browser" --args --app="$APP_URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$APP_URL"
else
  open "$APP_URL"
fi
`;
    return new Response(cmd, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="ChatAgent-Mac.command"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (os === "linux") {
    const desktop = `[Desktop Entry]
Version=1.0
Type=Application
Name=ChatAgent
Comment=ChatAgent — Usine d'Agents, Données Entreprise & Connecteurs
Exec=sh -c 'command -v google-chrome >/dev/null && exec google-chrome --app="${appUrl}" || command -v chromium >/dev/null && exec chromium --app="${appUrl}" || exec xdg-open "${appUrl}"'
Terminal=false
Categories=Utility;Network;Office;
`;
    return new Response(desktop, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="ChatAgent.desktop"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (os === "iot-esp32") {
    const py = `# ChatAgent — Pont Matériel IoT (MicroPython ESP32 / Raspberry Pi Pico W / Linux embarqué)
# Connecte n'importe quel capteur, caisse POS ou écran embarqué à votre agent d'entreprise.
import json
try:
    import urequests as requests
except ImportError:
    import requests

ENDPOINT = "${origin.replace(/\/$/, "")}/api/company-agents/${slug || "atlas-demo"}/ask"

def ask_chatagent(question: str) -> dict:
    res = requests.post(
        ENDPOINT,
        headers={"Content-Type": "application/json", "X-Device-Type": "iot"},
        data=json.dumps({"question": question, "device": "iot"})
    )
    data = res.json()
    res.close() if hasattr(res, "close") else None
    return data

if __name__ == "__main__":
    reply = ask_chatagent("Chno homa les tarifs disponibles lyoum ?")
    print("ChatAgent IoT ->", reply.get("answer"))
`;
    return new Response(py, {
      headers: {
        "Content-Type": "text/x-python; charset=utf-8",
        "Content-Disposition": `attachment; filename="chatagent-iot-${slug || "device"}.py"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return Response.json({
    ok: true,
    appName: "ChatAgent",
    targets: ["windows", "mac", "linux", "iot-esp32"],
    pwaManifest: "/manifest.webmanifest",
    watchModeUrl: `${appUrl}?watch=1`,
  });
}
