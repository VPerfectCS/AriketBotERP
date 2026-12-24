import { z } from "zod";

const short = (message: string) =>
  z.string().trim().min(1, { error: message }).max(200);

export const addDatabaseInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Give the database a name." })
    .max(40, { error: "Keep the name under 40 characters." }),
  address: short("Enter your Odoo's address."),
  database: short("Enter the database's name."),
  login: short("Enter your Odoo login."),
  apiKey: short("Enter your Odoo API key."),
});
export const addDatabaseOutput = z.object({
  id: z.string(),
  version: z.number(),
});
export const listDatabasesOutput = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    origin: z.string(),
    database: z.string(),
    login: z.string(),
    version: z.number(),
  }),
);
export const removeDatabaseInput = z.object({ id: z.string().min(1) });
export const okOutput = z.object({ ok: z.literal(true) });
