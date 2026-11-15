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
