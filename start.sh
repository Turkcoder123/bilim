#!/usr/bin/env bash
# BILIM Education Center — ýerli (işläp dörediliş) serwer
#
#   ./start.sh                 # port 1234 (BILIM_PORT bilen üýtgedip bolýar)
#   BILIM_ENV=production ./start.sh
#
# Önümçilikde hökmany sazlamalaryň sanawy: .env.example
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${BILIM_PORT:-1234}"
ADDR="http://localhost:$PORT"
export BILIM_ENV="${BILIM_ENV:-development}"
export BILIM_HOST="${BILIM_HOST:-0.0.0.0}"

if command -v curl >/dev/null 2>&1 && curl -s -o /dev/null "$ADDR/api/health"; then
  echo "Sunucu zaten çalışıyor: $ADDR"
  echo "Durdurmak için: ./stop.sh"
  exit 0
fi

echo "BILIM Education Center yayında → $ADDR  (BILIM_ENV=$BILIM_ENV)"
echo "Durdurmak için Ctrl+C (arka planda ise: ./stop.sh)"
if [ -f "$DIR/server.py" ]; then
  exec python3 "$DIR/server.py" "$PORT"
else
  echo "server.py tapylmady — diňe statik faýllar berilýär (API işlemeýär)" >&2
  exec python3 -m http.server "$PORT" --bind "$BILIM_HOST" --directory "$DIR"
fi
