#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
test "$(id -u)" = 0 || { echo 'Run with sudo bash'; exit 1; }
grep -qx 'MEET_PROXY=nginx' .env
grep -qx 'ORIGIN=https://meet.lvlahti.ir' .env
D="$PWD/.runtime"
mkdir -p "$D"
chmod 700 "$D"
extra=()
if [[ -f "$D/whiteboard.enabled" || "${MEET_BOARD:-}" == 1 ]]; then
 extra=(-f "$PWD/whiteboard.yml")
fi
dc(){ docker compose --project-directory "$D" --env-file "$D/jitsi.env" -p meet-video -f "$D/compose.yml" "${extra[@]}" "$@"; }
case ${1:-} in
 status) dc ps; exit;;
 stop) dc stop; exit;;
esac
if [[ ! -s "$D/jitsi.env" ]]; then
 ip=${1:?Supply the public IPv4 address}
 python3 -c 'import ipaddress,sys;assert ipaddress.IPv4Address(sys.argv[1]).is_global' "$ip"
 mkdir -p "$D"/cfg/{web,prosody/config,prosody/prosody-plugins-custom,jicofo,jvb,storage/{prosody,transcripts,web},tmp/{web-crontabs,web-load-test}}
 cat > "$D/new.env" <<EOF
CONFIG=$D/cfg
PUBLIC_URL=https://meet.lvlahti.ir
JVB_ADVERTISE_IPS=$ip
JVB_PORT=10000
JVB_COLIBRI_PORT=13102
JICOFO_REST_PORT=13103
HTTP_PORT=127.0.0.1:13101
HTTPS_PORT=127.0.0.1:13104
TZ=UTC
ENABLE_AUTH=1
AUTH_TYPE=jwt
ENABLE_GUESTS=0
JWT_ALLOW_EMPTY=0
JWT_APP_ID=meet
JWT_ACCEPTED_ISSUERS=meet
JWT_ACCEPTED_AUDIENCES=jitsi
ENABLE_AUTO_OWNER=0
ENABLE_AV_MODERATION=1
XMPP_MUC_MODULES=token_affiliation
ENABLE_LETSENCRYPT=0
DISABLE_HTTPS=1
ENABLE_HTTP_REDIRECT=0
ENABLE_SUBDOMAINS=0
ENABLE_XMPP_WEBSOCKET=1
DISABLE_DEEP_LINKING=1
EOF
 for var in JWT_APP_SECRET JICOFO_AUTH_PASSWORD JVB_AUTH_PASSWORD JIGASI_XMPP_PASSWORD JIGASI_TRANSCRIBER_PASSWORD JIBRI_RECORDER_PASSWORD JIBRI_XMPP_PASSWORD; do
  echo "$var=$(openssl rand -hex 32)" >> "$D/new.env"
 done
 mv "$D/new.env" "$D/jitsi.env"
fi
if ! grep -q '^ENABLE_AV_MODERATION=' "$D/jitsi.env"; then
 echo 'ENABLE_AV_MODERATION=1' >> "$D/jitsi.env"
fi
mkdir -p "$D"/cfg/{web,prosody,jvb,jicofo}/custom-ca "$D"/cfg/tmp/web-crontabs
chmod 755 "$D"/cfg/{web,prosody/config,prosody/prosody-plugins-custom,jvb,jicofo} "$D"/cfg/{web,prosody,jvb,jicofo}/custom-ca
chown 1000:1000 "$D"/cfg/storage/{web,prosody,transcripts} "$D"/cfg/tmp/{web-crontabs,web-load-test}
curl -fsSL --retry 3 https://raw.githubusercontent.com/jitsi/docker-jitsi-meet/stable-11509-2/docker-compose.yml -o "$D/upstream"
echo "12531b2c7d0437964c9bc50ab498e8b0bd100eea8891bfc7a62a0e517ecfac94  $D/upstream" | sha256sum -c -
sed -e 's@^        image: .*\/web:.*@        image: lvlahti/meet-web:11509-2@' -e '/^        image: lvlahti\/meet-web/a\        pull_policy: never' "$D/upstream" > "$D/compose.yml"
grep -q 'pull_policy: never' "$D/compose.yml"
cp ../index.html "$D/entry.html"
install -m 644 mod_meet_capacity.lua "$D/cfg/prosody/prosody-plugins-custom/mod_meet_capacity.lua"
if ! grep -q '^XMPP_MUC_MODULES=.*meet_capacity' "$D/jitsi.env"; then
 if grep -q '^XMPP_MUC_MODULES=' "$D/jitsi.env"; then
  sed -i '/^XMPP_MUC_MODULES=/s/$/,meet_capacity/' "$D/jitsi.env"
 else
  echo 'XMPP_MUC_MODULES=token_affiliation,meet_capacity' >> "$D/jitsi.env"
 fi
fi
install -d -m 755 -o 1000 -g 1000 "$D/cfg/prosody/prosody-plugins-custom/chat"
install -m 644 mod_meet_chat.lua "$D/cfg/prosody/prosody-plugins-custom/mod_meet_chat.lua"
if ! grep -q '^XMPP_MUC_MODULES=.*meet_chat' "$D/jitsi.env"; then
 sed -i '/^XMPP_MUC_MODULES=/s/$/,meet_chat/' "$D/jitsi.env"
fi
dc config -q
docker build -f Dockerfile.jitsi -t lvlahti/meet-web:11509-2 .
dc up -d
if (("${#extra[@]}")); then touch "$D/whiteboard.enabled"; fi
web=http://127.0.0.1:13101
curl --retry 15 --retry-all-errors --retry-delay 3 -fsS "$web/admin" -o "$D/admin.check"
grep -q 'function dashboard(' "$D/admin.check"
grep -q 'src="/settings.js"' "$D/admin.check"
curl -fsS "$web/settings.js" -o "$D/settings.check"
grep -q 'MeetSettings' "$D/settings.check"
curl -fsS "$web/class/test-link" -o "$D/class.check"
grep -q 'function enterRoom' "$D/class.check"
curl -fsS "$web/012345678901234567890123456789012345678901234567" -o "$D/native.check"
grep -q 'src="/classroom.js"' "$D/native.check"
grep -q 'libs/app.bundle' "$D/native.check"
grep -q 'src="/live.js"' "$D/native.check"
curl -fsS "$web/live.js" -o "$D/live.check"
grep -q 'function workspace' "$D/live.check"
curl -fsS "$web/live.css" -o "$D/style.check"
grep -q 'meet-live' "$D/style.check"
dc exec -T prosody sh -c 'test -f /prosody-plugins/mod_token_affiliation.lua && test -r /prosody-plugins-custom/mod_meet_capacity.lua'
if (("${#extra[@]}")); then
 curl -fsS "$web/config.js" -o "$D/config.check"
 grep -A 3 '^config.whiteboard = {' "$D/config.check" | grep -q 'enabled: true'
 python3 check-whiteboard.py
fi
dc ps
echo "Stage ready. Check services before switching Nginx."
