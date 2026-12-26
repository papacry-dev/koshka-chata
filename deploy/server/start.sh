#!/usr/bin/env bash
# Start the game on the new server, as root. Run only after the old server is stopped:
# two copies with one bot token steal each other's messages.
set -euo pipefail
app=/home/koshka/app
as() { runuser -u koshka -- env HOME=/home/koshka XDG_RUNTIME_DIR="/run/user/$(id -u koshka)" "$@"; }
[ -s "$app/.env" ] || { echo "нет $app/.env" >&2; exit 1; }
[ -s "$app/data/game.db" ] || { echo "нет базы $app/data/game.db: без неё все кошки пропадут" >&2; exit 1; }
chown -R koshka:koshka "$app/.env" "$app/data" && chmod 600 "$app/.env"
as node --no-warnings "$app/scripts/backup.js" "$app/data/game.db" /home/koshka/backups
as systemctl --user enable --now pet-server.service pet-update.timer pet-backup.timer
for _ in $(seq 1 20); do curl -fsS localhost:8080/healthz && echo && exit 0; sleep 1; done
echo "игра не ответила: journalctl _UID=$(id -u koshka) -n 50" >&2; exit 1
