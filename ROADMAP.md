# AriketBotERP roadmap

Dates are targets, not promises. An item moves to "released" only when its tests pass on every Odoo version it claims.

## v0.1 (released 30 December 2026)

- Works with Odoo 17, 18, 19 and 20 Community. Each person links their own databases and stays within their own Odoo rights.
- Reads, totals, creates and updates. A change runs only after the person confirms it, and the result is read back from Odoo.
- CRM, sales, purchase, invoices and bills, stock, manufacturing, projects and timesheets, leave, email marketing results.
- Settings page or `.env` for the AI provider, keys, tracing and databases.
- Saved steps and automatic restart after a crash. Read-only alerts. Memory and a knowledge folder.
- "Start fresh": a new session in the same chat, with the same memory.
- Pictures, PDF, MD, TXT and CSV files in the chat, and speech written down before it is sent.
- Files to drafts: a customer's order becomes a draft quotation, a vendor's quotation a draft request for quotation. Products are matched
  by name and size, and a wrong total on the paper is named.
- Vendor bills and customer invoices from a file are read and compared with their order. This version doesn't create them.
- Optional decision model in front of the main AI: TypeSafe Jev, a small Gemini, OpenAI or Claude model, Sarvam, or any OpenAI-compatible address.

## v0.2: decisions that learn (planned for January 2027)

The decision model reads a question first and picks the business area, database, read or change, and tools.

- **Laya** (Apache 2.0): runs on your own server, so questions stay with you. Can be fitted on your own labelled questions.
- **Vega** by Embedding Space (hosted, paid after a starting credit): learns from the main AI's answers and from people's corrections.
  - Start in shadow mode: Vega learns and is measured, the main AI still answers.
  - Go live per decision, once it agrees with the main AI on enough checked answers.
  - A person's correction in the chat is sent back as a lesson, after names, amounts and keys are removed.
  - Requests and the AI provider's key pass through their server. This is off by default and the settings page says so.
- Learning covers routing only. It never changes rights, safety rules, confirmations or data in Odoo.
- One switch turns learning off and goes back to the last tested version.

## Paid add-on: bills and invoices from files (planned for January 2027)

Sold and supported by VPerfectCS, in its own private repository. Everything else on this page stays free and open source, quotations and
requests for quotation from files included.

- Vendor bills and customer invoices from a file as **drafts**, with taxes, units and the original file attached. Posting stays in Odoo.
- A bill is matched with its purchase order. Other prices or quantities, wrong totals and a bill entered before are named first.
- Products are suggested by name, size and vendor; a new one is created only when a person agrees.
- Many files at once, with one list to review.

## Later

- Several chats per bot, and deleting a chat's history together with its copies in memory.
- Bot proposes new skills and knowledge notes; an administrator accepts them after tests pass.
- Actions an administrator approves in advance, for low-risk work only. Never payroll, payments, posting or deletion.
- Payroll (Odoo 20 waits for an OCA release), Odoo Enterprise, Odoo Online, Marketing Automation.
- Slack, Telegram and WhatsApp. More languages in the test set.

## Will not be added

- Changes without a person's confirmation or an administrator's named approval.
- Ways around Odoo access rights, or one shared administrator login for everybody.
- Odoo Enterprise code in this repository.
