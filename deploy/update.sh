#!/usr/bin/env bash
# Забирает одобренные изменения из GitHub (ветка main) и перезапускает игру.
# Запускается таймером pet-update.timer раз в 2 минуты. Локальные несохранённые правки не трогает.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$HOME/.local/bin:$PATH"
branch=main
git fetch -q origin "$branch"
[ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$branch")" ] && exit 0
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then echo "есть локальные правки — обновление пропущено" >&2; exit 0; fi
old=$(git rev-parse HEAD)
git merge -q --ff-only "origin/$branch" || { echo "main разошёлся с локальной веткой — нужна ручная правка" >&2; exit 1; }
if ! npm test >/tmp/pet-update-test.log 2>&1; then
  echo "тесты не прошли — откат на $old" >&2; git reset -q --hard "$old"; exit 1
fi
systemctl --user restart pet-server.service
echo "обновлено: $old → $(git rev-parse --short HEAD)"
