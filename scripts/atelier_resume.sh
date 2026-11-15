#!/usr/bin/env bash
# La course reprenable, vérifiée sans réseau, sans clé et sans base.
#
# Compile le dossier de l'atelier en CommonJS dans /tmp/atelier-unit et fait tourner
# scripts/atelier_resume.cjs : une course qu'on coupe au milieu, puis qu'on reprend, doit
#   · laisser « planifiee » les missions non lancées (donc reprenables),
#   · ne jamais relancer une mission déjà livrée,
#   · garder la même idée, le même identifiant de course, et le même reçu.
#
# Usage : bash scripts/atelier_resume.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="${TMPDIR:-/tmp}/atelier-unit"
rm -rf "$out"
"$root/node_modules/.bin/tsc" -p "$root/scripts/atelier-unit.tsconfig.json" >/dev/null 2>&1 || true
# (l'import de type @/i18n/lang n'est pas résolu ici ; le JS est tout de même émis)
ATELIER_UNIT="$out" node "$root/scripts/atelier_resume.cjs"
ATELIER_UNIT="$out" node "$root/scripts/atelier_trail.cjs"
ATELIER_UNIT="$out" node "$root/scripts/atelier_relevance.cjs"
