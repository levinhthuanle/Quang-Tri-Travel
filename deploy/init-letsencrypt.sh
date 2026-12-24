#!/bin/sh
# Issues the first Let's Encrypt certificate and switches nginx to HTTPS. Run once on the VPS, from the repo root,
# after DNS for $DOMAIN points at this server and ports 80/443 are open:
#
#   sh deploy/init-letsencrypt.sh
#
# Safe to re-run: it does nothing if a certificate already exists.
set -eu
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "Missing .env (copy .env.prod.example)"; exit 1; }
set -a; . ./.env; set +a
: "${DOMAIN:?Set DOMAIN in .env}"
: "${LETSENCRYPT_EMAIL:?Set LETSENCRYPT_EMAIL in .env}"

dc() { docker compose -f docker-compose.yml -f docker-compose.prod.yml "$@"; }

if dc run --rm --no-deps --entrypoint sh certbot -c "[ -f /etc/letsencrypt/live/$DOMAIN/fullchain.pem ]"; then
  echo "A certificate for $DOMAIN already exists; nothing to do."
  exit 0
fi

echo "==> Starting the stack (HTTP only until the certificate exists)"
dc up -d --build

echo "==> Requesting a certificate for $DOMAIN"
dc run --rm --no-deps --entrypoint certbot certbot certonly --webroot -w /var/www/certbot \
  -d "$DOMAIN" --email "$LETSENCRYPT_EMAIL" --agree-tos --no-eff-email --non-interactive

echo "==> Switching nginx to HTTPS"
dc up -d --force-recreate --no-deps nginx
echo "Done: https://$DOMAIN"
