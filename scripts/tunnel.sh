#!/bin/sh
# Keep one public address for the studio, in a sandbox where every tunnel eventually dies.
#
#   sh scripts/tunnel.sh            # the whole studio, http://bore.pub:34871
#   sh scripts/tunnel.sh 8080 34872 # anything else that can bind a port
#
# bore is a raw TCP relay: no account, no edge to lose, and the port can be asked for, so the
# URL survives a restart of the client. The loop below is the whole trick — when the connection
# drops the client exits, and it comes back on the same port a second later.
LOCAL_PORT="${1:-3000}"
PUBLIC_PORT="${2:-34871}"
while :; do
  printf '%s reconnecting %s -> bore.pub:%s\n' "$(date -u +%H:%M:%S)" "$LOCAL_PORT" "$PUBLIC_PORT"
  bore local "$LOCAL_PORT" --to bore.pub --port "$PUBLIC_PORT"
  sleep 3
done
