#!/bin/bash
# usage: all.sh [18 19 ...] -> every live test on each Odoo version, one version at a time. Tests that write run after those that count.
# AI keys come from the environment; DECIDER=typesafe adds a decision model.
# Two versions side by side: ALONGSIDE=1 all.sh 17 & ALONGSIDE=1 all.sh 18 & wait. Stop the others first: four Odoos use up the 100 database connections.
cd "$(dirname "$0")/.."; mkdir -p bench/logs
go() { name=$1; shift; pnpm exec vitest run --config bench/vitest.config.ts "$@" > "bench/logs/live-$BENCH-$name.log" 2>&1; }
for v in ${@:-17 18 19 20}; do
  export BENCH=$v; t=$SECONDS; rm -f bench/logs/live-"$v"-*.log; bench/serve.sh "$v" || continue
  go reads live/a-reads & go rights live/k-rights & RUN=-memory go rightsmemory live/l-rights -t 'memory of six' & wait
  go alerts live/e-alerts & RUN=-questions go questions live/c-bot -t '^(?!.*(proposes a lead|claim a change)).*$' &
  RUN=-questions go rightsquestions live/l-rights -t '^outside their rights' & wait
  go names live/n-names & go operations live/h-operations & go unconfirmed live/j-unconfirmed & RUN=-changes go rightschanges live/l-rights -t 'changes outside' & wait
  go changes live/b-changes & RUN=-changes go botchanges live/c-bot -t 'proposes a lead|claim a change' & go fallback live/m-fallback & wait
  go areas live/d-areas; go rightsfirst live/o-rights-first; go top live/p-top; go interview live/t-no-interview; go files live/q-files
  for f in bench/logs/live-"$v"-*.log; do
    echo "v$v $(basename "$f" .log | cut -d- -f3): $(grep -E '^ +Tests ' "$f" | sed 's/ *Tests *//')"; grep -E '^ *(×|FAIL)|^(Assertion)?Error' "$f" | cut -c1-260
  done
  echo "v$v took $((SECONDS-t))s"
done
