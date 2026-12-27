#!/data/data/com.termux/files/usr/bin/env bash
# Yerel ~/bilim'i sunucuya gönderir we servisi yeniden başlatır:
#   bash ~/bilim/deploy/push.sh
set -euo pipefail

SRC="$HOME/bilim"
HOST="${BILIM_HOST_SSH:-root@bilimvps}"
TMP="${TMPDIR:-$HOME/tmp}/bilim-push"
mkdir -p "$TMP"

echo "== paketleniyor (DB, uploads, açarlar hariç)"
tar -czf "$TMP/bilim-src.tgz" -C "$HOME" \
  --exclude='bilim/bilim.db' --exclude='bilim/bilim.db-wal' --exclude='bilim/bilim.db-shm' \
  --exclude='bilim/uploads' --exclude='bilim/ai.local.json' --exclude='bilim/mail.local.json' \
  --exclude='bilim/owner.local.json' --exclude='bilim/diag.log' \
  --exclude='bilim/codes.local.json' --exclude='*.local.json' \
  --exclude='bilim/__pycache__' bilim

echo "== yükleniyor"
scp -q "$TMP/bilim-src.tgz" "$HOST:/root/bilim-src.tgz"

echo "== açarlar → /etc/bilim.env (AI + SMTP)"
ENV_TMP="$TMP/bilim.env"
python3 - "$SRC" "$ENV_TMP" <<'PY'
import json, os, sys
src, out = sys.argv[1], sys.argv[2]
lines = []
try:
    ai = json.load(open(os.path.join(src, 'ai.local.json'), encoding='utf-8'))
    if ai.get('key'):
        lines.append('BILIM_AI_KEY=' + str(ai['key']))
except Exception:
    pass
try:
    m = json.load(open(os.path.join(src, 'mail.local.json'), encoding='utf-8'))
    if m.get('user') and m.get('password'):
        lines.append('BILIM_SMTP_HOST=' + str(m.get('host') or 'smtp.gmail.com'))
        lines.append('BILIM_SMTP_PORT=' + str(m.get('port') or 587))
        lines.append('BILIM_SMTP_USER=' + str(m['user']))
        lines.append('BILIM_SMTP_PASS=' + str(m['password']))
        lines.append('BILIM_MAIL_FROM=' + str(m.get('from') or m['user']))
except Exception:
    pass
try:
    own = json.load(open(os.path.join(src, 'owner.local.json'), encoding='utf-8'))
    val = own.get('owner') or own.get('emails') or ''
    if isinstance(val, list):
        val = ','.join(str(x) for x in val)
    if val:
        lines.append('BILIM_OWNER_EMAIL=' + str(val))
except Exception:
    pass
open(out, 'w', encoding='utf-8').write('\n'.join(lines) + ('\n' if lines else ''))
print('   satyr sany:', len(lines))
PY
if [ -s "$ENV_TMP" ]; then
  ssh "$HOST" 'umask 077; cat > /etc/bilim.env; chmod 600 /etc/bilim.env' < "$ENV_TMP"
  rm -f "$ENV_TMP"
  echo "   /etc/bilim.env ýazyldy (600)"
fi

echo "== uzakta açılıyor + servis yeniden başlatılıyor"
ssh -n "$HOST" 'set -e
  tar -xzf /root/bilim-src.tgz -C /root
  rm -f /root/bilim-src.tgz
  chown -R root:root /root/bilim
  systemctl restart bilim
  systemctl is-active bilim
  ok=0
  for i in 1 2 3 4 5 6 7 8; do
    sleep 1
    if curl -sf -m 3 http://127.0.0.1:1234/api/health; then ok=1; break; fi
  done
  [ "$ok" = 1 ] || { echo "SAGLIK KONTROLU BASARISIZ"; journalctl -u bilim -n 15 --no-pager; exit 1; }
  echo'
echo "== tamam"
