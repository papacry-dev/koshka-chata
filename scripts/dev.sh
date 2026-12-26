#!/usr/bin/env bash
# Local DEV server: no bot token, a fresh database in a temp dir. default port 8094; 8080 belongs to the live server
set -euo pipefail
cd "$(dirname "$0")/.."
dir=$(mktemp -d "${TMPDIR:-/tmp}/cat-dev.XXXXXX")
# empty values win over a real .env: src/config.js only fills variables that are unset
export DEV=1 BOT_TOKEN= PUBLIC_URL= STABLE_URL= DB_PATH="$dir/game.db"
export PORT="${PORT:-8094}" HATCH_WARMERS="${HATCH_WARMERS:-1}"
echo "database: $DB_PATH"
echo "open: http://localhost:$PORT/?dev=1&uid=1&name=Player&chat=-100500"
exec node --no-warnings server.js
