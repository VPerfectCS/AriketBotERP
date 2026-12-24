import "server-only";
import { z } from "zod";
import {
  OdooSignInError,
  OdooUnreachableError,
  OdooVersionError,
} from "~/server/clients/odoo/errors";
import type { OdooLogin } from "~/server/clients/odoo/odoo-client";
import { type Json, odooPost } from "~/server/clients/odoo/odoo-post";

const versionAnswer = z.object({
  result: z.object({ server_version_info: z.tuple([z.number()], z.json()) }),
});
const uidAnswer = z.object({ result: z.number().int().positive() });
const context2 = z.object({ uid: z.number().int().positive() });

const common = (origin: string, method: string, args: Json[]) =>
  odooPost({
    origin,
    path: "/jsonrpc",
    isWrite: false,
    body: {
      jsonrpc: "2.0",
      method: "call",
      params: { service: "common", method, args },
    },
  });

/** Finds the server's version and checks the key. The uid comes from Odoo, never from the person. */
export const signInToOdoo = async (input: {
  origin: string;
  database: string;
  login: string;
  apiKey: string;
}): Promise<OdooLogin> => {
  const { origin, database, login, apiKey } = input;
  const host = new URL(origin).host;
  const found = versionAnswer.safeParse(
    (await common(origin, "version", [])).body,
  );
  if (!found.success) throw new OdooUnreachableError(host);
  const [version] = found.data.result.server_version_info;
  if (version < 17 || version > 20) throw new OdooVersionError(String(version));

  if (version < 19) {
    const answer = uidAnswer.safeParse(
      (await common(origin, "login", [database, login, apiKey])).body,
    );
    if (!answer.success) throw new OdooSignInError(host);
    return { origin, database, uid: answer.data.result, apiKey, version };
  }
  // The key alone identifies the user here, so the login is checked against the key's owner.
  const headers = {
    authorization: `bearer ${apiKey}`,
    "x-odoo-database": database,
  };
  const context = await odooPost({
    origin,
    path: "/json/2/res.users/context_get",
    headers,
    isWrite: false,
    body: {},
  });
  const parsed = context2.safeParse(context.body);
  if (!parsed.success) throw new OdooSignInError(host);
  const owner = await odooPost({
    origin,
    path: "/json/2/res.users/read",
    headers,
    isWrite: false,
    body: { ids: [parsed.data.uid], fields: ["login"] },
  });
  const ownerLogin = z
    .array(z.object({ login: z.string() }))
    .length(1)
    .safeParse(owner.body);
  if (!ownerLogin.success || ownerLogin.data[0]?.login !== login)
    throw new OdooSignInError(host);
  return { origin, database, uid: parsed.data.uid, apiKey, version };
};
