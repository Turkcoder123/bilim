#!/usr/bin/env bash
# Sunucuda (root@bilim) bir kez çalıştırılır:  ssh root@bilimvps 'bash -s' < setup-remote.sh
set -euo pipefail

echo "== 1) cline/tmux artıkları temizleniyor"
tmux kill-server 2>/dev/null || true
pkill -f "node.*cline" 2>/dev/null || true
pkill -f "cline" 2>/dev/null || true

echo "== 2) 1 GB swap (458 MB RAM için)"
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
free -m | head -2

echo "== 3) systemd servisi"
# IPv6 varsa çift yığın (::), yoksa yalnız IPv4 (0.0.0.0)
if [ -r /proc/net/if_inet6 ] && [ -n "$(head -1 /proc/net/if_inet6 2>/dev/null)" ] \
   && [ "$(cat /proc/sys/net/ipv6/conf/all/disable_ipv6 2>/dev/null || echo 1)" = "0" ]; then
  BIND_HOST="::"
else
  BIND_HOST="0.0.0.0"
fi
echo "   bind: $BIND_HOST:80"
cat > /etc/systemd/system/bilim.service <<UNIT
[Unit]
Description=BILIM Education Center (server.py)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/root/bilim
Environment="BILIM_HOST=$BIND_HOST"
Environment="BILIM_PORT=80"
EnvironmentFile=-/etc/bilim.env
ExecStart=/usr/bin/python3 /root/bilim/server.py
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable bilim >/dev/null
systemctl restart bilim
sleep 1
systemctl is-active bilim || true
free -m | sed -n 2p

echo "== 4) sağlık kontrolü"
ok=0
for i in 1 2 3 4 5 6 7 8; do
  sleep 1
  if curl -sf -m 3 http://127.0.0.1/api/health; then ok=1; break; fi
done
echo
if [ "$ok" != 1 ]; then
  echo "SAGLIK KONTROLU BASARISIZ"
  journalctl -u bilim -n 20 --no-pager
  exit 1
fi
if [ "$BIND_HOST" = "::" ]; then curl -sf -m 5 "http://[::1]/api/health" || true; echo; fi
ss -tlnp | grep ':80' || true
