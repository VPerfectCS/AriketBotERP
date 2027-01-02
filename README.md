<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.png" />
    <img src=".github/assets/banner-light.png" alt="AriketBotERP" width="100%" />
  </picture>
</p>

AriketBotERP is an open-source chat bot for Odoo 17, 18, 19 and 20, by VPerfectCS. You run it on your own
server. Each person links their own Odoo login, asks questions in plain words and confirms every change.

**Status: v0.1.1.** See the [roadmap](ROADMAP.md) for what is planned.

## What it does

- Answers from Odoo: lists, counts and totals over CRM, sales, purchase, invoices and bills, stock,
  manufacturing, projects, timesheets, leave and email marketing results.
- Prepares new records and changes. You see the exact values on a card and press the button. The AI has no
  way to press it. The result is read back from Odoo and compared.
- Works within your own Odoo rights. There is no shared administrator login.
- Runs on the AI you choose: Meta Muse, OpenAI, DeepSeek, Google Gemini, Anthropic Claude, Sarvam, Vercel AI
  Gateway or any OpenAI-compatible address, with a second one as fallback.
- Checks Odoo once a day, if you switch it on: overdue invoices, bills due, stalled opportunities, late
  deliveries and manufacturing orders, low stock, contracts ending. It only reads, with your own login, and
  writes to you only when something changed.
- Follows company notes the administrator writes: your words, rules and habits. A note gives nobody a right.
- Remembers what you ask it to. Each person's memory is their own, and you can delete it.

## Install

It runs on Linux, macOS and Windows, on Intel and ARM processors. You need [Docker](https://docs.docker.com/get-started/get-docker/)
(Docker Desktop on macOS and Windows) and an API key of one of the AI services above.

Open a terminal (PowerShell on Windows) and run this with your own email address:

```bash
mkdir ariketboterp
cd ariketboterp
docker run --rm -u 0 -v "${PWD}:/out" ghcr.io/vperfectcs/ariketboterp node setup.js you@example.com
docker compose up -d
```

The third line writes `compose.yml` and a `.env` with new random passwords into that folder. Then:

1. Open http://localhost:3000 and create the first account with that address. It is the administrator.
2. In Settings, choose the AI and enter its key.
3. In Settings, link your Odoo: its address, database, your login and an API key (in Odoo: My Preferences,
   Security or Account Security, new API key). Choose how long the key works: from version 18 on, Odoo presets one day,
   and the bot can't read Odoo once the key has ended.
4. Ask something, for example "How many quotations are open?"

**For other people to use it**, put a web server with https in front, such as Caddy or nginx, that passes your
domain on to `127.0.0.1:3000`, and set `BETTER_AUTH_URL` to that `https://` address.

**As an app on a phone, tablet or computer:** open the bot's `https://` address (or `http://localhost:3000`) in Chrome, Edge or
another Chromium browser and choose "Install app" in its menu. On an iPhone or iPad use Share, "Add to Home Screen". The bot then
has its own icon and opens without the address bar. It still needs the connection to your server.

**Odoo without https** is refused, because the API key would travel unprotected. For an Odoo on the same computer or private
network, set `ARIKET_ALLOW_HTTP_ODOO=true`. From inside Docker, this computer is `http://host.docker.internal:8069`.
On Linux, Odoo must then listen on Docker's address too (usually `172.17.0.1`), not only on `127.0.0.1`.

| To                 | Run                                                                                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| See if it is well  | `docker compose ps` and `docker compose logs app`                                                                                                                                                               |
| Apply a new `.env` | `docker compose up -d`                                                                                                                                                                                          |
| Update             | make a backup, then `docker compose pull` and `docker compose up -d`                                                                                                                                            |
| Back up            | `docker compose exec db pg_dump -U ariket -Fc -f /tmp/bot.dump ariketboterp`, then `docker compose cp db:/tmp/bot.dump ariketboterp.dump`                                                                       |
| Restore            | `docker compose stop app`, `docker compose cp ariketboterp.dump db:/tmp/bot.dump`, `docker compose exec db pg_restore -U ariket -d ariketboterp --clean --if-exists /tmp/bot.dump`, then `docker compose up -d` |
| Stop               | `docker compose down` (add `-v` only to delete all its data)                                                                                                                                                    |

Keep a copy of `.env` with your backups: without it the saved API keys can't be read. All other settings are in
[.env.example](.env.example).

### From the source code

With 4 GB of memory for the build, in a copy of this repository:

```bash
git clone https://github.com/VPerfectCS/AriketBotERP.git
cd AriketBotERP
cat > .env <<END
POSTGRES_PASSWORD=$(openssl rand -hex 24)
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
ARIKET_SECRET_KEY=$(openssl rand -hex 32)
BETTER_AUTH_URL=http://localhost:3000
ARIKET_ADMIN_EMAIL=you@example.com
END
chmod 600 .env
docker compose up -d --build
```

To update, use `git pull` and `docker compose up -d --build`.

## Start fresh

The button at the top right of a chat starts a new session: the bot stops reading the earlier messages, which also makes each message
cheaper. Its memory, your databases, routines and alerts stay, and the old messages stay on the page. Changes you had not confirmed are
cancelled. Ask about something from before and the bot looks it up in its memory.

"Forget this" under Memory does the same after it deletes the file, because the earlier messages still hold what the bot should
forget. What it knows about you is shared, so forgetting that starts a new session with all your bots.

## Files and speech

- **Files:** attach, drop or paste up to 5 per message, 10 MB each: PNG, JPEG, WebP, GIF, PDF, MD, TXT, CSV. The bot compares an
  order or bill with Odoo, or prepares a record from it on a card you confirm. Save Excel and Word files as CSV or PDF first.
- **Customer orders and vendor quotations** become a draft quotation or request for quotation. Products are matched by name and size;
  one that Odoo doesn't have is named and left out, and the bot offers to create it. The app adds up the lines itself, so a wrong
  total on the paper is noticed. **Invoices and vendor bills** are read and compared with their order, not created.
- The file goes to the AI you chose, with your next two messages as well. DeepSeek reads pictures but no PDF, and Sarvam neither; the
  bot then says so. Files are kept in the database until their bot is deleted, so backups grow with them.
- **Speech** (optional, Settings > Speech): people speak and the words appear in the message box to read before sending. Sarvam (29
  seconds at a time, good at Indian languages), OpenAI or Google Gemini (2 minutes; it may make up words when there is only noise). That service gets the
  recording; this app doesn't keep it. Browsers allow a microphone only over https or on localhost.

## Optional: a decision model

A small, fast model can sort each question first: which business area, which database, read or change. The
main AI then has less to read. It is off until an administrator adds a service and key in Settings. It never sees
Odoo records, gives no rights and confirms nothing. If it is unsure, slow (over 2.5 seconds) or down, the main AI
answers alone.

40 test questions in English, Hindi and Gujarati, December 2026:

| Service                    | Right area | Unsure | Wrong area or lookup | Median time |
| -------------------------- | ---------: | -----: | -------------------: | ----------: |
| TypeSafe Jev `jev-latest`  |         40 |      0 |                    0 |      0.30 s |
| DeepSeek                   |         40 |      0 |                    0 |      0.71 s |
| Meta Muse `muse-ember-1.1` |         40 |      0 |                    0 |      1.83 s |
| OpenAI `gpt-6-luna`        |         29 |     11 |                    0 |      0.13 s |
| Sarvam                     |         37 |      0 |                   10 |      0.34 s |

With Meta Muse as the main AI, 39 whole answers on Odoo 19 were all right with and without it. The median time
fell from 5.7 to 4.0 seconds with Jev and to 4.2 with OpenAI. We suggest Jev, and advise against Sarvam for
this job. On 16 plain questions Jev
saved about a third of the main AI's tokens. With files it saved nothing, so a message with files goes straight to the main AI. Gemini and Claude are offered but untested here.

The service you choose receives the question, the one before it and the names of your databases.

## What it does not do yet

- Confirm orders, post invoices, validate transfers or approve leave: press those buttons in Odoo.
- Set the stock of a product: count it in Odoo. New products and their prices the bot can prepare; from Odoo
  19 your user needs the right to create products.
- Create or change invoices, bills, payments or payroll, or delete anything. It doesn't show wages or payslips either.
- Odoo Enterprise apps and Odoo Online are untested.
- Slack, Telegram and WhatsApp.
- Dark mode.

## Tested and not tested

Tested on Odoo 17, 18, 19 and 20 Community with invented data and Meta Muse as the main AI: numbers, changes, the
rights of six different people, and the switch to a fallback AI. OpenAI `gpt-5.4-mini` and DeepSeek passed a smaller set of 15
questions on Odoo 20. Sarvam missed one question in each of two runs (a wrong count, an empty answer), so check its
numbers. Tracing was tested with LangSmith and an OpenTelemetry collector.

Installed and tested on Linux, macOS and Windows 11.

Google Gemini was tried by one person on Windows: three questions and one quotation, all right. Not tested yet:
Anthropic Claude and Vercel AI Gateway as the AI, and Langfuse. Details are in the [test report](docs/TESTS.md).

## Develop

You need Node.js 26.15 or later, pnpm and Docker.

```bash
pnpm install
cp .env.example .env                       # fill in the first four values
docker compose -f compose.dev.yml up -d    # Postgres on port 28130, Redis on 28131
pnpm db:migrate
pnpm dev
```

The first account becomes the administrator, who chooses the AI in Settings and adds other people.

Run `pnpm check` before a pull request. Live tests against real Odoo databases with invented data are in
[bench](bench).

## Hosting and support

AriketBotERP is free, and questions and faults are welcome in the issues; we answer when we can. If you want us to host it, set it up,
support it or build something for your company, [VPerfectCS](https://www.vperfectcs.com) offers that as a paid service.

## Contributing and security

[CONTRIBUTING.md](CONTRIBUTING.md) says how to help. Report security issues privately as
[SECURITY.md](SECURITY.md) describes.

## Licence

[Apache 2.0](LICENSE). The AriketBotERP and VPerfectCS names and logos are not part of it; see
[NOTICE](NOTICE). Built on [Botstack](LICENSES) (MIT), with
[open-bot-avatar](packages/open-bot-avatar) by Dominik Scholz (MIT).

Odoo is a trademark of Odoo S.A. This project is not made or endorsed by Odoo S.A.
