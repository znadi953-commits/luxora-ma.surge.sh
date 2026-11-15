#!/bin/sh
# Screenshots without root: Playwright's chromium needs nine libraries this container does not
# ship, so they are pulled as .debs and unpacked into /tmp/libs instead of installed.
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
LD_LIBRARY_PATH="$(find /tmp/libs -name '*.so*' -printf '%h\n' | sort -u | paste -sd:)"
export LD_LIBRARY_PATH
exec python3 "$(dirname "$0")/t147_agents.py" "$@"
