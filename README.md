<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.png" />
    <img src=".github/assets/banner-light.png" alt="AriketBotERP" width="100%" />
  </picture>
</p>

AriketBotERP is an open-source chat bot for Odoo 17, 18, 19 and 20, by VPerfectCS. You run it on your own
server. Each person links their own Odoo login, asks questions in plain words and confirms every change.

**Status: v0.1 beta.** See the [roadmap](ROADMAP.md) for what is planned.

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
this job. Costs were not compared. Gemini and Claude are offered but untested here.

The service you choose receives the question, the one before it and the names of your databases.

## What it does not do yet

- Confirm orders, post invoices, validate transfers or approve leave: press those buttons in Odoo.
- Change invoices, bills, payments or payroll, or delete anything.
- Odoo Enterprise apps and Odoo Online are untested.
- Slack, Telegram and WhatsApp.
- Dark mode.

## Tested and not tested

Tested on Odoo 17, 18, 19 and 20 Community with invented data and Meta Muse as the main AI. OpenAI
`gpt-5.4-mini` and DeepSeek passed a smaller set of 15 questions on Odoo 20. Sarvam missed one question in each
of two runs (a wrong count, an empty answer), so check its numbers. Tracing was tested with LangSmith and an
OpenTelemetry collector. Not tested yet: Google Gemini, Anthropic Claude and Vercel AI Gateway as the AI, and
Langfuse.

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

## Contributing and security

[CONTRIBUTING.md](CONTRIBUTING.md) says how to help. Report security issues privately as
[SECURITY.md](SECURITY.md) describes.

## Licence

[Apache 2.0](LICENSE). The AriketBotERP and VPerfectCS names and logos are not part of it; see
[NOTICE](NOTICE). Built on [Botstack](LICENSES) (MIT), with
[open-bot-avatar](packages/open-bot-avatar) by Dominik Scholz (MIT).

Odoo is a trademark of Odoo S.A. This project is not made or endorsed by Odoo S.A.
