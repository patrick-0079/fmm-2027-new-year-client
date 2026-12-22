#!/usr/bin/env bash
# Run as root from a verified, root-owned /opt/fmm/releases/<version>/ops directory.
set -euo pipefail
umask 022
[[ ${EUID} -eq 0 ]] || { echo 'Run as root' >&2; exit 1; }
release="$(cd -- "$(dirname -- "$0")/.." && pwd -P)"
[[ "$release" =~ ^/opt/fmm/releases/[0-9a-zA-Z._-]+$ && -x /opt/fmm/node && -s "$release/src/index.mjs" && -s "$release/src/http.mjs" && ! -e "$release/dist" && ! -e "$release/client" ]]
[[ -z "$(find . \( -iname '*.html' -o -iname '*.css' -o -iname '*.jpg' -o -iname '*.svg' \) -print -quit)" ]] || { echo 'Unexpected browser asset in API release' >&2; exit 1; }
cd "$release"
bash -n ops/install.sh
for helper in ops/fmm-account ops/fmm-backup ops/fmm-retire ops/deploy-cert; do sh -n "$helper"; done
[[ -z "$(find . \( -not -user root -o -perm /022 -o -type l \) -print -quit)" ]] || { echo 'Unsafe release permissions' >&2; exit 1; }
if [[ ${1:-} = prepare ]]; then
  if ! id fmm-game >/dev/null 2>&1; then
    useradd --system --user-group --home-dir /var/lib/fmm --no-create-home --shell /usr/sbin/nologin fmm-game
  fi
  [[ "$(getent passwd fmm-game | cut -d : -f 6,7)" = /var/lib/fmm:/usr/sbin/nologin ]]
  install -d -m 0700 -o fmm-game -g fmm-game /var/lib/fmm /var/backups/fmm
  install -d -m 0750 -o root -g fmm-game /etc/fmm /etc/fmm/tls
  runuser -u fmm-game -- /opt/fmm/node --test tests/*.test.mjs
  exit 0
fi

[[ ${1:-} = activate && ${2:-} =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || { echo 'Use prepare or activate <IPv4>' >&2; exit 1; }
host="$2"
cert=/etc/letsencrypt/live/fmm-game
openssl x509 -noout -in "$cert/fullchain.pem" -checkip "$host" | grep -F 'does match certificate'
openssl x509 -noout -in "$cert/fullchain.pem" -checkend 600
if [[ -f /var/lib/fmm/game.sqlite ]]; then
  runuser -u fmm-game -- env FMM_DB=/var/lib/fmm/game.sqlite FMM_BACKUPS=/var/backups/fmm /opt/fmm/node src/backup.mjs
fi
if [[ ! -e /etc/fmm/game.env ]]; then
  reserved="${FMM_HOST_ACCOUNT:-host_fufu}"
  [[ "$reserved" =~ ^[A-Za-z0-9_]{3,24}$ ]] || { echo 'Invalid FMM_HOST_ACCOUNT' >&2; exit 1; }
  (umask 077; cat > /etc/fmm/game.env <<EOF
PORT=15790
FMM_CAPACITY=50
FMM_HOST_ACCOUNT=$reserved
FMM_ORIGIN=https://$host:15790
FMM_CERT=/etc/fmm/tls/fullchain.pem
FMM_KEY=/etc/fmm/tls/key.pem
FMM_DB=/var/lib/fmm/game.sqlite
EOF
  )
fi
grep -Fxq "FMM_ORIGIN=https://$host:15790" /etc/fmm/game.env
# Do not overwrite existing deployment policy or private account settings.
if ! grep -q '^FMM_CLIENT_ORIGINS=' /etc/fmm/game.env; then
  : "${FMM_CLIENT_ORIGINS:?Set the trusted HTTPS frontend origins, comma separated}"
  [[ "$FMM_CLIENT_ORIGINS" =~ ^https://[A-Za-z0-9.:-]+(,https://[A-Za-z0-9.:-]+)*$ ]] || exit 1
  /opt/fmm/node --input-type=module -e 'import { allowedSites } from "./src/http.mjs"; allowedSites(process.argv[1].split(","),true)' "$FMM_CLIENT_ORIGINS"
  printf '\nFMM_CLIENT_ORIGINS=%s\n' "$FMM_CLIENT_ORIGINS" >> /etc/fmm/game.env
fi
install -D -m 0700 ops/deploy-cert /etc/letsencrypt/renewal-hooks/deploy/fmm-game
RENEWED_LINEAGE="$cert" /etc/letsencrypt/renewal-hooks/deploy/fmm-game
install_runtime_files() {
  local ref="$1"
  install -m 0700 "$ref/ops/fmm-account" "$ref/ops/fmm-backup" "$ref/ops/fmm-retire" /usr/local/sbin/
  install -m 0644 "$ref/ops/fmm-game.service" /etc/systemd/system/fmm-game.service
}
install_runtime_files "$release"
previous="$(readlink -f /opt/fmm/current || true)"
ln -s "$release" /opt/fmm/next-$$
mv -Tf /opt/fmm/next-$$ /opt/fmm/current
systemctl daemon-reload
systemctl enable fmm-game.service
if ! systemctl restart fmm-game.service || ! curl --noproxy '*' -fsS --retry 5 --retry-delay 1 --retry-connrefused --max-time 4 --connect-to "$host:15790:127.0.0.1:15790" -I "https://$host:15790/api/login" -o /dev/null; then
  if [[ -d "$previous" && "$previous" == /opt/fmm/releases/* && "$previous" != "$release" ]]; then
    ln -s "$previous" /opt/fmm/previous-$$
    mv -Tf /opt/fmm/previous-$$ /opt/fmm/current
    install_runtime_files "$previous"
    systemctl daemon-reload
    systemctl restart fmm-game.service
  fi
  exit 1
fi
systemctl is-active fmm-game.service
echo "Backend API ready at https://$host:15790"
