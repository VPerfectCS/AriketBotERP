import { describe, expect, it } from "vitest";
import { dayIn } from "~/server/alerts/_utils/days";
import { alertKindIds } from "~/server/alerts/alert-kinds.schema";
import { checkDatabase } from "~/server/alerts/check-database";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { clientOf, people, type Person, seed, version } from "./bench";

const now = new Date();
const days = {
  today: dayIn("UTC", now),
  shifted: (offset: number) => dayIn("UTC", now, offset),
};
const check = async (person: Person) => {
  const client = await clientOf(person);
  return checkDatabase("Bench", () => client, [...alertKindIds], days);
};
const findings = Object.fromEntries(
  await Promise.all(
    people.map(async (person) => [person, await check(person)] as const),
  ),
);
const countOf = (person: Person, kind: string) =>
  findings[person]?.found.find((each) => each.kind === kind)?.count ?? 0;
const counted = async (person: Person, model: string, domain: Json[]) =>
  Number(
    await (
      await clientOf(person)
    ).call({
      model,
      method: "search_count",
      args: { domain },
    }),
  );

describe(`the daily check on Odoo ${version}`, () => {
  it.each(people)("%s: finishes, without a technical problem", (person) => {
    expect(findings[person]?.problem).toBeNull();
  });
  it("accountant: overdue invoices as in the seed, per currency", () => {
    const seen = seed.truth.accountant.overdue_invoices;
    const finding = findings.accountant?.found.find(
      ({ kind }) => kind === "overdue_invoices",
    );
    expect(finding?.count).toBe(seen === "denied" ? -1 : seen?.count);
    const total = (finding?.amounts ?? []).reduce(
      (sum, text) => sum + Number(text.replaceAll(/[^\d.]/g, "")),
      0,
    );
    expect(total).toBeCloseTo(seen === "denied" ? -1 : (seen?.sum ?? -1), 0);
  });
  it("planner: late orders as in the seed, one product low", () => {
    const seen = seed.truth.planner.mos_late;
    expect(countOf("planner", "late_manufacturing")).toBe(
      seen === "denied" ? -1 : seen?.count,
    );
    expect(countOf("planner", "low_stock")).toBe(1);
    expect(countOf("planner", "late_deliveries")).toBeGreaterThan(0);
  });
  it("salespeople: only what each may see is stalled", async () => {
    const domain: Json[] = [
      ["type", "=", "opportunity"],
      ["stage_id.is_won", "=", false],
      ["date_last_stage_update", "<", days.shifted(-30)],
    ];
    for (const person of ["sales", "salesmgr"] as const)
      expect(countOf(person, "stalled_leads")).toBe(
        await counted(person, "crm.lead", domain),
      );
    expect(countOf("sales", "stalled_leads")).toBeLessThan(
      countOf("salesmgr", "stalled_leads"),
    );
  });
  it("hr: the two contracts that end soon", () => {
    expect(countOf("hr", "contracts_ending")).toBe(2);
  });
  it("employee: no invoices, no contracts, and told so", () => {
    const { found, notChecked } = findings.employee ?? {};
    const kinds = found?.map(({ kind }) => kind) ?? [];
    for (const kind of ["overdue_invoices", "bills_due", "contracts_ending"])
      expect(kinds).not.toContain(kind);
    expect(notChecked).toContain("overdue_invoices");
  });
});
