#!/usr/bin/env bash
# Lancer l'aperçu /montage (ou tout le site) dans la sandbox, sans le faire mourir.
#
# Pourquoi ce script existe : cette machine a 2 Go de mémoire. `next dev` compile à la demande, et
# quand un navigateur visite une dizaine de pages d'un coup, le processus dépasse ce que le noyau
# accorde et se fait tuer **sans message** — l'aperçu devient alors une page blanche, et on croit que
# le code est cassé alors que c'est le serveur qui n'est plus là. Deux limites suffisent :
#   · `--max-old-space-size` : Node ramasse ses déchets avant que le noyau ne le tue ;
#   · une seule page chaude à la fois : on pré-compile /montage, la page de travail.
#
#   bash scripts/serve-preview.sh          # port 3000, réseau ouvert (aperçu de la sandbox)
set -euo pipefail
PORT="${PORT:-3000}"
cd "$(dirname "$0")/.."
export PATH=/usr/bin:$PATH
export NODE_OPTIONS="--max-old-space-size=${NODE_OPTIONS_SIZE:-1100}"
echo "→ next dev sur 0.0.0.0:$PORT (plafond mémoire ${NODE_OPTIONS_SIZE:-1100} Mo)"
exec npx next dev -H 0.0.0.0 -p "$PORT"
