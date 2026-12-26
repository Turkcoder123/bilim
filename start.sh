#!/usr/bin/env bash
# BILIM Education Center — yerel web sunucusu (port 1234)
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
PORT=1234
ADDR="http://localhost:$PORT"

if command -v curl >/dev/null 2>&1 && curl -s -o /dev/null "$ADDR"; then
  echo "Sunucu zaten çalışıyor: $ADDR"
  echo "Durdurmak için: ./stop.sh"
  exit 0
fi

echo "BILIM Education Center yayında → $ADDR"
echo "Durdurmak için Ctrl+C (arka planda ise: ./stop.sh)"
if [ -f "$DIR/server.py" ]; then
  exec python3 "$DIR/server.py" "$PORT"
else
  exec python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$DIR"
fi
