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
  if [ "${2:-}" = nginx ]; then
    printf '\nMEET_PROXY=nginx\n' >> .env.tmp
  fi
  mv .env.tmp .env
fi
# On an existing Nginx host: sh deploy.sh meet.lvlahti.ir nginx
# Persist this choice on updates. Never start Caddy in this mode.
if [ "${2:-}" = nginx ] && ! grep -qx 'MEET_PROXY=nginx' .env; then
  echo 'Existing .env: check your deployment before adding MEET_PROXY=nginx' >&2
  exit 1
fi
target=''
if grep -qx 'MEET_PROXY=nginx' .env; then
  target=portal
  export COMPOSE_PROJECT_NAME=lvlahti-meet
  install -d -m 755 -o 1000 -g 1000 .runtime/cfg/prosody/prosody-plugins-custom/chat
  override=$(mktemp)
  trap 'rm -f "$override"' EXIT
  cat > "$override" <<'YAML'
services:
  portal:
    environment:
      MEET_CHAT_FLAGS: /chat-flags
    volumes:
      - ./.runtime/cfg/prosody/prosody-plugins-custom/chat:/chat-flags
    ports:
      - "127.0.0.1:13100:3100"
  proxy:
    profiles: ["standalone"]
YAML
  export COMPOSE_FILE="$PWD/compose.yaml:$override"
fi
docker compose config -q
docker compose build portal converter
if [ -n "$(docker compose ps -q --status running portal)" ]; then
  mkdir -p backups
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  docker compose exec -T portal node -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync('/data/meet.sqlite').exec(\"VACUUM INTO '/tmp/meet-$stamp.sqlite'\")"
  docker compose cp "portal:/tmp/meet-$stamp.sqlite" "backups/$stamp.sqlite"
  chmod 600 "backups/$stamp.sqlite"
  docker compose exec -T portal rm "/tmp/meet-$stamp.sqlite"
fi
docker compose up -d --wait $target
if grep -q '^ADMIN_PASSWORD=.' .env; then
  grep '^ADMIN_PASSWORD=' .env
  sed 's/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=/' .env > .env.tmp
  mv .env.tmp .env
  docker compose up -d --wait $target
fi
if [ "$target" = portal ]; then
  echo 'Nginx upstream: http://127.0.0.1:13100'
else
  docker compose exec -T proxy caddy reload --config /etc/caddy/Caddyfile
fi
echo "Ready: /admin and /demo#class"
