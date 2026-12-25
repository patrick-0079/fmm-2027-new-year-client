#!/usr/bin/env bash
# Invoke from a root-owned, verified release containing fmm-game and ops only.
set -euo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'Run as root' >&2; exit 1; }
cd -- "$(dirname -- "$0")/.."
src=$(pwd -P)
[[ -x "$src/fmm-game" && -f "$src/ops/fmm-game.service" ]]
[[ -z "$(find "$src" \( ! -user root -o -perm /022 -o -type l \) -print -quit)" ]] || {
  echo 'Unsafe release permissions' >&2; exit 1;
}
bash -n ops/install.sh
for helper in ops/fmm-account ops/fmm-backup ops/fmm-guard ops/fmm-retire ops/deploy-cert; do sh -n "$helper"; done
for tool in fmm-logs fmm-recover fmm-notify fmm-watch; do python3 -I "ops/$tool" --help >/dev/null; done
legacy=/var/lib/fmm/game-v3.sqlite
db=/var/lib/fmm/game-v4.sqlite
upgrade=0
cert=/etc/letsencrypt/live/fmm-game
current=/opt/fmm/current
env=/etc/fmm/game.env
unit=fmm-game.service
if [[ ${1:-} = prepare ]]; then
  if ! id fmm-game >/dev/null 2>&1; then
    useradd --system --user-group --home-dir /var/lib/fmm --no-create-home --shell /usr/sbin/nologin fmm-game
  fi
  [[ "$(getent passwd fmm-game | cut -d : -f 6,7)" = /var/lib/fmm:/usr/sbin/nologin ]]
  install -d -m 0755 /opt/fmm /opt/fmm/releases
  install -d -m 0700 -o fmm-game -g fmm-game /var/lib/fmm /var/backups/fmm
  install -d -m 0750 -o root -g fmm-game /etc/fmm /etc/fmm/tls
  exit 0
fi

[[ ${1:-} = activate ]] || { echo 'Use prepare or activate' >&2; exit 1; }
[[ ! -e /etc/fmm/operator-stop && ! -L /etc/fmm/operator-stop ]] || { echo 'Operator hold is active' >&2; exit 1; }
: "${FMM_PUBLIC_IP:?Set the public IP to verify the TLS certificate}"
: "${FMM_CLIENT_ORIGINS:?Set the trusted HTTPS frontend origin(s)}"
[[ "$FMM_PUBLIC_IP" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]
[[ "$FMM_CLIENT_ORIGINS" =~ ^https://[A-Za-z0-9.:-]+(,https://[A-Za-z0-9.:-]+)*$ ]]
limit=${FMM_CAPACITY:-80}
snow=${FMM_SNOW:-1}
[[ "$snow" =~ ^[01]$ ]]
[[ "$limit" =~ ^([1-9][0-9]?|100)$ ]]
openssl x509 -noout -in "$cert/fullchain.pem" -checkip "$FMM_PUBLIC_IP" | grep -qF 'does match certificate'
openssl x509 -noout -in "$cert/fullchain.pem" -checkend 600
# No files from the source tree, UI or test harness belong in the runtime.
digest=$(sha256sum fmm-game | cut -d' ' -f1)
release=/opt/fmm/releases/rust-${digest:0:16}
if [[ ! -e "$release" ]]; then
  install -d -m 0755 "$release"
  install -o root -g root -m 0755 fmm-game "$release/fmm-game"
fi
[[ ! -L "$release" && ! -L "$release/fmm-game" && "$(stat -c '%U:%a' "$release/fmm-game")" = root:755 ]]
cmp -s fmm-game "$release/fmm-game"
run_db() { runuser -u fmm-game -- env FMM_DB="$db" FMM_BACKUPS=/var/backups/fmm "$release/fmm-game" "$@"; }
[[ ! -L "$db" ]]
if [[ -e "$db" ]]; then
  [[ ! -e "$env" ]] || grep -Fxq "FMM_DB=$db" "$env"
  run_db check
  run_db backup
elif [[ -f "$legacy" && ! -L "$legacy" ]] && grep -Fxq "FMM_DB=$legacy" "$env"; then
  # Verify the source first. Take a final snapshot with the old service stopped
  # below, then upgrade its copy. Rollback always retains a complete v3 save.
  runuser -u fmm-game -- env FMM_DB="$legacy" "$release/fmm-game" check
  upgrade=1
else
  [[ ! -e /var/lib/fmm/game.sqlite && ! -e "$env" ]] || {
    echo 'Existing installation detected. Supply a verified database before activation.' >&2; exit 1;
  }
fi
previous=$(readlink -f "$current" || true)
active=0
if systemctl is-active --quiet "$unit"; then active=1; fi
safe=$(mktemp -d /var/backups/fmm-release-XXXXXXXX)
files=("$env" /etc/systemd/system/fmm-game.service /usr/local/sbin/fmm-account /usr/local/sbin/fmm-logs /usr/local/sbin/fmm-backup /usr/local/sbin/fmm-guard /usr/local/sbin/fmm-retire /usr/local/libexec/fmm-notify /usr/local/libexec/fmm-watch /usr/local/sbin/fmm-recover /etc/letsencrypt/renewal-hooks/deploy/fmm-game)
for f in "${files[@]}"; do if [[ -f "$f" ]]; then cp -a --parents "$f" "$safe"; fi; done
printf '%s\n' "$previous" > "$safe/previous"
select_release() {
  ln -s "$1" /opt/fmm/next-$$
  mv -Tf /opt/fmm/next-$$ "$current"
}
rollback() {
  trap - ERR
  set +e
  systemctl stop "$unit"
  if ((upgrade)); then
    for f in "$db" "$db-wal" "$db-shm"; do
      if [[ -f "$f" ]]; then mv -- "$f" "$safe/"; fi
    done
  fi
  if [[ -d "$previous" && "$previous" = /opt/fmm/releases/* ]]; then select_release "$previous"; fi
  for f in "${files[@]}"; do if [[ -f "$safe$f" ]]; then cp -a "$safe$f" "$f"; else rm -f -- "$f"; fi; done
  systemctl daemon-reload
  if ((active)); then systemctl start "$unit"; fi
  echo "Activation failed. Previous configuration saved in $safe" >&2
  exit 1
}
trap rollback ERR
if ((upgrade)); then
  systemctl stop "$unit"
  snapshot=$(runuser -u fmm-game -- env FMM_DB="$legacy" FMM_BACKUPS=/var/backups/fmm "$release/fmm-game" backup)
  install -o fmm-game -g fmm-game -m 0600 "$snapshot" "$db"
  run_db check
  printf 'Saved v3 snapshot %s\n' "$snapshot"
fi
{
  echo PORT=15790
  echo FMM_BIND=0.0.0.0
  echo "FMM_CAPACITY=$limit"
  echo "FMM_SNOW=$snow"
  echo "FMM_CLIENT_ORIGINS=$FMM_CLIENT_ORIGINS"
  echo FMM_CERT=/etc/fmm/tls/fullchain.pem
  echo FMM_KEY=/etc/fmm/tls/key.pem
  echo "FMM_DB=$db"
  if [[ -f /etc/fmm/guard.json ]]; then echo FMM_GUARD_CONFIG=/etc/fmm/guard.json; fi
} > "$env.new"
chmod 0600 "$env.new"
mv -f "$env.new" "$env"
install -D -m 0700 ops/deploy-cert /etc/letsencrypt/renewal-hooks/deploy/fmm-game
RENEWED_LINEAGE="$cert" /etc/letsencrypt/renewal-hooks/deploy/fmm-game
install -m 0700 ops/fmm-account ops/fmm-logs ops/fmm-backup ops/fmm-guard ops/fmm-retire /usr/local/sbin/
install -D -m 0755 ops/fmm-notify /usr/local/libexec/fmm-notify
install -D -m 0755 ops/fmm-watch /usr/local/libexec/fmm-watch
install -m 0700 ops/fmm-recover /usr/local/sbin/
install -d -m 0700 -o fmm-game -g fmm-game "$db.notices"
install -m 0644 ops/fmm-game.service "/etc/systemd/system/$unit"
select_release "$release"
systemctl daemon-reload
systemctl restart "$unit"
curl --noproxy '*' -fsS --retry 5 --retry-delay 1 --retry-connrefused --max-time 4 \
  --connect-to "$FMM_PUBLIC_IP:15790:127.0.0.1:15790" -H "Origin: ${FMM_CLIENT_ORIGINS%%,*}" \
  -I "https://$FMM_PUBLIC_IP:15790/api/login" | grep -qi '^x-fmm-protocol: fmm-v5'
systemctl is-active --quiet "$unit"
systemctl enable "$unit"
trap - ERR
echo "Rust game API ready. Release $release. Rollback configuration $safe."
