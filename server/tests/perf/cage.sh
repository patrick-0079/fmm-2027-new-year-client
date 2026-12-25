#!/bin/bash
# Invoked inside a disposable offline Podman pair. No external listeners.
set -euo pipefail
test "$(ls /sys/class/net)" = lo
test "$(cat /sys/fs/cgroup/memory.max)" = 4294967296
test "$(cat /sys/fs/cgroup/cpu.max)" = '200000 100000'
umask 077
cd /tmp
export LD_LIBRARY_PATH=/qa
export PATH=/qa:$PATH
test "$2" = winter-live || [[ "$2" =~ ^base-[a-z0-9-]+$ ]]
cp "/qa/$2" ./game
chmod 700 ./game
export FMM_KEY=/shared/local-key.pem FMM_CERT=/shared/local.pem NODE_EXTRA_CA_CERTS=/shared/local.pem
export FMM_WORKERS=1 FMM_ROOM_ACTORS=0 FMM_CLIENT_ORIGINS=https://localhost FMM_CAPACITY=80
export FMM_MAHJONG=1 FMM_DOUDIZHU=1 FMM_SNOW=1 FMM_PROPERTY=1 FMM_GAME_PAUSES='[]'
export FMM_METRICS=seconds FMM_BIND=127.0.0.1 PORT=18762
if [[ "$1" = service ]]; then
  test "$(cat /sys/fs/cgroup/cpuset.cpus.effective)" = 2-3
  /qa/openssl req -x509 -newkey rsa:2048 -keyout "$FMM_KEY" -out "$FMM_CERT" -days 5 -nodes -subj '/CN=localhost' -addext 'subjectAltName=IP:127.0.0.1,DNS:localhost' -addext 'basicConstraints=critical,CA:FALSE' -config /dev/null 2>/tmp/fixture.log
  {
    echo 'Isolated Linux service on loopback'
    sha256sum ./game
    cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max /sys/fs/cgroup/cpuset.cpus.effective
    date -u
  } > /measure/server.txt
  touch /shared/ready
  # Blocking FIFO, no polling work in the service cgroup during a sample.
  mkfifo -m 600 /shared/order
  while IFS= read -r req < /shared/order; do
    [[ "$req" = done ]] && break
    [[ "$req" =~ ^/shared/stars-[A-Za-z0-9]+/(local|wardrobe|saves|saves-snow)\.sqlite$ ]]
    export FMM_DB="$req" FMM_LOG_DIR="$(dirname "$req")/logs" FMM_BACKUPS="$(dirname "$req")/bak"
    sleep 0.03
    ./game serve &
    pid=$!
    echo "$pid" > /shared/child.tmp
    mv /shared/child.tmp /shared/child
    rc=0
    wait "$pid" || rc=$?
    echo "$rc" > /shared/status.tmp
    mv /shared/status.tmp /shared/status
  done
  cat /sys/fs/cgroup/cpu.stat /sys/fs/cgroup/memory.events /sys/fs/cgroup/io.stat > /measure/kernel.txt
  cat /sys/fs/cgroup/memory.peak > /measure/server.peak
  exit 0
fi
test "$1" = clients
test "$(cat /sys/fs/cgroup/cpuset.cpus.effective)" = 6-7
for i in {1..50}; do test -p /shared/order && break; sleep 0.1; done
test -p /shared/order
tar xf /qa/modules.tar
tar xf "/qa/$3.tar"
if [[ "$2" = winter-live ]]; then
  tar xf /qa/winter-wire.tar
  export FMM_REFERENCE_BUILD=1
fi
{
  echo 'Isolated Linux driver on loopback'
  /qa/node -v
  sha256sum ./game "/qa/$3.tar"
  if [[ "$2" = winter-live ]]; then sha256sum /qa/winter-wire.tar; fi
  cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max /sys/fs/cgroup/cpuset.cpus.effective
  date -u
} > /measure/conditions.txt
export FMM_SAMPLES=/measure FMM_WARMUP="$6" FMM_TEST_CAGE=1
cd server
/qa/node tests/arcade-load.mjs /tmp/game "$4" "$5" > /measure/runs.jsonl
echo done > /shared/order
echo ok > /measure/done
