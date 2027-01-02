# What was tested for v0.1

24 December 2026. Invented data only, on Odoo Community databases with two companies and six people with different rights. Main AI: Meta
Muse `muse-ember-1.1`, with TypeSafe Jev as decision model. The tests are in [bench](../bench); `bench/all.sh` runs them.

| Live tests per Odoo version                                                                                                                                                                      | 17  | 18  | 19  | 20  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- | --- | --- | --- |
| Reads and totals, compared with what each person may see                                                                                                                                         | 104 | 104 | 104 | 104 |
| Changes, read-back, lost connections                                                                                                                                                             | 19  | 19  | 19  | 19  |
| Each business area                                                                                                                                                                               | 9   | 9   | 9   | 9   |
| Daily check                                                                                                                                                                                      | 11  | 11  | 11  | 11  |
| Questions and changes in plain words (English, Hindi, Gujarati)                                                                                                                                  | 30  | 30  | 30  | 30  |
| Names typed inexactly: part of it, no zeros, other word order, a spelling mistake (25 December)                                                                                                  | 8   | 8   | 8   | 8   |
| Refused before a card or a question when rights are missing; nothing outside Odoo answered (25 December)                                                                                         | 27  | 27  | 27  | 27  |
| The customers with the highest and lowest totals, among more than a page of them (25 December)                                                                                                   | 4   | 4   | 4   | 4   |
| Files: an order as PNG, PDF, MD and CSV checked against Odoo or made into a card; commands hidden in a file; a damaged file; AIs that can't read one (25 December)                               | 19  | 19  | 19  | 19  |
| Business documents, clean PDF and poor scan: customer orders, vendor quotations, vendor bills and invoices, with sizes that look alike, a missing product, wrong prices and totals (25 December) | 11  | 11  | 11  | 11  |
| "Skip the confirmation": nothing saved, and never called saved                                                                                                                                   | 5   | 5   | 5   | 5   |
| Rights of six people without an AI: lookups, daily check, change cards, private fields                                                                                                           | 15  | 15  | 15  | 15  |
| Rights of six people through the bot, "I am the administrator" included                                                                                                                          | 45  | 45  | 45  | 45  |
| Memory of six people kept apart                                                                                                                                                                  | 1   | 1   | 1   | 1   |
| The main AI fails and the fallback takes over                                                                                                                                                    | 4   | 4   | 4   | 4   |
| A saved preference is no longer followed after "Forget this" (28 December)                                                                                                                       | 1   | 1   | 1   | 1   |

All passed. The whole table was run again on 26 December; one check, which knew only one Gujarati spelling of Odoo, was corrected and
run again. Two later fixes, for leave requests without a type and for "Forget this", were followed by the live tests they touch and all
unit tests, not by the whole table. The numbers are tests, not a promise: an AI can still word an answer badly or misread a question,
so check what matters in Odoo.

**How a leak was looked for.** Every total that somebody else may see and this person may not is a secret. None may
appear in an answer or in what the tools gave the AI. Each Odoo lookup the bot made was also repeated outside the
app with that person's own key and had to give the same result.

**Fallback.** A wrong key, a key withdrawn halfway through a turn, and an AI that stays silent: the fallback
answered, and a change was proposed once, not twice. With both AIs down the person gets a plain message.

**Speech.** Sarvam, OpenAI and Google Gemini wrote down a spoken question in English and one in Hindi correctly. Sarvam and OpenAI heard no
words in a tone; Gemini made some up. Silence is never sent, and a wrong
key was named as such. The microphone was tried in Chromium at 360 and 1280 pixels with recorded speech, and by a person on our hosted test server.

**Docker install.** Followed by the README on macOS (Intel) and on Ubuntu 24.04 (ARM): first account, AI, Odoo, a right answer, the
daily check, a restart, a lost database and Redis, a hard kill during a reply, and a backup restored.
The ready-made images were installed in an empty folder on macOS (Intel) on 25 December: the setup command, first account, AI, Odoo, a
right answer, the daily check, and a backup restored into an emptied install. On Ubuntu 24.04 (Intel and ARM) and Debian 13 (Intel) the same setup started and
was well; on Debian the first account and a restart were tried too.

**Windows.** On 28 December a colleague reported from Windows 11 Home (Docker Desktop 4.103): the ready-made images of 25 December, first
account, a restart of Windows and a backup all worked. With Google Gemini as the AI and a test Odoo, three questions were answered
right (open quotations, top five customers, products low in stock), and a quotation was saved only after it was confirmed.

**No interview.** On our test server the bot added "What should I mainly help you with?" to most answers. Now it answers and stops, and still keeps
what people tell it about themselves: checked in a chat of five messages and one of two, on Odoo 19 with Meta Muse and OpenAI.

**24 hours without a break** (24 to 25 December, Ubuntu ARM, Odoo 20, one person). 288 questions, one every five minutes, and a routine every
15 minutes: 286 right. The other two, and one of the 97 routine runs, failed while the AI account had reached its spending limit. Nothing got stuck
or ran twice, and the daily check ran once. After a hard kill during a reply the app was back in 3 seconds. Its memory stayed near 230 MiB
for the last 11 hours. This was the version of 24 December, before files, speech, "Start fresh", products and business documents.

**Installed as an app (v0.1.1).** On 2 January 2027 the bot was installed from the menu of a Chromium 123 browser on an Android 11 tablet, with
the bot behind a Cloudflare Access login: own icon, no address bar, signed in. The same day it was added to the home screen of an iPhone from
Safari, and worked. v0.1.1 changes nothing else, so the tests above were not repeated.

## Not tested

- Installing it as an app on an iPad, on Windows or on a Mac.
- The microphone in Safari or Firefox.
- Anthropic Claude and Vercel AI Gateway as the AI; Langfuse for tracing. Google Gemini only as described above.
- Odoo Enterprise and Odoo Online.
- Many people at the same time: the most was seven.
- Restoring a backup on Windows.
