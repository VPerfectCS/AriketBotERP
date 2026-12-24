"""Bench check from outside Odoo: signs in with each test user's API key and compares with the expected answers.
usage: check.py 18   (server for that version must be up; standard library only)"""
import json, os, sys, xmlrpc.client
v = int(sys.argv[1]); H = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(f'{H}/run/seed-{v}.json')); T = d['truth']; url = f'http://127.0.0.1:281{v}'
rpc = xmlrpc.client.ServerProxy(url + '/xmlrpc/2/object', allow_none=True); out = []
def ok(name, good, note=''):
    out.append(bool(good)); print('PASS' if good else 'FAIL', f'v{v}', name, note if not good else '')
def ask(u, model, meth, *a, **k):
    return rpc.execute_kw(f'b{v}', T[u]['uid'], d['keys'][u], model, meth, list(a), k)
if d['scale'] == 1:
    a = T['all']; g = lambda k: a[k]['count']
    want = {'all_leads': 600, 'all_orders': 400, 'all_purchases': 250, 'all_mos': 200, 'invoices_and_bills': 800, 'timesheets': 3000, 'leaves': 300, 'employees': 50, 'contacts': 500, 'all_mailings': 10}
    for k, n in want.items(): ok(f'volume {k} >= {n}', g(k) >= n, g(k))
    ok('volume projects >= 25', g('projects') >= 25, g('projects'))
    if d['payroll']: ok('12 payroll runs', g('payslip_runs') == 12, g('payslip_runs'))
for u in d['keys']:
    bad = []; comp = ask(u, 'res.users', 'read', [T[u]['uid']], fields=['company_ids'])[0]['company_ids']; ctx = {'allowed_company_ids': comp}
    for area, (model, dom, f) in d['areas'].items():
        try:
            r = ask(u, model, 'search_read', dom, fields=[f] if f else ['id'], context=ctx)
            got = {'count': len(r), 'sum': round(sum(x[f] or 0 for x in r), 2) if f else None}
        except xmlrpc.client.Fault as e:
            got = 'denied' if 'AccessError' in e.faultString or e.faultCode == 4 or 'not allowed' in e.faultString else e.faultString[-200:]
        w = T[u][area]
        if got != w and not (isinstance(got, dict) and isinstance(w, dict) and got['count'] == w['count'] and abs((got['sum'] or 0) - (w['sum'] or 0)) < .05): bad.append((area, w, got))
    ok(f'{u}: {len(d["areas"])} areas match through the API', not bad, bad)
all_, s = T['all'], T
ok('salesperson sees only part of the leads', 0 < s['sales']['leads']['count'] < s['salesmgr']['leads']['count'])
ok('sales manager does not see the second company', s['salesmgr']['leads']['count'] < all_['leads']['count'])
ok('accountant sees both companies, manager one', s['accountant']['invoices']['count'] > s['salesmgr']['invoices']['count'])
ok('employee sees only own leave', isinstance(s['employee']['leaves'], dict) and s['employee']['leaves']['count'] < all_['leaves']['count'], s['employee']['leaves'])
ok('employee has no purchases', s['employee']['purchases'] == 'denied', s['employee']['purchases'])
if d['payroll']: ok('only HR sees all salaries', s['hr']['net_pay'] != 'denied' and all(s[u]['net_pay'] == 'denied' or s[u]['net_pay']['count'] <= 12 for u in d['keys'] if u != 'hr'), {u: s[u]['net_pay'] for u in d['keys']})
for k in ('overdue_invoices', 'open_bills', 'mos_late', 'leaves_pending', 'quotations'): ok(f'data has {k}', all_[k]['count'] > 0, all_[k])
print(f'v{v}: {sum(out)}/{len(out)}'); json.dump({'v': v, 'passed': sum(out), 'total': len(out)}, open(f'{H}/run/check-{v}.json', 'w'))
sys.exit(0 if all(out) else 1)
