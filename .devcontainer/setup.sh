#!/usr/bin/env bash
# Zin — what the local kit needs, installed in a Codespace (or any Debian box).
# Free and keyless: every line below is a package, not a sign-up.
set -u

echo "▶ apt: nmap, ffmpeg, jq, ripgrep"
sudo apt-get update -qq
sudo apt-get install -y -qq nmap ffmpeg jq ripgrep whois dnsutils >/dev/null

echo "▶ python: requests, rich, dnspython, beautifulsoup4, yt-dlp"
python3 -m pip install --quiet --upgrade pip
python3 -m pip install --quiet requests rich dnspython beautifulsoup4 yt-dlp

echo "▶ sqlmap (the one in apt is old; the git one is the maintained one)"
if [ ! -d "$HOME/sqlmap" ]; then git clone --depth 1 https://github.com/sqlmapproject/sqlmap "$HOME/sqlmap" >/dev/null 2>&1; fi

cat <<'TXT'

✔ ready. What works here, and what does not:

  works     nmap (own hosts only), whois/dig, ffmpeg, yt-dlp, jq, rg, sqlmap, python + requests
  not here  ComfyUI, LocalAI, Metasploit's full stack, anything that wants a GPU or 10 GB of models
            — those need your own machine, and the /tools page says so instead of pretending

  the rule that does not move: scan a network you own, or a lab. Not somebody else's.
TXT
