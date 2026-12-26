#!/usr/bin/env bash
# Передеплоивает страницу-переадресацию на Vercel (постоянный адрес для @BotFather),
# когда у туннеля новый адрес. Входит токеном VERCEL_TOKEN из .env или через `vercel login` этого пользователя.
# Команда — VERCEL_SCOPE (по умолчанию catterpiller).
set -euo pipefail
cd "$(dirname "$0")/.."
get() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
token=$(get VERCEL_TOKEN); url=$(get PUBLIC_URL); project=$(get VERCEL_PROJECT); project=${project:-koshka-chata}; scope=$(get VERCEL_SCOPE); scope=${scope:-catterpiller}
[ -n "$url" ] || exit 0
auth=(--scope "$scope"); [ -n "$token" ] && auth+=(--token "$token")
[ "$(cat data/vercel-url 2>/dev/null || true)" = "$url" ] && [ "${1:-}" != "--force" ] && exit 0
site="data/vercel/$project"   # папка с именем проекта: там же Vercel хранит .vercel/project.json
mkdir -p "$site"
cp deploy/vercel/vercel.json "$site/"
sed "s|__URL__|$url|" deploy/vercel/index.html > "$site/index.html"
VERCEL=$(command -v vercel || echo /home/charness/.nvm/versions/node/v22.24.0/bin/vercel)
for i in 1 2 3; do
  if out=$(cd "$site" && timeout 120 "$VERCEL" deploy --prod --yes "${auth[@]}" 2>&1); then
    echo "$url" > data/vercel-url
    echo "Vercel → $url"
    exit 0
  fi
  echo "vercel deploy failed (try $i): $(echo "$out" | tail -2)" >&2
  sleep 10
done
exit 1
