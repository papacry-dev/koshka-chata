#!/usr/bin/env bash
# Берёт свежий адрес quick-туннеля cloudflared из data/tunnel.log и пишет его в .env (PUBLIC_URL).
set -euo pipefail
cd "$(dirname "$0")/.."
for i in $(seq 1 60); do
  url=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' data/tunnel.log 2>/dev/null | tail -1 || true)
  [ -n "$url" ] && break
  sleep 1
done
[ -n "${url:-}" ] || { echo "tunnel URL not found" >&2; exit 1; }
sed -i "s|^PUBLIC_URL=.*|PUBLIC_URL=$url|" .env
echo "PUBLIC_URL=$url"
