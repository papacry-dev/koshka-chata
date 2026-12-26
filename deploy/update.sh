#!/usr/bin/env bash
# Забирает одобренные изменения из GitHub (ветка main) и перезапускает игру.
# Запускается таймером pet-update.timer раз в 2 минуты. Локальные несохранённые правки не трогает.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$HOME/.local/bin:$PATH"
branch=main
# Пакеты ставятся строго по lock-файлу. Без них игра работает, только сообщения идут без картинок.
install_deps() {
  if [ ! -f package-lock.json ]; then rm -rf node_modules; return 0; fi
  npm ci --omit=dev --no-audit --no-fund >/tmp/pet-update-npm.log 2>&1
}
deps_missing() { [ -f package-lock.json ] && grep -q '"node_modules/' package-lock.json && [ ! -e node_modules/.package-lock.json ]; }
# первый запуск после появления пакетов (их подтянул ещё старый скрипт) и повтор после неудачной установки
if deps_missing; then
  if install_deps; then systemctl --user restart pet-server.service; else echo "пакеты не установились, см. /tmp/pet-update-npm.log" >&2; fi
fi
git fetch -q origin "$branch"
[ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$branch")" ] && exit 0
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then echo "есть локальные правки — обновление пропущено" >&2; exit 0; fi
old=$(git rev-parse HEAD)
git merge -q --ff-only "origin/$branch" || { echo "main разошёлся с локальной веткой — нужна ручная правка" >&2; exit 1; }
deps_changed=0
git diff --quiet "$old" HEAD -- package-lock.json || deps_changed=1
rollback() {
  echo "$1 — откат на $old" >&2; git reset -q --hard "$old"
  if [ "$deps_changed" = 1 ]; then install_deps || echo "старые пакеты не восстановились" >&2; fi
  exit 1
}
if [ "$deps_changed" = 1 ]; then install_deps || rollback "пакеты не установились"; fi
npm test >/tmp/pet-update-test.log 2>&1 || rollback "тесты не прошли"
systemctl --user restart pet-server.service
echo "обновлено: $old → $(git rev-parse --short HEAD)"
