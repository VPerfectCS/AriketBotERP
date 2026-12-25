import "server-only";
import { z } from "zod";
import { OdooSignInError } from "~/server/clients/odoo/errors";
import { odooFailure, odooFault } from "~/server/clients/odoo/odoo-failure";
import { type Json, odooPost } from "~/server/clients/odoo/odoo-post";

/** One person's login to one Odoo database. */
export type OdooLogin = {
  origin: string;
  database: string;
  uid: number;
  apiKey: string;
  /** Major version: 17, 18, 19 or 20. */
  version: number;
};

export type OdooCall = {
  model: string;
  method: string;
  ids?: number[];
  args?: Record<string, Json>;
  isWrite?: boolean;
};

export type OdooClient = {
  version: number;
  uid: number;
  call: (call: OdooCall) => Promise<Json>;
};

const rpcAnswer = z.object({
  result: z.json().optional(),
  error: z.object({ data: odooFault }).optional(),
});

/** Odoo 17 and 18: JSON-RPC. Values go by position there: some models call them `vals`, others `values`. */
const callJsonRpc = async (login: OdooLogin, call: OdooCall) => {
  const host = new URL(login.origin).host;
  const { vals, vals_list, ...named } = call.args ?? {};
  const positional: Json[] = [
    ...(call.ids === undefined ? [] : [call.ids]),
    ...(vals === undefined ? [] : [vals]),
    ...(vals_list === undefined ? [] : [vals_list]),
  ];
  const { body } = await odooPost({
    origin: login.origin,
    path: "/jsonrpc",
    isWrite: call.isWrite === true,
    body: {
      jsonrpc: "2.0",
      method: "call",
      params: {
        service: "object",
        method: "execute_kw",
        args: [
          login.database,
          login.uid,
          login.apiKey,
          call.model,
          call.method,
          positional,
          named,
        ],
      },
    },
  });
  const answer = rpcAnswer.parse(body);
  if (answer.error !== undefined)
    throw odooFailure(answer.error.data, {
      host,
      model: call.model,
      isWrite: call.isWrite === true,
    });
  return answer.result ?? null;
};

// Odoo compares the names before it runs anything, so nothing was saved when it answers this.
const wantedName = /^missing a required argument: '(\w+)'$/;

/** The same call with its values under the name a custom module gave them; null when that isn't what went wrong. */
const underWantedName = (call: OdooCall, message: string): OdooCall | null => {
  const wanted = wantedName.exec(message)?.[1];
  const { vals, vals_list, ...others } = call.args ?? {};
  const values = vals ?? vals_list;
  return wanted === undefined || values === undefined || wanted in others
    ? null
    : { ...call, args: { ...others, [wanted]: values } };
};

/** Odoo 19 and later: the JSON-2 API, which replaces JSON-RPC and XML-RPC. */
const callJson2 = async (login: OdooLogin, call: OdooCall): Promise<Json> => {
  const host = new URL(login.origin).host;
  const { status, body } = await odooPost({
    origin: login.origin,
    path: `/json/2/${call.model}/${call.method}`,
    headers: {
      authorization: `bearer ${login.apiKey}`,
      "x-odoo-database": login.database,
    },
    isWrite: call.isWrite === true,
    body: {
      ...call.args,
      ...(call.ids === undefined ? {} : { ids: call.ids }),
    },
  });
  if (status < 400) return body;
  if (status === 401) throw new OdooSignInError(host);
  const fault = odooFault.safeParse(body);
  const again =
    status === 422 && fault.success
      ? underWantedName(call, fault.data.message)
      : null;
  if (again !== null) return callJson2(login, again);
  throw odooFailure(
    fault.success ? fault.data : { name: `HTTP ${status}`, message: "" },
    { host, model: call.model, isWrite: call.isWrite === true },
  );
};

export const createOdooClient = (login: OdooLogin): OdooClient => ({
  version: login.version,
  uid: login.uid,
  call: (call) =>
    login.version >= 19 ? callJson2(login, call) : callJsonRpc(login, call),
});
