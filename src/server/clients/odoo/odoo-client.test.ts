import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createOdooClient } from "~/server/clients/odoo/odoo-client";
import { OdooRefusedError } from "~/server/clients/odoo/errors";

const clientOf = (version: number) =>
  createOdooClient({
    origin: "https://odoo.example.com",
    database: "shop",
    uid: 5,
    apiKey: "k",
    version,
  });
const write = {
  model: "sale.order",
  method: "write",
  ids: [7],
  args: { vals: { client_order_ref: "PO-1" } },
  isWrite: true,
};
const rpcBody = z.object({ params: z.object({ args: z.array(z.json()) }) });
const refusal = (message: string) =>
  Response.json(
    { name: "werkzeug.exceptions.UnprocessableEntity", message },
    { status: 422 },
  );
/** Answers with each response in turn and keeps what was sent. */
const odoo = (...answers: Response[]) => {
  const sent: z.infer<ReturnType<typeof z.json>>[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    sent.push(z.json().parse(JSON.parse(String(init.body))));
    return answers[sent.length - 1];
  });
  return sent;
};

afterEach(() => vi.unstubAllGlobals());

describe("writing to Odoo", () => {
  it.each([17, 18])("sends values by position to Odoo %i", async (version) => {
    const sent = odoo(Response.json({ result: true }));
    await clientOf(version).call(write);
    expect(rpcBody.parse(sent[0]).params.args.slice(3)).toEqual([
      "sale.order",
      "write",
      [[7], write.args.vals],
      {},
    ]);
  });

  it("uses the name a custom module gave its values", async () => {
    const sent = odoo(
      refusal("missing a required argument: 'values'"),
      Response.json(true),
    );
    expect(await clientOf(19).call(write)).toBe(true);
    expect(sent).toEqual([
      { ids: [7], vals: write.args.vals },
      { ids: [7], values: write.args.vals },
    ]);
  });

  it("sends nothing again for any other refusal", async () => {
    const sent = odoo(refusal("got an unexpected keyword argument 'vals'"));
    await expect(clientOf(20).call(write)).rejects.toBeInstanceOf(
      OdooRefusedError,
    );
    expect(sent).toHaveLength(1);
  });

  it("gives up when the renamed call is refused too", async () => {
    const sent = odoo(
      refusal("missing a required argument: 'values'"),
      refusal("missing a required argument: 'reason'"),
    );
    await expect(clientOf(20).call(write)).rejects.toBeInstanceOf(
      OdooRefusedError,
    );
    expect(sent).toHaveLength(2);
  });
});
