#!/bin/bash
# usage: all.sh [18 19 ...] -> every live test on each Odoo version, one version at a time. Tests that write run after those that count.
# AI keys come from the environment; DECIDER=typesafe adds a decision model.
cd "$(dirname "$0")/.."; mkdir -p bench/logs
go() { name=$1; shift; pnpm exec vitest run --config bench/vitest.config.ts "$@" > "bench/logs/live-$BENCH-$name.log" 2>&1; }
for v in ${@:-17 18 19 20}; do
  export BENCH=$v; t=$SECONDS; bench/serve.sh "$v" || continue
  go reads live/a-reads & go alerts live/e-alerts & RUN=-questions go questions live/c-bot -t '^(?!.*(proposes a lead|claim a change)).*$' & wait
  go operations live/h-operations & wait
  go changes live/b-changes & RUN=-changes go botchanges live/c-bot -t 'proposes a lead|claim a change' & wait
  go areas live/d-areas
  for f in bench/logs/live-"$v"-*.log; do
    echo "v$v $(basename "$f" .log | cut -d- -f3): $(grep -E '^ +Tests ' "$f" | sed 's/ *Tests *//')"; grep -E '^ *(×|FAIL)|^(Assertion)?Error' "$f" | cut -c1-260
  done
  echo "v$v took $((SECONDS-t))s"
done
