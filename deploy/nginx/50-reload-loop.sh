#!/bin/sh
# Pick up renewed certificates: reload nginx every 6 hours (certbot renews in its own container).
( while :; do sleep 6h; nginx -s reload; done ) >/dev/null 2>&1 &
