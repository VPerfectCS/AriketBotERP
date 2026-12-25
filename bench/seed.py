# Runs inside `odoo shell` on Odoo 17, 18, 19 or 20. All people, companies and amounts are invented.
# Prints one line starting BENCHJSON with keys for the test users and the expected answers per user.
import collections, datetime as dt, inspect, json, os, random, secrets, time
from odoo import release
from odoo.exceptions import AccessError
V = release.version_info[0]
SCALE = float(os.environ.get('SCALE', '1'))
TODAY = dt.date.fromisoformat(os.environ.get('ANCHOR', '2026-12-24'))
START = TODAY - dt.timedelta(days=357)
R = random.Random(20261224)
n = lambda x: max(3, round(x * SCALE))
env = env(context=dict(env.context, tracking_disable=True, mail_create_nolog=True, mail_create_nosubscribe=True,
                       mail_notrack=True, no_reset_password=True, mail_activity_automation_skip=True, lang='en_US'))
def fld(model, *names):
    return next((f for f in names if f in env[model]._fields), None)
def day(a=0, b=357):
    return START + dt.timedelta(days=R.randint(a, b))
def noon(d):
    return dt.datetime.combine(d, dt.time(10, 0))
def workday(d):
    return d - dt.timedelta(days=max(0, d.weekday() - 4))
def sql(q, *a):
    env.flush_all(); env.cr.execute(q, a); env.invalidate_all()
_t = time.time()
def done(name):
    global _t
    env.cr.commit(); print(f'[v{V}] {name}: {time.time()-_t:.0f}s', flush=True); _t = time.time()

# ---- companies ----
A = env.company; A.name = 'Fernhill Test Works'
usd = env.ref('base.USD')
B = env['res.company'].create({'name': 'Lakeside Test Trading', 'currency_id': usd.id, 'country_id': env.ref('base.us').id})
env.user.write({'company_ids': [(4, B.id)]})
for c in (A, B):
    if not c.chart_template:
        env['account.chart.template'].try_loading('generic_coa', company=c, install_demo=False)
env = env(context=dict(env.context, allowed_company_ids=[A.id, B.id]))
def journal(c, typ):
    return env['account.journal'].search([('company_id', '=', c.id), ('type', '=', typ)], limit=1)
done('companies')

# ---- users ----
gf = fld('res.users', 'group_ids', 'groups_id')
def groups(*x):
    return [env.ref(g).id for g in x if env.ref(g, raise_if_not_found=False)]
def user(login, name, comps, *g):
    return env['res.users'].create({'name': name, 'login': login + '@bench.test', 'email': login + '@bench.test',
        'password': secrets.token_urlsafe(16), 'company_id': comps[0].id, 'company_ids': [(6, 0, [c.id for c in comps])],
        gf: [(6, 0, groups('base.group_user', 'hr_holidays.group_hr_holidays_employee', *g))]})
rep = 'sales_team.group_sale_salesman'
U = {
    'sales': user('sales', 'Asha Seller', [A], rep),
    'salesmgr': user('salesmgr', 'Bruno Head', [A], 'sales_team.group_sale_manager', 'product.group_product_manager', 'mass_mailing.group_mass_mailing_user'),
    'hr': user('hr', 'Chitra People', [A], 'hr.group_hr_user', 'hr_holidays.group_hr_holidays_manager', 'hr_contract.group_hr_contract_manager', 'payroll.group_payroll_user', 'hr_timesheet.group_hr_timesheet_approver'),
    'accountant': user('accountant', 'Dario Ledger', [A, B], 'account.group_account_manager'),
    'planner': user('planner', 'Esi Planner', [A], 'mrp.group_mrp_user', 'stock.group_stock_user', 'purchase.group_purchase_user'),
    'employee': user('employee', 'Femi Staff', [A], 'project.group_project_user', 'hr_timesheet.group_hr_timesheet_user'),
}
reps = [U['sales']] + [user(f'rep{i}', f'Rep {i}', [A], rep) for i in range(2, 5)]
repB = user('repb', 'Rep B', [B], rep)
def key(u):
    K = env['res.users.apikeys'].with_user(u).sudo(False); a = ['rpc', 'bench']
    if len(inspect.signature(type(K)._generate).parameters) > 3:
        a.append(dt.datetime.now() + dt.timedelta(days=85))
    return K._generate(*a)
keys = {k: key(u) for k, u in U.items()}
done('users')

# ---- people ----
deps = env['hr.department'].create([{'name': x, 'company_id': A.id} for x in ('Sales', 'Production', 'Finance', 'People', 'Projects')])
HAS_CONTRACT = 'hr.contract' in env; HAS_VERSION = 'hr.version' in env; HAS_PAYROLL = 'hr.payslip' in env
struct = None
if HAS_PAYROLL:
    Cat = env['hr.salary.rule.category']; Ru = env['hr.salary.rule']
    cat = {c: Cat.search([('code', '=', c)], limit=1) or Cat.create({'name': c, 'code': c}) for c in ('BASIC', 'ALW', 'GROSS', 'DED', 'NET')}
    rule = lambda s, code, name, c, py: Ru.create({'name': name, 'code': code, 'sequence': s, 'category_id': cat[c].id, 'condition_select': 'none', 'amount_select': 'code', 'amount_python_compute': py}).id
    struct = env['hr.payroll.structure'].create({'name': 'Bench Monthly', 'code': 'BENCH', 'company_id': A.id, 'rule_ids': [(6, 0, [
        rule(1, 'BASIC', 'Basic', 'BASIC', 'result = contract.wage * 0.6'), rule(2, 'HOUSE', 'Housing', 'ALW', 'result = contract.wage * 0.4'),
        rule(5, 'GROSS', 'Gross', 'GROSS', 'result = categories.BASIC + categories.ALW'), rule(6, 'FUND', 'Pension fund', 'DED', 'result = -contract.wage * 0.05'),
        rule(9, 'NET', 'Net', 'NET', 'result = categories.BASIC + categories.ALW + categories.DED')])]})
first = 'Ada Ben Cleo Dev Eve Finn Gita Hugo Ines Jon Kira Leo Mona Nils Oda Paul Quin Rosa Sven Tara Uma Vik Wren Xavi Yara'.split()
last = 'Ash Birch Cole Dale Elm Frost Glen Hill Ives Jade'.split()
emps = env['hr.employee']; wages = {}; logins = list(U.items())
for i in range(max(8, n(50))):
    u = logins[i][1] if i < len(logins) else None
    wage = 2000 + 100 * R.randint(0, 40); start = dt.date(2025, 1, 1); end = False
    if i in (6, 7): end = TODAY + dt.timedelta(days=20 + 10 * (i - 6))
    v = {'name': u.name if u else f'{first[i % 25]} {last[(i // 5) % 10]}', 'company_id': A.id, 'department_id': deps[i % 5].id, 'user_id': u.id if u else False}
    if HAS_VERSION:
        v.update({'date_version': start, 'contract_date_start': start, 'contract_date_end': end, 'wage': wage})
        if struct: v['struct_id'] = struct.id
    e = env['hr.employee'].create(v); emps |= e; wages[e.id] = wage
    if HAS_CONTRACT:
        c = {'name': f'Contract {e.name}', 'employee_id': e.id, 'company_id': A.id, 'wage': wage, 'date_start': start, 'date_end': end, 'state': 'open'}
        if struct: c['struct_id'] = struct.id
        env['hr.contract'].create(c)
done('employees')

# ---- leave ----
LT = 'hr.leave.type' if 'hr.leave.type' in env else 'hr.work.entry.type'
ltf = fld('hr.leave', 'holiday_status_id', 'work_entry_type_id')
alloc_yes, alloc_no = (True, False) if env[LT]._fields['requires_allocation'].type == 'boolean' else ('yes', 'no')
def ltype(name, code, alloc):
    v = {'name': name, 'requires_allocation': alloc, 'leave_validation_type': 'hr'}
    for f, x in (('code', code), ('count_as', 'absence'), ('request_unit', 'day'), ('company_id', A.id)):
        if f in env[LT]._fields: v[f] = x
    if 'allocation_validation_type' in env[LT]._fields and alloc is alloc_yes: v['allocation_validation_type'] = 'officer' if V == 17 else 'hr'
    return env[LT].create(v)
annual, sick = ltype('Annual Leave (bench)', 'BANN', alloc_yes), ltype('Sick Leave (bench)', 'BSICK', alloc_no)
al = env['hr.leave.allocation'].create([{'name': 'Annual 2026', ltf: annual.id, 'employee_id': e.id, 'number_of_days': 24, 'date_from': dt.date(2026, 1, 1)} for e in emps])
al = al.filtered(lambda a: a.state != 'validate')
if al:
    getattr(al, 'action_validate' if V == 17 else 'action_approve')()
want = n(300); made = 0
slots = [(e, m) for m in range(1, 13) for e in emps]; R.shuffle(slots)
for e, m in slots:
    if made >= want: break
    d = dt.date(2026, m, 1 + R.randint(0, 20)); d += dt.timedelta(days=(7 - d.weekday()) % 7)
    if e.id in (emps[6].id, emps[7].id) and d > TODAY: continue
    t = annual if R.random() < .7 else sick
    k = made % 10; made += 1
    # Odoo 20 approves at once what HR enters for somebody else, so a pending request must skip that step.
    l = env['hr.leave'].with_context(leave_skip_state_check=True, **({'leave_fast_create': True} if V >= 20 and k == 9 else {})).create({ltf: t.id, 'employee_id': e.id, 'request_date_from': d, 'request_date_to': d + dt.timedelta(days=R.randint(0, 1)), 'name': 'Bench request'})
    if k < 8:
        if l.state == 'draft': l.action_confirm()
        if l.state != 'validate': l.action_approve()
    elif k == 8: l.action_refuse()
done('leave')

# ---- partners and products ----
P = env['res.partner']
cust = P.create([{'name': f'Customer {i:03d} Ltd', 'is_company': True, 'email': f'c{i}@customer.test', 'customer_rank': 1} for i in range(n(300))])
vend = P.create([{'name': f'Vendor {i:03d} Co', 'is_company': True, 'email': f'v{i}@vendor.test', 'supplier_rank': 1} for i in range(n(80))])
ppl = P.create([{'name': f'{first[i % 25]} Contact {i:03d}', 'parent_id': cust[i % len(cust)].id, 'email': f'p{i}@customer.test'} for i in range(n(120))])
PT = env['product.product']
def product(name, price, cost, kind):
    v = {'name': name, 'list_price': price, 'standard_price': cost, 'invoice_policy': 'order', 'purchase_method': 'purchase'}
    if kind == 'service': v['type'] = 'service'
    elif 'is_storable' in PT._fields: v.update({'type': 'consu', 'is_storable': True})
    else: v['detailed_type'] = 'product'
    return PT.with_company(A).create(v)
goods = PT.browse(); parts = PT.browse(); services = PT.browse()
for i in range(6): goods |= product(f'Bench Pump {i+1}', 400.0 + 50 * i, 180.0 + 20 * i, 'goods')
for i in range(12): parts |= product(f'Bench Part {i+1:02d}', 20.0 + i, 8.0 + i, 'goods')
for i in range(3): services |= product(f'Bench Service {i+1}', 90.0 + 10 * i, 50.0, 'service')
wh = env['stock.warehouse'].search([('company_id', '=', A.id)], limit=1)
low = parts[-2:]
for p in goods | parts:
    q = 5 if p in low else 100000
    env['stock.quant'].with_context(inventory_mode=True).create({'product_id': p.id, 'location_id': wh.lot_stock_id.id, 'inventory_quantity': q}).action_apply_inventory()
env['stock.warehouse.orderpoint'].create([{'product_id': p.id, 'warehouse_id': wh.id, 'location_id': wh.lot_stock_id.id, 'product_min_qty': 50, 'product_max_qty': 200, 'trigger': 'manual'} for p in low])
# Purchases refill both, so one minimum is set out of reach: exactly one product is low.
env['stock.warehouse.orderpoint'].search([('product_id', '=', low[0].id)]).write({'product_max_qty': 5000000, 'product_min_qty': 5000000})
done('partners and products')

# ---- CRM ----
L = env['crm.lead']; St = env['crm.stage'].search([], order='sequence')
won = St.filtered('is_won')[:1]; open_st = St - won
lost = env['crm.lost.reason'].search([], limit=1) or env['crm.lost.reason'].create({'name': 'Too expensive'})
N = n(600); nb = n(40); vals = []; meta = []
for i in range(N):
    b = i >= N - nb; d = day(0, 350); k = i % 20
    kind = 'won' if k < 5 else 'lost' if k < 9 else 'stalled' if k < 11 else 'open'
    if kind == 'stalled': d = day(0, 200)
    vals.append({'name': f'Lead {i:04d} pumps', 'type': 'opportunity', 'partner_id': cust[R.randrange(len(cust))].id, 'expected_revenue': 500.0 * R.randint(1, 60),
                 'user_id': repB.id if b else reps[R.randrange(4)].id, 'company_id': (B if b else A).id, 'team_id': False,
                 'stage_id': (won if kind == 'won' else open_st[R.randrange(len(open_st))]).id, 'date_deadline': d + dt.timedelta(days=45)}); meta.append((kind, d))
leads = L.create(vals)
for k in ('won', 'lost'):
    s = L.browse([l.id for l, m in zip(leads, meta) if m[0] == k])
    s.action_set_won() if k == 'won' else s.action_set_lost(lost_reason_id=lost.id)
env.flush_all()
for l, (k, d) in zip(leads, meta):
    c = min(noon(d) + dt.timedelta(days=30), noon(TODAY)) if k in ('won', 'lost') else None
    env.cr.execute('update crm_lead set create_date=%s, date_open=%s, date_last_stage_update=%s, date_closed=%s where id=%s', (noon(d), noon(d), c or noon(d), c, l.id))
env.invalidate_all(); done('crm')

# ---- sales ----
S = env['sale.order']; wl = [l for l, m in zip(leads, meta) if m[0] == 'won' and l.company_id == A]
sos = S.browse(); so_inv = S.browse()
for i in range(n(400)):
    ld = wl[i] if i < len(wl) else None; d = day(); u = ld.user_id if ld else reps[R.randrange(4)]
    lines = [(0, 0, {'product_id': (goods | services)[R.randrange(9)].id, 'product_uom_qty': R.randint(1, 8)}) for _ in range(R.randint(1, 3))]
    o = S.with_company(A).create({'partner_id': (ld.partner_id if ld else cust[R.randrange(len(cust))]).id, 'user_id': u.id, 'company_id': A.id, 'date_order': noon(d), 'opportunity_id': ld.id if ld else False, 'order_line': lines}); sos |= o
    k = i % 10
    if k < 6: o.action_confirm(); o.write({'date_order': noon(d)}); so_inv |= o
    elif k == 9: o.with_context(disable_cancel_warning=True).action_cancel()
    elif k in (7, 8): o.write({'state': 'sent'})
for i, o in enumerate(so_inv):
    if i % 4 == 3: continue            # a quarter stay undelivered, some of them late
    for p in o.picking_ids.filtered(lambda p: p.state not in ('done', 'cancel')):
        for m in p.move_ids: m.quantity = m.product_uom_qty; m.picked = True
        p.with_context(skip_backorder=True, skip_sms=True).button_validate()
late = so_inv.picking_ids.filtered(lambda p: p.state not in ('done', 'cancel'))
for i, p in enumerate(late):
    sql('update stock_picking set scheduled_date=%s where id=%s', noon(TODAY + dt.timedelta(days=-9 if i % 2 else 9)), p.id)
done('sales')

# ---- purchases ----
pu = env['purchase.order']; uom = fld('purchase.order.line', 'product_uom', 'product_uom_id', 'uom_id'); pos = pu.browse()
for i in range(n(250)):
    d = day(); k = i % 10
    o = pu.with_company(A).create({'partner_id': vend[R.randrange(len(vend))].id, 'company_id': A.id, 'date_order': noon(d), 'order_line': [(0, 0, {
        'product_id': p.id, 'name': p.name, 'product_qty': R.randint(10, 90), uom: p.uom_id.id, 'price_unit': p.standard_price, 'date_planned': noon(d + dt.timedelta(days=10))}) for p in R.sample(list(parts), 2)]})
    if k < 7: o.button_confirm(); pos |= o
    elif k == 9: o.button_cancel()
for i, o in enumerate(pos):
    if i % 4 == 3: continue
    for p in o.picking_ids.filtered(lambda p: p.state not in ('done', 'cancel')):
        for m in p.move_ids: m.quantity = m.product_uom_qty; m.picked = True
        p.with_context(skip_backorder=True, skip_sms=True).button_validate()
done('purchases')

# ---- invoices, bills, payments ----
M = env['account.move']; tot = n(800); inv = []; ns = min(len(so_inv), n(200)); np_ = min(len(pos), n(150))
for o in so_inv[:ns]:
    m = o.with_company(A)._create_invoices(); m.invoice_date = min(o.date_order.date() + dt.timedelta(days=5), TODAY); inv.append(m)
for o in pos[:np_]:
    o.with_company(A).action_create_invoice(); m = o.invoice_ids[:1]; m.write({'invoice_date': min(o.date_order.date() + dt.timedelta(days=8), TODAY), 'ref': f'BILL-{o.name}'}); inv.append(m)
nco2 = n(60)
for i in range(max(0, tot - ns - np_)):
    c = B if i < nco2 else A; out = i % 2 == 0
    p = services[R.randrange(3)]
    inv.append(M.with_company(c).create({'move_type': 'out_invoice' if out else 'in_invoice', 'company_id': c.id, 'journal_id': journal(c, 'sale' if out else 'purchase').id, 'partner_id': (cust if out else vend)[R.randrange(len(cust if out else vend))].id,
        'invoice_date': day(), 'ref': False if out else f'EXT-{i}', 'invoice_user_id': reps[i % 4].id if out and c == A else env.user.id,
        'invoice_line_ids': [(0, 0, {'product_id': p.id, 'name': p.name, 'quantity': R.randint(1, 12), 'price_unit': p.lst_price, 'tax_ids': [(6, 0, [])]})]}))
batch = collections.defaultdict(M.browse)
for i, m in enumerate(inv):
    k = i % 10
    if k == 9: continue                # one in ten stays a draft
    m.invoice_date_due = m.invoice_date + dt.timedelta(days=30)
    batch[(m.company_id, m.move_type, m.invoice_date.month, 'paid' if k < 6 else 'half' if k == 6 else 'open')] |= m
for (c, typ, month, what), ms in batch.items():
    ms.with_company(c).action_post()
    if what == 'open': continue
    when = min(max(ms.mapped('invoice_date')) + dt.timedelta(days=20), TODAY)
    for x in (ms if what == 'half' else [ms]):
        pay = env['account.payment.register'].with_company(c).with_context(active_model='account.move', active_ids=x.ids).create({'payment_date': when, 'group_payment': False})
        if what == 'half': pay.amount = round(x.amount_total / 2, 2)
        pay._create_payments()
    env.cr.commit()
done('invoices and payments')

# ---- manufacturing ----
bu = fld('mrp.bom', 'product_uom_id', 'uom_id'); boms = {}
for i, g in enumerate(goods):
    boms[g.id] = env['mrp.bom'].create({'product_tmpl_id': g.product_tmpl_id.id, 'product_qty': 1, bu: g.uom_id.id, 'company_id': A.id, 'bom_line_ids': [(0, 0, {'product_id': parts[(i * 2 + j) % 10].id, 'product_qty': j + 1}) for j in range(3)]})
for i in range(n(200)):
    g = goods[i % 6]; k = i % 10
    s = day(0, 330) if k < 6 else TODAY + dt.timedelta(days=-7 if k == 6 else R.randint(1, 20))
    mo = env['mrp.production'].with_company(A).create({'product_id': g.id, 'bom_id': boms[g.id].id, 'product_qty': R.randint(1, 20), 'date_start': noon(s), 'company_id': A.id, 'user_id': U['planner'].id})
    if k == 8: continue
    if k == 9: mo.action_cancel(); continue
    mo.action_confirm()
    if k < 6:
        mo.action_assign(); mo.qty_producing = mo.product_qty; mo._set_qty_producing(); mo.move_raw_ids.picked = True
        r = mo.with_context(skip_backorder=True, skip_consumption=True).button_mark_done()
        assert mo.state == 'done', (mo.name, mo.state, r)
        sql('update mrp_production set date_start=%s, date_finished=%s where id=%s', noon(s), noon(s + dt.timedelta(days=2)), mo.id)
    else:
        sql('update mrp_production set date_deadline=%s where id=%s', noon(s + dt.timedelta(days=3)), mo.id)
done('manufacturing')

# ---- projects and timesheets ----
prj = env['project.project']; tasks = env['project.task']
pstart = START + dt.timedelta(days=5)
for i in range(n(25)):
    end = TODAY + dt.timedelta(days=(12, 25, 90, 200, -20)[i % 5])
    v = {'name': f'Project {i+1:02d} rollout', 'partner_id': cust[i % len(cust)].id, 'company_id': A.id, 'user_id': reps[i % 4].id, 'date_start': pstart, 'date': end, 'allocated_hours': 100 + 20 * (i % 6), 'allow_timesheets': True, 'privacy_visibility': 'followers' if i % 5 == 4 else 'employees'}
    p = env['project.project'].with_company(A).create(v); prj |= p
    tasks |= env['project.task'].create([{'name': f'Task {j+1} of {p.name}', 'project_id': p.id, 'user_ids': [(6, 0, [U['employee'].id if (i + j) % 4 == 0 else reps[j % 4].id])], 'date_deadline': noon(day(200, 380))} for j in range(4)])
team = emps[:20]; rows = []
for i in range(n(3000)):
    t = tasks[R.randrange(len(tasks))]
    rows.append({'name': 'Bench work', 'project_id': t.project_id.id, 'task_id': t.id, 'employee_id': team[R.randrange(len(team))].id, 'date': workday(day(6, 350)), 'unit_amount': R.randint(1, 8), 'company_id': A.id})
for i in range(0, len(rows), 500): env['account.analytic.line'].create(rows[i:i + 500])
done('projects and timesheets')

# ---- email marketing (nothing is sent) ----
ml = env['mailing.list'].create({'name': 'Bench newsletter'})
mc = env['mailing.contact'].create([{'name': f'Reader {i}', 'email': f'r{i}@reader.test', 'list_ids': [(4, ml.id)]} for i in range(n(200))])
for i in range(10):
    d = START + dt.timedelta(days=30 * i + 10); sent = i < 8
    mm = env['mailing.mailing'].create({'subject': f'Newsletter {i+1}', 'mailing_type': 'mail', 'mailing_model_id': env['ir.model']._get('mailing.list').id, 'contact_list_ids': [(6, 0, [ml.id])], 'body_html': '<p>Bench</p>', 'user_id': U['salesmgr'].id})
    if sent:
        env['mailing.trace'].create([{'trace_type': 'mail', 'model': 'mailing.contact', 'res_id': c.id, 'email': c.email, 'mass_mailing_id': mm.id, 'sent_datetime': noon(d), 'trace_status': ('sent', 'open', 'open', 'reply', 'bounce')[R.randrange(5)]} for c in mc])
        mm.write({'state': 'done', 'sent_date': noon(d)})
done('mailings')

# ---- payroll ----
if HAS_PAYROLL:
    for m in range(1, 13):
        a = dt.date(2026, m, 1); z = (a + dt.timedelta(days=32)).replace(day=1) - dt.timedelta(days=1)
        run = env['hr.payslip.run'].create({'name': f'Payroll 2026-{m:02d}', 'date_start': a, 'date_end': z, 'company_id': A.id})
        sl = env['hr.payslip'].create([{'employee_id': e.id, 'date_from': a, 'date_to': z, 'payslip_run_id': run.id, 'name': f'{e.name} {m:02d}/2026', 'company_id': A.id, 'struct_id': struct.id} for e in emps])
        sl.onchange_employee(); sl.compute_sheet()
        if m < 12:
            for x in sl: x.action_payslip_done()
            run.close_payslip_run()
    done('payroll')

# ---- expected answers, as each person sees them ----
AREAS = {
    'leads': ('crm.lead', [], 'expected_revenue'), 'leads_won': ('crm.lead', [('stage_id.is_won', '=', True)], 'expected_revenue'),
    'orders': ('sale.order', [('state', '=', 'sale')], 'amount_total'), 'quotations': ('sale.order', [('state', 'in', ('draft', 'sent'))], 'amount_total'),
    'purchases': ('purchase.order', [('state', '=', 'purchase')], 'amount_total'),
    'invoices': ('account.move', [('move_type', '=', 'out_invoice'), ('state', '=', 'posted')], 'amount_total'),
    'overdue_invoices': ('account.move', [('move_type', '=', 'out_invoice'), ('state', '=', 'posted'), ('payment_state', 'in', ('not_paid', 'partial')), ('invoice_date_due', '<', str(TODAY))], 'amount_residual'),
    'open_bills': ('account.move', [('move_type', '=', 'in_invoice'), ('state', '=', 'posted'), ('payment_state', 'in', ('not_paid', 'partial'))], 'amount_residual'),
    'mos_done': ('mrp.production', [('state', '=', 'done')], 'product_qty'), 'mos_late': ('mrp.production', [('state', 'in', ('confirmed', 'progress')), ('date_deadline', '<', str(TODAY))], 'product_qty'),
    'projects': ('project.project', [], 'allocated_hours'), 'timesheets': ('account.analytic.line', [('project_id', '!=', False)], 'unit_amount'),
    'leaves': ('hr.leave', [], 'number_of_days'), 'leaves_pending': ('hr.leave', [('state', '=', 'confirm')], 'number_of_days'),
    'employees': ('hr.employee', [], None), 'mailings': ('mailing.mailing', [('state', '=', 'done')], None), 'contacts': ('res.partner', [('email', 'like', '.test')], None),
}
if HAS_PAYROLL: AREAS['net_pay'] = ('hr.payslip.line', [('code', '=', 'NET')], 'total')
env.flush_all(); env.invalidate_all(); truth = {}
def see(u, model, dom, f):
    try:
        r = env[model].with_user(u).with_context(allowed_company_ids=u.company_ids.ids).search(dom)
        return {'count': len(r), 'sum': round(sum(r.mapped(f)), 2) if f else None}
    except AccessError:
        env.invalidate_all(); return 'denied'
for k, u in U.items():
    truth[k] = {'uid': u.id, **{a: see(u, *x) for a, x in AREAS.items()}}
truth['all'] = {a: {'count': env[m].search_count(d)} for a, (m, d, f) in AREAS.items()}
truth['all']['invoices_and_bills'] = {'count': M.search_count([('move_type', 'in', ('out_invoice', 'in_invoice'))])}
truth['all']['payslip_runs'] = {'count': env['hr.payslip.run'].search_count([]) if HAS_PAYROLL else None}
for a, m in (('all_leads', 'crm.lead'), ('all_orders', 'sale.order'), ('all_purchases', 'purchase.order'), ('all_mos', 'mrp.production'), ('all_mailings', 'mailing.mailing')):
    truth['all'][a] = {'count': env[m].with_context(active_test=False).search_count([])}
env.cr.commit(); done('expected answers')
print('BENCHJSON' + json.dumps({'v': V, 'version': release.version, 'anchor': str(TODAY), 'scale': SCALE, 'payroll': HAS_PAYROLL, 'companies': [A.id, B.id], 'areas': AREAS, 'keys': keys, 'truth': truth}, default=str))
