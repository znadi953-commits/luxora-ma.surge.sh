#!/bin/sh
# Push the complete Luxora Studio repository to GitHub safely without saving the token in .git/config.
#
#   GITHUB_TOKEN=ghp_... sh scripts/push-github.sh
#
set -e
[ -n "$GITHUB_TOKEN" ] || { echo "set GITHUB_TOKEN first (GitHub -> Settings -> Developer settings -> Personal access tokens)"; exit 1; }
cd "$(dirname "$0")/.."

ASKPASS_SCRIPT="$(mktemp)"
trap 'rm -f "$ASKPASS_SCRIPT"' EXIT
cat > "$ASKPASS_SCRIPT" <<'EOF'
#!/bin/sh
case "$1" in
  *Username*) echo "x-access-token" ;;
  *Password*) echo "$GITHUB_TOKEN" ;;
esac
EOF
chmod 700 "$ASKPASS_SCRIPT"

GIT_TERMINAL_PROMPT=0 GIT_ASKPASS="$ASKPASS_SCRIPT" git push -u origin main "$@"
echo "✔ Pushed main to https://github.com/znadi953-commits/luxora-ma.surge.sh.git"
