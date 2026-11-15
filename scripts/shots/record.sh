#!/bin/sh
# Same library trick as run.sh, then record, then convert to mp4 and cut a poster frame.
set -eu
if [ ! -d /tmp/libs ]; then
  mkdir -p /tmp/debs /tmp/libs
  cd /tmp/debs
  for p in libnspr4 libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libatspi2.0-0t64 \
           libasound2t64 libxdamage1 libxkbcommon0; do
    apt-get download "$p" >/dev/null 2>&1 || echo "could not fetch $p"
  done
  for d in *.deb; do dpkg-deb -x "$d" /tmp/libs; done
fi
export LD_LIBRARY_PATH="$(find /tmp/libs -name '*.so*' -printf '%h\n' | sort -u | paste -sd:)"
DIR="$(dirname "$0")"
python3 "$DIR/t147_recording.py" "$@"
FF="$(python3 -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())')"
WEBM="$(dirname "$DIR")/../reports/shots/t147-agent-team.webm"
MP4="$(dirname "$DIR")/../reports/shots/t147-agent-team.mp4"
"$FF" -y -loglevel error -i "$WEBM" -vf "fps=24,scale=1280:-2" -c:v libx264 -preset slow -crf 24 \
  -pix_fmt yuv420p -movflags +faststart "$MP4"
"$FF" -y -loglevel error -ss 9 -i "$WEBM" -frames:v 1 "$(dirname "$DIR")/../reports/shots/t147-agent-team-poster.png"
ls -la "$MP4"
