#!/bin/bash
# usage: serve.sh 18 -> stop the other versions, start this one on 127.0.0.1:281NN; ALONGSIDE=1 leaves the others running
v=$1; cd "$(dirname "$0")"; [ -z "$ALONGSIDE" ] && for o in 17 18 19 20; do [ $o != $v ] && docker compose stop o$o >/dev/null 2>&1; done
docker compose up -d o$v >/dev/null 2>&1
for i in $(seq 90); do curl -sf -o /dev/null http://127.0.0.1:281$v/web/login && { echo "v$v ready on http://127.0.0.1:281$v"; exit 0; }; sleep 1; done; echo "v$v did not start"; exit 1
