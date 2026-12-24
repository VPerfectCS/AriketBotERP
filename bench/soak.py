#!/usr/bin/env python3
"""Uses a Docker install for a day and watches it: wrong answers, stuck or doubled work, growing memory, and one hard kill.

usage: bench/soak.py FOLDER URL EMAIL SEED_JSON HOURS [SECONDS_BETWEEN]   on the server itself, after check-install.py first
FOLDER is where compose.yml is. One line per round goes to FOLDER/soak.jsonl, the verdict to FOLDER/soak.txt.
The kill needs sudo without a password, because Docker does not restart what `docker kill` stopped.
"""
import http.cookiejar, json, os, re, subprocess, sys, threading, time, urllib.error, urllib.request

FOLDER, URL, EMAIL, SEED, HOURS = sys.argv[1:6]
EVERY = int(sys.argv[6]) if len(sys.argv) > 6 else 300
SEED = json.load(open(SEED))
END = time.time() + float(HOURS) * 3600
KILL_AT = time.time() + float(HOURS) * 3600 / 3
WHO = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
QUESTIONS = [("How many quotations are still open (draft or sent)?", "quotations", "count"),
             ("Total value of all confirmed sales orders?", "orders", "sum"),
             ("How many of all leads and opportunities are won?", "leads_won", "count"),
             ("How many confirmed sales orders are there?", "orders", "count")]


def run(*command):
    return subprocess.run(command, capture_output=True, text=True, cwd=FOLDER, timeout=60)


def sql(query):
    done = run("docker", "compose", "exec", "-T", "db", "psql", "-U", "ariket", "-d", "ariketboterp", "-Atc", query)
    if done.returncode:
        raise RuntimeError(done.stderr[:200])
    return done.stdout.strip()


def post(path, body, wait=300):
    request = urllib.request.Request(URL + path, json.dumps(body).encode(), {"content-type": "application/json", "origin": URL})
    with WHO.open(request, timeout=wait) as answer:
        return answer.read().decode()


def ask(text):
    stream = post("/api/chat", {"id": THREAD, "botId": BOT, "message": {
        "id": f"soak-{time.time_ns()}", "role": "user", "parts": [{"type": "text", "text": text}]}})
    return "".join(json.loads(line[6:]).get("delta", "") for line in stream.splitlines()
                   if line.startswith("data: {") and '"text-delta"' in line)


def app(field):
    return run("docker", "inspect", "-f", field, run("docker", "compose", "ps", "-q", "app").stdout.strip()).stdout.strip()


def memory():
    text = run("docker", "stats", "--no-stream", "--format", "{{.MemUsage}}", run("docker", "compose", "ps", "-q", "app").stdout.strip()).stdout
    number, unit = re.match(r"([\d.]+)(\w+)", text).groups()
    return round(float(number) * (1024 if unit == "GiB" else 1))


def healthy():
    try:
        return urllib.request.urlopen(URL + "/api/health", timeout=10).status == 200
    except OSError:
        return False


def kill():
    """Kills the server while it writes a reply, and times how long the app is away."""
    words = "One after the other, never together: how many open quotations, confirmed orders, won leads, late deliveries, unpaid invoices?"
    threading.Thread(target=lambda: quiet(lambda: ask(words)), daemon=True).start()
    writing = "select count(*) from \"RunStep\" s join \"Run\" r on r.id=s.\"runId\" where r.status='running' and r.source='chat'"
    for _ in range(60):
        if sql(writing) != "0":
            break
        time.sleep(0.3)
    else:
        return None
    done = run("sudo", "-n", "kill", "-9", app("{{.State.Pid}}"))
    start = time.time()
    time.sleep(1)
    while not healthy() and time.time() - start < 180:
        time.sleep(1)
    return {"killed": done.returncode == 0, "away": round(time.time() - start)}


def quiet(work):
    try:
        return work()
    except Exception as error:
        return f"{type(error).__name__}: {error}"


def write(line):
    with open(f"{FOLDER}/soak.jsonl", "a") as log:
        log.write(json.dumps(line) + "\n")


post("/api/auth/sign-in/email", {"email": EMAIL, "password": "local-test-pass-1"})
OWNER = sql(f"select id from \"user\" where email='{EMAIL}'")
BOT, THREAD = sql(f"select b.id||' '||t.id from \"Bot\" b join \"Thread\" t on t.\"botId\"=b.id where b.\"ownerId\"='{OWNER}' and b.\"isMain\"").split()
# The routine has its own bot: a bot does one thing at a time.
sql(f"insert into \"Bot\" (id,\"ownerId\",name,\"nameKey\",palette,shape) values ('soak-bot','{OWNER}','Soak','soak','teal','ghost') on conflict do nothing")
sql("insert into \"Thread\" (id,\"botId\") values ('soak-thread','soak-bot') on conflict do nothing")
sql("insert into \"Routine\" (id,\"botId\",name,cron,timezone,prompt,\"nextRunAt\") values ('soak-routine','soak-bot','Soak','*/15 * * * *','UTC',"
    "'Say in one sentence how many confirmed sales orders there are in Odoo.', now() at time zone 'utc') on conflict do nothing")
SINCE = sql("select now() at time zone 'utc'")
wrong, errors, sizes, stuck, killed, number = [], [], [], [], None, 0
while time.time() < END:
    started = time.time()
    text, area, part = QUESTIONS[number % len(QUESTIONS)]
    number += 1
    wanted = str(int(SEED["truth"]["salesmgr"][area][part]))
    answer = quiet(lambda: ask(text))
    right = re.search(rf"(?<!\d){wanted}(?!\d)", re.sub(r"(?<=\d)[,\s](?=\d)", "", str(answer))) is not None
    line = {"at": time.strftime("%F %T"), "seconds": round(time.time() - started, 1), "right": right, "memory": quiet(memory)}
    if not right:
        line["answer"] = str(answer)[:400]
        wrong.append(line)
    # Work nobody is doing any more, or that should have started ten minutes ago.
    left = quiet(lambda: sql("select count(*) from \"Job\" where (status='running' and \"leaseUntil\" < now() at time zone 'utc' - interval '5 min') "
                             "or (status='queued' and \"runAfter\" < now() at time zone 'utc' - interval '10 min')"))
    if left != "0":
        stuck.append({"at": line["at"], "jobs": left})
    if isinstance(line["memory"], int):
        sizes.append(line["memory"])
    if killed is None and time.time() > KILL_AT:
        killed = line["kill"] = kill()
    write(line)
    time.sleep(max(0, min(EVERY - (time.time() - started), END - time.time())))

# A routine under way when time runs out may finish first.
time.sleep(100)
since = f"r.\"startedAt\" >= '{SINCE}'"
runs = sql(f"select source||' '||status||' '||count(*) from \"Run\" r where {since} group by source,status order by 1")
doubled = sql(f"select count(*) from (select \"jobId\" from \"Run\" r where {since} and status='succeeded' and \"jobId\" is not null group by \"jobId\" having count(*)>1) x")
routines = sql(f"select count(*)||' jobs, '||count(*) filter (where status='done')||' done, most tries '||coalesce(max(attempts),0) from \"Job\" where key like 'routine:soak-routine:%' and \"createdAt\" >= '{SINCE}'")
running = sql("select count(*) from \"Run\" where status='running' and \"heartbeatAt\" < now() at time zone 'utc' - interval '5 min'")
tenth = max(1, len(sizes) // 10)
daily = sql(f"select count(*)||' jobs, '||count(*) filter (where status='done')||' done' from \"Job\" where key like 'alerts %' and \"createdAt\" >= '{SINCE}'")
verdict = {"hours": float(HOURS), "questions": number, "wrong": len(wrong), "stuck": stuck, "kill": killed, "runs": runs.splitlines(), "doubled": doubled,
           "routine": routines, "daily check": daily, "runs left open": running, "restarts": app("{{.RestartCount}}"),
           "memory start, end, most (MiB)": [sorted(sizes[1:tenth + 1] or sizes)[0], round(sum(sizes[-tenth:]) / tenth), max(sizes)],
           "wrong answers": wrong[:20]}
open(f"{FOLDER}/soak.txt", "w").write(json.dumps(verdict, indent=1))
sql("delete from \"Bot\" where id='soak-bot'")
print(json.dumps(verdict, indent=1))
