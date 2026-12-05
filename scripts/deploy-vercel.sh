#!/bin/sh
# Deploy this workspace to Vercel production.
#
#   VERCEL_TOKEN=... sh scripts/deploy-vercel.sh            # deploy to the linked project
#   VERCEL_TOKEN=... PROJECT=luxora-studio-blush sh scripts/deploy-vercel.sh
#
# The token is read from the environment only; it is never written to disk and never committed
# (`.env.local` is git-ignored).
set -e
[ -n "$VERCEL_TOKEN" ] || { echo "set VERCEL_TOKEN first (vercel.com/account/tokens)"; exit 1; }
cd "$(dirname "$0")/.."

echo "== who is this token?"
curl -s -H "Authorization: Bearer $VERCEL_TOKEN" https://api.vercel.com/v2/user \
  | python3 -c 'import json,sys; d=json.load(sys.stdin)["user"]; print("user:", d.get("username") or d.get("email"))'

echo "== projects on the account"
curl -s -H "Authorization: Bearer $VERCEL_TOKEN" "https://api.vercel.com/v9/projects?limit=100" \
  | python3 -c 'import json,sys
d=json.load(sys.stdin).get("projects",[])
for p in d: print(" ", p["name"], "->", (p.get("latestDeployments") or [{}])[0].get("url",""))'

echo "== deploying"
npx --yes vercel@latest deploy --prod --yes --token "$VERCEL_TOKEN" ${PROJECT:+--name "$PROJECT"}

# NOTE: this project pins its production aliases manually (autoAssignCustomDomains=false), so a
# "Ready" --prod deployment does NOT move the public domains by itself. Move them explicitly,
# otherwise clients keep seeing the previous build (this is what caused the "زر ما بانش" report).
echo "== moving public aliases to the new production deployment"
NEW_URL=$(npx --yes vercel@latest ls luxora-studio --prod --token "$VERCEL_TOKEN" 2>/dev/null | grep -oE 'luxora-studio-[a-z0-9]+-abdelkarim2\.vercel\.app' | head -1)
if [ -n "$NEW_URL" ]; then
  npx --yes vercel@latest alias set "$NEW_URL" luxora-studio-blush.vercel.app --token "$VERCEL_TOKEN"
else
  echo "warn: could not resolve the new production URL; move the aliases manually:"
  echo "  vercel alias set <new-deployment-url> luxora-studio-blush.vercel.app"
fi
