import { z } from "zod";

export const peopleOutput = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(["admin", "user"]),
  }),
);
export const addPersonInput = z.object({
  name: z.string().trim().min(1, { error: "Enter a name." }).max(100),
  email: z.email({ error: "Enter an email address, like ada@example.com." }),
  password: z
    .string()
    .min(8, { error: "Use at least 8 characters." })
    .max(128, { error: "Use at most 128 characters." }),
});
export const addPersonOutput = z.object({ id: z.string() });
export const removePersonInput = z.object({ id: z.string().min(1) });
export const okOutput = z.object({ ok: z.literal(true) });
