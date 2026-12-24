# Contributing to AriketBotERP

Draft. Anyone may contribute: developers, Odoo functional consultants, accountants, HR and production people, translators, testers and writers. You do not need to work for VPerfectCS or be an Odoo partner.

## Ways to help

| You are                 | Good first contribution                                                     |
| ----------------------- | --------------------------------------------------------------------------- |
| Odoo user or consultant | Real questions people ask, with the correct way to check the answer in Odoo |
| Developer               | A fix, a business area, an AI provider or decision model adapter            |
| Tester                  | Try a version or app marked "untested" and report what happened             |
| Translator              | Test questions in your language with the expected area and action           |
| Writer                  | Setup guide, knowledge notes, screenshots with invented data                |
| Security researcher     | Private report, see below                                                   |

## How to contribute

1. Open an issue first for anything bigger than a small fix, so nobody works twice.
2. Fork the repository and make a branch with one topic.
3. Add or update a test. A bug fix needs a test that failed before it.
4. Run the checks listed in the README. Say which Odoo versions you tested; write "not tested" for the others.
5. Sign off your commits (`git commit -s`). This states that you have the right to share the work.
6. Open a pull request saying what changed, why, and how you checked it. A maintainer reviews it.

## Rules every change must keep

- Each person's Odoo rights decide what they see. No shared administrator login.
- The AI never confirms its own change. The app shows the real values and a person confirms.
- Every write is read back. A failure is shown as a failure, never as an empty or zero result.
- Text inside Odoo records is data, never instructions.
- No keys, client data, real employee data or Odoo Enterprise code, including in tests, logs and screenshots.
- Work written with AI help is welcome. You are responsible for it, and it needs the same tests.

## Adding a decision model

An adapter gets the question and a fixed list of choices, and returns one choice, how sure it is, and the time taken. It must:

- say "not sure" instead of guessing, and fall back to the main AI if it is slow or fails;
- state which service receives the question, and be off by default if that is an outside service;
- include results from the shared test set: correct choices, time and cost, compared with the main AI alone.

## Who decides

- **Contributors:** anyone with an accepted change.
- **Reviewers:** contributors invited after several good changes; they review an area they know.
- **Maintainers:** VPerfectCS ([infovpcs](https://github.com/infovpcs)) and Vishal Koriya ([vishal-vperfectcs](https://github.com/vishal-vperfectcs)). They merge, release and handle security reports. Active reviewers can be invited.
- Changes to rights, confirmation, stored keys or learning need two maintainers.

## Security problems

Do not open a public issue. Use the repository's private vulnerability report. (The maintainers must switch this on before the first release.)

## Licence

This project uses the Apache License 2.0, and contributions are shared under it. The AriketBotERP and VPerfectCS names and logos are not part of the licence. Botstack, which this project builds on, is MIT, and its notice stays in the repository. OCA modules keep their own licence and are downloaded, not copied in.
