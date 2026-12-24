#!/bin/sh
# Runs before the image's envsubst step (20-...): picks the HTTPS site config if a certificate for $DOMAIN exists,
# otherwise the HTTP-only one (so nginx can start and answer the ACME challenge on the very first run).
set -eu

DOMAIN="${DOMAIN:-_}"
export DOMAIN
src=/etc/nginx/site-templates
dst=/etc/nginx/templates/default.conf.template
mkdir -p /etc/nginx/templates

if [ "$DOMAIN" != "_" ] && [ -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
  echo "nginx: certificate found for $DOMAIN, serving HTTPS"
  cp "$src/https.conf.template" "$dst"
else
  echo "nginx: no certificate for $DOMAIN yet, serving HTTP only (run deploy/init-letsencrypt.sh)"
  cp "$src/http-only.conf.template" "$dst"
fi
