#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
docker compose version >/dev/null
if [ ! -f .env ]; then
  host=${1:-meet.lvlahti.ir}
  case "$host" in *[!A-Za-z0-9.-]*|'') echo "Pass a hostname only" >&2; exit 1;; esac
  secret=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')
  sed -e "s/meet.lvlahti.ir/$host/g" -e "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$secret/" .env.example > .env.tmp
  mv .env.tmp .env
fi
docker compose config -q
docker compose build portal
if [ -n "$(docker compose ps -q --status running portal)" ]; then
  mkdir -p backups
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  docker compose exec -T portal node -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync('/data/meet.sqlite').exec(\"VACUUM INTO '/tmp/meet-$stamp.sqlite'\")"
  docker compose cp "portal:/tmp/meet-$stamp.sqlite" "backups/$stamp.sqlite"
  chmod 600 "backups/$stamp.sqlite"
  docker compose exec -T portal rm "/tmp/meet-$stamp.sqlite"
fi
docker compose up -d --wait
if grep -q '^ADMIN_PASSWORD=.' .env; then
  grep '^ADMIN_PASSWORD=' .env
  sed 's/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=/' .env > .env.tmp
  mv .env.tmp .env
  docker compose up -d --wait
fi
docker compose exec -T proxy caddy reload --config /etc/caddy/Caddyfile
echo "Ready: /admin and /demo#class"
