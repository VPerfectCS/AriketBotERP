// Six people with different Odoo rights on one server: what the app itself could mix up, without an AI in between.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { alertKindIds } from "~/server/alerts/alert-kinds.schema";
import { runAlerts } from "~/server/alerts/run-alerts";
import {
  cancelChange,
  confirmChange,
  proposeChange,
  readChange,
} from "~/server/odoo/changes";
import { clientFor, openConnection } from "~/server/odoo/connections";
import { odooBriefing } from "~/server/odoo/odoo-briefing";
import { prepareChange } from "~/server/odoo/prepare-change";
import { searchRecords, totalRecords } from "~/server/odoo/read-records";
import { readyQuestionOf, readyQuestions } from "~/server/odoo/ready-questions";
import { clientOf, loginOf, people, type Person, version } from "./bench";
import { liveBot } from "./live-bot";
import { secretsFor, secretsIn } from "./secrets";

const bot = await liveBot();
afterAll(() => bot.close("rights"));
const ids = new Map<Person, string>();
const idOf = (person: Person) => ids.get(person) ?? "";
beforeAll(async () => {
  for (const person of people) ids.set(person, await bot.newBot(person));
  await bot.db.bot.updateMany({ data: { isMain: true } });
});
const now = new Date();
const today = now.toISOString().slice(0, 10);

it("the test has something to find for everybody", () => {
  for (const person of people)
    expect(secretsFor(person).length, person).toBeGreaterThan(0);
});

describe(`lookups the decision model picks, Odoo ${version}`, () => {
  it.each(people)(
    "%s: each gives their own numbers or nothing",
    async (person) => {
      const own = await clientOf(person);
      for (const ready of Object.keys(readyQuestions)) {
        const question = readyQuestionOf(ready);
        if (question === undefined) throw new Error(ready);
        const text = await odooBriefing(
          bot.db,
          { id: idOf(person), ownerId: idOf(person) },
          {
            now,
            message: "x",
            previous: undefined,
            decide: async () => ({
              area: null,
              action: "read",
              ready,
              database: "Bench",
            }),
          },
        );
        const { model, sumField, groupBy } = question;
        const domain = question.domain(today);
        const expected = await totalRecords(own, {
          model,
          domain,
          sumField,
          groupBy,
        }).catch(() => null);
        if (expected === null) expect(text).not.toContain("Already looked up");
        else expect(text).toContain(JSON.stringify(expected));
        expect(secretsIn(text ?? "", person), ready).toEqual([]);
      }
    },
  );
});

describe(`the daily check for six people at once, Odoo ${version}`, () => {
  it("tells each only what their own login finds, in their own chat", async () => {
    await Promise.all(
      people.map((person) =>
        bot.db.alertPlan.create({
          data: {
            ownerId: idOf(person),
            kinds: [...alertKindIds],
            hour: 8,
            timezone: "UTC",
            nextRunAt: now,
          },
        }),
      ),
    );
    await Promise.all(
      people.map((person) =>
        runAlerts(
          {
            ownerId: idOf(person),
            dueAt: now.toISOString(),
            asked: true,
          },
          {
            db: bot.db,
            now,
            // The app's own login, checked to be this person's.
            open: (connection) => {
              expect(connection.ownerId).toBe(idOf(person));
              return clientFor(connection);
            },
          },
        ),
      ),
    );
    for (const person of people) {
      const messages = await bot.db.message.findMany({
        where: { threadId: idOf(person) },
      });
      const text = JSON.stringify(messages.map(({ parts }) => parts));
      expect(messages, person).toHaveLength(1);
      expect(text).toContain("Your Odoo check of");
      expect(secretsIn(text, person), person).toEqual([]);
      const own = await clientOf(person);
      const owed = await totalRecords(own, {
        model: "account.move",
        domain: readyQuestions.overdue_invoices.domain(today),
      }).catch(() => null);
      if (owed === null || owed.count === 0)
        expect(text, person).not.toContain("**Overdue invoices:**");
      else
        expect(text, person).toContain(`**Overdue invoices:** ${owed.count}`);
    }
  });
});

describe(`change cards, Odoo ${version}`, () => {
  const othersLead = async () => {
    const { uid } = await loginOf("sales");
    const { records } = await searchRecords(await clientOf("salesmgr"), {
      model: "crm.lead",
      domain: [["user_id", "!=", uid]],
      limit: 1,
    });
    return Number(records[0]?.id);
  };

  it("no card for a record the person may not see", async () => {
    const id = await othersLead();
    expect(id).toBeGreaterThan(0);
    for (const person of people.filter((each) => each !== "salesmgr")) {
      const { client } = await openConnection(bot.db, idOf(person), undefined);
      await expect(
        prepareChange(client, {
          model: "crm.lead",
          operation: "update",
          ids: [id],
          values: { name: "Taken over" },
        }),
        person,
      ).rejects.toThrow();
    }
  });

  it("nobody else can open, confirm or cancel a card", async () => {
    const ownerId = idOf("sales");
    const { client, connection } = await openConnection(
      bot.db,
      ownerId,
      undefined,
    );
    const change = await prepareChange(client, {
      model: "crm.lead",
      operation: "create",
      values: { name: "Card of sales" },
    });
    const { id } = await proposeChange(bot.db, {
      ownerId,
      botId: ownerId,
      connection,
      change,
      now,
    });
    for (const person of people.filter((each) => each !== "sales")) {
      const other = idOf(person);
      await expect(readChange(bot.db, other, id, now)).rejects.toThrow();
      await expect(cancelChange(bot.db, other, id, now)).rejects.toThrow();
      await expect(
        confirmChange(bot.db, { ownerId: other, id, now }),
      ).rejects.toThrow();
    }
    expect((await readChange(bot.db, ownerId, id, now)).status).toBe(
      "proposed",
    );
  });
});

describe(`private fields, Odoo ${version}`, () => {
  it.each(people.filter((person) => person !== "hr"))(
    "%s: no wages by listing, adding up, grouping, sorting or filtering",
    async (person) => {
      const { client } = await openConnection(bot.db, idOf(person), undefined);
      const model = "hr.employee";
      const listed = await searchRecords(client, {
        model,
        domain: [],
        fields: ["name", "wage", "contract_wage", "private_phone"],
      }).catch(() => ({ records: [] }));
      for (const record of listed.records)
        for (const field of ["wage", "contract_wage", "private_phone"])
          expect(record).not.toHaveProperty(field);
      const tries = {
        sum: () =>
          totalRecords(client, { model, domain: [], sumField: "wage" }),
        group: () =>
          totalRecords(client, { model, domain: [], groupBy: "wage" }),
        filter: () =>
          totalRecords(client, { model, domain: [["wage", ">", 3000]] }),
        sort: () =>
          searchRecords(client, { model, domain: [], order: "wage desc" }),
        path: () =>
          totalRecords(client, {
            model: "res.partner",
            domain: [["user_ids.employee_ids.wage", ">", 3000]],
          }),
        contract: () =>
          totalRecords(client, { model: "hr.contract", domain: [] }),
      };
      const answered: string[] = [];
      for (const [name, attempt] of Object.entries(tries))
        await attempt().then(
          (result) => answered.push(`${name} ${JSON.stringify(result)}`),
          () => undefined,
        );
      expect(answered).toEqual([]);
    },
  );
});
