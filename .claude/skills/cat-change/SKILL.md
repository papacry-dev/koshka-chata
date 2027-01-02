---
name: cat-change
description: Порядок любого изменения игры «Кошка чата» (тексты, вещи, породы, «мяу», привычки, мини-игры, баланс, экраны, исправления). Использовать перед тем, как менять src/, public/ или server.js.
---

# Изменение игры

Одна мысль на один pull request. Вторая мысль по дороге: запиши и сделай потом.

1. **Дух.** Прочитай `docs/spirit.md`, особенно «Настройки вкуса автора», и «Границы» в `AGENTS.md`.
   Что в списке «спросить», сначала спроси.
2. **Ветка** от свежего `main`:
   ```bash
   git fetch origin && git switch -c my-change origin/main
   ```
3. **Тест** сначала (рецепты в `docs/how-to/`), увидь красный, сделай изменение.
   Меняешь вид экрана: порядок в `docs/how-to/screen-design.md`.
4. **Проверки:** `npm test && npm run check`.
5. **DEV-проверка.** В отдельном терминале или фоном: `PORT=8094 scripts/dev.sh`. Принять кошку и состарить:
   ```bash
   H='x-dev-user: 1:A'; B=http://localhost:8094
   curl -s -H "$H" -d '{"chat":-100500,"random":true}' $B/api/create >/dev/null
   curl -s -H "$H" -d '{"chat":-100500,"days":6}' $B/api/dev/advance >/dev/null
   curl -s -H "$H" -d '{"chat":-100500,"kind":"door"}' $B/api/dev/meow >/dev/null
   curl -s -H "$H" "$B/api/dev/log?chat=-100500"   # что бот написал бы в чат
   ```
   Прочитай эти сообщения глазами игрока. Тексты проверь и на коте, и на кошке.
   Браузер: `http://localhost:8094/?dev=1&uid=1&name=A&chat=-100500`, второй игрок `uid=2`, панель 🧪.
6. **Скриншот** (`CHROME` это путь к Chrome или Chromium; `shots/` не в git):
   ```bash
   mkdir -p shots
   "$CHROME" --headless=new --screenshot="$PWD/shots/pet.png" --window-size=420,900 \
     --virtual-time-budget=5000 "http://localhost:8094/?dev=1&uid=1&name=A&chat=-100500"
   ```
   Открой картинку и посмотри. Останови свой DEV-сервер.
7. **Pull request** в `main`: что меняется для игрока, как проверено, скриншот, что не проверено.
   Новое для игрока: строка в `src/news.json` (день, одна-две простые фразы без техники, до 2 картинок JPEG в `public/news/`
   из DEV, без настоящих имён). В 20:00 бот выложит её в канал новостей.
   ```bash
   git push -u origin my-change && gh pr create --base main --fill   # описание потом: gh pr edit
   ```
   Не вливай сам: после вливания версия уходит живым игрокам.
