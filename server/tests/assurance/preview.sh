#!/bin/bash
# Disposable local instance for restart-browser.mjs. The selected binary is
# mounted read-only. The test cannot open a user-provided database.
set -euo pipefail
umask 077
cd /tmp
test ! -e /tmp/visual
[[ "$1" =~ ^[a-z][a-z0-9-]+$ ]]
export LD_LIBRARY_PATH=/qa
cp "/qa/base-$1" ./fmm
chmod 700 ./fmm
mkdir -m 700 /tmp/visual
export FMM_DB=/tmp/visual/game.sqlite FMM_BIND=127.0.0.1 FMM_MEADOW_SEED=2027 PORT=18954 FMM_CLIENT_ORIGINS=http://127.0.0.1:4390
export FMM_SNOW=1 FMM_PROPERTY=1 FMM_DOUDIZHU=1 FMM_MAHJONG=1 FMM_CAPACITY=80 FMM_WORKERS=1 FMM_ROOM_ACTORS=0 FMM_LOG_DIR=/tmp/logs
printf '%s\n' "$FMM_PASS_A" | ./fmm account add visual_a 雪团 --password-stdin >/dev/null
printf '%s\n' "$FMM_PASS_B" | ./fmm account add visual_b 梨花 --password-stdin >/dev/null
unset FMM_PASS_A FMM_PASS_B
mkfifo /tmp/rehearsal
/qa/node /qa/local-visual-proxy.cjs &
./fmm serve &
pid=$!
while IFS= read -r action < /tmp/rehearsal;do
  case "$action" in
  crash)
    kill -KILL "$pid"
    wait "$pid" || test "$?" -eq 137
    sleep 1.6
    ./fmm serve &
    pid=$!
    ;;
  busy) ./fmm guard protect 3 >/dev/null ;;
  auto) ./fmm guard protect auto >/dev/null ;;
  quit)
    kill -TERM "$pid"
    wait "$pid"
    break
    ;;
  *) exit 2 ;;
  esac
done
