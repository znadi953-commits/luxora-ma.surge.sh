#!/bin/sh
# Chromium's shared libraries, rebuilt on demand (they are 38 MB and re-download in seconds).
set -e
mkdir -p /tmp/libs && cd /tmp/libs
apt-get download libnspr4 libnss3 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 \
  libpango-1.0-0 libcairo2 libdrm2 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libatspi2.0-0t64 \
  libasound2t64 libx11-6 libxcb1 libxext6 libxi6 libxtst6 libpangoft2-1.0-0 libharfbuzz0b libfreetype6 \
  libfontconfig1 libexpat1 libdbus-1-3 >/dev/null 2>&1
for f in *.deb; do dpkg-deb -x "$f" root/ 2>/dev/null; done
cd root/usr/lib/x86_64-linux-gnu
python3 - <<'PY'
import os, re
for name in os.listdir("."):
    m = re.match(r'^(lib[^.]+(?:-[0-9.]+)?\.so)(\.\d+)(\.\d+.*)?$', name)
    if m and not os.path.islink(name):
        link = m.group(1) + m.group(2)
        if not os.path.exists(link):
            os.symlink(name, link)
PY
echo "LD_LIBRARY_PATH=/tmp/libs/root/usr/lib/x86_64-linux-gnu"
