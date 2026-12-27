#!/usr/bin/env bash
# HTTPS kurulumu (nginx + Let's Encrypt):
#   ssh bilimvps 'bash -s -- 172.86.81.99.sslip.io' < deploy/setup-https.sh
# Uygulamayı 127.0.0.1:1234'e alır, nginx'i 80/443 önüne koyar, sertifikayı alır.
set -euo pipefail
DOMAIN="${1:?kullanim: setup-https.sh <alan-adi>}"

echo "== 1) uygulama 127.0.0.1:1234'e alinir"
if [ -f /etc/systemd/system/bilim.service ]; then
  sed -i 's|^Environment="BILIM_HOST=.*|Environment="BILIM_HOST=127.0.0.1"|' /etc/systemd/system/bilim.service
  sed -i 's|^Environment="BILIM_PORT=.*|Environment="BILIM_PORT=1234"|' /etc/systemd/system/bilim.service
  # nginx öňde durýar: müşderiniň IP-si X-Forwarded-For-dan okalýar (çäklendirme dogry işleýär)
  sed -i 's|^Environment="BILIM_TRUST_PROXY=.*|Environment="BILIM_TRUST_PROXY=1"|' /etc/systemd/system/bilim.service
  systemctl daemon-reload
  systemctl restart bilim
fi
# yerel modda (systemd yoksa) uyari
sleep 1
curl -sf -m 3 http://127.0.0.1:1234/api/health >/dev/null || echo "   UYARI: 127.0.0.1:1234 yanit vermiyor"

echo "== 2) nginx + certbot kurulur"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx >/dev/null

echo "== 3) nginx sitesi ($DOMAIN)"
cat > /etc/nginx/sites-available/bilim <<CONF
server {
  listen 80;
  listen [::]:80;
  server_name $DOMAIN;

  client_max_body_size 6m;
  gzip on;
  gzip_types text/css application/javascript application/json image/svg+xml;

  location /ws {
    proxy_pass http://127.0.0.1:1234;
    proxy_http_version 1.1;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
  }

  location / {
    proxy_pass http://127.0.0.1:1234;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
  }
}
CONF
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/bilim /etc/nginx/sites-enabled/bilim

echo "== 3b) alan adi olmayan istekler (IP) HTTPS'e yonlendirilir"
cat > /etc/nginx/conf.d/00-ip-redirect.conf <<REDIR
server {
  listen 80 default_server;
  listen [::]:80 default_server;
  server_name _;
  return 301 https://$DOMAIN\$request_uri;
}
REDIR

nginx -t
systemctl reload nginx 2>/dev/null || systemctl restart nginx

echo "== 4) sertifika (certbot --nginx)"
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos \
  --register-unsafely-without-email --redirect --keep-until-expiring

echo "== 5) sonuc"
systemctl is-active nginx
certbot certificates | grep -E 'Certificate Name|Domains|Expiry' || true
curl -sf -m 8 "https://$DOMAIN/api/health"; echo
curl -s -o /dev/null -m 8 -w "http -> %{http_code} (301 beklenir) %{redirect_url}\n" "http://$DOMAIN/"
