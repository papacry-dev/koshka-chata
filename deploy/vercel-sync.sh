#!/usr/bin/env bash
# Выкладывает саму игру (public/) на Vercel, а /api передаёт серверу на этом компьютере через туннель.
# Игроки ходят только на постоянный адрес Vercel (его же проверяет реклама Adsgram), адрес туннеля им не нужен.
# Передеплой — когда у туннеля новый адрес или поменялись файлы игры. Входит токеном VERCEL_TOKEN из .env или через `vercel login` этого пользователя.
# Команда — VERCEL_SCOPE (по умолчанию catterpiller).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$PATH"
get() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
token=$(get VERCEL_TOKEN); url=$(get PUBLIC_URL); project=$(get VERCEL_PROJECT); project=${project:-koshka-chata}; scope=$(get VERCEL_SCOPE); scope=${scope:-catterpiller}
[ -n "$url" ] || exit 0
auth=(--scope "$scope"); [ -n "$token" ] && auth+=(--token "$token")
key="$url $(git rev-parse HEAD 2>/dev/null) $(git status --porcelain -- public scripts/vercel-front.js | md5sum | cut -c1-8)"
[ "$(cat data/vercel-url 2>/dev/null || true)" = "$key" ] && [ "${1:-}" != "--force" ] && exit 0
site="data/vercel/$project"   # папка с именем проекта: там же Vercel хранит .vercel/project.json
mkdir -p "$site"
rm -f "$site/index.html"   # старая страница-переадресация
node --no-warnings scripts/vercel-front.js "$url" "$site" >/dev/null
VERCEL=$(command -v vercel || echo /home/charness/.nvm/versions/node/v22.24.0/bin/vercel)
for i in 1 2 3; do
  if out=$(cd "$site" && timeout 120 "$VERCEL" deploy --prod --yes "${auth[@]}" 2>&1); then
    echo "$key" > data/vercel-url
    echo "Vercel → $url"
    exit 0
  fi
  echo "vercel deploy failed (try $i): $(echo "$out" | tail -2)" >&2
  sleep 10
done
exit 1
