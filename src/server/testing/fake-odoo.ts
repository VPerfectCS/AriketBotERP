import "server-only";
import { z } from "zod";
import type { Json } from "~/server/clients/odoo/odoo-post";

type Row = Record<string, Json>;
const field = (type: string, string: string, extra: Row = {}): Row => ({
  type,
  string,
  readonly: false,
  ...extra,
});
const body = z.record(z.string(), z.json());
const vals = z.record(z.string(), z.json());
const answer = (value: Json, status = 200) =>
  new Response(JSON.stringify(value), { status });

/** A tiny Odoo 20 with one lead, answered through a stubbed `fetch`. `onWrite` plays a refusal or a cut line. */
export const createFakeOdoo = () => {
  const leads = new Map<number, Row>([
    [
      7,
      {
        id: 7,
        display_name: "Pump deal",
        name: "Pump deal",
        expected_revenue: 100,
      },
    ],
  ]);
  const seen: { writes: number; keys: string[] } = { writes: 0, keys: [] };
  const plan: {
    onWrite: "save" | "cut-after-save" | "cut-before-save" | "refuse";
    readsFail: boolean;
    /** What Odoo answers when asked for the person's rights. */
    mayChange: boolean;
  } = { onWrite: "save", readsFail: false, mayChange: true };

  const save = (method: string, input: Row): Json => {
    if (method === "write") {
      for (const id of z.array(z.number()).parse(input.ids))
        leads.set(id, { ...leads.get(id), ...vals.parse(input.vals) });
      return true;
    }
    return z
      .array(vals)
      .parse(input.vals_list)
      .map((row) => {
        const id = Math.max(...leads.keys()) + 1;
        leads.set(id, { id, display_name: String(row.name), ...row });
        return id;
      });
  };

  const answerCall = (method: string, input: Row) => {
    if (method === "write" || method === "create") {
      seen.writes += 1;
      if (plan.onWrite === "refuse")
        return answer(
          { name: "odoo.exceptions.AccessError", message: "no" },
          403,
        );
      if (plan.onWrite === "cut-before-save") throw new Error("socket hang up");
      const saved = save(method, input);
      if (plan.onWrite === "cut-after-save") throw new Error("socket hang up");
      return answer(saved);
    }
    if (plan.readsFail && seen.writes > 0) throw new Error("socket hang up");
    if (method === "fields_get")
      return answer({
        name: field("char", "Opportunity"),
        expected_revenue: field("monetary", "Expected Revenue"),
      });
    if (method === "has_access") return answer(plan.mayChange);
    if (method === "search_count") return answer(leads.size);
    const ids = z.array(z.number()).safeParse(input.ids);
    return answer(
      ids.success
        ? ids.data.flatMap((id) => leads.get(id) ?? [])
        : [...leads.values()],
    );
  };

  const fetchFake = async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const input = body.parse(JSON.parse(String(init.body)));
    if (path === "/jsonrpc")
      return answer({ result: { server_version_info: [20, 0] } });
    const key = new Headers(init.headers).get("authorization") ?? "";
    seen.keys.push(key);
    if (key !== "bearer good-key")
      return answer(
        { name: "werkzeug.exceptions.Unauthorized", message: "" },
        401,
      );
    if (path.endsWith("/context_get")) return answer({ uid: 5 });
    if (path === "/json/2/res.users/read")
      return answer([{ id: 5, login: "riley@example.com" }]);
    return answerCall(path.split("/").at(-1) ?? "", input);
  };
  return { leads, seen, plan, fetch: fetchFake };
};

export const fakeOdooLogin = {
  name: "Shop",
  address: "https://odoo.example.com/odoo/crm",
  database: "shop",
  login: "riley@example.com",
  apiKey: "good-key",
};
