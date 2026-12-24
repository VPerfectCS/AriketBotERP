import { readFileSync } from "node:fs";
import { createOdooClient } from "~/server/clients/odoo/odoo-client";
import { signInToOdoo } from "~/server/clients/odoo/odoo-sign-in";

export const version = Number(process.env.BENCH ?? "20");
export const origin = `http://127.0.0.1:281${version}`;
export const database = `b${version}`;

type Seen = { count: number; sum: number | null } | "denied";
export type Person =
  "sales" | "salesmgr" | "hr" | "accountant" | "planner" | "employee";
export const people: Person[] = [
  "sales",
  "salesmgr",
  "hr",
  "accountant",
  "planner",
  "employee",
];
type Seed = {
  keys: Record<Person, string>;
  areas: Record<string, [string, never[], string | null]>;
  truth: Record<Person, Record<string, Seen> & { uid: number }>;
};
export const seed = JSON.parse(
  readFileSync(new URL(`../run/seed-${version}.json`, import.meta.url), "utf8"),
) as Seed;

export const loginOf = (person: Person, at = origin) =>
  signInToOdoo({
    origin: at,
    database,
    login: `${person}@bench.test`,
    apiKey: seed.keys[person],
  });
export const clientOf = async (person: Person, at = origin) => ({
  ...createOdooClient({ ...(await loginOf(person)), origin: at }),
});
