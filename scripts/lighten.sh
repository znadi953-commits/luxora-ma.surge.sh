#!/bin/sh
# Keep the workspace under the snapshot budget (128 MB / 10 000 files).
# Everything this removes is re-creatable: the browser libraries, the screenshots the audit makes,
# the runtime databases of a reference clone. Nothing of Zin's own code is touched.
set -e
cd "$(dirname "$0")/.." || exit 1

# 1. Chromium's shared libraries (38 MB) live in /tmp, never in the snapshot
[ -d .libs ] && rm -rf .libs

# 2. the audit writes a screenshot a run: keep the newest of each name, as a JPEG
python3 - <<'PY'
import os
from PIL import Image
shots = "reports/shots"
if os.path.isdir(shots):
    for name in os.listdir(shots):
        path = os.path.join(shots, name)
        if not os.path.isfile(path) or not name.lower().endswith(".png"):
            continue
        try:
            image = Image.open(path).convert("RGB")
        except Exception:
            continue
        if image.width > 1400:
            image = image.resize((1400, round(image.height * 1400 / image.width)), Image.LANCZOS)
        target = os.path.splitext(path)[0] + ".jpg"
        image.save(target, "JPEG", quality=82, optimize=True)
        os.remove(path)
print("screenshots: PNG → JPEG")
PY

# 3. the project's git objects: a pack, not a thousand loose files
[ -d open-higgsfield/.git ] && (cd open-higgsfield && git gc --prune=now --quiet || true)

# 4. a reference clone keeps its source, not its database or its screenshots
rm -rf freellmapi/server/data freellmapi/repo-assets 2>/dev/null || true
[ -d freellmapi/.git ] && rm -rf freellmapi/.git
[ -d omniroute-src/.git ] && rm -rf omniroute-src/.git

echo "workspace: $(du -sh --exclude=node_modules --exclude=.npm --exclude=.cache . | cut -f1)"
