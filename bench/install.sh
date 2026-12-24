#!/bin/bash
# usage: install.sh 18 -> empty template database t18 with all apps, no demo data
v=$1; cd "$(dirname "$0")"; t=$SECONDS
m=crm,sale_management,sale_crm,sale_timesheet,purchase,stock,mrp,account,project,hr_timesheet,hr_holidays,hr_attendance,hr_expense,mass_mailing
case $v in 17|18) m=$m,hr_contract,payroll;; 19) m=$m,payroll;; esac
docker compose exec -T db psql -qU odoo -d postgres -c "drop database if exists t$v" 2>/dev/null
nd=--without-demo=all; [ $v -ge 19 ] && nd=--without-demo
docker compose run --rm -T o$v odoo -d t$v -i $m $nd --stop-after-init --max-cron-threads=0 > logs/install-$v.log 2>&1
rc=$?; e=$(grep -cE " (ERROR|CRITICAL) " logs/install-$v.log)
echo "v$v install rc=$rc errors=$e $((SECONDS-t))s modules=$(docker compose exec -T db psql -qtAU odoo t$v -c "select count(*) from ir_module_module where state='installed'") demo=$(docker compose exec -T db psql -qtAU odoo t$v -c "select count(*) from ir_module_module where demo")"
