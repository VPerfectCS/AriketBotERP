#!/usr/bin/env python3
"""Uses a fresh install the way a person does: first account, AI, Odoo, a question, the daily check. Then again after a restart.

usage: bench/check-install.py first|again URL EMAIL ODOO_VERSION [ODOO_ADDRESS]
The AI key comes from META_API_KEY. The Odoo is the bench one, as the app sees it.
"""
import http.cookiejar, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

STEP, URL, EMAIL, V = sys.argv[1:5]
ODOO = sys.argv[5] if len(sys.argv) > 5 else f"http://host.docker.internal:281{V}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED = json.load(open(f"{ROOT}/bench/run/seed-{V}.json"))
PASSWORD = "local-test-pass-1"


def session():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def call(who, path, body=None, wait=120):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(URL + path, data, {"content-type": "application/json", "origin": URL})
    try:
        with who.open(req, timeout=wait) as answer:
            return answer.status, answer.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


def trpc(who, name, body=None, change=False):
    if change:
        status, text = call(who, f"/api/trpc/{name}", {"json": body})
    else:
        status, text = call(who, f"/api/trpc/{name}?input=" + urllib.parse.quote(json.dumps({"json": body})))
    assert status == 200, f"{name}: {status} {text[:300]}"
    return json.loads(text)["result"]["data"]["json"]


def ask(who, bot, text):
    status, stream = call(who, "/api/chat", {"id": thread_of(who, bot), "botId": bot["id"], "message": {
        "id": f"check-{time.time_ns()}", "role": "user", "parts": [{"type": "text", "text": text}]}})
    assert status == 200, stream[:300]
    return "".join(json.loads(line[6:]).get("delta", "") for line in stream.splitlines()
                   if line.startswith("data: {") and '"text-delta"' in line)


def thread_of(who, bot):
    """The chat's id, from the page a person opens."""
    _, page = call(who, f"/bots/{bot['id']}")
    found = re.search(r'threadId\\*":\\*"([A-Za-z0-9_-]+)', page)
    assert found, "no chat on the bot's page"
    return found.group(1)


def ok(what):
    print("ok  ", what)


me = session()
assert call(me, "/api/health") == (200, '{"ok":true}')
ok("health")
account = {"name": "Riley", "password": PASSWORD}
if STEP == "first":
    assert call(session(), "/api/auth/sign-up/email", {**account, "email": "stranger@example.com"})[0] == 403
    ok("a stranger can't create the first account")
    status, text = call(me, "/api/auth/sign-up/email", {**account, "email": EMAIL})
    if status != 200:  # An earlier try got this far.
        status, text = call(me, "/api/auth/sign-in/email", {"email": EMAIL, "password": PASSWORD})
    assert status == 200, text
    assert call(session(), "/api/auth/sign-up/email", {**account, "email": "second@example.com"})[0] == 403
    ok("first account made, sign-up closed after it")
    ai = {"choice": {"provider": "meta", "model": "muse-ember-1.1", "baseUrl": None}, "apiKey": os.environ["META_API_KEY"]}
    tested = trpc(me, "settings.ai.test", ai, True)
    assert tested["ok"], tested
    trpc(me, "settings.ai.save", {**ai, "slot": "main"}, True)
    ok("AI tested and saved")
    trpc(me, "odoo.connections.add", {"name": "Bench", "address": ODOO, "database": f"b{V}", "login": "salesmgr@bench.test",
                                      "apiKey": SEED["keys"]["salesmgr"]}, True)
    ok("Odoo linked")
    trpc(me, "bots.create", {"name": "Nova", "palette": "teal", "shape": "ghost"}, True)
else:
    status, text = call(me, "/api/auth/sign-in/email", {"email": EMAIL, "password": PASSWORD})
    assert status == 200, text
    assert trpc(me, "settings.ai.get")["main"]["hasKey"]
    assert trpc(me, "odoo.connections.list")[0]["name"] == "Bench"
    ok("account, AI key and Odoo are still there")
bot = trpc(me, "bots.list")[0]
wanted = SEED["truth"]["salesmgr"]["quotations"]["count"]
start = time.time()
answer = ask(me, bot, "How many quotations are still open (draft or sent)?")
assert re.search(rf"\b{wanted}\b", answer), answer
ok(f"right answer from Odoo in {time.time() - start:.0f} s")
if STEP == "first":
    trpc(me, "settings.alerts.save", {"hour": 8, "timezone": "Asia/Kolkata", "kinds": ["overdue_invoices", "stalled_leads"], "channels": []}, True)
    trpc(me, "settings.alerts.checkNow", None, True)
    for _ in range(40):
        if trpc(me, "settings.alerts.get")["lastRunAt"]:
            break
        time.sleep(1)
    else:
        sys.exit("FAIL the daily check did not run: is the worker on?")
    ok("daily check ran in the background")
