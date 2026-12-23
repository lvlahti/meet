#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
D="$PWD/.runtime"
site=/etc/nginx/sites-available/meet.lvlahti.ir
test "$(id -u)" = 0
test "$(readlink -f /etc/nginx/sites-enabled/meet.lvlahti.ir)" = "$site"
reload(){ nginx -t && systemctl reload nginx; }
if [[ ${1:-} = rollback ]]; then
 test -s "$D/previous.nginx"
 cp "$D/previous.nginx" "$site"
 reload
 cp "$D/previous.env" .env
 bash deploy.sh
 exit
fi
nginx -t
curl -fsS http://127.0.0.1:13101/admin -o "$D/admin.check"
grep -q 'function dashboard(' "$D/admin.check"
test -s "$D/jitsi.env"
if [[ ! -f "$D/previous.nginx" ]]; then
 cp .env "$D/previous.env"
 cp "$site" "$D/previous.nginx"
fi
python3 - "$site" <<'PY'
from pathlib import Path
import re,sys
site=Path(sys.argv[1])
s=site.read_text()
pat=r'location\s+/\s*\{[^{}]*?proxy_pass\s+http://127\.0\.0\.1:13100;[^{}]*\}'
if 'proxy_pass http://127.0.0.1:13101;' not in s:
    if len(re.findall(pat,s))!=1: sys.exit('Unexpected Nginx layout. No changes applied.')
    s=re.sub(pat,lambda _:Path('nginx-single-domain.conf.example').read_text(),s)
s=s.replace('location = / { return 302 /admin; }','location = / { proxy_pass http://127.0.0.1:13100; proxy_set_header Host $host; }')
Path('.runtime/new.nginx').write_text(s)
keys=dict(line.split('=',1) for line in Path('.runtime/jitsi.env').read_text().splitlines() if '=' in line)
secret=keys['JWT_APP_SECRET']
if len(secret)!=64: sys.exit('Invalid JWT configuration')
settings=dict(JITSI_DOMAIN='meet.lvlahti.ir', JWT_APP_ID='meet',JWT_SUB='meet.jitsi',JWT_APP_SECRET=secret)
lines=[line for line in Path('.env').read_text().splitlines() if line.partition('=')[0] not in settings]
Path('.runtime/new.env').write_text('\n'.join(lines+[k+'='+v for k,v in settings.items()])+'\n')
PY
cp "$D/new.env" .env
bash deploy.sh
cp "$D/new.nginx" "$site"
if ! reload; then
 cp "$D/previous.nginx" "$site"
 reload
 echo "Restored Nginx. Run sudo bash activate.sh rollback to restore previous settings." >&2
 exit 1
fi
curl -fsS https://meet.lvlahti.ir/admin -o "$D/public.check"
grep -q 'function dashboard(' "$D/public.check"
curl -fsS https://meet.lvlahti.ir/classroom.js -o /dev/null
curl -fsS https://meet.lvlahti.ir/settings.js -o "$D/public-settings.check"
grep -q 'MeetSettings' "$D/public-settings.check"
if [ -f "$D/whiteboard.enabled" ]; then python3 check-whiteboard.py --nginx; fi
echo 'Meet web is online. Test with two separate browsers.'
