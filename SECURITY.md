# Security

## Reporting a vulnerability

Please report security issues privately: on this repository's **Security** tab, choose **Report a vulnerability**.
Do not open a public issue, discussion or pull request for them.

Include what you can of:

- What the issue is and what an attacker could do with it.
- The steps to reproduce it, or a proof of concept, with invented data only.
- The affected version or commit, the Odoo version and how you installed the app.
- How you would like to be credited, if at all.

We will acknowledge your report, keep you updated while we work on a fix, and let you know when it is
released. Please give us a reasonable time to fix the issue before you disclose it.

If the problem is in [Botstack](https://github.com/ComposioHQ/botstack), which this project is built on, we will
tell its maintainers too.

## Supported versions

v0.1 is the first release. Only the newest release gets security fixes.

## What we care about most

- Somebody seeing Odoo data, a chat, a memory or an API key that is not theirs.
- A change in Odoo that no person confirmed, or that differs from its card.
- Text inside an Odoo record or an attached file making the bot do something its owner did not ask for.

## Running it safely

- Put a web server with https in front. The app itself listens on this computer only.
- Set `ARIKET_ADMIN_EMAIL` before the first start: only that address can create the first account.
- Keep `.env` private and backed up. Saved API keys are encrypted with `ARIKET_SECRET_KEY` (or, without it, a key made from
  `BETTER_AUTH_SECRET`); anyone with that file and the database can read them.
- Give each person their own Odoo login and API key with the rights they need, never an administrator's.
