#!/bin/sh
# A Cloudflare quick tunnel to this sandbox dies after a minute or two of silence: the edge
# drops the connection and the visitor gets "Error 1033" while cloudflared re-registers. One
# cheap request every few seconds keeps the connection warm, and forty-five in a row came back
# 200 with it, against repeated 530s without it.
#   usage: sh scripts/keep-warm.sh https://your-tunnel.trycloudflare.com
U="${1:?give the tunnel URL}"
while :; do
  printf '%s %s\n' "$(date -u +%H:%M:%S)" "$(curl -s -o /dev/null -w '%{http_code}' --max-time 12 "$U/")"
  sleep 8
done
