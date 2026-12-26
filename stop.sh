#!/usr/bin/env bash
# BILIM Education Center sunucusunu durdur (PID dosyası üzerinden)
PIDFILE="$HOME/.bilim-server.pid"

if [ -f "$PIDFILE" ]; then
  PID="$(cat "$PIDFILE")"
  if kill "$PID" 2>/dev/null; then
    echo "Sunucu durduruldu (PID $PID)."
  else
    echo "PID $PID ile çalışan süreç bulunamadı."
  fi
  rm -f "$PIDFILE"
else
  echo "PID dosyası yok: $PIDFILE"
  echo "Not: Ön planda çalışan sunucuyu Ctrl+C ile durdurabilirsin."
fi
