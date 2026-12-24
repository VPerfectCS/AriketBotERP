#!/bin/bash
# Fetch OCA payroll (LGPL-3) at tested commits. No 20.0 release exists yet.
set -e; cd "$(dirname "$0")/vendor"
get(){ [ -d payroll-$1 ] && return; git clone -q -b $1.0 https://github.com/OCA/payroll payroll-$1; git -C payroll-$1 checkout -q $2; }
get 17 ed8dccd; get 18 92829fe; get 19 29747b3
