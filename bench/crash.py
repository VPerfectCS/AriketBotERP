#!/usr/bin/env python3
"""Kills the running app in the middle of a chat reply and of a routine, starts it again and checks both recover.

usage: bench/crash.py 20    (Odoo 20 of the bench must be up, `pnpm build` done, dev database running)
Every other run of the app must be stopped: it would take over the work and hide a failure.
"""
import http.cookiejar, json, os, signal, subprocess, sys, time, urllib.request

V = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "http://localhost:3300"
SEED = json.load(open(f"{ROOT}/bench/run/seed-{V}.json"))
OPENER = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def post(path, body, wait=30):
    req = urllib.request.Request(URL + path, json.dumps(body).encode(), {"content-type": "application/json", "origin": URL})
    return OPENER.open(req, timeout=wait)


def sql(query):
    out = subprocess.run(["docker", "exec", "ariketboterp-dev-db-1", "psql", "-U", "ariket", "-d", "ariketboterp", "-Atc", query],
                         capture_output=True, text=True, check=True).stdout.strip()
    return out


def start():
    env = dict(os.environ, NODE_ENV="production")
    log = open(f"{ROOT}/bench/run/crash-app.log", "a")
    app = subprocess.Popen(["node", "--env-file=.env", "node_modules/next/dist/bin/next", "start", "-p", "3300", "-H", "127.0.0.1"],
                           cwd=ROOT, env=env, stdout=log, stderr=log, start_new_session=True)
    for _ in range(60):
        try:
            urllib.request.urlopen(URL, timeout=5)
            return app
        except OSError:
            time.sleep(1)
    sys.exit("the app did not start")


def kill(app):
    os.killpg(app.pid, signal.SIGKILL)
    app.wait()


def until(what, query, wanted, seconds):
    end = time.time() + seconds
    while time.time() < end:
        got = sql(query)
        if wanted(got):
            return got
        time.sleep(0.2)
    print(f"FAIL {what}: last seen {got!r}")
    return None


app = start()
try:
    post("/api/auth/sign-in/email", {"email": "riley@example.com", "password": "local-test-pass-1"})
    owner = sql("select id from \"user\" where email='riley@example.com'")
    sql(f"delete from \"OdooConnection\" where \"ownerId\"='{owner}'")
    post("/api/trpc/odoo.connections.add", {"json": {"name": "Bench", "address": f"http://127.0.0.1:281{V}", "database": f"b{V}",
                                                    "login": "salesmgr@bench.test", "apiKey": SEED["keys"]["salesmgr"]}})
    chat = sql(f"select id from \"Bot\" where \"ownerId\"='{owner}' and name='Nova'")
    sql("insert into \"Bot\" (id,\"ownerId\",name,\"nameKey\",palette,shape) values "
        f"('crash-bot','{owner}','Crash','crash','teal','ghost') on conflict do nothing")
    sql("insert into \"Thread\" (id,\"botId\") values ('crash-thread','crash-bot') on conflict do nothing")
    thread = sql(f"select id from \"Thread\" where \"botId\"='{chat}'")
    routine = f"crash-{int(time.time())}"
    ask = "one after the other, never together: how many confirmed sales orders, open quotations, confirmed purchase orders, active leads, late manufacturing orders?"
    sql("insert into \"Routine\" (id,\"botId\",name,cron,timezone,prompt,\"nextRunAt\") values "
        f"('{routine}','crash-bot','Crash test','0 9 * * *','UTC','Report from Odoo, {ask}', now() at time zone 'utc')")
    mark = sql("select now() at time zone 'utc'")
    # The worker looks for due routines every 30 seconds.
    until("routine started", f"select count(*) from \"RunStep\" s join \"Run\" r on r.id=s.\"runId\" where r.\"sourceId\"='{routine}'", lambda n: n != "0", 60) or sys.exit(1)
    try:
        post("/api/chat", {"id": thread, "botId": chat, "message": {"id": routine + "-m", "role": "user", "parts": [{"type": "text", "text": "Answer " + ask}]}}, 2)
    except TimeoutError:
        pass
    chat_run = f"from \"Run\" where source='chat' and \"botId\"='{chat}' and \"startedAt\">='{mark}'"
    until("chat started", f"select count(*) {chat_run}", lambda n: n != "0", 20) or sys.exit(1)
    before = sql(f"select status from \"Run\" where \"sourceId\"='{routine}'"), sql(f"select status {chat_run}")
    kill(app)
    killed = time.time()
    print("killed with routine and chat", before)
    if before != ("running", "running"):
        sys.exit("FAIL one had already finished: nothing was tested")
    app = start()
    ok = [
        until("routine ran again", f"select string_agg(status::text, ',' order by \"startedAt\") from \"Run\" where \"sourceId\"='{routine}'",
              lambda s: s == "failed,succeeded", 200),
    ]
    print(f"routine recovered {time.time() - killed:.0f} s after the kill:", ok[0])
    ok.append(until("job closed", f"select status||' '||attempts from \"Job\" where key like 'routine:{routine}:%'", lambda s: s == "done 2", 20))
    ok.append(until("chat closed", f"select status||': '||error {chat_run}", lambda s: s.startswith("failed: I was cut off"), 200))
    print(f"chat closed {time.time() - killed:.0f} s after the kill:", ok[-1])
    ok.append(until("note in the chat", f"select count(*) from \"Message\" where id=(select id {chat_run} limit 1) and metadata->>'failureNote'='true'", lambda n: n == "1", 10))
    reply = post("/api/chat", {"id": thread, "botId": chat, "message": {"id": routine + "-n", "role": "user", "parts": [{"type": "text", "text": "How many confirmed sales orders?"}]}}, 60).read().decode()
    ok.append("text-delta" in reply and "240" in reply)
    print("the bot answers again:", ok[-1])
    print("PASS" if all(ok) else "FAIL")
finally:
    kill(app)
    sql("delete from \"Bot\" where id='crash-bot'")
