#!/bin/bash
# usage: [SCALE=0.05] seed.sh 18 -> fresh copy of t18 as b18, filled with invented data
v=$1; cd "$(dirname "$0")"; t=$SECONDS; umask 077
docker compose stop o$v >/dev/null 2>&1
docker compose exec -T db psql -qU odoo -d postgres -c "drop database if exists b$v" -c "create database b$v template t$v" 2>&1 | grep -v NOTICE
docker compose run --rm -T -e SCALE=${SCALE:-1} o$v odoo shell -d b$v --no-http --max-cron-threads=0 < seed.py > run/seed-$v.out 2> logs/seed-$v.log
grep '^\[v' run/seed-$v.out
grep -o 'BENCHJSON.*' run/seed-$v.out | sed 's/^BENCHJSON//' > run/seed-$v.json; rm -f run/seed-$v.out
[ -s run/seed-$v.json ] || { echo "v$v SEED FAIL"; grep -vE ' (INFO|WARNING) ' logs/seed-$v.log | tail -${TAIL:-9}; exit 1; }
echo "v$v seeded in $((SECONDS-t))s"
