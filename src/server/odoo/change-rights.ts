import "server-only";
import { z } from "zod";
import { OdooAccessError } from "~/server/clients/odoo/errors";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";

type Access = { model: string; access: "create" | "write"; ids: number[] };
const records = z.array(z.object({ id: z.number() }));

/** Odoo's own answer: the rights on the model and, with ids, the record rules. Throws when it is no. */
const requireAccess = async (
  client: OdooClient,
  { model, access, ids }: Access,
) => {
  const isModern = client.version >= 18;
  const allowed = await client.call({
    model,
    ...(isModern
      ? { method: "has_access", ids, args: { operation: access } }
      : {
          method: "check_access_rights",
          args: { operation: access, raise_exception: false },
        }),
  });
  if (allowed !== true) throw new OdooAccessError(model);
  // Odoo 17 checks the record rules apart, and refuses with an error of its own.
  if (!isModern && ids.length > 0)
    await client.call({
      model,
      method: "check_access_rule",
      ids,
      args: { operation: access },
    });
};

/** Odoo lets only people who may change users change the contact of a colleague with a login; it checks that while saving. */
const requireColleagueRights = async (client: OdooClient, ids: number[]) => {
  const colleagues = records.parse(
    await client.call({
      model: "res.users",
      method: "search_read",
      args: {
        domain: [
          ["partner_id", "in", ids],
          ["share", "=", false],
          ["id", "!=", client.uid],
        ],
        fields: ["id"],
      },
    }),
  );
  if (colleagues.length === 0) return;
  await requireAccess(client, {
    model: "res.users",
    access: "write",
    // Up to Odoo 18 it looks at the rights on users as a whole.
    ids: client.version >= 19 ? colleagues.map(({ id }) => id) : [],
  });
};

/**
 * Whether this person may create, or update these records, asked before anybody is troubled with details. Throws when not.
 * A rule that depends on the new values can only answer when the change is saved, so Odoo's check there stays.
 */
export const requireChangeRights = async (
  client: OdooClient,
  {
    model,
    operation,
    ids = [],
  }: { model: string; operation: "create" | "update"; ids?: number[] },
) => {
  const access = operation === "create" ? "create" : "write";
  await requireAccess(client, { model, access, ids });
  if (model === "res.partner" && ids.length > 0)
    await requireColleagueRights(client, ids);
};
