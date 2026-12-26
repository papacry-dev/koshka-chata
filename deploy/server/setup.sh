#!/usr/bin/env bash
# One-time setup of a clean Ubuntu 24.04 / Debian 12+ server. Run as root: ./setup.sh api.example.com
# The bot is NOT started: first move .env and the database (docs/how-to/move-server.md).
set -euo pipefail
host=${1:?address of this server, e.g. api.example.com or 1-2-3-4.sslip.io}
[[ $host =~ ^[A-Za-z0-9.-]+$ ]] || { echo "bad address: $host" >&2; exit 1; }
repo=https://github.com/papacry-dev/koshka-chata.git
export DEBIAN_FRONTEND=noninteractive
apt-get update -q && apt-get install -yq git curl caddy ufw unattended-upgrades

if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' 2>/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource.sh && bash /tmp/nodesource.sh
  apt-get install -yq nodejs
fi

id koshka >/dev/null 2>&1 || useradd --create-home --shell /bin/bash koshka
as() { runuser -u koshka -- env HOME=/home/koshka XDG_RUNTIME_DIR="/run/user/$(id -u koshka)" "$@"; }
app=/home/koshka/app
[ -d "$app/.git" ] || as git clone -q "$repo" "$app"
[ ! -f "$app/package-lock.json" ] || (cd "$app" && as npm ci --omit=dev --no-audit --no-fund)
as mkdir -p "$app/data" /home/koshka/backups /home/koshka/.config/systemd/user
for f in "$(dirname "$0")"/*.service "$(dirname "$0")"/*.timer; do
  install -o koshka -g koshka -m 644 "$f" /home/koshka/.config/systemd/user/
done

# Only the game's own port behind HTTPS; 8080 stays closed to the outside.
printf '%s {\n\treverse_proxy 127.0.0.1:8080\n}\n' "$host" > /etc/caddy/Caddyfile
systemctl enable caddy && systemctl restart caddy
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable

loginctl enable-linger koshka
systemctl start "user@$(id -u koshka).service"
as systemctl --user daemon-reload
echo "Готово. Дальше: перенести .env и базу, потом ./start.sh (docs/how-to/move-server.md)."
